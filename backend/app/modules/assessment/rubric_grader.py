"""LLM Rubric Grader Adapter + Upgraded Deterministic Fallback + Circuit Breaker (PL3-TUTOR-01)."""

from __future__ import annotations

import os
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any

_NEGATION_PREFIXES: tuple[str, ...] = (
    "không cần",
    "khong can",
    "bỏ qua",
    "bo qua",
    "tắt",
    "tat ",
    "vô dụng",
    "vo dung",
    "không dùng",
    "khong dung",
    "don't need",
    "do not need",
    "skip ",
    "disable ",
    "ignore ",
)

_BILINGUAL_SYNONYMS: dict[str, tuple[str, ...]] = {
    "index": ("chỉ mục", "chi muc", "b-tree", "btree"),
    "cache": ("bộ nhớ đệm", "bo nho dem", "caching", "redis"),
    "transaction": ("giao dịch", "giao dich", "acid", "rollback", "commit"),
    "idempotent": ("lũy đẳng", "luy dang", "idempotency", "chống lặp"),
    "timeout": ("hết thời gian", "quá thời gian", "ngắt kết nối"),
    "retry": ("thử lại", "thu lai", "backoff"),
    "lock": ("khóa", "khoa", "deadlock", "mutex", "for update"),
    "latency": ("độ trễ", "do tre", "p95", "chậm"),
    "throughput": ("thông lượng", "thong luong", "rps", "qps"),
    "stateless": ("không trạng thái", "khong trang thai", "jwt"),
    "stateful": ("có trạng thái", "co trang thai", "session"),
    "security": ("bảo mật", "bao mat", "xss", "csrf", "sqli"),
    "memory": ("bộ nhớ", "bo nho", "ram", "oom"),
    "container": ("docker", "cô lập", "co lap", "namespace", "cgroup"),
}


@dataclass(frozen=True)
class RubricCriterion:
    """Single weighted criterion in a GradingRubric."""

    name: str
    weight: float
    required_keywords: list[str]
    socratic_hint: str | None = None


@dataclass(frozen=True)
class RubricGradeResult:
    """Result of grading an open-ended Tier 3-5 answer."""

    rubric_score: float
    grader_source: str  # "llm_rubric" | "deterministic_fallback"
    tutor_summary: str
    criteria_results: list[dict[str, Any]]


class RubricGraderPort(ABC):
    """Port interface for Rubric-based open-ended grading + AI Tutor feedback."""

    @abstractmethod
    def grade(
        self,
        prompt: str,
        written_explanation: str,
        criteria: list[RubricCriterion],
        reference_explanation: str,
    ) -> tuple[float, str, list[dict[str, Any]], str]:
        """Return (rubric_score, tutor_summary, criteria_results, grader_source)."""


def _looks_like_rubric_copy_paste(written_explanation: str, criteria: list[RubricCriterion]) -> bool:
    """Detect answers copying Socratic prompt hints or Rubric criteria headers verbatim."""
    normalized = " ".join(written_explanation.lower().split())
    for c in criteria:
        if c.socratic_hint:
            hint_norm = " ".join(c.socratic_hint.lower().split())
            if len(hint_norm) >= 18 and hint_norm in normalized:
                return True
    if written_explanation.count("?") >= 2:
        for c in criteria:
            name_norm = " ".join(c.name.lower().split())
            if len(name_norm) >= 12 and name_norm in normalized:
                return True
    return False


def _matches_reference_explanation(written_explanation: str, reference_explanation: str) -> bool:
    """Check high token overlap against official CMS reference_explanation to prevent false 0.0."""
    ref_tokens = {w for w in re.findall(r"[\w]{3,}", reference_explanation.lower()) if w}
    if len(ref_tokens) < 5:
        return False
    written_tokens = {w for w in re.findall(r"[\w]{3,}", written_explanation.lower()) if w}
    return (len(written_tokens & ref_tokens) / len(ref_tokens)) >= 0.72


