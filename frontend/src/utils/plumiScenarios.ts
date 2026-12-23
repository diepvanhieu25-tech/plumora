import type {
  ActiveView,
  FitAdvisorBlueprintOut,
  FitAdvisorResponse,
  UserLearningPathResponse,
  V2RecommendationResponse,
  V2RecommendedAction,
} from '../types'
import type { MascotMood } from '../components/ui/PlumoraMascot'
import { resolveLearnerNextMission } from './learnerMissionResolver'
import { getDomainDisplayName } from './learningUiFormatters'

function getTotalClusterAttempts(
  rec: V2RecommendationResponse | null | undefined,
): number {
  const stats = rec?.cluster_attempt_stats
  if (!stats) return 0
  let total = 0
  for (const entry of Object.values(stats)) {
    total += entry.total ?? 0
  }
  return total
}

function hasMeasuredClusterTelemetry(
  rec: V2RecommendationResponse | null | undefined,
): boolean {
  if (!rec) return false
  const stats = rec.cluster_attempt_stats
  if (stats && Object.keys(stats).length > 0) {
    return getTotalClusterAttempts(rec) > 0
  }
  const rates = rec.cluster_pass_rates
  if (!rates || Object.keys(rates).length === 0) return false
  return Object.values(rates).some((rate) => rate !== 0.5)
}

export type PlumiScenarioId =
  | 'discovery'
  | 'no_goal'
  | 'focus_in_progress'
  | 'locked_other_goal'
  | 'completed'
  | 'pre_placement'
  | 'ebbinghaus_review'
  | 'pivot_suggested'
  | 'zpd_fatigue'
  | 'se_cross_domain'
  | 'active_guiding'

export interface PlumiNudge {
  key: string
  badge: string
  text: string
  tone?: 'default' | 'alert'
}

export interface PlumiScenarioInput {
  activeView: ActiveView
  domainSlug: string
  conceptSlug: string
  activePath: UserLearningPathResponse | null
  rec: V2RecommendationResponse | null
  advisor: FitAdvisorResponse | null
  discoveryCompleted: boolean
  bootstrapSettled?: boolean
  placementCompleted: boolean
  sePlacementCompleted?: boolean
  learnedCount: number
  needsReviewCount: number
  isLockedByOtherGoal: boolean
}

export type PlumiPrimaryActionType =
  | 'discovery' | 'choose_goal' | 'placement' | 'navigate_rec'
  | 'open_roadmap' | 'open_active_goal_roadmap' | 'switch_goal_next_track' | 'open_hub' | 'dismiss'

export interface PlumiScenarioModel {
  scenarioId: PlumiScenarioId
  mood: MascotMood
  statusCaption: string
  goalSummary: string
  isFocus: boolean
  isSeAdaptive: boolean
  isFatigued: boolean
  focusStageIndex: 1 | 2 | 3 | null
  headline: string
  guidanceText: string
  primaryCtaLabel: string
  primaryActionType: PlumiPrimaryActionType
  navNudge: PlumiNudge | null
  showPlannedSteps: boolean
  showDecisionFactors: boolean
  showSnooze: boolean
  alternativeAction: V2RecommendedAction | null
  pivotCandidate: FitAdvisorBlueprintOut | null
  pivotReason: string | null
  nextTrack: FitAdvisorBlueprintOut | null
  seCrossDomainAction: V2RecommendedAction | null
}

export const PLUMI_MODE_LABELS: Record<string, string> = {
  Learn_New: 'Lý thuyết',
  Deep_Probe: '5 tầng',
  Code_Practice: 'Lab',
  Spaced_Review: 'Ôn tập',
}

const PLUMI_MODE_CTA: Record<string, string> = {
  Learn_New: 'Học Lý thuyết Ngay',
  Deep_Probe: 'Vào Đào sâu 5 tầng',
  Code_Practice: 'Mở Thực hành Lab',
  Spaced_Review: 'Ôn tập Nhanh Ngay',
}

const FOCUS_VIEWS = new Set<ActiveView>([
  'playbook',
  'depth_probe',
  'code_sandbox',
  'placement',
  'onboarding_discover',
])

const CLUSTER_VI: Record<string, string> = {
  core: 'Nền tảng SE',
  backend: 'Backend',
  frontend: 'Frontend',
  devops: 'DevOps',
  data_engineering: 'Data Eng',
  testing_qa: 'QA / Testing',
}

