<!-- MAIN_SECTION_START -->
# PHẦN MỞ ĐẦU

## 1. Tổng quan đề tài

Trong bối cảnh công cụ trí tuệ nhân tạo sinh mã ngày càng phổ biến, năng lực cốt lõi của một Kỹ sư Phần mềm không còn dừng lại ở việc ghi nhớ cú pháp hay chép lại các đoạn mã mẫu, mà đòi hỏi hiểu sâu bản chất hệ thống, khả năng thiết kế kiến trúc, đánh giá chất lượng mã nguồn và xử lý sự cố vận hành thực tế. Tuy nhiên, phần lớn các hệ thống quản lý học tập trực tuyến hiện nay vẫn bộc lộ bốn bất cập lớn trong đào tạo chuyên ngành:

1. **Lộ trình học tập tĩnh, thiếu khả năng thích ứng cá nhân:** Người học ở nhiều trình độ nền khác nhau thường phải đi qua cùng một danh sách bài học cố định, gây lãng phí thời gian với những nội dung đã vững hoặc dẫn tới quá tải khi tiếp cận kiến thức vượt quá vùng phát triển gần (ZPD) [4].
2. **Đánh giá bề mặt gây ra ảo giác năng lực:** Nhiều nền tảng chỉ ghi nhận tiến độ dựa trên thời lượng xem bài giảng hoặc trắc nghiệm ghi nhớ đơn giản, không kiểm chứng được người học có hiểu cơ chế vận hành, biết phân tích đánh đổi kỹ thuật hay tự sửa lỗi trong môi trường thực thi thực tế hay không.
3. **Thiếu cơ chế chống suy giảm trí nhớ dài hạn:** Kiến thức kỹ thuật sẽ suy giảm dần theo thời gian theo quy luật đường cong quên Ebbinghaus [5] nếu không được nhắc ôn tập đúng ngưỡng, trong khi đa số hệ thống chỉ đẩy bài mới một chiều.
4. **Thiếu liên kết phụ thuộc tiên quyết và thực hành an toàn:** Các khái niệm Kỹ thuật Phần mềm gắn kết chặt chẽ với nhau theo cấu trúc đồ thị có hướng không chu trình (DAG). Việc học nhảy cóc qua các kiến thức nền tảng (như mạng máy tính, hệ điều hành hay giao thức HTTP) làm tăng tỷ lệ bỏ cuộc; đồng thời, việc cho phép chạy mã nguồn trực tiếp trên máy chủ lại tiềm ẩn nguy cơ mất an toàn hệ thống nếu không có môi trường thực thi cô lập.

Xuất phát từ những hạn chế thực tiễn đó, đề tài xây dựng hệ thống Plumora — nền tảng quản lý và khuyến nghị lộ trình học tập cá nhân hóa (Adaptive Learning) ứng dụng mô hình Học tăng cường Đồ thị (Graph Reinforcement Learning) [1], [21], kết nối chặt chẽ giữa đồ thị tri thức, quy trình kiểm chứng năng lực nhiều tầng, phòng thực hành cô lập và cơ chế ra quyết định thích ứng theo thời gian thực.

## 2. Mục tiêu đề tài

Đề tài hướng tới hai nhóm mục tiêu song hành về mặt kỹ thuật phần mềm và thuật toán trí tuệ nhân tạo:

### 2.1. Mục tiêu về hệ thống phần mềm

- **Xây dựng nền tảng web tách biệt hai cổng nghiệp vụ:** Cổng Học viên phục vụ khảo sát định hướng, kiểm tra xếp lớp, học lý thuyết tương tác, đào sâu năng lực và thực hành; cổng Quản trị nội dung và vận hành AI dành cho Chuyên gia nội dung và Quản trị viên.
- **Thiết kế kiến trúc phân tán cô lập và tin cậy:** Tổ chức hệ thống theo mô hình 4 dịch vụ độc lập (xác thực người dùng, quản lý đồ thị tri thức, đánh giá năng lực và khuyến nghị AI) theo kiến trúc sạch phân tầng (Clean Architecture) [2], tách biệt dữ liệu thành 4 lược đồ cơ sở dữ liệu riêng và đồng bộ bất đồng bộ bảo toàn sự kiện qua mẫu hộp thư đi trong giao dịch (Transactional Outbox) [3] kết hợp Redis Streams.
- **Đảm bảo tính toàn vẹn sư phạm và an toàn thực thi mã:** Áp dụng lộ trình kiểm chứng tuần tự có ràng buộc (chẩn đoán đầu vào giới hạn trần 50% để tránh mở khóa nhảy cóc, kiểm tra nhanh phía máy chủ đạt tối thiểu 80% trước khi đào sâu 5 tầng, chấm tự luận cộng dồn theo tiêu chí kèm gợi ý dẫn dắt theo phương pháp Socratic, mở khóa phòng thực hành cô lập không kết nối mạng và tách biệt giữa chạy thử chỉ đọc với nộp bài chấm điểm chính thức).

