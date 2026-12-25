# CHƯƠNG 2: PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG

Chương này trình bày quá trình phân tích nghiệp vụ, mô hình hóa hướng đối tượng theo chuẩn UML và thiết kế kiến trúc kỹ thuật của hệ thống Plumora. Phần mở đầu khảo sát quy trình nghiệp vụ liên vai trò và đặc tả 6 Use Case cốt lõi, sau đó trình bày kiến trúc hệ thống theo hai tầng Thiết kế Mức cao (HLD) và Thiết kế Mức thấp (LLD). Phần thiết kế chi tiết Cơ sở dữ liệu gồm 4 schema tách biệt trên PostgreSQL và module thuật toán Học tăng cường Đồ thị GNN-PPO sẽ được trình bày tiếp trong phần sau của chương.

---

## 2.1. Khảo sát yêu cầu nghiệp vụ

### 2.1.1. Swimlane Diagram — Quy trình nghiệp vụ tổng quát

Để nhìn rõ cách bốn nhóm vai trò tương tác xuyên suốt vòng đời dữ liệu của nền tảng, Swimlane Diagram (sơ đồ luồng nghiệp vụ phân tách trách nhiệm theo từng vai trò) được xây dựng nhằm thể hiện luồng bàn giao từ khâu biên soạn học liệu, chu trình học tập – đánh giá của học viên, xử lý tự động của hệ thống tới khâu giám sát và tinh chỉnh mô hình AI. Hình 2.1 mô tả quy trình nghiệp vụ tổng quát này.

![Swimlane Diagram quy trình nghiệp vụ tổng quát hệ thống Plumora](../assets/diagrams/fig_2_01_swimlane.png)

Hình 2.1: Swimlane Diagram — Quy trình nghiệp vụ tổng quát hệ thống Plumora

Quan sát từ trái sang phải trên Hình 2.1, chu trình vận hành của Plumora bắt đầu từ Chuyên gia nội dung khởi tạo hoặc điều chỉnh đồ thị khái niệm có kiểm tra chu trình bằng thuật toán Kahn, có thể dùng trợ lý AI Authoring Copilot để sinh bản nháp đầy đủ rồi rà soát, chạy thử bộ chấm Rubric và kiểm tra cổng sẵn sàng trước khi xuất bản. Ngay khi xuất bản, Hệ thống Plumora đồng bộ phiên bản đồ thị (KG Epoch) và làm mới bộ nhớ đệm. Về phía Học viên, sau khi đăng ký/đăng nhập, thực hiện khảo sát định hướng và kiểm tra xếp lớp (điểm khởi tạo bị chặn trần tại mức 50%), học viên chọn một mục tiêu hoạt động và đi vào vòng lặp học tập gồm nhận gợi ý từ mô hình GNN-PPO, học tài liệu 5 khối kèm kiểm tra nhanh (tối thiểu 80%), đào sâu 5 tầng và thực hành phòng thí nghiệm cô lập khi đạt ngưỡng Tầng 5. Sau mỗi lượt làm bài, hệ thống tự động chấm điểm, thực hiện giao dịch 3 pha, ghi sự kiện vào bảng Outbox (outbox_events) rồi đẩy lên Redis Streams để cập nhật độ bền trí nhớ Ebbinghaus và nạp vào bộ đệm trải nghiệm học tăng cường. Cuối cùng, Quản trị viên giám sát các chỉ số gợi ý vừa sức (ZPD), kích hoạt huấn luyện cập nhật trực tuyến an toàn có kiểm định ngưỡng phân kỳ KL ≤ 0,02 hoặc khôi phục nhanh phiên bản ổn định khi phát hiện hồi quy.

### 2.1.2. Đặc tả chi tiết các hoạt động nghiệp vụ

Mười hoạt động nghiệp vụ xương sống tạo nên luồng vận hành khép kín trên Hình 2.1 được bóc tách dữ liệu đầu vào, đầu ra và đối tượng thực thi cụ thể trong Bảng 2.1.

Bảng 2.1: Đặc tả chi tiết 10 hoạt động nghiệp vụ cốt lõi của hệ thống Plumora

| STT | Tên hoạt động | Dữ liệu đầu vào | Dữ liệu đầu ra | Người dùng cuối |
| :---: | :--- | :--- | :--- | :--- |
| 1 | Đăng ký, xác thực và đăng nhập | Email, mật khẩu thô hoặc mã ủy quyền OAuth Google/GitHub, cổng truy cập | Tài khoản băm Argon2id, phiên JWT gắn mã định danh phiên, cookie HttpOnly | Khách vãng lai, Học viên, Chuyên gia, Quản trị viên |
| 2 | Khảo sát định hướng đầu vào | Lựa chọn trực tiếp 1 trong 6 mục tiêu hoặc 4 câu hỏi thích ứng cùng trợ lý Plumi (bổ sung 5 câu trắc nghiệm nhanh với nhánh fresher hoặc junior_plus) | Hồ sơ định hướng, điểm phù hợp của 6 khuôn mẫu mục tiêu và gợi ý Top 3 | Học viên |
| 3 | Kiểm tra xếp lớp thích ứng | Các câu trả lời theo cấu trúc DAG (tối đa 5–6 câu, hỗ trợ chọn chưa chắc chắn) | Điểm năng lực khởi tạo bị chặn tối đa 50% và cờ mở khóa nhánh đồ thị | Học viên |
| 4 | Chọn mục tiêu và theo dõi lộ trình | Mã khuôn mẫu mục tiêu hoặc yêu cầu tư vấn chuyển đổi mục tiêu | Bản ghi mục tiêu hoạt động duy nhất, tiến độ đồng bộ 6 khái niệm lõi | Học viên |
| 5 | Học Playbook và làm kiểm tra nhanh | Lựa chọn khái niệm hợp lệ, câu trả lời kiểm tra nhanh phía máy chủ | Tỷ lệ đạt (yêu cầu từ 80% trở lên để mở Đào sâu; dưới 80% chờ 20 giây) | Học viên |
| 6 | Đánh giá đào sâu 5 tầng theo Rubric | Phương án trắc nghiệm (Tầng 1–2) hoặc bài tự luận (Tầng 3–5) kèm mã giao dịch duy nhất | Điểm cộng dồn từng tiêu chí Rubric qua tối đa 3 lượt, gợi ý Socratic hoặc kế hoạch củng cố | Học viên |
| 7 | Thực hành phòng thí nghiệm cô lập | Mã nguồn sửa lỗi (Python/JavaScript/SQL) hoặc lựa chọn dòng lỗi, nguyên nhân sự cố | Kết quả chạy thử chỉ đọc không lưu DB, hoặc kết quả nộp bài chính thức và trạng thái làm chủ 100% | Học viên |
| 8 | Khuyến nghị lộ trình và nhắc ôn tập | Vector 14 đặc trưng đồ thị, thời gian trôi qua Δt, trạng thái hoãn ôn 24 giờ | Cặp khái niệm và chế độ học tối ưu, hành động thay thế và lời giải thích sư phạm | Học viên |
| 9 | Quản trị đồ thị và biên soạn CMS | Cấu trúc nút/cạnh DAG, tên chủ đề cho AI Copilot, câu hỏi Rubric, kịch bản Lab | Kết quả kiểm tra chu trình Kahn, bản nháp cần duyệt, kết quả chạy thử Rubric và cổng sẵn sàng | Chuyên gia nội dung |
| 10 | Vận hành AI, Safe Online RL và RBAC | Bộ đệm trải nghiệm hợp lệ, kịch bản giả định chính sách, thao tác đổi vai trò/xuất CSV | Ứng viên mô hình mới (KL ≤ 0,02), lệnh kích hoạt/khôi phục tức thì, thu hồi JWT Redis | Quản trị viên |

### 2.1.3. Liệt kê chi tiết yêu cầu chức năng theo nhóm người dùng

Các yêu cầu nghiệp vụ được phân bổ rõ theo ba nhóm người dùng chính thức sau khi xác thực vào hai cổng giao diện của hệ thống.

Đối với **Học viên** trên Cổng Học viên, hệ thống phục vụ trọn vẹn chuỗi học tập cá nhân hóa khép kín. Sau khi hoàn tất khảo sát định hướng và bài kiểm tra xếp lớp thích ứng, học viên quản lý một mục tiêu hoạt động duy nhất và quan sát toàn bộ bản đồ đồ thị tri thức 33 khái niệm (hoặc lọc theo từng cụm chuyên ngành). Với mỗi khái niệm đã thỏa mãn điều kiện tiên quyết từ 75% trở lên, học viên tiếp cận bài giảng 5 khối cùng sơ đồ kiến trúc vector tương tác từng bước và thực hiện kiểm tra nhanh đạt từ 80% trở lên. Bước tiếp theo là phòng đào sâu 5 tầng hỗ trợ cộng dồn tiêu chí chấm qua 3 lượt kèm gợi ý Socratic và kế hoạch củng cố nếu chạm trần 3 lượt. Khi đạt đồng thời mức hiểu từ 75% và vượt qua Tầng 5, học viên mở khóa phòng thực hành cô lập để chạy thử chỉ đọc không giới hạn trước khi nộp bài chấm điểm chính thức. Song song đó, trợ lý Plumi cung cấp gợi ý lộ trình theo thời gian thực từ mô hình Học tăng cường Đồ thị, cảnh báo ôn tập theo đường cong Ebbinghaus và cho phép tạm hoãn nhắc ôn trong 24 giờ.

Đối với **Chuyên gia nội dung** trên Cổng Back-Office, nghiệp vụ xoay quanh không gian biên soạn hai vùng (quản trị cấu trúc đồ thị và biên soạn học liệu đa tầng). Chuyên gia có thể thêm mới khái niệm, nối hoặc ngắt cạnh tiên quyết với cơ chế kiểm tra chu trình tự động, dùng trợ lý AI Authoring Copilot để tạo nhanh bản nháp trọn bộ cho một chủ đề (bị giữ cứng ở trạng thái Nháp), tinh chỉnh bài giảng 5 khối, xây dựng sơ đồ vector, soạn câu hỏi 5 tầng kèm bảng tiêu chí Rubric và kiểm chứng điểm chấm ngay trên công cụ chạy thử trực tiếp. Trước khi xuất bản một khái niệm hoặc lĩnh vực mới lên Cổng Học viên, cổng kiểm tra sẵn sàng tự động rà soát các thành phần bắt buộc và gửi thông báo về danh sách công việc cần hoàn thiện nếu còn thiếu học liệu, đồng thời cung cấp góc nhìn phân tích tiến độ học tập trên dữ liệu học viên thật.

Đối với **Quản trị viên** trên Cổng Back-Office, ngoài toàn bộ quyền biên soạn học liệu của Chuyên gia, hệ thống cung cấp Trung tâm AI Khuyến nghị và phân hệ Quản trị người dùng. Quản trị viên theo dõi tỷ lệ gợi ý vừa sức (ZPD) tính từ dịch vụ đánh giá, chạy 5 kịch bản kiểm chứng tính hợp lệ sư phạm, giả định quyết định chính sách trên hồ sơ mô phỏng, kích hoạt huấn luyện cập nhật theo lô nhỏ trực tuyến an toàn (Safe Micro-Batch Online RL) có kiểm định ngưỡng phân kỳ KL và thao tác kích hoạt hoặc khôi phục phiên bản mô hình trước đó dưới 2 giây. Ở tầng quản trị hệ thống, Quản trị viên phân quyền vai trò (kích hoạt thu hồi phiên cũ tức thì), khóa/mở khóa tài khoản và xuất tập dữ liệu nghiên cứu dạng JSON hoặc CSV đã xử lý các ký tự đặc biệt ở đầu ô dữ liệu để ngăn lỗi chèn công thức trên Excel (CWE-1236).

---

## 2.2. Phân tích thiết kế hướng đối tượng (UML)

Từ danh sách yêu cầu nghiệp vụ ở Mục 2.1, quá trình phân tích hướng đối tượng bắt đầu từ việc phân rã mối quan hệ giữa 6 tác nhân và các Use Case tổng quát cũng như chi tiết trong Bảng 2.2. Cách tiếp cận này bảo đảm mỗi nhu cầu của người dùng và dịch vụ bên ngoài đều ánh xạ tới đúng một nhóm chức năng cụ thể, tránh bỏ sót luồng kiểm soát quyền hay luồng ngoại lệ.

Bảng 2.2: Bảng phân rã Tác nhân và Use Case hệ thống Plumora

| Tác nhân | Use Case tổng quát | Use Case phân rã |
| :--- | :--- | :--- |
| Khách vãng lai | Đăng ký & Đăng nhập hệ thống | Đăng ký bằng email và xác thực bằng token gửi qua email; Đăng nhập nội bộ (Argon2id); Đăng nhập liên kết OAuth Google/GitHub. |
| Học viên | Đăng xuất & Quản lý phiên | Đăng xuất và ghi nhận thu hồi mã JWT trên Redis; Tự động kiểm tra quyền truy cập Cổng Học viên. |
| | Khảo sát & Xếp lớp thích ứng | Thực hiện luồng khởi đầu 2 nhánh (chọn thẳng mục tiêu hoặc trò chuyện cùng Plumi 4 câu + 5 câu nhanh theo trình độ); Làm bài xếp lớp phân tầng DAG (trần 50%, có tùy chọn bỏ qua); Chọn mục tiêu hoạt động. |
| | Học tập & Đánh giá 5 tầng | Học Playbook 5 khối và sơ đồ vector; Làm kiểm tra nhanh (≥ 80%); Đào sâu 5 tầng (MCQ T1–2, Rubric T3–5 cộng dồn 3 lượt + Socratic); Thực hiện kế hoạch củng cố. |
| | Thực hành Engineering Lab | Chạy thử mã nguồn chế độ chỉ đọc; Nộp bài sửa lỗi mã nguồn trong môi trường cô lập; Nộp bài đánh giá mã và phân tích sự cố. |
| | Nhận khuyến nghị RL & Ôn tập | Xem gợi ý cặp khái niệm và chế độ học từ GNN-PPO; Xem nhắc ôn Ebbinghaus và hoãn nhắc 24 giờ; Xem tư vấn chuyển đổi mục tiêu. |
| Chuyên gia nội dung | Quản trị đồ thị & Học liệu CMS | Thêm/sửa khái niệm và cạnh tiên quyết (kiểm tra Kahn); Dùng AI Authoring Copilot sinh bản nháp; Chạy thử bộ chấm Rubric; Kiểm tra cổng sẵn sàng và xuất bản; Xem phân tích nhóm học viên. |
| Quản trị viên | Vận hành AI, Online RL & RBAC | Kế thừa toàn bộ Use Case của Chuyên gia; Giám sát ZPD, 5 kiểm chứng sư phạm trong Kho phiên bản và Giám sát LLM; Chạy Safe Online RL và kích hoạt/khôi phục mô hình; Đổi vai trò/khóa tài khoản và xuất dữ liệu nghiên cứu. |
| OAuth Google/GitHub | Ủy quyền danh tính liên kết | Cấp mã ủy quyền và thông tin hồ sơ chuẩn hóa trong luồng đăng nhập OAuth của Khách vãng lai/Học viên. |
| Shared LLM Gateway | Hỗ trợ chấm điểm & Sinh nháp | Chấm tự luận Tầng 3–5 và báo cáo sự cố kèm gợi ý Socratic; Chấm thử Rubric cho Chuyên gia; Sinh bản nháp học liệu cho AI Copilot. |

Toàn cảnh cấu trúc phân tách 4 nhóm chức năng bên trong biên hệ thống và quan hệ kế thừa giữa các tác nhân (Học viên kế thừa quyền truy cập cổng ban đầu từ Khách vãng lai; Quản trị viên kế thừa toàn bộ quyền biên soạn của Chuyên gia nội dung) được minh họa trực quan trong Hình 2.2.

![Use Case Diagram tổng quát hệ thống Plumora](../assets/diagrams/fig_2_02_usecase_overview.png)

Hình 2.2: Use Case Diagram — Tổng quát hệ thống Plumora

### 2.2.1. Đặc tả kịch bản 6 Use Case cốt lõi

Nhằm làm cơ sở trực tiếp để xây dựng các sơ đồ Activity Diagram, Robustness Diagram và Sequence Diagram, 6 Use Case cốt lõi đại diện cho toàn bộ vòng đời học tập và quản trị của Plumora được đặc tả đầy đủ 8 thành phần chuẩn trong các bảng từ Bảng 2.3 đến Bảng 2.8.

Bảng 2.3: Đặc tả Use Case UC-01 — Đăng ký, Đăng nhập và Xác thực đa cổng

| Thuộc tính | Nội dung đặc tả chi tiết |
| :--- | :--- |
| **Tên Use Case** | UC-01: Đăng ký, Đăng nhập và Xác thực đa cổng |
| **Mô tả** | Cho phép người dùng tạo tài khoản mới hoặc đăng nhập vào đúng cổng được phân quyền (Học viên hoặc Back-Office) thông qua mật khẩu nội bộ hoặc OAuth, đồng thời bảo đảm thu hồi phiên tức thì khi có thay đổi quyền hạn. |
| **Tác nhân** | Khách vãng lai, Học viên, Chuyên gia nội dung, Quản trị viên, OAuth Google/GitHub. |
| **Đầu vào** | Email, mật khẩu, lựa chọn cổng đăng nhập hoặc mã ủy quyền OAuth hợp lệ. |
| **Đầu ra** | Chuỗi JWT gắn mã định danh phiên, cookie HttpOnly và chuyển hướng vào trang đích tương ứng với vai trò. |
| **Luồng cơ bản** | 1. Người dùng nhập email, mật khẩu (hoặc chọn đăng nhập OAuth) trên giao diện.<br>2. API Gateway chuyển yêu cầu tới dịch vụ xác thực.<br>3. Với đăng ký: kiểm tra định dạng email, băm mật khẩu bằng Argon2id, gán nhóm học viên mặc định và gửi mã xác thực email. Với đăng nhập: đối chiếu hash Argon2id và kiểm tra quyền cổng.<br>4. Với OAuth: đổi mã ủy quyền lấy danh tính, tạo hoặc liên kết bản ghi người dùng.<br>5. Hệ thống phát hành JWT chuẩn HS256 kèm cookie HttpOnly.<br>6. Ở mọi yêu cầu sau đó, hệ thống kiểm tra khóa thu hồi trên Redis trước khi cho phép truy cập tài nguyên. |
| **Luồng thay thế** | A1 (Đăng xuất hoặc bị Quản trị viên đổi vai trò/khóa): Dịch vụ xác thực ghi khóa thu hồi phiên người dùng vào Redis với thời hạn bằng tuổi thọ còn lại của JWT, khiến mọi phiên cũ bị từ chối ngay lập tức. |
| **Luồng ngoại lệ** | E1 (Sai mật khẩu hoặc email chưa tồn tại): Trả mã lỗi 401.<br>E2 (Học viên đăng nhập nhầm vào Cổng Back-Office hoặc gọi đường dẫn quản trị): Trả mã lỗi 403.<br>E3 (Tài khoản bị khóa hoặc phiên đã thu hồi trên Redis): Trả mã lỗi 401 và buộc đăng nhập lại. |

Bảng 2.4: Đặc tả Use Case UC-02 — Khảo sát định hướng và Kiểm tra xếp lớp thích ứng

