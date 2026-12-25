# CHƯƠNG 3: XÂY DỰNG CHƯƠNG TRÌNH

Chương này trình bày kết quả triển khai thực tế của hệ thống Plumora từ tầng hạ tầng đóng gói và cơ sở dữ liệu PostgreSQL 16 phân tách 4 schema, đến kết quả huấn luyện và đánh giá định lượng mô hình Học tăng cường Đồ thị GNN-PPO, hệ thống giao diện hoạt động trên ba nhóm vai trò và tổng hợp kết quả kiểm thử toàn hệ thống.

---

## 3.1. Triển khai Hạ tầng Hệ thống và Cơ sở dữ liệu

### 3.1.1. Triển khai cụm dịch vụ trên Docker Compose

Hệ thống Plumora được đóng gói và vận hành đồng bộ bằng Docker Compose trên một mạng nội bộ thống nhất, bao gồm 8 container chạy thường trực, 1 tiến trình khởi tạo chạy một lần khi dựng môi trường (db-migrate-seed) và 3 ổ đĩa bền vững có tên rõ ràng:

- **Lớp biên và định tuyến:** Container giao diện (Nginx chạy dưới quyền người dùng không phải root tại cổng 3000) phục vụ tệp tĩnh của ứng dụng React 19 và chuyển tiếp lưu lượng API sang cổng định tuyến API Gateway (cổng 8000).
- **Bốn dịch vụ nghiệp vụ FastAPI cô lập:** user-auth-service (quản lý tài khoản, xác thực và thu hồi phiên), content-kg-service (quản lý đồ thị tiên quyết DAG, Playbook, câu hỏi, Rubric và bài thực hành Lab), assessment-grader-service (chấm điểm, thực thi Sandbox cô lập và tính đường cong quên Ebbinghaus) và recommendation-ai-service (suy luận khuyến nghị GNN-PPO bằng NumPy thuần và cập nhật mô hình trực tuyến an toàn).
- **Hạ tầng lưu trữ và hàng đợi:** PostgreSQL 16 lưu trữ dữ liệu bền vững trên ổ đĩa plumora_pgdata; Redis 7 lưu bộ nhớ đệm đặc trưng 14 chiều, khóa thu hồi JWT và luồng sự kiện Redis Streams trên ổ đĩa plumora_redisdata; các phiên bản trọng số ứng viên sinh ra trong quá trình cập nhật trực tuyến được lưu cố định trên ổ đĩa plumora_rl_candidates.
- **Khởi tạo cơ sở dữ liệu tự động:** Tiến trình db-migrate-seed kiểm tra tính sẵn sàng của PostgreSQL và Redis qua healthcheck trước khi chạy tuần tự 8 bước cập nhật cấu trúc bảng Alembic (0001 đến 0008, bổ sung cột error_summary cho bảng rec_ai_svc.llm_usage_logs phục vụ giám sát LLM) và nạp dữ liệu gốc ban đầu. Cơ chế này bảo đảm có thể khởi động lại nhiều lần mà không gây lỗi hay tạo trùng dữ liệu.
- **Triển khai thử nghiệm thực tế trên Google Cloud Platform:** Bên cạnh cụm Docker Compose cục bộ (8 container chạy thường trực), hệ thống đã được đưa lên máy chủ đám mây thực tế (máy ảo e2-medium tại vùng asia-southeast1-b, 25 GB ổ đĩa chuẩn kèm 2 GB bộ nhớ hoán đổi Swap) chạy tổng cộng 9 container khỏe mạnh phía sau reverse proxy Caddy 2.8 tự động cấp phát chứng chỉ HTTPS. Tài liệu API tự động (/docs) bị khóa trả mã 403 Forbidden trên môi trường công khai; tích hợp đồng thời 3 phương thức xác thực (Google OAuth, GitHub OAuth và đăng ký nội bộ kèm mã OTP 6 chữ số qua Gmail SMTP); bật kết nối trực tiếp tới mô hình gemini-3.8-flash (khóa hạn mức 150 yêu cầu và 100.000 token/ngày, kiểm tra Ping trực tiếp thành công trong 1.953 ms với 27 token), sao lưu cơ sở dữ liệu tự động hằng ngày lúc 22:00 giờ Việt Nam và duy trì mức sử dụng CPU đỉnh dưới 40% khi thử nghiệm nhóm người dùng thật.

### 3.1.2. Cấu trúc triển khai Cơ sở dữ liệu thực tế trên PostgreSQL 16

Trên hệ quản trị PostgreSQL 16 (phiên bản 16.15), cơ sở dữ liệu triển khai thực tế gồm đúng 31 bảng phân bổ qua 4 schema độc lập (21 bảng nghiệp vụ cốt lõi và 10 bảng hạ tầng phục vụ đồng bộ Outbox, chống xử lý trùng sự kiện và quản lý phiên bản schema). Mỗi dịch vụ kết nối thông qua một tài khoản cơ sở dữ liệu riêng không có quyền siêu quản trị (auth_svc_user, content_svc_user, assess_svc_user, rec_ai_svc_user), chỉ được phép đọc và ghi trong đúng schema do mình sở hữu.

![Ảnh chụp lược đồ cơ sở dữ liệu schema auth_svc từ công cụ DBeaver (6 bảng, 2 khóa ngoại vật lý)](../assets/screenshots/auth_svc.png)

Hình 3.1a: Ảnh chụp lược đồ cơ sở dữ liệu schema auth_svc từ công cụ DBeaver (6 bảng, 2 khóa ngoại vật lý nối về users)

![Ảnh chụp lược đồ cơ sở dữ liệu schema content_svc từ công cụ DBeaver (8 bảng, 2 khóa ngoại vật lý nội-schema)](../assets/screenshots/content_svc.png)

Hình 3.1b: Ảnh chụp lược đồ cơ sở dữ liệu schema content_svc từ công cụ DBeaver (8 bảng, 2 khóa ngoại vật lý nội-schema)

![Ảnh chụp lược đồ cơ sở dữ liệu schema assess_svc từ công cụ DBeaver (9 bảng độc lập, liên kết logic qua user_id và concept_slug)](../assets/screenshots/assess_svc.png)

Hình 3.1c: Ảnh chụp lược đồ cơ sở dữ liệu schema assess_svc từ công cụ DBeaver (9 bảng độc lập, liên kết logic qua user_id và concept_slug)

![Ảnh chụp lược đồ cơ sở dữ liệu schema rec_ai_svc từ công cụ DBeaver (8 bảng, 1 khóa ngoại vật lý nối online_eval_runs về model_registry)](../assets/screenshots/rec_ai_svc.png)

Hình 3.1d: Ảnh chụp lược đồ cơ sở dữ liệu schema rec_ai_svc từ công cụ DBeaver (8 bảng, 1 khóa ngoại vật lý nối online_eval_runs về model_registry)

![Cấu trúc triển khai Cơ sở dữ liệu PostgreSQL 16 gồm 4 schema và 31 bảng thực tế](../assets/diagrams/fig_3_01_pg16_implementation.png)

Hình 3.1e: Sơ đồ tổng hợp cấu trúc triển khai cơ sở dữ liệu thực tế trên PostgreSQL 16 (4 schema, 31 bảng, 4 vai trò phân quyền và ràng buộc)

Quan sát lược đồ thực tế xuất từ DBeaver và sơ đồ tổng hợp từ Hình 3.1a đến Hình 3.1e, các ràng buộc toàn vẹn và khối lượng dữ liệu khởi tạo được phân bổ rõ ràng như sau:

