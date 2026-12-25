# CHƯƠNG 1: CƠ SỞ LÝ THUYẾT VÀ PHÂN TÍCH YÊU CẦU

## 1.1. Giới thiệu hệ thống

### 1.1.1. Mục tiêu cụ thể và các vấn đề thực tế giải quyết

Trong đào tạo chuyên ngành Kỹ thuật Phần mềm, quá trình hình thành năng lực nghề nghiệp đòi hỏi người học vừa phải nắm vững các khái niệm nền tảng có quan hệ phụ thuộc chặt chẽ, vừa phải biết vận dụng vào phân tích kiến trúc, đọc hiểu mã nguồn và xử lý sự cố thực tế. Từ thực tiễn khảo sát quy trình tự học và các nền tảng học tập trực tuyến hiện nay, hệ thống **Plumora** được xây dựng nhằm giải quyết đồng bộ năm vấn đề cốt lõi sau:

1. **Giải quyết bài toán định hướng ban đầu và phân loại trình độ chính xác:** Thay vì buộc mọi học viên mới bắt đầu từ con số không hoặc tự chọn bừa chủ đề học, hệ thống cung cấp bước khảo sát định hướng và kiểm tra xếp lớp thích ứng theo cấu trúc đồ thị. Đặc biệt, điểm năng lực khởi tạo từ bài kiểm tra xếp lớp được giới hạn trần ở mức 50% (mức độ Áp dụng cơ bản) nhằm ngăn ngừa tình trạng đoán đúng ngẫu nhiên dẫn tới mở khóa nhảy cóc, đồng thời vẫn mở đường sang các khái niệm tiếp theo trên đồ thị trong khi giữ yêu cầu đào sâu ở các tầng tư duy cao hơn.
2. **Bảo toàn thứ tự tiên quyết trên đồ thị tri thức đa lĩnh vực:** Hệ thống chuẩn hóa 33 khái niệm Kỹ thuật Phần mềm cốt lõi thuộc 5 cụm chuyên ngành (Backend, Frontend, DevOps, Kỹ thuật Dữ liệu và Kiểm thử phần mềm) với 6 khái niệm nền tảng dùng chung đa cụm. Thứ tự phân tầng và các liên kết phụ thuộc của bộ đồ thị này được tổng hợp và chuẩn hóa dựa trên các lộ trình kỹ năng nghề nghiệp thực tiễn của ngành công nghiệp từ roadmap.sh [14], đồng thời kiểm chứng tính không chu trình bằng thuật toán sắp xếp tô-pô Kahn [20], bảo đảm người học chỉ tiếp cận kiến thức nâng cao khi đã đạt tối thiểu 75% mức độ nắm vững các chủ đề nền tảng.
3. **Loại bỏ ảo giác năng lực qua đánh giá đào sâu 5 tầng theo Rubric:** Để khắc phục nhược điểm học lướt lý thuyết và trắc nghiệm ghi nhớ đơn thuần, mỗi khái niệm bắt buộc đi qua hai chặng kiểm chứng gồm bài giảng trực quan 5 khối kèm kiểm tra nhanh phía máy chủ (đạt tối thiểu 80%) và phiên đào sâu 5 tầng. Chuỗi 5 tầng được thiết kế dựa trên nguyên lý phân bậc nhận thức từ thấp đến cao của thang tư duy Bloom sửa đổi [7] (Tầng 1–2 trắc nghiệm mức Nhớ và Hiểu về khái niệm, cơ chế; Tầng 3–5 tự luận mức Vận dụng, Phân tích và Đánh giá qua tình huống thực tế, đánh đổi kỹ thuật và cơ chế nội tại). Trong giáo dục hiện đại, **Rubric** là bảng tiêu chí chấm điểm có cấu trúc chia câu trả lời thành nhiều ý thành phần kèm trọng số và bằng chứng cụ thể, giúp việc chấm tự luận minh bạch, công bằng và có thể cộng dồn qua tối đa 3 lượt trả lời kèm gợi ý dẫn dắt theo phương pháp Socratic.
4. **Chống suy giảm trí nhớ dài hạn theo đường cong quên Ebbinghaus:** Kiến thức kỹ thuật nếu không được ôn tập sẽ suy giảm theo quy luật hàm mũ theo thời gian [5]. Hệ thống tích hợp mô hình độ bền trí nhớ cho từng khái niệm để tự động phát hiện nội dung sắp quên, chèn phiên ôn tập vào lộ trình gợi ý hoặc ưu tiên nhắc nhở kịp thời.
5. **Thu hẹp khoảng cách thực hành thực tế trong môi trường cô lập an toàn:** Người học chỉ đạt trạng thái làm chủ hoàn toàn (100%) sau khi vượt qua Tầng 5 và hoàn thành bài thực hành kỹ thuật tương ứng (sửa lỗi mã nguồn, đánh giá mã nguồn hoặc phân tích sự cố). Mọi lượt chạy mã đều được cô lập không kết nối mạng và tách biệt giữa thao tác chạy thử chỉ đọc với thao tác nộp bài chấm điểm chính thức.

### 1.1.2. Yêu cầu chức năng (Functional Requirements)

Yêu cầu chức năng của hệ thống Plumora được tổ chức thành 4 phân hệ nghiệp vụ độc lập, tương ứng với kiến trúc các dịch vụ lõi:

1. **Phân hệ Xác thực và Phân quyền (FR-AUTH):**
   - **FR-AUTH-01:** Cho phép đăng ký tài khoản mới qua email và mật khẩu (mã hóa bằng thuật toán băm an toàn Argon2id), kèm cơ chế xác thực địa chỉ email bằng mã OTP 6 chữ số (băm HMAC-SHA256 kèm muối theo từng bản ghi, khóa chống đoán mò 5 lần sai trong 15 phút trên Redis bằng Lua Script).
   - **FR-AUTH-02:** Hỗ trợ đăng nhập nội bộ và đăng nhập liên kết mở (OAuth) qua Google hoặc GitHub, cấp phiên làm việc bằng JWT chứa mã định danh phiên duy nhất kết hợp cookie bảo mật chỉ đọc qua HTTP.
   - **FR-AUTH-03:** Hỗ trợ thu hồi tức thì toàn bộ phiên làm việc của một tài khoản qua bộ nhớ đệm Redis khi người dùng đăng xuất hoặc khi Quản trị viên thay đổi vai trò, khóa tài khoản, bảo đảm phiên cũ bị từ chối truy cập ngay lập tức ở mọi dịch vụ.
   - **FR-AUTH-04:** Tách biệt rõ hai cổng truy cập là Cổng Học viên và Cổng Quản trị nội dung/AI, áp dụng kiểm soát truy cập theo vai trò ở cả tầng điều hướng giao diện lẫn tầng API.

