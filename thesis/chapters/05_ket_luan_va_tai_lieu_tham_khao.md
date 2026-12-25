<!-- PAGEBREAK -->

# KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

## 1. Kết luận

Đồ án tốt nghiệp với đề tài "Hệ thống Quản lý và Khuyến nghị Lộ trình Cá nhân hóa (Adaptive Learning) Ứng dụng Mô hình Học tăng cường (Reinforcement Learning)" đã hoàn thành đầy đủ cả hai nhóm mục tiêu về kỹ thuật phần mềm và thuật toán trí tuệ nhân tạo đề ra tại Phần Mở đầu. Hệ thống **Plumora** giải quyết bài toán cốt lõi trong đào tạo Kỹ sư Phần mềm là kết nối chặt chẽ cấu trúc tri thức tiên quyết, đánh giá năng lực sâu nhiều tầng, thực hành an toàn trong môi trường cô lập và điều phối lộ trình thích ứng theo thời gian thực.

### 1.1. Kết quả về cơ sở lý thuyết, phân tích và thiết kế hệ thống

- **Quy trình phân tích và đặc tả chuẩn hóa:** Đồ án được triển khai trọn vẹn theo quy trình phát triển phần mềm SDLC gồm bốn giai đoạn, xác định rõ 4 phân hệ chức năng, hệ thống yêu cầu phi chức năng định lượng (độ trễ, an toàn thực thi mã, tính nhất quán dữ liệu) và 14 User Story (US-01 đến US-14) cho ba nhóm vai trò người dùng chính (Học viên, Chuyên gia Nội dung và Quản trị viên).
- **Thiết kế hướng đối tượng (UML) và kiến trúc hệ thống:** Xây dựng đồng bộ bộ sơ đồ phân tích thiết kế gồm Swimlane Diagram, Use Case Diagram tổng quát, 6 kịch bản Use Case cốt lõi (UC-01 đến UC-06) với đầy đủ Activity Diagram, Robustness Diagram và Sequence Diagram, cùng Class Diagram phân tách theo bốn Bounded Context. Trên tầng System Design, kiến trúc hệ thống được cụ thể hóa qua bốn trụ cột: mô hình C4 Container, luồng dữ liệu đồng bộ sự kiện, ranh giới bảo mật cô lập Sandbox và mô hình triển khai Docker Compose; kết hợp kiến trúc sạch Clean Architecture, giao dịch 3 pha (3-Phase Unit of Work), mẫu Transactional Outbox và máy trạng thái tuần tự sư phạm.
- **Thiết kế cơ sở dữ liệu phân tán theo dịch vụ:** Thiết kế đồng nhất cả Logical ERD và Physical ERD cho 31 bảng (21 bảng nghiệp vụ cốt lõi và 10 bảng hạ tầng) phân tách qua 4 schema PostgreSQL 16 độc lập (auth_svc, content_svc, assess_svc, rec_ai_svc) tương ứng 4 tài khoản cơ sở dữ liệu quyền tối thiểu. Hệ thống loại bỏ hoàn toàn khóa ngoại chéo giữa các dịch vụ, chỉ duy trì 5 khóa ngoại vật lý nội-schema cùng 4 chỉ mục duy nhất có điều kiện (Partial Unique Index) bảo đảm toàn vẹn dữ liệu ngay tại tầng lưu trữ.

### 1.2. Kết quả về mô hình Học tăng cường Đồ thị (GNN-PPO) và đường cong quên Ebbinghaus

