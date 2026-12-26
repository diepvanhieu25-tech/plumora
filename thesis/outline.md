# DÀN Ý CHI TIẾT BÁO CÁO ĐỒ ÁN TỐT NGHIỆP — HỆ THỐNG PLUMORA

- **Tên đề tài chính thức:** **HỆ THỐNG QUẢN LÝ VÀ KHUYẾN NGHỊ LỘ TRÌNH CÁ NHÂN HÓA (ADAPTIVE LEARNING) ỨNG DỤNG MÔ HÌNH HỌC TĂNG CƯỜNG (REINFORCEMENT LEARNING)**
- **Tên tiếng Anh:** *Plumora: Adaptive Learning-Path Management and Recommendation System Using Graph Reinforcement Learning*
- **Sinh viên thực hiện:** Diệp Văn Hiếu — MSSV: `22115053122316` — Lớp: `22T3`
- **Thông tin trường/khoa/GVHD:** `[ĐIỀN TÊN TRƯỜNG]`, `[ĐIỀN TÊN KHOA]`, `[ĐIỀN HỌ TÊN GIẢNG VIÊN HƯỚNG DẪN]`, `[ĐIỀN THÁNG/NĂM BẢO VỆ]`

> **Nguyên tắc chọn lọc nội dung:**
> - Báo cáo được trình bày nhất quán như một hệ thống hoàn chỉnh (**Plumora**), **lược bỏ** nhật ký phiên bản nội bộ (`v11.0`..`v11.3`), mã quyết định nội bộ (`D-01..76`, `AC-V11.x`), lịch sử sửa lỗi/refactor và tên file kiểm thử nội bộ.
> - Tập trung sâu vào **trục SDLC, System Design, Đồ thị tri thức (DAG), Mô hình học tăng cường đồ thị (`GNN-PPO`), Suy giảm trí nhớ Ebbinghaus và Kiểm chứng thực nghiệm**.
> - Cơ sở dữ liệu đặc tả chi tiết **21 bảng nghiệp vụ cốt lõi** và **1 bảng tổng hợp các bảng hạ tầng** (bao phủ 100% toàn bộ `31` bảng thực tế trên 4 schema PostgreSQL 16).
> - Số liệu AI/RL phân định rõ ràng giữa **kết quả đo trong môi trường mô phỏng** với **hiệu quả thực nghiệm trên người học thật**.

---

## 1. Phần Thủ tục đầu báo cáo *(đánh số trang La Mã `i, ii, iii...`, trang bìa & phụ bìa không đánh số)*
- **Trang bìa & Trang phụ bìa:** Quốc hiệu / Tên trường (`[ĐIỀN TÊN TRƯỜNG]`), Khoa (`[ĐIỀN TÊN KHOA]`), tên đề tài chính thức (Tiếng Việt & Tiếng Anh), thông tin sinh viên (`Diệp Văn Hiếu – 22115053122316 – Lớp 22T3`), giảng viên hướng dẫn (`[ĐIỀN HỌ TÊN GIẢNG VIÊN HƯỚNG DẪN]`), thời gian bảo vệ (`[ĐIỀN THÁNG/NĂM BẢO VỆ]`).
- **Trang nhận xét:** Mẫu nhận xét & đánh giá của Giảng viên hướng dẫn (GVHD) và Giảng viên phản biện (GVPB).
- **Lời cảm ơn & Lời cam đoan:** Cảm ơn GVHD, Khoa và Nhà trường; cam đoan tính nguyên bản, trung thực khoa học và minh bạch dữ liệu thực nghiệm.
- **Tóm tắt (Abstract — ~1 trang):** Trình bày súc tích bối cảnh bài toán cá nhân hóa học tập Kỹ sư Phần mềm (SE), kiến trúc giải pháp (React 19 SPA, 4 Microservices FastAPI, PostgreSQL 16 4-Schema, Redis 7 Streams, Zero-Torch `GNN-PPO` & Isolated Code Sandbox), chức năng chính theo 3 vai trò (`Learner`, `Expert`, `Admin`) và kết quả thực nghiệm nổi bật.
- **Hệ thống danh mục:**
  - Mục lục tự động (3 cấp)
  - Danh mục bảng biểu (`Bảng 0.1`, `Bảng 1.1`..`1.7`, `Bảng 2.1`..`2.36`, `Bảng 3.1`..`3.6`)
  - Danh mục hình vẽ (`Hình 2.1`..`2.29`, `Hình 3.1a`..`3.1e`, `Hình 3.2`..`3.19`)
  - Danh mục chữ viết tắt (Tiếng Việt & Tiếng Anh — `Bảng 0.1`: AI, API, CSDL, DAG, DQN, ERD, GNN, JWT, KG, KL, LLM, MCQ, NFR, OAuth, ORM, PPO, RBAC, RL, SDLC, SE, SPA, SSoT, UoW, ZPD)