2. **Phân hệ Học tập Thích ứng và Đánh giá Năng lực (FR-LEARN):**
   - **FR-LEARN-01:** Cung cấp quy trình khởi đầu 2 nhánh (chọn trực tiếp 1 trong 6 khuôn mẫu mục tiêu hoặc khảo sát định hướng thích ứng qua trợ lý Plumi gồm 4 câu hỏi lựa chọn đơn; nhánh người mới gợi ý nhanh Top 3, nhánh fresher hoặc junior_plus bổ sung 5 câu trắc nghiệm nhanh); sau đó thực hiện kiểm tra xếp lớp thích ứng tối đa 5–6 câu phân tầng (có tùy chọn bỏ qua lưu bền vững) với trần điểm khởi tạo 50%.
   - **FR-LEARN-02:** Quản lý mục tiêu học tập cho phép chọn 1 mục tiêu hoạt động tại một thời điểm (1 lộ trình thích ứng liên cụm hoặc 5 lộ trình chuyên sâu theo từng cụm), tự động đồng bộ điểm năng lực đối với 6 khái niệm nền tảng dùng chung đa cụm và cung cấp công cụ tư vấn chuyển đổi mục tiêu dựa trên dữ liệu học thực tế.
   - **FR-LEARN-03:** Cung cấp giao diện học lý thuyết gồm 5 khối nội dung chuẩn hóa, sơ đồ kiến trúc vector tương tác trực quan, thẻ phản tư tổng hợp và bài kiểm tra nhanh chấm phía máy chủ yêu cầu đạt từ 80% trở lên (áp dụng thời gian chờ 20 giây nếu chưa đạt, không lộ đáp án về trình duyệt).
   - **FR-LEARN-04:** Vận hành phòng học đào sâu 5 tầng gồm Tầng 1–2 (trắc nghiệm cân bằng tỷ lệ đáp án đúng không vượt quá 35%) và Tầng 3–5 (tự luận chấm theo bảng tiêu chí Rubric thông qua Cổng Mô hình Ngôn ngữ Lớn có bộ chấm từ khóa tất định dự phòng khi ngoại tuyến). Hỗ trợ tối đa 3 lượt trả lời cộng dồn tiêu chí tại mỗi tầng, cung cấp 3 mức gợi ý Socratic và tự động sinh kế hoạch củng cố kiến thức khi học viên chạm trần 3 lượt chưa đạt.
   - **FR-LEARN-05:** Cung cấp phòng thực hành kỹ thuật gồm 33 bài toán (15 bài sửa lỗi mã nguồn với Python/JavaScript/SQL, 10 bài đánh giá mã nguồn và 8 bài phân tích sự cố). Đối với bài sửa lỗi mã nguồn, tách biệt nút chạy thử chỉ đọc (không ghi nhận lịch sử làm bài và không làm thay đổi điểm năng lực) với nút nộp bài chấm điểm chính thức và hiển thị kết quả đánh giá nội tuyến ngay trong phiên.
   - **FR-LEARN-06:** Hiển thị bảng điều khiển tiến độ tổng quan, bản đồ đồ thị tri thức tương tác theo 5 cụm chuyên ngành, biểu đồ radar năng lực, lịch sử thực hành và danh sách thông báo học tập.

3. **Phân hệ Khuyến nghị Học tăng cường và Ôn tập Thông minh (FR-RL):**
   - **FR-RL-01:** Phân tích trạng thái 14 đặc trưng của từng nút trên đồ thị tri thức theo thời gian thực bằng bộ suy luận Học tăng cường Đồ thị (GNN-PPO) để đề xuất cặp khái niệm và chế độ học phù hợp (học khái niệm mới, đào sâu năng lực, thực hành phòng thí nghiệm hoặc ôn tập giãn cách), đi kèm lời giải thích sư phạm rõ ràng.
   - **FR-RL-02:** Áp dụng bộ lọc chặn các hành động chưa đủ điều kiện tiên quyết (Action Masking) nhằm triệt tiêu hoàn toàn nguy cơ gợi ý nhảy cóc bài học.
   - **FR-RL-03:** Theo dõi suy giảm trí nhớ Ebbinghaus theo thời gian thực: mở vùng ôn tập chủ động khi độ bền trí nhớ dưới ngưỡng 0,72 (cảnh báo khi dưới 0,60), ưu tiên ép ôn tập khi giảm xuống dưới ngưỡng 0,45 và hỗ trợ học viên tạm hoãn nhắc ôn trong 24 giờ kèm hành động thay thế hợp lý.
   - **FR-RL-04:** Kích hoạt rào chắn bảo vệ vùng phát triển gần (ZPD) [4] khi phát hiện tín hiệu mệt mỏi phiên học tăng cao (giảm sang chế độ củng cố hoặc ôn tập nhẹ nhàng thay vì đẩy bài mới quá sức).

4. **Phân hệ Quản trị Nội dung và Vận hành AI Back-Office (FR-BO):**
   - **FR-BO-01:** Cung cấp không gian quản trị 2 vùng cho Chuyên gia nội dung: vùng quản lý đồ thị tri thức (tạo, sửa, nối cạnh kèm kiểm tra phát hiện chu trình bằng thuật toán Kahn [20], kiểm tra tác động trước khi ngừng phát hành khái niệm) và vùng biên soạn học liệu đa tầng (tài liệu 5 khối, sơ đồ vector, câu hỏi 5 tầng, bảng tiêu chí Rubric và cấu hình phòng thực hành).
   - **FR-BO-02:** Tích hợp trợ lý AI hỗ trợ biên soạn học liệu có kiểm duyệt của con người (AI Authoring Copilot — Human-in-the-Loop) cho phép sinh nhanh bản nháp trọn bộ cho một khái niệm (bài giảng 5 khối, sơ đồ vector, 5 câu hỏi đào sâu kèm Rubric và bài thực hành, có chế độ sinh mẫu dự phòng khi ngoại tuyến); mọi bản nháp luôn bị giữ ở trạng thái Nháp ẩn khỏi Cổng Học viên cho đến khi Chuyên gia trực tiếp rà soát và phê duyệt. Đồng thời tích hợp công cụ chạy thử trực tiếp bộ chấm Rubric và cổng kiểm tra mức độ sẵn sàng của lĩnh vực để chặn xuất bản khi thiếu học liệu bắt buộc.
   - **FR-BO-03:** Cung cấp Trung tâm AI Khuyến nghị gồm 4 thẻ chức năng cho Quản trị viên: theo dõi chỉ số tỷ lệ gợi ý vừa sức (ZPD) và hiệu quả AI, phân tích tiến độ theo nhóm học viên (tự động loại bỏ các tài khoản kiểm thử nội bộ), quản lý kho phiên bản mô hình kèm 5 bài kiểm tra tính hợp lệ sư phạm, và màn hình Giám sát LLM (trạng thái mạch ngắt Redis, hạn mức token trong ngày, nhật ký gọi và kiểm tra Ping trực tiếp).
   - **FR-BO-04:** Hỗ trợ quy trình huấn luyện cập nhật vi lô trực tuyến an toàn từ bộ đệm trải nghiệm thực tế (loại trừ dữ liệu nhiễu, kiểm soát phân kỳ KL không vượt quá 0,02 và phải vượt qua cổng đánh giá 200 kịch bản), đi kèm Sổ đăng ký mô hình cho phép kích hoạt phiên bản ứng viên hoặc khôi phục nhanh phiên bản ổn định chỉ với một thao tác.
   - **FR-BO-05:** Quản lý danh sách người dùng và phân quyền vai trò, nhận thông báo thiếu hụt nội dung tại Back-Office và xuất dữ liệu nghiên cứu dạng JSON/CSV có áp dụng kỹ thuật trung hòa công thức nhằm phòng chống tấn công tiêm công thức bảng tính.