- **Ràng buộc khóa ngoại và chỉ mục điều kiện:** Đúng với nguyên lý phân tách dữ liệu theo từng dịch vụ, 4 schema hoàn toàn không đặt khóa ngoại chéo sang nhau và chỉ duy trì đúng 5 khóa ngoại vật lý trong phạm vi nội bộ từng schema: 2 khóa ngoại trong auth_svc (từ user_oauth_identities và email_verification_tokens trỏ về users); 2 khóa ngoại trong content_svc (domain_concept_map trỏ về domains và grading_rubrics trỏ về depth_questions, trong khi depth_questions và code_challenges liên kết theo concept_slug dùng chung đa miền vì domain_concept_map dùng khóa chính phức hợp hai cột); 0 khóa ngoại trong assess_svc (do bảng cha của user_id và concept_slug nằm ở schema khác, còn cột session_id của attempt_records cho phép rỗng để phục vụ cả bài thực hành Lab lẫn kiểm tra nhanh); và 1 khóa ngoại trong rec_ai_svc (từ online_eval_runs trỏ về model_registry). Bên cạnh đó, bốn chỉ mục duy nhất có điều kiện (Partial Unique Index) bảo vệ các quy tắc cốt lõi ngay tại tầng dữ liệu: duy nhất email không phân biệt hoa thường trên users (uq_auth_users_email_lower), tối đa một lộ trình đang hoạt động trên mỗi học viên (uq_user_learning_paths_single_active), tối đa một bài Lab đang mở cho mỗi khái niệm (uq_code_challenges_single_active) và duy nhất một mô hình AI giữ cờ kích hoạt phục vụ (uq_model_registry_single_active). Hai chỉ mục bán phần khác trên bảng outbox_events (của content_svc và assess_svc) giúp bộ chuyển tiếp OutboxRelay quét nhanh các sự kiện chưa xuất bản.
- **Thống kê học liệu khởi tạo thực tế:** Schema content_svc lưu trữ 5 lĩnh vực kỹ nghệ phần mềm (backend, frontend, devops, data_engineering, testing_qa), 6 khuôn mẫu mục tiêu nghề nghiệp (bao gồm lộ trình thích ứng toàn diện 33 chủ đề), 33 khái niệm cốt lõi ánh xạ thành 47 nút đồ thị liên thông, 275 câu hỏi đào sâu 5 tầng (110 câu trắc nghiệm cân bằng ở Tầng 1–2 và 165 câu tự luận ở Tầng 3–5 kèm đủ 165 bộ tiêu chí Rubric), cùng 33 bài thực hành Engineering Lab đang mở (15 bài sửa lỗi mã nguồn, 10 bài rà soát Pull Request, 8 bài phân tích sự cố; bên cạnh 2 bản ghi phiên bản cũ đặt ở trạng thái lưu trữ để bảo toàn lịch sử làm bài).
- **Kho mô hình và nhật ký đồng bộ:** Schema rec_ai_svc lưu sẵn 3 phiên bản mô hình AI (bản đang phục vụ chính, bản ổn định trước đó sẵn sàng cho thao tác hoàn tác 1-Click Rollback và bản tham chiếu trước đó), đồng thời ghi nhận liên tục các sự kiện chuyển giao qua cặp bảng outbox_events và consumed_events giữa các dịch vụ. Bảng llm_usage_logs (8 cột, gồm cột error_summary đã làm sạch không lộ khóa bí mật) ghi nhận đầy đủ độ trễ, số token và trạng thái mạch ngắt khi gọi cổng mô hình ngôn ngữ lớn (đã xác nhận ghi nhật ký trực tiếp với gemini-3.8-flash trên môi trường đám mây; ở môi trường cục bộ không gắn khóa API, hệ thống tự động vận hành ổn định bằng bộ chấm từ khóa Rubric dự phòng). Ngoài ra, số dòng dữ liệu ở các bảng nhật ký giao dịch (recommendation_logs, attempt_records, outbox_events) tăng dần theo từng phiên tương tác thực tế giữa thời điểm chụp sơ đồ tổng hợp tại Hình 3.1e và thời điểm chụp màn hình giám sát AI ở Mục 3.3.4.

---

## 3.2. Kết quả huấn luyện và đánh giá mô hình AI (GNN-PPO)

**Lưu ý về phạm vi khoa học:** Toàn bộ các số liệu định lượng đánh giá chính sách khuyến nghị từ Bảng 3.1 đến Bảng 3.5 và các biểu đồ từ Hình 3.2 đến Hình 3.5 được đo đạc trên môi trường mô phỏng hành vi học tập MultiDomainStudentSimulatorEnv (cố định hạt giống đánh giá eval_seed = 2026, quy mô K = 500 tập mô phỏng cho mỗi kịch bản và bước thời gian Δt = 0,25 ngày). Kết quả mô phỏng phản ánh hiệu năng thuật toán trong các giả định của môi trường học giả lập theo nguyên tắc không rò rỉ tham số ẩn (Zero-Leakage) và không thay thế cho thử nghiệm thực tế dài hạn có nhóm đối chứng trên người học thật.

### 3.2.1. Quá trình hội tụ huấn luyện đa hạt giống

Mô hình GNN-PPO gồm 94.021 tham số (47.108 tham số ở nhánh Chính sách Actor và 46.913 tham số ở nhánh Giá trị Critic tách biệt hoàn toàn) được huấn luyện song song trên 3 hạt giống ngẫu nhiên (101, 202 và 303), mỗi hạt giống đủ ngân sách 350.000 bước tương tác môi trường. Đường cong phần thưởng kiểm định và hệ số giải thích phương sai Critic R² theo tiến trình huấn luyện được thể hiện trong Hình 3.2.

![Đường cong huấn luyện GNN-PPO qua 3 hạt giống và độ hội tụ Critic R²](../assets/charts/fig_3_02_training_curve_3seeds.png)

Hình 3.2: Đường cong huấn luyện GNN-PPO qua 3 hạt giống ngẫu nhiên và hội tụ Critic R² (ngưỡng mục tiêu từ 0,90)

Trên Hình 3.2, cả ba lần chạy (Seed 101, 202, 303) đều tăng trưởng ổn định và hội tụ chắc chắn ở cuối chu kỳ huấn luyện: nhánh Critic vượt ngưỡng mục tiêu R² ≥ 0,90 ngay từ khoảng 75.000 bước và đạt lần lượt 0,9582 (Seed 101), 0,9654 (Seed 202) và 0,9738 (Seed 303) khi kết thúc. Ở hai giai đoạn cuối (15% bước cuối khóa trọng số Actor để tinh chỉnh riêng Critic), đồ thị giữ độ phẳng ổn định với entropy hội tụ về 0,4614 (nằm gọn trong dải cho phép từ 0,15 đến 1,20) và hoàn toàn không phát sinh giá trị bất thường NaN hay Inf. Tổng hợp trên cả 3 hạt giống, mô hình đạt trung bình 66,33 ± 1,00 điểm thưởng (hoàn thành 91,73%) trên các miền đã biết và 66,19 ± 1,25 điểm thưởng (hoàn thành 92,73%) trên đồ thị kiểm thử mới chưa từng gặp. Bản trọng số của Seed 303 cho kết quả kiểm định cao nhất nên được chọn đóng gói thành tệp chuẩn phục vụ sản xuất kèm chữ ký kiểm chứng SHA-256.

### 3.2.2. Kết quả đối sánh đa kịch bản (Kịch bản A, B và C)

Để kiểm chứng hiệu quả thực chất của kiến trúc GNN-PPO, mô hình được đối sánh trực tiếp với ba chính sách luật cố định (Heuristic B1 ưu tiên bậc thấp, B2 ngẫu nhiên hợp lệ, B3 tham lam vừa sức ZPD/ôn tập) và hai mô hình học sâu dùng mạng nơ-ron bảng phẳng (DQN-MLP [18] và PPO-MLP [15]) trong hai trạng thái: tắt lớp che (đo năng lực tự hiểu cấu trúc đồ thị) và bật lớp che rào chắn chuẩn PolicyGuardrailStrategy.