### 2.2. Mục tiêu về thuật toán AI và Học tăng cường

- **Mô hình hóa bài toán khuyến nghị trên đồ thị không rò rỉ dữ liệu:** Thiết kế không gian trạng thái 14 đặc trưng quan sát trên mỗi nút đồ thị, phản ánh tiến độ, độ tin cậy, độ bền trí nhớ Ebbinghaus, tỷ lệ đạt theo cụm chuyên môn và tín hiệu mệt mỏi phiên học; tuyệt đối không đưa các tham số ẩn của trình mô phỏng vào đầu vào mô hình.
- **Huấn luyện mô hình GNN-PPO có khả năng chuyển giao sang đồ thị mới chưa từng học (Zero-Shot):** Thiết kế mạng nơ-ron đồ thị có hướng 3 lớp kết hợp nhánh ước lượng giá trị trạng thái độc lập (Critic) và thuật toán Tối ưu chính sách lân cận (PPO), cho phép suy luận trên đồ thị có số lượng khái niệm thay đổi và tổng quát hóa sang đồ thị hoàn toàn mới mà không cần huấn luyện lại.
- **Tích hợp rào chắn sư phạm và cơ chế cập nhật trực tuyến an toàn:** Kết hợp bộ lọc chặn các hành động chưa đủ điều kiện tiên quyết (Action Masking) nhằm triệt tiêu nguy cơ gợi ý nhảy cóc bài học, rào chắn chống quá tải khi học viên mệt mỏi, bộ suy luận nhẹ chỉ dùng thư viện tính toán ma trận NumPy thuần trên môi trường vận hành, cùng quy trình cập nhật vi lô trực tuyến có kiểm định ngưỡng phân kỳ KL và khôi phục nhanh phiên bản mô hình cũ.

## 3. Đối tượng và phạm vi nghiên cứu

### 3.1. Đối tượng nghiên cứu

- Đồ thị tri thức (Knowledge Graph DAG) biểu diễn cấu trúc khái niệm chuyên ngành và điều kiện tiên quyết.
- Mô hình Học tăng cường Đồ thị (GNN-PPO), kỹ thuật lọc chặn hành động chưa đủ điều kiện tiên quyết (Action Masking) và tối ưu hóa suy luận không phụ thuộc khung học sâu PyTorch khi phục vụ trực tuyến.
- Đường cong suy giảm trí nhớ Ebbinghaus và nguyên lý vùng phát triển gần (ZPD) trong điều tiết độ khó.
- Kiến trúc phần mềm hướng miền, giao dịch 3 pha, truyền thông hướng sự kiện, chấm tự luận theo bảng tiêu chí có cấu trúc (Rubric) và thực thi mã nguồn trong môi trường cô lập.

### 3.2. Phạm vi nghiên cứu và triển khai

- **Miền tri thức triển khai:** Chuẩn hóa 33 khái niệm Kỹ sư Phần mềm cốt lõi thuộc 5 cụm chuyên ngành (Backend, Frontend, DevOps, Kỹ thuật Dữ liệu và Kiểm thử phần mềm) với 6 khái niệm nền tảng dùng chung đa cụm, 6 khuôn mẫu mục tiêu (gồm 1 lộ trình thích ứng liên cụm và 5 lộ trình chuyên sâu), 275 câu hỏi 5 tầng (110 câu trắc nghiệm Tầng 1–2 và 165 câu tự luận Tầng 3–5), 33 bài thực hành cô lập (15 bài sửa lỗi mã nguồn, 10 bài đánh giá mã nguồn và 8 bài phân tích sự cố) hỗ trợ Python, JavaScript, SQL, cùng 1 đồ thị độc lập giữ ngoài gồm 10 nút dành cho kiểm thử khả năng chuyển giao sang đồ thị mới (Zero-Shot).
- **Môi trường vận hành:** Triển khai đồng bộ toàn bộ dịch vụ qua Docker Compose (cổng giao diện Nginx, API Gateway, 4 dịch vụ FastAPI, PostgreSQL 16, Redis 7 và dịch vụ khởi tạo dữ liệu) trên máy cục bộ, đồng thời triển khai bản thử nghiệm thực tế trên Google Cloud Platform (máy ảo e2-medium tại vùng asia-southeast1-b, tên miền bảo mật HTTPS tự động qua Caddy 2.8 với 9 container hoạt động ổn định và bản sao lưu cơ sở dữ liệu hằng ngày).
- **Giới hạn ngoài phạm vi:** Đề tài chưa triển khai phân hệ thanh toán thương mại, chưa thực hiện thử nghiệm đối chứng dài hạn trên quy mô lớn người học thật (hệ thống đã xây dựng sẵn công cụ thu thập phản hồi và xuất dữ liệu sạch phục vụ đánh giá thực tế trên người học sau này), và chưa triển khai vận hành đa cụm Kubernetes thực tế.