| Thuộc tính | Nội dung đặc tả chi tiết |
| :--- | :--- |
| **Tên Use Case** | UC-02: Khảo sát định hướng và Kiểm tra xếp lớp thích ứng |
| **Mô tả** | Giúp học viên mới xác định lộ trình mục tiêu phù hợp qua khảo sát định hướng và đánh giá sơ bộ năng lực theo cấu trúc đồ thị nhưng giữ trần điểm khởi tạo ở mức 50% để tránh mở khóa nhảy cóc. |
| **Tác nhân** | Học viên. |
| **Đầu vào** | Lựa chọn trực tiếp mục tiêu hoặc 4 câu hỏi thích ứng qua Plumi (cộng 5 câu trắc nghiệm nhanh cho nhánh fresher hoặc junior_plus) và tối đa 5–6 câu hỏi phân tầng xếp lớp. |
| **Đầu ra** | Hồ sơ định hướng, danh sách Top 3 mục tiêu đề xuất, 1 mục tiêu hoạt động được kích hoạt và trạng thái năng lực khởi tạo cho từng khái niệm. |
| **Luồng cơ bản** | 1. Học viên chọn trực tiếp 1 trong 6 mục tiêu hoặc trò chuyện cùng trợ lý Plumi (4 câu lựa chọn đơn; nhánh fresher hoặc junior_plus làm thêm 5 câu trắc nghiệm nhanh).<br>2. Hệ thống tính điểm phù hợp trên 6 khuôn mẫu mục tiêu và đề xuất Top 3 lộ trình.<br>3. Học viên chọn 1 mục tiêu hoạt động (thích ứng liên cụm hoặc chuyên sâu một lĩnh vực).<br>4. Học viên bắt đầu bài kiểm tra xếp lớp thích ứng (hoặc chọn bỏ qua được lưu bền vững); hệ thống chọn câu hỏi theo tầng DAG và loại trừ các câu đã làm ở bước khởi đầu.<br>5. Kết thúc 5–6 câu, hệ thống tính năng lực khởi tạo, áp dụng trần cứng tối đa 50% và đặt cờ mở khóa nhánh cho các nút con trên đồ thị. |
| **Luồng thay thế** | A1 (Học viên chọn bỏ qua bài kiểm tra xếp lớp hoặc chọn phương án chưa chắc chắn): Hệ thống ghi nhận đánh giá trung tính cho câu bỏ qua hoặc khởi tạo lộ trình bắt đầu từ các khái niệm gốc Tầng 1. |
| **Luồng ngoại lệ** | E1 (Học viên đã hoàn tất khảo sát gọi lại giao diện/API khởi tạo lại): Hệ thống từ chối với mã lỗi 409 để bảo toàn dữ liệu tiến độ.<br>E2 (Mở một khái niệm thuộc lĩnh vực nằm ngoài mục tiêu đang kích hoạt): Trả mã lỗi 409 kèm hướng dẫn chuyển mục tiêu. |

Bảng 2.5: Đặc tả Use Case UC-03 — Học Playbook và Đào sâu 5 tầng theo Rubric

| Thuộc tính | Nội dung đặc tả chi tiết |
| :--- | :--- |
| **Tên Use Case** | UC-03: Học Playbook và Đào sâu 5 tầng theo Rubric |
| **Mô tả** | Tổ chức luồng học một khái niệm theo trình tự bắt buộc từ đọc tài liệu trực quan kèm kiểm tra nhanh tới trả lời đào sâu 5 tầng (trắc nghiệm kết hợp tự luận chấm theo tiêu chí Rubric). |
| **Tác nhân** | Học viên, Shared LLM Gateway. |
| **Đầu vào** | Mã khái niệm, đáp án kiểm tra nhanh, câu trả lời từng tầng (T1–T5) và mã định danh lần nộp bài duy nhất. |
| **Đầu ra** | Kết quả kiểm tra nhanh, điểm cộng dồn từng tiêu chí Rubric, gợi ý Socratic (khi thiếu ý) hoặc mở khóa Phòng thực hành khi đạt Tầng 5. |
| **Luồng cơ bản** | 1. Học viên đọc bài giảng 5 khối và tương tác sơ đồ kiến trúc vector từng bước.<br>2. Học viên làm kiểm tra nhanh; máy chủ chấm tự động theo đáp án chuẩn và chỉ mở khóa Đào sâu khi đạt tối thiểu 80%.<br>3. Hệ thống khôi phục hoặc tạo phiên đào sâu từ tầng xác thực cao nhất hiện có.<br>4. Với Tầng 1–2: chấm trắc nghiệm tự động theo đáp án chuẩn. Với Tầng 3–5: gửi câu trả lời tự luận cùng bảng tiêu chí Rubric tới Shared LLM Gateway (thời gian chờ tối đa 15 giây, ưu tiên bộ nhớ đệm Redis 24 giờ khi trùng câu trả lời) để chấm từng tiêu chí.<br>5. Hệ thống cộng dồn tiêu chí đạt qua tối đa 3 lượt; khi vượt qua Tầng 5 và đạt mức hiểu tối thiểu 75%, mở khóa Phòng thực hành kỹ thuật. |
| **Luồng thay thế** | A1 (Cổng LLM vượt quá 15 giây hoặc mất kết nối): Tự động chuyển sang bộ chấm dự phòng theo từ khóa và quy tắc cố định để phiên học không bị gián đoạn.<br>A2 (Trả lời thiếu ý dưới 3 lượt): Hiển thị gợi ý Socratic theo đúng tiêu chí còn thiếu. |
| **Luồng ngoại lệ** | E1 (Kiểm tra nhanh dưới 80%): Áp dụng thời gian chờ 20 giây trước khi cho làm lại và không trả đáp án đúng về trình duyệt.<br>E2 (Sai liên tiếp đủ 3 lượt): Chuyển trạng thái sang chạm trần và tự động sinh Kế hoạch củng cố kiến thức.<br>E3 (Văn bản vô nghĩa hoặc sao chép nguyên đề/Rubric): Từ chối chấm với mã lỗi 422. |

Bảng 2.6: Đặc tả Use Case UC-04 — Thực hành Engineering Lab cô lập

| Thuộc tính | Nội dung đặc tả chi tiết |
| :--- | :--- |
| **Tên Use Case** | UC-04: Thực hành Engineering Lab cô lập |
| **Mô tả** | Cho phép học viên đã vượt qua Tầng 5 thực hành giải quyết bài toán kỹ thuật (sửa lỗi mã nguồn, đánh giá mã hoặc phân tích sự cố) trong môi trường thực thi cô lập an toàn và thăng cấp làm chủ 100%. |
| **Tác nhân** | Học viên, Shared LLM Gateway. |
| **Đầu vào** | Mã khái niệm, mã nguồn chỉnh sửa hoặc danh sách dòng lỗi, nguyên nhân gốc và giải thích khắc phục kèm mã giao dịch duy nhất. |
| **Đầu ra** | Kết quả chạy thử chỉ đọc (trên test công khai) hoặc kết quả chấm chính thức (hiển thị trực tiếp ngay trên trang thực hành), điểm làm chủ 100% và sự kiện Outbox. |
| **Luồng cơ bản** | 1. Hệ thống xác minh học viên đã đạt mức hiểu từ 75% và Tầng 5 trước khi mở đề bài.<br>2. Với bài sửa lỗi mã nguồn: học viên thử nghiệm giải pháp bằng nút Chạy thử chỉ đọc trên các ca kiểm thử công khai.<br>3. Khi sẵn sàng, học viên bấm Nộp bài; hệ thống thực hiện giao dịch 3 pha: kiểm tra điều kiện và tính duy nhất ở Pha 1; thực thi mã trên toàn bộ test công khai và test ẩn trong tiến trình không mạng (hoặc chấm đánh giá mã/sự cố bằng công thức kết hợp với Rubric) ở Pha 2; lưu kết quả, nâng điểm làm chủ 100%, đồng bộ 6 khái niệm lõi dùng chung và ghi bảng Outbox (outbox_events) ở Pha 3.<br>4. Giao diện hiển thị ngay khung kết quả ngay trên màn hình thực hành. |
| **Luồng thay thế** | A1 (Học viên tự luyện lại bài đã đạt 100% trước đó): Hệ thống cho phép thử lại và chấm phản hồi bình thường nhưng giữ nguyên mốc điểm 100% và không phát trùng phần thưởng RL. |
| **Luồng ngoại lệ** | E1 (Truy cập khi chưa đạt Tầng 5): Chặn mở bài với mã lỗi 403.<br>E2 (Mã nguồn chứa vòng lặp vô hạn hoặc vượt quá 128 MB / 3 giây): Ngắt tiến trình và trả thông báo hết thời gian thực thi (mã lỗi 408).<br>E3 (Gửi trùng mã giao dịch đã nộp): Trả lại kết quả cũ bảo toàn tính duy nhất (idempotency). |

Bảng 2.7: Đặc tả Use Case UC-05 — Khuyến nghị lộ trình GNN-PPO và Ôn tập Ebbinghaus

| Thuộc tính | Nội dung đặc tả chi tiết |
| :--- | :--- |
| **Tên Use Case** | UC-05: Khuyến nghị lộ trình GNN-PPO và Ôn tập Ebbinghaus |
| **Mô tả** | Tính toán bước học tiếp theo tối ưu cho học viên dựa trên mô hình Học tăng cường Đồ thị và đường cong suy giảm trí nhớ, kết hợp các rào chắn sư phạm và tùy chọn hoãn nhắc ôn linh hoạt. |
| **Tác nhân** | Học viên. |
| **Đầu vào** | Mã người dùng, mục tiêu đang hoạt động, vector trạng thái 14 đặc trưng từ Redis hoặc dịch vụ đánh giá, yêu cầu hoãn ôn tập (nếu có). |
| **Đầu ra** | Cặp khái niệm và chế độ học đề xuất, lời giải thích sư phạm, lựa chọn hành động thay thế và gợi ý chuyển đổi mục tiêu (khi phù hợp). |
| **Luồng cơ bản** | 1. Dịch vụ khuyến nghị nạp ma trận 14 đặc trưng của đồ thị từ Redis Feature Cache.<br>2. Tính độ bền trí nhớ Ebbinghaus cho các khái niệm đã học.<br>3. Áp dụng bộ lọc chặn các nút có tiên quyết dưới 75% (Action Masking).<br>4. Nếu tồn tại khái niệm đã đạt từ 50% trở lên có độ bền dưới 0,45 và chưa bị hoãn trong 24 giờ, hệ thống ưu tiên ép sang chế độ ôn tập giãn cách.<br>5. Ngược lại, bộ suy luận GNN-PPO bằng NumPy thuần chấm điểm toàn bộ hành động hợp lệ, kết hợp rào chắn bảo vệ vùng ZPD khi phát hiện tín hiệu mệt mỏi phiên học.<br>6. Ghi nhật ký khuyến nghị và trả về cho trợ lý Plumi kèm lời giải thích rõ ràng. |
| **Luồng thay thế** | A1 (Học viên chọn tạm hoãn nhắc ôn 24 giờ): Ghi mốc thời gian hoãn và trả một hành động thay thế song song ngay lập tức.<br>A2 (Chạm trần hoặc trượt liên tiếp cùng cụm chuyên ngành): Kích hoạt công cụ tư vấn chuyển đổi mục tiêu gợi ý lộ trình khác phù hợp hơn. |
| **Luồng ngoại lệ** | E1 (Mất khóa dữ liệu trong Redis Cache): Tự động gọi API nội bộ sang dịch vụ đánh giá để tái tạo đầy đủ ảnh trạng thái 14 chiều trước khi suy luận, không suy luận bằng dữ liệu rỗng. |

Bảng 2.8: Đặc tả Use Case UC-06 — Quản trị CMS, AI Copilot và Vận hành Safe Online RL / RBAC

| Thuộc tính | Nội dung đặc tả chi tiết |
| :--- | :--- |
| **Tên Use Case** | UC-06: Quản trị CMS, AI Copilot và Vận hành Safe Online RL / RBAC |
| **Mô tả** | Cung cấp bộ công cụ toàn diện trên Cổng Back-Office để Chuyên gia biên soạn, kiểm định học liệu và Quản trị viên giám sát mô hình AI, huấn luyện trực tuyến an toàn cũng như kiểm soát phân quyền. |
| **Tác nhân** | Chuyên gia nội dung, Quản trị viên, Shared LLM Gateway. |
| **Đầu vào** | Chỉnh sửa nút/cạnh DAG, yêu cầu sinh nháp AI Copilot, câu trả lời thử Rubric, lệnh huấn luyện cập nhật trực tuyến, thay đổi vai trò tài khoản hoặc yêu cầu xuất CSV. |
| **Đầu ra** | Cấu trúc đồ thị không chu trình, bản nháp cần duyệt, kết quả chấm thử Rubric, ứng viên mô hình mới hoặc lệnh khôi phục cũ, tệp dữ liệu sạch. |
| **Luồng cơ bản** | 1. Chuyên gia dùng AI Authoring Copilot sinh bản nháp trọn bộ cho chủ đề mới (hoặc biên soạn trực tiếp), hiệu chỉnh trên không gian 2 vùng và thử nghiệm bộ chấm bằng Rubric Dry-Run.<br>2. Khi lưu đồ thị, máy chủ chạy thuật toán Kahn phát hiện chu trình, kiểm tra cổng sẵn sàng và phát sự kiện đồng bộ KG Epoch.<br>3. Quản trị viên theo dõi tỷ lệ gợi ý vừa sức ZPD, kiểm chứng 5 tiêu chí sư phạm và khởi chạy cập nhật theo lô nhỏ trực tuyến (micro-batch Online RL) từ các mẫu hợp lệ.<br>4. Hệ thống kiểm định phân kỳ KL ≤ 0,02 và đánh giá trên 200 kịch bản trước khi đưa ứng viên vào Sổ đăng ký mô hình kèm chữ ký SHA-256.<br>5. Quản trị viên kích hoạt mô hình mới hoặc khôi phục phiên bản cũ trong dưới 2 giây, đồng thời quản lý phân quyền người dùng và xuất dữ liệu nghiên cứu. |
| **Luồng thay thế** | A1 (Ngừng sử dụng khái niệm đã xuất bản): Chuyển trạng thái lưu trữ mềm và tự động nối lại cạnh tiên quyết qua trung gian thay vì xóa cứng làm mất lịch sử học. |
| **Luồng ngoại lệ** | E1 (Đồ thị tạo thành vòng lặp khi nối cạnh): Từ chối lưu với mã lỗi 422.<br>E2 (Cập nhật trực tuyến có phân kỳ KL > 0,02 hoặc trượt cổng 200 kịch bản): Chặn kích hoạt và giữ nguyên mô hình đang phục vụ.<br>E3 (Quản trị viên tự khóa chính mình hoặc Chuyên gia gọi API quản trị AI): Trả mã lỗi 409 hoặc 403. |

### 2.2.2. Activity Diagram

Activity Diagram mô tả luồng điều khiển từng bước, các điều kiện rẽ nhánh và vòng lặp xử lý bên trong từng Use Case cốt lõi. Các Hình 2.3 đến Hình 2.8 lần lượt trình bày chi tiết luồng hoạt động của UC-01 đến UC-06.

![Activity Diagram UC-01 Đăng ký, Đăng nhập và Xác thực đa cổng](../assets/diagrams/fig_2_03_activity_uc01.png)

Hình 2.3: Activity Diagram UC-01 — Đăng ký, Đăng nhập và Xác thực đa cổng

Luồng xử lý của UC-01 trên Hình 2.3 phân tách hai nhánh xác thực ban đầu (OAuth liên kết và Email nội bộ băm Argon2id) nhưng hội tụ về một cơ chế phát hành phiên JWT duy nhất có kiểm tra khóa thu hồi trên Redis trước khi phân cổng điều hướng.

![Activity Diagram UC-02 Onboarding Discovery và Adaptive Placement](../assets/diagrams/fig_2_04_activity_uc02.png)

Hình 2.4: Activity Diagram UC-02 — Onboarding Discovery và Adaptive Placement (trần 50%)

Hình 2.4 cho thấy vòng lặp chọn câu hỏi phân tầng trên đồ thị DAG (tối đa 5–6 câu, bỏ qua các câu đã xuất hiện ở bước chẩn đoán) luôn kết thúc bằng bước chặn trần năng lực khởi tạo tại mức 0,50 nhằm giữ nguyên yêu cầu đào sâu trước khi học viên có thể vào phòng thực hành.

![Activity Diagram UC-03 Playbook, Quick Check và 5-Depth Probing](../assets/diagrams/fig_2_05_activity_uc03.png)

Hình 2.5: Activity Diagram UC-03 — Playbook, Quick Check và 5-Depth Probing

Luồng kiểm chứng của UC-03 trên Hình 2.5 thể hiện hai vòng lặp bảo vệ chất lượng học tập: vòng lặp kiểm tra nhanh phía máy chủ (áp thời gian chờ 20 giây nếu dưới 80%) và vòng lặp đào sâu 5 tầng (chuyển tự động giữa LLM và bộ chấm dự phòng ở Tầng 3–5, cộng dồn tiêu chí trong tối đa 3 lượt sai trước khi kích hoạt Kế hoạch củng cố).

![Activity Diagram UC-04 Thực hành Isolated Engineering Lab](../assets/diagrams/fig_2_06_activity_uc04.png)

Hình 2.6: Activity Diagram UC-04 — Thực hành Isolated Engineering Lab

Điểm nhấn kiến trúc trên Hình 2.6 là sự tách biệt rành mạch giữa thao tác Chạy thử chỉ đọc (trả kết quả nhanh từ test công khai, tuyệt đối không ghi CSDL hay phát sự kiện RL) và thao tác Nộp bài chính thức (chấm toàn bộ test ẩn hoặc công thức tổng hợp cho đánh giá mã và sự cố).

![Activity Diagram UC-05 GNN-PPO Recommendation và Ebbinghaus Spaced Review](../assets/diagrams/fig_2_07_activity_uc05.png)

Hình 2.7: Activity Diagram UC-05 — GNN-PPO Recommendation và Ebbinghaus Spaced Review

Hình 2.7 phản ánh đúng thứ tự ưu tiên của bộ ra quyết định: kiểm tra độ bền trí nhớ dưới ngưỡng 0,45 trước, áp dụng bộ lọc chặn hành động vi phạm tiên quyết, sau đó mới suy luận GNN-PPO kèm rào chắn bảo vệ vùng ZPD và tùy chọn hoãn nhắc ôn 24 giờ.

![Activity Diagram UC-06 Back-Office CMS, AI Copilot và Safe Online RL / RBAC](../assets/diagrams/fig_2_08_activity_uc06.png)

Hình 2.8: Activity Diagram UC-06 — Back-Office CMS, AI Copilot và Safe Online RL / RBAC

Hình 2.8 tách bạch luồng biên soạn có kiểm soát chu trình của Chuyên gia (kết hợp sinh nháp AI Authoring Copilot và chạy thử Rubric trước khi phát hành) với luồng giám sát, cập nhật mô hình có kiểm định ngưỡng an toàn và phân quyền của Quản trị viên.

### 2.2.3. Robustness Diagram (Boundary – Control – Entity)

Trong quy trình phân tích hướng đối tượng ICONIX, Robustness Diagram đóng vai trò cầu nối trực tiếp giữa mô tả kịch bản Use Case với thiết kế mã nguồn và sơ đồ tuần tự bằng cách phân tách các đối tượng tham gia thành ba nhóm rõ ràng: đối tượng Biên (Boundary) đại diện cho giao diện tương tác, đối tượng Điều khiển (Control) chứa logic điều phối nghiệp vụ và đối tượng Thực thể (Entity) ánh xạ tới dữ liệu bền vững. Các Hình 2.9 đến Hình 2.14 minh họa cấu trúc Boundary – Control – Entity cho cả 6 Use Case cốt lõi.

![Robustness Diagram UC-01 Đăng ký, Đăng nhập và Xác thực đa cổng](../assets/diagrams/fig_2_09_robustness_uc01.png)

Hình 2.9: Robustness Diagram UC-01 — Đăng ký, Đăng nhập và Xác thực đa cổng

![Robustness Diagram UC-02 Onboarding Discovery và Adaptive Placement](../assets/diagrams/fig_2_10_robustness_uc02.png)

Hình 2.10: Robustness Diagram UC-02 — Onboarding Discovery và Adaptive Placement

![Robustness Diagram UC-03 Playbook, Quick Check và 5-Depth Probing](../assets/diagrams/fig_2_11_robustness_uc03.png)

Hình 2.11: Robustness Diagram UC-03 — Playbook, Quick Check và 5-Depth Probing

![Robustness Diagram UC-04 Thực hành Isolated Engineering Lab](../assets/diagrams/fig_2_12_robustness_uc04.png)

Hình 2.12: Robustness Diagram UC-04 — Thực hành Isolated Engineering Lab

![Robustness Diagram UC-05 GNN-PPO Recommendation và Ebbinghaus Spaced Review](../assets/diagrams/fig_2_13_robustness_uc05.png)

Hình 2.13: Robustness Diagram UC-05 — GNN-PPO Recommendation và Ebbinghaus Spaced Review

![Robustness Diagram UC-06 Back-Office CMS, AI Copilot và Safe Online RL / RBAC](../assets/diagrams/fig_2_14_robustness_uc06.png)

Hình 2.14: Robustness Diagram UC-06 — Back-Office CMS, AI Copilot và Safe Online RL / RBAC

Từ 6 Robustness Diagram (Hình 2.9 đến Hình 2.14), toàn bộ đối tượng giao diện đều giao tiếp thông qua lớp điều khiển thay vì truy cập trực tiếp xuống các thực thể dữ liệu, tạo tiền đề phân tách sạch ranh giới dịch vụ và kiểm thử đơn vị ở bước thiết kế chi tiết.

