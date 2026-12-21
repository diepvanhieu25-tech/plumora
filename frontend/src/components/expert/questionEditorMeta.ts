import type { ExpertTaskType } from '../../types/expert'
import type { RubricRow } from './ExpertRubricEditorPanel'

export const DEPTH_TIER_META: Array<{
  tier: number
  short: string
  desc: string
  defaultTask: ExpertTaskType
}> = [
  { tier: 1, short: 'Tầng 1: What', desc: 'Khái niệm & Mô hình', defaultTask: 'mcq' },
  { tier: 2, short: 'Tầng 2: How', desc: 'Cơ chế Vận hành', defaultTask: 'mcq' },
  { tier: 3, short: 'Tầng 3: Pitfalls', desc: 'Sự cố & Code Review', defaultTask: 'troubleshooting' },
  {
    tier: 4,
    short: 'Tầng 4: Trade-offs',
    desc: 'Thay đổi Ràng buộc',
    defaultTask: 'constraint_shifting',
  },
  { tier: 5, short: 'Tầng 5: Internals', desc: 'Nội tại & Teach-back', defaultTask: 'teach_back' },
]

export const TASK_TYPE_OPTIONS: Array<{ value: ExpertTaskType; label: string }> = [
  { value: 'mcq', label: 'Trắc nghiệm 4 phương án (Tầng 1–2)' },
  { value: 'troubleshooting', label: 'Xử lý sự cố (Troubleshooting)' },
  { value: 'code_review', label: 'Đánh giá mã nguồn (Code Review)' },
  { value: 'constraint_shifting', label: 'Thay đổi ràng buộc (Constraint Shifting)' },
  { value: 'teach_back', label: 'Giải thích ngược (Teach-back)' },
]

export function defaultRubricRows(): RubricRow[] {
  return [
    { name: 'Xác định đúng nguyên nhân / cơ chế cốt lõi', weight: 0.5, keywords: '', socratic_hint: '' },
    { name: 'Đề xuất giải pháp & phân tích đánh đổi', weight: 0.5, keywords: '', socratic_hint: '' },
  ]
}

export function serializeQuestionSnapshot(state: {
  depthTier: number
  taskType: ExpertTaskType
  prompt: string
  mcqOptions: { A: string; B: string; C: string; D: string }
  correctOptionKey: 'A' | 'B' | 'C' | 'D'
  criteria: RubricRow[]
  refExp: string
}): string {
  return JSON.stringify(state)
}