---

## 2. Phần Mở đầu *(bắt đầu đánh số trang Ả Rập `1, 2, 3...`)*
1. **Tổng quan đề tài:** Thực trạng học Kỹ sư Phần mềm hiện nay (lộ trình tĩnh đồng phục cho mọi người, học lướt lý thuyết/trắc nghiệm bề mặt không kiểm chứng hiểu sâu, hiện tượng quên dài hạn, và khoảng trống kỹ năng đánh giá mã nguồn/xử lý sự cố trong bối cảnh AI sinh mã).
2. **Mục tiêu đề tài:**
   - *Mục tiêu hệ thống phần mềm:* Xây dựng nền tảng quản lý và khuyến nghị học tập Dual-Portal (`Learn Portal` & `Back-Office CMS / AI Ops`) theo kiến trúc 4 Microservices cô lập, đảm bảo tính tuần tự sư phạm và môi trường thực hành mã nguồn cô lập an toàn.
   - *Mục tiêu thuật toán AI/RL:* Thiết kế môi trường mô phỏng học viên đa cụm 14 chiều không rò rỉ tham số ẩn (*Zero-Leakage*), huấn luyện mô hình `GNN-PPO` có khả năng chuyển giao *Zero-Shot* sang đồ thị tri thức mới, kết hợp suy giảm trí nhớ *Ebbinghaus*, rào chắn mệt mỏi ZPD và cơ chế học tăng cường trực tuyến an toàn (`Safe Micro-batch Online RL`).
3. **Đối tượng và phạm vi nghiên cứu:**
   - *Đối tượng:* Đồ thị tri thức (DAG), Học tăng cường Đồ thị (`GNN-PPO`), đường cong quên *Ebbinghaus*, kiến trúc Microservices / Clean Architecture, chấm tự luận theo Rubric (LLM + Fallback tất định) và Sandbox thực thi mã cô lập.
   - *Phạm vi triển khai:* `33` khái niệm SE cốt lõi trên `5` cụm chuyên ngành (`backend`, `frontend`, `devops`, `data_engineering`, `testing_qa`), `6` Goal Blueprints (gồm chế độ thích ứng liên cụm và 5 lộ trình chuyên sâu), `275` câu hỏi 5 tầng, `33` Engineering Labs (`15 code_fix`, `10 pr_review`, `8 incident_triage`), đồ thị kiểm thử giữ ngoài `10` nút (`Zero-Shot`), triển khai qua Docker Compose cục bộ và bản thử nghiệm Google Cloud Platform (`Caddy 2.8` HTTPS tự động, `9` container).
   - *Ngoài phạm vi:* Thương mại hóa/thanh toán, thử nghiệm lâm sàng quy mô lớn dài hạn trên người học thật (hệ thống cung cấp sẵn phân hệ thu thập và xuất dữ liệu Pilot Study phục vụ đánh giá giai đoạn sau), và vận hành Kubernetes đa cụm thực tế.