def _keyword_matches_without_negation(normalized_text: str, kw: str) -> bool:
    """Check if kw (or a bilingual synonym) appears in normalized_text without immediate negation."""
    candidates = [kw.lower()]
    for base, syns in _BILINGUAL_SYNONYMS.items():
        if base in kw.lower():
            candidates.extend(syns)

    for term in candidates:
        escaped = re.escape(term)
        pattern = re.compile(rf"(?<!\w){escaped}(?!\w)" if term.isalnum() else escaped)
        for match in pattern.finditer(normalized_text):
            window_start = max(0, match.start() - 24)
            preceding = normalized_text[window_start : match.start()].strip()
            if any(preceding.endswith(neg.strip()) or neg in preceding for neg in _NEGATION_PREFIXES):
                continue
            return True
    return False


class DeterministicRubricGrader(RubricGraderPort):
    """Offline-safe deterministic Rubric grader with bilingual synonyms, negation check & Socratic hints."""

    def grade(
        self,
        prompt: str,
        written_explanation: str,
        criteria: list[RubricCriterion],
        reference_explanation: str,
        *,
        hide_missing_keywords: bool = False,
    ) -> tuple[float, str, list[dict[str, Any]], str]:
        _ = prompt
        normalized = written_explanation.lower().strip()
        if _looks_like_rubric_copy_paste(written_explanation, criteria):
            zero_items = [
                {
                    "name": c.name,
                    "weight": c.weight,
                    "score": 0.0,
                    "matched_keywords": [],
                    "missing_keywords": [] if hide_missing_keywords else list(c.required_keywords),
                    **({"socratic_hint": c.socratic_hint} if c.socratic_hint else {}),
                }
                for c in criteria
            ]
            return (
                0.0,
                "Câu trả lời đang sao chép lại tiêu đề tiêu chí hoặc câu hỏi gợi ý trong Rubric thay vì tự giải thích cơ chế kỹ thuật. Hãy viết lời giải thích nguyên nhân và cách khắc phục bằng ngôn ngữ của bạn.",
                zero_items,
                "deterministic_fallback",
            )
        words = [w for w in re.split(r"\s+", normalized) if w]
        has_explanation_structure = len(words) >= 6 and len(normalized) >= 28

        total_score = 0.0
        criteria_results: list[dict[str, Any]] = []
        missing_names: list[str] = []
        socratic_hints: list[str] = []

        for c in criteria:
            kws = [k.lower() for k in c.required_keywords]
            matched = [k for k in kws if _keyword_matches_without_negation(normalized, k)]
            missing = [k for k in kws if k not in matched]
            ratio = len(matched) / max(1, len(kws))

            if ratio >= 0.5 or len(matched) >= 2:
                s_j = 1.0 if has_explanation_structure else 0.5
            elif ratio > 0.0:
                s_j = 0.5
            else:
                s_j = 0.0

            if s_j < 1.0:
                missing_names.append(c.name)
                if c.socratic_hint:
                    socratic_hints.append(c.socratic_hint)

            total_score += c.weight * s_j
            item: dict[str, Any] = {
                "name": c.name,
                "weight": c.weight,
                "score": s_j,
                "matched_keywords": matched,
                "missing_keywords": [] if (hide_missing_keywords and s_j < 1.0) else missing,
            }
            if hide_missing_keywords and s_j < 1.0:
                item["socratic_hint"] = (
                    c.socratic_hint
                    or f"Hãy phân tích sâu hơn về khía cạnh '{c.name}' bằng câu giải thích hoàn chỉnh."
                )
            elif c.socratic_hint:
                item["socratic_hint"] = c.socratic_hint
            criteria_results.append(item)

        rubric_score = round(min(1.0, max(0.0, total_score)), 4)
        if rubric_score >= 0.75:
            tutor_summary = (
                f"Bài giải thích đạt {int(rubric_score * 100)}% theo biểu điểm Rubric. "
                f"Gợi ý chuẩn: {reference_explanation}"
            )
        elif hide_missing_keywords:
            hint_text = (
                " ".join(socratic_hints[:2])
                if socratic_hints
                else f"Hãy xem lại các khía cạnh: {', '.join(missing_names) or 'cơ chế cốt lõi'} và giải thích rõ nguyên nhân – hệ quả."
            )
            tutor_summary = (
                f"Bài giải thích mới đạt {int(rubric_score * 100)}%. "
                f"Gợi mở Socratic cho lượt thử lại: {hint_text}"
            )
        else:
            missing_str = ", ".join(missing_names) if missing_names else "chi tiết kỹ thuật cốt lõi"
            tutor_summary = (
                f"Bài giải thích mới đạt {int(rubric_score * 100)}%, còn thiếu ý ở: {missing_str}. "
                f"Hướng dẫn tham khảo: {reference_explanation}"
            )

        return rubric_score, tutor_summary, criteria_results, "deterministic_fallback"


