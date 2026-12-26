"""Deterministic SE-grade structured Draft fallback for AI Authoring Copilot."""

from __future__ import annotations

from typing import Any

from app.modules.content.expert_schemas import ExpertCopilotDraftRequest


def build_deterministic_draft(payload: ExpertCopilotDraftRequest, slug: str) -> dict[str, Any]:
    """Deterministic SE-grade structured Draft fallback when LLM API key is absent or times out."""
    title = payload.title.strip()
    cluster = payload.sdlc_cluster

    playbook_md = (
        f"## 1. Mô hình Tư duy & Bài toán Doanh nghiệp\n"
        f"**{title}** là khái niệm cốt lõi thuộc cụm **{cluster}** trong quy trình phát triển phần mềm hiện đại. "
        "Kỹ sư cần hiểu rõ cơ chế vận hành nội tại, giới hạn tài nguyên và tác động lên tính sẵn sàng của hệ thống.\n\n"
        f"## 2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc\n"
        f"Khi áp dụng **{title}**, luồng xử lý đi qua 3 lớp: tiếp nhận yêu cầu, kiểm tra bất biến trạng thái và "
        "ghi nhận kết quả có thể quan sát (observability). Luôn ưu tiên tính nhất quán và khả năng khôi phục lỗi rõ ràng.\n\n"
        f"## 3. Thực hành Production & Bẫy Phổ biến\n"
        "> [!WARNING] Lỗi phổ biến khi triển khai vội vàng\n"
        f"Bỏ qua kiểm soát biên (timeout/idempotency/validation) trong **{title}** dẫn đến lỗi lan truyền (cascading failure) "
        "khi lưu lượng tăng đột biến. Luôn đo lường độ trễ p95/p99 sau mỗi lần thay đổi.\n\n"
        "## 4. Từ khóa Tự học & Nguồn Chuẩn\n"
        f"- **Từ khóa:** `{title}`, `timeout`, `idempotency`, `circuit breaker`, `p95 latency`.\n"
        "- **Nguồn tham khảo:** Tài liệu thiết kế hệ thống chuẩn sản xuất và SRE Workbook.\n\n"
        "## 5. Câu hỏi Kiểm chứng Nhanh\n"
        f"1. Điều gì xảy ra nếu thành phần phụ thuộc của {title} bị chậm 5 giây?\n"
        "2. Làm sao kiểm chứng thay đổi này không gây hồi quy (regression) trên môi trường staging?\n"
    )

    diagram_dsl = {
        "title": f"Luồng Kiến trúc: {title}",
        "nodes": [
            {"id": "client", "label": "Client / Caller", "role": "client"},
            {"id": "core", "label": title, "role": "service"},
            {"id": "store", "label": "State / Storage", "role": "database"},
            {"id": "obs", "label": "Metrics & Logs", "role": "infra"},
        ],
        "edges": [
            {"from": "client", "to": "core", "label": "1. Request + Idempotency Key"},
            {"from": "core", "to": "store", "label": "2. Atomic Check & Persist"},
            {"from": "core", "to": "obs", "label": "3. Emit Telemetry & Response"},
        ],
        "steps": [
            {
                "step": 1,
                "active_nodes": ["client", "core"],
                "caption": f"Client khởi tạo yêu cầu có trace_id gửi tới {title}.",
            },
            {
                "step": 2,
                "active_nodes": ["core", "store"],
                "caption": f"{title} kiểm tra điều kiện tiên quyết và cập nhật nguyên tử vào kho lưu trữ.",
            },
            {
                "step": 3,
                "active_nodes": ["core", "obs"],
                "caption": "Phát metrics/logs phục vụ quan sát độ trễ p95 và trả phản hồi chuẩn.",
            },
        ],
        "failure_scenario": {
            "trigger_label": f"Giả lập sự cố: Tắc nghẽn lưu trữ của {title}",
            "failed_node": "store",
            "impact": "Timeout lan truyền nếu thiếu circuit breaker hoặc bounded retry.",
            "mitigation": "Áp dụng timeout cứng, backoff có jitter và cơ chế fallback an toàn.",
        },
        "micro_checks": [
            {
                "id": f"mc-{slug}-1",
                "prompt": f"Khi tầng phụ thuộc của {title} bị treo, biện pháp nào ngăn sập toàn hệ thống?",
                "options": {
                    "A": "Retry vô hạn không có độ trễ",
                    "B": "Timeout cứng kết hợp Circuit Breaker và Fallback",
                    "C": "Tắt toàn bộ log để giảm tải CPU",
                    "D": "Tăng kích thước payload lên gấp đôi",
                },
                "correct_key": "B",
                "explanation": "Timeout cứng + Circuit Breaker giúp cắt lỗi nhanh và bảo vệ luồng xử lý chính.",
                "review_section": "2. Cơ chế Cốt lõi & Đánh đổi Kiến trúc",
            },
            {
                "id": f"mc-{slug}-2",
                "prompt": f"Trong vận hành thực tế của {title}, tiêu chí nào giúp giữ hệ thống ổn định?",
                "options": {
                    "A": "Kiểm tra điều kiện biên đầu vào và theo dõi độ trễ p95/p99",
                    "B": "Bỏ qua bước kiểm thử tự động khi triển khai gấp",
                    "C": "Dùng một kết nối cơ sở dữ liệu duy nhất cho mọi tiến trình",
                    "D": "Tắt mọi cơ chế cảnh báo lỗi hệ thống",
                },
                "correct_key": "A",
                "explanation": "Xác thực biên dữ liệu kết hợp giám sát p95/p99 giúp phát hiện sớm suy giảm trước khi lan rộng.",
                "review_section": "3. Thực hành Production & Bẫy Phổ biến",
            },
        ],
    }

    questions = [
        {
            "depth_tier": 1,
            "task_type": "mcq",
            "prompt": f"Mục tiêu kỹ thuật cốt lõi khi thiết kế {title} trong hệ thống thực tế là gì?",
            "options": {
                "A": "Bỏ qua kiểm thử để đẩy nhanh tốc độ triển khai",
                "B": "Đảm bảo tính đúng đắn, quan sát được và chịu lỗi có kiểm soát",
                "C": "Gộp mọi thành phần vào một hàm duy nhất",
                "D": "Chỉ tối ưu cho dữ liệu mẫu nhỏ trên máy cá nhân",
            },
            "correct_option_key": "B",
            "rubric": None,
        },
        {
            "depth_tier": 2,
            "task_type": "mcq",
            "prompt": f"Trong kiến trúc vận hành thực tế, thành phần nào quyết định trực tiếp tính ổn định của {title}?",
            "options": {
                "A": "Tăng số vòng retry vô hạn không có backoff",
                "B": "Tắt hoàn toàn log lỗi để giảm I/O",
                "C": "Timeout cứng, kiểm tra điều kiện biên và ghi nhận telemetry",
                "D": "Lưu trạng thái quan trọng thuần trên biến cục bộ không kiểm soát",
            },
            "correct_option_key": "C",
            "rubric": None,
        },
        {
            "depth_tier": 3,
            "task_type": "troubleshooting",
            "prompt": (
                f"Hệ thống sử dụng {title} đột ngột tăng độ trễ p95 gấp 10 lần trên production. "
                "Hãy trình bày quy trình khoanh vùng nguyên nhân gốc và phương án giảm thiểu an toàn."
            ),
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [
                    {
                        "name": "Khoanh vùng bằng Telemetry",
                        "weight": 0.4,
                        "required_keywords": ["latency", "log", "metric"],
                        "socratic_hint": "Bạn sẽ dựa vào chỉ số quan sát nào trước khi sửa code?",
                    },
                    {
                        "name": "Giảm thiểu & Bảo vệ hệ thống",
                        "weight": 0.6,
                        "required_keywords": ["timeout", "fallback", "rollback"],
                        "socratic_hint": "Làm sao chặn lỗi lan truyền ngay lập tức trong khi điều tra?",
                    },
                ],
                "reference_explanation": (
                    "Kiểm tra metrics/logs để tách lỗi ứng dụng với tắc nghẽn phụ thuộc, sau đó áp dụng "
                    "timeout, fallback hoặc rollback phiên bản gây hồi quy."
                ),
            },
        },
        {
            "depth_tier": 4,
            "task_type": "constraint_shifting",
            "prompt": (
                f"Khi lưu lượng tăng gấp 20 lần và không thể mở rộng thêm tài nguyên DB trong 24 giờ, "
                f"bạn sẽ đánh đổi thiết kế nào cho {title}?"
            ),
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [
                    {
                        "name": "Giảm tải & Backpressure",
                        "weight": 0.5,
                        "required_keywords": ["cache", "rate", "queue"],
                        "socratic_hint": "Làm sao cắt tải thừa trước khi nó đánh sập tầng lưu trữ?",
                    },
                    {
                        "name": "Đánh đổi Consistency & Latency",
                        "weight": 0.5,
                        "required_keywords": ["trade-off", "consistency", "latency"],
                        "socratic_hint": "Bạn chấp nhận đánh đổi chỉ số nào để giữ hệ thống sống?",
                    },
                ],
                "reference_explanation": (
                    "Áp dụng caching, rate limit hoặc xử lý bất đồng bộ qua queue để hấp thụ spike, chấp nhận eventual consistency tạm thời."
                ),
            },
        },
        {
            "depth_tier": 5,
            "task_type": "teach_back",
            "prompt": (
                f"Hãy giải thích bằng ngôn ngữ đơn giản cho kỹ sư mới: vì sao {title} quan trọng "
                "và sai lầm kiến trúc nào cần tránh ngay từ ngày đầu?"
            ),
            "options": None,
            "correct_option_key": None,
            "rubric": {
                "criteria": [
                    {
                        "name": "Mô hình tư duy cốt lõi",
                        "weight": 0.5,
                        "required_keywords": ["nguyên lý", "biên", "lỗi"],
                        "socratic_hint": "Định nghĩa một câu cốt lõi nhất của chủ đề này là gì?",
                    },
                    {
                        "name": "Bài học chống lỗi lan truyền",
                        "weight": 0.5,
                        "required_keywords": ["kiểm thử", "timeout", "bảo vệ"],
                        "socratic_hint": "Sai lầm kinh điển nhất khiến hệ thống sụp đổ là gì?",
                    },
                ],
                "reference_explanation": (
                    "Trình bày rõ nguyên lý bảo vệ biên dữ liệu, timeout rõ ràng và kiểm thử tự động các kịch bản lỗi."
                ),
            },
        },
    ]

    lab_type = payload.lab_type
    lang = payload.language
    if lab_type in ("pr_review", "incident_triage"):
        is_incident = lab_type == "incident_triage"
        engineering_lab: dict[str, Any] = {
            "title": f"{'Xử lý sự cố' if is_incident else 'Review PR'}: {title}",
            "language": lang,
            "lab_type": lab_type,
            "prompt": (
                f"Phân tích {'log sự cố production' if is_incident else 'Pull Request thay đổi'} liên quan tới {title}, "
                "chỉ ra dòng gây lỗi, nguyên nhân gốc và giải pháp khắc phục."
            ),
            "buggy_starter_code": "",
            "solution_code": "",
            "test_cases": [],
            "lab_config": {
                "pr_branch": f"fix/{slug}-guard",
                "pr_author": "se-engineer",
                "incident_severity": "SEV-2" if is_incident else "",
                "service_name": f"{slug}-svc" if is_incident else "",
                "alert_metric": "p95_latency_ms > 2500" if is_incident else "",
                "artifact_lines": [
                    f"1 | # Module: {title}",
                    "2 | def handle_request(payload):",
                    "3 |     result = call_downstream(payload, timeout=None)  # BUG: unbounded wait",
                    "4 |     return result.json()",
                    "5 | # END",
                ],
                "buggy_lines": [3],
                "root_cause_options": [
                    {"id": "missing_timeout", "label": "Thiếu timeout cứng khi gọi phụ thuộc"},
                    {"id": "wrong_port", "label": "Sai cổng mạng cấu hình mặc định"},
                ],
                "correct_causes": ["missing_timeout"],
                "rubric_criteria": [
                    {
                        "name": "Bổ sung timeout và xử lý lỗi biên",
                        "weight": 1.0,
                        "required_keywords": ["timeout", "retry", "fallback"],
                        "socratic_hint": "Cần đặt giới hạn thời gian và phương án dự phòng như thế nào?",
                    }
                ],
            },
        }
    elif lang == "javascript":
        engineering_lab = {
            "title": f"Code Fix & Bảo vệ biên (JS): {title}",
            "language": "javascript",
            "lab_type": "code_fix",
            "prompt": (
                f"Một tiện ích JavaScript cho {title} quên kiểm tra timeout và phần tử rỗng. "
                "Hãy sửa hàm `validateAndNormalize(items, timeoutMs)` để xử lý an toàn."
            ),
            "buggy_starter_code": (
                "function validateAndNormalize(items, timeoutMs) {\n"
                "  return items.map((x) => x.trim().toLowerCase());\n"
                "}\n"
            ),
            "solution_code": (
                "function validateAndNormalize(items, timeoutMs) {\n"
                "  if (timeoutMs <= 0 || timeoutMs > 3000) return [];\n"
                "  return items\n"
                "    .filter((x) => typeof x === 'string' && x.trim().length > 0)\n"
                "    .map((x) => x.trim().toLowerCase());\n"
                "}\n"
            ),
            "test_cases": [
                {
                    "name": "normalize_valid_items",
                    "call": "validateAndNormalize([' API ', '', '  DB'], 1000)",
                    "expected": ["api", "db"],
                    "is_hidden": False,
                },
                {
                    "name": "reject_invalid_timeout",
                    "call": "validateAndNormalize(['API'], 0)",
                    "expected": [],
                    "is_hidden": True,
                },
            ],
        }
    elif lang == "sql":
        engineering_lab = {
            "title": f"SQL Fix & Lọc an toàn: {title}",
            "language": "sql",
            "lab_type": "code_fix",
            "prompt": (
                f"Truy vấn SQL cho {title} quên lọc bản ghi `active = 1` và sắp xếp theo `item_name`. "
                "Hãy sửa câu lệnh SELECT trả về danh sách tên đang hoạt động."
            ),
            "setup_sql": (
                "CREATE TABLE items (item_name TEXT, active INTEGER);"
                "INSERT INTO items VALUES ('api-gw', 1), ('legacy', 0), ('auth-svc', 1);"
            ),
            "buggy_starter_code": "SELECT item_name FROM items;\n",
            "solution_code": "SELECT item_name FROM items WHERE active = 1 ORDER BY item_name ASC;\n",
            "test_cases": [
                {
                    "name": "only_active_sorted",
                    "call": "SELECT_ACTIVE",
                    "expected": [["api-gw"], ["auth-svc"]],
                    "is_hidden": False,
                },
                {
                    "name": "only_active_with_extra_row",
                    "call": "SELECT_ACTIVE_EXTRA",
                    "expected": [["alpha"], ["beta"]],
                    "setup_sql": (
                        "CREATE TABLE items (item_name TEXT, active INTEGER);"
                        "INSERT INTO items VALUES ('beta', 1), ('dead', 0), ('alpha', 1);"
                    ),
                    "is_hidden": True,
                },
            ],
        }
    else:
        engineering_lab = {
            "title": f"Code Fix & Bảo vệ biên: {title}",
            "language": lang,
            "lab_type": "code_fix",
            "prompt": (
                f"Một PR triển khai tiện ích cho {title} quên kiểm tra đầu vào rỗng và giới hạn timeout. "
                "Hãy sửa hàm `validate_and_normalize(items, timeout_ms)` để xử lý an toàn."
            ),
            "buggy_starter_code": (
                "def validate_and_normalize(items, timeout_ms):\n"
                "    return [x.strip().lower() for x in items]\n"
            ),
            "solution_code": (
                "def validate_and_normalize(items, timeout_ms):\n"
                "    if timeout_ms <= 0 or timeout_ms > 3000:\n"
                "        return []\n"
                "    return [x.strip().lower() for x in items if isinstance(x, str) and x.strip()]\n"
            ),
            "test_cases": [
                {
                    "name": "normalize_valid_items",
                    "call": "validate_and_normalize([' API ', '', '  DB'], 1000)",
                    "expected": ["api", "db"],
                    "is_hidden": False,
                },
                {
                    "name": "reject_invalid_timeout",
                    "call": "validate_and_normalize(['API'], 0)",
                    "expected": [],
                    "is_hidden": True,
                },
            ],
        }

    return {
        "concept_slug": slug,
        "title": title,
        "sdlc_cluster": cluster,
        "tier": payload.tier,
        "lifecycle_status": "draft",
        "lesson_markdown": playbook_md,
        "diagram_dsl_json": diagram_dsl,
        "questions": questions,
        "engineering_lab": engineering_lab,
    }
