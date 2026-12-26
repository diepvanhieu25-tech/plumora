"""Canonical Playbook section heading normalization for Quick Check review guidance."""

from __future__ import annotations

CANONICAL_PLAYBOOK_SECTIONS: dict[int, str] = {
    1: "1. Mô hình Tư duy & Bài toán Doanh nghiệp",
    2: "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
    3: "3. Thực hành Production & Bẫy Phổ biến",
    4: "4. Từ khóa Tự học & Nguồn Chuẩn",
    5: "5. Câu hỏi Kiểm chứng Nhanh",
}

_LEGACY_SECTION_MAP: dict[str, str] = {
    "2. cơ chế hoạt động tầng sâu": CANONICAL_PLAYBOOK_SECTIONS[2],
    "4. các sự cố & bẫy phổ biến": CANONICAL_PLAYBOOK_SECTIONS[3],
    "5. bảng đánh đổi kiến trúc": CANONICAL_PLAYBOOK_SECTIONS[2],
}


def normalize_playbook_review_section(raw: str | None, fallback_idx: int = 2) -> str:
    """Map legacy Playbook review_section labels to current canonical headings; keep custom labels."""
    cleaned = str(raw or "").strip()
    if cleaned:
        return _LEGACY_SECTION_MAP.get(cleaned.lower(), cleaned)
    return CANONICAL_PLAYBOOK_SECTIONS.get(min(3, max(1, fallback_idx)), CANONICAL_PLAYBOOK_SECTIONS[2])
