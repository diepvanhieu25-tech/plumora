"""Expert Studio: AI Authoring Copilot (Human-in-the-Loop Draft Generator via SharedLlmGateway)."""

from __future__ import annotations

import os
import re
from typing import Any

from sqlalchemy.orm import Session

from app.modules.content.expert_schemas import ExpertCopilotDraftRequest
from app.modules.content.services.copilot_validator import (
    validate_copilot_llm_bundle,
    validate_copilot_single_pillar,
)
from app.shared.llm_gateway import SharedLlmGatewayAdapter


def _slugify(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return cleaned[:48] or "new-se-concept"


def _build_deterministic_draft(payload: ExpertCopilotDraftRequest) -> dict[str, Any]:
    """Deterministic SE-grade structured Draft fallback when LLM API key is absent or times out."""
    slug = _slugify(payload.concept_slug or payload.title)
    title = payload.title.strip()
    cluster = payload.sdlc_cluster

    playbook_md = (
        f"## 1. Bản chất kỹ thuật của {title}\n"
        f"**{title}** là khái niệm cốt lõi thuộc cụm **{cluster}** trong quy trình phát triển phần mềm hiện đại. "
        "Kỹ sư cần hiểu rõ cơ chế vận hành nội tại, giới hạn tài nguyên và tác động lên tính sẵn sàng của hệ thống.\n\n"
        f"## 2. Kiến trúc & Luồng dữ liệu\n"
        f"Khi áp dụng **{title}**, luồng xử lý đi qua 3 lớp: tiếp nhận yêu cầu, kiểm tra bất biến trạng thái và "
        "ghi nhận kết quả có thể quan sát (observability).\n\n"
        f"## 3. Worked Failure Case (Sự cố thực tế)\n"
        "> [!WARNING] Lỗi phổ biến khi triển khai vội vàng\n"
        f"Bỏ qua kiểm soát biên (timeout/idempotency/validation) trong **{title}** dẫn đến lỗi lan truyền (cascading failure) "
        "khi lưu lượng tăng đột biến.\n\n"
        "## 4. Trade-offs & Tiêu chuẩn Kỹ sư\n"
        "- Ưu tiên tính nhất quán và khả năng khôi phục lỗi rõ ràng thay vì tối ưu sớm.\n"
        "- Luôn đo lường độ trễ p95 và tỷ lệ lỗi sau mỗi lần thay đổi.\n\n"
        "## 5. Câu hỏi tự phản biện\n"
        f"- Điều gì xảy ra nếu thành phần phụ thuộc của {title} bị chậm 5 giây?\n"
        "- Làm sao kiểm chứng thay đổi này không gây hồi quy (regression) trên môi trường staging?\n"
    )

    diagram_dsl = {
        "title": f"Luồng Kiến trúc: {title}",
        "nodes": [
            {"id": "client", "label": "Client / Caller", "role": "client"},
            {"id": "core", "label": title, "role": "service"},
            {"id": "store", "label": "State / Storage", "role": "database"},
            {"id": "obs", "label": "Metrics & Logs", "role": "infra"},
        ],
        "edges": [
            {"from": "client", "to": "core", "label": "1. Request + Idempotency Key"},
            {"from": "core", "to": "store", "label": "2. Atomic Check & Persist"},
            {"from": "core", "to": "obs", "label": "3. Emit Telemetry & Response"},
        ],
        "steps": [
            {
                "step": 1,
                "active_nodes": ["client", "core"],
                "caption": f"Client khởi tạo yêu cầu có trace_id gửi tới {title}.",
            },
            {
                "step": 2,
                "active_nodes": ["core", "store"],
                "caption": f"{title} kiểm tra điều kiện tiên quyết và cập nhật nguyên tử vào kho lưu trữ.",
            },
            {
                "step": 3,
                "active_nodes": ["core", "obs"],
                "caption": "Phát metrics/logs phục vụ quan sát độ trễ p95 và trả phản hồi chuẩn.",
            },
        ],
        "failure_scenario": {
            "trigger_label": f"Giả lập sự cố: Tắc nghẽn lưu trữ của {title}",
            "failed_node": "store",
            "impact": "Timeout lan truyền nếu thiếu circuit breaker hoặc bounded retry.",
            "mitigation": "Áp dụng timeout cứng, backoff có jitter và cơ chế fallback an toàn.",
        },
        "micro_checks": [
            {
                "id": f"mc-{slug}-1",
                "prompt": f"Khi tầng phụ thuộc của {title} bị treo, biện pháp nào ngăn sập toàn hệ thống?",
                "options": {
                    "A": "Retry vô hạn không có độ trễ",
                    "B": "Timeout cứng kết hợp Circuit Breaker và Fallback",
                    "C": "Tắt toàn bộ log để giảm tải CPU",
                    "D": "Tăng kích thước payload lên gấp đôi",
                },
                "correct_key": "B",
                "explanation": "Timeout cứng + Circuit Breaker giúp cắt lỗi nhanh và bảo vệ luồng xử lý chính.",
            },
            {
                "id": f"mc-{slug}-2",
                "prompt": f"Trong vận hành thực tế của {title}, tiêu chí nào giúp giữ hệ thống ổn định?",
                "options": {
                    "A": "Kiểm tra điều kiện biên đầu vào và theo dõi độ trễ p95/p99",
                    "B": "Bỏ qua bước kiểm thử tự động khi triển khai gấp",
                    "C": "Dùng một kết nối cơ sở dữ liệu duy nhất cho mọi tiến trình",
                    "D": "Tắt mọi cơ chế cảnh báo lỗi hệ thống",
                },
                "correct_key": "A",
                "explanation": "Xác thực biên dữ liệu kết hợp giám sát p95/p99 giúp phát hiện sớm suy giảm trước khi lan rộng.",
            },
        ],
    }

    questions = [
        {
            "depth_tier": 1,
            "task_type": "mcq",
            "prompt": f"Mục tiêu kỹ thuật cốt lõi khi thiết kế {title} trong hệ thống thực tế là gì?",
            "options": {
                "A": "Bỏ qua kiểm thử để đẩy nhanh tốc độ triển khai",
                "B": "Đảm bảo tính đúng đắn, quan sát được và chịu lỗi có kiểm soát",
                "C": "Gộp mọi thành phần vào một hàm duy nhất",
                "D": "Chỉ tối ưu cho dữ liệu mẫu nhỏ trên máy cá nhân",
            },
            "correct_option_key": "B",
            "rubric": None,
        },
        {
            "depth_tier": 2,
            "task_type": "mcq",
            "prompt": f"Trong kiến trúc vận hành thực tế, thành phần nào quyết định trực tiếp tính ổn định của {title}?",
            "options": {
                "A": "Tăng số vòng retry vô hạn không có backoff",
                "B": "Tắt hoàn toàn log lỗi để giảm I/O",
                "C": "Timeout cứng, kiểm tra điều kiện biên và ghi nhận telemetry",
                "D": "Lưu trạng thái quan trọng thuần trên biến cục bộ không kiểm soát",
            },
            "correct_option_key": "C",
            "rubric": None,
        },
        {
            "depth_tier": 3,
            "task_type": "troubleshooting",
            "prompt": (
                f"Hệ thống sử dụng {title} đột ngột tăng độ trễ p95 gấp 10 lần trên production. "
                "Hãy trình bày quy trình khoanh vùng nguyên nhân gốc và phương án giảm thiểu an toàn."
            ),
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [
                    {
                        "name": "Khoanh vùng bằng Telemetry",
                        "weight": 0.4,
                        "required_keywords": ["latency", "log", "metric"],
                        "socratic_hint": "Bạn sẽ dựa vào chỉ số quan sát nào trước khi sửa code?",
                    },
                    {
                        "name": "Giảm thiểu & Bảo vệ hệ thống",
                        "weight": 0.6,
                        "required_keywords": ["timeout", "fallback", "rollback"],
                        "socratic_hint": "Làm sao chặn lỗi lan truyền ngay lập tức trong khi điều tra?",
                    },
                ],
                "reference_explanation": (
                    "Kiểm tra metrics/logs để tách lỗi ứng dụng với tắc nghẽn phụ thuộc, sau đó áp dụng "
                    "timeout, fallback hoặc rollback phiên bản gây hồi quy."
                ),
            },
        },
        {
            "depth_tier": 4,
            "task_type": "constraint_shifting",
            "prompt": (
                f"Khi lưu lượng tăng gấp 20 lần và không thể mở rộng thêm tài nguyên DB trong 24 giờ, "
                f"bạn sẽ đánh đổi thiết kế nào cho {title}?"
            ),
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [
                    {
                        "name": "Giảm tải & Backpressure",
                        "weight": 0.5,
                        "required_keywords": ["cache", "rate", "queue"],
                        "socratic_hint": "Làm sao cắt tải thừa trước khi nó đánh sập tầng lưu trữ?",
                    },
                    {
                        "name": "Đánh đổi Consistency & Latency",
                        "weight": 0.5,
                        "required_keywords": ["trade-off", "consistency", "latency"],
                        "socratic_hint": "Bạn chấp nhận đánh đổi chỉ số nào để giữ hệ thống sống?",
                    },
                ],
                "reference_explanation": (
                    "Áp dụng caching, rate limit hoặc xử lý bất đồng bộ qua queue để hấp thụ spike, chấp nhận eventual consistency tạm thời."
                ),
            },
        },
        {
            "depth_tier": 5,
            "task_type": "teach_back",
            "prompt": (
                f"Hãy giải thích bằng ngôn ngữ đơn giản cho kỹ sư mới: vì sao {title} quan trọng "
                "và sai lầm kiến trúc nào cần tránh ngay từ ngày đầu?"
            ),
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [
                    {
                        "name": "Mô hình tư duy cốt lõi",
                        "weight": 0.5,
                        "required_keywords": ["nguyên lý", "biên", "lỗi"],
                        "socratic_hint": "Định nghĩa một câu cốt lõi nhất của chủ đề này là gì?",
                    },
                    {
                        "name": "Bài học chống lỗi lan truyền",
                        "weight": 0.5,
                        "required_keywords": ["kiểm thử", "timeout", "bảo vệ"],
                        "socratic_hint": "Sai lầm kinh điển nhất khiến hệ thống sụp đổ là gì?",
                    },
                ],
                "reference_explanation": (
                    "Trình bày rõ nguyên lý bảo vệ biên dữ liệu, timeout rõ ràng và kiểm thử tự động các kịch bản lỗi."
                ),
            },
        },
    ]

    lab_type = payload.lab_type
    lang = payload.language
    if lab_type in ("pr_review", "incident_triage"):
        is_incident = lab_type == "incident_triage"
        engineering_lab: dict[str, Any] = {
            "title": f"{'Xử lý sự cố' if is_incident else 'Review PR'}: {title}",
            "language": lang,
            "lab_type": lab_type,
            "prompt": (
                f"Phân tích {'log sự cố production' if is_incident else 'Pull Request thay đổi'} liên quan tới {title}, "
                "chỉ ra dòng gây lỗi, nguyên nhân gốc và giải pháp khắc phục."
            ),
            "buggy_starter_code": "",
            "solution_code": "",
            "test_cases": [],
            "lab_config": {
                "pr_branch": f"fix/{slug}-guard",
                "pr_author": "se-engineer",
                "incident_severity": "SEV-2" if is_incident else "",
                "service_name": f"{slug}-svc" if is_incident else "",
                "alert_metric": "p95_latency_ms > 2500" if is_incident else "",
                "artifact_lines": [
                    f"1 | # Module: {title}",
                    "2 | def handle_request(payload):",
                    "3 |     result = call_downstream(payload, timeout=None)  # BUG: unbounded wait",
                    "4 |     return result.json()",
                    "5 | # END",
                ],
                "buggy_lines": [3],
                "root_cause_options": [
                    {"id": "missing_timeout", "label": "Thiếu timeout cứng khi gọi phụ thuộc"},
                    {"id": "wrong_port", "label": "Sai cổng mạng cấu hình mặc định"},
                ],
                "correct_causes": ["missing_timeout"],
                "rubric_criteria": [
                    {
                        "name": "Bổ sung timeout và xử lý lỗi biên",
                        "weight": 1.0,
                        "required_keywords": ["timeout", "retry", "fallback"],
                        "socratic_hint": "Cần đặt giới hạn thời gian và phương án dự phòng như thế nào?",
                    }
                ],
            },
        }
    else:
        engineering_lab = {
            "title": f"Code Fix & Bảo vệ biên: {title}",
            "language": lang,
            "lab_type": "code_fix",
            "prompt": (
                f"Một PR triển khai tiện ích cho {title} quên kiểm tra đầu vào rỗng và giới hạn timeout. "
                "Hãy sửa hàm `validate_and_normalize(items, timeout_ms)` để xử lý an toàn."
            ),
            "buggy_starter_code": (
                "def validate_and_normalize(items, timeout_ms):\n"
                "    return [x.strip().lower() for x in items]\n"
            ),
            "solution_code": (
                "def validate_and_normalize(items, timeout_ms):\n"
                "    if timeout_ms <= 0 or timeout_ms > 3000:\n"
                "        return []\n"
                "    return [x.strip().lower() for x in items if isinstance(x, str) and x.strip()]\n"
            ),
            "test_cases": [
                {
                    "name": "normalize_valid_items",
                    "call": "validate_and_normalize([' API ', '', '  DB'], 1000)",
                    "expected": ["api", "db"],
                    "is_hidden": False,
                },
                {
                    "name": "reject_invalid_timeout",
                    "call": "validate_and_normalize(['API'], 0)",
                    "expected": [],
                    "is_hidden": True,
                },
            ],
        }

    return {
        "concept_slug": slug,
        "title": title,
        "sdlc_cluster": cluster,
        "tier": payload.tier,
        "lifecycle_status": "draft",
        "lesson_markdown": playbook_md,
        "diagram_dsl_json": diagram_dsl,
        "questions": questions,
        "engineering_lab": engineering_lab,
    }


