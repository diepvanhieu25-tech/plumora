# Sổ tay Vận hành & Khắc phục Sự cố Production GCP (`Plumora v11.9`)

Tài liệu này ghi lại **trạng thái triển khai thực tế (`24/12/2026`, mốc ban đầu `23c548c`; bản mới nhất trên `main` là `c780157` — PR `#22`, `27/12/2026`, Redis `128mb noeviction`)** của hệ thống **`Plumora v11.9` (`D-82`)** trên Google Cloud Platform (GCP), kèm quy trình cập nhật code, xử lý sự cố và dọn sạch tài nguyên sau buổi bảo vệ khóa luận.

> **Cảnh báo bảo mật:** Repo GitHub đang ở chế độ **Public** — **tuyệt đối không** ghi mật khẩu, API Key, OAuth Secret, token DuckDNS, địa chỉ IP thực hay tài khoản SSH cá nhân vào tài liệu này. Mọi giá trị nhạy cảm chỉ lưu trong file `.env.prod` (`chmod 600`) và `~/duckdns.sh` (`chmod 700`) trên VM.

---

## 1. Kiến trúc & Thông số Triển khai Thực tế (`24/12/2026`)

| Hạng mục | Cấu hình thực tế | Ghi chú an toàn / chi phí |
| :--- | :--- | :--- |
| **GCP Project** | `plumora-prod` (tạo mới, tách riêng khỏi `plumora-llm-prod`) | Gắn Billing Account có credit còn hạn tới **`25/07/2027`**; xóa trọn 1 Project sau bảo vệ |
| **Cảnh báo ngân sách** | 2 Budget (`Alerts only`):<br>1. `plumora-credit-watch` (**bỏ tích toàn bộ** Savings/Credits, mức **`₫600,000`**)<br>2. `plumora-real-money-alarm` (**tích toàn bộ** Savings/Credits, mức **`₫25,000`**) | Cảnh báo sớm tốc độ đốt credit và báo động ngay nếu bắt đầu trừ tiền túi |
| **Máy ảo (VM)** | `plumora-pilot` — **`e2-medium`** (2 vCPU / 1 core, 4 GB RAM), model **`Standard`** | **Không** dùng Spot/Preemptible VM; `asia-southeast1-b` (Singapore) |
| **Hệ điều hành & Ổ đĩa** | Ubuntu `24.04 LTS` (`x86/64`), **`25 GB pd-standard`** + **`2 GB` Swap** (`vm.swappiness=10`) | Đã tắt Snapshot schedule, bật `Delete boot disk when instance is deleted`, **không** cài Ops Agent |
| **Mạng & HTTPS** | Firewall mở `80/443`, **`Ephemeral IPv4`** (không dùng Static IP), tên miền **`https://plumora-pilot.duckdns.org`** | Caddy `2.8-alpine` tự cấp/gia hạn SSL Let's Encrypt; cron `~/duckdns.sh` (`@reboot sleep 20` & `*/5`) |
| **Xác thực (3 cổng)** | 1. **Google OAuth** (`plumora-prod`, *In production*, callback `/api/v1/auth/oauth/google/callback`)<br>2. **GitHub OAuth** (App riêng `Plumora Prod`, callback `/api/v1/auth/oauth/github/callback`)<br>3. **Đăng ký Email + OTP 6 số** (Gmail SMTP, `ALLOW_LOCAL_REGISTER=true`) | Trên VM đã comment 2 dòng `@blocked_register` trong `deploy/Caddyfile` để mở `/api/v1/auth/register` |
| **Quản trị (Admin)** | 1 tài khoản duy nhất **`plumora_admin`** tại `/backoffice/login` | Tạo qua `create_admin_cli.py` (mật khẩu `>= 12` ký tự, không dùng mật khẩu demo) |
| **Gemini AI** | API Key riêng **`plumora-prod-gemini-key`** (khóa *API restrictions* chỉ cho **`Generative Language API`**) | Model `gemini-3.8-flash`; trần ngày **`150 req / 100,000 tokens`**; `GCS_BACKUP_BUCKET=` (backup cục bộ `₫0`) |

