# Hướng dẫn Tự Triển khai `Plumora v11.9` Pilot (3–5 User) lên Google Cloud Platform

Tài liệu này hướng dẫn từng bước để bạn **tự tay cấu hình toàn bộ hạ tầng** từ đầu đến cuối, hiểu rõ từng lớp và giữ chi phí nằm gọn trong khoản **GCP Credits** sẵn có (0 VNĐ tiền túi).

## 0. Kiến trúc tổng thể

```text
3–5 Tester (Google OAuth) + Admin (/backoffice/login)
        │ HTTPS (:443) — <ten-cua-ban>.duckdns.org
        ▼
GCP VM (e2-small, 2 vCPU, 2 GB RAM, 25 GB pd-standard + 2 GB Swap, asia-southeast1)
  ├── caddy (:80/:443) ── Auto SSL Let's Encrypt, chặn /register, /internal, /docs
  ├── frontend (Nginx :8080, nội bộ) ── cache /assets/ immutable, proxy /api/
  ├── api-gateway (:8000, --workers 1, nội bộ)
  │     ├── user-auth-service (:8001, --workers 1)
  │     ├── content-kg-service (:8002, --workers 1)
  │     ├── assessment-grader-service (:8003, --workers 1) ──► Gemini API
  │     └── recommendation-ai-service (:8004, --workers 1) (NumPy, 0 GPU)
  ├── postgres:16-alpine (shared_buffers=128MB, max_connections=60)
  └── redis:7-alpine (maxmemory=128mb, noeviction, appendonly=yes)
```

---

## Bước 1 — Kiểm tra Billing & Cài cảnh báo ngân sách

1. Mở **GCP Console → Billing → Credits** xác nhận gói **Google Developer Program premium benefit** đang `Active`.
2. Mở **GCP Console → Billing → Budgets & alerts → Create Budget** đặt cảnh báo ở `$10`, `$20`, `$35` gửi về email của bạn.

---

## Bước 2 — Tạo VM `e2-small` (tránh bẫy tính phí ổ đĩa)

1. Vào **Compute Engine → VM instances → Create instance**:
   - **Name:** `plumora-pilot`
   - **Region / Zone:** `asia-southeast1` / `asia-southeast1-b` (Singapore, ping VN ~35ms)
   - **Machine type:** `e2-small` (2 vCPU, **2 GB RAM**) *(dư credit có thể chọn `e2-medium` 4 GB RAM)*
   - **Boot disk → Change:** Ubuntu `24.04 LTS`, size `25 GB`, **đổi Disk Type sang `Standard persistent disk` (`pd-standard`)** *(không để mặc định `pd-balanced`)*
   - **Identity and API access → Access scopes:** chọn **Set access for each API → Storage: `Read Write`** *(mặc định của Compute Engine là `Read Only`, sẽ bị lỗi `403` khi script cron tải bản backup lên GCS)*.
   - **Firewall:** tick `Allow HTTP traffic` (80) và `Allow HTTPS traffic` (443)
   - **IP:** giữ mặc định **Ephemeral IP** (không tốn phí giữ Static IP khi tắt máy).
2. *(Tùy chọn tiết kiệm ~40% credit):* Vào **Compute Engine → Instance schedules** tạo lịch bật `07:30` và tắt `23:30` giờ Việt Nam (`Asia/Ho_Chi_Minh`).

---

## Bước 3 — Tạo subdomain miễn phí DuckDNS & cập nhật IP tự động

1. Đăng nhập `https://www.duckdns.org` → tạo 1 subdomain, ví dụ `plumora-pilot` (`plumora-pilot.duckdns.org`), điền External IP của VM và lưu lại token.
2. SSH vào VM, cài cron tự cập nhật IP mỗi 5 phút:
   ```bash
   (crontab -l 2>/dev/null; echo "*/5 * * * * curl -fsS 'https://www.duckdns.org/update?domains=plumora-pilot&token=YOUR_TOKEN&ip=' >/dev/null") | crontab -
   ```

---

## Bước 4 — Cập nhật Google OAuth (chế độ Testing cho 3–5 người test)

1. Vào **Google Cloud Console → APIs & Services → OAuth consent screen**:
   - Giữ trạng thái **Testing** (không cần duyệt app).
   - Thêm `duckdns.org` vào **Authorized domains** (nếu được hỏi).
   - Tại mục **Test users**, thêm đúng **3–5 Gmail** của người tham gia thử nghiệm.
