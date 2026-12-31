"""Dynamic Vietnamese Pedagogical Rationale Builder for Web Client recommendations."""

from __future__ import annotations

import hashlib
from collections.abc import Sequence

from plumora_rl.domain import EbbinghausMemoryModel, LearningMode

from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO

_ESTIMATED_MINUTES: dict[LearningMode, int] = {
    LearningMode.LEARN_NEW: 10,
    LearningMode.DEEP_PROBE: 8,
    LearningMode.CODE_PRACTICE: 12,
    LearningMode.SPACED_REVIEW: 3,
}

_CLUSTER_LABELS_VI: dict[str, str] = {
    "core": "Nền tảng SE",
    "backend": "Backend",
    "frontend": "Frontend",
    "devops": "DevOps",
    "data_engineering": "Data Engineering",
    "testing_qa": "Testing / QA",
}


def _pick_variant(seed_key: str, variants: Sequence[str]) -> str:
    """Select a deterministic, context-stable phrasing variant (zero LLM overhead)."""
    if not variants:
        return ""
    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    return variants[digest[0] % len(variants)]


class PedagogicalRationaleBuilder:
    """Generates warm, natural Vietnamese pedagogical rationale without ML/RL jargon."""

    @staticmethod
    def build_reason(
        *,
        target_node: ConceptNodeDTO,
        mode: LearningMode,
        all_nodes: Sequence[ConceptNodeDTO],
        comp_map: dict[str, UserNodeCompetencyDTO],
        retention: float,
        session_fatigue_signal: float = 0.0,
        cluster_pass_rate: float | None = None,
        fail_streak: int = 0,
        days_since_practice: float | None = None,
        guardrail_applied: bool = False,
        se_phase: str | None = None,
        recommended_cluster: str | None = None,
    ) -> str:
        """Build a concrete, personalized Vietnamese rationale for the recommended step."""
        title_by_slug = {n.concept_slug: n.title for n in all_nodes}
        comp = comp_map.get(target_node.concept_slug)
        depth_pct = round((comp.depth_level_norm if comp else 0.0) * 100)
        stability_s = comp.stability_s if comp else EbbinghausMemoryModel.INITIAL_STABILITY_DAYS
        est_min = _ESTIMATED_MINUTES.get(mode, 10)
        effective_fail_streak = max(int(fail_streak), int(getattr(comp, "fail_streak", 0)) if comp else 0)
        is_fatigued = session_fatigue_signal >= 0.45

        downstream = [n.title for n in all_nodes if target_node.concept_slug in n.prerequisites]
        prereq_titles = [title_by_slug.get(p, p) for p in target_node.prerequisites]
        seed_key = (
            f"{target_node.concept_slug}:{mode.name}:{target_node.tier}:"
            f"{int(is_fatigued)}:{min(effective_fail_streak, 3)}"
        )

        parts: list[str] = []

        if is_fatigued and mode in (LearningMode.LEARN_NEW, LearningMode.SPACED_REVIEW):
            parts.append("Nhịp vừa rồi hơi dày nên Plumi ưu tiên một bước nhẹ tay để bạn giữ trọn sự tự tin.")
        elif effective_fail_streak >= 2:
            parts.append("Mấy lượt gần đây hơi khoai — mình đổi nhịp chậm lại chút để gỡ chắc từng mắt xích nhé.")

        if mode == LearningMode.SPACED_REVIEW:
            ret_pct = round(retention * 100)
            next_s = round(EbbinghausMemoryModel.update_stability(stability_s, 0.9, passed=True), 1)
            elapsed_note = (
                f" sau {int(round(days_since_practice))} ngày chưa chạm lại"
                if days_since_practice is not None and days_since_practice >= 1.0
                else ""
            )
            parts.append(
                _pick_variant(
                    seed_key,
                    (
                        f"Ký ức về «{target_node.title}»{elapsed_note} đã xuống khoảng {ret_pct}%. Ôn gọn ~{est_min} phút là độ bền nhảy từ {stability_s:.1f} lên ~{next_s:.1f} ngày.",
                        f"Giữ mạch nhớ trước khi rơi sâu hơn: «{target_node.title}» đang ở ngưỡng {ret_pct}%{elapsed_note}. Chạm nhanh ~{est_min} phút để củng cố lại tới ~{next_s:.1f} ngày nhé.",
                        f"Đây là điểm ngọt để ôn «{target_node.title}» ({ret_pct}% còn lưu){elapsed_note}. Chỉ tốn ~{est_min} phút mà đỡ phải học lại từ đầu.",
                    ),
                )
            )
        elif mode == LearningMode.LEARN_NEW:
            if prereq_titles:
                prereq_str = ", ".join(prereq_titles[:2])
                parts.append(
                    _pick_variant(
                        seed_key,
                        (
                            f"Nền {prereq_str} đã thông rồi, giờ nối sang «{target_node.title}» (~{est_min} phút) rất mượt.",
                            f"Bạn đã mở khóa được «{target_node.title}» nhờ nắm {prereq_str}. Đọc Playbook và chốt bài kiểm nhanh (~{est_min} phút) nhé.",
                            f"Mắt xích tiếp theo khớp nhất sau {prereq_str} là «{target_node.title}». Dành ~{est_min} phút nắm bức tranh kiến trúc trước khi vào câu hỏi sâu.",
                        ),
                    )
                )
            else:
                parts.append(
                    _pick_variant(
                        seed_key,
                        (
                            f"«{target_node.title}» là viên gạch nền Tầng {target_node.tier} — khởi động từ đây sẽ giúp các bài sau dễ thở hơn nhiều (~{est_min} phút).",
                            f"Mình bắt đầu bằng «{target_node.title}» (Tầng {target_node.tier}) để dựng khung tư duy chuẩn ngay từ đầu (~{est_min} phút).",
                            f"«{target_node.title}» không đòi hỏi tiên quyết, rất hợp để lấy đà hôm nay. Đọc nhanh Playbook rồi làm kiểm tra ngắn nhé (~{est_min} phút).",
                        ),
                    )
                )
        elif mode == LearningMode.DEEP_PROBE:
            parts.append(
                _pick_variant(
                    seed_key,
                    (
                        f"Bạn đã lướt qua nền cơ bản của «{target_node.title}» ({depth_pct}%). Giờ mình thử vài tình huống thực chiến (~{est_min} phút) để nâng hẳn lên Hiểu bản chất.",
                        f"Ý chính của «{target_node.title}» bạn đã có ({depth_pct}%). Thử sức Đào sâu 5 tầng (~{est_min} phút) để khóa chặt phần đánh đổi kiến trúc nhé.",
                        f"Chặng này tập trung soi sâu vào «{target_node.title}» (từ {depth_pct}% lên 75%). Vừa đủ thử thách (~{est_min} phút) để bạn tự tin mở Lab.",
                    ),
                )
            )
        else:  # CODE_PRACTICE / Engineering Lab
            if depth_pct >= 75:
                parts.append(
                    _pick_variant(
                        seed_key,
                        (
                            f"Lý thuyết «{target_node.title}» đã vững ({depth_pct}%) rồi — vào Engineering Lab (~{est_min} phút) xử lý ca thực tế để chốt trọn 100% nhé.",
                            f"Phần hiểu bản chất «{target_node.title}» đạt {depth_pct}% rồi. Chỉ còn bài Lab ngắn (~{est_min} phút) nữa là bạn làm chủ hoàn toàn chủ đề này.",
                            f"Tay nghề đi cùng tư duy: cùng áp dụng «{target_node.title}» vào Engineering Lab (~{est_min} phút) để hoàn tất mốc 100% Làm chủ.",
                        ),
                    )
                )
            else:
                parts.append(
                    f"«{target_node.title}» đang ở {depth_pct}%. Mình hoàn tất Đào sâu 5 tầng lên tối thiểu 75% trước rồi hãy mở Lab để làm bài mượt hơn nhé."
                )

        if downstream and mode != LearningMode.SPACED_REVIEW and depth_pct < 75:
            preview = ", ".join(downstream[:2])
            extra = f" (+{len(downstream) - 2} bài)" if len(downstream) > 2 else ""
            parts.append(f"Xong mốc 75% là mở tiếp {preview}{extra}.")
        elif (
            se_phase == "specialization"
            and recommended_cluster in _CLUSTER_LABELS_VI
            and mode != LearningMode.SPACED_REVIEW
        ):
            parts.append(f"Thuộc nhánh {_CLUSTER_LABELS_VI[recommended_cluster]} trong SE Toàn diện.")
        elif guardrail_applied and cluster_pass_rate is not None and cluster_pass_rate < 0.55:
            parts.append("Plumi giữ ưu tiên theo đúng điều kiện tiên quyết để tránh hổng kiến thức.")

        return " ".join(parts)

    @staticmethod
    def build_decision_factors(
        *,
        target_node: ConceptNodeDTO,
        mode: LearningMode,
        all_nodes: Sequence[ConceptNodeDTO],
        comp_map: dict[str, UserNodeCompetencyDTO],
        retention: float,
        is_goal_node: bool = False,
        has_custom_goal: bool = False,
        session_fatigue_signal: float = 0.0,
        cluster_pass_rate: float | None = None,
        fail_streak: int = 0,
        days_since_practice: float | None = None,
        guardrail_applied: bool = False,
    ) -> list[str]:
        """Return 2-3 distinct adaptive RL signals not already repeated verbatim in reason_vi."""
        factors: list[str] = []
        comp = comp_map.get(target_node.concept_slug)
        downstream_count = sum(1 for n in all_nodes if target_node.concept_slug in n.prerequisites)
        total_nodes = len(all_nodes)
        mastered_count = sum(
            1
            for n in all_nodes
            if (nc := comp_map.get(n.concept_slug)) is not None
            and float(nc.depth_level_norm) >= (1.0 if n.has_code_challenge else 0.75)
        )
        placement_cleared = bool(getattr(comp, "placement_cleared", False)) if comp else False

        if has_custom_goal and is_goal_node:
            factors.append("Ưu tiên theo nhánh mục tiêu hiện tại của bạn")

        if session_fatigue_signal >= 0.45:
            factors.append(f"Tín hiệu mỏi ZPD ở mức {round(session_fatigue_signal * 100)}% → tự động giảm tải nhịp")
        elif cluster_pass_rate is not None:
            cluster_vi = _CLUSTER_LABELS_VI.get(target_node.sdlc_cluster, target_node.sdlc_cluster)
            factors.append(f"Độ chính xác cụm {cluster_vi}: {round(cluster_pass_rate * 100)}%")

        if days_since_practice is not None and days_since_practice >= 1.0 and mode == LearningMode.SPACED_REVIEW:
            factors.append(f"Đã cách lần ôn trước {int(round(days_since_practice))} ngày (Ebbinghaus < 60%)")
        elif fail_streak >= 2:
            factors.append(f"Ghi nhận chuỗi {fail_streak} lượt khó → chọn bước củng cố vừa sức")
        elif placement_cleared and mode == LearningMode.DEEP_PROBE:
            factors.append("Đã qua định vị đầu vào — bỏ qua phần cơ bản để vào thẳng kiểm chứng sâu")
        elif total_nodes - mastered_count == 1 and mode != LearningMode.SPACED_REVIEW:
            factors.append("Chủ đề chốt cuối cùng để hoàn tất toàn bộ lộ trình hiện tại")
        elif downstream_count >= 2:
            factors.append(f"Nút bản lề: mở khóa cùng lúc {downstream_count} chủ đề kế tiếp")
        elif total_nodes > 0:
            factors.append(f"Tiến độ lộ trình: {mastered_count}/{total_nodes} chủ đề đạt chuẩn")

        if guardrail_applied:
            factors.append("Đã qua lớp bảo vệ thứ tự tiên quyết & an toàn nhịp học")
        elif mode == LearningMode.SPACED_REVIEW and retention < 0.45:
            factors.append("Độ nhớ xuống vùng ưu tiên cao (< 45%) — nên ôn sớm")

        return factors[:3]

    @staticmethod
    def goal_summary_for_mode(mode: LearningMode, step_order: int = 1, same_as_prev: bool = False) -> tuple[int, str]:
        """Return (estimated_minutes, concise goal summary) differentiating multi-stage same-concept previews."""
        est = _ESTIMATED_MINUTES.get(mode, 10)
        prefix = f"Chặng {step_order} · " if same_as_prev else ""
        if mode == LearningMode.SPACED_REVIEW:
            return est, f"{prefix}Củng cố trí nhớ & kéo dài chu kỳ quên"
        if mode == LearningMode.LEARN_NEW:
            return est, f"{prefix}Nắm mô hình tư duy qua Playbook 5 phần"
        if mode == LearningMode.DEEP_PROBE:
            return est, (
                "Chặng nối tiếp · Kiểm chứng 5 tầng ngay sau Playbook"
                if same_as_prev
                else "Nâng bậc lên Hiểu bản chất (75%)"
            )
        return est, (
            "Chặng chốt · Thực hành Lab lên 100% Làm chủ"
            if same_as_prev
            else "Hoàn thiện thực hành Code đạt Làm chủ (100%)"
        )
