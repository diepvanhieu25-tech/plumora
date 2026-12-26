import type { CodeChallengeOut, EngineeringLabReviewSubmitResponse } from '../types'
import type { SyntaxTokenType } from './syntaxTokenizer'

export interface PersistedReviewSubmission {
  selectedLines: number[]
  selectedCauses: string[]
  explanation: string
  reviewResult: EngineeringLabReviewSubmitResponse
}

export function getInitialReviewState(
  challenge: CodeChallengeOut,
  isPracticeMode: boolean,
  persistedReview: PersistedReviewSubmission | null,
  restoredReview: EngineeringLabReviewSubmitResponse | null,
): {
  selectedLines: number[]
  selectedCauses: string[]
  explanation: string
  reviewResult: EngineeringLabReviewSubmitResponse | null
} {
  if (isPracticeMode) return { selectedLines: [], selectedCauses: [], explanation: '', reviewResult: null }
  if (persistedReview) {
    return {
      selectedLines: [...persistedReview.selectedLines],
      selectedCauses: [...persistedReview.selectedCauses],
      explanation: persistedReview.explanation,
      reviewResult: persistedReview.reviewResult,
    }
  }
  const saved = challenge.already_passed ? challenge.last_passed_review : null
  return {
    selectedLines: saved ? [...(saved.selected_lines ?? [])] : [],
    selectedCauses: saved ? [...(saved.selected_causes ?? [])] : [],
    explanation: saved?.review_explanation ?? '',
    reviewResult: restoredReview,
  }
}

export const REVIEW_TOKEN_COLOR_CLASS: Record<SyntaxTokenType, string> = {
  keyword: 'text-syntax-keyword font-semibold',
  string: 'text-syntax-string',
  number: 'text-syntax-number',
  comment: 'text-syntax-comment italic',
  function: 'text-syntax-function',
  operator: 'text-syntax-operator',
  plain: 'text-obsidian-ink',
}

export function buildRestoredReviewResult(
  challenge: CodeChallengeOut,
): EngineeringLabReviewSubmitResponse | null {
  const saved = challenge.last_passed_review
  if (!challenge.already_passed || !saved) return null
  return {
    attempt_id: 'restored-passed-review',
    idempotent_replay: true,
    passed: true,
    total_score: saved.overall_score ?? 1.0,
    line_score: saved.line_score ?? 1.0,
    cause_score: saved.cause_score ?? 1.0,
    rubric_score: saved.rubric_score ?? 0.75,
    grader_source: 'deterministic',
    line_feedback: {
      matched: saved.line_feedback?.matched ?? saved.selected_lines ?? [],
      missed: saved.line_feedback?.missed ?? [],
      extra: saved.line_feedback?.extra ?? [],
    },
    cause_feedback: {
      matched: saved.cause_feedback?.matched ?? saved.selected_causes ?? [],
      missed: saved.cause_feedback?.missed ?? [],
      extra: saved.cause_feedback?.extra ?? [],
    },
    tutor_feedback: saved.tutor_feedback ?? { summary: 'Bài làm đã đạt chuẩn trước đó.', criteria_results: [] },
    updated_competency: {
      depth_level_norm: challenge.current_depth_norm ?? 1.0,
      depth_label: 'Làm chủ',
      confidence: 0.95,
      stability_s: 6.0,
      retention_ebbinghaus: 1.0,
      highest_verified_tier: challenge.highest_verified_tier ?? 5,
    },
  }
}

export interface ReviewLabCopy {
  guideSteps: [string, string, string]
  artifactLabel: string
  causeSectionTitle: string
  explanationTitle: string
  explanationPlaceholder: string
  submitLabel: string
  submittingLabel: string
  passedSubmitLabel: string
  feedbackHeading: string
  passedBannerTitle: string
}

export function getReviewLabCopy(labType?: string | null): ReviewLabCopy {
  if (labType === 'incident_triage') {
    return {
      guideSteps: [
        '1. Chọn dòng nghi vấn trong log/mã nguồn sự cố',
        '2. Xác định nguyên nhân gốc rễ (Root Cause)',
        '3. Mô tả phương án xử lý & phòng ngừa (>= 25 ký tự, >= 6 từ)',
      ],
      artifactLabel: 'Log & Mã nguồn sự cố',
      causeSectionTitle: 'Bước 2 · Chọn nguyên nhân gốc rễ',
      explanationTitle: 'Bước 3 · Phương án xử lý sự cố & phòng ngừa',
      explanationPlaceholder:
        'Trình bày nguyên nhân gốc rễ dẫn tới sự cố và cách khắc phục triệt để trong hệ thống...',
      submitLabel: 'Nộp phương án Xử lý sự cố',
      submittingLabel: 'Đang chấm phương án...',
      passedSubmitLabel: 'Đã đạt chuẩn Xử lý sự cố',
      feedbackHeading: 'Kết quả chấm Xử lý sự cố',
      passedBannerTitle: 'Đã hoàn thành Thực hành Xử lý sự cố',
    }
  }

  return {
    guideSteps: [
      '1. Chọn dòng mã cần sửa trong PR Diff',
      '2. Chọn nguyên nhân lỗi kỹ thuật',
      '3. Viết nhận xét PR Review (>= 25 ký tự, >= 6 từ)',
    ],
    artifactLabel: 'Mã nguồn PR cần Review',
    causeSectionTitle: 'Bước 2 · Chọn nguyên nhân lỗi',
    explanationTitle: 'Bước 3 · Nhận xét PR Review chi tiết',
    explanationPlaceholder:
      'Giải thích rõ lỗi kỹ thuật tại dòng đã chọn và đề xuất đoạn mã sửa an toàn...',
    submitLabel: 'Nộp kết quả Review',
    submittingLabel: 'Đang chấm Review...',
    passedSubmitLabel: 'Đã đạt chuẩn PR Review',
    feedbackHeading: 'Kết quả chấm PR Review',
    passedBannerTitle: 'Đã hoàn thành Thực hành PR Review',
  }
}