### 1.1.3. Yêu cầu phi chức năng (Non-Functional Requirements)

Để bảo đảm tính ổn định khi vận hành đa dịch vụ và độ tin cậy của mô hình trí tuệ nhân tạo, hệ thống Plumora đặt ra bốn nhóm yêu cầu phi chức năng đo lường được sau:

- **Hiệu năng và Độ trễ phục vụ:** Thời gian phản hồi của 95% yêu cầu (độ trễ p95) đối với API suy luận khuyến nghị RL dưới 250 ms; thời gian đồng bộ sự kiện từ hộp thư đi trong giao dịch sang hàng đợi Redis Streams (độ trễ p95) dưới 500 ms; thao tác khôi phục nhanh phiên bản mô hình cũ hoàn tất dưới 2.000 ms; cổng gọi Mô hình Ngôn ngữ Lớn áp giới hạn thời gian chờ 15,0 giây cho chấm tự luận và 45,0 giây cho trợ lý biên soạn AI Copilot (kèm bộ nhớ đệm Redis 24 giờ và mạch ngắt đồng bộ đa dịch vụ) trước khi chuyển sang bộ chấm tất định dự phòng; khi kiểm thử chịu tải với 20 phiên truy cập đồng thời liên tục, hệ thống không phát sinh lỗi máy chủ (tỷ lệ lỗi 0,0%).
- **Độ tin cậy và Chính xác thuật toán AI:** Hệ thống áp dụng bộ lọc chặn các khái niệm chưa đủ điều kiện tiên quyết (Action Masking), bảo đảm không bao giờ gợi ý nhảy cóc bài học (tỷ lệ vi phạm 0,00%); sai số tối đa giữa trọng số mô hình huấn luyện trên PyTorch và bộ suy luận trực tuyến bằng NumPy thuần không vượt quá 10⁻⁵; phân kỳ KL trong cập nhật trực tuyến luôn bị khóa không vượt quá 0,02.
- **Bảo mật và Cô lập dữ liệu:** Mật khẩu băm bằng Argon2id theo khuyến nghị chuẩn bảo mật OWASP [13]; phiên JWT thu hồi tức thì qua Redis khi đổi vai trò hoặc đăng xuất; tách biệt 4 lược đồ cơ sở dữ liệu với 4 tài khoản người dùng cơ sở dữ liệu riêng theo nguyên tắc đặc quyền tối thiểu; API giao tiếp nội bộ giữa các dịch vụ xác thực bằng khóa dịch vụ riêng và chặn mọi truy cập từ bên ngoài với mã lỗi 403; môi trường thực thi mã nguồn cô lập không kết nối mạng, hệ thống tệp chỉ đọc, giới hạn bộ nhớ tối đa 128 MB, tối đa 0,5 lõi CPU, giới hạn 64 tiến trình con và ngắt vòng lặp vô hạn trong vòng 3.000 ms; kiểm tra hàm băm SHA-256 và giới hạn đường dẫn khi nạp trọng số mô hình AI.
- **Trải nghiệm người dùng và Khả năng bảo trì:** Giao diện đáp ứng tốt trên màn hình máy tính để bàn và thiết bị di động, hỗ trợ bảng màu sáng dịu mắt cho học tập lý thuyết và chế độ tối tương phản chuẩn cho màn hình soạn thảo mã; toàn bộ mã nguồn được bao phủ bởi quy trình kiểm thử tự động đa tầng tích hợp liên tục trước khi phát hành.

### 1.1.4. Đối tượng người dùng và mục đích sử dụng

Đối tượng sử dụng hệ thống Plumora được phân chia thành bốn nhóm cụ thể như tổng hợp trong Bảng 1.1.

Bảng 1.1: Tóm tắt đối tượng người dùng và mục đích sử dụng hệ thống Plumora

| Nhóm đối tượng | Mô tả đặc điểm | Mục đích sử dụng chính trên hệ thống |
| :--- | :--- | :--- |
| **Khách vãng lai (Guest)** | Người dùng chưa đăng nhập truy cập trang giới thiệu công khai của nền tảng. | Tìm hiểu tổng quan giải pháp học tập thích ứng, cấu trúc đồ thị 5 cụm chuyên ngành, quy trình đào sâu 5 tầng và lựa chọn đăng ký hoặc đăng nhập vào hệ thống. |
| **Học viên (Learner)** | Sinh viên ngành Công nghệ Thông tin hoặc kỹ sư phần mềm mới tốt nghiệp muốn nâng cao năng lực hệ thống bài bản. | Thực hiện khảo sát định hướng và kiểm tra xếp lớp; chọn mục tiêu học tập; xem tài liệu trực quan và làm kiểm tra nhanh; trả lời đào sâu 5 tầng kèm gợi ý Socratic; thực hành sửa lỗi, đánh giá mã và phân tích sự cố; theo dõi khuyến nghị lộ trình từ mô hình RL và ôn tập nhắc lại đúng hạn. |
| **Chuyên gia nội dung (Expert)** | Giảng viên chuyên môn hoặc kỹ sư phần mềm cao cấp chịu trách nhiệm xây dựng học liệu và kiểm soát chất lượng sư phạm. | Thiết kế và bảo trì đồ thị tri thức DAG; sử dụng trợ lý AI biên soạn bản nháp học liệu có kiểm duyệt (AI Authoring Copilot); biên soạn bài giảng 5 khối và sơ đồ vector; xây dựng ngân hàng câu hỏi 5 tầng kèm bảng tiêu chí Rubric; chạy thử kiểm định bộ chấm tự luận; cấu hình phòng thực hành và theo dõi mức độ sẵn sàng của từng lĩnh vực trước khi phát hành. |
| **Quản trị viên (Admin)** | Người quản lý vận hành kỹ thuật, kiểm soát an toàn hệ thống và giám sát hiệu năng mô hình AI. | Giám sát các chỉ số khuyến nghị ZPD và 5 kiểm chứng sư phạm; kiểm tra giả định quyết định chính sách AI; kích hoạt huấn luyện cập nhật trực tuyến an toàn và khôi phục nhanh phiên bản mô hình; quản lý tài khoản, phân quyền vai trò và xuất dữ liệu sạch phục vụ nghiên cứu. |

---

## 1.2. Thu thập và phân tích yêu cầu