- **Thiết kế thuật toán và nguyên tắc không rò rỉ dữ liệu:** Xây dựng môi trường mô phỏng hành vi học tập với vector 14 đặc trưng quan sát trên từng nút đồ thị (tách biệt hoàn toàn khỏi các tham số ẩn bên trong trình mô phỏng theo nguyên tắc Zero-Leakage). Kiến trúc mạng GNN-PPO gồm 3 lớp truyền thông điệp đồ thị có hướng kết hợp nhánh Actor và nhánh Critic độc lập (tổng cộng 94.021 tham số), cho phép xử lý đồ thị có kích thước linh hoạt và hỗ trợ chuyển giao sang đồ thị mới chưa từng học (Zero-Shot).
- **Kết hợp sư phạm và rào chắn an toàn:** Tích hợp mô hình suy giảm trí nhớ Ebbinghaus cùng cơ chế điều chỉnh độ khó theo vùng phát triển gần (ZPD) và 4 lớp rào chắn bảo vệ (PolicyGuardrailStrategy) nhằm ngăn chặn triệt để gợi ý nhảy cóc điều kiện tiên quyết hoặc gây quá tải cho người học. Hệ thống phục vụ suy luận trực tuyến hoàn toàn bằng thư viện tính toán ma trận NumPy thuần, đạt độ tương khớp số học cao với mô hình huấn luyện PyTorch (sai lệch tối đa đầu ra xác suất bằng 7,63 × 10⁻⁶).
- **Kết quả thực nghiệm định lượng trên môi trường mô phỏng:** Với hạt giống đánh giá cố định (eval_seed = 2026, quy mô 500 tập mô phỏng mỗi kịch bản), mô hình GNN-PPO đạt vượt trội toàn diện so với các chính sách luật cố định và mạng nơ-ron bảng phẳng (DQN-MLP, PPO-MLP):
  - Trên Kịch bản A (đồ thị hợp nhất 33 khái niệm đa cụm): tỷ lệ hoàn thành mục tiêu đạt **97,0%**, phần thưởng trung bình **123,06**, tỷ lệ bỏ cuộc giảm xuống **0,0%** (so với mức hoàn thành 47,4% và bỏ cuộc 50,4% của chính sách tham lam B3, trong khi DQN-MLP và PPO-MLP chỉ đạt 0,0% hoàn thành), tỷ lệ định tuyến đúng cụm thế mạnh đạt **68,6%** và độ bền trí nhớ 6 khái niệm trục lõi đạt **84,93%**.
  - Trên Kịch bản B (5 cụm chuyên ngành): đạt **97,0%** hoàn thành với số bước trung bình rút ngắn còn **42,52 bước** (giảm khoảng 19% so với B3).
  - Trên Kịch bản C (chuyển giao Zero-Shot sang đồ thị An toàn Đám mây 10 nút mới hoàn toàn): đạt **99,6%** hoàn thành, tỷ lệ hành động thô vi phạm khi tắt lớp che chỉ còn **0,099%** (giảm nhiều bậc so với mức 94,88%–95,13% của mạng bảng phẳng và giảm 28 lần so với biến thể GNN 1 lớp) và **0,00%** vi phạm khi bật lớp che chuẩn.
  - Mô hình vượt qua trọn vẹn **8/8 cổng kiểm định cứng** và **5/5 kịch bản kiểm chứng sư phạm**, với nhánh Critic đạt hệ số giải thích phương sai R² = 0,9738 tại hạt giống được chọn (Seed 303).
- **Tính trung thực khoa học:** Toàn bộ số liệu định lượng trên được đo đạc trong môi trường mô phỏng hành vi học tập có kiểm soát; kết quả này chứng minh tính đúng đắn về mặt thuật toán và kiến trúc mô hình, không thay thế cho bằng chứng thực nghiệm dài hạn có nhóm đối chứng trên người học thật.

### 1.3. Kết quả về sản phẩm phần mềm, kiểm thử và hiệu năng vận hành

