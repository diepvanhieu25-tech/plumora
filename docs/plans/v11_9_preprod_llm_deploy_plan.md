# Kế hoạch G1 — `Plumora v11.9`: Pre-Production Hardening, Giám sát LLM cho Admin & Bộ Triển khai GCP Pilot (`D-82`)

- **Phiên bản:** `Plumora v11.9` (`D-82`, nhánh `feat/v11-9-preprod-hardening-llm-monitor-gcp`, tách từ `main` `820658c`)
- **Trạng thái Gate 1:** **APPROVED (`2026-12-24`)** bởi người dùng qua `/goal`.
- **Mục tiêu:** Rà soát & loại bỏ các hardcode/lỗ hổng vận hành trước khi deploy lên Google Cloud (GCP) cho đợt thử nghiệm 3–5 người dùng thật (*Pilot Study*), bổ sung tab **Giám sát LLM** trong *Trung tâm AI Khuyến nghị*, vá lỗi đồng bộ Circuit Breaker & `qa_internal` Online RL, và cung cấp bộ cấu hình/tài liệu triển khai GCP tối ưu chi phí.

## 1. Tiêu chí Chấp nhận (`AC-V11.9-01..12`)

| Mã AC | Nhóm | Mô tả & Điều kiện Kiểm chứng |
| :--- | :--- | :--- |
| **`AC-V11.9-01`** | Hardcode & Compose | `docker-compose.yml` dùng `${FRONTEND_ORIGIN:-http://localhost:3000}` thay vì gán cứng `localhost`; forward đủ `PLUMORA_LLM_DAILY_REQ_LIMIT`, `PLUMORA_LLM_DAILY_TOKEN_LIMIT`, `PLUMORA_LLM_TIMEOUT_S`, `ALLOW_LOCAL_REGISTER`, `REQUIRE_PILOT_INVITE_CODE`. |
| **`AC-V11.9-02`** | Gateway & Nginx Security | Khi `APP_ENV=production`: CORS chỉ cho phép duy nhất `settings.frontend_origin`; tắt `/docs`, `/redoc`, `/openapi.json` trên Gateway & 4 microservices; thêm `Strict-Transport-Security`. Gateway tăng timeout `90s` cho `/online-rl/micro-batch`. `nginx.conf` dùng `server_name _;`, giữ nguyên `X-Forwarded-Proto` từ proxy trước, `proxy_read_timeout 95s` (nâng lên `110s` tại PR `#22`), và cache `immutable` cho `/assets/`. |
| **`AC-V11.9-03`** | Auth Guard & Admin CLI | Bổ sung cờ `ALLOW_LOCAL_REGISTER` (trả `403 LOCAL_REGISTER_DISABLED` khi tắt; UI ẩn tab đăng ký/hướng dẫn Google Sign-In) & `REQUIRE_PILOT_INVITE_CODE` (`403 PILOT_INVITE_REQUIRED`). Tạo CLI `python -m app.modules.auth.create_admin_cli` tạo Admin production an toàn (mật khẩu `>= 12` ký tự, chặn `PlumoraDemo#2026`, không in mật khẩu). |
| **`AC-V11.9-04`** | Online RL Parity | `online_rl.py` lọc nhất quán `cohort_type NOT IN ('demo', 'qa_internal', 'legacy_archive')` ở cả bước đếm `buf_count` lẫn truy vấn `candidate_pool`. |
| **`AC-V11.9-05`** | Migration `0008` | Thêm cột `error_summary VARCHAR(240) NULL` trên `rec_ai_svc.llm_usage_logs` (Alembic `0008_v11_9_llm_observability`, registry `0018_v11_9_llm_observability`, idempotent cả SQLite & PostgreSQL, cấp quyền `rec_ai_svc_user`). |
| **`AC-V11.9-06`** | Shared LLM Circuit Breaker | `SharedLlmGatewayAdapter` đồng bộ trạng thái `consecutive_failures` & `circuit_open_until` qua Redis (có fallback bộ nhớ); thêm `reset_circuit_breaker()` (giữ nguyên bộ đếm quota ngày); tính `tokens_total` fallback từ `prompt_tokens + completion_tokens`; lưu `error_summary` ngắn đã làm sạch (không lộ API key/prompt). |
| **`AC-V11.9-07`** | Admin LLM Observability API & UI | 3 endpoint bảo vệ `AdminUser`: `GET /api/v2/admin/llm-observability`, `POST /api/v2/admin/llm-observability/reset-circuit`, `POST /api/v2/admin/llm-observability/ping`. Frontend thêm tab thứ 4 **`Giám sát LLM`** (`/backoffice/mlops/llm`) trong *Trung tâm AI Khuyến nghị* hiển thị KPI, quota, chi phí ước tính, phân rã theo tính năng, bảng log gần nhất, nút Ping & Reset Circuit. |
| **`AC-V11.9-08`** | GCP Pilot Compose & Caddy | `docker-compose.prod.yml` tách biệt hoàn toàn khỏi dev: shared backend image, `--workers 1`, chỉ `caddy` mở `80/443`, `postgres` (`shared_buffers=128MB`, `max_connections=60`), `redis` (`128mb`, `noeviction`, AOF), `SEED_DEMO_ACCOUNTS=false`, `ALLOW_LOCAL_REGISTER=false`, `DEFAULT_LEARNER_COHORT=pilot`, `deploy/Caddyfile` auto HTTPS & chặn `/api/v1/auth/register`, `/api/v2/internal*`, `/docs`, `/redoc`, `/openapi.json`. |
| **`AC-V11.9-09`** | Env Template & Scripts | `.env.prod.example` đầy đủ không chứa secret thật; `scripts/backup_pg_to_gcs.sh` & `scripts/export_pilot_raw_csv.sh` pass `bash -n`. |
| **`AC-V11.9-10`** | Hướng dẫn Deploy GCP | `docs/engineering/DEPLOY_GCP_PILOT.md` hướng dẫn từng bước tiếng Việt (Billing, `e2-small` `pd-standard` + 2GB Swap, DuckDNS, Google OAuth Testing Mode, `.env.prod`, Admin CLI, Ping LLM, GCS backup, raw CSV export & tắt/xóa VM). |
| **`AC-V11.9-11`** | CI & Live Verification | Docker local rebuild (`8/8` healthy, Alembic `0008`), `./scripts/ci_check.sh && git diff --check` **7/7 PASS**, config check `docker-compose.prod.yml`, Live Chromium audit `1280×800` & `390×844` trên `/backoffice/mlops/llm` (`0` console errors, `0` HTTP `>= 500`, `0px` tràn ngang). |
| **`AC-V11.9-12`** | Gate 3 & Boundary | Independent Gate 3 4-Axis Review `PASS` (`0 Critical / 0 High / 0 Medium`); **dừng trước Gate 4** (chưa commit/push/merge `main`). |

