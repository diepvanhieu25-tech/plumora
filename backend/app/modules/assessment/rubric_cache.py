"""Redis Semantic Rubric Cache & Deterministic Pre-Gate for paid LLM token optimization (WP-02)."""

from __future__ import annotations

import hashlib
import json
from typing import TYPE_CHECKING, Any

from redis.exceptions import RedisError

from app.db.redis_pool import get_redis_client

if TYPE_CHECKING:
    from app.modules.assessment.rubric_grader import RubricCriterion

_CACHE_TTL_SECONDS = 86400


def _cache_get(key: str) -> str | None:
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.2)
        try:
            val = client.get(key)
            return str(val) if val is not None else None
        finally:
            client.close()
    except (RedisError, OSError):
        return None


def _cache_set(key: str, value: str, ttl_s: int = _CACHE_TTL_SECONDS) -> None:
    try:
        client = get_redis_client(decode_responses=True, socket_timeout=0.2)
        try:
            client.set(key, value, ex=ttl_s)
        finally:
            client.close()
    except (RedisError, OSError):
        pass


def compute_rubric_cache_key(
    prompt: str,
    criteria: list[RubricCriterion],
    written_explanation: str,
    hide_missing_keywords: bool,
    *,
    reference_explanation: str = "",
    model_tag: str = "",
) -> str:
    """Build deterministic SHA-256 cache key for normalized explanation + prompt + criteria + reference."""
    norm_exp = " ".join(written_explanation.strip().lower().split())
    payload = {
        "prompt": " ".join(prompt.strip().split()),
        "hide": hide_missing_keywords,
        "criteria": [(c.name, round(c.weight, 4), tuple(c.required_keywords)) for c in criteria],
        "reference": " ".join(reference_explanation.strip().lower().split()),
        "model": model_tag.strip(),
        "explanation": norm_exp,
    }
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
    return f"plumora:rubric:cache:{digest}"


def get_cached_rubric_grade(cache_key: str) -> tuple[float, str, list[dict[str, Any]], str] | None:
    """Return cached (score, summary, criteria_results, source) tuple if present and valid."""
    raw = _cache_get(cache_key)
    if not raw:
        return None
    try:
        data = json.loads(raw)
        return (
            float(data["rubric_score"]),
            str(data["tutor_summary"]),
            list(data["criteria_results"]),
            str(data.get("grader_source", "llm_rubric_cached")),
        )
    except (ValueError, KeyError, TypeError):
        return None


def set_cached_rubric_grade(
    cache_key: str,
    *,
    rubric_score: float,
    tutor_summary: str,
    criteria_results: list[dict[str, Any]],
    grader_source: str,
    ttl_s: int = _CACHE_TTL_SECONDS,
) -> None:
    """Persist successful LLM rubric grade result in Redis cache."""
    raw = json.dumps(
        {
            "rubric_score": rubric_score,
            "tutor_summary": tutor_summary,
            "criteria_results": criteria_results,
            "grader_source": grader_source,
        },
        ensure_ascii=False,
    )
    _cache_set(cache_key, raw, ttl_s)


def should_use_deterministic_pregate(
    written_explanation: str,
    det_score: float,
    det_criteria: list[dict[str, Any]],
) -> bool:
    """Decide whether answer falls cleanly outside grey zone and needs 0 paid LLM tokens."""
    stripped = written_explanation.strip()
    if len(stripped) < 35:
        return True
    if det_score >= 0.95 and det_criteria and all(float(c.get("score", 0.0)) >= 0.90 for c in det_criteria):
        return True
    return det_score == 0.0 and len(stripped.split()) < 10


def _as_str_list(val: Any) -> list[str]:
    if not isinstance(val, list):
        return []
    return [str(x).strip() for x in val if str(x).strip()]


def normalize_criteria_results(
    raw_results: Any,
    criteria: list[RubricCriterion],
    fallback_score: float,
    *,
    hide_missing_keywords: bool,
) -> list[dict[str, Any]]:
    """Normalize compact or legacy LLM criteria results and always enforce DB criterion weights."""
    default_weight = round(1.0 / max(1, len(criteria)), 4)
    by_name = {c.name.strip().lower(): c for c in criteria}

    if not isinstance(raw_results, list) or len(raw_results) == 0:
        return [
            {
                "name": c.name,
                "weight": c.weight,
                "score": round(min(1.0, max(0.0, fallback_score)), 4),
                "matched_keywords": [],
                "missing_keywords": [] if hide_missing_keywords else list(c.required_keywords),
                "socratic_hint": c.socratic_hint,
            }
            for c in criteria
        ]

    normalized: list[dict[str, Any]] = []
    seen_indices: set[int] = set()
    idx_by_name = {c.name.strip().lower(): idx for idx, c in enumerate(criteria)}
    for pos, raw in enumerate(raw_results):
        if not isinstance(raw, dict):
            continue
        idx_raw = raw.get("i", pos)
        idx = int(idx_raw) if isinstance(idx_raw, (int, float)) else pos
        fallback_c = criteria[idx] if 0 <= idx < len(criteria) else (criteria[pos] if pos < len(criteria) else None)
        name = str(raw.get("name") or (fallback_c.name if fallback_c else f"Tiêu chí {pos + 1}")).strip()
        matched_c = fallback_c or by_name.get(name.lower())
        canonical_idx: int | None = None
        if matched_c is not None:
            canonical_idx = idx_by_name.get(matched_c.name.strip().lower())
            if canonical_idx is not None and canonical_idx in seen_indices:
                continue
            if canonical_idx is not None:
                seen_indices.add(canonical_idx)
            name = matched_c.name
            weight = matched_c.weight
        else:
            weight = default_weight

        raw_score_val = raw.get("s") if "s" in raw else raw.get("score", fallback_score)
        try:
            score = float(raw_score_val if raw_score_val is not None else fallback_score)
        except (TypeError, ValueError):
            score = fallback_score
        score = round(min(1.0, max(0.0, score)), 4)

        matched_kw = _as_str_list(raw.get("matched_keywords"))
        missing_kw = [] if hide_missing_keywords else _as_str_list(raw.get("missing_keywords"))

        raw_hint = raw.get("h") or raw.get("socratic_hint") or raw.get("feedback")
        hint_str = str(raw_hint).strip() if raw_hint else (
            matched_c.socratic_hint if matched_c and score < 1.0 else None
        )

        item: dict[str, Any] = {
            "name": name,
            "weight": weight,
            "score": score,
            "matched_keywords": matched_kw,
            "missing_keywords": missing_kw,
        }
        if hint_str:
            item["socratic_hint"] = hint_str
        normalized.append(item)

    for c_idx, c in enumerate(criteria):
        if c_idx not in seen_indices:
            omitted_item: dict[str, Any] = {
                "name": c.name,
                "weight": c.weight,
                "score": 0.0,
                "matched_keywords": [],
                "missing_keywords": [] if hide_missing_keywords else list(c.required_keywords),
            }
            if c.socratic_hint:
                omitted_item["socratic_hint"] = c.socratic_hint
            normalized.append(omitted_item)

    return normalized