4. **Phương pháp nghiên cứu & Quy trình phát triển phần mềm (SDLC):**
   - Áp dụng quy trình **SDLC 4 giai đoạn có kiểm soát chất lượng**: (1) Phân tích nghiệp vụ & Đặc tả hợp đồng/bất biến hệ thống; (2) Thiết kế kiến trúc hệ thống (*System Design*, UML, CSDL, Module AI); (3) Phát triển hướng kiểm thử (*TDD*) theo *Modular Clean Architecture*; (4) Đánh giá độc lập 4 trục (*UI/UX, Code Quality, Security, Database*), thực nghiệm mô phỏng định lượng (500 episodes × 3 seeds, Ablation Study) và kiểm thử tự động CI/CD.
5. **Giải pháp công nghệ:** Tóm tắt tech stack tổng thể (`React 19 + TypeScript + Tailwind + Recharts`, `FastAPI + Python 3.12 + SQLAlchemy 2 + Alembic`, `PostgreSQL 16 + Redis 7 Streams`, `PyTorch + Zero-Torch NumPy + Shared LLM Gateway`, `Docker Compose + Nginx + Pytest/Vitest/Playwright`).
6. **Cấu trúc đồ án:** Tóm tắt nội dung 3 chương chính và phần Kết thúc.

---

## 3. Chương 1: Cơ sở lý thuyết
- **1.1. Giới thiệu hệ thống:**
  - Mục tiêu cụ thể & các vấn đề thực tế giải quyết (định hướng đầu vào, chống học nhảy cóc qua bất biến tuần tự, đào sâu 5 tầng + gợi ý Socratic, chống quên *Ebbinghaus*, thực hành Lab cô lập).
  - Yêu cầu chức năng (Functional Requirements) chia theo **4 phân hệ chính**:
    1. Phân hệ Xác thực & Phân quyền (`FR-AUTH`)
    2. Phân hệ Học tập Thích ứng & Đánh giá Năng lực (`FR-LEARN`)
    3. Phân hệ Khuyến nghị RL & Ôn tập Thông minh (`FR-RL`)
    4. Phân hệ Quản trị Nội dung & Vận hành AI Back-Office (`FR-BO`)
  - Yêu cầu phi chức năng cốt lõi (Non-functional Requirements): hiệu năng & độ trễ (`RL inference p95 < 250ms`, `Outbox p95 < 500ms`, chịu tải 20 VU `0%` 5xx), độ tin cậy mô hình AI (`0%` vi phạm tiên quyết khi có Mask, sai số PyTorch↔NumPy `<= 10^-5`), bảo mật & cô lập (`Argon2id`, `Ghost-JWT`, 4 role PostgreSQL, Sandbox `no-net` / `<=128MB` / `<=3000ms`), và trải nghiệm UI/UX đa thiết bị.
  - **Bảng 1.1:** Tóm tắt đối tượng người dùng (`Guest`, `Learner`, `Expert`, `Admin`) và mục đích sử dụng.
- **1.2. Thu thập và phân tích yêu cầu:**
  - Phương pháp khảo sát: đối chiếu sản phẩm tương tự (`roadmap.sh`, `Coursera`, `LeetCode`, `Duolingo`), phân tích hành vi tự học SE và thiết kế luồng kiểm chứng thực tế.
  - **Bảng 1.2:** Xác định các Actor (người dùng & hệ thống ngoài: `Google/GitHub OAuth`, `Shared LLM Gateway`) và vai trò chi tiết.
  - Lý do xây dựng, điểm nổi bật về mặt công nghệ và giá trị thực tiễn mang lại.
- **1.3. Đánh giá và so sánh giải pháp:**
  - **Bảng 1.3:** Đối chiếu giải pháp học tập truyền thống và hệ thống đề xuất **Plumora** trên **8 tiêu chí vận hành cốt lõi** (cấu trúc lộ trình, chẩn đoán đầu vào, đánh giá mức độ hiểu sâu, thực hành thời đại AI, chống quên dài hạn, cơ chế gợi ý, an toàn dữ liệu/thực thi, quản trị nội dung & AI Ops).