### 1.2.1. Phương pháp khảo sát yêu cầu

Để xác định đúng bài toán và thiết kế bộ tính năng bám sát nhu cầu đào tạo Kỹ sư Phần mềm thực tế, quá trình thu thập và phân tích yêu cầu theo chuẩn kỹ nghệ phần mềm [6] được tiến hành thông qua ba phương pháp kết hợp:

1. **Khảo sát và đối chiếu các nền tảng học tập tiêu biểu:** Nghiên cứu cơ chế vận hành của bốn đại diện tiêu biểu trên thị trường gồm roadmap.sh [14] (bản đồ kỹ năng dạng tĩnh), Coursera (nền tảng học liệu video theo tuần), LeetCode (nền tảng luyện giải thuật với bộ chấm tự động) và Duolingo (nền tảng ứng dụng nhắc ôn tập lặp lại ngắt quãng). Qua đó chỉ ra những điểm mạnh cần kế thừa (cấu trúc đồ thị kỹ năng, chấm thực thi mã, nhắc ôn tập) và các khoảng trống cần khắc phục (lộ trình cứng nhắc, thiếu kiểm chứng hiểu sâu 5 tầng, thiếu bài toán đánh giá mã và xử lý sự cố).
2. **Phân tích hành vi tự học và điểm nghẽn của người học Kỹ thuật Phần mềm:** Phân tách hành trình tự học của sinh viên năm cuối và kỹ sư mới ra trường khi tiếp cận hệ thống backend/frontend/devops phân tán, tập trung vào các lỗi phổ biến như học nhảy cóc bỏ qua nền tảng mạng/hệ điều hành, phụ thuộc vào công cụ sinh mã AI nhưng không biết đọc nhật ký lỗi để xử lý sự cố, và quên kiến thức nền sau vài tuần không thực hành.
3. **Đặc tả yêu cầu theo bộ bất biến sư phạm và hợp đồng kiểm chứng:** Thay vì liệt kê yêu cầu rời rạc, mọi luồng nghiệp vụ quan trọng được chuẩn hóa thành các bất biến không được phép vi phạm (cấm học vượt tiên quyết, giới hạn trần xếp lớp 50%, yêu cầu đạt 80% kiểm tra nhanh trước khi đào sâu, mở phòng thực hành ở Tầng 5, cô lập hoàn toàn môi trường thực thi mã) làm đầu vào trực tiếp cho thiết kế kiến trúc và kiểm thử hướng hành vi.

### 1.2.2. Xác định các tác nhân (Actor) của hệ thống

Từ phân tích phạm vi nghiệp vụ và kiến trúc tích hợp dịch vụ ngoài, hệ thống Plumora bao gồm 4 tác nhân con người và 2 tác nhân hệ thống bên ngoài được trình bày chi tiết trong Bảng 1.2.

Bảng 1.2: Danh sách tác nhân (Actor) và vai trò chi tiết trong hệ thống Plumora

| STT | Tác nhân (Actor) | Loại tác nhân | Vai trò và phạm vi tương tác chi tiết |
| :---: | :--- | :--- | :--- |
| 1 | **Khách vãng lai (Guest)** | Con người | Truy cập trang chủ công khai, xem thông tin giới thiệu 5 cụm chuyên ngành, thực hiện đăng ký tài khoản mới, xác thực email hoặc khởi tạo luồng đăng nhập vào Cổng Học viên hay Cổng Quản trị. |
| 2 | **Học viên (Learner)** | Con người | Tác nhân trung tâm trên Cổng Học viên; sử dụng toàn bộ chức năng khảo sát định hướng, kiểm tra xếp lớp, quản lý mục tiêu, học lý thuyết, đào sâu 5 tầng, thực hành phòng thí nghiệm cô lập, nhận khuyến nghị RL và ôn tập Ebbinghaus. |
| 3 | **Chuyên gia nội dung (Expert)** | Con người | Tác nhân nghiệp vụ trên Cổng Back-Office; quản lý cấu trúc đồ thị DAG, sử dụng AI Authoring Copilot sinh bản nháp học liệu có kiểm duyệt, biên soạn học liệu 5 khối, sơ đồ vector, câu hỏi 5 tầng, tiêu chí Rubric, chạy thử bộ chấm, cấu hình phòng thực hành và theo dõi tiến độ nhóm học viên. |
| 4 | **Quản trị viên (Admin)** | Con người | Tác nhân vận hành cấp cao nhất trên Cổng Back-Office; sở hữu đầy đủ quyền của Chuyên gia đồng thời điều hành Trung tâm AI Khuyến nghị (giả định chính sách, kiểm chứng sư phạm, cập nhật trực tuyến, khôi phục mô hình), quản lý người dùng/RBAC và xuất dữ liệu nghiên cứu. |
| 5 | **Cổng xác thực OAuth (Google / GitHub)** | Hệ thống ngoài | Cung cấp dịch vụ ủy quyền danh tính liên kết chuẩn OAuth 2.0, cho phép người học đăng nhập một chạm không cần tạo mật khẩu mới và ánh xạ danh tính an toàn với tài khoản Plumora. |
| 6 | **Cổng Mô hình Ngôn ngữ Lớn (Shared LLM Gateway)** | Hệ thống ngoài | Tiếp nhận câu trả lời tự luận Tầng 3–5 và báo cáo phân tích sự cố kèm bảng tiêu chí Rubric để chấm điểm từng tiêu chí và sinh gợi ý dẫn dắt Socratic; đồng thời hỗ trợ AI Authoring Copilot sinh bản nháp học liệu cho Chuyên gia kiểm duyệt (giới hạn chờ 15 giây cho chấm tự luận và 45 giây cho AI Copilot, kèm bộ nhớ đệm Redis 24 giờ và cơ chế dự phòng tất định khi mất kết nối). |

### 1.2.3. Lý do xây dựng, điểm nổi bật về công nghệ và giá trị thực tiễn

Việc xây dựng hệ thống Plumora xuất phát từ nhu cầu cấp thiết phải thay đổi mô hình đào tạo Kỹ sư Phần mềm từ học thuộc cú pháp sang làm chủ tư duy hệ thống và kiểm chứng năng lực thực chất. Điểm nổi bật về mặt công nghệ của đề tài thể hiện trên bốn phương diện:

- **Kết hợp Đồ thị Tri thức với Học tăng cường Đồ thị (GNN-PPO) không rò rỉ dữ liệu:** Kế thừa hướng nghiên cứu khai thác cấu trúc nhận thức đồ thị cho học tập thích ứng [21], mô hình của Plumora sử dụng hoàn toàn 14 đặc trưng quan sát thực tế của người học, bảo toàn triệt để điều kiện tiên quyết nhờ bộ lọc chặn hành động chưa đủ điều kiện (Action Masking) [19] và có khả năng chuyển giao trực tiếp sang đồ thị tri thức hoàn toàn mới (Zero-Shot) mà không cần huấn luyện lại từ đầu.
- **Chuẩn hóa mô hình kiểm chứng 5 tầng và phòng thực hành kỷ nguyên AI:** Đề tài không chỉ dừng ở sửa lỗi mã nguồn như các hệ thống chấm bài truyền thống mà bổ sung bài toán đánh giá mã nguồn (PR Review) và phân tích sự cố (Incident Triage) — những năng lực then chốt khi kỹ sư làm việc cùng trợ lý AI.
- **Triển khai suy luận nhẹ bằng NumPy thuần và học trực tuyến có kiểm soát:** Tách biệt hoàn toàn khâu huấn luyện nặng bằng PyTorch ngoại tuyến khỏi khâu phục vụ trực tuyến chỉ sử dụng NumPy thuần giúp giảm dung lượng ảnh triển khai, tăng tốc độ phản hồi và giữ sai số ở mức không đáng kể (không vượt quá 10⁻⁵).
- **Kiến trúc 4 dịch vụ phân tán cô lập:** Bảo đảm ranh giới dữ liệu rõ ràng giữa xác thực, nội dung, đánh giá và AI, có thể vận hành trọn vẹn trên một máy trạm thông qua Docker Compose phục vụ nghiên cứu, giảng dạy hoặc mở rộng trong tương lai.

Về mặt thực tiễn, hệ thống mang lại giá trị trực tiếp cho ba đối tượng: giúp người học rút ngắn thời gian tự học lan man và tránh hổng kiến thức nền tảng; giúp giảng viên/chuyên gia có bộ công cụ kiểm định học liệu theo Rubric thay vì phải chấm thủ công hàng trăm bài tự luận; và cung cấp một nền tảng mã nguồn sạch kèm cơ chế thu thập dữ liệu nghiên cứu phục vụ các thực nghiệm sư phạm tiếp theo.

---

## 1.3. Đánh giá và so sánh giải pháp

Để làm rõ tính ưu việt và các đóng góp kỹ thuật của đề tài, Bảng 1.3 tiến hành đối chiếu trực tiếp hệ thống Plumora với các nhóm giải pháp học tập trực tuyến truyền thống (gồm nền tảng lộ trình tĩnh như roadmap.sh, khóa học video truyền thống như Coursera/Udemy và hệ thống luyện mã nguồn như LeetCode) dựa trên 8 tiêu chí vận hành cốt lõi.

Bảng 1.3: Đối chiếu giữa giải pháp học tập truyền thống và hệ thống đề xuất Plumora

| STT | Tiêu chí đối chiếu | Giải pháp học tập truyền thống | Hệ thống đề xuất Plumora |
| :---: | :--- | :--- | :--- |
| 1 | **Cấu trúc lộ trình học tập** | Danh sách bài học tuyến tính hoặc sơ đồ tĩnh chỉ để tham khảo; người học tự chọn thứ tự, dễ bỏ qua kiến thức nền tảng. | Đồ thị tri thức có hướng không chu trình (DAG) 33 khái niệm trên 5 cụm liên kết chặt chẽ với 6 khái niệm lõi dùng chung; khóa cứng nút nâng cao cho đến khi đạt tối thiểu 75% tiên quyết. |
| 2 | **Đánh giá đầu vào và khởi tạo lộ trình** | Thường không có kiểm tra đầu vào hoặc chỉ cho làm bài trắc nghiệm ngắn rồi đánh dấu hoàn thành hoàn toàn bài học đó. | Khảo sát định hướng gợi ý 3 mục tiêu phù hợp kết hợp kiểm tra xếp lớp thích ứng theo DAG; giới hạn cứng điểm khởi tạo ở mức 50% để mở đường nhưng vẫn bắt buộc đào sâu kiểm chứng. |
| 3 | **Kiểm chứng mức độ hiểu sâu** | Đánh giá chủ yếu qua thời lượng xem video hoặc câu hỏi trắc nghiệm ghi nhớ bề mặt, dễ tạo ảo giác năng lực. | Chu trình bắt buộc: tài liệu 5 khối + sơ đồ tương tác → kiểm tra nhanh tối thiểu 80% → đào sâu 5 tầng (Tầng 1–2 trắc nghiệm cân bằng; Tầng 3–5 tự luận chấm theo bảng tiêu chí Rubric cộng dồn 3 lượt + gợi ý Socratic). |
| 4 | **Thực hành kỹ năng Kỹ sư Phần mềm** | Tập trung vào các bài toán thuật toán đơn lẻ hoặc không có môi trường thực hành mã nguồn tích hợp. | Cung cấp 33 bài thực hành cô lập chia làm 3 loại sát thực tế công việc: sửa lỗi mã nguồn đa ngôn ngữ (Python, JavaScript, SQL), đánh giá mã nguồn theo từng dòng và phân tích nguyên nhân sự cố. |
| 5 | **Chống suy giảm trí nhớ dài hạn** | Học một chiều từ đầu đến cuối khóa; ít hoặc không có cơ chế đo mức độ quên kiến thức cũ để nhắc ôn tập. | Mô hình hóa đường cong suy giảm trí nhớ Ebbinghaus trên từng khái niệm; mở vùng ôn chủ động khi độ bền dưới 0,72 (cảnh báo dưới 0,60), ép ôn tập khi dưới 0,45 và hỗ trợ tạm hoãn 24 giờ linh hoạt. |
| 6 | **Cơ chế khuyến nghị bước học tiếp theo** | Gợi ý bài kế tiếp cố định theo danh sách hoặc dùng bộ luật cứng đơn giản, thiếu khả năng điều tiết độ khó khi người học mệt mỏi. | Ứng dụng Học tăng cường Đồ thị (GNN-PPO) nhận 14 đặc trưng không rò rỉ dữ liệu, chọn đồng thời khái niệm và chế độ học tối ưu, tích hợp rào chắn chống quá tải ZPD và khả năng chuyển giao Zero-Shot. |
| 7 | **An toàn dữ liệu và cô lập thực thi mã** | Nhiều hệ thống nguyên khối dùng chung một cơ sở dữ liệu; nếu có chạy mã thường đòi hỏi hạ tầng tách biệt phức tạp. | Tách biệt 4 dịch vụ FastAPI và 4 lược đồ PostgreSQL riêng biệt theo nguyên tắc đặc quyền tối thiểu; thực thi mã học viên trong tiến trình không mạng, hệ thống tệp chỉ đọc, giới hạn 128 MB RAM và 3 giây; tách chạy thử chỉ đọc khỏi nộp bài chính thức. |
| 8 | **Quản trị học liệu và vận hành AI** | Quản trị nội dung cơ bản (thêm/sửa văn bản, video), không có công cụ kiểm thử tiêu chí chấm hay giám sát mô hình AI. | Không gian CMS 2 vùng cho Chuyên gia tích hợp trợ lý biên soạn AI Authoring Copilot (Human-in-the-Loop) sinh bản nháp chờ duyệt, chạy thử Rubric trực tiếp và cổng kiểm tra độ sẵn sàng; Quản trị viên có Trung tâm AI giám sát ZPD, 5 kiểm chứng sư phạm, cập nhật trực tuyến kiểm định KL ≤ 0,02 và khôi phục phiên bản mô hình nhanh. |

