import type {
  DomainListItem,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../types'

export type LearnerMissionStage =
  | 'discovery'
  | 'no_goal'
  | 'pre_placement'
  | 'phase1_transition'
  | 'ebbinghaus_review'
  | 'active_learning'
  | 'completed'

export interface ResolveLearnerMissionInput {
  activePath: UserLearningPathResponse | null
  domains?: DomainListItem[]
  rec?: V2RecommendationResponse | null
  discoveryCompleted: boolean
  bootstrapSettled?: boolean
  placementCompleted?: boolean
  sePlacementCompleted?: boolean
  learnedCount?: number
  totalProficient?: number
  hasMeasuredTelemetry?: boolean
}

export interface LearnerMissionResolution {
  stage: LearnerMissionStage
  hasActiveGoal: boolean
  isSeAdaptive: boolean
  hasStartedLearning: boolean
  primaryDomain: DomainListItem | null
  recDomainSlug: string | null
}

/**
 * Single Source of Truth resolving the learner's active mission stage across
 * ActiveMissionHero and Plumi so Hero CTAs and Plumi never contradict each other
 * and never silently fall back to 'backend' before a goal is chosen.
 */
export function resolveLearnerNextMission(
  input: ResolveLearnerMissionInput,
): LearnerMissionResolution {
  const {
    activePath,
    domains = [],
    rec = null,
    discoveryCompleted,
    bootstrapSettled = true,
    placementCompleted = false,
    sePlacementCompleted = true,
    learnedCount = 0,
    totalProficient = 0,
    hasMeasuredTelemetry = false,
  } = input

  const hasActiveGoal = Boolean(activePath)
  const isSeAdaptive = Boolean(
    activePath?.path_mode === 'se_adaptive' ||
      activePath?.goal_blueprint_slug === 'fresher-se-core',
  )

  const inferredTotalLearned = domains.reduce(
    (sum, d) =>
      sum +
      d.user_summary.surface_count +
      d.user_summary.applied_count +
      d.user_summary.deep_count +
      d.user_summary.mastery_count,
    0,
  )
  const effectiveLearnedAny =
    learnedCount > 0 || totalProficient > 0 || inferredTotalLearned > 0 || (activePath?.goal_nodes_mastered ?? 0) > 0

  const inferredDomain =
    effectiveLearnedAny && !activePath && domains.length > 0
      ? domains.find((d) => d.user_summary.needs_review_count > 0) ??
        domains.find(
          (d) =>
            d.user_summary.surface_count +
              d.user_summary.applied_count +
              d.user_summary.deep_count +
              d.user_summary.mastery_count >
            0,
        ) ??
        null
      : null

  const primaryDomain =
    hasActiveGoal && activePath?.domain_slug
      ? domains.find((d) => d.slug === activePath.domain_slug) ?? null
      : inferredDomain

  const primarySummary = primaryDomain?.user_summary
  const summaryLearnedCount = primarySummary
    ? primarySummary.surface_count +
      primarySummary.applied_count +
      primarySummary.deep_count +
      primarySummary.mastery_count
    : 0
  const effectiveLearnedCount = Math.max(learnedCount, summaryLearnedCount)
  const hasStartedLearning =
    effectiveLearnedAny || effectiveLearnedCount > 0
  const effectivePlacementDone = Boolean(
    placementCompleted || primarySummary?.placement_completed,
  )

  const recDomainSlug = isSeAdaptive
    ? 'se_adaptive'
    : activePath?.domain_slug ?? inferredDomain?.slug ?? null

  if (rec?.status === 'completed') {
    return {
      stage: 'completed',
      hasActiveGoal,
      isSeAdaptive,
      hasStartedLearning,
      primaryDomain,
      recDomainSlug,
    }
  }

  if (rec?.recommended_action?.learning_mode === 'Spaced_Review') {
    return {
      stage: 'ebbinghaus_review',
      hasActiveGoal,
      isSeAdaptive,
      hasStartedLearning,
      primaryDomain,
      recDomainSlug,
    }
  }

  if (isSeAdaptive && Boolean(rec?.se_phase1_transition_pending)) {
    return {
      stage: 'phase1_transition',
      hasActiveGoal,
      isSeAdaptive,
      hasStartedLearning,
      primaryDomain,
      recDomainSlug,
    }
  }

  if (
    bootstrapSettled &&
    !discoveryCompleted &&
    !hasActiveGoal &&
    !hasStartedLearning &&
    !hasMeasuredTelemetry
  ) {
    return {
      stage: 'discovery',
      hasActiveGoal,
      isSeAdaptive,
      hasStartedLearning,
      primaryDomain,
      recDomainSlug: null,
    }
  }

  if (!hasActiveGoal && !hasStartedLearning) {
    return {
      stage: 'no_goal',
      hasActiveGoal: false,
      isSeAdaptive: false,
      hasStartedLearning: false,
      primaryDomain: null,
      recDomainSlug: null,
    }
  }

  const effectiveActivePlacementDone = isSeAdaptive
    ? Boolean(sePlacementCompleted || placementCompleted)
    : effectivePlacementDone

  if (hasActiveGoal && !effectiveActivePlacementDone && !hasStartedLearning) {
    return {
      stage: 'pre_placement',
      hasActiveGoal,
      isSeAdaptive,
      hasStartedLearning,
      primaryDomain,
      recDomainSlug,
    }
  }

  return {
    stage: 'active_learning',
    hasActiveGoal,
    isSeAdaptive,
    hasStartedLearning,
    primaryDomain,
    recDomainSlug,
  }
}
