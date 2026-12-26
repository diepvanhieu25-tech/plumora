"""Expert Studio: AI Authoring Copilot (Human-in-the-Loop Draft Generator via SharedLlmGateway)."""

from __future__ import annotations

import os
import re
from typing import Any

from sqlalchemy.orm import Session

from app.modules.content.expert_schemas import ExpertCopilotDraftRequest
from app.modules.content.services.copilot_fallback import build_deterministic_draft
from app.modules.content.services.copilot_prompts import (
    build_full_bundle_prompt,
    build_lab_repair_prompt,
    build_single_pillar_prompt,
)
from app.modules.content.services.copilot_validator import (
    validate_copilot_llm_bundle,
    validate_copilot_single_pillar,
    verify_copilot_lab_sandbox,
)
from app.shared.llm_gateway import SharedLlmGatewayAdapter

_PILLAR_KEY_MAP: dict[str, str] = {
    "playbook": "lesson_markdown",
    "diagram": "diagram_dsl_json",
    "questions": "questions",
    "lab": "engineering_lab",
}


def _slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return cleaned[:48] or "new-se-concept"


def _build_deterministic_draft(payload: ExpertCopilotDraftRequest) -> dict[str, Any]:
    return build_deterministic_draft(payload, _slugify(payload.concept_slug or payload.title))


def _merge_existing_draft(
    fallback_draft: dict[str, Any],
    existing_draft: dict[str, Any] | None,
) -> dict[str, Any]:
    """Merge safe fields from existing_draft onto fallback_draft while enforcing lifecycle_status='draft'."""
    merged = dict(fallback_draft)
    if isinstance(existing_draft, dict):
        for key in (
            "concept_slug",
            "title",
            "sdlc_cluster",
            "tier",
            "lesson_markdown",
            "diagram_dsl_json",
            "questions",
            "engineering_lab",
        ):
            if key in existing_draft and existing_draft[key] is not None:
                merged[key] = existing_draft[key]
    merged["lifecycle_status"] = "draft"
    return merged


def _repair_lab_once(
    gateway: SharedLlmGatewayAdapter,
    db: Session,
    payload: ExpertCopilotDraftRequest,
    broken_lab: dict[str, Any],
    lab_err: str,
) -> tuple[dict[str, Any] | None, str]:
    """Perform at most one targeted LLM repair call for a Lab rejected by Sandbox verification."""
    repair_resp = gateway.call_json(
        caller_feature="expert_copilot",
        system_prompt=build_lab_repair_prompt(payload),
        user_payload={
            "domain_slug": payload.domain_slug,
            "sdlc_cluster": payload.sdlc_cluster,
            "title": payload.title,
            "lab_type": payload.lab_type,
            "language": payload.language,
            "broken_lab": broken_lab,
            "sandbox_error": lab_err,
        },
        db=db,
    )
    if db is not None:
        db.commit()
    if repair_resp.ok and isinstance(repair_resp.payload, dict):
        repaired_raw = repair_resp.payload.get("engineering_lab")
        if isinstance(repaired_raw, dict):
            repaired_ok, repaired_err = verify_copilot_lab_sandbox(
                repaired_raw,
                expected_lab_type=payload.lab_type,
                expected_language=payload.language,
            )
            if repaired_ok is not None:
                return repaired_ok, ""
            return None, repaired_err or lab_err
    return None, repair_resp.error or lab_err