### 2.2.4. Sequence Diagram

Sequence Diagram biểu diễn chính xác trình tự trao đổi thông điệp theo trục thời gian giữa giao diện SPA, API Gateway, các dịch vụ FastAPI, dịch vụ ngoài và cơ sở dữ liệu tương ứng cho từng kịch bản. Các Hình 2.15 đến Hình 2.20 mô tả đầy đủ các thông điệp đồng bộ, các khối rẽ nhánh xử lý lỗi và các lời gọi giao tiếp nội bộ.

![Sequence Diagram UC-01 Đăng ký, Đăng nhập và Xác thực đa cổng](../assets/diagrams/fig_2_15_sequence_uc01.png)

Hình 2.15: Sequence Diagram UC-01 — Đăng ký, Đăng nhập và Thu hồi phiên Redis

Trên Hình 2.15, mọi yêu cầu sau đăng nhập đều đi qua bước kiểm tra khóa thu hồi trên Redis ở user-auth-service trước khi được API Gateway chuyển tiếp tới dịch vụ đích, bảo đảm hiệu lực thu hồi phiên tức thì.

![Sequence Diagram UC-02 Onboarding Discovery và Adaptive Placement](../assets/diagrams/fig_2_16_sequence_uc02.png)

Hình 2.16: Sequence Diagram UC-02 — Onboarding Discovery và Adaptive Placement

Hình 2.16 minh họa sự phối hợp nội bộ giữa assessment-grader và content-kg để lấy cấu trúc 6 khuôn mẫu mục tiêu, thực hiện vòng lặp câu hỏi xếp lớp và ghi nhận đồng bộ trạng thái khởi tạo cùng sự kiện Outbox.

![Sequence Diagram UC-03 Playbook, Quick Check và 5-Depth Probing](../assets/diagrams/fig_2_17_sequence_uc03.png)

Hình 2.17: Sequence Diagram UC-03 — Quick Check và 5-Depth Probing (LLM / Fallback)

Hình 2.17 thể hiện rõ cách áp dụng mô hình giao dịch 3 pha trong lúc chấm tự luận Tầng 3–5: Pha 1 đọc đề bài và Rubric, Pha 2 gọi Shared LLM Gateway (giới hạn 15 giây cho chấm tự luận và 45 giây cho AI Copilot, kèm bộ nhớ đệm Redis 24 giờ và nhánh chuyển dự phòng khi mất kết nối), và Pha 3 mới mở giao dịch ghi nhận điểm cộng dồn cùng sự kiện Outbox.

![Sequence Diagram UC-04 Thực hành Isolated Engineering Lab](../assets/diagrams/fig_2_18_sequence_uc04.png)

Hình 2.18: Sequence Diagram UC-04 — Tách Read-Only Run khỏi Isolated Submit

Trên Hình 2.18, nhánh chạy thử qua endpoint /code-sandbox/run dừng ngay sau khi Sandbox trả kết quả test công khai về trình duyệt, trong khi nhánh nộp bài chính thức đi trọn vẹn qua ba pha để cập nhật mức làm chủ 1,00 và đồng bộ các khái niệm lõi dùng chung.

![Sequence Diagram UC-05 GNN-PPO Recommendation và Ebbinghaus Spaced Review](../assets/diagrams/fig_2_19_sequence_uc05.png)

Hình 2.19: Sequence Diagram UC-05 — GNN-PPO Recommendation, Ebbinghaus và Snooze 24h

Hình 2.19 cho thấy cơ chế dự phòng khi Redis Feature Cache chưa có sẵn dữ liệu: recommendation-ai lập tức truy vấn ảnh trạng thái đầy đủ từ assessment-grader qua giao tiếp nội bộ, tính toán Ebbinghaus và áp Action Masking trước khi suy luận bằng NumPy.

![Sequence Diagram UC-06 Back-Office CMS, AI Copilot và Safe Online RL / RBAC](../assets/diagrams/fig_2_20_sequence_uc06.png)

Hình 2.20: Sequence Diagram UC-06 — AI Copilot, Safe Online RL và RBAC

Hình 2.20 tổng hợp hai luồng thao tác đặc thù trên Cổng Back-Office là luồng biên soạn có AI Authoring Copilot + kiểm tra chu trình Kahn của Chuyên gia và luồng huấn luyện Safe Online RL + thu hồi JWT tức thì khi đổi vai trò của Quản trị viên.

### 2.2.5. Class Diagram

Để khép lại phần phân tích thiết kế hướng đối tượng, Hình 2.21 biểu diễn Class Diagram của các lớp thực thể cốt lõi được phân tách theo 4 phân hệ nghiệp vụ độc lập (Bounded Contexts) tương ứng với 4 microservice của hệ thống. Điểm thiết kế đáng chú ý trên Hình 2.21 là bên trong cùng một miền (như User với UserOAuthIdentity, AssessmentSession cập nhật UserNodeCompetency, hay Domain với DomainConceptMap, DepthQuestion, GradingRubric), các lớp liên kết trực tiếp bằng quan hệ kết tập, hợp thành hoặc phụ thuộc; ngược lại, giữa hai miền khác nhau (như User thuộc auth_svc với UserLearningPath thuộc assess_svc hay RecommendationLog thuộc rec_ai_svc, và UserNodeCompetency với DomainConceptMap thuộc content_svc), các thực thể chỉ tham chiếu lỏng qua định danh logic (user_id, concept_slug) thay vì ràng buộc khóa ngoại vật lý giữa các schema. Cách tổ chức này giữ cho mỗi dịch vụ có khả năng tiến hóa, cập nhật cấu trúc dữ liệu (migration) và kiểm thử hoàn toàn độc lập.

![Class Diagram các lớp thực thể cốt lõi theo 4 Bounded Contexts](../assets/diagrams/fig_2_21_class_diagram.png)

Hình 2.21: Class Diagram — Các lớp thực thể cốt lõi theo 4 Bounded Contexts

---

## 2.3. Thiết kế Kiến trúc Hệ thống (System Design)

Trong quy trình phát triển phần mềm SDLC chuẩn, bước Thiết kế Hệ thống được chia làm hai mức độ trừu tượng: **Thiết kế Mức cao (High-Level Design — HLD)** tập trung vào cấu trúc phân tách dịch vụ tổng thể, luồng dữ liệu xuyên suốt, ranh giới bảo mật và hạ tầng triển khai; và **Thiết kế Mức thấp (Low-Level Design — LLD)** đi sâu vào cấu trúc phân tầng mã nguồn, quản lý giao dịch CSDL, đồng bộ sự kiện tin cậy và máy trạng thái nghiệp vụ.

### 2.3.1. Thiết kế Mức cao (High-Level Design — HLD)

#### 2.3.1.1. Kiến trúc tổng thể hệ thống (High-Level Architecture)

Hệ thống Plumora được tổ chức theo mô hình 4 dịch vụ FastAPI cô lập đứng sau một cổng định tuyến thống nhất (API Gateway), phục vụ hai ứng dụng trang đơn tách biệt trên lớp biên Nginx Non-Root như minh họa trong Hình 2.22.

![High-Level Architecture 4 Microservices C4 Container Diagram](../assets/diagrams/fig_2_22_hld_architecture.png)

Hình 2.22: High-Level Architecture (C4 Container Diagram) — 4 Microservices

Nhìn trên Hình 2.22, toàn bộ lưu lượng từ Cổng Học viên và Cổng Back-Office đều đi qua Nginx tại cổng 3000 vào API Gateway tại cổng 8000 để được kiểm tra xác thực và định tuyến về một trong bốn dịch vụ chuyên trách: user-auth-service (:8001) quản lý danh tính và phiên, content-kg-service (:8002) quản lý đồ thị tri thức DAG và học liệu, assessment-grader-service (:8003) đảm nhiệm chấm điểm, thực thi Sandbox và theo dõi độ bền trí nhớ Ebbinghaus, còn recommendation-ai-service (:8004) đảm nhiệm suy luận khuyến nghị GNN-PPO và huấn luyện cập nhật trực tuyến. Trên cùng hệ quản trị PostgreSQL, dữ liệu được tách thành 4 schema độc lập theo mẫu Database-per-Service [3]; mỗi dịch vụ kết nối bằng một tài khoản CSDL riêng và chỉ được phép đọc, ghi trong đúng schema của mình.

**Cơ sở lựa chọn kiến trúc (Vì sao tách 4 dịch vụ và 4 schema CSDL độc lập thay vì kiến trúc nguyên khối dùng chung CSDL?):** Trong một nền tảng học tập tích hợp AI và chạy mã nguồn người dùng, đặc tính tải và rủi ro giữa các phần rất khác nhau: khâu chấm tự luận qua LLM và chạy mã Sandbox tiêu tốn thời gian chờ và có rủi ro bảo mật cao, trong khi khâu suy luận khuyến nghị GNN-PPO lại đòi hỏi độ trễ thấp (dưới 250 ms) còn phân hệ xác thực cần tính nhất quán tuyệt đối. Nếu gộp chung một khối và dùng chung một kết nối CSDL, một đợt nghẽn do chấm bài hoặc lỗi truy vấn ở phân hệ học liệu có thể làm sập chức năng đăng nhập hoặc khuyến nghị. Việc tách thành 4 dịch vụ với 4 schema CSDL độc lập giúp cô lập vùng lỗi, khóa chặt quyền truy cập dữ liệu ở mức CSDL và vẫn có thể đóng gói gọn trên một máy chủ thông qua Docker Compose thay vì phải duy trì nhiều cụm máy chủ riêng lẻ.

#### 2.3.1.2. Luồng dữ liệu tổng thể (High-Level Data Flow)

Để làm rõ sự phối hợp giữa tính toán đồng bộ thời gian thực và đồng bộ sự kiện bất đồng bộ, Hình 2.23 biểu diễn hai vòng lặp dữ liệu khép kín vận hành liên tục trong Plumora.

![High-Level Data Flow Diagram Online Learning/RL và Authoring/KG Sync](../assets/diagrams/fig_2_23_hld_data_flow.png)

Hình 2.23: High-Level Data Flow Diagram — Online Learning/RL và Authoring/KG Sync

Vòng lặp thứ nhất ở nửa trên Hình 2.23 mô tả dòng dữ liệu **Học tập, Đánh giá Năng lực và Khuyến nghị AI**: bài làm hoặc mã nguồn của học viên được assessment-grader chấm điểm, sau đó ghi đồng thời điểm năng lực, độ bền trí nhớ stability_s và bản ghi sự kiện vào bảng outbox_events (schema assess_svc) trong cùng một giao dịch CSDL, bảo đảm cả hai cùng thành công hoặc cùng hủy bỏ nếu phát sinh lỗi. Bộ chuyển tiếp OutboxRelay đẩy sự kiện lên hàng đợi Redis Streams để recommendation-ai cập nhật ngay bộ nhớ đệm đặc trưng 14 chiều và ghi nhận mẫu trải nghiệm vào bảng rl_experience_buffer. Nhờ vậy, ngay lượt gợi ý tiếp theo, NumpyGnnPredictor đọc được trạng thái học tập mới nhất của học viên mà không phải truy vấn quét lại lịch sử làm bài.

Vòng lặp thứ hai ở nửa dưới Hình 2.23 mô tả dòng dữ liệu **Biên soạn Học liệu và Đồng bộ Phiên bản Đồ thị (KG Epoch)**: khi Chuyên gia chỉnh sửa cấu trúc DAG, câu hỏi hay bài thực hành (trực tiếp hoặc từ bản nháp AI Authoring Copilot), content-kg-service kiểm tra tính hợp lệ không chu trình rồi phát sự kiện cập nhật phiên bản đồ thị lên Redis Streams. Sự kiện này vô hiệu hóa ngay bộ đệm đồ thị cũ tại các dịch vụ đích và gắn nhãn bộ đôi phiên bản đồ thị – nội dung cho các mẫu trải nghiệm học tăng cường mới, ngăn chặn tình trạng mô hình huấn luyện nhầm trên dữ liệu của hai cấu trúc đồ thị khác nhau.

#### 2.3.1.3. Kiến trúc bảo mật và môi trường thực thi cô lập (Security Boundary & Code Sandbox)

Với đặc thù lưu trữ dữ liệu cá nhân, chấm điểm học tập, nạp trọng số mô hình AI và thực thi mã nguồn trực tiếp từ người học, hệ thống áp dụng phòng thủ nhiều lớp theo 4 lớp kiểm soát bảo mật trên Hình 2.24.

![Security Boundary and Isolated Code Sandbox Architecture](../assets/diagrams/fig_2_24_hld_security_boundary.png)

Hình 2.24: Security Boundary & Isolated Code Sandbox Architecture

Ở Vùng 1 (Biên Công khai), Nginx Non-Root và API Gateway chặn mọi truy cập từ bên ngoài vào các đường dẫn nội bộ /api/v2/internal/ với mã 403, kiểm tra chữ ký JWT kết hợp tra cứu khóa thu hồi tức thì trên Redis (trả mã 401 nếu phiên đã bị thu hồi), đồng thời khóa chặt phân quyền theo từng cổng giao diện. Ở Vùng 2 (Mạng Dịch vụ Nội bộ), các dịch vụ chỉ tin cậy nhau khi có header xác thực nội bộ X-Service-Token, mật khẩu được băm bằng Argon2id [13], tệp trọng số mô hình .zip bắt buộc đi qua kiểm tra hàm băm SHA-256 và giới hạn thư mục trước khi nạp, còn dữ liệu CSV xuất nghiên cứu được xử lý các ký tự đặc biệt ở đầu ô dữ liệu nhằm ngăn lỗi chèn công thức khi mở bằng Excel (CWE-1236).

Ở Vùng 3 (Phòng Thực thi Mã Cô lập), mọi bài chạy mã Python, JavaScript hay SQL đều chạy trong tiến trình riêng không kết nối mạng (network_mode: none), hệ thống tệp chỉ đọc, giới hạn cứng 128 MB bộ nhớ RAM, tối đa 0,5 lõi CPU, giới hạn 64 tiến trình con và ngắt ngay vòng lặp vô hạn sau 3.000 ms (trả mã 408). Cuối cùng, Vùng 4 thực thi cô lập dữ liệu ở tầng PostgreSQL bằng 4 tài khoản người dùng CSDL riêng biệt với nguyên tắc đặc quyền tối thiểu: tài khoản của dịch vụ nào chỉ nhìn thấy và ghi được vào đúng schema của dịch vụ đó.

**Cơ sở thiết kế (Vì sao tách riêng endpoint chạy thử chỉ đọc khỏi nộp bài chính thức?):** Trong quá trình làm bài sửa lỗi mã nguồn, học viên thường sửa thử và chạy kiểm tra cú pháp nhiều lần trước khi chốt lời giải. Nếu gộp chung thành một thao tác ghi điểm, mỗi lần thử sai sẽ sinh rác dữ liệu trong lịch sử làm bài và làm nhiễu phần thưởng học tăng cường. Tách biệt luồng chạy thử chỉ đọc (chỉ chạy trên test công khai, không ghi CSDL, không phát sự kiện RL) khỏi luồng nộp bài chính thức (chấm thêm test ẩn, ghi giao dịch ACID kèm mã duy nhất submission_id) vừa giữ sạch dữ liệu huấn luyện AI vừa mang lại trải nghiệm phản hồi tức thì cho người học.

#### 2.3.1.4. Kiến trúc triển khai hạ tầng (Deployment Diagram)

Toàn bộ các thành phần phần mềm nêu trên được đóng gói đồng bộ bằng Docker Compose trên một mạng nội bộ thống nhất, gồm 8 container chạy thường trực, 1 container khởi tạo chạy một lần (db-migrate-seed) và 3 ổ đĩa bền vững có tên rõ ràng như thể hiện trong Hình 2.25.

![Deployment Diagram Docker Compose Container Infrastructure](../assets/diagrams/fig_2_25_hld_deployment.png)

Hình 2.25: Deployment Diagram — Hạ tầng Container Docker Compose

Cụ thể, trình duyệt kết nối tới cổng 3000 của container frontend (Nginx Non-Root) và cổng 8000 của api-gateway; mọi dịch vụ phụ thuộc đều khai báo kiểm tra sức khỏe tự động (pg_isready, redis-cli ping và /health) để bảo đảm db-migrate-seed chỉ thực hiện cập nhật phiên bản bảng (migration) qua Alembic và khởi tạo dữ liệu gốc khi cơ sở dữ liệu đã sẵn sàng. Ba ổ đĩa bền vững gồm plumora_pgdata lưu toàn bộ dữ liệu 4 schema PostgreSQL, plumora_redisdata lưu trạng thái Redis và plumora_rl_candidates gắn đọc/ghi trực tiếp vào recommendation-ai để bảo toàn các phiên bản trọng số ứng viên sinh ra từ cập nhật trực tuyến qua các lần khởi động lại container.

### 2.3.2. Thiết kế Mức thấp (Low-Level Design — LLD)

#### 2.3.2.1. Phân tầng Clean Architecture, giao dịch 3 pha và đồng bộ Outbox

Ở mức tổ chức mã nguồn bên trong từng microservice, Plumora áp dụng kiến trúc sạch phân tầng (**Clean Architecture**) [2] — mô hình tách biệt hoàn toàn các quy tắc nghiệp vụ cốt lõi (tầng Domain và Application) khỏi chi tiết hạ tầng kỹ thuật (web framework FastAPI, ORM SQLAlchemy hay cổng gọi LLM) thông qua quy tắc phụ thuộc hướng vào trong và nguyên lý đảo ngược phụ thuộc (Dependency Inversion). Cấu trúc phân tầng này kết hợp với mẫu Giao dịch 3 pha (3-Phase SqlAlchemyUnitOfWork) và cơ chế đồng bộ Transactional Outbox [3] → Redis 7 Streams [11] được trình bày trong Hình 2.26.

![Clean Architecture, 3-Phase Unit of Work và Transactional Outbox](../assets/diagrams/fig_2_26_lld_clean_arch_uow_outbox.png)

Hình 2.26: Clean Architecture, 3-Phase Unit of Work và Transactional Outbox (LLD)

Như minh họa ở Phần B và Phần C của Hình 2.26, mỗi yêu cầu đánh giá có gọi dịch vụ ngoài hoặc chạy mã nguồn đều đi qua ba pha: Pha 1 mở giao dịch đọc ngắn để nạp đề bài, Rubric, kiểm tra tính duy nhất submission_id rồi đóng kết nối DB ngay lập tức; Pha 2 thực hiện tác vụ tốn thời gian bên ngoài khóa CSDL (gọi LLM giới hạn 15 giây cho chấm tự luận hoặc 45 giây cho AI Copilot, kèm bộ chấm dự phòng, hoặc chạy Code Sandbox giới hạn 3 giây); Pha 3 mới mở giao dịch CSDL để ghi đồng thời điểm năng lực và bản ghi sự kiện vào bảng outbox_events trong cùng một lệnh commit. Sau đó, tiến trình nền OutboxRelay đọc tuần tự các sự kiện chưa gửi mà không gây khóa chặn lẫn nhau (dùng truy vấn SELECT ... FOR UPDATE SKIP LOCKED), rồi đẩy lên Redis 7 Streams với độ trễ mục tiêu dưới 500 ms. Nếu dịch vụ đích gặp sự cố hoặc vừa khởi động lại, Redis Streams tự động thu hồi các sự kiện đang xử lý dở (cơ chế XAUTOCLAIM); kết hợp kiểm tra bảng consumed_events, hệ thống bảo đảm mỗi sự kiện chỉ được xử lý đúng một lần, tránh ghi trùng dữ liệu.

**Cơ sở thiết kế (Vì sao dùng Giao dịch 3 pha và Outbox thay vì giữ khóa CSDL hoặc gọi HTTP đồng bộ giữa các dịch vụ?):** Nếu mở giao dịch CSDL xuyên suốt quá trình chờ API mô hình ngôn ngữ lớn (lên tới 15 giây khi chấm tự luận hoặc 45 giây khi gọi AI Copilot) hoặc chờ trình thực thi mã nguồn (3 giây), toàn bộ bể kết nối cơ sở dữ liệu (connection pool) sẽ nhanh chóng bị cạn kiệt khi có nhiều học viên làm bài cùng lúc. Ngược lại, nếu sau khi ghi DB mới gọi HTTP đồng bộ sang dịch vụ AI để cập nhật dữ liệu, sự cố mạng tạm thời sẽ khiến dữ liệu giữa hai dịch vụ bị lệch vĩnh viễn. Giao dịch 3 pha giải phóng kết nối trong lúc chờ I/O chậm, còn mẫu Outbox biến việc đồng bộ liên dịch vụ thành trạng thái bền vững nằm ngay trong giao dịch ACID cục bộ.