class LlmRubricGraderAdapter(RubricGraderPort):
    """External LLM Rubric Adapter (default 8.0s timeout via PLUMORA_LLM_TIMEOUT_S); fails over via CircuitBreaker when offline."""

    def __init__(self, timeout_s: float | None = None) -> None:
        if timeout_s is not None:
            self.timeout_s = timeout_s
        else:
            self.timeout_s = float(os.environ.get("PLUMORA_LLM_TIMEOUT_S", "8.0"))

    def grade(
        self,
        prompt: str,
        written_explanation: str,
        criteria: list[RubricCriterion],
        reference_explanation: str,
        *,
        hide_missing_keywords: bool = False,
    ) -> tuple[float, str, list[dict[str, Any]], str]:
        from app.shared.llm_gateway import SharedLlmGatewayAdapter

        socratic_rule = (
            "SOCRATIC MODE ACTIVE: Do NOT reveal exact missing keywords or the reference answer in "
            "tutor_summary or missing_keywords. Ask 1-2 concise Vietnamese Socratic guiding questions."
            if hide_missing_keywords
            else "Provide clear Vietnamese constructive feedback referencing the missing criteria."
        )
        system_prompt = (
            "You are a fair Software Engineering educational rubric grader. Evaluate the student's "
            "explanation semantically against each weighted criterion using reference_explanation as ground truth. "
            "Award 1.0 to a criterion when the student accurately covers its core technical mechanism or fix "
            "(including concise, direct explanations consistent with reference_explanation), 0.5 when partially "
            "covered, and 0.0 only when missing or technically incorrect. Only penalize as keyword stuffing when "
            "the answer is merely a raw disconnected list of keywords or copies Socratic hints/questions verbatim "
            "without stating the cause or solution. "
            f"{socratic_rule} "
            "Return JSON with keys: rubric_score (float 0..1), tutor_summary (string), "
            "criteria_results (list of objects with keys: name, weight, score, matched_keywords, "
            "missing_keywords, socratic_hint)."
        )
        user_payload = {
            "prompt": prompt,
            "written_explanation": written_explanation,
            "hide_missing_keywords": hide_missing_keywords,
            "criteria": [
                {
                    "name": c.name,
                    "weight": c.weight,
                    "required_keywords": c.required_keywords,
                    "socratic_hint": c.socratic_hint,
                }
                for c in criteria
            ],
            "reference_explanation": reference_explanation,
        }
        gw = SharedLlmGatewayAdapter(timeout_s=self.timeout_s)
        res = gw.call_json(
            caller_feature="semantic_rubric_grader",
            system_prompt=system_prompt,
            user_payload=user_payload,
            temperature=0.1,
        )
        if not res.ok or res.payload is None:
            raise ConnectionError(res.error or "External LLM API unavailable; falling back.")

        graded = res.payload
        raw_score = float(graded["rubric_score"])
        if not (0.0 <= raw_score <= 1.0):
            raise ValueError(f"LLM rubric_score out of bounds: {raw_score}")
        tutor_summary = str(graded.get("tutor_summary", "")).strip()
        if not tutor_summary:
            raise ValueError("LLM response missing tutor_summary")
        raw_crit_results = graded.get("criteria_results")
        crit_results = _normalize_criteria_results(
            raw_crit_results,
            criteria,
            raw_score,
            hide_missing_keywords=hide_missing_keywords,
        )
        weight_sum = sum(max(0.0, float(c.get("weight", 0.0))) for c in crit_results)
        if weight_sum > 0.0:
            recomputed_score = round(
                min(
                    1.0,
                    max(
                        0.0,
                        sum(
                            max(0.0, float(c.get("weight", 0.0))) * float(c.get("score", 0.0))
                            for c in crit_results
                        )
                        / weight_sum,
                    ),
                ),
                4,
            )
        else:
            recomputed_score = round(raw_score, 4)

        if (
            recomputed_score < 0.75
            and not _looks_like_rubric_copy_paste(written_explanation, criteria)
            and _matches_reference_explanation(written_explanation, reference_explanation)
        ):
            det_score, det_summary, det_crit, _ = DeterministicRubricGrader().grade(
                prompt=prompt,
                written_explanation=written_explanation,
                criteria=criteria,
                reference_explanation=reference_explanation,
                hide_missing_keywords=hide_missing_keywords,
            )
            if det_score >= 0.75:
                return det_score, det_summary, det_crit, "deterministic_fallback"
        return recomputed_score, tutor_summary, crit_results, "llm_rubric"