## 4. Phương pháp nghiên cứu và quy trình phát triển phần mềm (SDLC)

Đồ án được thực hiện theo quy trình phát triển phần mềm SDLC [6] gồm 4 giai đoạn chặt chẽ, bảo đảm tính truy vết từ yêu cầu nghiệp vụ tới sản phẩm hoàn chỉnh:

1. **Giai đoạn 1 — Khảo sát, Nghiên cứu lý thuyết và Đặc tả yêu cầu:** Nghiên cứu cơ sở lý thuyết về Học tăng cường Đồ thị, đường cong quên Ebbinghaus, kiến trúc Microservices; đối chiếu các hệ thống học tập hiện có; xác định tác nhân, User Story và các bất biến sư phạm bắt buộc của hệ thống.
2. **Giai đoạn 2 — Phân tích và Thiết kế Hệ thống (System Design):** Mô hình hóa quy trình nghiệp vụ theo làn vai trò (Swimlane) và phân tích hướng đối tượng bằng bộ sơ đồ UML chuẩn gồm ca sử dụng (Use Case), hoạt động (Activity), sơ đồ bền vững tách giao diện–xử lý–dữ liệu (Robustness), tuần tự (Sequence) và lớp (Class); thiết kế kiến trúc hệ thống phân tán (sơ đồ thành phần C4, luồng sự kiện Outbox, máy trạng thái sư phạm, ranh giới bảo mật, sơ đồ triển khai); thiết kế CSDL 4 lược đồ cô lập và mô-đun thuật toán GNN-PPO.
3. **Giai đoạn 3 — Xây dựng Chương trình theo Hướng Kiểm thử (TDD):** Cài đặt mã nguồn theo kiến trúc sạch phân tầng (Clean Architecture), giữ ranh giới rõ ràng giữa tầng miền nghiệp vụ, tầng ứng dụng và tầng hạ tầng; viết kiểm thử đơn vị và kiểm thử ranh giới kiến trúc song song với quá trình phát triển.
4. **Giai đoạn 4 — Kiểm định Chất lượng, Thực nghiệm và Đánh giá:** Thực hiện rà soát độc lập trên 4 trục (giao diện người dùng, chất lượng mã nguồn, bảo mật và cơ sở dữ liệu); tiến hành thực nghiệm định lượng thuật toán trên 500 lượt mô phỏng ở 3 hạt giống ngẫu nhiên cùng nghiên cứu cắt bỏ thành phần (Ablation Study); kiểm chứng toàn hệ thống qua quy trình CI/CD tự động gồm kiểm thử tĩnh, kiểm thử tích hợp, kiểm thử trình duyệt thật, kiểm tra bảo mật biên và đo tải đồng thời.

## 5. Giải pháp công nghệ tổng thể

Hệ thống Plumora lựa chọn tổ hợp công nghệ nhất quán nhằm giải quyết đồng thời bài toán tương tác học tập phức tạp, bảo toàn tính nhất quán dữ liệu và tích hợp trực tiếp mô hình học tăng cường:

- **Tầng Giao diện (Frontend):** Sử dụng React 19, TypeScript, Vite, Tailwind CSS và Recharts. Lựa chọn React 19 kết hợp TypeScript thay vì mô hình web truyền thống tải lại toàn bộ trang từ máy chủ giúp xử lý mượt mà đồ thị DAG, sơ đồ kiến trúc vector tương tác, màn hình soạn thảo mã chia đôi và không gian biên soạn học liệu đa tầng, đồng thời đảm bảo an toàn kiểu dữ liệu với API.
- **Tầng Dịch vụ Nghiệp vụ (Backend):** Sử dụng Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2 và Alembic. Việc chọn FastAPI thay vì Node.js hay Spring Boot giúp thống nhất ngôn ngữ Python giữa các dịch vụ nghiệp vụ và lõi thuật toán AI/RL, tận dụng tốt xử lý bất đồng bộ khi kết nối cổng mô hình ngôn ngữ lớn và chuẩn hóa kiểm định dữ liệu đầu vào.
- **Tầng Lưu trữ và Truyền thông điệp:** Sử dụng PostgreSQL 16 (4 lược đồ và 4 tài khoản phân quyền tách biệt) kết hợp Redis 7. PostgreSQL được lựa chọn thay cho cơ sở dữ liệu phi quan hệ vì bài toán cần tính toàn vẹn giao dịch ACID, ràng buộc toàn vẹn và chỉ mục duy nhất có điều kiện cho điểm năng lực, trong khi kiểu JSONB vẫn đáp ứng linh hoạt cấu trúc câu hỏi và tiêu chí chấm. Redis 7 đảm nhiệm đồng thời bộ nhớ đệm đặc trưng, danh sách thu hồi phiên tức thì và hàng đợi sự kiện Redis Streams gọn nhẹ, phù hợp quy mô hệ thống thay vì vận hành cụm Kafka phức tạp.
- **Tầng Trí tuệ nhân tạo và Thực thi mã:** Huấn luyện mô hình ngoại tuyến bằng thư viện học sâu PyTorch và suy luận trực tuyến hoàn toàn bằng thư viện tính toán ma trận NumPy thuần để tối ưu tài nguyên và giảm độ trễ phục vụ. Cơ chế chấm tự luận kết nối cổng mô hình ngôn ngữ lớn (giới hạn chờ 15 giây cho chấm tự luận và 45 giây cho AI Copilot, kèm bộ nhớ đệm Redis 24 giờ và mạch ngắt đồng bộ đa dịch vụ) đi kèm bộ chấm từ khóa tất định dự phòng nhằm đảm bảo hệ thống không bị gián đoạn khi mất kết nối API bên ngoài. Môi trường thực thi mã của học viên được đặt trong tiến trình cô lập không mạng, giới hạn bộ nhớ và thời gian thực thi.
- **Đóng gói và Kiểm thử:** Toàn bộ hệ thống đóng gói thống nhất qua Docker Compose và Nginx; quy trình kiểm định sử dụng Pytest, Vitest, Playwright (Chromium), Ruff, Mypy, ESLint và GitHub Actions.

## 6. Cấu trúc đồ án

Ngoài Phần Thủ tục đầu báo cáo, Phần Mở đầu, Kết luận và Tài liệu tham khảo, nội dung chính của đồ án được trình bày trong 3 chương:

- **Chương 1 — Cơ sở lý thuyết và Phân tích yêu cầu:** Trình bày bài toán thực tế, yêu cầu chức năng theo 4 phân hệ và yêu cầu phi chức năng cốt lõi, phương pháp khảo sát các giải pháp hiện có, bảng đối chiếu giải pháp, đặc tả User Story tiêu biểu theo các vai trò và môi trường công cụ phát triển.
- **Chương 2 — Phân tích và Thiết kế hệ thống:** Trình bày khảo sát quy trình nghiệp vụ theo làn (Swimlane), phân tích thiết kế hướng đối tượng UML cho 6 ca sử dụng (Use Case) cốt lõi, thiết kế kiến trúc hệ thống (4 trụ cột System Design), thiết kế chi tiết CSDL 4 lược đồ (ERD và đặc tả bảng) và thiết kế thuật toán lõi GNN-PPO kết hợp đường cong suy giảm trí nhớ Ebbinghaus.
- **Chương 3 — Xây dựng chương trình, Thực nghiệm và Đánh giá:** Trình bày kết quả triển khai hạ tầng và CSDL thực tế trên PostgreSQL 16, kết quả huấn luyện và đánh giá định lượng mô hình AI, minh họa các màn hình chức năng tiêu biểu theo từng vai trò người dùng, cùng kết quả kiểm thử tự động, kiểm tra bảo mật biên và hiệu năng chịu tải.
