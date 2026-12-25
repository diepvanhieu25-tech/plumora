# Plumora Backend (`v11.9` — Clean Architecture · 4 Microservices + API Gateway)

## Cấu trúc Thư mục Chuẩn (Directory Map)

Mọi tệp trong `backend/` tuân thủ phân tầng cố định (`<= 550 LOC/file`) và **được kiểm tra tự động trong CI** bởi `tests/architecture/test_arch_clean_layers.py`, `test_arch_code_size_guard.py`, `test_arch_schema_role_isolation.py`, `test_arch_v11_content_quality.py`:

```text
backend/
├── alembic.ini                       # Cấu hình Alembic Migrations (0001–0008)
├── alembic/
│   ├── env.py                        # Kết nối Base.metadata + app.core.config.settings
│   └── versions/                     # 0001_v4_baseline .. 0008_v11_9_llm_observability
├── app/
│   ├── main.py                       # In-process FastAPI harness cho pytest
│   ├── core/                         # Cấu hình và observability (config.py, observability.py)
│   ├── shared/                       # Ports/Contracts, Redis Streams Outbox, Ebbinghaus & rl_checkpoint.py (SHA-256)
│   ├── db/                           # base.py, session.py, models.py, migrations.py, v11..v11_9_schema_upgrade.py, redis_pool.py, uow.py
│   ├── middleware/                   # Request ID, exception handlers, security headers
│   ├── dependencies/                 # FastAPI Depends (auth.py + Ghost-JWT, db.py)
│   ├── seed/                         # master_se_dag.json, 5 cụm SE, 33 diagrams, 275 câu hỏi, 33 labs, 6 blueprints
│   └── modules/                      # 4 Bounded Contexts (auth, content, assessment, recommendation)
└── services/                         # 4 microservice entrypoints + api_gateway.py + _runtime.py
```

## Lệnh Thường dùng

```bash
cd backend
uv sync --frozen
uv run ruff check .
uv run mypy app services tests
uv run pytest                     # 258 tests (gồm architecture guards, v11 parity, OTP, LLM observability)

# Alembic Migrations (0001–0008)
uv run alembic upgrade head
uv run alembic current
```