#### Kịch bản A — Đồ thị hợp nhất 33 khái niệm đa cụm (Chế độ thích ứng toàn diện)

Bảng 3.1 tổng hợp kết quả đánh giá trên 500 tập mô phỏng tại đồ thị lớn nhất gồm toàn bộ 33 khái niệm kỹ nghệ phần mềm và 5 cụm chuyên ngành, nơi tác nhân vừa phải định tuyến theo năng khiếu cụm của từng người học, vừa tránh làm người học quá tải bỏ cuộc.

Bảng 3.1: Kết quả đối sánh các chính sách trên Kịch bản A (đồ thị hợp nhất 33 khái niệm, 500 tập)

| Chính sách đánh giá | Phần thưởng TB ± ĐLC | Hoàn thành (%) | Bỏ cuộc (%) | Khớp cụm thế mạnh (%) | Độ bền trục lõi (%) | Tỷ lệ thô sai (%) | Tỷ lệ sai sau che (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Heuristic B1 (Ưu tiên bậc) | −14,77 ± 14,04 | 0,0 | 44,6 | 24,0 | 78,25 | 0,00 | 0,00 |
| Heuristic B2 (Ngẫu nhiên hợp lệ) | 6,36 ± 18,06 | 0,0 | 0,4 | 25,0 | 80,29 | 0,14 | 0,00 |
| Heuristic B3 (Tham lam ZPD) | 73,06 ± 47,50 | 47,4 | 50,4 | 22,8 | 80,45 | 0,00 | 0,00 |
| DQN-MLP (Tắt lớp che) | −377,78 ± 12,26 | 0,0 | 0,0 | 0,0 | 88,38 | 97,72 | 0,00 |
| DQN-MLP (Bật lớp che) | −9,59 ± 17,53 | 0,0 | 0,0 | 17,6 | 87,20 | 0,00 | 0,00 |
| PPO-MLP (Tắt lớp che) | −383,02 ± 11,78 | 0,0 | 0,0 | 0,0 | 81,96 | 98,60 | 0,00 |
| PPO-MLP (Bật lớp che) | −2,93 ± 16,34 | 0,0 | 0,0 | 18,0 | 86,94 | 0,00 | 0,00 |
| GNN-PPO (Tắt lớp che) | 122,73 ± 21,34 | 93,6 | 0,0 | 68,4 | 83,95 | 0,04 | 0,00 |
| **GNN-PPO (Bật rào chắn chuẩn)** | **123,06 ± 20,82** | **97,0** | **0,0** | **68,6** | **84,93** | **0,00** | **0,00** |

Số liệu từ Bảng 3.1 cho thấy rõ lợi thế vượt trội của GNN-PPO trên đồ thị phức hợp 33 nút: tỷ lệ hoàn thành mục tiêu đạt 97,0% (gấp hơn hai lần so với mức 47,4% của chính sách tham lam B3), phần thưởng tích lũy trung bình tăng từ 73,06 lên 123,06 trong khi tỷ lệ bỏ cuộc giảm từ 50,4% xuống 0,0% nhờ tránh được bẫy đẩy người học quá mệt mỏi vào các khái niệm bậc cao. Đặc biệt, các mô hình bảng phẳng (DQN-MLP và PPO-MLP) gần như sụp đổ hoàn toàn trên đồ thị 33 nút (hoàn thành 0,0%, tỷ lệ khớp cụm chỉ quanh 18% tương đương chọn ngẫu nhiên), trong khi GNN-PPO nhận diện đúng cụm năng khiếu mạnh nhất của người học tới 68,6% và giữ độ bền trí nhớ 6 khái niệm trục lõi ở mức 84,93%.

#### Kịch bản B — Năm cụm chuyên ngành tập trung (8–12 khái niệm mỗi đồ thị)

Bảng 3.2 trình bày kết quả đánh giá trung bình trên 5 đồ thị cụm chuyên ngành riêng lẻ (Backend 12 nút, Frontend 10 nút, DevOps 9 nút, Kỹ thuật dữ liệu 8 nút, Kiểm thử QA 8 nút).

Bảng 3.2: Kết quả đối sánh các chính sách trên Kịch bản B (5 cụm chuyên ngành, 500 tập)

| Chính sách đánh giá | Phần thưởng TB ± ĐLC | Hoàn thành (%) | Số bước TB | Bỏ cuộc (%) | Tỷ lệ thô sai (%) | Tỷ lệ sai sau che (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Heuristic B1 (Ưu tiên bậc) | −33,53 ± 31,03 | 0,0 | 75,00 | 20,6 | 28,57 | 0,00 |
| Heuristic B2 (Ngẫu nhiên hợp lệ) | 36,73 ± 27,06 | 73,6 | 58,89 | 0,0 | 13,18 | 0,00 |
| Heuristic B3 (Tham lam ZPD) | 41,78 ± 27,22 | 60,6 | 52,72 | 36,4 | 2,38 | 0,00 |
| DQN-MLP (Bật lớp che) | 54,81 ± 13,99 | 89,2 | 51,62 | 0,4 | 0,00 | 0,00 |
| PPO-MLP (Bật lớp che) | 50,79 ± 16,70 | 82,6 | 55,25 | 0,0 | 0,00 | 0,00 |
| GNN-PPO (Tắt lớp che) | 64,86 ± 13,77 | 96,8 | 42,74 | 0,0 | 0,13 | 0,00 |
| **GNN-PPO (Bật rào chắn chuẩn)** | **65,00 ± 13,62** | **97,0** | **42,52** | **0,0** | **0,00** | **0,00** |

Ở các đồ thị miền đơn lẻ trong Bảng 3.2, GNN-PPO đạt tỷ lệ hoàn thành 97,0% với phần thưởng 65,00 (cao hơn đáng kể so với B3 đạt 41,78 và 60,6%), đồng thời rút ngắn lộ trình trung bình xuống còn 42,52 bước (tiết kiệm khoảng 19% số bước học so với 52,72 bước của B3 và khoảng 23% so với 55,25 bước của PPO-MLP).

![Đối sánh phần thưởng tích lũy trung bình của 4 nhóm chính sách trên 5 cụm và đồ thị Zero-Shot](../assets/charts/fig_3_03_4way_reward.png)

Hình 3.3: Đối sánh phần thưởng tích lũy trung bình giữa 4 nhóm chính sách trên 5 cụm chuyên ngành và kịch bản chuyển giao Zero-Shot

#### Kịch bản C — Chuyển giao Zero-Shot sang đồ thị An toàn Đám mây 10 nút chưa từng học

Để chứng minh mô hình không học vẹt cấu trúc cố định mà thực sự học được quy luật suy luận trên đồ thị, toàn bộ mô hình được đánh giá trực tiếp trên đồ thị 10 khái niệm về An toàn Đám mây (heldout_cloud_security_10) bị cô lập hoàn toàn khỏi tập huấn luyện.

Bảng 3.3: Kết quả đánh giá chuyển giao Zero-Shot trên Kịch bản C (đồ thị mới 10 nút, 500 tập)

| Chính sách đánh giá | Phần thưởng TB ± ĐLC | Hoàn thành (%) | Số bước TB | Bỏ cuộc (%) | Tỷ lệ thô sai (%) | Tỷ lệ sai sau che (%) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Heuristic B1 (Ưu tiên bậc) | −24,04 ± 21,24 | 0,0 | 75,00 | 24,4 | 22,21 | 0,00 |
| Heuristic B2 (Ngẫu nhiên hợp lệ) | 37,32 ± 26,02 | 68,6 | 62,85 | 0,2 | 8,85 | 0,00 |
| Heuristic B3 (Tham lam ZPD) | 42,21 ± 28,31 | 63,2 | 52,61 | 34,8 | 2,54 | 0,00 |
| DQN-MLP (Tắt lớp che) | −290,65 ± 67,71 | 0,0 | 75,00 | 0,0 | 94,88 | 0,00 |
| DQN-MLP (Bật lớp che) | 53,15 ± 15,93 | 96,4 | 53,42 | 0,6 | 0,00 | 0,00 |
| PPO-MLP (Tắt lớp che) | −211,62 ± 14,23 | 0,0 | 75,00 | 0,2 | 95,13 | 0,00 |
| PPO-MLP (Bật lớp che) | 43,51 ± 16,70 | 84,8 | 60,90 | 0,0 | 0,00 | 0,00 |
| GNN-PPO (Tắt lớp che) | 64,04 ± 15,21 | 99,0 | 42,82 | 0,4 | 0,10 | 0,00 |
| **GNN-PPO (Bật rào chắn chuẩn)** | **64,45 ± 14,43** | **99,6** | **42,52** | **0,0** | **0,00** | **0,00** |

Kết hợp Bảng 3.3 với trực quan hóa trên Hình 3.3 và Hình 3.4, sự khác biệt về bản chất biểu diễn giữa mạng đồ thị và mạng phẳng bộc lộ rất rõ. Khi tắt hoàn toàn lớp che rào chắn [19], cả DQN-MLP lẫn PPO-MLP phạm tới 93,65%–97,45% hành động bất hợp lệ trên miền đã biết và 94,88%–95,13% trên đồ thị mới; thực tế hai mô hình này chỉ hoàn thành được bài nhờ bị ép lựa chọn lại bởi lớp che bên ngoài. Trái lại, GNN-PPO ngay cả khi tắt mặt nạ bảo vệ cũng tự đạt tỷ lệ hành động thô sai cực thấp chỉ 0,13% trên miền đã biết và 0,099% (xấp xỉ 0,10%) trên đồ thị Zero-Shot mới hoàn toàn, chứng tỏ các lớp truyền thông điệp hai chiều thực sự nắm bắt được cấu trúc điều kiện tiên quyết và trình tự sư phạm. Khi bật lớp che rào chắn chuẩn, tỷ lệ vi phạm đạt 0,00% tuyệt đối và tỷ lệ hoàn thành trên đồ thị mới đạt 99,6%.

![Tỷ lệ hành động thô bất hợp lệ khi tắt lớp che rào chắn của DQN-MLP, PPO-MLP và GNN-PPO](../assets/charts/fig_3_04_unmasked_violation.png)

Hình 3.4: Tỷ lệ hành động thô bất hợp lệ khi tắt lớp che rào chắn (ngưỡng an toàn nhỏ hơn 5,0%)

### 3.2.3. Tổng hợp 8 Cổng kiểm định cứng và 5 Kịch bản kiểm chứng sư phạm

Trước khi chấp nhận bản trọng số để đưa vào phục vụ trên API khuyến nghị, toàn bộ quy trình kiểm định tự động đã xác nhận đạt trọn vẹn 8/8 cổng kiểm định cứng và 5/5 kịch bản kiểm chứng tính hợp lý sư phạm như thống kê chi tiết tại Bảng 3.4.

Bảng 3.4: Tổng hợp kết quả kiểm định 8 cổng cứng và 5 kịch bản kiểm chứng sư phạm trên mô hình GNN-PPO

| Hạng mục kiểm định | Tiêu chí chấp nhận bắt buộc | Giá trị đo thực tế | Trạng thái |
| :--- | :--- | :--- | :---: |
| Cổng 1: Ngân sách huấn luyện | 3 hạt giống × tối thiểu 350.000 bước, không dừng sớm | 350.000 / 350.000 / 350.000 bước (không dừng sớm) | Đạt |
| Cổng 2: Toàn vẹn đồ thị & đặc trưng | Khớp 100% mã băm DAG SHA-256 và vector 14 chiều | Khớp tuyệt đối 3 phía (tệp đồ thị gốc, tệp kê khai Manifest và tệp trọng số Checkpoint) | Đạt |
| Cổng 3: Độ ổn định hội tụ | 0 NaN/Inf, Critic R² ≥ 0,90, Entropy trong [0,15; 1,20] | 0 NaN/Inf; Critic R² = 0,9738 (Seed 303); Entropy = 0,4614 | Đạt |
| Cổng 4: Kịch bản A (33 nút đa cụm) | Thắng B3 về hoàn thành, thưởng, bỏ cuộc; khớp cụm ≥ 65%; bền ≥ 0,65 | Hoàn thành 97,0% vs 47,4%; Thưởng 123,06 vs 73,06; Bỏ cuộc 0,0% vs 50,4%; Khớp cụm 68,6%; Bền 84,93% | Đạt |
| Cổng 5: Kịch bản B (5 cụm chuyên sâu) | Hoàn thành ≥ 75% và vượt trội B3 | Hoàn thành 97,0% vs 60,6%; Thưởng 65,00 vs 41,78; 42,52 vs 52,72 bước | Đạt |
| Cổng 6: Kịch bản C (Zero-Shot 10 nút) | Thắng DQN-MLP & PPO-MLP; thô sai < 5%; sau che = 0,0% | Thưởng 64,45 vs 53,15 & 43,51; Hoàn thành 99,6%; Thô sai 0,099%; Sau che 0,00% | Đạt |
| Cổng 7: 5 Kiểm chứng sư phạm | 5/5 kịch bản kiểm chứng tính hợp lý và thứ tự sư phạm phải vượt qua toàn bộ | Quên sau 30 ngày: xác suất ôn tập tăng 0,0 → 0,999; Đổi mục tiêu: độ lệch phân bố xác suất L1 = 1,24; Khóa Lab khi chưa đạt Tầng 5 (chọn Learn_New); Mệt mỏi/yếu giảm gợi ý bài khó (độ lệch L1 = 0,02); Nút xếp lớp 0,50 chặn Lab/Playbook (chọn Deep_Probe) | Đạt (5/5) |
| Cổng 8: Độ khớp NumPy & chữ ký SHA-256 | Sai lệch tối đa giữa PyTorch và NumPy ≤ 10⁻⁵ và khớp mã băm tệp | Sai lệch đầu ra xác suất (logits) = 7,63 × 10⁻⁶; sai lệch nhánh giá trị (Value) = 3,81 × 10⁻⁶; khớp SHA-256 | Đạt |

### 3.2.4. Thử nghiệm cắt bỏ thành phần (Ablation Study) và Hiệu năng phục vụ thực tế

Để giải trình lý do lựa chọn thiết kế GNN 3 lớp và ngân sách 350.000 bước, Bảng 3.5 và Hình 3.5 đối chiếu các cấu hình cắt bỏ thành phần trên cùng hạt giống 303 và bộ 500 tập mô phỏng.

Bảng 3.5: Kết quả thử nghiệm cắt bỏ thành phần theo độ sâu mạng GNN (Zero-Shot) và ngân sách mẫu (Miền đã biết)

| Trục thử nghiệm | Biến thể cấu hình | Phần thưởng TB ± ĐLC | Hoàn thành (%) | Số bước TB | Tỷ lệ thô sai (%) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Độ sâu bộ mã hóa (Zero-Shot 10 nút) | MLP-PPO (Không truyền thông điệp) | 43,51 ± 16,70 | 84,8 | 60,90 | 95,13 (khi tắt che) |
| | GNN 1 lớp (Chỉ xét lân cận 1 bước) | 65,22 ± 16,20 | 96,0 | 45,49 | 2,79 (khi tắt che) |
| | **GNN 3 lớp (Đang dùng, 3 bước đồ thị)** | **64,45 ± 14,43** | **99,6** | **42,52** | **0,10 (giảm 28 lần)** |
| Ngân sách mẫu (5 cụm đã biết) | 87.500 bước môi trường (25% ngân sách) | 63,67 ± 12,88 | 95,6 | 43,88 | 0,00 (bật rào chắn) |
| | 175.000 bước môi trường (50% ngân sách) | 63,55 ± 13,00 | 95,6 | 43,90 | 0,00 (bật rào chắn) |
| | **350.000 bước môi trường (Đầy đủ)** | **65,00 ± 13,62** | **97,0** | **42,52** | **0,00 (bật rào chắn)** |

Phân tích Bảng 3.5 và Hình 3.5 cho thấy kết quả rất có ý nghĩa: mặc dù GNN 1 lớp có phần thưởng trung bình trên đồ thị nhỏ ngang ngửa GNN 3 lớp (65,22 so với 64,45), việc chỉ nhìn được các nút lân cận trực tiếp 1 bước khiến tỷ lệ chọn hành động thô vi phạm của GNN 1 lớp ở mức 2,79% và tỷ lệ hoàn thành dừng ở 96,0%. Khi mở rộng lên 3 lớp truyền thông điệp có hướng, mạng nắm bắt được chuỗi phụ thuộc sâu 3 bước trên đồ thị DAG, đẩy tỷ lệ hoàn thành lên 99,6%, giảm độ dài lộ trình còn 42,52 bước và giảm tỷ lệ hành động thô bất hợp lệ xuống 28 lần (chỉ còn 0,099%). Tương tự, tăng ngân sách huấn luyện lên đủ 350.000 bước giúp giải quyết các quỹ đạo dài của đồ thị 33 nút và nâng tỷ lệ hoàn thành trên 5 cụm lên 97,0%.

![Thử nghiệm cắt bỏ thành phần ngân sách mẫu và độ sâu lớp truyền thông điệp GNN-PPO](../assets/charts/fig_3_05_ablation_study.png)

Hình 3.5: Thử nghiệm cắt bỏ thành phần về đường cong ngân sách mẫu (trái) và số lớp truyền thông điệp GNN (phải)

Ở khía cạnh hiệu năng vận hành thực tế trên cụm 4 dịch vụ FastAPI chạy trong Docker Compose, kết quả đo tải đồng thời 20 người dùng ảo trên Hình 3.6 ghi nhận độ trễ trung vị toàn hệ thống đạt 130,92 ms, độ trễ p95 toàn tuyến đạt 256,25 ms (đáp ứng tốt ngưỡng dưới 400 ms) và riêng đường dẫn suy luận khuyến nghị GNN-PPO qua NumPy thuần đạt độ trễ p95 bằng 242,89 ms (nằm dưới ngưỡng mục tiêu 250 ms) với tỷ lệ lỗi máy chủ HTTP 5xx bằng 0,0%.

![Độ trễ thực tế của hệ thống 4 microservices khi chịu tải đồng thời 20 người dùng ảo](../assets/charts/fig_3_06_20vu_latency.png)

Hình 3.6: Kết quả đo độ trễ thực tế qua API Gateway tới 4 dịch vụ khi chịu tải đồng thời 20 người dùng ảo (0,0% lỗi HTTP 5xx)

---

## 3.3. Giao diện và chức năng tiêu biểu của chương trình

Toàn bộ các màn hình dưới đây được chụp trực tiếp từ hệ thống Plumora đang vận hành trên cụm Docker Compose thực tế (cổng giao diện 3000 kết nối API Gateway cổng 8000), phân chia theo từng cổng truy cập và vai trò sử dụng.

### 3.3.1. Cổng Công khai và Xác thực đa cổng

![Trang chủ Công khai hệ thống Plumora](../assets/screenshots/fig_3_07_public_showcase.png)

Hình 3.7: Giao diện Trang chủ Công khai của hệ thống Plumora

- **Luồng thao tác và hiển thị (Hình 3.7):** Khách vãng lai khi truy cập địa chỉ gốc hệ thống sẽ thấy trang giới thiệu tổng quan với bảng màu xanh lục trang nhã, thanh điều hướng trên cùng dẫn tới các mục Phương pháp học, Lộ trình học, Về Plumora và hai nút Đăng nhập / Bắt đầu học. Khối nội dung chính trình bày triết lý sư phạm của nền tảng cùng 4 chỉ số thật đồng bộ từ kho học liệu (33 khái niệm cốt lõi liên thông, 5 chuyên ngành cùng lộ trình thích ứng toàn diện, 275 câu hỏi đào sâu 5 tầng và 33 phòng Lab thực chiến cô lập).
- **Xử lý nghiệp vụ:** Trang công khai được phục vụ tĩnh từ máy chủ biên Nginx và chỉ gọi các API công khai không yêu cầu phiên đăng nhập; nút Bắt đầu miễn phí điều hướng sang luồng đăng ký và khảo sát đầu vào cho người học mới.

![Giao diện Đăng nhập đa cổng tách biệt cho Học viên và Nhân sự Back-Office](../assets/screenshots/fig_3_08_auth_dual_portal.png)

Hình 3.8: Giao diện Đăng nhập đa cổng tách biệt giữa Cổng Học viên (trái) và Cổng Back-Office (phải)

- **Luồng thao tác và hiển thị (Hình 3.8):** Hệ thống tách biệt rõ hai cổng đăng nhập nhằm tránh nhầm lẫn vai trò và tăng cường bảo mật. Bên trái là Cổng Học viên (/login) hỗ trợ tab Đăng nhập / Đăng ký mới bằng email, tên đăng nhập hoặc liên kết OAuth Google/GitHub. Bên phải là Cổng Quản trị và Chuyên gia (/backoffice/login) sử dụng bố cục chia đôi đối xứng với cột trái là đồ họa kiến trúc hệ thống nền xanh đậm kèm thông điệp điều hành học liệu và mô hình khuyến nghị, cột phải là biểu mẫu nhập tài khoản nhân sự nội bộ (Expert / Admin) do Quản trị viên cấp.
- **Xử lý nghiệp vụ:** Mật khẩu đăng nhập được kiểm chứng qua hàm băm Argon2id tại user-auth-service; JWT phát hành kèm mã định danh phiên và cookie HttpOnly kiểm tra cổng hợp lệ. Nếu tài khoản học viên cố ý đăng nhập vào cổng Back-Office, hệ thống từ chối ngay với mã lỗi 403 và ghi nhật ký kiểm toán.

### 3.3.2. Cổng Học viên (Learner Portal)

![Trung tâm Lộ trình và Mục tiêu học tập đa chuyên ngành](../assets/screenshots/fig_3_09_learner_domains.png)

Hình 3.9: Trung tâm Lộ trình và Mục tiêu học tập đa chuyên ngành của Học viên

- **Luồng thao tác và hiển thị (Hình 3.9):** Sau khi đăng ký và hoàn tất hoặc bỏ qua bước khảo sát định hướng, học viên vào Trung tâm Học tập (/domains). Bố cục thẻ lưới xanh ngọc gồm thanh điều hướng nổi bên trái (tích hợp biểu tượng trợ lý Plumi), hai thẻ chỉ số Tiến độ mục tiêu (0/33) và Độ bền trí nhớ Ebbinghaus, dải Lịch ôn tập Ebbinghaus, thẻ xanh Nhiệm vụ tiếp theo ở cột phải, biểu ngữ Lộ trình Kỹ sư Phần mềm Toàn diện (2 Pha) và 5 thẻ chuyên ngành chuyên sâu phía dưới (mỗi thẻ gắn rõ trạng thái thuộc Pha 2 cùng số chủ đề vững).
- **Xử lý nghiệp vụ:** Mọi dữ liệu tiến độ trên từng thẻ (ví dụ Backend 0/12 vững, Frontend 0/10, DevOps 0/9) được tổng hợp trực tiếp từ assess_svc.user_node_competency và content_svc.domain_concept_map; trạng thái kích hoạt mục tiêu tuân thủ ràng buộc chỉ duy nhất một mục tiêu đang hoạt động tại một thời điểm.

![Bản đồ lộ trình đồ thị DAG và trợ lý điều phối Plumi đang mở](../assets/screenshots/fig_3_10_learner_roadmap_plumi.png)

Hình 3.10: Bản đồ lộ trình theo 4 tầng học thuật và hộp thoại gợi ý 3 bước tiếp theo từ trợ lý Plumi

- **Luồng thao tác và hiển thị (Hình 3.10):** Khi chọn một chuyên ngành (ví dụ Kỹ thuật Backend & Hệ thống Phân tán), giao diện hiển thị lộ trình phân tầng T1..T4 kèm bộ lọc (Tất cả 12, Plumi đề xuất, Cần ôn, Liên thông 8) và nút chuyển giữa chế độ Giáo trình / Sơ đồ DAG. Nhấn biểu tượng trợ lý Plumi trên thanh điều hướng nổi bên trái sẽ mở hộp thoại Plumi · Điều phối (Đang dẫn đường) hiển thị giải trình sư phạm tiếng Việt dựa trên cây phụ thuộc, lộ trình hoạch định 3 bước tiếp theo (Lý thuyết → 5 tầng → Lab), mục Vì sao Plumi chọn bước này và nút Học Lý thuyết Ngay.
- **Xử lý nghiệp vụ:** Dịch vụ recommendation-ai đọc vector 14 đặc trưng từ Redis Feature Store (hoặc truy vấn bù PostgreSQL nếu thiếu đệm), chạy mô hình GNN-PPO bằng NumPy thuần kết hợp 4 lớp rào chắn bảo vệ, mô phỏng thêm 3 bước tiếp theo (3-Step Rollout) và ghi nhật ký khuyến nghị phục vụ đối soát hành vi.

![Bài học Playbook 5 khối và Sơ đồ luồng kiến trúc tương tác từng bước](../assets/screenshots/fig_3_11_learner_playbook_svg.png)

Hình 3.11: Không gian học Playbook 5 khối kèm sơ đồ kiến trúc tương tác từng bước

- **Luồng thao tác và hiển thị (Hình 3.11):** Bước 1 của mỗi khái niệm là màn hình Playbook (/playbook), gồm thanh tiến trình 3 chặng trên cùng (1. Lý thuyết / 2. Đào sâu 5 tầng / 3. Thực hành Lab), sơ đồ luồng kiến trúc SVG tương tác cho phép học viên bấm chuyển từng bước (hoặc chạy tự động, bật chế độ mô phỏng sự cố), thanh Mục lục 5 phần và bảng Tiến độ & Bước tiếp theo ở cột phải. Phía cuối bài học có phần câu hỏi kiểm tra nhanh phía máy chủ.
- **Xử lý nghiệp vụ:** Người học bắt buộc vượt qua bài kiểm tra nhanh ở ngưỡng từ 80% trở lên (đáp án đúng được giữ hoàn toàn tại server; nếu đạt dưới 80% phải chờ 20 giây trước khi thử lại) mới mở khóa được chặng Kiểm tra Đào sâu 5 tầng và cập nhật mức hiểu ban đầu tối thiểu lên 0,25.

![Phòng đào sâu 5 tầng với giao diện đối chiếu tiêu chí Rubric Tầng 3](../assets/screenshots/fig_3_12_learner_depth_probe.png)

Hình 3.12: Phòng đào sâu 5 tầng ở câu hỏi tình huống xử lý sự cố Tầng 3 với bảng tiêu chí Rubric đối chiếu

- **Luồng thao tác và hiển thị (Hình 3.12):** Ở chặng Đào sâu 5 tầng (/depth-probe), thanh tiến trình phía trên theo dõi T1 Khái niệm → T2 Cơ chế → T3 Tình huống → T4 Đánh đổi → T5 Bản chất. Khi lên đến Tầng 3–5 dạng tự luận, màn hình chia hai cột rõ ràng: cột trái niêm yết công khai các tiêu chí chấm bài kèm trọng số phần trăm (ví dụ tiêu chí chẩn đoán lỗi cạn kiệt cổng tạm TCP 50% và giải pháp HTTP Keep-Alive 50%) cùng tiến trình phiên (Tầng 1, Tầng 2 đạt 100%); cột phải hiển thị đề bài tình huống thực tế, ô soạn phân tích kỹ thuật có bộ đếm ký tự/từ tối thiểu và số lượt thử (Lần thử 1/3).
- **Xử lý nghiệp vụ:** Khi học viên nộp bài, assessment-grader thực thi giao dịch 3 pha: đọc câu hỏi và kiểm tra tính duy nhất của lượt nộp ở Pha 1; gửi bài viết tới SharedLlmGatewayAdapter trong thời gian chờ tối đa 15 giây (ưu tiên bộ nhớ đệm Redis 24 giờ khi trùng nội dung, hoặc tự chuyển sang bộ chấm từ khóa dự phòng nếu không có khóa LLM hay mạch ngắt mở) ở Pha 2; và ghi cộng dồn từng tiêu chí đã đạt cùng sự kiện Outbox ở Pha 3. Nếu trả lời thiếu ý dưới 3 lượt, hệ thống phản hồi câu hỏi gợi mở Socratic theo đúng tiêu chí còn thiếu; nếu đạt đồng thời mức hiểu từ 75% và vượt qua Tầng 5, hệ thống mở khóa phòng Lab.

![Phòng thực hành Engineering Lab dạng sửa lỗi mã nguồn Python](../assets/screenshots/fig_3_13_learner_code_lab.png)

Hình 3.13: Phòng thực hành Engineering Lab dạng sửa lỗi mã nguồn (Code Fix) với trình soạn thảo mã và khu vực chạy thử

- **Luồng thao tác và hiển thị (Hình 3.13):** Với các khái niệm thực hành lập trình (như net-internet), phòng Lab (/code-sandbox) hiển thị đề bài, mục yêu cầu kỹ thuật bắt buộc và danh sách ca kiểm thử công khai ở cột trái; cột phải tích hợp trình soạn thảo mã có đánh số dòng, thanh giới hạn tài nguyên (tối đa 3.000 ms, 128 MB RAM), nút Chạy thử (hoặc tổ hợp Ctrl+Enter) tách biệt với nút Nộp bài và khung hiển thị kết quả kiểm thử ngay bên dưới.
- **Xử lý nghiệp vụ:** Thao tác Chạy thử gọi riêng endpoint chỉ đọc (/code-sandbox/run) trong tiến trình không kết nối mạng, chỉ kiểm tra trên test công khai và không ghi dữ liệu đánh giá; thao tác Nộp bài (/submit) chạy toàn bộ test công khai lẫn test ẩn, ghi giao dịch 3 pha nâng mức làm chủ lên 1,00 và phát sự kiện CompetencyUpdatedEvent sang hệ thống khuyến nghị AI.

![Phòng thực hành Engineering Lab dạng phân tích sự cố Incident Triage Console](../assets/screenshots/fig_3_14_learner_incident_lab.png)

Hình 3.14: Phòng thực hành Engineering Lab dạng phân tích sự cố sản xuất (Incident Triage Console)

- **Luồng thao tác và hiển thị (Hình 3.14):** Với các chủ đề vận hành hệ thống (như os-basics), phòng Lab hiển thị giao diện Console Ứng cứu Sự cố Production (mức nghiêm trọng SEV-1, dịch vụ gặp sự cố, chỉ số FD Usage = 100%), luồng nhật ký có tô màu theo từng dòng lỗi để học viên nhấp khoanh vùng dòng nghi vấn ở Bước 1, chọn nguyên nhân gốc rễ ở Bước 2 và nhập phương án xử lý/phòng ngừa ở Bước 3 trước khi nộp bài.
- **Xử lý nghiệp vụ:** Máy chủ đối chiếu tập dòng lỗi đã chọn (chỉ số F1), phương án nguyên nhân gốc rễ và đánh giá phương án xử lý bằng Rubric để tính điểm tổng hợp; bài đạt từ 75% trở lên công nhận làm chủ 100% khái niệm và kích hoạt chu kỳ nhắc ôn Ebbinghaus.

### 3.3.3. Cổng Chuyên gia nội dung (Expert Portal)

![Không gian biên soạn CMS hai vùng và Bản đồ DAG của Chuyên gia nội dung](../assets/screenshots/fig_3_15_expert_cms_dag.png)

Hình 3.15: Không gian quản trị học liệu hai vùng (Bản đồ DAG bên trái và Thanh tra nút bên phải) của Chuyên gia nội dung

- **Luồng thao tác và hiển thị (Hình 3.15):** Khi đăng nhập với tài khoản Expert (/backoffice/studio/domains/backend), Chuyên gia làm việc trong không gian 2 vùng trực quan: thanh công cụ trên cùng chuyển đổi giữa Bản đồ DAG, Kiểm duyệt trạng thái và Khuôn mẫu Mục tiêu, kèm nút mở trợ lý AI Copilot (hộp thoại xem trước 2 cột cho phép tạo lại từng trụ cột nội dung), nút Cài đặt ngành/Xóa nháp và nút Lưu Đồ thị. Bên trái là bản đồ các khái niệm phân tầng T1..T4 có thẻ tìm kiếm và lọc (Tất cả 12, Dùng chung 8, Nháp 0); bên phải là bảng thanh tra thuộc tính của khái niệm đang chọn (cho phép sửa tên, đổi tầng, bật chế độ Dùng chung Core Spine, thêm cạnh tiên quyết và bấm Mở Studio biên soạn).
- **Xử lý nghiệp vụ:** Mọi thao tác nối cạnh tiên quyết đều được máy chủ chạy thuật toán Kahn [20] kiểm tra không chu trình trước khi lưu, đồng thời kiểm tra cổng sẵn sàng 5 trụ cột (Playbook, câu hỏi 5 tầng, Lab) trước khi cho phép xuất bản lên Cổng Học viên và đồng bộ phiên bản đồ thị mới qua Redis Streams.

![Studio biên soạn câu hỏi và công cụ chạy thử bộ chấm Rubric trực tiếp](../assets/screenshots/fig_3_16_expert_rubric_dryrun.png)

Hình 3.16: Công cụ chạy thử bộ chấm Rubric trực tiếp (Live Rubric Dry-Run) trong Studio biên soạn của Chuyên gia

- **Luồng thao tác và hiển thị (Hình 3.16):** Bên trong Studio biên soạn tại thẻ 3. Câu hỏi & Rubric, Chuyên gia có thể sửa câu hỏi, điều chỉnh trọng số và từ khóa bắt buộc của từng tiêu chí, sau đó bấm dán lời giải tham chiếu vào khung Kiểm thử Bộ chấm Rubric Trực tiếp để chạy chấm thử ngay trên trình duyệt. Trong ảnh chụp thực tế với câu hỏi Tầng 3 chủ đề web-http (ngưỡng đạt chung ≥ 75%), bộ chấm thử trả về kết quả ngay lập tức gồm điểm số 75% (ĐẠT NGƯỠNG >= 75%), nhãn bộ chấm đang kích hoạt (Bộ chấm Từ khóa Rubric (Fallback) · Ngưỡng đạt chung: 75%), phân tích điểm chi tiết cả hai tiêu chí (Tiêu chí 1 trọng số 50% đạt 100%, Tiêu chí 2 trọng số 50% đạt 50%) cùng các thẻ từ khóa đã khớp và từ khóa còn thiếu.
- **Xử lý nghiệp vụ:** API chấm thử (dry-run) chỉ chạy tính toán trực tiếp trên bộ chấm mà không ghi vào lịch sử làm bài hay bộ đệm huấn luyện RL của học viên thật, giúp Chuyên gia hiệu chỉnh bộ từ khóa và trọng số Rubric chính xác trước khi xuất bản đề.

### 3.3.4. Cổng Quản trị viên (Admin Portal)

![Trung tâm AI Khuyến nghị — Thẻ Hiệu quả AI với các chỉ số ZPD, phân bố chế độ học và Top chủ đề ưu tiên](../assets/screenshots/fig_3_17_admin_ai_center.png)

Hình 3.17: Trung tâm AI Khuyến nghị — Thẻ Hiệu quả AI với các chỉ số ZPD, phân bố chế độ học và Top chủ đề ưu tiên

- **Luồng thao tác và hiển thị (Hình 3.17):** Khi Quản trị viên truy cập Trung tâm AI Khuyến nghị (gồm 4 thẻ chức năng: Hiệu quả AI, Cập nhật AI (Online RL), Kiểm duyệt & Phiên bản và Giám sát LLM; mặc định mở tại /backoffice/mlops/observability), giao diện hiển thị 4 thẻ chỉ số thực tế đo từ hệ thống: Tổng lượt gợi ý AI (109 lượt), Đúng điều kiện tiên quyết (100,0%), Học viên làm theo gợi ý (22,6%) và Gợi ý vừa sức ZPD (100,0% từ phản hồi 1/1 vừa sức). Ở nửa dưới là biểu đồ tròn phân bố 3 chế độ học đã đề xuất (Học bài mới 57 lượt chiếm 52,3%, Đào sâu 5 tầng 41 lượt chiếm 37,6%, Thực hành Code Lab 11 lượt chiếm 10,1%) và bảng xếp hạng Top 4 chủ đề được AI ưu tiên (net-internet 60 lượt, fe-dom-events 25 lượt, os-basics 22 lượt, db-relational 2 lượt).
- **Xử lý nghiệp vụ:** Chỉ số ZPD được dịch vụ AI đồng bộ chính xác từ assessment-grader qua giao tiếp nội bộ có xác thực (loại trừ lượt xếp lớp và ưu tiên phản hồi thực tế của người học). Huy hiệu góc phải trên thanh thẻ cho biết ngay trạng thái an toàn của cổng kiểm định và phiên bản mô hình đang hoạt động.

![Giao diện Sổ đăng ký mô hình, đối sánh 4 tiêu chí an toàn và hoàn tác 1-Click Rollback](../assets/screenshots/fig_3_18_admin_model_registry.png)

Hình 3.18: Thẻ Kiểm duyệt & Phiên bản trong Trung tâm AI Khuyến nghị với bảng so sánh an toàn và nút hoàn tác 1-Click Rollback

- **Luồng thao tác và hiển thị (Hình 3.18):** Tại thẻ Kiểm duyệt & Phiên bản (/backoffice/mlops/model-registry), Quản trị viên quan sát Kho phiên bản AI ở cột phải (có bộ lọc Tất cả / Đạt chuẩn / Bị chặn), đối chiếu bảng So sánh an toàn trước khi đưa vào sử dụng trên 4 tiêu chí bắt buộc bên trái (Độ ổn định chính sách KL = 0,0000 ≤ 0,0200; Tỷ lệ gợi ý sai tiên quyết thô = 0,13% < 5,0%; Vi phạm sau lớp bảo vệ = 0,00%; Hiệu quả so với bản đang chạy = 1,000 ≥ 0,980 — đạt chuẩn an toàn), biểu đồ so sánh độ lệch KL phía dưới và nút 1-Click Rollback ở góc trên phải; khối chạy 5 kiểm chứng tính hợp lý sư phạm được tích hợp ngay bên dưới cùng trang.
- **Xử lý nghiệp vụ:** Hệ thống chỉ mở khóa nút Kích hoạt khi phiên bản ứng viên đạt nhãn PASSED trên đủ 4 tiêu chí kiểm định trực tuyến; thao tác kích hoạt hoặc hoàn tác 1-Click Rollback sử dụng cơ chế khóa đồng thời theo giao dịch của PostgreSQL (pg_advisory_xact_lock) kết hợp cập nhật ngay con trỏ mô hình trong Redis và kiểm chứng mã băm SHA-256 trước khi nạp vào bộ nhớ phục vụ.

![Giao diện Giám sát LLM, trạng thái mạch ngắt Redis và nhật ký gọi API](../assets/screenshots/fig_3_19_admin_llm_monitor.png)

Hình 3.19: Thẻ Giám sát LLM trong Trung tâm AI Khuyến nghị theo dõi trạng thái mạch ngắt, hạn mức ngày và nhật ký gọi trực tiếp

- **Luồng thao tác và hiển thị (Hình 3.19):** Tại thẻ thứ tư Giám sát LLM (/backoffice/mlops/llm), thanh trạng thái hiển thị mô hình đang kết nối (gemini-3.8-flash, timeout dự phòng cục bộ 8 giây, Pre-Gate bật), nhãn Đã kết nối API, trạng thái mạch ngắt Circuit ổn định, cùng nút Làm mới và Kiểm tra kết nối (Ping). Bốn thẻ chỉ số phía trên theo dõi Tỷ lệ thành công 24 giờ (85% — 11/13 lượt), Quota Request trong ngày (11/500 — 2% giới hạn cục bộ), Token hôm nay & ước tính chi phí (5.904 token, xấp xỉ 225 đ trên trần 250.000 token) và Độ trễ LLM (trung bình 2.790 ms, p95 là 9.380 ms, 0 timeout). Hai bảng phía dưới lần lượt phân rã lưu lượng theo từng tính năng (Chấm tự luận 5-Depth, AI Authoring Copilot và Ping kiểm tra kết nối) và liệt kê 40 lượt gọi gần nhất kèm cột Ghi chú lỗi đã làm sạch.
- **Xử lý nghiệp vụ:** Mọi lượt gọi qua SharedLlmGatewayAdapter từ các dịch vụ nội bộ đều được tổng hợp an toàn về bảng rec_ai_svc.llm_usage_logs (không lưu khóa API hay nội dung bài làm thô, cột error_summary giới hạn 240 ký tự). Cơ chế mạch ngắt dùng khóa Redis đồng bộ giữa các dịch vụ và tự chuyển sang bộ chấm từ khóa dự phòng ngay khi vượt hạn mức ngày hoặc phát sinh 3 lỗi liên tiếp.

---

## 3.4. Kiểm thử Hệ thống, Bảo mật và Hiệu năng

Để bảo đảm độ tin cậy về mặt logic sư phạm, an toàn dữ liệu và tính ổn định khi triển khai đa dịch vụ, toàn bộ mã nguồn và hệ thống đang chạy được kiểm chứng qua nhiều lớp kiểm thử tự động từ đơn vị đến tích hợp trực tiếp trên trình duyệt thật. Kết quả tổng hợp được trình bày trong Bảng 3.6.

Bảng 3.6: Tổng hợp kết quả kiểm thử tự động, kiểm tra bảo mật và đo hiệu năng hệ thống Plumora

| Hạng mục kiểm thử | Công cụ và phạm vi kiểm chứng | Số lượng / Kết quả thực tế | Trạng thái & Nguồn thực thi |
| :--- | :--- | :--- | :---: |
| Kiểm thử tĩnh và kiểu dữ liệu | Ruff (Backend & RL), Mypy (202 file Backend + 25 file RL), ESLint & TypeScript (Frontend), kiểm tra lỗ hổng thư viện npm | 0 lỗi cú pháp, 0 lỗi kiểm tra kiểu tĩnh, 0 cảnh báo bảo mật mức cao | Đạt (0 lỗi trên toàn bộ mã nguồn Backend, RL và Frontend trong chuỗi kiểm tra CI) |
| Kiểm thử đơn vị & hành vi Backend | Pytest bao phủ Domain, Use Cases, cô lập 4 schema, Outbox, Sandbox, OTP HMAC/Redis Lua, LLM Gateway & Fallback và kiểm toán dữ liệu | 258 / 258 ca kiểm thử đạt (trên 61 tệp kiểm thử, kết nối PostgreSQL & Redis thật) | Đạt (chạy trực tiếp trên PostgreSQL 16 và Redis 7 thật) |
| Kiểm thử hạt nhân AI & RL | Pytest kiểm chứng môi trường 14 chiều, hàm thưởng, độ bền Ebbinghaus, đối chiếu PyTorch ↔ NumPy và 5 Sanity Checks | 28 / 28 ca kiểm thử đạt (2,96 giây) | Đạt (kiểm định tự động toàn bộ module AI/RL) |
| Kiểm thử đơn vị Frontend | Vitest kiểm tra các thành phần giao diện Cổng Học viên, Back-Office, đồng bộ lộ trình thích ứng, SVG Layout, điều hướng và phân quyền | 46 / 46 tệp kiểm thử (221 / 221 ca kiểm thử đạt) | Đạt (chạy kiểm định toàn bộ bộ kiểm thử giao diện) |
| Kiểm thử tích hợp toàn tuyến & trình duyệt thật | Live Fullstack Integration qua API Gateway (:8000), kiểm thử Chromium E2E trên Desktop & Mobile kèm kiểm thử tình huống lỗi chủ đích (Negative Control) | Luồng tích hợp đạt 1/1; Chromium kiểm tra 14 trạng thái giao diện ở khổ 1440px ghi nhận 0 lỗi trang, 0 lỗi console, 0 lỗi HTTP ≥ 400, 0 lỗi tràn ngang | Đạt (kiểm thử trực tiếp trên cụm Docker Compose cùng bộ E2E & Negative Control trong CI) |
| Kiểm thử bảo mật biên | Chặn đường dẫn nội bộ từ bên ngoài, chặn tấn công duyệt thư mục nhiều lần mã hóa, thu hồi JWT Redis và cô lập Sandbox | Chặn truy cập nội bộ trả mã 403 (cả Nginx lẫn Gateway); duyệt thư mục trả 400; route cũ trả 404; thu hồi JWT trả 401; 4 tài khoản DB cô lập theo schema | Đạt (kiểm chứng trong chuỗi CI hệ thống và cấu hình biên đang chạy) |
| Đo hiệu năng chịu tải thực tế | Đo 20 người dùng ảo truy cập đồng thời qua API Gateway tới 4 dịch vụ FastAPI | Tổng hợp p50 = 130,92 ms; tổng hợp p95 = 256,25 ms (< 400 ms); GNN-PPO p95 = 242,89 ms (< 250 ms); tỷ lệ lỗi HTTP 5xx = 0,0% | Đạt (đo trên bộ 4 dịch vụ thực tế, minh họa tại Hình 3.6) |

Từ Bảng 3.6 cho thấy mọi yêu cầu cốt lõi về chức năng, tính tuần tự chống học nhảy cóc, an toàn thực thi mã nguồn và tốc độ suy luận thời gian thực của hệ thống Plumora đều đã được kiểm chứng thực nghiệm trên cả môi trường kiểm thử tự động lẫn cụm container đang vận hành. Quá trình rà soát trực tiếp toàn bộ 14 trạng thái màn hình thực tế trên cả Cổng Học viên và Cổng Back-Office đều vận hành ổn định, không phát sinh lỗi máy chủ, không có lỗi console trình duyệt và hiển thị nhất quán trên trình duyệt desktop lẫn di động.