2. Vào **Credentials → OAuth 2.0 Client ID** (bạn đã tạo sẵn):
   - Tại **Authorized redirect URIs**, thêm dòng mới:
     ```text
     https://plumora-pilot.duckdns.org/api/v1/auth/oauth/google/callback
     ```

---

## Bước 5 — Chuẩn bị OS trên VM (2 GB Swap + Docker)

SSH vào VM và chạy lần lượt:

```bash
# 1. Tạo 2 GB Swap làm vùng đệm an toàn
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-plumora.conf
sudo sysctl --system

# 2. Cài Docker & Compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# Đăng xuất SSH và vào lại để nhận quyền nhóm docker
```

---

## Bước 6 — Clone repo, cấu hình `.env.prod` & khởi chạy

```bash
git clone https://github.com/diepvanhieu25-tech/plumora.git
cd plumora
cp .env.prod.example .env.prod
nano .env.prod
```

- Sinh mật khẩu/secret ngẫu nhiên ngay trên terminal:
  ```bash
  openssl rand -hex 32   # dùng cho JWT_SECRET_KEY
  openssl rand -hex 20   # dùng riêng cho từng biến *_DB_PASSWORD
  ```
- Điền đầy đủ `PLUMORA_DOMAIN`, `OAUTH_GOOGLE_CLIENT_ID`, `OAUTH_GOOGLE_CLIENT_SECRET`, `PLUMORA_LLM_API_KEY`.
- Giữ `ALLOW_LOCAL_REGISTER=false` và `DEFAULT_LEARNER_COHORT=pilot` (Caddy cũng chặn `/api/v1/auth/register` ở lớp ngoài).
- Khởi chạy stack production:
  ```bash
  docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
  docker compose --env-file .env.prod -f docker-compose.prod.yml ps
  ```

---

## Bước 7 — Tạo 1 tài khoản Admin duy nhất (không dùng mật khẩu demo)

```bash
read -rsp "Admin password (>= 12 chars): " ADMIN_PASS; echo
docker compose --env-file .env.prod -f docker-compose.prod.yml exec \
  -e PLUMORA_INIT_ADMIN_PW="$ADMIN_PASS" \
  user-auth-service \
  python -m app.modules.auth.create_admin_cli \
    --username plumora_admin \
    --password-env PLUMORA_INIT_ADMIN_PW \
    --display-name "Quản trị Pilot"
unset ADMIN_PASS
```

Đăng nhập quản trị tại: `https://plumora-pilot.duckdns.org/backoffice/login`.

---

## Bước 8 — Kiểm tra trước khi gửi link cho 3–5 người test

1. Mở `/backoffice/mlops/llm` (tab **Giám sát LLM** trong *Trung tâm AI Khuyến nghị*):
   - Xác nhận badge **Đã kết nối API** & **Circuit ổn định**.
   - Bấm **Kiểm tra kết nối (Ping)** → phải hiện **`Ping OK`** kèm độ trễ & số token.
2. Mở tab ẩn danh, truy cập `https://plumora-pilot.duckdns.org/login`:
   - Kiểm tra chỉ còn nút **Tiếp tục với Google** và form đăng nhập (không có tab Đăng ký mới).
   - Đăng nhập bằng 1 Gmail trong *Test users*, F5 phải giữ phiên (`__Host-plumora_session` qua HTTPS).
3. Mở **Google Cloud Console → Storage → Create bucket** tạo bucket **Standard, single-region `us-central1`** (Always Free 5 GB), điền tên bucket vào `GCS_BACKUP_BUCKET` trong `.env.prod`, rồi cài cron backup lúc 03:00 sáng:
   ```bash
   chmod +x scripts/backup_pg_to_gcs.sh scripts/export_pilot_raw_csv.sh
   (crontab -l 2>/dev/null; echo "0 3 * * * $HOME/plumora/scripts/backup_pg_to_gcs.sh >> $HOME/plumora_backup.log 2>&1") | crontab -
   ```

---

## Bước 9 — Xuất dữ liệu thực nghiệm & Tắt/Xóa VM sau khi xong

1. Xuất CSV thô cho khóa luận (learning curve, ZPD, quyết định RL, log LLM):
   ```bash
   ./scripts/export_pilot_raw_csv.sh
   ```
2. Kéo thư mục CSV trong `~/plumora_pilot_exports/` về máy cá nhân (qua `gcloud compute scp --recurse`).
3. Vào **Compute Engine → VM instances** xóa hẳn VM và ổ đĩa `plumora-pilot` để dừng tiêu thụ credit ngay lập tức.