Từ bảng đối chiếu trên có thể thấy, Plumora không đơn thuần kết hợp cơ học giữa một trang khóa học và một trình chấm mã, mà giải quyết tận gốc sự đứt gãy giữa **cấu trúc tri thức (DAG)**, **chiều sâu đánh giá (5 tầng Rubric & Lab)** và **quyết định thích ứng liên tục theo trạng thái trí nhớ và nhận thức (GNN-PPO & Ebbinghaus)**.

---

## 1.4. Đặc tả User Story

Để chuẩn hóa yêu cầu người dùng làm cơ sở cho thiết kế Use Case và viết các kịch bản kiểm thử chấp nhận, đề tài đặc tả 14 User Story tiêu biểu đại diện cho 3 vai trò chính sử dụng hệ thống gồm Học viên (Bảng 1.4), Chuyên gia nội dung (Bảng 1.5) và Quản trị viên (Bảng 1.6). Mức độ ưu tiên được phân loại thành hai mức là Cao (chức năng xương sống bắt buộc của quy trình) và Trung bình (chức năng hỗ trợ nâng cao trải nghiệm và tối ưu vận hành).

Bảng 1.4: Đặc tả User Story cho nhóm Học viên (Learner)

| Mã US | Vai trò | Mục tiêu | Độ ưu tiên | Yêu cầu người dùng | Tiêu chuẩn chấp nhận (Acceptance Criteria) |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **US-01** | Học viên | Đăng ký, xác thực và đăng nhập an toàn | Cao | Là học viên mới, tôi muốn đăng ký bằng email hoặc tài khoản Google/GitHub để bắt đầu học tập an toàn trên Cổng Học viên. | Mật khẩu băm Argon2id; hỗ trợ xác thực email bằng mã OTP 6 chữ số (giới hạn thử sai trên Redis Lua) và OAuth; cấp JWT lưu cookie HttpOnly; tài khoản học viên truy cập vào các đường dẫn quản trị phải bị chặn ngay với mã lỗi 403. |
| **US-02** | Học viên | Khảo sát định hướng và kiểm tra xếp lớp thích ứng | Cao | Là học viên mới, tôi muốn làm khảo sát nhanh để tìm lộ trình phù hợp nhất với nền tảng hiện tại và không phải học lại phần đã biết. | Hỗ trợ chọn trực tiếp 1 trong 6 mục tiêu hoặc trò chuyện cùng trợ lý Plumi (4 câu lựa chọn đơn; nhánh fresher hoặc junior_plus bổ sung 5 câu trắc nghiệm nhanh) để gợi ý Top 3 mục tiêu; bài xếp lớp thích ứng (cho phép bỏ qua lưu bền vững) kết thúc với điểm khởi tạo bị chặn tối đa tại mức 50%. |
| **US-03** | Học viên | Học bài giảng tương tác và kiểm tra nhanh | Cao | Là học viên, tôi muốn xem tài liệu hệ thống hóa kèm sơ đồ minh họa động và làm kiểm tra nhanh trước khi bước vào phần hỏi đáp chuyên sâu. | Hiển thị đủ 5 khối nội dung và sơ đồ vector không chồng chéo chữ; bài kiểm tra nhanh chấm tại máy chủ yêu cầu đạt tối thiểu 80% mới mở khóa Tầng 1; nếu sai dưới ngưỡng phải chờ 20 giây và không lộ đáp án đúng. |
| **US-04** | Học viên | Trả lời đào sâu 5 tầng kèm gợi ý Socratic | Cao | Là học viên, tôi muốn được kiểm tra từ khái niệm đến phân tích đánh đổi kỹ thuật và nhận gợi ý dẫn dắt khi trả lời thiếu ý. | Tầng 1–2 chấm trắc nghiệm; Tầng 3–5 chấm tự luận theo bảng tiêu chí Rubric cộng dồn điểm qua tối đa 3 lượt kèm gợi ý Socratic; chạm trần 3 lượt sai tự động sinh kế hoạch ôn lại tài liệu. |
| **US-05** | Học viên | Chạy thử và nộp bài thực hành kỹ thuật cô lập | Cao | Là học viên đã vượt qua Tầng 5, tôi muốn thử nghiệm giải pháp sửa lỗi, đánh giá mã hoặc phân tích sự cố mà không bị mất điểm khi chạy thử. | Chỉ mở khóa sau khi đạt cả hai điều kiện mức hiểu từ 75% và Tầng 5; thao tác chạy thử chỉ đọc không lưu điểm hay làm thay đổi năng lực; nộp bài chính thức thực thi trong môi trường không mạng dưới 3 giây và hiển thị kết quả nội tuyến. |
| **US-06** | Học viên | Nhận khuyến nghị lộ trình từ AI và giải thích lý do | Cao | Là học viên, tôi muốn trợ lý học tập gợi ý khái niệm và chế độ học tối ưu tiếp theo kèm lý do dễ hiểu để tránh học lan man hoặc quá tải. | Khuyến nghị không bao giờ chọn khái niệm có tiên quyết dưới 75%; phản hồi kèm lý do sư phạm rõ ràng; khi phát hiện mệt mỏi phiên học, mô hình tự động giảm độ khó hoặc chuyển sang chế độ củng cố phù hợp vùng ZPD. |
| **US-07** | Học viên | Theo dõi nhắc ôn tập Ebbinghaus và tạm hoãn 24 giờ | Trung bình | Là học viên, tôi muốn được nhắc ôn lại các kiến thức sắp quên đúng lúc, nhưng có thể hoãn lại một ngày nếu đang muốn hoàn thành bài hiện tại. | Cảnh báo ôn tập khi độ bền trí nhớ giảm dưới 0,60 (ưu tiên chủ động dưới 0,72) và ép ôn khi dưới 0,45; nút tạm hoãn ghi nhận thời hạn 24 giờ, tạm gỡ ép ôn và hiển thị một lựa chọn hành động thay thế song song. |
| **US-08** | Học viên | Xem tư vấn chuyển đổi mục tiêu và đồng bộ lõi chung | Trung bình | Là học viên, tôi muốn chuyển đổi giữa mục tiêu thích ứng liên cụm và chuyên sâu lĩnh vực mà vẫn bảo toàn kiến thức nền tảng đã đạt. | Hệ thống duy trì duy nhất 1 mục tiêu hoạt động tại một thời điểm; cho phép xem điểm phù hợp của 6 lộ trình từ dữ liệu thật; 6 khái niệm lõi dùng chung tự động giữ nguyên điểm năng lực khi chuyển đổi cụm chuyên ngành. |

Bảng 1.5: Đặc tả User Story cho nhóm Chuyên gia nội dung (Expert)