- **1.4. Đặc tả User Story:**
  - **Bảng 1.4..Bảng 1.6:** **14 User Stories tiêu biểu** chia theo 3 vai trò (`Learner`, `Expert`, `Admin`), mỗi dòng đủ 6 cột: `Mã US | Vai trò | Mục tiêu | Độ ưu tiên | Yêu cầu người dùng | Tiêu chuẩn chấp nhận (Acceptance Criteria)`.
- **1.5. Công cụ xây dựng và môi trường phát triển:**
  - **Bảng 1.7:** Chi tiết ngôn ngữ lập trình, framework Backend/Frontend, CSDL & Cache, dịch vụ tích hợp (OAuth, LLM Gateway, Sandbox), môi trường triển khai Docker Compose và bộ công cụ kiểm thử / CI.

---

## 4. Chương 2: Phân tích và thiết kế hệ thống
- **2.1. Khảo sát yêu cầu nghiệp vụ:**
  - **Hình 2.1:** Sơ đồ quy trình nghiệp vụ tổng quát (**Swimlane Diagram** 4 làn: `Học viên`, `Chuyên gia nội dung`, `Quản trị viên`, `Hệ thống Plumora / RL / Sandbox`).
  - **Bảng 2.1:** Đặc tả **10 hoạt động nghiệp vụ cốt lõi** (`Tên hoạt động | Input Data | Output Data | End User`).
  - Liệt kê chi tiết yêu cầu chức năng phân theo 3 nhóm người dùng (`Learner`, `Expert`, `Admin`).
- **2.2. Phân tích thiết kế hướng đối tượng (UML):**
  - **Bảng 2.2:** Bảng phân rã `Actor – Use Case tổng quát – Use Case phân rã`.
  - **Hình 2.2:** Sơ đồ Use Case tổng quát (**Use Case Diagram**).
  - **Bảng 2.3..Bảng 2.8:** Đặc tả kịch bản chi tiết **6 Use Case cốt lõi** (`Tên, Mô tả, Actor, Input, Output, Basic Flow, Alternative Flow, Exception Flow`):
    1. `UC-01`: Đăng ký, Đăng nhập & Xác thực đa cổng (`Local` / `OAuth` + `Ghost-JWT`)
    2. `UC-02`: Khảo sát định hướng & Đánh giá đầu vào thích ứng (`Discovery` & `Adaptive Placement <= 50%`)
    3. `UC-03`: Học Playbook (SVG tương tác + `Quick Check >= 80%`) & Đào sâu 5 tầng (`Rubric 3 lượt + Socratic`)
    4. `UC-04`: Thực hành Engineering Lab cô lập (`Code Fix` tách `Run`/`Submit`, `PR Review Diff`, `Incident Triage`)
    5. `UC-05`: Khuyến nghị lộ trình `GNN-PPO` & Ôn tập *Ebbinghaus* (`Plumi`, `Snooze 24h`, `Fit Advisor`)
    6. `UC-06`: Quản trị Học liệu 2-Space CMS (`AI Authoring Copilot (Human-in-the-Loop)`), Live Rubric Dry-Run & Vận hành Safe Online RL / RBAC (`Admin`)
  - **Hình 2.3..Hình 2.8:** **6 Sơ đồ Hoạt động (`Activity Diagram`)** cho `UC-01`..`UC-06`.
  - **Hình 2.9..Hình 2.14:** **6 Sơ đồ Robustness (`Boundary – Control – Entity`)** cho `UC-01`..`UC-06`.
  - **Hình 2.15..Hình 2.20:** **6 Sơ đồ Tuần tự (`Sequence Diagram`)** cho `UC-01`..`UC-06`.
  - **Hình 2.21:** **Sơ đồ Lớp (`Class Diagram`)** cốt lõi trên 4 bounded contexts.