### Kết quả Nghiệm thu Live (`24/12/2026`)
- **Docker Stack:** `9/9` container `Up (healthy)` (`docker-compose.prod.yml`, PostgreSQL `16`, Redis `7`, 4 microservices `--workers 1`, API Gateway, Frontend Nginx, Caddy).
- **Bảo mật biên:** `https://plumora-pilot.duckdns.org/docs` trả **`403 Forbidden`**.
- **LLM Gateway Ping:** `Ping kiểm tra kết nối` → `gemini-3.8-flash` — **`Thành công`**, `27 tokens`, **`1953ms`**.
- **Tải thực tế:** CPU utilization peak **`< 40%`**. *(Khuyến nghị vận hành: 15–25 người học/xem lộ trình đồng thời, 8–12 người nộp tự luận/Lab Sandbox đồng thời, 5–10 người học kỹ/ngày theo trần AI hiện tại).*
- **Đăng nhập & Dữ liệu:** Đã mở test thực tế đủ 3 cổng và ghi nhận dữ liệu người dùng thật trong Admin.
- **Backup tự động:** Cron `0 15 * * *` (`22:00` giờ VN) chạy `$HOME/plumora/scripts/backup_pg_to_gcs.sh`, lưu cục bộ tại `$HOME/plumora_backups/` (giữ 14 ngày).

---

## 2. Lịch trình Vận hành & Tiết kiệm Credit (`24/12/2026 → 09/01/2027`)

| Mốc thời gian | Việc cần làm | Trạng thái VM `plumora-pilot` |
| :--- | :--- | :--- |
| **`24/12 – 25/12/2026`** | Cho nhóm bạn test thật, theo dõi `/backoffice/mlops/llm` và CPU | **START** khi có người test, **STOP** qua đêm |
| **`26/12/2026`** | **Demo cho GVHD** | **START** trước ít nhất `15–30` phút, kiểm tra Ping LLM xanh |
| **`01/01 – 03/01/2027`** | Chạy xuất 5 file CSV thô & tải backup về máy cá nhân để viết báo cáo (nộp trước **`04/01/2027`**) | **STOP** từ `03/01` → `07/01` (chỉ tốn tiền giữ đĩa, `₫0` tiền máy & IP) |
| **`08/01 – 09/01/2027`** | **Bảo vệ khóa luận (`09/01/2027`)** — bật ổn định từ chiều `08/01` | Giữ **ON** qua sáng `09/01`, bảo vệ xong thì tải export lần cuối & **Shut down Project** |

- **Cách STOP/START:** GCP Console (`plumora-prod`) → **Compute Engine → VM instances** → chọn `plumora-pilot` → **STOP** hoặc **START**. Sau khi **START**, đợi ~`60` giây để cron `@reboot` đẩy IP mới lên DuckDNS và 9 container tự khởi động.
- **Dự phòng 0% rủi ro ngày bảo vệ:** Giữ sẵn bản Docker local (`localhost:3000`) trên laptop phòng trường hợp mạng phòng hội đồng mất ổn định.

---

## 3. Quy trình Cập nhật Code & `.env.prod` trên VM

> **Mẹo chống ngắt dòng Web SSH:** Trên trình duyệt SSH của GCP, không dán lệnh quá dài có dấu `\`. Luôn dán từng dòng ngắn gọn.

### 3.1. Cập nhật code mới từ nhánh `main`
Vì `deploy/Caddyfile` trên VM đã sửa bỏ chặn `@blocked_register`, cần khôi phục tạm trước khi `git pull` rồi áp dụng lại:

```bash
cd ~/plumora
git checkout -- deploy/Caddyfile
git pull origin main
sed -i '/blocked_register/s/^/# /' deploy/Caddyfile
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
docker builder prune -f && docker image prune -f
docker compose --env-file .env.prod -f docker-compose.prod.yml ps
```

### 3.2. Cập nhật biến môi trường trong `.env.prod`
Ví dụ khi có đông bạn test cùng ngày và cần nâng hạn mức AI (`PLUMORA_LLM_DAILY_REQ_LIMIT=400`, `PLUMORA_LLM_DAILY_TOKEN_LIMIT=300000`):

```bash
cd ~/plumora && nano .env.prod
```
Lưu file (`Ctrl + O` → `Enter` → `Ctrl + X`), rồi áp dụng lại container (không cần rebuild):

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d
```

---

## 4. Xử lý Sự cố Thường gặp (Troubleshooting Runbook)