def _as_str_list(val: Any) -> list[str]:
    if not isinstance(val, list):
        return []
    return [str(x).strip() for x in val if str(x).strip()]


def _normalize_criteria_results(
    raw_results: Any,
    criteria: list[RubricCriterion],
    fallback_score: float,
    *,
    hide_missing_keywords: bool,
) -> list[dict[str, Any]]:
    """Guarantee every criteria_results entry has complete typed fields so UI never crashes."""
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
    for idx, raw in enumerate(raw_results):
        if not isinstance(raw, dict):
            continue
        fallback_c = criteria[idx] if idx < len(criteria) else None
        name = str(raw.get("name") or (fallback_c.name if fallback_c else f"Tiêu chí {idx + 1}")).strip()
        matched_c = by_name.get(name.lower()) or fallback_c

        try:
            weight = float(raw["weight"]) if raw.get("weight") is not None else (
                matched_c.weight if matched_c is not None else default_weight
            )
        except (TypeError, ValueError):
            weight = matched_c.weight if matched_c is not None else default_weight

        try:
            score = float(raw.get("score", fallback_score))
        except (TypeError, ValueError):
            score = fallback_score
        score = round(min(1.0, max(0.0, score)), 4)

        matched_kw = _as_str_list(raw.get("matched_keywords"))
        missing_kw = [] if hide_missing_keywords else _as_str_list(raw.get("missing_keywords"))

        raw_hint = raw.get("socratic_hint") or raw.get("feedback")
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

    return normalized


class CircuitBreakerRubricService:
    """Wraps primary LLM Rubric Adapter with Circuit Breaker -> DeterministicRubricGrader fallback."""

    def __init__(
        self,
        primary: RubricGraderPort,
        fallback: RubricGraderPort,
        failure_threshold: int = 2,
        reset_timeout_s: float = 30.0,
    ) -> None:
        self.primary = primary
        self.fallback = fallback
        self.failure_threshold = failure_threshold
        self.reset_timeout_s = reset_timeout_s
        self._failures = 0
        self._opened_at: float | None = None

    def grade_with_fallback(
        self,
        prompt: str,
        written_explanation: str,
        criteria: list[RubricCriterion],
        reference_explanation: str,
        *,
        hide_missing_keywords: bool = False,
    ) -> RubricGradeResult:
        now = time.monotonic()
        circuit_open = (
            self._opened_at is not None and (now - self._opened_at) < self.reset_timeout_s
        )
        if not circuit_open:
            try:
                if isinstance(self.primary, LlmRubricGraderAdapter):
                    score, summary, crit_res, source = self.primary.grade(
                        prompt,
                        written_explanation,
                        criteria,
                        reference_explanation,
                        hide_missing_keywords=hide_missing_keywords,
                    )
                else:
                    score, summary, crit_res, source = self.primary.grade(
                        prompt,
                        written_explanation,
                        criteria,
                        reference_explanation,
                    )
                self._failures = 0
                self._opened_at = None
                return RubricGradeResult(
                    rubric_score=score,
                    grader_source=source,
                    tutor_summary=summary,
                    criteria_results=crit_res,
                )
            except Exception:  # noqa: BLE001
                self._failures += 1
                if self._failures >= self.failure_threshold:
                    self._opened_at = now

        if isinstance(self.fallback, DeterministicRubricGrader):
            score, summary, crit_res, source = self.fallback.grade(
                prompt,
                written_explanation,
                criteria,
                reference_explanation,
                hide_missing_keywords=hide_missing_keywords,
            )
        else:
            score, summary, crit_res, source = self.fallback.grade(
                prompt,
                written_explanation,
                criteria,
                reference_explanation,
            )
        return RubricGradeResult(
            rubric_score=score,
            grader_source=source,
            tutor_summary=summary,
            criteria_results=crit_res,
        )