- **2.3. Thiết kế Kiến trúc Hệ thống (*System Design* — phân tách HLD & LLD):**
  - **2.3.1. Thiết kế Mức cao (High-Level Design — HLD):**
    1. **Kiến trúc Tổng thể 4 Microservices (`Hình 2.22` — High-Level Architecture / C4 Container, Draw.io):** API Gateway (`:8000`) định tuyến sang 4 bounded contexts cô lập (`user-auth`, `content-kg`, `assessment-grader`, `recommendation-ai`), 4 lược đồ PostgreSQL 16 riêng biệt và tích hợp dịch vụ ngoài.
    2. **Luồng Dữ liệu Tổng thể (`Hình 2.23` — High-Level Data Flow, Draw.io):** 2 vòng khép kín (Vòng Học tập, Chấm điểm & Khuyến nghị RL qua `Redis Feature Cache` / `Experience Buffer`; Vòng Biên soạn Học liệu & Đồng bộ `KG Epoch`).
    3. **Ranh giới Bảo mật & Cô lập Thực thi (`Hình 2.24` — Security Boundary Diagram, Draw.io):** `Argon2id`, `Ghost-JWT Revocation`, Portal RBAC `403`, Internal `X-Service-Token`, 4 Role PostgreSQL tách biệt, **Isolated Code Sandbox** (`no-net`, read-only, `128MB`, `<=3s`, tách `Run` chỉ đọc khỏi `Submit`), xác thực `SHA-256` trọng số và trung hòa CSV chống CWE-1236.
    4. **Kiến trúc Triển khai Hạ tầng (`Hình 2.25` — Deployment Diagram, Draw.io):** Đóng gói và điều phối container trên Docker Compose (`Nginx Non-Root Edge :3000`, `API Gateway :8000`, 4 FastAPI Services, `db-migrate-seed`, `PostgreSQL 16`, `Redis 7`, 3 Named Persistent Volumes).
  - **2.3.2. Thiết kế Mức thấp (Low-Level Design — LLD):**
    5. **Phân tầng Clean Architecture, Giao dịch 3 pha & Đồng bộ Sự kiện (`Hình 2.26` — Draw.io):** Tách tầng Domain / Application / Infrastructure, mô hình **`3-Phase SqlAlchemyUnitOfWork`** (tách thao tác LLM/Sandbox nặng khỏi DB lock), ghi nguyên tử vào `outbox_events`, `OutboxRelay` dùng `FOR UPDATE SKIP LOCKED` đẩy lên `Redis 7 Streams` và bù trừ/chống trùng qua `XAUTOCLAIM` + `consumed_events`.
    6. **Máy trạng thái Tuần tự Sư phạm (`Hình 2.27` — State Machine Diagram 3 Pha, Draw.io + `Bảng 2.9` State Transition Table):** Chuỗi chuyển trạng thái `Locked → Placement (<=50%) / Playbook (Quick Check >=80%) → 5-Depth Probing (3 lượt cộng dồn + Remediation) → Tier-5 Lab Gate → 1.00 Mastery → Spaced Review (R<0,72 / cảnh báo <0,60 / ép <0,45 / Hoãn 24h)`.
- **2.4. Thiết kế Cơ sở dữ liệu:**
  - **Hình 2.28a & Hình 2.28b:** Bộ đôi **Sơ đồ ERD** đặt chung tại Mục `2.4` dựng theo chuẩn DBML `dbdiagram.io` (khổ A4 ngang): **Hình 2.28a** (Logical ERD tiếng Việt, kiểu dữ liệu logic độc lập DBMS — `plumora_erd_vi.dbml`) và **Hình 2.28b** (Physical ERD trên 4 Schema `auth_svc`, `content_svc`, `assess_svc`, `rec_ai_svc` — `plumora_erd.dbml`).
  - **Bảng 2.10..Bảng 2.30:** Đặc tả chi tiết **21 bảng nghiệp vụ cốt lõi** chia theo 4 schema (`auth_svc`: 3 bảng; `content_svc`: 6 bảng; `assess_svc`: 6 bảng; `rec_ai_svc`: 6 bảng — mỗi bảng đủ 4 cột: `Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả`).
  - **Bảng 2.31:** Bảng tổng hợp **10 bảng hạ tầng & đồng bộ hệ thống** (`outbox_events`, `consumed_events`, `alembic_version`, `schema_migrations`, `service_marker` trên các schema) để bao phủ trọn vẹn 100% toàn bộ `31` bảng thực tế.