- **Hệ thống hoàn chỉnh đóng gói đa dịch vụ:** Triển khai đồng bộ 8 container vận hành thường trực (Nginx phục vụ giao diện React 19 + TypeScript, API Gateway, 4 dịch vụ FastAPI độc lập, PostgreSQL 16, Redis 7) cùng tiến trình khởi tạo tự động trên Docker Compose cục bộ, đồng thời đưa lên vận hành thử nghiệm thực tế trên Google Cloud Platform (9 container kèm Caddy 2.8 HTTPS tự động, xác thực 3 cổng Google/GitHub/OTP 6 số và sao lưu cơ sở dữ liệu hằng ngày). Hệ thống tách biệt rõ Cổng Học viên (tích hợp trợ lý điều phối lộ trình Plumi, Playbook 5 khối kèm sơ đồ kiến trúc SVG tương tác, phòng Đào sâu 5 tầng và phòng thực hành Engineering Lab) với Cổng Back-Office 2 vùng cho Chuyên gia Nội dung và Trung tâm AI 4 thẻ cho Quản trị viên (bao gồm màn hình Giám sát LLM).
- **Kho học liệu chuẩn hóa và quy trình biên soạn tin cậy:** Hoàn thiện đồ thị tri thức 33 khái niệm Kỹ sư Phần mềm (47 ánh xạ qua 5 chuyên ngành), 6 khuôn mẫu mục tiêu nghề nghiệp, 275 câu hỏi đào sâu 5 tầng (110 câu trắc nghiệm và 165 câu tự luận kèm đủ 165 bộ tiêu chí Rubric), 33 bài thực hành cô lập không kết nối mạng (15 bài sửa lỗi mã nguồn, 10 bài đánh giá Pull Request và 8 bài phân tích sự cố; giới hạn 3.000 ms và 128 MB RAM). Hệ thống tích hợp công cụ AI Authoring Copilot theo cơ chế chuyên gia rà soát (Human-in-the-Loop, khung xem trước 2 cột), cơ chế chấm tự luận hai lớp (cổng mô hình ngôn ngữ lớn giới hạn chờ 15 giây cho chấm tự luận và 45 giây cho AI Copilot, kèm bộ nhớ đệm Redis 24 giờ, mạch ngắt đồng bộ và bộ chấm từ khóa dự phòng theo Rubric), và cơ chế cập nhật trực tuyến an toàn (ngưỡng phân kỳ KL ≤ 0,02, 4 tiêu chí kiểm định và hoàn tác nhanh 1-Click Rollback).
- **Kiểm định chất lượng toàn diện:** Mã nguồn đạt 0 lỗi kiểm tra tĩnh và kiểu dữ liệu trên Backend, RL và Frontend; vượt qua **258/258 ca kiểm thử Backend Pytest** (trên PostgreSQL 16 và Redis 7 thật), **28/28 ca kiểm thử hạt nhân AI/RL**, **221/221 ca kiểm thử Frontend Vitest** (46 tệp), kiểm tra trực tiếp 14 trạng thái màn hình thực tế trên trình duyệt Chromium với 0 lỗi trang và 0 lỗi console, kiểm thử bảo mật biên (trả mã 403, 400, 401 đúng kịch bản) và thử tải đồng thời 20 người dùng ảo đạt độ trễ p95 toàn tuyến **256,25 ms** (< 400 ms), riêng đường dẫn suy luận GNN-PPO đạt p95 **242,89 ms** (< 250 ms) với tỷ lệ lỗi máy chủ HTTP 5xx bằng **0,0%**.

---

## 2. Hạn chế hiện tại và Hướng phát triển

### 2.1. Những hạn chế còn tồn tại

Bên cạnh những kết quả đạt được, đồ án vẫn còn bốn giới hạn thực tế cần tiếp tục hoàn thiện:

1. **Chưa có thử nghiệm đối chứng dài hạn trên người học thật:** Hiệu quả sư phạm của chính sách khuyến nghị GNN-PPO và đường cong quên Ebbinghaus hiện mới được chứng minh qua môi trường mô phỏng 500 tập mỗi kịch bản và các bài kiểm chứng logic sư phạm, chưa triển khai khảo sát thực tế dài hạn với nhóm người học đối chứng ngoài đời thực.
2. **Giới hạn mở rộng của Sandbox thực thi mã trên một máy chủ đơn:** Cơ chế thực thi mã hiện tại dùng tiến trình con cô lập trên cùng máy chủ dịch vụ (kết hợp chặn truy cập mạng và giới hạn thời gian/bộ nhớ); khi lưu lượng học viên nộp bài thực hành tăng lên quy mô hàng nghìn người dùng đồng thời, mô hình này sẽ bị giới hạn bởi tài nguyên CPU/RAM của một nút đơn lẻ.
3. **Phạm vi học liệu và hạn mức chi phí API mô hình ngôn ngữ lớn bên ngoài:** Kho nội dung chuẩn hóa mới tập trung vào 33 khái niệm Kỹ sư Phần mềm với ba ngôn ngữ thực hành (Python, JavaScript, SQL); mặc dù hệ thống đã kết nối trực tiếp tới mô hình gemini-3.8-flash kèm bộ nhớ đệm Redis 24 giờ và hạn mức an toàn hằng ngày (150 yêu cầu và 100.000 token/ngày trên môi trường thử nghiệm đám mây), khi vượt hạn mức hoặc mất kết nối API bên ngoài, hệ thống vẫn phải chuyển sang bộ chấm từ khóa Rubric dự phòng — vốn nhanh và ổn định nhưng chưa đánh giá sâu được sắc thái diễn đạt tự nhiên đa dạng như mô hình ngôn ngữ lớn.
4. **Cơ chế cập nhật trực tuyến chưa tự động hóa thử nghiệm A/B:** Quy trình cập nhật trực tuyến an toàn (Safe Online RL) hiện đòi hỏi Quản trị viên kích hoạt kiểm định và phê duyệt thủ công từng đợt trong Trung tâm AI, chưa hỗ trợ chia lưu lượng thử nghiệm A/B tự động và cảnh báo trôi dạt phân phối (drift) liên tục theo thời gian thực.