#### 2.3.2.2. Vòng đời trạng thái học tập của khái niệm (State Machine Diagram)

Ở mức điều khiển trạng thái học tập của từng cặp học viên – khái niệm, Hình 2.27 mô tả đầy đủ sơ đồ trạng thái (State Machine Diagram) quản lý vòng đời học tập của từng khái niệm, giúp ngăn học nhảy cóc và duy trì trí nhớ dài hạn.

![State Machine Diagram Pedagogical Concept Lifecycle](../assets/diagrams/fig_2_27_state_machine_lld.png)

Hình 2.27: State Machine Diagram — Vòng đời trạng thái khái niệm (Pedagogical Lifecycle)

Trên Hình 2.27, vòng đời học tập của một khái niệm được tổ chức thành ba pha rành mạch: Pha 1 kiểm soát mở khóa và học nền tảng, Pha 2 thực thi đào sâu 5 tầng cùng thực hành cô lập, và Pha 3 duy trì trí nhớ dài hạn theo đường cong quên Ebbinghaus. Chi tiết từng quy tắc chuyển trạng thái, điều kiện chuyển tiếp (Guard) và quy tắc ràng buộc của hệ thống đi kèm được tổng hợp trong Bảng 2.9.

Bảng 2.9: Đặc tả quy tắc chuyển trạng thái trong vòng đời học tập của khái niệm

| Trạng thái hiện tại | Điều kiện kích hoạt (Guard) | Trạng thái đích | Hành động và quy tắc ràng buộc hệ thống |
| :--- | :--- | :--- | :--- |
| Khởi tạo (●) | Học viên đăng ký lộ trình; có khái niệm tiên quyết đạt mức hiểu dưới 0,75 | Locked | Khởi tạo bản ghi năng lực với mức hiểu 0,0; khóa nút con chống học nhảy cóc |
| Locked | Toàn bộ khái niệm tiên quyết đạt mức hiểu từ 0,75 trở lên | Available | Mở khóa quyền truy cập bài học Playbook 5 khối |
| Locked | Vượt qua bài kiểm tra xếp lớp cho khái niệm này | PlacementCleared | Đặt placement_cleared = True, mở khóa nút con kế tiếp nhưng chặn trần mức hiểu tối đa ở 0,50 |
| Available / PlacementCleared | Học viên mở bài học Playbook 5 khối để học hoặc đào sâu bổ sung | PlaybookInProgress | Phục vụ nội dung Playbook, sơ đồ kiến trúc tương tác và đề kiểm tra nhanh |
| PlaybookInProgress | Điểm kiểm tra nhanh dưới 80% | PlaybookInProgress | Áp dụng thời gian chờ 20 giây trước khi thử lại; không trả đáp án đúng về phía trình duyệt |
| PlaybookInProgress | Điểm kiểm tra nhanh đạt từ 80% trở lên | QuickCheckPassed | Cập nhật mức hiểu đạt tối thiểu 0,25 và mở cổng vào phiên đào sâu 5 tầng |
| QuickCheckPassed | Học viên bắt đầu phiên đánh giá 5 tầng (Probing5Depth) | Tier1_2_MCQ | Khởi tạo phiên AssessmentSession từ Tầng 1–2 trắc nghiệm |
| Tier1_2_MCQ | Hoàn thành đạt yêu cầu Tầng 1 và Tầng 2 | Tier3_5_Rubric | Chuyển sang câu hỏi tự luận phân tích đánh đổi Tầng 3–5 chấm theo Rubric |
| Tier3_5_Rubric | Chấm tự luận thiếu tiêu chí, số lượt sai chưa tới 3 lần | Tier3_5_Rubric | Cộng dồn các tiêu chí đã đạt, trả gợi ý sư phạm Socratic để học viên bổ sung ý thiếu |
| Tier3_5_Rubric | Chạm trần 3 lượt sai liên tiếp ở Tầng 3–5 | RemediationPlan | Chặn tạm thời phiên đánh giá, điều hướng ôn lại Playbook và khái niệm tiên quyết; ôn xong quay lại Tier3_5_Rubric |
| Probing5Depth | Đồng thời thỏa mãn mức hiểu từ 0,75 trở lên và xác thực Tầng 5 | LabUnlocked | Mở khóa phòng thực hành Engineering Lab (Code Fix, PR Review hoặc Incident Triage) |
| LabUnlocked | Chạy thử chỉ đọc (/run) hoặc nộp bài (/submit) đạt dưới 0,75 | LabUnlocked | Lệnh chạy thử không ghi cơ sở dữ liệu và không phát sự kiện RL; lệnh nộp bài chấm cả test ẩn và lưu lịch sử ACID |
| LabUnlocked | Nộp bài thực hành Lab đạt điểm từ 0,75 trở lên | Mastered | Ghi nhận mức làm chủ hoàn toàn 1,00; đồng bộ trạng thái sang mọi lĩnh vực dùng chung đối với 6 khái niệm Core Spine |
| Mastered | Độ bền trí nhớ R(t) = exp(−Δt/S) suy giảm xuống dưới 0,72 (vùng ôn chủ động) và bật cảnh báo dưới 0,60 | SpacedReview | Mở khóa chế độ ôn tập giãn cách cho chính sách GNN-PPO lựa chọn; nếu độ bền giảm dưới 0,45 sẽ ép ưu tiên ôn tập ngay lập tức |
| SpacedReview | Học viên chọn tạm hoãn nhắc ôn (Snooze) | Snoozed24h | Tạm ẩn ép ôn trong 24 giờ và trả về hành động học thay thế (alternative_action); hết hạn 24 giờ tự chuyển lại SpacedReview |
| SpacedReview | Hoàn thành bài ôn tập giãn cách đạt điểm từ 0,75 trở lên | Mastered | Khôi phục độ lưu giữ R = 1,0 và nhân hệ số tăng độ bền trí nhớ S cho chu kỳ kế tiếp |

**Cơ sở thiết kế (Vì sao đặt các ngưỡng chặn cứng như trần 50% xếp lớp, 80% kiểm tra nhanh và cổng Lab Tầng 5?):** Khảo sát các nền tảng trực tuyến cho thấy học viên rất dễ vượt qua bài trắc nghiệm đầu vào bằng cách loại trừ đáp án hoặc làm nhanh qua loa để lấy huy hiệu hoàn thành sớm. Việc giữ trần xếp lớp ở 0,50 bảo đảm người có nền tảng không bị giữ chân ở bài đầu tiên (nhờ mở khóa nhánh con) nhưng vẫn phải chứng minh khả năng phân tích đánh đổi ở Tầng 3–5 và thực hành sửa lỗi hoặc xử lý sự cố ở Tầng 5 trước khi hệ thống công nhận mức làm chủ 100% và ghi nhận phần thưởng cao nhất cho mô hình Học tăng cường.

## 2.4. Thiết kế Cơ sở dữ liệu

Cơ sở dữ liệu của Plumora được triển khai tập trung trên hệ quản trị PostgreSQL 16 nhưng phân tách chặt chẽ theo mô hình tách 4 schema độc lập trên PostgreSQL (Multi-Schema Isolation) tương ứng 4 phân hệ nghiệp vụ độc lập (Bounded Contexts): auth_svc, content_svc, assess_svc và rec_ai_svc. Tổng cộng có 31 bảng vật lý thực tế, bao gồm 21 bảng nghiệp vụ cốt lõi trực tiếp lưu trữ thực thể miền và 10 bảng hạ tầng phục vụ quản lý phiên bản schema (migration), đánh dấu cô lập và đồng bộ sự kiện bất đồng bộ. Để phân tách rõ ràng giữa thiết kế dữ liệu mức Logic độc lập hệ quản trị và thiết kế cài đặt mức Vật lý trên PostgreSQL, toàn bộ 21 thực thể nghiệp vụ được trình bày song hành tại Hình 2.28a (Logical ERD bằng tiếng Việt sử dụng kiểu dữ liệu logic chuẩn) và Hình 2.28b (Physical ERD trên 4 schema PostgreSQL 16 với kiểu dữ liệu vật lý thực tế, cả hai theo bố cục khổ ngang tỷ lệ A4).

![Logical Entity-Relationship Diagram Plumora](../assets/diagrams/fig_2_28a_erd_vi.png)

Hình 2.28a: Logical Entity-Relationship Diagram (ERD) mức Logic của hệ thống Plumora (khổ ngang)

![Physical Entity-Relationship Diagram PostgreSQL 4 Schemas](../assets/diagrams/fig_2_28b_erd_en.png)

Hình 2.28b: Physical Entity-Relationship Diagram (ERD) mức Vật lý trên 4 schema PostgreSQL 16 (khổ ngang)

Điểm then chốt trong thiết kế cơ sở dữ liệu phân tách dịch vụ là hệ thống chỉ thiết lập 5 khóa ngoại vật lý trong phạm vi cùng một schema (gồm 2 khóa ngoại trong auth_svc, 2 khóa ngoại trong content_svc và 1 khóa ngoại trong rec_ai_svc), hoàn toàn không dùng khóa ngoại vật lý giữa các schema để ngăn chặn khóa xung đột giữa các schema và cho phép tách độc lập từng cơ sở dữ liệu trong tương lai. Bốn ràng buộc toàn vẹn nghiệp vụ quan trọng được cưỡng chế trực tiếp tại chỉ mục điều kiện (Partial Index): uq_auth_users_email_lower (duy nhất địa chỉ thư điện tử không phân biệt hoa thường), uq_user_learning_paths_single_active (mỗi học viên chỉ có tối đa một lộ trình đang hoạt động), uq_code_challenges_single_active (mỗi khái niệm chỉ có một bài Lab đang mở) và uq_model_registry_single_active (toàn hệ thống tại một thời điểm chỉ có duy nhất một mô hình GNN-PPO giữ cờ kích hoạt is_active = true).

### 2.4.1. Schema auth_svc — Quản lý Định danh, Xác thực và Phân quyền

Schema auth_svc do dịch vụ định danh nắm quyền sở hữu duy nhất thông qua vai trò tách biệt auth_svc_user, quản lý tài khoản người học và nhân sự vận hành, liên kết OAuth và token xác minh email.

Bảng 2.10: Đặc tả bảng auth_svc.users

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của người dùng (khóa chính) |
| username | varchar(32) | UNIQUE, NOT NULL | Tên đăng nhập duy nhất toàn hệ thống |
| display_name | varchar(64) | NOT NULL | Tên hiển thị trên giao diện học tập và quản trị |
| password_hash | varchar(255) | NULL | Mã băm mật khẩu Argon2id (có thể rỗng với tài khoản chỉ đăng nhập OAuth) |
| state_version | integer | NOT NULL | Bộ đếm phiên bản trạng thái phục vụ đồng bộ bộ nhớ đệm Feature Store |
| created_at | timestamp with time zone | NOT NULL | Thời điểm khởi tạo tài khoản (UTC) |
| role | varchar(16) | NOT NULL, DEFAULT 'learner' | Vai trò phân quyền RBAC (learner, expert hoặc admin) |
| cohort_type | varchar(16) | NOT NULL, DEFAULT 'standard' | Phân nhóm thử nghiệm (standard ở local/dev, pilot trên production, cô lập qa_internal khi huấn luyện Online RL) |
| is_active | boolean | NOT NULL, DEFAULT true | Cờ kích hoạt hoặc vô hiệu hóa tài khoản |
| email | varchar(255) | Partial UNIQUE WHERE (email IS NOT NULL), NULL | Địa chỉ thư điện tử (ràng buộc duy nhất không phân biệt hoa thường khi khác NULL) |
| email_verified | boolean | NOT NULL, DEFAULT true | Trạng thái đã xác minh địa chỉ thư điện tử |
| auth_provider | varchar(32) | NOT NULL, DEFAULT 'local' | Phương thức xác thực chính (local hoặc google/github OAuth) |
| avatar_url | varchar(512) | NULL | Đường dẫn ảnh đại diện hồ sơ người dùng |
| last_login_at | timestamp with time zone | NULL | Thời điểm đăng nhập gần nhất (UTC) |

Bảng 2.11: Đặc tả bảng auth_svc.user_oauth_identities

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của bản ghi liên kết OAuth |
| user_id | uuid | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE, INDEX, NOT NULL | Khóa ngoại tham chiếu tới auth_svc.users(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE) |
| provider | varchar(32) | UNIQUE (provider, provider_user_id), NOT NULL | Tên nhà cung cấp OAuth (google, github) |
| provider_user_id | varchar(128) | UNIQUE (provider, provider_user_id), NOT NULL | Mã định danh người dùng phía nhà cung cấp OAuth |
| email | varchar(255) | NULL | Thư điện tử trả về từ hồ sơ OAuth |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm liên kết danh tính OAuth |

Bảng 2.12: Đặc tả bảng auth_svc.email_verification_tokens

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của token xác minh email |
| user_id | uuid | FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE, INDEX, NOT NULL | Khóa ngoại tham chiếu tới auth_svc.users(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE) |
| token_hash | varchar(64) | UNIQUE, NOT NULL | Giá trị băm HMAC-SHA256 muối theo định danh bản ghi của mã OTP 6 số (chống đoán mò qua Redis Lua) |
| expires_at | timestamp with time zone | NOT NULL | Thời điểm hết hiệu lực của token |
| used_at | timestamp with time zone | NULL | Thời điểm token đã được sử dụng (NULL nếu chưa dùng) |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm tạo token |

### 2.4.2. Schema content_svc — Quản lý Đồ thị Tri thức SE, Học liệu và Phòng Lab

Schema content_svc thuộc quyền sở hữu của dịch vụ nội dung (content_svc_user), đóng vai trò nguồn dữ liệu chuẩn duy nhất (Single Source of Truth) cho cấu trúc đồ thị tiên quyết DAG 5 cụm kỹ nghệ phần mềm, bài học Playbook, bộ câu hỏi 5 tầng, rubric chấm điểm và bài thực hành Lab cô lập.

Bảng 2.13: Đặc tả bảng content_svc.domains

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| slug | varchar(64) | PK, UNIQUE, NOT NULL | Mã định danh duy nhất của lĩnh vực hoặc đồ thị mục tiêu (khóa chính) |
| title | varchar(128) | NOT NULL | Tên hiển thị của lĩnh vực kỹ nghệ phần mềm |
| description | text | NOT NULL | Mô tả tổng quan mục tiêu và phạm vi kiến thức |
| is_published | boolean | NOT NULL | Cờ xuất bản cho phép học viên truy cập |
| graph_version | integer | NOT NULL | Số phiên bản cấu trúc đồ thị DAG (tăng khi thêm/sửa nút hoặc cạnh tiên quyết) |
| created_at | timestamp with time zone | NOT NULL | Thời điểm tạo bản ghi lĩnh vực |
| lifecycle_status | varchar(24) | NOT NULL, DEFAULT 'published' | Trạng thái vòng đời biên tập trong CMS (draft, published, archived) |
| content_version | integer | NOT NULL, DEFAULT 1 | Số phiên bản học liệu (tăng khi cập nhật Playbook, câu hỏi hoặc Lab) |

Bảng 2.14: Đặc tả bảng content_svc.se_goal_blueprints

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| slug | varchar(64) | PK, UNIQUE, NOT NULL | Mã định danh duy nhất của gói mục tiêu nghề nghiệp (khóa chính) |
| title | varchar(128) | NOT NULL | Tiêu đề lộ trình mục tiêu (ví dụ Lộ trình SE Thích ứng Toàn diện) |
| description | text | NOT NULL, DEFAULT '' | Mô tả định hướng nghề nghiệp của gói mục tiêu |
| target_role | varchar(64) | NOT NULL, DEFAULT 'Software Engineer' | Vai trò kỹ sư phần mềm mục tiêu (ví dụ Software Engineer) |
| primary_domain_slug | varchar(64) | NOT NULL, DEFAULT 'backend' | Tham chiếu logic tới lĩnh vực chủ đạo trong content_svc.domains |
| goal_nodes_json | jsonb | NOT NULL, DEFAULT '[]' | Danh sách các mã khái niệm đích mặc định dưới dạng JSONB |
| default_weekly_minutes | integer | NOT NULL, DEFAULT 180 | Thời lượng học khuyến nghị mỗi tuần (mặc định 180 phút) |
| is_published | boolean | NOT NULL, DEFAULT true | Cờ cho phép gợi ý gói mục tiêu trong bước Khám phá ban đầu |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm khởi tạo gói mục tiêu |
| path_mode | varchar(32) | NOT NULL, DEFAULT 'focused_domain' | Chế độ điều phối đồ thị (focused_domain theo cụm hoặc se_adaptive đa cụm) |

Bảng 2.15: Đặc tả bảng content_svc.domain_concept_map

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| domain_slug | varchar(64) | PK (kép), FOREIGN KEY (domain_slug) REFERENCES domains(slug) ON DELETE CASCADE, NOT NULL | Phần khóa chính kép và khóa ngoại tham chiếu content_svc.domains(slug) |
| concept_slug | varchar(64) | PK (kép), INDEX, NOT NULL | Phần khóa chính kép định danh duy nhất khái niệm trong đồ thị |
| node_idx | integer | NOT NULL | Chỉ số thứ tự nguyên của nút dùng ánh xạ sang tensor đầu vào (0..N−1) cho GNN-PPO |
| title | varchar(128) | NOT NULL | Tên hiển thị của khái niệm chuyên môn |
| tier | integer | CHECK (tier >= 1 AND tier <= 4), NOT NULL | Bậc độ khó học thuật (1 đến 4, ràng buộc CHECK) |
| is_shared | boolean | NOT NULL | Cờ đánh dấu khái niệm thuộc Trục lõi dùng chung (Core Spine, tự đồng bộ tiến độ chéo) |
| prerequisites_json | jsonb | NOT NULL | Mảng các mã concept_slug tiên quyết bắt buộc trước khi mở khóa |
| lesson_markdown | text | NOT NULL | Nội dung bài học Playbook 5 khối định dạng Markdown |
| sdlc_cluster | varchar(32) | NOT NULL, DEFAULT 'backend' | Tên cụm chuyên môn SDLC (core, backend, frontend, devops, data_engineering, testing_qa) |
| lifecycle_status | varchar(24) | NOT NULL, DEFAULT 'published' | Trạng thái kiểm duyệt nội dung khái niệm trong 2-Space CMS |
| diagram_dsl_json | jsonb | NULL | Đặc tả JSON cho sơ đồ kiến trúc tương tác trình diễn theo bước |
| implicit_review_weights_json | jsonb | NOT NULL, DEFAULT '{}' | Bản đồ trọng số ôn tập ngầm Ebbinghaus truyền về nút tiên quyết khi học viên vượt qua |

Bảng 2.16: Đặc tả bảng content_svc.depth_questions

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của câu hỏi đánh giá |
| concept_slug | varchar(64) | INDEX, NOT NULL | Tham chiếu logic tới khái niệm chứa câu hỏi |
| depth_tier | integer | CHECK (depth_tier >= 1 AND depth_tier <= 5), NOT NULL | Cấp độ sâu nhận thức theo thang 5 tầng (1 đến 5, ràng buộc CHECK) |
| task_type | varchar(32) | NOT NULL | Dạng nhiệm vụ (multiple_choice cho Tầng 1–2 hoặc open_rubric cho Tầng 3–5) |
| prompt | text | NOT NULL | Đề bài hoặc tình huống đặt ra cho học viên |
| options_json | jsonb | NULL | Danh sách phương án lựa chọn JSONB cho câu hỏi trắc nghiệm |
| correct_option_key | varchar(1) | NULL | Ký tự khóa đáp án đúng (chỉ sử dụng phía máy chủ, không lộ khi thi) |
| is_placement_eligible | boolean | NOT NULL | Cờ cho phép tuyển chọn câu hỏi vào bài kiểm tra xếp lớp ban đầu |
| is_active | boolean | NOT NULL, DEFAULT true | Cờ kích hoạt câu hỏi trong ngân hàng đề hiện hành |
| version | integer | NOT NULL, DEFAULT 1 | Phiên bản câu hỏi phục vụ theo dõi lịch sử chỉnh sửa |
| display_order | integer | NOT NULL, DEFAULT 0 | Thứ tự ưu tiên hiển thị trong cùng tầng |
| question_role | varchar(24) | NOT NULL, DEFAULT 'depth_probe' | Vai trò câu hỏi (quick_check sau Playbook, placement xếp lớp hoặc depth_probe) |