| Mã US | Vai trò | Mục tiêu | Độ ưu tiên | Yêu cầu người dùng | Tiêu chuẩn chấp nhận (Acceptance Criteria) |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **US-09** | Chuyên gia nội dung | Quản trị đồ thị tri thức DAG an toàn | Cao | Là Chuyên gia, tôi muốn thêm mới, chỉnh sửa liên kết giữa các khái niệm trên bản đồ trực quan mà không làm gãy cấu trúc tiên quyết. | Mọi thao tác nối cạnh đều chạy kiểm tra phát hiện chu trình bằng thuật toán Kahn trước khi lưu; cấm xóa cứng khái niệm đang phát hành và buộc hiển thị hộp thoại phân tích tác động hoặc chuyển trạng thái ngừng sử dụng. |
| **US-10** | Chuyên gia nội dung | Biên soạn học liệu đa tầng với AI Copilot và chạy thử Rubric | Cao | Là Chuyên gia, tôi muốn dùng trợ lý AI sinh nhanh bản nháp khái niệm rồi trực tiếp chỉnh sửa tài liệu 5 khối, câu hỏi 5 tầng, bảng tiêu chí Rubric và thử nghiệm bộ chấm trước khi xuất bản. | Trợ lý AI Authoring Copilot sinh đủ bản nháp 5 khối, sơ đồ vector, 5 câu hỏi và bài thực hành nhưng luôn khóa ở trạng thái Nháp ẩn khỏi Học viên cho tới khi Chuyên gia kiểm duyệt (có chế độ dự phòng khi ngoại tuyến); công cụ chạy thử Rubric trả về điểm chi tiết từng tiêu chí mà không ghi vào dữ liệu học viên; cổng sẵn sàng chặn xuất bản nếu lĩnh vực thiếu bài giảng hoặc phòng thực hành. |
| **US-11** | Chuyên gia nội dung | Theo dõi phân tích tiến độ nhóm học viên | Trung bình | Là Chuyên gia, tôi muốn quan sát tỷ lệ hoàn thành và điểm nghẽn theo từng cụm chuyên ngành để cải tiến học liệu kịp thời. | Biểu đồ tiến độ chỉ tổng hợp trên dữ liệu học viên thật (tự động loại trừ tài khoản kiểm thử nội bộ); hiển thị thông báo cảnh báo thiếu hụt nội dung tại trung tâm thông báo Back-Office kèm liên kết chuyển thẳng tới tab cần sửa. |

Bảng 1.6: Đặc tả User Story cho nhóm Quản trị viên (Admin)

| Mã US | Vai trò | Mục tiêu | Độ ưu tiên | Yêu cầu người dùng | Tiêu chuẩn chấp nhận (Acceptance Criteria) |
| :---: | :--- | :--- | :---: | :--- | :--- |
| **US-12** | Quản trị viên | Giám sát chỉ số ZPD, kiểm định mô hình và LLM | Cao | Là Quản trị viên, tôi muốn theo dõi tỷ lệ gợi ý vừa sức thực tế, kiểm tra 5 bài kiểm chứng sư phạm và giám sát hoạt động cổng Mô hình Ngôn ngữ Lớn. | Trung tâm AI 4 thẻ hiển thị tỷ lệ gợi ý vừa sức đo thực tế từ dịch vụ đánh giá, trạng thái đạt/chưa đạt của 5 kiểm chứng sư phạm trong Kho phiên bản và màn hình Giám sát LLM (mạch ngắt Redis, hạn mức token ngày, nhật ký lỗi và kiểm tra Ping trực tiếp). |
| **US-13** | Quản trị viên | Vận hành cập nhật trực tuyến an toàn và khôi phục nhanh | Cao | Là Quản trị viên, tôi muốn huấn luyện cập nhật mô hình từ trải nghiệm học mới mà không làm hỏng chất lượng phục vụ và có thể quay lại bản cũ ngay nếu cần. | Bộ đệm trải nghiệm lọc sạch tài khoản kiểm thử và kiểm tra đúng phiên bản đồ thị/nội dung; chỉ cho phép cập nhật khi phân kỳ KL ≤ 0,02 và vượt qua cổng đánh giá 200 kịch bản; kích hoạt hoặc khôi phục mô hình trước đó hoàn tất dưới 2 giây kèm kiểm tra chữ ký SHA-256. |
| **US-14** | Quản trị viên | Quản lý vai trò người dùng và xuất dữ liệu nghiên cứu | Cao | Là Quản trị viên, tôi muốn thay đổi quyền truy cập tài khoản có hiệu lực tức thì và xuất dữ liệu thực nghiệm sạch phục vụ thống kê. | Thay đổi vai trò hoặc khóa người dùng lập tức ghi nhận thu hồi phiên lên Redis khiến JWT cũ bị từ chối với mã lỗi 401 ở mọi dịch vụ; tệp xuất CSV trung hòa các ký tự đầu dòng nguy hiểm để phòng chống tiêm công thức. |

---

## 1.5. Công cụ xây dựng và môi trường phát triển

Toàn bộ ngăn xếp công nghệ, công cụ kiểm định và hạ tầng đóng gói được sử dụng trong quá trình phát triển và vận hành hệ thống Plumora được tổng hợp chi tiết trong Bảng 1.7.

Bảng 1.7: Tổng hợp công nghệ, công cụ phát triển và môi trường triển khai hệ thống Plumora

