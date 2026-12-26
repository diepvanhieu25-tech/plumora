import { apiExpertDryRunCodeChallenge } from '../api'
import type { CopilotApplyOptions } from '../components/expert/AiAuthoringCopilotDrawer'
import type {
  CodeLanguage,
  EngineeringLabType,
  ExpertCodeTestCase,
  ExpertCopilotDraftResponse,
} from '../types/expert'

export function buildLabPayloadFromDraft(lab: Record<string, unknown>) {
  const testCases: ExpertCodeTestCase[] = Array.isArray(lab.test_cases)
    ? lab.test_cases.map((tc, i) => {
        const item = (tc ?? {}) as Record<string, unknown>
        return {
          name: String(item.name ?? `case_${i + 1}`),
          call: String(item.call ?? ''),
          expected: item.expected,
          is_hidden: Boolean(item.is_hidden),
          ...(typeof item.setup_sql === 'string' && item.setup_sql.trim()
            ? { setup_sql: item.setup_sql }
            : {}),
        }
      })
    : []
  return {
    title: String(lab.title ?? ''),
    language: (lab.language as CodeLanguage) ?? 'python',
    lab_type: (lab.lab_type as EngineeringLabType | undefined) ?? 'code_fix',
    lab_config:
      lab.lab_config && typeof lab.lab_config === 'object'
        ? (lab.lab_config as Record<string, unknown>)
        : undefined,
    prompt: String(lab.prompt ?? ''),
    buggy_starter_code: String(lab.buggy_starter_code ?? ''),
    solution_code: String(lab.solution_code ?? ''),
    test_cases: testCases,
    timeout_ms: Number(lab.timeout_ms ?? 3000),
    memory_limit_mb: Number(lab.memory_limit_mb ?? 128),
    setup_sql: typeof lab.setup_sql === 'string' ? lab.setup_sql : undefined,
  }
}

/** Validate Questions (prompt length, MCQ options, Rubric weight sum == 1.0, keywords) & Lab Sandbox BEFORE writing any DB row. */
export async function preflightValidateCopilotBundle(
  draft: ExpertCopilotDraftResponse['draft'],
  options: CopilotApplyOptions,
): Promise<void> {
  if (options.applyQuestions) {
    for (const rawQ of draft.questions ?? []) {
      const q = rawQ as Record<string, unknown>
      const tier = Number(q.depth_tier ?? 1)
      const prompt = String(q.prompt ?? '').trim()
      if (prompt.length < 5) {
        throw new Error(
          `Câu hỏi Tầng ${tier}: nội dung đề bài quá ngắn (cần tối thiểu 5 ký tự). Chưa lưu bản nháp.`,
        )
      }
      const rub = (q.rubric && typeof q.rubric === 'object' ? q.rubric : null) as Record<
        string,
        unknown
      > | null
      if (String(q.task_type ?? '') === 'mcq') {
        const opts = (q.options && typeof q.options === 'object' ? q.options : null) as Record<
          string,
          string
        > | null
        const entries = opts ? Object.entries(opts) : []
        const keys = entries.map(([k]) => k.toUpperCase())
        const correct = String(q.correct_option_key ?? '').toUpperCase()
        const hasEmptyOpt = entries.some(([, v]) => !String(v ?? '').trim())
        if (keys.length < 2 || !keys.includes(correct) || hasEmptyOpt) {
          throw new Error(
            `Câu hỏi Tầng ${tier} (MCQ): thiếu lựa chọn, có phương án rỗng hoặc đáp án đúng không hợp lệ. Chưa lưu bản nháp.`,
          )
        }
      } else {
        if (!rub || !Array.isArray(rub.criteria) || rub.criteria.length === 0) {
          throw new Error(
            `Câu hỏi Tầng ${tier}: thiếu tiêu chí chấm Rubric. Chưa lưu bản nháp.`,
          )
        }
        const refExp = String(rub.reference_explanation ?? '').trim()
        if (refExp.length < 5) {
          throw new Error(
            `Câu hỏi Tầng ${tier}: đáp án chuẩn tham chiếu (reference_explanation) không được để trống (tối thiểu 5 ký tự). Chưa lưu bản nháp.`,
          )
        }
        for (const rawCrit of rub.criteria) {
          const c = (rawCrit ?? {}) as Record<string, unknown>
          if (!String(c.name ?? '').trim()) {
            throw new Error(
              `Câu hỏi Tầng ${tier}: có tiêu chí Rubric chưa đặt tên. Chưa lưu bản nháp.`,
            )
          }
          const kws = Array.isArray(c.required_keywords)
            ? c.required_keywords.map((k) => String(k ?? '').trim()).filter(Boolean)
            : []
          if (kws.length === 0) {
            throw new Error(
              `Câu hỏi Tầng ${tier}: tiêu chí '${String(c.name ?? '')}' thiếu từ khóa bắt buộc (required_keywords). Chưa lưu bản nháp.`,
            )
          }
        }
        const wSum = rub.criteria.reduce(
          (sum, c) => sum + Number(((c ?? {}) as Record<string, unknown>).weight ?? 0),
          0,
        )
        if (Math.abs(wSum - 1.0) > 1e-4) {
          throw new Error(
            `Câu hỏi Tầng ${tier}: tổng trọng số Rubric đang là ${(wSum * 100).toFixed(2)}% (cần đúng 100%). Chưa lưu bản nháp.`,
          )
        }
      }
    }
  }
  const lab = draft.engineering_lab as Record<string, unknown> | undefined
  if (options.applyLab && lab && typeof lab.title === 'string' && lab.title.trim()) {
    try {
      await apiExpertDryRunCodeChallenge(buildLabPayloadFromDraft(lab))
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Lỗi không xác định'
      throw new Error(
        `Kiểm thử Engineering Lab thất bại (chưa tạo bản nháp): ${reason}`,
      )
    }
  }
}
