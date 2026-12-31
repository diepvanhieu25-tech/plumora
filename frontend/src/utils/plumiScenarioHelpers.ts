import type {
  ActiveView,
  FitAdvisorBlueprintOut,
  FitAdvisorResponse,
  V2RecommendationResponse,
} from '../types'
import type { PlumiNudge } from './plumiScenarios'

export const PLUMI_MODE_LABELS: Record<string, string> = {
  Learn_New: 'Lý thuyết',
  Deep_Probe: '5 tầng',
  Code_Practice: 'Lab',
  Spaced_Review: 'Ôn tập',
}

export const PLUMI_MODE_CTA: Record<string, string> = {
  Learn_New: 'Học Lý thuyết Ngay',
  Deep_Probe: 'Vào Đào sâu 5 tầng',
  Code_Practice: 'Mở Thực hành Lab',
  Spaced_Review: 'Ôn tập Nhanh Ngay',
}

export const FOCUS_VIEWS = new Set<ActiveView>([
  'playbook',
  'depth_probe',
  'code_sandbox',
  'placement',
  'onboarding_discover',
])

export const CLUSTER_VI: Record<string, string> = {
  core: 'Nền tảng SE',
  backend: 'Backend',
  frontend: 'Frontend',
  devops: 'DevOps',
  data_engineering: 'Data Eng',
  testing_qa: 'QA / Testing',
}

export function getFocusStageIndex(activeView: ActiveView): 1 | 2 | 3 | null {
  if (activeView === 'playbook') return 1
  if (activeView === 'depth_probe') return 2
  if (activeView === 'code_sandbox') return 3
  return null
}

export function getFocusGuidance(
  activeView: ActiveView,
  rec: V2RecommendationResponse | null,
  conceptTitle?: string,
) {
  const topic = conceptTitle?.trim() || rec?.recommended_action?.title || ''
  const topicTag = topic ? `«${topic}»` : 'bài này'
  if (activeView === 'playbook') {
    return {
      headline: topic ? `Chặng 1/3 · Đọc Playbook «${topic}»` : 'Chặng 1/3 · Nắm vững Lý thuyết & Kiến trúc',
      guidance: `Nắm luồng kiến trúc chính của ${topicTag} và đạt >= 80% câu kiểm nhanh cuối bài để mở khóa phần Đào sâu 5 tầng nhé.`,
    }
  }
  if (activeView === 'depth_probe') {
    return {
      headline: topic ? `Chặng 2/3 · Đào sâu «${topic}»` : 'Chặng 2/3 · Đào sâu 5 tầng bản chất',
      guidance: `Bạn đang kiểm chứng bản chất của ${topicTag}. Vượt Tầng 5 (>= 75%) là mở ngay Engineering Lab thực chiến — cần gợi ý thì mở khung Gia sư trong bài làm.`,
    }
  }
  if (activeView === 'code_sandbox') {
    return {
      headline: topic ? `Chặng 3/3 · Lab «${topic}»` : 'Chặng 3/3 · Thực hành Engineering Lab',
      guidance: `Chặng cuối của ${topicTag}! Đọc kỹ yêu cầu rồi chạy thử từng bước cho tới khi xanh hết test để chốt 100% Làm chủ.`,
    }
  }
  if (activeView === 'placement') {
    return {
      headline: 'Định vị năng lực đầu vào',
      guidance: 'Mình kiểm tra nhanh kiến thức nền (tối đa 6 câu) để bạn khỏi phải học lại những bài đã vững.',
    }
  }
  if (activeView === 'onboarding_discover') {
    return {
      headline: 'Chẩn đoán mục tiêu nghề nghiệp',
      guidance: 'Trò chuyện 4 câu ngắn cùng Plumi (thêm 5 câu nhanh nếu bạn đã có nền) để khởi tạo lộ trình phù hợp nhất.',
    }
  }
  return {
    headline: rec?.recommended_action?.title ?? 'Đang tập trung học tập',
    guidance: rec?.recommended_action?.reason_vi ?? 'Plumi đang ghi nhận tiến độ để cập nhật bước kế tiếp.',
  }
}

export function buildPlumiTransitionNudge(
  nextRec: V2RecommendationResponse | null,
  progressVersion: number,
  nextTrack?: FitAdvisorBlueprintOut | null,
  advisor?: FitAdvisorResponse | null,
): PlumiNudge | null {
  if (!nextRec) return null
  const key = `tr-${progressVersion}`
  if (nextRec.status === 'completed') {
    return {
      key,
      badge: 'Hoàn thành 100% mục tiêu',
      text: nextTrack ? `Nhánh kế tiếp phù hợp nhất: ${nextTrack.title}` : 'Sẵn sàng chọn chuyên ngành kế tiếp',
      tone: 'default',
    }
  }
  if (
    nextRec.status === 'active' &&
    nextRec.domain_slug === 'se_adaptive' &&
    Boolean(nextRec.se_phase1_transition_pending)
  ) {
    return {
      key,
      badge: 'Hoàn thành Pha 1 (6/6 Core Spine)',
      text: nextTrack
        ? `Mở Pha 2 · Gợi ý: ${nextTrack.title}`
        : 'Đã mở khóa 5 nhánh chuyên sâu Pha 2',
      tone: 'default',
    }
  }
  const act = nextRec.recommended_action
  if (act?.learning_mode === 'Spaced_Review') {
    return { key, badge: 'Ưu tiên ôn Ebbinghaus', text: act.title, tone: 'alert' }
  }
  if (advisor?.should_suggest_pivot) {
    return {
      key,
      badge: 'Gợi ý điều chỉnh hướng học',
      text: nextTrack
        ? `Thử cân nhắc nhánh ${nextTrack.title} (${nextTrack.fit_score_pct}% phù hợp)`
        : 'Nhánh hiện tại đang khá nặng — bấm để xem gợi ý nhẹ hơn',
      tone: 'alert',
    }
  }
  if (!act) return null
  if (act.learning_mode === 'Deep_Probe') return { key, badge: 'Mở khóa Đào sâu 5 tầng', text: act.title, tone: 'default' }
  if (act.learning_mode === 'Code_Practice') return { key, badge: 'Đạt hiểu bản chất · Mở Lab', text: act.title, tone: 'default' }
  return { key, badge: 'Mở chủ đề kế tiếp', text: act.title, tone: 'default' }
}