def draft_concept_with_copilot(
    db: Session,
    payload: ExpertCopilotDraftRequest,
) -> dict[str, Any]:
    """Generate a full Draft concept bundle or regenerate a single pillar via SharedLlmGateway."""
    timeout_s = float(os.environ.get("PLUMORA_LLM_COPILOT_TIMEOUT_S", "45.0"))
    max_tok = int(os.environ.get("PLUMORA_LLM_COPILOT_MAX_TOKENS", "8192"))
    effort = os.environ.get("PLUMORA_LLM_COPILOT_REASONING_EFFORT", "low").strip() or None
    model_ov = os.environ.get("PLUMORA_LLM_COPILOT_MODEL", "").strip() or None
    gateway = SharedLlmGatewayAdapter(
        timeout_s=timeout_s,
        max_tokens=max_tok,
        reasoning_effort=effort,
        model_override=model_ov,
    )
    fallback_draft = _build_deterministic_draft(payload)
    regen_pillar = payload.regenerate_pillar

    if regen_pillar is not None:
        target_key = _PILLAR_KEY_MAP[regen_pillar]
        draft = _merge_existing_draft(fallback_draft, payload.existing_draft)
        playbook_excerpt = ""
        if isinstance(payload.existing_draft, dict) and isinstance(
            payload.existing_draft.get("lesson_markdown"), str
        ):
            playbook_excerpt = payload.existing_draft["lesson_markdown"][:600]
        user_payload = {
            "domain_slug": payload.domain_slug,
            "sdlc_cluster": payload.sdlc_cluster,
            "title": payload.title,
            "tier": payload.tier,
            "lab_type": payload.lab_type,
            "language": payload.language,
            "notes": payload.notes or "Focus on production reliability and trade-offs.",
            "regenerate_pillar": regen_pillar,
            "pillar_instruction": (payload.pillar_instruction or "").strip(),
            "context_excerpt": playbook_excerpt,
        }
        resp = gateway.call_json(
            caller_feature="expert_copilot",
            system_prompt=build_single_pillar_prompt(regen_pillar, payload),
            user_payload=user_payload,
            db=db,
        )
        if db is not None:
            db.commit()
        source = "deterministic_fallback"
        fallback_reason: str | None = resp.error
        regen_lab_error: str | None = None
        if resp.ok and isinstance(resp.payload, dict):
            validated, schema_err = validate_copilot_single_pillar(
                resp.payload,
                pillar=regen_pillar,
                expected_lab_type=payload.lab_type,
                expected_language=payload.language,
            )
            if validated is not None:
                if regen_pillar == "lab":
                    verified_lab, lab_err = verify_copilot_lab_sandbox(
                        validated["engineering_lab"],
                        expected_lab_type=payload.lab_type,
                        expected_language=payload.language,
                    )
                    if verified_lab is None:
                        verified_lab, lab_err = _repair_lab_once(
                            gateway,
                            db,
                            payload,
                            validated["engineering_lab"],
                            lab_err or "Sandbox verification failed",
                        )
                    if verified_lab is not None:
                        draft[target_key] = verified_lab
                    else:
                        draft[target_key] = validated["engineering_lab"]
                        regen_lab_error = lab_err or "Lab failed Sandbox verification"
                    source = "llm"
                    fallback_reason = None
                else:
                    draft[target_key] = validated[target_key]
                    source = "llm"
                    fallback_reason = None
            else:
                draft[target_key] = fallback_draft[target_key]
                fallback_reason = schema_err or f"LLM returned invalid {regen_pillar} pillar schema"
        else:
            draft[target_key] = fallback_draft[target_key]
        draft["lifecycle_status"] = "draft"
        return {
            "source": source,
            "status": resp.status,
            "model_name": resp.model_name,
            "latency_ms": resp.latency_ms,
            "requires_expert_review": True,
            "fallback_reason": fallback_reason,
            "lab_validation_error": regen_lab_error,
            "regenerated_pillar": regen_pillar,
            "draft": draft,
        }

    resp = gateway.call_json(
        caller_feature="expert_copilot",
        system_prompt=build_full_bundle_prompt(payload),
        user_payload={
            "domain_slug": payload.domain_slug,
            "sdlc_cluster": payload.sdlc_cluster,
            "title": payload.title,
            "tier": payload.tier,
            "lab_type": payload.lab_type,
            "language": payload.language,
            "notes": payload.notes or "Focus on production reliability and trade-offs.",
        },
        db=db,
    )
    if db is not None:
        db.commit()

    source = "deterministic_fallback"
    fallback_reason = resp.error
    lab_validation_error: str | None = None
    draft = dict(fallback_draft)
    if resp.ok and isinstance(resp.payload, dict):
        validated, schema_err = validate_copilot_llm_bundle(
            resp.payload,
            expected_lab_type=payload.lab_type,
            expected_language=payload.language,
        )
        if validated is not None:
            draft["lesson_markdown"] = validated["lesson_markdown"]
            draft["diagram_dsl_json"] = validated["diagram_dsl_json"]
            draft["questions"] = validated["questions"]
            verified_lab, lab_err = verify_copilot_lab_sandbox(
                validated["engineering_lab"],
                expected_lab_type=payload.lab_type,
                expected_language=payload.language,
            )
            if verified_lab is None:
                verified_lab, lab_err = _repair_lab_once(
                    gateway,
                    db,
                    payload,
                    validated["engineering_lab"],
                    lab_err or "Sandbox verification failed",
                )
            if verified_lab is not None:
                draft["engineering_lab"] = verified_lab
            else:
                # Preserve valid LLM Playbook, Diagram & 5 Questions; surface exact Lab error for Staging fix
                draft["engineering_lab"] = validated["engineering_lab"]
                lab_validation_error = lab_err or "Lab failed Sandbox verification"
            source = "llm"
            fallback_reason = None
        else:
            fallback_reason = schema_err or "LLM returned invalid draft schema"

    return {
        "source": source,
        "status": resp.status,
        "model_name": resp.model_name,
        "latency_ms": resp.latency_ms,
        "requires_expert_review": True,
        "fallback_reason": fallback_reason,
        "lab_validation_error": lab_validation_error,
        "regenerated_pillar": None,
        "draft": draft,
    }