function getFocusStageIndex(activeView: ActiveView): 1 | 2 | 3 | null {
  if (activeView === 'playbook') return 1
  if (activeView === 'depth_probe') return 2
  if (activeView === 'code_sandbox') return 3
  return null
}

function getFocusGuidance(activeView: ActiveView, rec: V2RecommendationResponse | null) {
  if (activeView === 'playbook') {
    return {
      headline: 'Chặng 1/3 · Nắm vững Lý thuyết & Kiến trúc',
      guidance: 'Đọc playbook và đạt >= 80% Kiểm tra nhanh cuối bài để mở khóa Đào sâu 5 tầng.',
    }
  }
  if (activeView === 'depth_probe') {
    return {
      headline: 'Chặng 2/3 · Đào sâu 5 tầng bản chất',
      guidance: 'Hoàn tất đến Tầng 5 (>= 75%) để xác lập Hiểu bản chất và mở khóa Thực hành Lab.',
    }
  }
  if (activeView === 'code_sandbox') {
    return {
      headline: 'Chặng 3/3 · Thực hành Engineering Lab',
      guidance: 'Vượt qua toàn bộ kiểm thử trong Lab để chốt 100% Mastery và mở khóa chủ đề kế tiếp.',
    }
  }
  if (activeView === 'placement') {
    return {
      headline: 'Định vị năng lực đầu vào',
      guidance: 'Hệ thống đang đo nhanh kiến thức nền (tối đa 6 câu) để bỏ qua phần đã vững và đặt đúng điểm xuất phát.',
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

function makeScenario(
  base: Pick<PlumiScenarioModel, 'goalSummary' | 'isSeAdaptive'>,
  overrides: Partial<PlumiScenarioModel> &
    Pick<PlumiScenarioModel, 'scenarioId' | 'mood' | 'statusCaption' | 'headline' | 'guidanceText' | 'primaryCtaLabel' | 'primaryActionType'>,
): PlumiScenarioModel {
  return {
    isFocus: false,
    isFatigued: false,
    focusStageIndex: null,
    navNudge: null,
    showPlannedSteps: false,
    showDecisionFactors: false,
    showSnooze: false,
    alternativeAction: null,
    pivotCandidate: null,
    pivotReason: null,
    nextTrack: null,
    seCrossDomainAction: null,
    ...base,
    ...overrides,
  }
}

export function resolvePlumiScenario(input: PlumiScenarioInput): PlumiScenarioModel {
  const {
    activeView,
    domainSlug,
    activePath,
    rec,
    advisor,
    discoveryCompleted,
    bootstrapSettled = true,
    placementCompleted,
    sePlacementCompleted = true,
    learnedCount,
    needsReviewCount,
    isLockedByOtherGoal,
  } = input

  const isFocus = FOCUS_VIEWS.has(activeView)
  const isSeAdaptive =
    activePath?.path_mode === 'se_adaptive' ||
    activePath?.goal_blueprint_slug === 'fresher-se-core'
  const action = rec?.recommended_action ?? null
  const isFatigued = (rec?.session_fatigue_signal ?? 0) >= 0.5
  const incompleteTracks = (advisor?.blueprints ?? []).filter(
    (b) => !b.is_completed && !b.is_active && b.path_mode !== 'se_adaptive',
  )
  const nextTrack = incompleteTracks.find((b) => b.is_recommended_next) ?? incompleteTracks[0] ?? null
  const pivotCandidate = advisor?.should_suggest_pivot ? nextTrack : null
  const pivotReason = advisor?.should_suggest_pivot
    ? (advisor.pivot_reason_vi ??
      'Một số chủ đề gần đây đang có độ khó cao. Plumi gợi ý cân nhắc hướng phù hợp hơn với thế mạnh hiện tại.')
    : null

  const mission = resolveLearnerNextMission({
    activePath,
    rec,
    discoveryCompleted,
    bootstrapSettled,
    placementCompleted,
    learnedCount,
    hasMeasuredTelemetry: hasMeasuredClusterTelemetry(rec),
  })

  const goalSummary = isSeAdaptive
    ? `SE Toàn diện · ${
        rec?.se_phase === 'specialization'
          ? `GĐ 2 Đào sâu ${rec.recommended_cluster ? CLUSTER_VI[rec.recommended_cluster] ?? rec.recommended_cluster : ''}`.trim()
          : 'GĐ 1 Nền tảng lõi'
      }`
    : activePath
      ? `${getDomainDisplayName(activePath.domain_slug)} · ${activePath.goal_nodes_mastered}/${activePath.goal_nodes_total} chủ đề`
      : domainSlug
        ? getDomainDisplayName(domainSlug)
        : 'Chưa chọn mục tiêu'

  const base = { goalSummary, isSeAdaptive }

  const seCrossDomainAction =
    isSeAdaptive &&
    activeView === 'domain_roadmap' &&
    rec?.status === 'active' &&
    action?.target_domain_slug &&
    action.target_domain_slug !== domainSlug
      ? action
      : null

  // 1. Focus Mode (quiet nudge & non-disruptive CTA during active work)
  if (isFocus) {
    const focusInfo = getFocusGuidance(activeView, rec)
    const isOnboarding = activeView === 'onboarding_discover'
    return makeScenario(base, {
      scenarioId: 'focus_in_progress',
      mood: 'guiding',
      statusCaption: isOnboarding ? 'Đang định hướng' : 'Đang tập trung',
      isFocus: true,
      isFatigued,
      focusStageIndex: getFocusStageIndex(activeView),
      headline: focusInfo.headline,
      guidanceText: focusInfo.guidance,
      primaryCtaLabel: isOnboarding ? 'Tiếp tục định hướng' : 'Tiếp tục bài hiện tại',
      primaryActionType: 'dismiss',
    })
  }

  // 2. Discovery
  if (mission.stage === 'discovery') {
    return makeScenario(base, {
      scenarioId: 'discovery',
      mood: 'guiding',
      statusCaption: 'Khởi tạo lộ trình',
      headline: 'Chẩn đoán sở thích & mục tiêu nghề nghiệp',
      guidanceText:
        'Trò chuyện 4 câu ngắn cùng Plumi (thêm 5 câu nhanh nếu đã có nền) để xác định đúng chuyên ngành khởi đầu.',
      primaryCtaLabel: 'Bắt đầu cùng Plumi',
      primaryActionType: 'discovery',
      navNudge: {
        key: 'discovery',
        badge: 'Bước 1 · Khởi tạo lộ trình',
        text: 'Trò chuyện nhanh cùng Plumi để chọn đúng nhánh khởi đầu',
      },
    })
  }

  // 2b. No Active Goal (user skipped discovery or has not chosen a track yet — never default to backend)
  if (mission.stage === 'no_goal' && activeView === 'domains') {
    return makeScenario(base, {
      scenarioId: 'no_goal',
      mood: 'guiding',
      statusCaption: 'Chưa chọn mục tiêu',
      headline: 'Chọn mục tiêu để Plumi khởi tạo lộ trình',
      guidanceText:
        'Hãy chọn một mục tiêu chuyên ngành hoặc lộ trình SE Toàn diện để hệ thống định hướng từng chủ đề tối ưu cho bạn.',
      primaryCtaLabel: 'Chọn mục tiêu học tập',
      primaryActionType: 'choose_goal',
      navNudge: {
        key: 'no-goal',
        badge: 'Chưa chọn mục tiêu',
        text: 'Chọn mục tiêu nghề nghiệp hoặc trò chuyện nhanh cùng Plumi',
      },
    })
  }

  // 3. Viewing another domain roadmap outside active goal
  if (isLockedByOtherGoal && activePath) {
    const activeDomTitle = getDomainDisplayName(activePath.domain_slug)
    const viewingTitle = getDomainDisplayName(domainSlug)
    return makeScenario(base, {
      scenarioId: 'locked_other_goal',
      mood: 'guiding',
      statusCaption: 'Xem nhánh tham khảo',
      headline: `Bạn đang xem nhánh ${viewingTitle} (ngoài mục tiêu chính)`,
      guidanceText: `Mục tiêu đang theo hiện tại là ${activeDomTitle}. Bạn có thể quay về lộ trình chính hoặc chuyển mục tiêu sang ${viewingTitle} bất kỳ lúc nào.`,
      primaryCtaLabel: 'Quay lại mục tiêu chính',
      primaryActionType: 'open_active_goal_roadmap',
      navNudge: {
        key: `locked-${domainSlug}-${activePath.domain_slug}`,
        badge: 'Đang xem nhánh tham khảo',
        text: `Mục tiêu chính hiện tại: ${activeDomTitle}`,
      },
    })
  }

  // 4. Completed 100% (#9)
  if (rec?.status === 'completed') {
    return makeScenario(base, {
      scenarioId: 'completed',
      mood: 'celebrating',
      statusCaption: 'Hoàn thành 100%',
      headline: 'Chúc mừng! Bạn đã đạt 100% mục tiêu hiện tại',
      guidanceText:
        'Lộ trình đã chuyển sang chế độ Duy trì trí nhớ Ebbinghaus. Plumi đã chọn lộ trình kế tiếp phù hợp nhất dựa trên các chủ đề bạn đã làm chủ.',
      primaryCtaLabel: nextTrack ? 'Bắt đầu lộ trình kế tiếp' : 'Chọn mục tiêu tiếp theo',
      primaryActionType: 'switch_goal_next_track',
      nextTrack,
      navNudge: {
        key: `completed-${rec.domain_slug}-${nextTrack?.domain_slug ?? 'hub'}`,
        badge: 'Hoàn thành 100% mục tiêu',
        text: nextTrack
          ? `Gợi ý kế tiếp: ${nextTrack.title} (${nextTrack.fit_score_pct}% phù hợp)`
          : 'Sẵn sàng chọn chuyên ngành tiếp theo',
      },
    })
  }

  // 5. Pre-Placement (supports both focused domains & se_adaptive Core Spine)
  if (activePath && learnedCount === 0 && ((!isSeAdaptive && !placementCompleted) || (isSeAdaptive && sePlacementCompleted === false))) {
    return makeScenario(base, {
      scenarioId: 'pre_placement',
      mood: 'guiding',
      statusCaption: 'Định vị đầu vào',
      headline: isSeAdaptive ? 'Định vị nhanh 6 nền tảng SE Toàn diện' : `Định vị nhanh năng lực ${getDomainDisplayName(domainSlug)}`,
      guidanceText: isSeAdaptive
        ? 'Làm tối đa 6 câu chẩn đoán nhanh trên trục Core Spine để Plumi mở khóa sẵn các bài nền bạn đã vững, hoặc bắt đầu học ngay từ đầu.'
        : 'Làm tối đa 6 câu chẩn đoán nhanh để Plumi mở khóa sẵn các kiến thức nền bạn đã vững, hoặc học trực tiếp từ chủ đề Tầng 1.',
      primaryCtaLabel: 'Làm Định vị Đầu vào',
      primaryActionType: 'placement',
      navNudge: { key: `placement-${isSeAdaptive ? 'se_adaptive' : domainSlug}`, badge: 'Bước 2 · Định vị đầu vào', text: 'Làm nhanh tối đa 6 câu để bỏ qua phần đã vững' },
    })
  }

  const mode = action?.learning_mode ?? 'Learn_New'
  const showPlannedSteps = Boolean(rec?.status === 'active' && (rec.planned_next_steps?.length ?? 0) > 0)
  const showDecisionFactors = Boolean((rec?.decision_factors?.length ?? 0) > 0)
  const alternativeAction =
    rec?.alternative_action &&
    (rec.alternative_action.concept_slug !== action?.concept_slug ||
      rec.alternative_action.learning_mode !== action?.learning_mode)
      ? rec.alternative_action
      : null

  const activeShared = {
    isFatigued,
    showPlannedSteps,
    showDecisionFactors,
    alternativeAction,
    pivotCandidate,
    pivotReason,
    seCrossDomainAction,
  }

  // 6. Ebbinghaus Spaced Review (#4)
  if (mode === 'Spaced_Review' && action) {
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'ebbinghaus_review',
      mood: 'reminding',
      statusCaption: 'Nhắc ôn Ebbinghaus',
      headline: action.title,
      guidanceText:
        action.reason_vi ||
        'Độ bền trí nhớ đang giảm dưới ngưỡng 60%. Ôn nhanh ~3 phút sẽ kéo dài chu kỳ ghi nhớ dài hạn.',
      primaryCtaLabel: PLUMI_MODE_CTA.Spaced_Review,
      primaryActionType: 'navigate_rec',
      showSnooze: true,
      navNudge: {
        key: `review-${action.concept_slug}-${needsReviewCount}`,
        badge: 'Nhắc ôn Ebbinghaus (< 60%)',
        text: action.title,
        tone: 'alert',
      },
    })
  }

  // 7. Fit Advisor Pivot Suggested (#6)
  if (advisor?.should_suggest_pivot) {
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'pivot_suggested',
      mood: 'supporting',
      statusCaption: 'Hỗ trợ đổi hướng',
      headline: action?.title ?? 'Điều chỉnh nhịp & hướng học phù hợp',
      guidanceText:
        action?.reason_vi ??
        'Plumi vẫn giữ bước tiếp theo ở nhánh hiện tại, đồng thời gợi ý hướng phù hợp hơn để giảm áp lực.',
      primaryCtaLabel: action ? PLUMI_MODE_CTA[mode] ?? 'Đi tới bước đề xuất' : 'Xem bản đồ lộ trình',
      primaryActionType: action ? 'navigate_rec' : 'open_roadmap',
      navNudge: {
        key: `pivot-${domainSlug}-${pivotCandidate?.domain_slug ?? 'alt'}`,
        badge: 'Gợi ý điều chỉnh hướng học',
        text: pivotCandidate
          ? `Thử cân nhắc nhánh ${pivotCandidate.title} (${pivotCandidate.fit_score_pct}% phù hợp)`
          : 'Nhánh hiện tại đang khá nặng — bấm để xem gợi ý nhẹ hơn',
        tone: 'alert',
      },
    })
  }

  // 8. Fatigue Support (#5)
  if (isFatigued) {
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'zpd_fatigue',
      mood: 'supporting',
      statusCaption: 'Giảm tải nhịp học',
      headline: action?.title ?? 'Bước học vừa sức tiếp theo',
      guidanceText: action?.reason_vi ?? 'Nhịp vừa rồi có mật độ thử thách cao. Plumi tự động chuyển sang bước nhẹ hơn để giữ vững độ hiểu.',
      primaryCtaLabel: action ? PLUMI_MODE_CTA[mode] ?? 'Đi tới bước đề xuất' : 'Xem bản đồ lộ trình',
      primaryActionType: action ? 'navigate_rec' : 'open_roadmap',
      navNudge: action ? { key: `zpd-${action.concept_slug}-${mode}`, badge: 'Đang giảm tải nhịp học', text: action.title, tone: 'alert' } : null,
    })
  }

  // 9. SE Adaptive Cross-Domain (#7)
  if (seCrossDomainAction) {
    const targetDomainName = getDomainDisplayName(seCrossDomainAction.target_domain_slug)
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'se_cross_domain',
      mood: 'guiding',
      statusCaption: 'Điều phối SE đa ngành',
      headline: seCrossDomainAction.title,
      guidanceText:
        seCrossDomainAction.reason_vi ||
        `Lộ trình SE Toàn diện đang ưu tiên bước tiếp theo tại nhánh ${targetDomainName}.`,
      primaryCtaLabel: PLUMI_MODE_CTA[seCrossDomainAction.learning_mode] ?? 'Đi tới bước ưu tiên',
      primaryActionType: 'navigate_rec',
      navNudge: {
        key: `se-cross-${seCrossDomainAction.concept_slug}-${domainSlug}`,
        badge: `SE Toàn diện · Ưu tiên bên ${targetDomainName}`,
        text: seCrossDomainAction.title,
      },
    })
  }

  // 10. Standard Active Guiding (#3)
  const modeLabel = PLUMI_MODE_LABELS[mode] ?? 'Bước tiếp'
  return makeScenario(base, {
    ...activeShared,
    scenarioId: 'active_guiding',
    mood: rec ? 'guiding' : 'loading',
    statusCaption: rec ? 'Đang dẫn đường' : 'Đang đồng bộ',
    headline: action?.title ?? 'Đang đồng bộ lộ trình học tập',
    guidanceText:
      action?.reason_vi ?? 'Plumi đang phân tích đồ thị kiến thức để chọn bước tối ưu tiếp theo.',
    primaryCtaLabel: action ? PLUMI_MODE_CTA[mode] ?? 'Đi tới bước đề xuất' : 'Xem bản đồ lộ trình',
    primaryActionType: action ? 'navigate_rec' : 'open_roadmap',
    navNudge: action
      ? { key: `act-${action.concept_slug}-${mode}`, badge: `Bước tiếp · ${modeLabel}`, text: action.title }
      : null,
  })
}
