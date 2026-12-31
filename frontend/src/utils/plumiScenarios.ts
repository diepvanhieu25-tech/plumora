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
import {
  buildPlumiTransitionNudge,
  CLUSTER_VI,
  FOCUS_VIEWS,
  getFocusGuidance,
  getFocusStageIndex,
  PLUMI_MODE_CTA,
  PLUMI_MODE_LABELS,
} from './plumiScenarioHelpers'

export { buildPlumiTransitionNudge, PLUMI_MODE_LABELS }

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
  | 'se_phase1_completed'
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
  conceptTitle?: string
  displayName?: string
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
    conceptSlug,
    conceptTitle,
    displayName,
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
    sePlacementCompleted,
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
    const resolvedTitle = conceptTitle?.trim() || (conceptSlug ? conceptSlug.replace(/-/g, ' ') : undefined)
    const focusInfo = getFocusGuidance(activeView, rec, resolvedTitle)
    const isOnboarding = activeView === 'onboarding_discover'
    const greetingPrefix = displayName?.trim() ? `${displayName.trim()} ơi, ` : ''
    return makeScenario(base, {
      scenarioId: 'focus_in_progress',
      mood: 'guiding',
      statusCaption: isOnboarding ? 'Đang định hướng' : 'Đang tập trung',
      isFocus: true,
      isFatigued,
      focusStageIndex: getFocusStageIndex(activeView),
      headline: focusInfo.headline,
      guidanceText: greetingPrefix ? `${greetingPrefix}${focusInfo.guidance.charAt(0).toLowerCase()}${focusInfo.guidance.slice(1)}` : focusInfo.guidance,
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

  // 4b. SE Adaptive Phase 1 Completed (6/6 Core Spine done, Phase 2 specialization not started yet)
  if (isSeAdaptive && rec?.status === 'active' && Boolean(rec.se_phase1_transition_pending)) {
    return makeScenario(base, {
      scenarioId: 'se_phase1_completed',
      mood: 'celebrating',
      statusCaption: 'Hoàn thành Pha 1 · Mở Pha 2',
      headline: 'Chúc mừng! Bạn đã vững 6/6 nền tảng Core Spine',
      guidanceText: nextTrack
        ? `Cả 5 nhánh chuyên sâu Pha 2 đã mở khóa ngay trong SE Toàn diện! Gợi ý bắt đầu với nhánh ${nextTrack.title} (${nextTrack.fit_score_pct}% phù hợp) rồi tiếp tục các nhánh còn lại cho tới khi hoàn tất đủ 33 chủ đề.`
        : 'Cả 5 nhánh chuyên sâu Pha 2 đã mở khóa ngay trong SE Toàn diện! Chọn 1 nhánh ưu tiên để đào sâu trước rồi học tiếp tới đủ 33 chủ đề.',
      primaryCtaLabel: 'Chọn nhánh Pha 2 trên SE Toàn diện',
      primaryActionType: 'open_roadmap',
      nextTrack,
      showPlannedSteps: Boolean((rec.planned_next_steps?.length ?? 0) > 0),
      showDecisionFactors: Boolean((rec.decision_factors?.length ?? 0) > 0),
      navNudge: {
        key: `se-phase1-done-${nextTrack?.domain_slug ?? 'hub'}`,
        badge: 'Hoàn thành Pha 1 (6/6) · Chọn nhánh Pha 2',
        text: nextTrack
          ? `Ưu tiên Pha 2 trên SE Toàn diện: ${nextTrack.title} (${nextTrack.fit_score_pct}% phù hợp)`
          : 'Đã mở khóa 5 nhánh chuyên sâu Pha 2 trong SE Toàn diện',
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
    const softLead = pivotCandidate
      ? `Plumi thấy nhánh hiện tại đang khá căng — bạn vẫn có thể đi tiếp ở đây, hoặc cân nhắc đổi sang ${pivotCandidate.title} (${pivotCandidate.fit_score_pct}% phù hợp) để giảm áp lực.`
      : 'Plumi thấy nhánh hiện tại đang khá căng — mình vẫn giữ bước tiếp theo ở đây, bạn cứ học chậm và chắc nhé.'
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'pivot_suggested',
      mood: 'supporting',
      statusCaption: 'Hỗ trợ đổi hướng',
      headline: action?.title ?? 'Điều chỉnh nhịp & hướng học phù hợp',
      guidanceText: action?.reason_vi ? `${softLead} ${action.reason_vi}` : softLead,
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
    const fatigueLead =
      'Nhịp vừa rồi có mật độ thử thách cao nên Plumi tự động hạ nhịp nhẹ hơn để bạn giữ vững độ hiểu.'
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'zpd_fatigue',
      mood: 'supporting',
      statusCaption: 'Giảm tải nhịp học',
      headline: action?.title ?? 'Bước học vừa sức tiếp theo',
      guidanceText: action?.reason_vi ? `${fatigueLead} ${action.reason_vi}` : fatigueLead,
      primaryCtaLabel: action ? PLUMI_MODE_CTA[mode] ?? 'Đi tới bước đề xuất' : 'Xem bản đồ lộ trình',
      primaryActionType: action ? 'navigate_rec' : 'open_roadmap',
      navNudge: action ? { key: `zpd-${action.concept_slug}-${mode}`, badge: 'Đang giảm tải nhịp học', text: action.title, tone: 'alert' } : null,
    })
  }

  // 9. SE Adaptive Cross-Domain (#7)
  if (seCrossDomainAction) {
    const targetDomainName = getDomainDisplayName(seCrossDomainAction.target_domain_slug)
    const crossLead = `Trên lộ trình SE Toàn diện, bước khớp nhất lúc này đang nằm ở nhánh ${targetDomainName}.`
    return makeScenario(base, {
      ...activeShared,
      scenarioId: 'se_cross_domain',
      mood: 'guiding',
      statusCaption: 'Điều phối SE đa ngành',
      headline: seCrossDomainAction.title,
      guidanceText: seCrossDomainAction.reason_vi ? `${crossLead} ${seCrossDomainAction.reason_vi}` : crossLead,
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