Bảng 2.17: Đặc tả bảng content_svc.grading_rubrics

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của bộ tiêu chí chấm điểm |
| question_id | uuid | FOREIGN KEY (question_id) REFERENCES depth_questions(id) ON DELETE CASCADE, UNIQUE, NOT NULL | Khóa ngoại duy nhất (1:1) tham chiếu content_svc.depth_questions(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE) |
| criteria_json | jsonb | NOT NULL | Danh sách tiêu chí đánh giá gồm trọng số, từ khóa và mô tả yêu cầu chuyên môn |
| reference_explanation | text | NOT NULL | Lời giải tham chiếu và nhận xét sư phạm chuẩn cho chuyên gia |

Bảng 2.18: Đặc tả bảng content_svc.code_challenges

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của bài thực hành Lab |
| concept_slug | varchar(64) | INDEX, Partial UNIQUE WHERE (is_active IS TRUE), NOT NULL | Tham chiếu logic tới khái niệm sở hữu Lab (chỉ tối đa 1 bản ghi active qua Partial Index) |
| title | varchar(128) | NOT NULL | Tiêu đề bài thực hành kỹ thuật |
| language | varchar(16) | NOT NULL | Ngôn ngữ thực thi của Lab (python hoặc sql) |
| prompt | text | NOT NULL | Mô tả yêu cầu bài toán hoặc ngữ cảnh sự cố/mã lỗi cần xử lý |
| buggy_starter_code | text | NOT NULL | Mã nguồn khởi đầu có lỗi cài sẵn cho học viên sửa |
| solution_code | text | NOT NULL | Mã lời giải tham chiếu phục vụ kiểm thử biên soạn |
| test_cases_json | jsonb | NOT NULL | Tập kiểm thử công khai và kiểm thử ẩn JSONB dùng chấm tự động |
| timeout_ms | integer | NOT NULL | Giới hạn thời gian thực thi Sandbox cô lập (mili-giây, tối đa 3000 ms) |
| memory_limit_mb | integer | NOT NULL | Giới hạn bộ nhớ RAM tối đa cho tiến trình Sandbox (MB) |
| setup_sql | text | NULL | Tập lệnh SQL khởi tạo bảng/dữ liệu tạm thời cho các bài Lab cơ sở dữ liệu |
| is_active | boolean | Partial UNIQUE WHERE (is_active IS TRUE), NOT NULL, DEFAULT true | Cờ đánh dấu phiên bản Lab đang được phục vụ chính thức |
| version | integer | NOT NULL, DEFAULT 1 | Số phiên bản bài Lab |
| display_order | integer | NOT NULL, DEFAULT 0 | Thứ tự hiển thị bài Lab |
| lab_type | varchar(32) | NOT NULL, DEFAULT 'pr_audit' | Phân loại hình thức Lab (mặc định tầng CSDL là pr_audit; dữ liệu học liệu hiện dùng code_fix, pr_review và incident_triage) |
| lab_config_json | jsonb | NOT NULL, DEFAULT '{}' | Cấu hình bổ sung theo loại Lab (diff Pull Request, nhật ký sự cố/chỉ số) |

### 2.4.3. Schema assess_svc — Quản lý Tiến độ, Đánh giá Năng lực và Suy giảm Trí nhớ

Schema assess_svc do dịch vụ đánh giá vận hành (assess_svc_user), lưu trữ lộ trình mục tiêu cá nhân, trạng thái năng lực theo từng cặp học viên – khái niệm cùng tham số đường cong quên Ebbinghaus, phiên đào sâu 5 tầng, lịch sử nộp bài và thông báo học viên.

Bảng 2.19: Đặc tả bảng assess_svc.user_learning_paths

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của lộ trình học tập |
| user_id | uuid | UNIQUE (user_id, domain_slug), INDEX, Partial UNIQUE WHERE ((status)::text = 'active'::text), NOT NULL | Tham chiếu logic tới auth_svc.users(id) (chỉ tối đa 1 lộ trình active/user) |
| domain_slug | varchar(64) | UNIQUE (user_id, domain_slug), NOT NULL, DEFAULT 'backend' | Tham chiếu logic tới lĩnh vực theo học trong content_svc.domains |
| goal_blueprint_slug | varchar(64) | NULL | Tham chiếu logic tới gói mục tiêu nghề nghiệp đã chọn |
| goal_type | varchar(24) | NOT NULL, DEFAULT 'full_domain' | Kiểu mục tiêu (full_domain toàn đồ thị hoặc target_concept chọn đích) |
| target_concept_slugs_json | jsonb | NOT NULL, DEFAULT '[]' | Mảng mã các khái niệm đích do học viên tùy chọn |
| weekly_minutes | integer | NOT NULL, DEFAULT 180 | Quỹ thời gian học cam kết mỗi tuần của học viên (phút) |
| active_graph_version | integer | NOT NULL, DEFAULT 1 | Phiên bản đồ thị DAG đang gắn với lộ trình này |
| status | varchar(24) | Partial UNIQUE WHERE ((status)::text = 'active'::text), NOT NULL, DEFAULT 'active' | Trạng thái lộ trình (active hoặc paused/archived) |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm tạo lộ trình học |
| updated_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm cập nhật lộ trình gần nhất |
| path_mode | varchar(32) | NOT NULL, DEFAULT 'focused_domain' | Chế độ lộ trình (focused_domain hoặc se_adaptive) |

Bảng 2.20: Đặc tả bảng assess_svc.user_node_competency

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| user_id | uuid | PK (kép), NOT NULL | Phần khóa chính kép định danh học viên |
| concept_slug | varchar(64) | PK (kép), INDEX, NOT NULL | Phần khóa chính kép định danh khái niệm |
| depth_level_norm | double precision | CHECK (depth_level_norm >= 0.0 AND depth_level_norm <= 1.0), NOT NULL | Mức hiểu chuẩn hóa hiện tại trong đoạn [0,0; 1,0] (ràng buộc CHECK) |
| peak_depth_level_norm | double precision | NOT NULL | Mức hiểu đỉnh từng đạt được cao nhất ở khái niệm này |
| depth_label | varchar(64) | NOT NULL | Nhãn mô tả cấp độ làm chủ (ví dụ Unexplored, Placement Cleared, Lab Mastered) |
| confidence | double precision | NOT NULL | Độ tự tin ước lượng năng lực trong [0,0; 1,0] |
| stability_s | double precision | NOT NULL | Tham số độ bền trí nhớ S (tính theo ngày) trong đường cong quên Ebbinghaus |
| last_practiced_at | timestamp with time zone | NULL | Mốc thời gian thực hành gần nhất làm gốc tính Δt cho R(t) |
| code_practice_score | double precision | NOT NULL | Điểm thực hành Engineering Lab cao nhất đã đạt [0,0; 1,0] |
| updated_at | timestamp with time zone | NOT NULL | Thời điểm cập nhật bản ghi năng lực gần nhất |
| playbook_completed_at | timestamp with time zone | NULL | Mốc thời gian hoàn thành Playbook và bài kiểm tra nhanh ≥ 80% |
| effective_mastery | double precision | NOT NULL, DEFAULT 0.0 | Mức làm chủ hiệu dụng tích hợp độ sâu và lưu giữ: depth_level_norm × R(t) |
| uncertainty | double precision | NOT NULL, DEFAULT 1.0 | Chỉ số độ bất định tri thức (giảm dần khi có thêm bằng chứng đánh giá) |
| fail_streak | integer | NOT NULL, DEFAULT 0 | Số lần thất bại liên tiếp tại khái niệm hiện tại |
| hint_usage_rate | double precision | NOT NULL, DEFAULT 0.0 | Tỷ lệ sử dụng gợi ý trung bình trượt lũy thừa (EMA) |
| avg_latency_ms | integer | NOT NULL, DEFAULT 0 | Độ trễ trả lời trung bình EMA của học viên (mili-giây) |
| placement_cleared | boolean | NOT NULL, DEFAULT false | Cờ xác nhận đã vượt qua xếp lớp: cho phép mở khóa nút con nhưng giữ trần depth ≤ 0,50 |
| highest_verified_tier | integer | CHECK (highest_verified_tier >= 0 AND highest_verified_tier <= 5), NOT NULL, DEFAULT 0 | Cấp độ sâu cao nhất đã xác thực thực sự qua đánh giá (0..5, mở Lab khi bằng 5) |
| review_snoozed_until | timestamp with time zone | NULL | Mốc thời gian tạm hoãn nhắc ôn Ebbinghaus (hiệu lực 24 giờ kể từ lúc nhấn Snooze) |

Bảng 2.21: Đặc tả bảng assess_svc.assessment_sessions

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của phiên đánh giá |
| user_id | uuid | INDEX, NOT NULL | Tham chiếu logic tới người học đang làm bài |
| domain_slug | varchar(64) | NOT NULL | Tham chiếu logic tới lĩnh vực đang đánh giá |
| concept_slug | varchar(64) | NULL | Mã khái niệm đang đào sâu (NULL nếu là phiên xếp lớp toàn miền) |
| session_mode | varchar(32) | NOT NULL | Chế độ phiên (placement xếp lớp hoặc deep_probe đào sâu 5 tầng) |
| status | varchar(32) | NOT NULL | Trạng thái phiên (active, completed, needs_remediation) |
| current_depth_tier | integer | NOT NULL | Tầng câu hỏi hiện tại đang hỏi trong phiên (1..5) |
| consecutive_fails_at_tier | integer | NOT NULL | Bộ đếm số lượt trả lời thiếu tiêu chí liên tiếp ở tầng hiện tại (ngưỡng 3 lần) |
| highest_passed_tier | integer | NOT NULL | Tầng cao nhất đã vượt qua trong phiên |
| steps_completed | integer | NOT NULL | Tổng số bước đánh giá đã hoàn tất trong phiên |
| state_json | jsonb | NOT NULL | Trạng thái chi tiết phiên dưới dạng JSONB (danh sách câu hỏi, tiêu chí rubric tích lũy) |
| created_at | timestamp with time zone | NOT NULL | Thời điểm bắt đầu phiên đánh giá |
| updated_at | timestamp with time zone | NOT NULL | Thời điểm cập nhật phiên gần nhất |

Bảng 2.22: Đặc tả bảng assess_svc.attempt_records

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của lượt nộp bài |
| user_id | uuid | UNIQUE (user_id, submission_id), INDEX, NOT NULL | Tham chiếu logic tới học viên nộp bài |
| submission_id | uuid | UNIQUE (user_id, submission_id), NOT NULL | Mã định danh chống gửi trùng lặp từ client (duy nhất theo cặp user_id, submission_id) |
| session_id | uuid | NULL | Tham chiếu logic tới assess_svc.assessment_sessions(id) nếu nằm trong phiên |
| concept_slug | varchar(64) | NOT NULL | Mã khái niệm của lượt làm bài |
| attempt_type | varchar(32) | NOT NULL | Loại lượt đánh giá (placement, deep_probe, code_lab, quick_check, spaced_review) |
| question_or_challenge_id | uuid | NOT NULL | UUID của câu hỏi hoặc bài Lab được nộp |
| step_score | double precision | NOT NULL | Điểm số chuẩn hóa của lượt làm bài trong [0,0; 1,0] |
| passed | boolean | NOT NULL | Kết quả đạt hay chưa đạt của lượt làm bài |
| grader_source | varchar(32) | NOT NULL | Nguồn chấm điểm (deterministic_mcq, playbook_completion, llm_rubric, llm_rubric_cached, deterministic_fallback, isolated_sandbox) |
| response_json | jsonb | NOT NULL | Chi tiết bài làm, đáp án và phản hồi giải thích từ trình chấm |
| created_at | timestamp with time zone | NOT NULL | Thời điểm ghi nhận lượt nộp bài |
| latency_ms | integer | NOT NULL, DEFAULT 0 | Thời gian học viên suy nghĩ và hoàn tất câu trả lời (mili-giây) |
| hint_count | integer | NOT NULL, DEFAULT 0 | Số lượt yêu cầu gợi ý Socratic trong câu hỏi hiện tại |
| runs_to_pass | integer | NOT NULL, DEFAULT 0 | Số lần chạy thử /run trong Sandbox trước khi nộp bài Lab thành công |
| content_version | integer | NOT NULL, DEFAULT 1 | Phiên bản học liệu tại thời điểm làm bài |
| zpd_feedback | varchar(24) | NULL | Cảm nhận độ khó do học viên phản hồi (too_easy, just_right hoặc too_hard) |

Bảng 2.23: Đặc tả bảng assess_svc.learner_discovery_profiles

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| user_id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của học viên (khóa chính, quan hệ 1:1 với người học) |
| interest_tracks_json | jsonb | NOT NULL, DEFAULT '[]' | Danh sách mảng chuyên ngành quan tâm (backend, frontend, devops...) |
| experience_level | varchar(32) | NOT NULL, DEFAULT 'beginner' | Trình độ nền tảng tự khai báo (beginner, fresher, junior_plus) |
| weekly_minutes | integer | NOT NULL, DEFAULT 240 | Số phút dự kiến học mỗi tuần |
| cluster_scores_json | jsonb | NOT NULL, DEFAULT '{}' | Điểm năng lực ước lượng ban đầu theo 5 cụm kỹ nghệ phần mềm |
| recommended_blueprints_json | jsonb | NOT NULL, DEFAULT '[]' | Danh sách gói mục tiêu được bộ Fit Advisor gợi ý |
| answered_question_ids_json | jsonb | NOT NULL, DEFAULT '[]' | Danh sách câu hỏi chẩn đoán ban đầu đã trả lời |
| skipped | boolean | NOT NULL, DEFAULT false | Cờ đánh dấu học viên bỏ qua khảo sát và dùng cấu hình mặc định |
| completed_at | timestamp with time zone | NULL | Thời điểm hoàn tất Onboarding Discovery |
| updated_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm cập nhật hồ sơ khám phá |

Bảng 2.24: Đặc tả bảng assess_svc.user_notifications

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của thông báo học viên |
| user_id | uuid | NOT NULL | Tham chiếu logic tới học viên nhận thông báo |
| category | varchar(32) | NOT NULL | Nhóm thông báo (nhắc ôn Ebbinghaus, mở khóa Lab, gợi ý Remediation...) |
| severity | varchar(16) | NOT NULL, DEFAULT 'info' | Mức độ ưu tiên hiển thị (info, warning, urgent) |
| title | varchar(160) | NOT NULL | Tiêu đề ngắn của thông báo |
| body | text | NOT NULL | Nội dung giải thích chi tiết lý do và hướng dẫn hành động |
| action_url | varchar(256) | NULL | Đường dẫn điều hướng trực tiếp khi người học bấm vào thông báo |
| dedupe_key | varchar(128) | NULL | Khóa chống sinh trùng lặp thông báo cùng loại trong khoảng thời gian ngắn |
| is_read | boolean | NOT NULL, DEFAULT false | Trạng thái đã đọc của người học |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm tạo thông báo |

### 2.4.4. Schema rec_ai_svc — Quản lý Mô hình GNN-PPO, Online RL và Giám sát Hệ thống

Schema rec_ai_svc thuộc quyền quản trị của dịch vụ khuyến nghị AI (rec_ai_svc_user), quản lý vòng đời kho trọng số kiểm định mã băm, kết quả đánh giá an toàn trực tuyến, nhật ký khuyến nghị phục vụ suy luận hành vi (behavior_prob), bộ đệm kinh nghiệm huấn luyện lại và nhật ký sử dụng LLM cùng cảnh báo vận hành Back-Office.

Bảng 2.25: Đặc tả bảng rec_ai_svc.model_registry

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của phiên bản mô hình RL (khóa chính) |
| version_tag | varchar(64) | UNIQUE, NOT NULL | Tên nhãn phiên bản duy nhất (nhãn bản gốc huấn luyện offline hoặc nhãn phiên bản Online RL theo dấu thời gian) |
| checkpoint_path | varchar(255) | NOT NULL | Đường dẫn tương đối tới tệp nén trọng số .zip trong vùng lưu trữ cho phép |
| checkpoint_sha256 | varchar(64) | NOT NULL | Mã băm SHA-256 kiểm tra toàn vẹn tệp trọng số trước khi nạp bộ nhớ |
| kl_divergence | double precision | NOT NULL | Độ phân kỳ KL đo giữa chính sách ứng viên mới và chính sách đang chạy |
| gate_verdict | varchar(16) | NOT NULL | Kết quả cổng kiểm định an toàn (PASSED hoặc BLOCKED) |
| is_active | boolean | Partial UNIQUE WHERE (is_active IS TRUE), NOT NULL | Cờ kích hoạt mô hình đang phục vụ thực tế (Partial Unique Index bảo đảm tối đa 1) |
| eval_metrics_json | jsonb | NOT NULL | Các chỉ số đánh giá (phần thưởng trung bình, tỷ lệ vi phạm, lý do chặn) dưới dạng JSONB |
| created_at | timestamp with time zone | NOT NULL | Thời điểm đăng ký mô hình vào kho |
| activated_at | timestamp with time zone | NULL | Thời điểm kích hoạt mô hình làm chính sách phục vụ chính |
| num_layers | integer | NOT NULL, DEFAULT 3 | Số lớp truyền thông điệp GNN của mô hình (mặc định 3 lớp) |
| retrain_recommended | boolean | NOT NULL, DEFAULT false | Cờ đề xuất quản trị viên cập nhật micro-batch khi bộ đệm đủ mẫu sạch mới |
| training_history_json | jsonb | NOT NULL, DEFAULT '{}' | Lịch sử đường cong huấn luyện theo từng mốc bước (reward, Critic R², entropy, KL) |
| benchmark_4tier_json | jsonb | NOT NULL, DEFAULT '{}' | Báo cáo đối sánh chuẩn 4 nhóm thuật toán kèm kết quả 8 cổng cứng |
| sanity_checks_json | jsonb | NOT NULL, DEFAULT '{}' | Kết quả 5 kịch bản kiểm chứng tính hợp lý sư phạm (Sanity Checks) gần nhất |

Bảng 2.26: Đặc tả bảng rec_ai_svc.online_eval_runs

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của lượt chạy kiểm định trực tuyến |
| candidate_model_id | uuid | FOREIGN KEY (candidate_model_id) REFERENCES model_registry(id) ON DELETE CASCADE, INDEX, NOT NULL | Khóa ngoại tham chiếu rec_ai_svc.model_registry(id), tự động xóa bản ghi liên quan khi xóa bản ghi cha (ON DELETE CASCADE) |
| gate_verdict | varchar(16) | NOT NULL | Phán quyết cổng an toàn (PASSED hoặc BLOCKED) |
| invalid_action_rate_unmasked | double precision | NOT NULL | Tỷ lệ chọn hành động bất hợp lệ khi tắt lớp che trên 200 kịch bản |
| masked_violation_rate | double precision | NOT NULL | Tỷ lệ vi phạm khi bật lớp che Policy Guardrail (bắt buộc bằng 0,0) |
| mean_reward_ratio_vs_prod | double precision | NOT NULL | Tỷ lệ phần thưởng trung bình của ứng viên so với bản hiện hành (ngưỡng ≥ 0,98) |
| created_at | timestamp with time zone | NOT NULL | Thời điểm chạy kiểm định |