_PILLAR_KEY_MAP: dict[str, str] = {
    "playbook": "lesson_markdown",
    "diagram": "diagram_dsl_json",
    "questions": "questions",
    "lab": "engineering_lab",
}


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


def _build_single_pillar_prompt(pillar: str, payload: ExpertCopilotDraftRequest) -> str:
    """Build a focused single-pillar JSON prompt for targeted regeneration."""
    if pillar == "playbook":
        return (
            "You are a Senior Software Engineering Curriculum Architect. "
            "Return ONLY valid JSON with key 'lesson_markdown' (string, exactly 5 top-level '## ' headings '## 1.'..'## 5.' — never use '###' for section titles — in Vietnamese, "
            "350-500 words, production reliability & trade-offs). Never include markdown fences."
        )
    if pillar == "diagram":
        return (
            "You are a Senior Software Engineering Curriculum Architect. "
            "Return ONLY valid JSON with key 'diagram_dsl_json' (object with title, nodes (>=2), edges (>=1), "
            "steps [{step, active_nodes, caption}], failure_scenario {trigger_label, failed_node, impact, mitigation}, "
            "micro_checks (array of 2 MCQs with id, prompt, options A-D, correct_key, explanation)). "
            "Never include markdown fences."
        )
    if pillar == "questions":
        return (
            "You are a Senior Software Engineering Curriculum Architect. "
            "Return ONLY valid JSON with key 'questions' (array of 5 objects covering depth_tier 1..5, each with exact keys: "
            "depth_tier, task_type ('mcq' T1-T2; 'troubleshooting' T3; 'constraint_shifting' T4; 'teach_back' T5), "
            "prompt, options ({A,B,C,D} for mcq else null), correct_option_key ('A'|'B'|'C'|'D' for mcq else null), "
            "rubric (null for mcq; for T3-T5 object {criteria: [{name, weight (sum 1.0), required_keywords: [strings]}], reference_explanation})). "
            "Never include markdown fences."
        )
    lab_hint = (
        "buggy_starter_code, solution_code, test_cases"
        if payload.lab_type == "code_fix"
        else "lab_config {artifact_lines (>=4 non-empty lines), buggy_lines (1-based ints), "
        "root_cause_options (>=2 {id,label}), correct_causes (subset ids), rubric_criteria (weights sum 1.0)}"
    )
    return (
        "You are a Senior Software Engineering Curriculum Architect. "
        f"Return ONLY valid JSON with key 'engineering_lab' (object with title, language='{payload.language}', "
        f"lab_type='{payload.lab_type}', prompt, {lab_hint}). Never include markdown fences."
    )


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
            system_prompt=_build_single_pillar_prompt(regen_pillar, payload),
            user_payload=user_payload,
            db=db,
        )
        if db is not None:
            db.commit()
        source = "deterministic_fallback"
        fallback_reason: str | None = resp.error
        if resp.ok and isinstance(resp.payload, dict):
            validated, schema_err = validate_copilot_single_pillar(
                resp.payload,
                pillar=regen_pillar,
                expected_lab_type=payload.lab_type,
            )
            if validated is not None:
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
            "regenerated_pillar": regen_pillar,
            "draft": draft,
        }

    lab_schema_hint = (
        f"engineering_lab (object with title, language='{payload.language}', lab_type='{payload.lab_type}', prompt, "
        + (
            "buggy_starter_code, solution_code, test_cases)"
            if payload.lab_type == "code_fix"
            else "lab_config {artifact_lines (>=4 non-empty lines), buggy_lines (1-based ints), "
            "root_cause_options (>=2 {id,label}), correct_causes (subset ids), rubric_criteria (weights sum 1.0)})"
        )
    )
    system_prompt = (
        "You are a Senior Software Engineering Curriculum Architect. "
        "Return ONLY valid JSON with keys: lesson_markdown (string, exactly 5 top-level '## ' headings '## 1.'..'## 5.' — never use '###' for section titles — in Vietnamese), "
        "diagram_dsl_json (object with title, nodes (>=2), edges (>=1), steps [{step, active_nodes, caption}], "
        "failure_scenario {trigger_label, failed_node, impact, mitigation}, micro_checks (array of 2 MCQs with id, prompt, options A-D, correct_key, explanation)), "
        "questions (array of 5 objects covering depth_tier 1..5, each with exact keys: "
        "depth_tier (1..5), task_type ('mcq' for T1-T2; 'troubleshooting' T3; 'constraint_shifting' T4; 'teach_back' T5), "
        "prompt (string), options ({A,B,C,D} for mcq else null), correct_option_key ('A'|'B'|'C'|'D' for mcq else null), "
        "rubric (null for mcq; for T3-T5 object {criteria: [{name, weight (sum 1.0), required_keywords: [strings]}], reference_explanation})), "
        f"{lab_schema_hint}. Keep lesson_markdown concise (350-450 words) and strings compact so full valid JSON fits cleanly. Never include markdown fences."
    )
    user_payload = {
        "domain_slug": payload.domain_slug,
        "sdlc_cluster": payload.sdlc_cluster,
        "title": payload.title,
        "tier": payload.tier,
        "lab_type": payload.lab_type,
        "language": payload.language,
        "notes": payload.notes or "Focus on production reliability and trade-offs.",
    }

    resp = gateway.call_json(
        caller_feature="expert_copilot",
        system_prompt=system_prompt,
        user_payload=user_payload,
        db=db,
    )
    if db is not None:
        db.commit()

    source = "deterministic_fallback"
    fallback_reason = resp.error
    draft = dict(fallback_draft)
    if resp.ok and isinstance(resp.payload, dict):
        validated, schema_err = validate_copilot_llm_bundle(
            resp.payload,
            expected_lab_type=payload.lab_type,
        )
        if validated is not None:
            draft["lesson_markdown"] = validated["lesson_markdown"]
            draft["diagram_dsl_json"] = validated["diagram_dsl_json"]
            draft["questions"] = validated["questions"]
            draft["engineering_lab"] = validated["engineering_lab"]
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
        "regenerated_pillar": None,
        "draft": draft,
    }