| Tầng / Nhóm công cụ | Công nghệ và phiên bản | Vai trò cụ thể trong hệ thống Plumora |
| :--- | :--- | :--- |
| **Tầng Giao diện (Frontend)** | React 19, TypeScript 5.7, Vite 6.2 | Xây dựng ứng dụng trang đơn hai cổng (Học viên và Back-Office), bảo đảm kiểm tra kiểu dữ liệu tĩnh chặt chẽ khi giao tiếp với API. |
| | Tailwind CSS 4, Recharts 3, GSAP 3, Phosphor Icons, Lucide Icons | Thiết kế hệ thống giao diện sáng/tối nhất quán, bộ biểu tượng giao diện chuẩn hóa, vẽ biểu đồ radar năng lực, đồ thị tiến độ AI và điều khiển chuyển động sơ đồ kiến trúc vector. |
| **Tầng Dịch vụ Backend** | Python 3.12, FastAPI 0.115+, Pydantic v2 | Triển khai API Gateway và 4 dịch vụ FastAPI độc lập (Xác thực, Đồ thị Tri thức, Đánh giá Năng lực, Khuyến nghị AI) với kiểm định lược đồ dữ liệu tự động. |
| | SQLAlchemy 2.0, Alembic 1.14, HTTPX | Ánh xạ đối tượng – quan hệ quản lý giao dịch 3 pha, di trú lược đồ phiên bản hóa theo 4 lược đồ riêng biệt và gọi dịch vụ nội bộ bất đồng bộ. |
| **Bảo mật & Xác thực** | Argon2id (argon2-cffi), PyJWT | Băm mật khẩu chống dò tìm phần cứng, phát hành JWT chuẩn HS256 gắn định danh phiên phục vụ cơ chế thu hồi tức thì. |
| **CSDL & Truyền thông điệp** | PostgreSQL 16 (Alpine), Redis 7 (Alpine) | Lưu trữ dữ liệu nghiệp vụ phân tách 4 lược đồ và 4 tài khoản phân quyền riêng biệt; Redis 7 làm bộ nhớ đệm đặc trưng, danh sách thu hồi phiên và hàng đợi Redis Streams cho Outbox. |
| **AI / Học tăng cường & Đánh giá** | PyTorch 2.5+, Gymnasium 1.0+, Stable-Baselines3 | **PyTorch** là khung học sâu mã nguồn mở được dùng để xây dựng và **huấn luyện ngoại tuyến** mạng GNN-PPO trong môi trường giả lập tuân thủ chuẩn Gymnasium. |
| | NumPy 2.0+ | **NumPy** là thư viện tính toán ma trận hiệu năng cao bằng Python; hệ thống trích xuất trọng số sang bộ suy luận NumPy thuần giúp dịch vụ AI chạy trực tuyến cực nhẹ, phản hồi nhanh mà không cần cài đặt PyTorch trên máy chủ phục vụ. |
| | Shared LLM Gateway + Bộ chấm tất định dự phòng | Chấm câu trả lời tự luận Tầng 3–5 và phân tích sự cố theo tiêu chí Rubric, đồng thời hỗ trợ AI Authoring Copilot (Human-in-the-Loop) sinh bản nháp học liệu trong CMS (giới hạn chờ 15 giây cho chấm tự luận và 45 giây cho AI Copilot, kèm bộ nhớ đệm Redis 24 giờ, mạch ngắt đồng bộ đa dịch vụ và cơ chế dự phòng ngoại tuyến bảo đảm tính sẵn sàng liên tục). |
| **Đóng gói & Triển khai** | Docker Compose, Nginx (Non-Root), Caddy 2.8 (Alpine) | Đóng gói đồng bộ 8 container chạy thường trực (Cổng web Nginx, API Gateway, 4 dịch vụ Backend, PostgreSQL 16, Redis 7) cùng 1 container khởi tạo dữ liệu và 3 ổ đĩa bền vững ở môi trường cục bộ; bổ sung reverse proxy Caddy 2.8 tự động cấp chứng chỉ HTTPS (9 container) khi triển khai thử nghiệm trên Google Cloud Platform. |
| **Kiểm thử & Tự động hóa CI** | Pytest, Vitest 5, Playwright (Chromium) | Chạy kiểm thử đơn vị và tích hợp cho Backend/RL (Pytest), Frontend (Vitest) và kiểm thử luồng người dùng đầu–cuối trên trình duyệt thật (Playwright). |
| | Ruff, Mypy (Strict), ESLint 9, GitHub Actions | Kiểm tra chất lượng mã nguồn, định dạng, kiểm tra kiểu nghiêm ngặt cho Python/TypeScript và thực thi tự động toàn bộ chuỗi kiểm định khi đẩy mã nguồn. |

### 1.5.1. Cơ sở lựa chọn các công nghệ trọng yếu

Mỗi quyết định lựa chọn công nghệ trong Bảng 1.7 đều được cân nhắc dựa trên bài toán kỹ thuật đặc thù của Plumora thay vì chạy theo xu hướng:

- **Chọn React 19 + TypeScript thay vì mô hình web truyền thống tải lại trang từ máy chủ:** Giao diện của Plumora đòi hỏi trạng thái tương tác phức tạp ngay tại trình duyệt (kéo thả và phóng to thu nhỏ đồ thị tri thức 33 nút, trình diễn chuyển động sơ đồ vector theo từng bước, trình soạn thảo mã nguồn chia đôi khung kèm tô sáng khác biệt từng dòng và công cụ biên soạn Rubric trực tiếp). React 19 [9] kết hợp TypeScript bảo đảm phản hồi mượt mà và đồng bộ kiểu dữ liệu chặt chẽ với cấu trúc trả về của API.
- **Chọn FastAPI (Python 3.12) thay vì Node.js hay Java Spring Boot:** Việc thống nhất toàn bộ tầng xử lý nghiệp vụ trên FastAPI [8] và mô-đun Học tăng cường trên cùng hệ sinh thái Python 3.12 giúp tái sử dụng trực tiếp bộ cấu trúc đặc trưng 14 chiều và lớp kiểm chứng rào chắn sư phạm giữa quá trình huấn luyện mô phỏng với API phục vụ thực tế, loại bỏ hoàn toàn nguy cơ sai lệch logic do viết lại bằng hai ngôn ngữ khác nhau.
- **Chọn PostgreSQL 16 (4 lược đồ tách biệt) thay vì cơ sở dữ liệu phi quan hệ (MongoDB):** Hệ thống sử dụng PostgreSQL 16 [10] vì có nhiều ràng buộc toàn vẹn bắt buộc ở tầng dữ liệu như chỉ mục duy nhất có điều kiện cho một mục tiêu hoạt động, một bài thực hành kích hoạt hoặc một phiên bản mô hình đang chạy, cũng như giao dịch ACID đồng bộ giữa điểm năng lực và bảng hộp thư đi sự kiện. Kiểu dữ liệu JSONB tích hợp sẵn trong PostgreSQL đồng thời đáp ứng linh hoạt cấu trúc câu hỏi đa dạng và bảng tiêu chí Rubric mà không cần đánh đổi tính nhất quán giao dịch.
- **Chọn Redis 7 Streams thay vì Apache Kafka:** Với quy mô 4 dịch vụ nghiệp vụ và lưu lượng sự kiện ở mức vừa phải, Redis 7 Streams [11] đảm nhiệm trọn vẹn cả ba vai trò (bộ nhớ đệm đặc trưng 14 chiều, tập khóa thu hồi phiên JWT tức thì và hàng đợi truyền thông điệp hỗ trợ tái nhận sự kiện kẹt) trong một dịch vụ duy nhất gọn nhẹ, tránh gánh nặng tài nguyên và phức tạp vận hành của cụm ZooKeeper/KRaft và Kafka.
- **Chọn huấn luyện bằng PyTorch nhưng suy luận bằng NumPy thuần thay vì nạp PyTorch trực tiếp trên máy chủ API:** Nhúng toàn bộ thư viện PyTorch [12] vào container dịch vụ AI làm kích thước gói triển khai tăng thêm nhiều gigabyte và tiêu tốn bộ nhớ RAM khi khởi động. Trong khi đó, khâu suy luận trên đồ thị 33 nút chỉ thực hiện các phép nhân ma trận tuyến tính, hàm kích hoạt và chuẩn hóa lớp; việc biên dịch trọng số đã huấn luyện sang NumPy thuần giúp ảnh container gọn nhẹ, giảm độ trễ khởi động và giữ sai số số học ở mức cực nhỏ (không vượt quá 10⁻⁵).
