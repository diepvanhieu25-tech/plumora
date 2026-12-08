# Kế hoạch Thiết kế lại Back-Office Slim Rail & Studio CMS 2 Cấp (`Plumora v10.2` — `D-67`)

- **Phiên bản mục tiêu:** `v10.2.0`
- **Nhánh thực thi:** `feat/v10-backoffice-dag-rl-v6`
- **Trạng thái Gate 1:** **APPROVED** (`/goal lên kế hoạch chi tiết rồi bắt đầu triển khai cập nhật` — `2026-12-08`)
- **Quyết định Kiến trúc liên quan:** `D-67` tại [decisions.md](decisions.md)

---

## 1. Bảng Theo dõi Tiến độ (`Slice Ledger`)

| Slice | Nội dung chính | AC IDs | Trạng thái | Kết quả kiểm chứng |
| --- | --- | --- | --- | --- |
| `SLICE-1` | Tài liệu `D-67` + Khôi phục **Floating Deep Emerald-Pine Slim Icon Rail** (`68px`, `#143C29`, `rounded-[26px]`, active `#30BE5B`, hover tooltips tiếng Việt, `0` `transition-all`) | `AC-V102-01` | `DONE` | `BackOfficeAppShell.tsx` (`68px` desktop rail, `bo-nav-*` intact, `0` `transition-all`) |
| `SLICE-2` | Gom Toolbar CMS thành 1 dòng gọn (`ExpertDomainsToolbar`) + mở rộng `StudioSubTab` thêm `'playbook'` + nâng cấp `ConceptAuthoringStepper` thành **2-Level Workspace Switcher & Concept Context Strip** | `AC-V102-02`..`04` | `DONE` | 1-row toolbar + 2-level switcher + `cms-studio-context-bar` + `cms-unsaved-dag-guard` |
| `SLICE-3` | Tạo `ConceptPlaybookEditor` full-width (Chia đôi Markdown/Xem trước + Quick Checks); nới rộng `ExpertDagCanvas` 2 cột thoáng chữ; tinh gọn `ExpertNodeInspectorPanel` chỉ giữ Cấu trúc & CTA Studio; mặc định DSL `visual`; khử chọn lặp Concept ở sub-tabs | `AC-V102-05`..`07` | `DONE` | Full-width `ConceptPlaybookEditor`, 2-col DAG cards, structural Inspector, default `'visual'` DSL, `embedded` deduplication |
| `SLICE-4` | Cập nhật tests + build (`<= 550 LOC`), rebuild Docker `frontend`, `7/7 ./scripts/ci_check.sh`, Chromium Desktop `1440×900` + Mobile `390×844` visual audit, Independent Gate 3 4-Axis Review | `AC-V102-08` | `DONE` | `7/7 ./scripts/ci_check.sh && git diff --check` EXIT 0 (`158/158` Backend pytest, `22/22` RL pytest, `19/19` Vitest `80/80`), `8/8` Chromium screenshots PASS (`0` console errors, `0px` overflow), **Independent Gate 3 Closure `PASS` (`4d940c5f`, 0 P0/P1/P2 remaining)** |

---

## 2. Tiêu chí Nghiệm thu (`AC-V102-01`..`08`)

- `AC-V102-01`: `BackOfficeAppShell` dùng Floating Slim Icon Rail (`w-[68px]`, `#143C29`, bo góc `rounded-[26px]`, tooltip hover tiếng Việt, giữ đủ `bo-nav-*`, không dùng `transition-all`).
- `AC-V102-02`: `ExpertDomainsToolbar` hiển thị 5 chuyên ngành dạng chip ngắn trên **1 hàng**, nút `+ Lĩnh vực`, version/edge badge và các nút thao tác đồ thị chỉ hiện ở `Bản đồ DAG`.
- `AC-V102-03`: CMS tách rõ 2 cấp: **Cấp Lĩnh vực** (`Bản đồ DAG`, `Kiểm duyệt & Mục tiêu`) và **Cấp Studio Chủ đề** (`1. Playbook`, `2. Sơ đồ DSL`, `3. Câu hỏi 5 Tầng`, `4. Code Lab`) kèm 1 Context Bar chọn chủ đề + nút `Xuất bản lên Learn`.
- `AC-V102-04`: Cảnh báo `cms-unsaved-dag-guard` hiển thị sạch sẽ khi mở Bước 2–4 trên node nháp chưa lưu server; chuyển tab không bật nhầm modal hủy đồ thị.
- `AC-V102-05`: Playbook có không gian `ConceptPlaybookEditor` toàn chiều ngang (hỗ trợ Chia đôi Soạn thảo / Xem trước + Quick Checks); `ExpertNodeInspectorPanel` tinh gọn chỉ quản lý thuộc tính, cạnh tiên quyết & nút `"Mở Studio Biên soạn Chủ đề"`.
- `AC-V102-06`: `ExpertDagCanvas` hiển thị 2 cột thẻ thoáng chữ (hiện rõ `slug`, tiêu đề, `In/Out`, `Đề/5`, `Code` và nút jump `"Biên soạn →"`).
- `AC-V102-07`: `DiagramDslEditor` mở mặc định chế độ `Biểu mẫu trực quan`; bỏ hoàn toàn dropdown chọn Lĩnh vực/Khái niệm lặp bên trong `DiagramDslEditor`, `ExpertQuestionsPage`, `ExpertChallengeMetadataBar` khi `embedded={true}`.
- `AC-V102-08`: Tất cả file production `<= 550 LOC`, `7/7 ./scripts/ci_check.sh && git diff --check` PASS, Chromium Desktop/Mobile `0` lỗi/`0px` tràn ngang, và Gate 3 Independent 4-Axis Review `PASS`.