## 2. Hợp đồng API Mới (`AdminUser` — RBAC `403` với vai trò khác)

- `GET /api/v2/admin/llm-observability?limit=40` (`1 <= limit <= 100`)
  - Trả về `{ runtime, summary_24h, summary_all, by_feature, recent_logs, pricing_note }`.
- `POST /api/v2/admin/llm-observability/reset-circuit`
  - Đặt lại `consecutive_failures` & `circuit_open_until` trên Redis + bộ nhớ cục bộ (không xóa quota ngày). Trả về `{ reset: true, runtime }`.
- `POST /api/v2/admin/llm-observability/ping`
  - Gửi 1 yêu cầu JSON siêu nhẹ (`max_tokens=512`, `reasoning_effort="low"`, `timeout_s=15.0`, `caller_feature="admin_llm_ping"`). Trả về `{ ok, status, model_name, latency_ms, tokens_total, error_summary, runtime }`.
- `GET /api/v1/auth/providers` (mở rộng tương thích ngược)
  - Thêm `local_register_enabled: bool`, `require_pilot_invite_code: bool`.

## 3. Chiến lược Kiểm thử & Giới hạn Kiến trúc

- Tuân thủ nghiêm ngặt giới hạn `<= 550 LOC/file` (backend & frontend architecture guards).
- Không dùng giá trị mặc định phá vỡ các test hiện có ở môi trường `development`/`test` (các khóa bảo mật chặt chỉ kích hoạt khi `APP_ENV=production` hoặc khi bật cờ env tương ứng).
- Backend unit test: `backend/tests/test_v11_9_preprod_hardening_and_llm_monitor.py`.
- Frontend unit test: `frontend/src/__tests__/v11_9_admin_llm_monitor.test.tsx`.