| Triệu chứng | Nguyên nhân thường gặp | Lệnh / Cách xử lý nhanh |
| :--- | :--- | :--- |
| **Vào domain không được sau khi vừa `START` VM** | Ephemeral IP mới chưa kịp cập nhật lên DuckDNS hoặc DNS còn cache | Đợi `60s`, hoặc vào SSH chạy: `~/duckdns.sh` và kiểm tra `docker compose --env-file .env.prod -f docker-compose.prod.yml ps` |
| **Lỗi `502 Bad Gateway` hoặc 1 container tự restart** | Một service backend chưa `healthy` hoặc crash do lỗi runtime | Xem log: `docker compose --env-file .env.prod -f docker-compose.prod.yml logs --tail=80 <ten-service>` (ví dụ `api-gateway`, `assessment-grader-service`, `caddy`) và xem RAM: `docker stats --no-stream` |
| **AI chuyển sang chấm cục bộ (`DeterministicRubricGrader`)** | Chạm trần ngày (`150 req` / `100,000 tokens`), Gemini timeout hoặc Circuit Breaker mở | Mở `/backoffice/mlops/llm`: xem bộ đếm ngày, lỗi gần nhất, bấm **Reset Circuit** & **Ping**. Nếu hết trần ngày thì tăng giới hạn ở `.env.prod` (mục 3.2) |
| **Quên hoặc cần đổi mật khẩu Admin `plumora_admin`** | Cần xoay mật khẩu mới (`>= 12` ký tự) và thu hồi token cũ | Chạy từng dòng ngắn (xem khối lệnh ngay dưới bảng) |
| **Docker báo `permission denied`** | Phiên SSH mới chưa nhận nhóm `docker` | Chạy `newgrp docker` hoặc đóng tab SSH rồi mở lại |
| **Đầy dung lượng ổ đĩa `25 GB`** | Tích tụ Docker build cache / image cũ sau nhiều lần rebuild | Kiểm tra `df -h /` rồi chạy `docker builder prune -f && docker image prune -f` |
| **Cần xoay token DuckDNS** | Nghi lộ token hoặc đổi token trên trang DuckDNS | Tạo token mới tại `duckdns.org`, cập nhật lại trong `~/duckdns.sh` (`chmod 700 ~/duckdns.sh`) rồi chạy thử `~/duckdns.sh` |

**Khối lệnh ngắn đổi/tạo lại mật khẩu Admin (`plumora_admin`) — dán lần lượt từng dòng:**
```bash
read -rsp "Mat khau Admin (>=12 ky tu): " PW; echo
```
```bash
C=plumora-user-auth-service
```
```bash
M=app.modules.auth.create_admin_cli
```
```bash
A="--username plumora_admin --password-env PW"
```
```bash
docker exec -e PW="$PW" $C python -m $M $A
```
```bash
unset PW C M A
```
*(Thành công khi in ra `OK: Admin account ready (username=plumora_admin, role=admin, ...)`).*

---

## 5. Xuất Dữ liệu CSV, Backup/Restore & Dọn sạch sau `09/01/2027`

### 5.1. Xuất 5 file CSV thô cho báo cáo khóa luận & tải về máy cá nhân
```bash
cd ~/plumora && ./scripts/export_pilot_raw_csv.sh
tar -czf ~/pilot_export.tar.gz ~/plumora_pilot_exports ~/plumora_backups
```
Trên cửa sổ SSH trình duyệt GCP → bấm nút **Download file** (góc trên bên phải) → nhập đường dẫn:
```text
/home/<SSH_USER>/pilot_export.tar.gz
```
*(Thay `<SSH_USER>` bằng tên user hiển thị trước dấu `@` trên terminal SSH).*

### 5.2. Khôi phục nhanh PostgreSQL từ bản backup `.sql.gz`
```bash
ls -lh ~/plumora_backups/
```
*(Thay `<BACKUP_FILE>` bằng file cần khôi phục; kiểm tra `DB_USER` và `DB_NAME` trong `.env.prod` nếu khác mặc định `plumora_app` / `plumora_prod`)*:
```bash
gunzip -c ~/plumora_backups/<BACKUP_FILE>.sql.gz | docker exec -i plumora-postgres psql -U plumora_app -d plumora_prod
```

### 5.3. Dọn sạch tuyệt đối về `₫0` sau buổi bảo vệ (`09/01/2027`)
1. Chạy lại mục **5.1** và xác nhận đã mở được 5 file CSV cùng file `.sql.gz` trên máy tính cá nhân.
2. Trên **GCP Console**, kiểm tra góc trên bên trái đang chọn đúng Project **`plumora-prod`**.
3. Vào menu trái (☰) → **IAM & Admin → Settings** → bấm **Shut down** và xác nhận đóng trọn Project **`plumora-prod`**.
   - Thao tác này xóa đồng loạt VM, Disk, IP, và API Key thuộc `plumora-prod` — không lo bỏ sót tài nguyên chạy ngầm.
   - Project cũ `plumora-llm-prod` và số credit còn dư tới **`25/07/2027`** vẫn được giữ nguyên.
