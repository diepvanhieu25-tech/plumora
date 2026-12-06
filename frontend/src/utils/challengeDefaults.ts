import type { CodeLanguage } from '../types/expert'

export function defaultStarterForLanguage(lang: CodeLanguage): string {
  if (lang === 'sql') return 'SELECT id, name FROM items;'
  if (lang === 'javascript') return 'function solve(x) {\n  return x;\n}\n'
  return 'def solve(x):\n    return x\n'
}

export function defaultSolutionForLanguage(lang: CodeLanguage): string {
  if (lang === 'sql') return 'SELECT id, name FROM items ORDER BY id ASC;'
  if (lang === 'javascript') return 'function solve(x) {\n  return x * 2;\n}\n'
  return 'def solve(x):\n    return x * 2\n'
}

export function extractTestResultsFromError(err: unknown) {
  if (err && typeof err === 'object' && 'detail' in err) {
    const detail = (err as { detail?: { test_results?: unknown } }).detail
    if (Array.isArray(detail?.test_results)) {
      return detail.test_results
    }
  }
  return []
}

export function defaultReviewLabConfig(): Record<string, unknown> {
  return {
    artifact_filename: 'review_target.py',
    pr_summary: 'Rà soát đoạn mã dưới đây để tìm dòng lỗi và nguyên nhân gốc.',
    artifact_lines: [
      'def process_request(item):',
      '    # TODO: kiểm tra biên và xử lý an toàn',
      '    return item',
    ],
    buggy_lines: [2],
    root_cause_options: [
      { id: 'missing_validation', label: 'Thiếu kiểm tra đầu vào / xử lý ngoại lệ an toàn' },
      { id: 'cosmetic_naming', label: 'Đặt tên biến chưa ngắn gọn' },
    ],
    correct_causes: ['missing_validation'],
    rubric_criteria: [
      {
        name: 'Chỉ ra đúng nguyên nhân và cách khắc phục',
        weight: 1.0,
        required_keywords: ['kiểm tra', 'an toàn'],
        socratic_hint: 'Dòng lỗi đang bỏ qua kiểm tra điều kiện nào?',
      },
    ],
    reference_explanation: 'Cần kiểm tra đầu vào an toàn và xử lý ngoại lệ rõ ràng trước khi trả kết quả.',
    allow_code_sandbox_fallback: false,
  }
}