- **2.5. Thiết kế Module AI / Thuật toán lõi (`GNN-PPO` & *Ebbinghaus*):**
  - *Dữ liệu huấn luyện & Môi trường mô phỏng (`MultiDomainStudentSimulatorEnv`):* Đồ thị chuẩn SSoT `33` khái niệm SE (`5` cụm) + `heldout_cloud_security_10`, nguyên tắc *Zero-Leakage*, **Bảng 2.32** (14 chiều/node `NodeFeatureIdx 0..13`), **Bảng 2.33** (không gian hành động 2 chiều `(v, m)` với 4 chế độ học), **hàm thưởng đa mục tiêu** (đúng hệ số triển khai thực tế), và cơ chế xử lý *cold-start* (`Discovery` + `Placement <= 50%` + làm mượt Laplace `0,50`).
  - *Cơ sở thuật toán & Kiến trúc mô hình:* **Directed 3-Layer Residual-Gating GNN Actor-Critic (`GNN-PPO`, 94.021 tham số)** với truyền thông điệp hai chiều (`A_in`, `A_out`), nhánh Critic 3 lớp độc lập, Clipped PPO + GAE (**Bảng 2.34** siêu tham số), mô hình trí nhớ *Ebbinghaus* `R(t) = e^(−Δt/S)` & 4 lớp rào chắn (`PolicyGuardrailStrategy`), cùng **Bảng 2.35** đối sánh lựa chọn thuật toán và kiến trúc LLM/Fallback.
  - *Quy trình thực thi (Pipeline):* **Hình 2.29** Sơ đồ đường ống khép kín từ Huấn luyện Offline → Kiểm định 8 cổng & `SHA-256` → Suy luận Zero-Torch NumPy thời gian thực (`< 5 ms`) → Thu thập `rl_experience_buffer` → `Safe Micro-Batch Online RL` (`KL <= 0,02`, `Safety Evaluation Gate` 200 kịch bản) & `1-Click Rollback (< 2 giây)`.
  - *Phương pháp đánh giá mô hình:* **Bảng 2.36** định nghĩa và công thức toán học 11 chỉ số, tóm tắt 8 Cổng kiểm định cứng + 5 Sanity Checks sư phạm và lưu ý minh bạch mô phỏng vs thực tế.

---

## 5. Chương 3: Xây dựng chương trình
- **3.1. Triển khai Hạ tầng Hệ thống và Cơ sở dữ liệu:**
  - Tóm tắt triển khai cụm container Docker Compose (`8` runtime containers + `db-migrate-seed`), kiến trúc 4 Schema & 4 Role đặc quyền tối thiểu trên PostgreSQL 16, cơ chế migration idempotent, các Partial Unique Index (`uq_user_learning_paths_single_active`, `uq_code_challenges_single_active`, `uq_model_registry_single_active`) và thống kê dữ liệu khởi tạo (`33` concepts, `6` goal blueprints, `275` câu hỏi 5 tầng, `33` Labs).
  - **Hình 3.1:** Lược đồ quan hệ CSDL thực tế (**Database Diagram**) trích xuất trực tiếp từ PostgreSQL 16 đang chạy.
- **3.2. Kết quả huấn luyện và đánh giá mô hình AI:**
  - *Lưu ý khoa học bắt buộc:* Phân định rạch ròi kết quả đo trong môi trường mô phỏng (`eval_seed = 2026`, 500 episodes/kịch bản) với thử nghiệm thực tế trên người học thật.
  - **Bảng 3.1..Bảng 3.5:** Kết quả đối sánh 4 cấp trên **Kịch bản A** (đồ thị hợp nhất 33 nút `se_adaptive`), **Kịch bản B** (5 cụm chuyên sâu), **Kịch bản C** (`Zero-Shot heldout_cloud_security_10`), Bảng xác nhận **8/8 Cổng kiểm định cứng** & **5/5 Sanity Checks sư phạm**, và **Ablation Study** (MLP vs 1-Layer GNN vs 3-Layer GNN & ngân sách mẫu `87.5k / 175k / 350k`).
  - **Hình 3.2..Hình 3.6:** 5 biểu đồ thực nghiệm độ phân giải cao chuyển từ dữ liệu thật (`4-Way Reward & Completion`, `Unmasked Violation Rate`, `Ablation Study`, `20-VU Microservices Latency`, `3-Seed Learning Curve & Critic R²`).