### 2.2. Hướng phát triển trong tương lai

Từ các hạn chế nêu trên, đề tài xác định bốn hướng phát triển thiết thực cho giai đoạn tiếp theo:

1. **Triển khai thử nghiệm thực tế có kiểm soát trên sinh viên (Pilot Study):** Tận dụng hạ tầng phân nhóm người học thí điểm (pilot cohort), tính năng thu thập phản hồi mức độ vừa sức ZPD và API xuất dữ liệu sạch sẵn có trong hệ thống để tổ chức thực nghiệm đánh giá hiệu quả cải thiện năng lực thực tế so với lộ trình học truyền thống.
2. **Nâng cấp Sandbox lên cụm Kubernetes cô lập ở mức nhân hệ điều hành:** Tách dịch vụ thực thi mã sang cụm worker chuyên biệt sử dụng công nghệ cô lập nhẹ như gVisor hoặc Firecracker kết hợp tự động mở rộng theo hàng đợi (autoscaling), đồng thời bổ sung thêm ngôn ngữ lập trình và môi trường cơ sở dữ liệu thực hành nâng cao.
3. **Mở rộng đa lĩnh vực và tối ưu hóa chấm bài ngữ nghĩa:** Khai thác khả năng chuyển giao sang đồ thị mới (Zero-Shot) của GNN-PPO để mở rộng kho tri thức sang các ngành mới (như An toàn thông tin, Trí tuệ nhân tạo, Kỹ thuật đám mây), kết hợp theo dõi chi phí/độ trễ khi bật chấm ngữ nghĩa bằng mô hình ngôn ngữ lớn kết hợp kiểm chứng chéo theo Rubric.
4. **Hoàn thiện quy trình vận hành MLOps và tính năng triển khai thực tế:** Xây dựng cơ chế thử nghiệm A/B đa nhánh cho mô hình khuyến nghị, tự động phát hiện lệch phân phối hành vi học tập để đề xuất huấn luyện bổ sung kịp thời, đồng thời tích hợp cổng thanh toán, quản lý lớp học/nhóm doanh nghiệp và báo cáo năng lực định kỳ nếu đưa vào vận hành rộng rãi.

<!-- PAGEBREAK -->

# DANH MỤC CÔNG TRÌNH KHOA HỌC CỦA TÁC GIẢ

Hiện tại tác giả chưa có bài báo khoa học hoặc công trình nghiên cứu công bố độc lập liên quan trực tiếp đến đề tài đồ án tốt nghiệp này.

Ghi chú trình bày: Sinh viên có thể bổ sung danh mục bài báo hội nghị hoặc đề tài nghiên cứu khoa học sinh viên (nếu phát sinh trước thời điểm bảo vệ) vào trang này, hoặc bỏ qua trang này khi đóng quyển theo hướng dẫn của Khoa.

<!-- PAGEBREAK -->

# TÀI LIỆU THAM KHẢO

Các tài liệu tham khảo được trình bày theo chuẩn IEEE, gắn trích dẫn trực tiếp trong nội dung báo cáo và phân chia thành ba nhóm: sách/giáo trình nền tảng, tài liệu kỹ thuật chính thức của công nghệ sử dụng và các bài báo nghiên cứu khoa học liên quan.

**I. Sách và Giáo trình nền tảng**

[1] R. S. Sutton and A. G. Barto, Reinforcement Learning: An Introduction, 2nd ed. Cambridge, MA, USA: MIT Press, 2018, ISBN 978-0262039246.