Bảng 2.27: Đặc tả bảng rec_ai_svc.recommendation_logs

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của nhật ký khuyến nghị |
| user_id | uuid | INDEX, NOT NULL | Tham chiếu logic tới học viên nhận gợi ý |
| state_version | integer | NOT NULL, DEFAULT 1 | Phiên bản trạng thái người học tại thời điểm suy luận |
| policy_source | varchar(32) | NOT NULL | Nguồn chính sách ra quyết định (gnn_ppo, gnn_ppo_masked hoặc fallback_rule) |
| state_source | varchar(32) | NOT NULL | Nguồn đọc đặc trưng đầu vào (redis_cache, postgres_cache_warm hoặc postgres_fallback) |
| guardrail_applied | boolean | NOT NULL | Cờ đánh dấu lớp rào chắn đã can thiệp chỉnh sửa hành động thô hay không |
| checkpoint_sha256 | varchar(64) | NULL | Mã băm SHA-256 của mô hình phục vụ tại thời điểm sinh gợi ý |
| created_at | timestamp with time zone | NOT NULL | Thời điểm sinh khuyến nghị |
| domain_slug | varchar(64) | NOT NULL, DEFAULT 'backend' | Mã lĩnh vực đang được khuyến nghị |
| recommended_concept_slug | varchar(64) | NULL | Mã khái niệm được đề xuất (NULL nếu lộ trình đã hoàn tất) |
| recommended_mode | varchar(32) | NULL | Chế độ học được đề xuất (Learn_New, Deep_Probe, Code_Practice hoặc Spaced_Review) |
| graph_version | integer | NOT NULL, DEFAULT 1 | Phiên bản đồ thị DAG tại thời điểm suy luận |
| unmasked_valid | boolean | NOT NULL, DEFAULT true | Cờ cho biết lựa chọn thô của mô hình có hợp lệ trước lớp che hay không |
| predicted_value_v | double precision | NOT NULL, DEFAULT 0.0 | Giá trị trạng thái V(G) dự báo bởi nhánh Critic |
| behavior_prob | double precision | NOT NULL, DEFAULT 1.0 | Xác suất chọn hành động theo chính sách hành vi dùng hiệu chỉnh tỷ lệ Importance Sampling |
| outcome_status | varchar(24) | NOT NULL, DEFAULT 'pending' | Trạng thái đối soát hành vi người học (pending, followed hoặc overridden) |
| resolved_at | timestamp with time zone | NULL | Thời điểm đối soát xong với sự kiện CompetencyUpdatedEvent |

Bảng 2.28: Đặc tả bảng rec_ai_svc.rl_experience_buffer

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của mẫu chuyển tiếp (transition) |
| event_id | uuid | UNIQUE, NOT NULL | Mã sự kiện duy nhất bảo đảm mỗi sự kiện chỉ được nạp đúng một lần vào bộ đệm |
| user_id | uuid | INDEX, NOT NULL | Tham chiếu logic tới học viên phát sinh tương tác |
| domain_slug | varchar(64) | NOT NULL | Mã lĩnh vực của bước học |
| concept_slug | varchar(64) | NOT NULL | Mã khái niệm thực tế học viên đã thực hiện |
| action_mode | varchar(32) | NOT NULL | Chế độ học thực tế (Learn_New, Deep_Probe, Code_Practice hoặc Spaced_Review) |
| reward | double precision | NOT NULL | Phần thưởng đa mục tiêu thực tế tính tại thời điểm cập nhật năng lực |
| obs_before_json | jsonb | NOT NULL | Ảnh chụp quan sát đồ thị trạng thái trước hành động (14 đặc trưng/nút) |
| obs_after_json | jsonb | NOT NULL | Ảnh chụp quan sát đồ thị trạng thái sau hành động |
| created_at | timestamp with time zone | NOT NULL | Thời điểm nạp mẫu vào bộ đệm kinh nghiệm |
| graph_version | integer | NOT NULL, DEFAULT 1 | Phiên bản đồ thị giúp lọc lô dữ liệu đồng nhất khi huấn luyện Online RL |
| content_version | integer | NOT NULL, DEFAULT 1 | Phiên bản nội dung giúp lọc đồng nhất ngưỡng câu hỏi và Lab |
| behavior_prob | double precision | NOT NULL, DEFAULT 1.0 | Xác suất hành vi ghi nhận từ quá trình đối soát recommendation_logs |
| goal_mastered | boolean | NOT NULL, DEFAULT false | Cờ đánh dấu bước học này hoàn tất mục tiêu lộ trình của học viên |
| cohort_type | varchar(16) | NOT NULL, DEFAULT 'standard' | Phân nhóm người dùng (loại trừ demo, qa_internal và legacy_archive khi đếm mẫu huấn luyện) |
| node_order_json | jsonb | NOT NULL, DEFAULT '[]' | Danh sách thứ tự concept_slug bảo đảm khớp đúng hàng ma trận đầu vào GNN |
| adj_snapshot_json | jsonb | NOT NULL, DEFAULT '{}' | Ảnh chụp cạnh tiên quyết đồ thị tại thời điểm phát sinh mẫu |
| has_lab_mask_json | jsonb | NOT NULL, DEFAULT '[]' | Mảng cờ Boolean đánh dấu những khái niệm nào có bài thực hành Lab |

Bảng 2.29: Đặc tả bảng rec_ai_svc.llm_usage_logs

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của nhật ký gọi cổng LLM |
| caller_feature | varchar(48) | NOT NULL | Tính năng gọi cổng (semantic_rubric_grader, engineering_lab_review, expert_copilot, admin_llm_ping) |
| model_name | varchar(64) | NOT NULL, DEFAULT 'deterministic' | Tên mô hình ngôn ngữ lớn được cấu hình hoặc deterministic khi dự phòng |
| status | varchar(24) | NOT NULL, DEFAULT 'fallback' | Trạng thái thực thi (llm_ok, fallback, timeout, quota_exceeded, circuit_open) |
| latency_ms | integer | NOT NULL, DEFAULT 0 | Thời gian phản hồi yêu cầu tính bằng mili-giây |
| tokens_total | integer | NOT NULL, DEFAULT 0 | Tổng số token tiêu thụ của yêu cầu dùng kiểm soát hạn mức ngày |
| error_summary | varchar(240) | NULL | Tóm tắt lỗi ngắn đã làm sạch không lộ khóa bí mật hoặc nội dung câu hỏi (tối đa 240 ký tự) |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm ghi nhật ký |

Bảng 2.30: Đặc tả bảng rec_ai_svc.backoffice_notifications

| Tên trường | Kiểu dữ liệu | Ràng buộc | Mô tả |
| :--- | :--- | :--- | :--- |
| id | uuid | PK, UNIQUE, NOT NULL | Định danh duy nhất UUID của thông báo vận hành Back-Office |
| dedupe_key | varchar(160) | UNIQUE, NULL | Khóa chống trùng lặp cảnh báo (duy nhất) |
| category | varchar(32) | NOT NULL | Phân loại cảnh báo (học liệu chưa sẵn sàng, đệm Online RL đầy, mạch ngắt LLM...) |
| severity | varchar(16) | NOT NULL, DEFAULT 'warning' | Mức độ nghiêm trọng (info, warning, critical) |
| title | varchar(200) | NOT NULL | Tiêu đề cảnh báo hiển thị trong chuông thông báo Back-Office |
| message | text | NOT NULL | Thông điệp mô tả tình huống và khuyến nghị hành động khắc phục |
| target_role | varchar(16) | NOT NULL, DEFAULT 'all' | Đối tượng nhân sự nhận thông báo (expert, admin hoặc all) |
| target_view | varchar(48) | NOT NULL | Màn hình chức năng đích khi nhân sự bấm xử lý cảnh báo |
| target_tab | varchar(32) | NULL | Thẻ con (tab) cụ thể trong màn hình đích |
| domain_slug | varchar(64) | NULL | Mã lĩnh vực liên quan tới cảnh báo (nếu có) |
| concept_slug | varchar(64) | NULL | Mã khái niệm liên quan tới cảnh báo (nếu có) |
| action_url | varchar(256) | NULL | Đường dẫn điều hướng trực tiếp trong cổng quản trị |
| read_at | timestamp with time zone | NULL | Thời điểm nhân sự đánh dấu đã đọc |
| dismissed_at | timestamp with time zone | NULL | Thời điểm nhân sự ẩn tạm cảnh báo |
| resolved_at | timestamp with time zone | NULL | Thời điểm sự cố gốc đã được hệ thống xác nhận giải quyết xong |
| created_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm phát sinh cảnh báo |
| updated_at | timestamp with time zone | NOT NULL, DEFAULT now() | Thời điểm cập nhật trạng thái cảnh báo gần nhất |

### 2.4.5. Tổng hợp 10 bảng hạ tầng, đồng bộ sự kiện và quản lý phiên bản schema (migration)

Bên cạnh 21 bảng nghiệp vụ đặc tả từ Bảng 2.10 đến Bảng 2.30, cơ sở dữ liệu PostgreSQL 16 còn duy trì 10 bảng hạ tầng nhằm bảo đảm tính nhất quán giao dịch (mẫu Transactional Outbox và chống xử lý trùng sự kiện Idempotent Consumer) cùng khả năng kiểm chứng cô lập khi khởi chạy tự động qua job db-migrate-seed (khớp hoàn toàn tổng số 31 bảng thực tế). Bảng 2.31 liệt kê đầy đủ cấu trúc cột và vai trò vận hành của cả 10 bảng này.

Bảng 2.31: Tổng hợp 10 bảng hạ tầng, đồng bộ sự kiện và quản lý phiên bản schema trên PostgreSQL 16

| Schema | Tên bảng | Cấu trúc cột và kiểu dữ liệu | Vai trò và cơ chế vận hành |
| :--- | :--- | :--- | :--- |
| content_svc | outbox_events | id (uuid); event_id (uuid); event_type (varchar(64)); stream_name (varchar(64)); payload_json (jsonb); published_at (timestamp with time zone); created_at (timestamp with time zone) | Hàng đợi giao dịch xuất bản DomainEvents khi nội dung hoặc đồ thị thay đổi. Quét bởi OutboxRelay dùng SELECT FOR UPDATE SKIP LOCKED với Partial Index trên published_at IS NULL (minh họa tại cột C, Hình 2.26). |
| assess_svc | outbox_events | id (uuid); event_id (uuid); event_type (varchar(64)); stream_name (varchar(64)); payload_json (jsonb); published_at (timestamp with time zone); created_at (timestamp with time zone) | Hàng đợi giao dịch xuất bản CompetencyUpdatedEvent kèm phần thưởng và ảnh chụp trạng thái trong cùng giao dịch ACID với cập nhật năng lực, ngăn mất sự kiện khi mạng Redis gián đoạn (Hình 2.26). |
| assess_svc | consumed_events | event_id (uuid); consumer_group (varchar(64)); consumed_at (timestamp with time zone) | Bảng chống xử lý trùng sự kiện theo khóa kép (event_id, consumer_group) cho nhóm dịch vụ nhận phía đánh giá, ngăn xử lý trùng lặp các thông điệp XAUTOCLAIM hoặc gửi lại từ Redis Streams. |
| rec_ai_svc | consumed_events | event_id (uuid); consumer_group (varchar(64)); consumed_at (timestamp with time zone) | Bảng chống xử lý trùng sự kiện theo khóa kép (event_id, consumer_group) cho dịch vụ AI khuyến nghị, bảo đảm mỗi sự kiện chỉ được ghi đúng một lần khi nạp mẫu CompetencyUpdatedEvent vào rl_experience_buffer (Hình 2.26). |
| auth_svc | alembic_version | version_num (varchar(32)) | Lưu định danh phiên bản migration Alembic mới nhất đã áp dụng thành công bởi tiến trình khởi tạo db-migrate-seed (Hình 2.25). |
| auth_svc | schema_migrations | version (varchar(64)); applied_at (timestamp with time zone) | Nhật ký lịch sử 18 bước nâng cấp schema tuần tự (tương ứng chuỗi Alembic 0001 đến 0008) kèm dấu thời gian applied_at bảo đảm chạy lặp lại nhiều lần không gây lỗi hay tạo trùng bảng (idempotent) khi khởi động lại cụm container. |
| auth_svc | service_marker | service_name (varchar(64)); created_at (timestamp with time zone) | Bảng đánh dấu sở hữu riêng của từng schema (4 bảng giống nhau tại 4 schema), dùng kiểm thử biên quyền truy cập giữa 4 vai trò PostgreSQL khi khởi tạo hạ tầng (Hình 2.24 và 2.25). |
| content_svc | service_marker | service_name (varchar(64)); created_at (timestamp with time zone) | Bảng đánh dấu sở hữu riêng của từng schema (4 bảng giống nhau tại 4 schema), dùng kiểm thử biên quyền truy cập giữa 4 vai trò PostgreSQL khi khởi tạo hạ tầng (Hình 2.24 và 2.25). |
| assess_svc | service_marker | service_name (varchar(64)); created_at (timestamp with time zone) | Bảng đánh dấu sở hữu riêng của từng schema (4 bảng giống nhau tại 4 schema), dùng kiểm thử biên quyền truy cập giữa 4 vai trò PostgreSQL khi khởi tạo hạ tầng (Hình 2.24 và 2.25). |
| rec_ai_svc | service_marker | service_name (varchar(64)); created_at (timestamp with time zone) | Bảng đánh dấu sở hữu riêng của từng schema (4 bảng giống nhau tại 4 schema), dùng kiểm thử biên quyền truy cập giữa 4 vai trò PostgreSQL khi khởi tạo hạ tầng (Hình 2.24 và 2.25). |

Cơ chế luồng dữ liệu chạy qua nhóm bảng hạ tầng được đồng bộ chặt chẽ với kiến trúc ở Hình 2.25 và Hình 2.26: khi cụm container khởi chạy, dịch vụ khởi tạo một lần db-migrate-seed kiểm tra alembic_version và schema_migrations để cập nhật cấu trúc toàn bộ 31 bảng và khởi tạo 4 bảng đánh dấu service_marker. Trong quá trình vận hành, mỗi khi dịch vụ đánh giá ghi nhận lượt nộp bài của học viên, bản ghi attempt_records, user_node_competency và assess_svc.outbox_events được chốt đồng thời trong một giao dịch; tiến trình chuyển tiếp OutboxRelay đẩy sự kiện sang Redis Streams rồi gán mốc published_at; phía nhận assess_svc.consumed_events và rec_ai_svc.consumed_events ghi khóa (event_id, consumer_group) để bảo đảm không một sự kiện học tập nào bị ghi trùng vào bộ đệm rl_experience_buffer hoặc xóa nhầm bộ nhớ đệm Feature Store.

## 2.5. Thiết kế Module AI và Thuật toán lõi (GNN-PPO và Ebbinghaus)

Bài toán khuyến nghị lộ trình học tập cá nhân hóa trong Plumora là bài toán ra quyết định tuần tự trên không gian đồ thị có hướng không chu trình (DAG), nơi trạng thái năng lực của từng khái niệm vừa phụ thuộc vào cấu trúc tiên quyết, vừa suy giảm liên tục theo thời gian dựa trên đường cong quên Ebbinghaus, đồng thời chịu tác động của độ mệt mỏi nhận thức (ZPD Fatigue) trong từng phiên học. Để giải quyết trọn vẹn các ràng buộc này, hệ thống kết hợp mạng nơ-ron đồ thị Actor-Critic hoạt động độc lập với số lượng nút N của đồ thị học theo thuật toán PPO có lớp che (Directed Residual-Gating GNN-PPO), mô hình suy giảm trí nhớ Ebbinghaus đa tầng rào chắn sư phạm, đường ống suy luận CPU thuần NumPy không phụ thuộc PyTorch lúc phục vụ, và vòng lặp học trực tuyến an toàn (Safe Micro-Batch Online RL).

### 2.5.1. Dữ liệu huấn luyện và Môi trường mô phỏng (MultiDomainStudentSimulatorEnv)

Do dữ liệu tương tác quy mô lớn trên người học thật chưa có sẵn ở giai đoạn khởi tạo đồ án, tác nhân Học tăng cường được huấn luyện và kiểm định chuẩn hóa trên môi trường mô phỏng hành vi người học đa miền MultiDomainStudentSimulatorEnv xây dựng tương thích chuẩn Gymnasium. Kho dữ liệu đồ thị đầu vào xuất phát từ nguồn dữ liệu chuẩn duy nhất hợp nhất master_se_dag.json đã băm kiểm chứng toàn vẹn (DAG SHA-256) gồm 33 khái niệm Kỹ nghệ phần mềm cốt lõi chia thành 6 khái niệm Trục lõi dùng chung (Core Spine) và 5 cụm chuyên sâu chiếu thành các đồ thị miền riêng biệt (Backend: 12 nút, Frontend: 10 nút, DevOps: 9 nút, Kỹ thuật dữ liệu: 8 nút, Kiểm thử QA: 8 nút), cộng thêm một đồ thị đánh giá Zero-Shot tách rời hoàn toàn gồm 10 khái niệm về An toàn Đám mây (heldout_cloud_security_10) bị cấm xuất hiện trong tập huấn luyện.

Tại mỗi tập mô phỏng (episode), môi trường khởi tạo một hồ sơ người học ẩn (Hidden Persona) mô phỏng tính đa dạng năng lực ngoài thực tế thông qua năm đại lượng tiềm ẩn:

1. Vector năng khiếu theo cụm alpha_vec gồm 5 giá trị thuộc năm cụm chuyên môn được hoán vị ngẫu nhiên ở mỗi tập (cụm mạnh nhất nằm trong [0,78; 0,92], cụm thứ hai trong [0,55; 0,65], ba cụm còn lại trong [0,22; 0,40]), kết hợp năng khiếu nền alpha_scalar ∈ [0,42; 0,78].
2. Hệ số tốc độ quên Ebbinghaus riêng biệt lambda_forget ∈ [0,80; 1,25].
3. Năng lực thực hành lập trình beta_code ∈ [0,35; 0,82].
4. Hệ số gánh nặng nhận thức khi mở đồng thời nhiều nút dang dở gamma_load ∈ [0,04; 0,08].
5. Độ ức chế tích lũy ẩn frustration ∈ [0,0; 1,0), dẫn đến trạng thái bỏ cuộc (dropped_out = True) khi chạm ngưỡng 1,0 do thất bại lặp lại hoặc quá tải vùng phát triển gần (ZPD Overload).

**Nguyên tắc Zero-Leakage:** Tất cả các tham số ẩn nêu trên chỉ được môi trường mô phỏng dùng để sinh xác suất vượt qua bước học và diễn biến ức chế bên trong. Vector quan sát cấp cho mạng GNN-PPO (cả khi huấn luyện lẫn khi phục vụ thực tế trên hệ thống thật) tuyệt đối chỉ chứa 14 đặc trưng có thể quan sát được từ lịch sử làm bài và cấu trúc đồ thị, loại bỏ hoàn toàn nguy cơ rò rỉ nhãn hoặc dựa vào tín hiệu giả không tồn tại ở người học thật.

**Không gian trạng thái đồ thị:** Ở mỗi bước t, trạng thái của học viên trên một đồ thị gồm N khái niệm được biểu diễn dưới dạng bộ ba tensor G_t = (X_t, A_in, A_out), trong đó X_t ∈ [0, 1]^(N × 14) là ma trận đặc trưng nút và A_in, A_out ∈ [0, 1]^(N × N) là hai ma trận kề có hướng đã chuẩn hóa theo bậc hàng D⁻¹A lần lượt cho chiều tiên quyết đổ vào (prereq → node) và chiều phụ thuộc đi ra (node → dependent). Bảng 2.32 đặc tả chi tiết toàn bộ 14 chiều đặc trưng nút đồng nhất bit-với-bit giữa môi trường mô phỏng và dịch vụ phục vụ thực tế.

Bảng 2.32: Đặc tả vector trạng thái 14 chiều Zero-Leakage trên mỗi nút khái niệm (NodeFeatureIdx 0..13)

