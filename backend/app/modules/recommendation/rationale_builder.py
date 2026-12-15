"""Dynamic Vietnamese Pedagogical Rationale Builder for Web Client recommendations."""

from __future__ import annotations

from collections.abc import Sequence

from plumora_rl.domain import EbbinghausMemoryModel, LearningMode

from app.shared.contracts.dtos import ConceptNodeDTO, UserNodeCompetencyDTO

_ESTIMATED_MINUTES: dict[LearningMode, int] = {
    LearningMode.LEARN_NEW: 10,
    LearningMode.DEEP_PROBE: 8,
    LearningMode.CODE_PRACTICE: 12,
    LearningMode.SPACED_REVIEW: 3,
}


class PedagogicalRationaleBuilder:
    """Generates learner-friendly Vietnamese pedagogical rationale without ML/RL jargon."""

    @staticmethod
    def build_reason(
        *,
        target_node: ConceptNodeDTO,
        mode: LearningMode,
        all_nodes: Sequence[ConceptNodeDTO],
        comp_map: dict[str, UserNodeCompetencyDTO],
        retention: float,
    ) -> str:
        """Build a concrete, personalized Vietnamese rationale for the recommended step."""
        title_by_slug = {n.concept_slug: n.title for n in all_nodes}
        comp = comp_map.get(target_node.concept_slug)
        depth_pct = round((comp.depth_level_norm if comp else 0.0) * 100)
        stability_s = comp.stability_s if comp else EbbinghausMemoryModel.INITIAL_STABILITY_DAYS
        est_min = _ESTIMATED_MINUTES.get(mode, 10)

        # Find downstream nodes unlocked directly by target_node
        downstream = [
            n.title
            for n in all_nodes
            if target_node.concept_slug in n.prerequisites
        ]
        prereq_titles = [title_by_slug.get(p, p) for p in target_node.prerequisites]

        parts: list[str] = []

        if mode == LearningMode.SPACED_REVIEW:
            ret_pct = round(retention * 100)
            next_s = round(EbbinghausMemoryModel.update_stability(stability_s, 0.9, passed=True), 1)
            parts.append(
                f"Độ nhớ ước tính của «{target_node.title}» đang giảm còn {ret_pct}% (< 60%). "
                f"Chỉ cần ôn tập nhanh (~{est_min} phút) để củng cố độ bền trí nhớ từ "
                f"{stability_s:.1f} ngày lên ~{next_s:.1f} ngày."
            )
        elif mode == LearningMode.LEARN_NEW:
            if prereq_titles:
                prereq_str = ", ".join(prereq_titles[:2])
                parts.append(
                    f"Bạn đã hoàn thành nền tảng {prereq_str} nên «{target_node.title}» đã sẵn sàng."
                )
            else:
                parts.append(
                    f"«{target_node.title}» là khái niệm nền tảng gốc Tầng {target_node.tier}, "
                    f"thích hợp để bắt đầu ngay."
                )
            parts.append(
                f"Hãy đọc Playbook lý thuyết và làm bài kiểm tra nền tảng (~{est_min} phút)."
            )
        elif mode == LearningMode.DEEP_PROBE:
            parts.append(
                f"Bạn đã nắm mức cơ bản ({depth_pct}%) của «{target_node.title}». "
                f"Hãy đào sâu qua tình huống thực tế và đánh đổi kiến trúc (~{est_min} phút) "
                f"để đạt chuẩn Hiểu bản chất (75%)."
            )
        else:  # CODE_PRACTICE / Engineering Lab
            if depth_pct >= 75:
                parts.append(
                    f"Bạn đã đạt chuẩn Hiểu bản chất ({depth_pct}%) của «{target_node.title}». "
                    f"Hãy hoàn thành Engineering Lab thực chiến (~{est_min} phút) để chạm mức Làm chủ 100%."
                )
            else:
                parts.append(
                    f"Bạn đang ở mức {depth_pct}% của «{target_node.title}». "
                    f"Hãy hoàn tất Đào sâu 5 tầng (>= 75%) trước khi mở khóa Engineering Lab."
                )

        if downstream and mode != LearningMode.SPACED_REVIEW and depth_pct < 75:
            preview = ", ".join(downstream[:2])
            extra = f" và {len(downstream) - 2} chủ đề khác" if len(downstream) > 2 else ""
            parts.append(f"Đạt chuẩn Hiểu bản chất (75%) ở chủ đề này sẽ mở khóa: {preview}{extra}.")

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
    ) -> list[str]:
        """Return 2-3 concise, learner-friendly adaptive factors explaining why RL prioritized this step."""
        factors: list[str] = []
        comp = comp_map.get(target_node.concept_slug)
        depth_pct = round((comp.depth_level_norm if comp else 0.0) * 100)
        downstream = [n.title for n in all_nodes if target_node.concept_slug in n.prerequisites]
        total_nodes = len(all_nodes)
        mastered_count = sum(
            1
            for n in all_nodes
            if (nc := comp_map.get(n.concept_slug)) is not None
            and float(nc.depth_level_norm) >= (1.0 if n.has_code_challenge else 0.75)
        )
        remaining_unmastered = max(0, total_nodes - mastered_count)

        if has_custom_goal and is_goal_node:
            factors.append("Nằm trên nhánh mục tiêu ưu tiên bạn đã cam kết")

        if mode == LearningMode.SPACED_REVIEW:
            factors.append(f"Độ bền trí nhớ đang giảm còn {round(retention * 100)}% (ngưỡng nhắc ôn 60%)")
            factors.append("Ôn tập chuyển giao 3 phút giúp củng cố trí nhớ dài hạn")
        elif mode == LearningMode.LEARN_NEW:
            if remaining_unmastered == 1:
                factors.append("Chủ đề cuối cùng để hoàn tất toàn bộ lộ trình — bạn đã đủ mọi điều kiện tiên quyết")
            else:
                factors.append(
                    f"Đã đủ điều kiện tiên quyết (tiến độ lộ trình: {mastered_count}/{total_nodes} chủ đề)"
                )
            if downstream:
                factors.append(f"Mở khóa trực tiếp {len(downstream)} chủ đề chuyên sâu tiếp theo")
        elif mode == LearningMode.DEEP_PROBE:
            factors.append(f"Đang ở mức {depth_pct}% — tối ưu nhất để nâng lên chuẩn Hiểu bản chất (75%)")
            if downstream:
                factors.append(f"Đạt 75% sẽ mở khóa: {', '.join(downstream[:2])}")
        else:
            if depth_pct >= 75:
                factors.append(f"Đã đạt chuẩn lý thuyết ({depth_pct}%), hoàn thành Engineering Lab sẽ đạt 100% Làm chủ")
            else:
                factors.append(f"Đang ở mức {depth_pct}% — cần củng cố lên 75% trước khi hoàn tất Lab")

        return factors[:3]

    @staticmethod
    def goal_summary_for_mode(mode: LearningMode) -> tuple[int, str]:
        """Return (estimated_minutes, concise goal summary) for planned path preview."""
        est = _ESTIMATED_MINUTES.get(mode, 10)
        if mode == LearningMode.SPACED_REVIEW:
            return est, "Củng cố trí nhớ & kéo dài chu kỳ quên"
        if mode == LearningMode.LEARN_NEW:
            return est, "Nắm mô hình tư duy qua Playbook 5 phần"
        if mode == LearningMode.DEEP_PROBE:
            return est, "Nâng bậc lên Hiểu bản chất (75%)"
        return est, "Hoàn thiện thực hành Code đạt Làm chủ (100%)"