[2] R. C. Martin, Clean Architecture: A Craftsman's Guide to Software Structure and Design. Boston, MA, USA: Prentice Hall, 2017, ISBN 978-0134494166.

[3] C. Richardson, Microservices Patterns: With Examples in Java. Shelter Island, NY, USA: Manning Publications, 2018, ISBN 978-1617294549.

[4] L. S. Vygotsky, Mind in Society: The Development of Higher Psychological Processes. Cambridge, MA, USA: Harvard University Press, 1978, ISBN 978-0674576292.

[5] H. Ebbinghaus, Memory: A Contribution to Experimental Psychology, H. A. Ruger and C. E. Bussenius, Trans. New York, NY, USA: Teachers College, Columbia University, 1913 (Original work published 1885).

[6] I. Sommerville, Software Engineering, 10th ed. Boston, MA, USA: Pearson Education, 2015, ISBN 978-0133943030.

[7] L. W. Anderson and D. R. Krathwohl, Eds., A Taxonomy for Learning, Teaching, and Assessing: A Revision of Bloom's Taxonomy of Educational Objectives. New York, NY, USA: Longman, 2001, ISBN 978-0801319037.

**II. Tài liệu kỹ thuật chính thức và Khung lộ trình ngành**

[8] S. Ramírez, "FastAPI Documentation," FastAPI. [Online]. Available: https://fastapi.tiangolo.com/

[9] Meta Platforms, Inc., "React Official Documentation," React. [Online]. Available: https://react.dev/

[10] PostgreSQL Global Development Group, "PostgreSQL 16 Official Documentation," PostgreSQL. [Online]. Available: https://www.postgresql.org/docs/16/

[11] Redis Ltd., "Redis Streams Documentation," Redis. [Online]. Available: https://redis.io/docs/latest/develop/data-types/streams/

[12] PyTorch Foundation, "PyTorch Official Documentation," PyTorch. [Online]. Available: https://pytorch.org/docs/stable/

[13] OWASP Foundation, "Password Storage Cheat Sheet and REST Security Cheat Sheet," OWASP Cheat Sheet Series. [Online]. Available: https://cheatsheetseries.owasp.org/

[14] K. Ahmed et al., "Developer Roadmaps (Backend, Frontend, DevOps, Data Engineer, QA)," roadmap.sh. [Online]. Available: https://roadmap.sh/

**III. Các bài báo nghiên cứu khoa học liên quan**

[15] J. Schulman, F. Wolski, P. Dhariwal, A. Radford, and O. Klimov, "Proximal Policy Optimization Algorithms," arXiv preprint arXiv:1707.06347, Jul. 2017.

[16] J. Schulman, P. Moritz, S. Levine, M. Jordan, and P. Abbeel, "High-Dimensional Continuous Control Using Generalized Advantage Estimation," in Proc. International Conference on Learning Representations (ICLR), San Juan, Puerto Rico, 2016, arXiv:1506.02438.

[17] T. N. Kipf and M. Welling, "Semi-Supervised Classification with Graph Convolutional Networks," in Proc. International Conference on Learning Representations (ICLR), Toulon, France, 2017, arXiv:1609.02907.

[18] V. Mnih et al., "Human-level control through deep reinforcement learning," Nature, vol. 518, no. 7540, pp. 529–533, Feb. 2015, doi: 10.1038/nature14236.

[19] S. Huang and S. Ontañón, "A Closer Look at Invalid Action Masking in Policy Gradient Algorithms," in Proc. International FLAIRS Conference, vol. 35, Hutchinson Island, FL, USA, May 2022, doi: 10.32473/flairs.v35i.130584.

[20] A. B. Kahn, "Topological sorting of large networks," Communications of the ACM, vol. 5, no. 11, pp. 558–562, Nov. 1962, doi: 10.1145/368996.369025.

[21] Q. Liu, S. Tong, C. Liu, H. Zhao, E. Chen, H. Ma, and S. Wang, "Exploiting Cognitive Structure for Adaptive Learning," in Proc. 25th ACM SIGKDD International Conference on Knowledge Discovery & Data Mining (KDD), Anchorage, AK, USA, Aug. 2019, pp. 627–635, doi: 10.1145/3292500.3330922.