| Chỉ số | Tên đặc trưng | Miền giá trị | Công thức và ý nghĩa sư phạm |
| :---: | :--- | :---: | :--- |
| 0 | DEPTH_NORM | [0,0; 1,0] | Mức độ hiểu chuẩn hóa hiện tại của khái niệm (0,25 sau Playbook; 0,50 sau xếp lớp hoặc T1–T2; 0,75 khi đạt T5; 1,00 khi qua Lab) |
| 1 | CONFIDENCE | [0,0; 1,0] | Độ tự tin ước lượng từ kết quả đánh giá và phản hồi ZPD |
| 2 | RETENTION | [10⁻⁶; 1,0] | Độ bền lưu giữ trí nhớ Ebbinghaus R(t) = exp(−Δt/S) (bằng 1,0 nếu DEPTH_NORM < 0,50) |
| 3 | IS_ELIGIBLE | {0; 1} | Bằng 1 nếu mọi nút tiên quyết trực tiếp có DEPTH_NORM ≥ 0,75 hoặc placement_cleared = True với mức ≥ 0,50 |
| 4 | NEEDS_REVIEW | {0; 1} | Bằng 1 khi đồng thời thỏa DEPTH_NORM ≥ 0,50 và RETENTION < 0,60 |
| 5 | TIER_DIFFICULTY | [0,25; 1,0] | Độ khó học thuật chuẩn hóa bằng tier / 4, với tier ∈ {1, 2, 3, 4} |
| 6 | CODE_SCORE | [0,0; 1,0] | Điểm thực hành Engineering Lab cao nhất đã đạt |
| 7 | IS_GOAL_PATH | {0; 1} | Cờ đánh dấu nút nằm trên đường đi mục tiêu, tính bằng thuật toán duyệt ngược BFS từ các nút đích |
| 8 | IS_SHARED_CORE | {0; 1} | Bằng 1 nếu khái niệm thuộc 6 nút Trục lõi dùng chung (Core Spine) |
| 9 | FAIL_STREAK_NORM | [0,0; 1,0] | Tín hiệu chuỗi thất bại cục bộ tại nút, chuẩn hóa bằng min(1,0; fail_streak / 3) |
| 10 | HINT_LATENCY_FRICTION | [0,0; 1,0] | Ma sát nhận thức cục bộ từ tỷ lệ xin gợi ý và độ trễ: 0,6 × hint_rate + 0,4 × min(1,0; avg_latency_ms / 60000) |
| 11 | HAS_LAB_FLAG | {0; 1} | Bằng 1 nếu khái niệm có bài thực hành Engineering Lab bắt buộc ở Tầng 5 |
| 12 | CLUSTER_PASS_RATE | [0,0; 1,0] | Tỷ lệ vượt qua quan sát được của cụm chuyên môn, làm mượt Laplace với giá trị khởi điểm trung tính 0,50: (số_đạt + 1) / (tổng_lượt + 2) |
| 13 | SESSION_FATIGUE_SIGNAL | [0,0; 1,0] | Độ mệt mỏi phiên học tức thời tính trên cửa sổ trượt 4 lượt làm bài gần nhất: (số_lượt_trượt_gần_nhất) / 4 |

**Không gian hành động 2 chiều và động lực chuyển trạng thái:** Ở mỗi bước, chính sách chọn đồng thời một cặp rời rạc a_t = (v, m) trong không gian N × 4 hành động khả dĩ, với v ∈ {0, ..., N−1} là chỉ số khái niệm mục tiêu và m ∈ {0, 1, 2, 3} là chế độ sư phạm tương ứng. Nhờ cách phân rã theo từng nút đồ thị, kích thước không gian hành động tự động co giãn theo N thực tế mà không cố định cứng kích thước đồ thị. Bảng 2.33 tổng hợp đặc tả 4 chế độ học tập, điều kiện mở khóa hợp lệ, chi phí nhận thức và tác động chuyển trạng thái.

Bảng 2.33: Đặc tả không gian hành động 4 chế độ học tập và điều kiện hợp lệ tuần tự

| Mã | Tên chế độ | Chi phí nhận thức c_cog(m) | Điều kiện DEPTH / RETENTION hợp lệ | Tác động chính lên trạng thái sau khi đạt (passed) |
| :---: | :--- | :---: | :--- | :--- |
| 0 | Learn_New | 0,15 | Đủ tiên quyết và DEPTH < 0,50 | Đưa DEPTH lên 0,25 hoặc 0,50 (nếu đã ≥ 0,25 hoặc điểm ≥ 0,80); tăng CONFIDENCE lên 0,65–0,75 |
| 1 | Deep_Probe | 0,30 | Đủ tiên quyết và DEPTH ∈ [0,25; 0,75), hoặc ∈ [0,75; 1,0) nếu không có Lab | Nâng DEPTH lên 0,60 / 0,75 / 1,00; kích hoạt hồi phục ngầm tiên quyết (Implicit DAG Review); cập nhật độ bền S |
| 2 | Code_Practice | 0,35 | Đủ tiên quyết, có Lab, DEPTH ∈ [0,75; 1,0) và CODE_SCORE < 1,0 | Cập nhật CODE_SCORE = 1,0, nâng DEPTH lên 1,00 (Mastered), cộng +0,08 vào điểm cập nhật độ bền S và hồi phục tiên quyết |
| 3 | Spaced_Review | 0,10 | Đủ tiên quyết, DEPTH ≥ 0,50 và thỏa vùng ôn tập Ebbinghaus | Đặt lại Δt = 0 (RETENTION = 1,0), xóa sạch cửa sổ mệt mỏi phiên (recent_outcomes) và gia tăng độ bền S |

Khi học viên vượt qua một bài Deep_Probe hoặc Code_Practice ở khái niệm con, cơ chế ôn tập ngầm theo đồ thị (Implicit DAG Review) giúp kìm hãm đà quên cho các khái niệm tiên quyết có liên hệ chặt: trong môi trường mô phỏng thời gian trôi của tiên quyết được rút ngắn theo hệ số 0,65 (Δt_p ← 0,65 × Δt_p), còn trên hệ thống thực tế dịch vụ đánh giá kéo gần mốc thời gian ôn cuối và tăng nhẹ độ bền S theo trọng số mặc định w = 0,35. Ngược lại, trong suốt mỗi bước học tập của mô phỏng, mọi khái niệm khác đang ở mức DEPTH ≥ 0,50 đều bị cộng thêm thời gian trôi bước Δt_step = 0,25 ngày. Nếu học viên liên tiếp gặp thất bại tại nút khó bậc Tier ≥ 3 khi đang mệt mỏi (SESSION_FATIGUE_SIGNAL ≥ 0,50), bộ mô phỏng ghi nhận sự kiện quá tải ZPD Overload, làm chỉ số ức chế tăng mạnh Δf = 0,11 + 0,02 × max(0, tier − 1) + 0,34; nếu chạm 1,0 tập mô phỏng kết thúc với trạng thái bỏ cuộc (dropped_out).

**Hàm thưởng Đa mục tiêu (MultiObjectiveRewardCalculator):** Thay vì chỉ thưởng ở cuối khóa dẫn đến tình trạng phần thưởng thưa (Sparse Reward — chỉ có thưởng ở cuối lộ trình), Plumora sử dụng chung một lớp tính phần thưởng duy nhất cho cả môi trường mô phỏng huấn luyện lẫn dịch vụ tiêu thụ sự kiện thực tế vào bộ đệm rl_experience_buffer:

  R_t = −0,35 + s_branch × (5,0 × Δd⁺ + 2,5 × Δc⁺ + 2,0 × u(R_b) × ΔR⁺) + R_fit − c_cog(m) − P_overload + B_goal + P_drop

Trong đó các thành phần được xác định tường minh như sau:
- Chi phí bước cố định (−0,35) thúc đẩy lộ trình tinh gọn, tránh kéo dài số bước thừa.
- Hệ số nhánh mục tiêu s_branch = 1,0 nếu nút v nằm trên đường mục tiêu (IS_GOAL_PATH = 1) và chỉ còn 0,1 nếu học chệch nhánh mục tiêu.
- Phần thưởng tiến bộ hiểu sâu Δd⁺ = max(0; depth_after − depth_before) với trọng số 5,0 và tiến bộ thực hành Lab Δc⁺ = max(0; code_after − code_before) với trọng số 2,5.
- Phần thưởng phục hồi trí nhớ chủ động chỉ kích hoạt khi bước ôn tập đạt yêu cầu trên khái niệm có retention trước đó R_b < 0,72: trọng số bằng 2,0 × u(R_b) × max(0; R_after − R_b), với hệ số khẩn cấp u(R_b) = 1,5 khi R_b < 0,60 và bằng 0,25 khi 0,60 ≤ R_b < 0,72.
- Phần thưởng phù hợp năng khiếu đa cụm R_fit (chỉ kích hoạt trên nhánh thích ứng đa cụm): gồm 2,4 × (cluster_pass_rate − 0,50) khi học đúng cụm có năng lực tốt trên nhánh mục tiêu, cộng 4,0 × max(−3,75; 3,0 + 12,0 × diff) tại bước chính thức cam kết chuyển sang cụm chuyên sâu.
- Chi phí nhận thức c_cog(m) ∈ {0,15; 0,30; 0,35; 0,10} và phạt quá tải P_overload bằng 1,2 khi kích hoạt ZPD Overload hoặc bằng 0,4 khi thất bại với fail_streak_before ≥ 2 ở các chế độ không phải Spaced_Review.
- Thưởng/phạt kết thúc: +25,0 khi hoàn thành toàn bộ mục tiêu lộ trình (B_goal), và −15,0 nếu học viên bỏ cuộc vì quá tải (P_drop). Ngoài ra, hai hình phạt trực tiếp được áp dụng nếu chính sách không bật lớp che gửi hành động bất hợp lệ: −5,0 cho lỗi vi phạm điều kiện tiên quyết hoặc chỉ số đệm ngoài đồ thị, và −3,0 cho hành động dư thừa sai pha học tập.

**Cơ chế xử lý khởi đầu khi chưa có dữ liệu người học (Cold-Start):** Với người học hoàn toàn mới chưa có lịch sử làm bài trên hệ thống, Plumora kết hợp ba tầng khởi tạo: (1) Giai đoạn Onboarding Discovery 2 nhánh (chọn thẳng 1 trong 6 mục tiêu hoặc trò chuyện thích ứng cùng trợ lý Plumi gồm 4 câu hỏi lựa chọn đơn; nhánh người mới gợi ý nhanh Top 3, nhánh fresher hoặc junior_plus làm thêm 5 câu trắc nghiệm nhanh) giúp gợi ý mục tiêu phù hợp qua Fit Advisor và thăm dò năng lực ban đầu; (2) Bài kiểm tra xếp lớp thích ứng Adaptive Placement cho phép người học đã có nền tảng vượt qua sớm khái niệm cơ sở với trạng thái placement_cleared (mở khóa nút con nhưng giữ trần DEPTH = 0,50 để vẫn kiểm chứng tự luận và Lab); và (3) Bộ ước lượng cụm dùng làm mượt Laplace (pass + 1) / (total + 2) khởi điểm đúng bằng giá trị khởi điểm trung tính 0,50 nhằm loại bỏ hoàn toàn thiên lệch khi số lượt thử bằng không.

---

### 2.5.2. Cơ sở Thuật toán, Kiến trúc Mạng GNN-PPO và Mô hình Trí nhớ Ebbinghaus

#### 2.5.2.1. Kiến trúc Directed 3-Layer Residual-Gating GNN Actor-Critic

Để học trên đồ thị tiên quyết có hướng và suy luận sang cả đồ thị chưa từng gặp (Zero-Shot Transfer) với độ dài đỉnh N bất kỳ, kiến trúc mạng nơ-ron GnnActorCritic được xây dựng độc lập giữa nhánh Chính sách (Actor) và nhánh Giá trị (Critic), tránh hiện tượng nhiễu gradient hàm giá trị làm phá vỡ biểu diễn không gian chính sách (như thường thấy ở thiết kế dùng chung phần thân Encoder):

1. **Lớp ánh xạ đầu vào (Input Projection):** Biến đổi từng vector đặc trưng nút x_v ∈ ℝ¹⁴ sang không gian ẩn chiều H = 64 bằng phép biến đổi tuyến tính khởi tạo trực giao (gain = √2) qua hàm kích hoạt GELU: h_v^(0) = GELU(W_in x_v + b_in).
2. **Ba lớp truyền thông điệp có hướng với cổng residual (Directed Residual-Gating Layer):** Kế thừa cơ chế truyền thông điệp đồ thị của mạng tích chập đồ thị GCN [17] và mở rộng cho đồ thị có hướng, tại mỗi lớp l ∈ {1, 2, 3}, biểu diễn của từng nút tổng hợp đồng thời trạng thái bản thân, luồng tri thức từ các nút tiên quyết (A_in) và nhu cầu phụ thuộc từ các nút con kế tiếp (A_out):
   - M^(l) = H^(l−1) W_self^(l) + (A_in H^(l−1)) W_prereq^(l) + (A_out H^(l−1)) W_dep^(l) + b_self^(l)
   - H^(l) = LayerNorm( H^(l−1) + σ(g^(l)) ⊙ GELU(M^(l)) )
   Trong đó g^(l) ∈ ℝ⁶⁴ là vector cổng điều tiết residual học được (khởi tạo 0 để σ(0) = 0,5 giúp gradient lan truyền ổn định qua 3 tầng độ sâu đồ thị) và ⊙ là phép nhân theo từng phần tử. Việc tách hai ma trận trọng số W_prereq và W_dep cho phép mạng phân biệt rạch ròi vai trò "nút cần học trước" với "nút đang chờ mở khóa ở tầng sau".
3. **Đầu ra nhánh Actor (độc lập số lượng nút N):** Ghép biểu diễn cục bộ của nút v sau lớp thứ 3 với vector ngữ cảnh toàn đồ thị qua phép gộp trung bình g_mean = (1/N) ∑ h_i^(3), thu được vector 128 chiều [h_v^(3) ‖ g_mean], sau đó đưa qua mạng MLP 128 → 64 (GELU) → 4 logits tương ứng 4 chế độ học tại mỗi nút (tổng đầu ra N × 4 logits). Nhờ dùng phép gộp trung bình và tính toán đồng nhất trên từng đỉnh, cấu trúc Actor có số tham số cố định bất kể đồ thị có 8, 10, 12 hay 33 nút.
4. **Nhánh Critic độc lập 3 lớp:** Sử dụng riêng một bộ mã hóa đồ thị 3 lớp Directed GNN (critic_input_proj và critic_layers 0..2) tách biệt hoàn toàn khỏi tham số Actor, áp dụng chiến lược gộp kép nhạy quy mô đồ thị: g_critic = [Mean(H_c^(3)) ‖ Sum(H_c^(3)) / 10] ∈ ℝ¹²⁸, rồi đưa qua khối MLP 128 → 64 (GELU) → 1 để dự báo giá trị thực V(G) ước lượng lợi ích tích lũy. Việc kết hợp Mean và Sum/10 giúp Critic ước lượng chính xác tổng phần thưởng kỳ vọng còn lại dù đồ thị nhỏ (10 nút) hay lớn (33 nút).

Kiểm tra trực tiếp trên tệp trọng số đã xuất cho thấy toàn bộ mạng GnnActorCritic có đúng 94.021 tham số phân bố trong 54 tensor (47.108 tham số ở nhánh Actor và 46.913 tham số ở nhánh Critic), dung lượng gói lưu trữ nén kèm siêu dữ liệu chỉ khoảng 707 KB, đủ nhỏ gọn để lưu trữ phiên bản và suy luận tức thời trên CPU.

#### 2.5.2.2. Thuật toán Decoupled Maskable Clipped PPO, GAE và Curriculum

Trong mỗi chu kỳ thu thập rollout (rollout_steps = 2048 bước), môi trường luân phiên theo lịch cân bằng giữa 5 cụm chuyên sâu đơn lẻ và đồ thị tổng hợp đa cụm se_adaptive (tỷ lệ 1 : 1 : 1 : 1 : 1 : 3 để bảo đảm chính sách học vững bài toán liên cụm phức tạp nhất). Giá trị lợi thế tổng quát GAE (Generalized Advantage Estimation) [16] được tính ngược theo từng quỹ đạo với γ = 0,99 và λ = 0,95:

  δ_t = r_t + γ (1 − term_t) V(s_(t+1)) − V(s_t)
  A_t = δ_t + (γ λ) (1 − term_t) A_(t+1)

Trên phân phối xác suất đã áp lớp che mặt nạ hợp lệ M_t [19] (gán −10⁹ vào các cặp hành động vi phạm trước hàm softmax), nhánh Actor được tối ưu tách biệt bằng hàm mục tiêu PPO có giới hạn tỷ số (Clipped PPO) [15] kết hợp thành phần điều chuẩn entropy và hàm phạt NLL (Validity Negative Log-Likelihood) rèn cho chính sách thô tự nhận diện vùng hợp lệ ngay cả khi tắt mặt nạ:

  L_Actor(θ) = −E[ min( r_t(θ) Â_t, clip(r_t(θ), 1 − ε, 1 + ε) Â_t ) ] − c_ent H(π_θ(· ; s_t, M_t)) + c_val L_validity
  L_validity = −E[ log( ∑_((v,m): M_t[v,m]=1) softmax(z_θ(s_t))_(v,m) ) ]

Trong quá trình huấn luyện 350.000 bước trên mỗi hạt giống ngẫu nhiên (seeds 101, 202, 303), hệ thống áp dụng lộ trình giảng dạy 3 giai đoạn (Curriculum Learning): giai đoạn đầu (< 20% ngân sách) luyện mục tiêu độ khó Tier 2–3 và gieo sẵn tiến độ Trục lõi (xác suất 0,80); giai đoạn giữa (20%–45%) nâng mục tiêu lên Tier 3–4 (xác suất gieo Trục lõi 0,50); và giai đoạn cuối (45%–100%) mở toàn bộ phân phối thực tế. Riêng 15% bước cuối cùng (progress ≥ 85%), nhánh Actor được khóa lại từ bản trọng số xác thực tốt nhất để chỉ hiệu chỉnh nhánh Critic qua 6 chu kỳ mỗi rollout (thay vì 5 chu kỳ), giúp độ chính xác giải thích phương sai Critic R² hội tụ ổn định ở mức rất cao (≥ 0,90) phục vụ suy luận và ước lượng lợi thế chính xác. Bảng 2.34 tổng hợp toàn bộ siêu tham số huấn luyện chuẩn của GNN-PPO.

Bảng 2.34: Siêu tham số huấn luyện Decoupled Maskable GNN-PPO

| Siêu tham số | Giá trị cấu hình | Vai trò kiểm soát hội tụ |
| :--- | :--- | :--- |
| Hạt giống huấn luyện | 101, 202, 303 (chọn bản tốt nhất theo điểm kiểm định seed 999) | Đánh giá độ ổn định đa hạt giống |
| Tổng bước mỗi hạt giống | 350.000 bước (tối thiểu bắt buộc theo Cổng 1) | Đủ hội tụ đồng thời 5 cụm và đồ thị 33 nút |
| Kích thước Rollout / Minibatch | 2.048 bước / 256 mẫu | Cân bằng phương sai gradient đa miền |
| Số vòng lặp huấn luyện (epochs) PPO / Critic | Actor: 4 epochs (tắt ở 15% cuối); Critic: 5 → 6 epochs (8 chunks) | Tách biệt tiến độ tối ưu Actor và Critic |
| Hệ số chiết khấu γ / GAE λ | γ = 0,99; λ = 0,95 | Định giá chuỗi hoàn thành lộ trình dài hạn |
| Ngưỡng giới hạn ε (clip range) / Giới hạn KL | ε = 0,20; target_kl = 0,02 (dừng epoch nếu KL > 0,03) | Ngăn cập nhật chính sách thay đổi quá đột ngột làm mất ổn định |
| Tốc độ học Actor / Critic | Actor: 5×10⁻⁴ → 5×10⁻⁵ (10⁻⁵ cuối); Critic: 1,5×10⁻³ → 10⁻⁴ | Hội tụ mượt ở giai đoạn cuối |
| Hệ số Entropy c_ent | Giảm tuyến tính 0,005 → 0,0008 | Chuyển dần từ khám phá sang khai thác |
| Hệ số Validity Loss c_val | Giảm tuyến tính 0,70 → 0,20 | Rèn chính sách thô tránh hành động bất hợp lệ |
| Giới hạn chuẩn gradient (Gradient Clipping) | 0,5 trên cả hai bộ tối ưu Adam (eps = 10⁻⁵) | Chống bùng nổ gradient qua 3 lớp GNN |

#### 2.5.2.3. Mô hình Trí nhớ Ebbinghaus và 4 Lớp Rào chắn Sư phạm (PolicyGuardrailStrategy)

Hệ thống mô hình hóa sự suy giảm khả năng ghi nhớ của từng cặp (học viên, khái niệm) bằng đường cong quên mũ Ebbinghaus [5] qua lớp dùng chung EbbinghausMemoryModel (nhất quán tuyệt đối giữa rl và backend):

  R(t) = clip( exp(−Δt / S), 10⁻⁶, 1,0 )

Trong đó Δt là số ngày trôi qua kể từ lần thực hành gần nhất (last_practiced_at), được quy định không suy giảm khi khái niệm mới dừng ở mức nền tảng (DEPTH_NORM < 0,50). Độ bền ban đầu S_0 = 3,0 ngày và bị giới hạn trong [1,5; 60,0] ngày. Sau mỗi lần đánh giá sâu, Lab hoặc ôn tập giãn cách đạt điểm s ∈ [0, 1], độ bền S được cập nhật theo hai chiều khác nhau khi đạt và khi trượt: nếu đạt (s ≥ 0,75 hoặc qua kiểm thử), S_mới = min(60,0; S_cũ × (1 + 0,8 × s)); ngược lại nếu trượt, S_mới = max(1,5; 0,7 × S_cũ). Thời điểm đến hạn cảnh báo ôn tập (tại mốc R(t) = 0,60) được tính trực tiếp theo công thức thành mốc thời gian lưu trữ tức thời: Δt_đến_hạn = −S × ln(0,60).