- **3.3. Giao diện và chức năng tiêu biểu của chương trình:** *(13 ảnh chụp màn hình thực tế từ hệ thống Plumora đang chạy, phân chia theo từng vai trò, dưới mỗi hình có giải thích luồng thao tác, dữ liệu hiển thị và xử lý nghiệp vụ)*
  - *3.3.1. Cổng Công khai & Xác thực:* Trang chủ Public Showcase (`Hình 3.7`), Đăng nhập đa cổng Learn / Back-Office (`Hình 3.8`).
  - *3.3.2. Cổng Học viên (`Learner`):* Trung tâm Lộ trình & Mục tiêu (`Hình 3.9`), Bản đồ DAG & Linh vật điều phối `Plumi` (`Hình 3.10`), Enterprise Playbook & Sơ đồ SVG tương tác (`Hình 3.11`), Đào sâu 5 Tầng — Rubric Split-Pane (`Hình 3.12`), Phòng thực hành Engineering Lab (`Code Fix` / `PR Review Diff` / `Incident Triage`, `Hình 3.13`–`Hình 3.14`).
  - *3.3.3. Cổng Chuyên gia Nội dung (`Expert`):* Không gian 2-Space CMS — Bản đồ DAG & Kiểm duyệt (`Hình 3.15`), Studio Biên soạn Rubric Dry-Run / Cấu hình Lab (`Hình 3.16`).
  - *3.3.4. Cổng Quản trị viên (`Admin`):* Trung tâm AI Khuyến nghị — Hiệu quả AI & KPI ZPD (`Hình 3.17`), Kiểm duyệt & Phiên bản (`1-Click Rollback` & `5/5` Sanity Checks, `Hình 3.18`), Giám sát LLM, mạch ngắt Redis & Ping trực tiếp (`Hình 3.19`).
- **3.4. Kiểm thử Hệ thống, Bảo mật và Hiệu năng:** *(ngắn gọn, súc tích ~1–1.5 trang)*
  - **Bảng 3.6:** Tổng hợp kết quả kiểm thử tự động đa tầng (`300` Backend pytest trên `69` tệp, `30` RL pytest, `267` Frontend Vitest trên `52` tệp, Live Fullstack Integration), kiểm thử trình duyệt thật Chromium E2E (Dual-Portal + Negative-Control), kiểm tra bảo mật biên (`403` internal block, `400` path traversal, `401` Ghost-JWT), và hiệu năng chịu tải 20 VU (`0.0%` lỗi 5xx).

---

## 6. Phần Kết thúc báo cáo
- **Kết luận:** Tổng kết các kết quả đã đạt được về lý thuyết, thuật toán `GNN-PPO` và phần mềm **Plumora** đối chiếu với mục tiêu đề ra ban đầu.
- **Hướng phát triển:** Chỉ ra 4 hạn chế hiện tại của đề tài và đề xuất hướng mở rộng thực tế (thử nghiệm Pilot Study có nhóm đối chứng trên người học thật, mở rộng Sandbox trên Kubernetes, đa lĩnh vực ngoài SE và tự động hóa A/B testing cho Online RL).
- **Danh mục công trình khoa học (nếu có):** Khung trình bày chuẩn *(để ghi chú trống hoặc bổ sung bài báo/NCKH sinh viên nếu có)*.
- **Tài liệu tham khảo:** Trình bày chuẩn theo định dạng IEEE (`[1]`..`[21]`), phân nhóm rõ ràng theo: (1) Sách / Giáo trình nền tảng, (2) Tài liệu kỹ thuật chính thức của công nghệ/framework, và (3) Các bài báo nghiên cứu khoa học liên quan.