Để bảo đảm an toàn sư phạm tuyệt đối (0% khuyến nghị vi phạm tiên quyết), mọi quyết định từ mạng GNN-PPO trước khi trả về học viên đều phải đi qua lớp PolicyGuardrailStrategy gồm 4 tầng kiểm soát tuần tự:

1. **Rào chắn Suy giảm Nghiêm trọng (Critical-Decay Guard):** Nếu tồn tại khái niệm thuộc mục tiêu lộ trình có DEPTH ≥ 0,50 nhưng độ lưu giữ tụt sâu R(t) < 0,45, rào chắn lập tức ép ưu tiên Spaced_Review vào khái niệm có R(t) thấp nhất. Ngược lại trong vùng chủ động 0,45 ≤ R(t) < 0,72 (hoặc < 0,96 nếu học viên đang mệt mỏi), GNN-PPO được tự do cân nhắc giữa ôn tập sớm hoặc học tiếp.
2. **Rào chắn Xác nhận Hoàn thành Mục tiêu (Goal-Retention Completion Seal):** Ngay cả khi toàn bộ các nút mục tiêu đã đạt DEPTH = 1,00, hệ thống chỉ công nhận hoàn tất trọn vẹn nếu mọi nút mục tiêu giữ được R(t) ≥ 0,65; nếu có nút bị rơi dưới ngưỡng này, chính sách ép ôn tập phục hồi trước khi đóng lộ trình.
3. **Mặt nạ Hành động Tuần tự và Tạm hoãn 24 giờ (Action Masking & Snooze):** Cưỡng chế khóa học nhảy cóc (chặn Deep_Probe nếu DEPTH < 0,25, chặn Code_Practice nếu DEPTH < 0,75 hoặc chưa xác thực Tầng 5, chặn Learn_New nếu DEPTH ≥ 0,50). Khi học viên chủ động chọn Hoãn ôn tập 24 giờ trên một khái niệm, hàm build_snooze_masked_observation tạm thời xóa cờ NEEDS_REVIEW và nâng ảo mức lưu giữ R_eff ≥ 0,72 trên bản sao quan sát suy luận trong 24 giờ, nhờ đó gợi ý hành động học thay thế mà vẫn giữ nguyên dấu thời gian thực trong cơ sở dữ liệu.
4. **Rào chắn Chống quá tải Mệt mỏi (ZPD Fatigue Safety Guard) [4]:** Khi SESSION_FATIGUE_SIGNAL ≥ 0,50 (từ 2 lượt thất bại trong 4 lượt gần nhất), lớp che tự động vô hiệu hóa Learn_New, Deep_Probe và Code_Practice đối với các nút khó bậc Tier ≥ 3 (TIER_DIFFICULTY ≥ 0,74) nếu vẫn còn hành động ôn tập hoặc bài nhẹ hơn khả dụng.

#### 2.5.2.4. Cơ sở lựa chọn thuật toán và kiến trúc chấm bài lai

Bảng 2.35 tóm tắt so sánh lý do lựa chọn GNN-PPO so với các phương án tiếp cận khác trong bài toán đồ thị tri thức động.

Bảng 2.35: Đối sánh lý do lựa chọn thuật toán GNN-PPO với các phương pháp thay thế

| Phương pháp | Khả năng tận dụng cấu trúc DAG | Khả năng chuyển giao Zero-Shot sang đồ thị mới | Xử lý trạng thái liên tục & dài hạn | Đánh giá mức độ phù hợp với Plumora |
| :--- | :--- | :--- | :--- | :--- |
| Luật cố định (Heuristic B1, B3) | Chỉ xét điều kiện trực tiếp (tier, depth) | Áp dụng được nhưng cứng nhắc theo quy tắc viết sẵn | Không học được sự đánh đổi giữa mệt mỏi, quên và chuyển cụm | Phù hợp làm chính sách dự phòng khi thiếu tệp trọng số, không tối ưu cá nhân hóa |
| Học sâu bảng phẳng DQN-MLP [18] | Mất toàn bộ cấu trúc cạnh đồ thị do ép toàn bộ đồ thị thành một vector phẳng cố định | Thất bại (phụ thuộc cố định kích thước đệm 560 chiều và vị trí nút) | Nhạy cảm với không gian hành động 160 chiều rời rạc khi nhiều nút bị che | Khó mở rộng khi thêm khái niệm mới trong CMS và tỷ lệ hành động thô thừa cao |
| Tối ưu chính sách bảng phẳng PPO-MLP | Không có truyền thông điệp qua cạnh tiên quyết | Không tổng quát hóa được sang cấu trúc đồ thị held-out 10 nút mới | Ổn định hơn DQN nhưng vẫn chịu hạn chế kích thước đầu vào cố định | Phù hợp làm mô hình đối chứng (baseline), không đáp ứng đồ thị động |
| Mạng đồ thị Actor-Critic GNN-PPO (Đã chọn) | Truyền thông điệp 2 chiều có hướng qua A_in và A_out ở 3 lớp | Tổng quát hóa tự nhiên cho N bất kỳ nhờ trọng số dùng chung theo đỉnh và Mean/Sum Pooling | Tách riêng Encoder Actor và Critic, kết hợp GAE và 4 lớp rào chắn sư phạm | Phù hợp nhất: đáp ứng bài toán cá nhân hóa đa cụm, Zero-Shot và suy luận CPU nhanh |

Song song với lõi khuyến nghị RL, các tác vụ xử lý ngôn ngữ tự nhiên (chấm tự luận Rubric Tầng 3–5, trợ lý Socratic AI Tutor và AI Authoring Copilot trong CMS) đi qua cổng gọi LLM tập trung SharedLlmGatewayAdapter. Bộ chuyển đổi này áp đặt thời gian chờ riêng theo tác vụ (15,0 giây cho chấm tự luận và 45,0 giây cho AI Authoring Copilot), bộ nhớ đệm Redis 24 giờ cho các câu trả lời tự luận đã chấm, cơ chế tự ngắt mạch đồng bộ trên Redis nghỉ 60 giây sau 3 lỗi liên tiếp (Circuit Breaker) và hạn mức ngày (mặc định cục bộ 500 yêu cầu hoặc 250.000 token/ngày; trên môi trường thử nghiệm Google Cloud khóa chặt 150 yêu cầu hoặc 100.000 token/ngày để kiểm soát chi phí). Ngoài ra, bộ lọc Pre-Gate chỉ chặn bài rác hoặc sao chép đề và không bỏ qua mô hình ngôn ngữ lớn khi câu trả lời đã đạt điểm từ khóa cao. Khi các dịch vụ tách biệt (assess_svc hoặc content_svc) gọi mô hình ngôn ngữ lớn, nhật ký sử dụng được đồng bộ qua cổng nội bộ có xác thực X-Service-Token về rec_ai_svc.llm_usage_logs mà vẫn giữ trọn vẹn quyền tách biệt schema ở tầng cơ sở dữ liệu. Bất kỳ khi nào chưa cấu hình khóa API, vượt hạn mức hay mạch đang ngắt, hệ thống tự động chuyển sang bộ chấm theo quy tắc và từ khóa cố định (DeterministicRubricGrader) hoặc khung gợi ý chuẩn, bảo đảm luồng học của sinh viên không bao giờ bị treo hay báo lỗi máy chủ.

---

### 2.5.3. Quy trình Thực thi Khép kín (Pipeline)

Toàn bộ vòng đời từ huấn luyện ngoại tuyến, phục vụ suy luận thời gian thực không dùng PyTorch đến cập nhật theo lô nhỏ trực tuyến an toàn (Safe Micro-Batch Online RL) được minh họa trên Hình 2.29.

![GNN-PPO Training Serving Online RL Pipeline](../assets/diagrams/fig_2_29_rl_pipeline.png)

Hình 2.29: Quy trình thực thi khép kín — Huấn luyện Offline GNN-PPO, Suy luận Zero-Torch CPU và Safe Online RL

Luồng thực thi gồm ba pha phối hợp chặt chẽ như thể hiện trên Hình 2.29:

1. **Pha 1 — Huấn luyện Offline và Đóng gói Kiểm chứng (PyTorch):** Quy trình train_gnn_ppo trên PyTorch [12] chạy song song 3 hạt giống (101, 202, 303), mỗi hạt giống 350.000 bước trên MultiDomainStudentSimulatorEnv, đồng thời huấn luyện bản đối chứng DQN-MLP, PPO-MLP và GNN 1 lớp (Ablation Study). Sau khi vượt qua đầy đủ 8 cổng kiểm định cứng (tại eval_seed = 2026 trên 500 tập), mô hình tốt nhất được đóng gói vào tệp nén định dạng kép (.zip) chứa đồng thời model_state_dict.pt (PyTorch), weights.npz (mảng float32 thuần NumPy dùng cho sản xuất) và metadata.json (khóa DAG SHA-256, hạt giống, siêu tham số), kèm tệp danh mục (manifest) lưu mã băm SHA-256 kiểm chứng.
2. **Pha 2 — Suy luận Thời gian thực Không PyTorch (Zero-Torch CPU Serving):** Khi học viên yêu cầu khuyến nghị, dịch vụ AI đọc trạng thái năng lực từ Redis Feature Store; nếu thiếu dữ liệu trong bộ nhớ đệm, hệ thống tự động truy vấn bù từ PostgreSQL 16 qua Contract Port để tính độ mệt mỏi phiên và tỷ lệ đạt của cụm ngay tại máy chủ. Tiếp đó, hệ thống dựng ma trận đặc trưng 14 chiều qua GraphObservationBuilder rồi nạp trọng số từ LRUCheckpointProvider (bộ đệm tối đa 4 mô hình, kiểm tra chặt chẽ đường dẫn thư mục hợp lệ và đối chiếu mã băm SHA-256). Lớp NumpyGnnPredictor thực hiện suy luận thuần NumPy (cài đặt chính xác hàm GELU theo hàm sai số erf và LayerNorm với sai số tối đa ≤ 10⁻⁵ so với PyTorch) trong dưới 5 ms trên CPU. Kết quả đi qua PolicyGuardrailStrategy để chọn hành động chính, đồng thời chạy mô phỏng tiếp 3 bước tới (3-Step Rollout) để trả về lộ trình 3 chặng trên giao diện trợ lý Plumi kèm lý do tiếng Việt tự nhiên (PedagogicalRationaleBuilder), và lưu nhật ký gồm predicted_value_v, behavior_prob vào rec_ai_svc.recommendation_logs. Nếu thiếu tệp trọng số hoặc sai lệch mã băm, hệ thống chuyển sang nhánh quy tắc dự phòng fallback_rule (tuyệt đối không gắn nhãn giả là GNN-PPO).
3. **Pha 3 — Cập nhật Theo Lô nhỏ Trực tuyến An toàn (Safe Micro-Batch Online RL):** Phía sau mỗi lượt làm bài, dịch vụ đánh giá xuất bản sự kiện CompetencyUpdatedEvent (chứa phần thưởng thực tế, vector 14 chiều trước/sau hành động, phiên bản đồ thị và phiên bản nội dung) thông qua Transactional Outbox sang Redis Streams. Tiến trình tiêu thụ phía AI đối soát khớp hành vi với recommendation_logs đang chờ (theo dõi tỷ lệ đồng thuận followed và hiệu chỉnh xác suất hành vi behavior_prob dùng Importance Sampling) trước khi nạp vào rl_experience_buffer (đánh dấu các bản ghi dùng thử cohort demo, qa_internal và legacy_archive để loại bỏ khỏi tập huấn luyện). Khi quản trị viên kích hoạt cập nhật theo lô nhỏ trực tuyến (thời gian chờ API tới 90 giây), hệ thống chỉ lấy các mẫu sạch không thuộc nhóm bị loại trừ và đồng nhất cặp phiên bản (graph_version, content_version) mới nhất của từng lĩnh vực. Sau đó, thuật toán PPO tính trực tiếp gradient bằng công thức thuần NumPy chỉ tinh chỉnh hai tầng tuyến tính actor_head và giữ nguyên các lớp truyền thông điệp GNN cùng Critic để bảo vệ biểu diễn đồ thị. Cụ thể, lợi thế một bước Â_t được tính từ Critic đang chạy và chuẩn hóa trong phạm vi [−2, 2]; tỷ số xác suất r_t = min(π_cand / (π_behav + 10⁻⁸); 5,0) được chặn trần tránh bùng nổ gradient; đồng thời gradient mục tiêu cộng trực tiếp số hạng phạt phân kỳ KL với bản gốc:

  ∇_z [ −β_KL × D_KL(π_prod ‖ π_cand) ] = β_KL × (π_prod − π_cand)

Với hệ số β_KL = 0,5, tốc độ học 0,005 qua 4 vòng lặp (epochs), bước cập nhật tham số bị cắt biên ±0,02 và tự động giảm dần bước cập nhật (backtracking theo hệ số 1,0; 0,5; 0,25; 0,125) cho tới khi D_KL ≤ 0,02. Mô hình ứng viên được xuất thành tệp .zip riêng biệt và đi qua Cổng đánh giá an toàn (Safety Evaluation Gate) trên 200 kịch bản giả lập 60 bước đối chiếu trực tiếp với bản đang phục vụ, có truyền đầy đủ 14 đặc trưng bao gồm tín hiệu mệt mỏi SESSION_FATIGUE_SIGNAL qua toàn bộ PolicyGuardrailStrategy (tuy nhiên đây vẫn là lớp kiểm thử hồi quy nhanh theo từng cụm phục vụ vận hành Admin, chưa thay thế cho bộ kiểm định 8 cổng 500 tập đa cụm offline). Nếu vi phạm bất kỳ một trong bốn tiêu chí (KL > 0,02; Unmasked Invalid ≥ 5%; Masked Violation > 0%; tỷ lệ phần thưởng < 0,98), bản ứng viên bị đóng nhãn BLOCKED lưu vào online_eval_runs và không thể kích hoạt. Chỉ khi đạt PASSED, quản trị viên mới có quyền kích hoạt (bảo vệ bằng khóa giao dịch pg_advisory_xact_lock và đồng bộ con trỏ Redis ngay lập tức), đồng thời luôn duy trì nút 1-Click Rollback hoàn tác về bản ổn định trước đó trong dưới 2 giây.

---

### 2.5.4. Phương pháp và Hệ thống Chỉ số Đánh giá Mô hình

Để đánh giá định lượng toàn diện cả chất lượng học được, năng lực tổng quát hóa Zero-Shot, tính an toàn sư phạm lẫn hiệu năng triển khai kỹ thuật, hệ thống áp dụng bộ 11 chỉ số chuẩn hóa mô tả trong Bảng 2.36.

Bảng 2.36: Định nghĩa và công thức hệ thống chỉ số đánh giá mô hình AI và hệ thống

| TT | Tên chỉ số | Công thức định nghĩa | Ngưỡng mục tiêu & Ý nghĩa |
| :---: | :--- | :--- | :--- |
| 1 | Phần thưởng tích lũy trung bình (Cumulative Reward) | J = (1/K) ∑_(k=1..K) ∑_(t=0..T_k−1) r_(k,t) | Càng cao càng tốt; vượt trội chính sách tham lam B3 và PPO-MLP |
| 2 | Tỷ lệ hoàn thành mục tiêu (Completion Rate) | CR = N_mastered / K | Kịch bản Focused ≥ 75%; Kịch bản thích ứng vượt trội heuristic B3 |
| 3 | Tỷ lệ bỏ cuộc (Dropout Rate) | DR = N_dropped / K | Thấp hơn rõ rệt B3 nhờ phòng tránh quá tải ZPD Fatigue |
| 4 | Mức độ phù hợp năng khiếu cụm (Aptitude Alignment) | AAR = N_aligned / K (đúng cụm α_max hoặc chênh ≤ 0,05) | ≥ 65% trên đồ thị 33 nút; chứng minh học nhận diện được thế mạnh |
| 5 | Độ bền lưu giữ Trục lõi (Core Retention Mean) | CR_ret = (1 / (K × n_core)) ∑ R(t)_core | ≥ 0,65; đo hiệu quả duy trì 6 khái niệm Trục lõi theo Ebbinghaus |
| 6 | Tỷ lệ vi phạm thô (Unmasked Invalid Action Rate) | UIR = N_invalid_raw / N_total_steps | < 5% (0,05) trên đồ thị Zero-Shot chưa từng học (Cổng 6 và Online RL) |
| 7 | Tỷ lệ vi phạm khi bật rào chắn (Masked Violation Rate) | MVR = N_invalid_masked / N_total_steps | Bắt buộc bằng 0,00% tuyệt đối trên mọi kịch bản và cổng |
| 8 | Hệ số giải thích phương sai Critic (Critic Explained R²) | R² = 1 − Var(G_t − V(s_t)) / Var(G_t) | ≥ 0,90; khẳng định nhánh Critic ước lượng chính xác lợi tức dài hạn |
| 9 | Sai số chênh lệch đầu ra PyTorch ↔ NumPy (Parity MaxDiff) | MaxDiff = max ‖z_NumPy − z_PyTorch‖_∞ | ≤ 10⁻⁵ trên mọi cỡ đồ thị N ∈ {8, 10, 12, 33} |
| 10 | Độ phân kỳ KL (KL Divergence) | D_KL(π_prod ‖ π_cand) = ∑ π_prod log(π_prod / π_cand) | ≤ 0,02 sau mỗi lần cập nhật Online RL để giữ ổn định hành vi |
| 11 | Độ trễ suy luận & độ trễ p95 (95% yêu cầu nhanh hơn ngưỡng) | T_(0,95) của tập thời gian phản hồi thực tế | Suy luận CPU < 5 ms; 95% yêu cầu API khuyến nghị phản hồi ở mức mili-giây thấp |

Toàn bộ kết quả huấn luyện được khóa chặt bằng **8 Cổng Kiểm Định Cứng (Hard Exit Gates)** tự động chặn phát hành nếu bất kỳ một cổng nào không đạt: (1) Ngân sách 3 hạt giống × ≥ 350.000 bước không dừng sớm; (2) Khớp tuyệt đối 100% mã băm DAG SHA-256 và số chiều 14; (3) Không phát sinh NaN/Inf, Critic R² ≥ 0,90, Entropy nằm trong [0,15; 1,20]; (4) Thắng Heuristic B3 cả tỷ lệ hoàn thành, phần thưởng và giảm bỏ cuộc ở đồ thị hợp nhất 33 nút kèm AAR ≥ 65% và Core Retention ≥ 0,65; (5) Đạt Completion ≥ 75% và thắng B3 trên 5 cụm chuyên sâu; (6) Vượt DQN-MLP và PPO-MLP ở đồ thị Zero-Shot 10 nút với UIR < 5% và MVR = 0%; (7) Vượt qua **5/5 Kịch Bản Kiểm Chứng Tính Hợp Lý Sư Phạm (Sanity Checks)** kiểm chứng trực tiếp phản hồi hợp lý khi quên lâu (+30 ngày tăng xác suất ôn), dịch chuyển theo mục tiêu (L1 > 0,01), khóa Lab khi chưa qua Tầng 5, phản ứng khi mệt mỏi/năng khiếu yếu (L1 > 0,01), và chặn Lab/Playbook trên nút xếp lớp mức 0,50; (8) Đạt Parity ≤ 10⁻⁵ kèm khớp mã băm SHA-256 tệp trọng số.

**Lưu ý về ranh giới minh bạch khoa học:** Tất cả số liệu thực nghiệm trình bày ở Chương 3 về đường cong học tập và tỷ lệ hoàn thành trên K = 500 tập mỗi kịch bản (eval_seed = 2026) là kết quả đo trên môi trường giả lập hành vi học tập MultiDomainStudentSimulatorEnv. Mặc dù bộ mô phỏng được thiết kế nghiêm ngặt theo nguyên tắc Zero-Leakage và đối sánh công bằng cùng điều kiện quan sát với các mô hình nền tảng, kết quả mô phỏng phản ánh hiệu năng thuật toán trong giả định của mô hình người học và không thay thế cho bằng chứng thực nghiệm sư phạm dài hạn trên sinh viên thật ngoài thực tế (được đề xuất là hướng phát triển thử nghiệm có nhóm đối chứng sau đồ án).
