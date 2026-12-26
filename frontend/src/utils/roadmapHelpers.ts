import {
  apiGetActiveLearningPath,
  apiGetDomainRoadmap,
  apiGetDomains,
  apiGetGoalBlueprints,
  apiGetLearningPath,
  apiGetV2Recommendation,
} from '../api'
import type {
  ActiveLearningPathResponse,
  DomainRoadmapResponse,
  SeGoalBlueprint,
  UserLearningPathResponse,
  V2RecommendationResponse,
} from '../types'

const CORE_SPINE_SLUGS = new Set([
  'net-internet',
  'os-basics',
  'web-http',
  'db-relational',
  'docker-containers',
  'api-rest',
])

export const TIER_TITLES: Record<number, { title: string; subtitle: string }> = {
  1: { title: 'Tầng 1: Nền tảng Cốt lõi', subtitle: 'Kiến thức nền để bắt đầu' },
  2: { title: 'Tầng 2: Giao thức & Dữ liệu', subtitle: 'Cơ chế vận hành & lưu trữ' },
  3: { title: 'Tầng 3: Kiến trúc & Tích hợp', subtitle: 'Thiết kế hệ thống & tối ưu' },
  4: { title: 'Tầng 4: Bảo mật & Vận hành', subtitle: 'An toàn & độ tin cậy thực tế' },
}

export interface RoadmapBundleData {
  roadmap: DomainRoadmapResponse
  rec: V2RecommendationResponse
  seRec: V2RecommendationResponse | null
  learningPath: UserLearningPathResponse | null
  activeGoalRes: ActiveLearningPathResponse
  blueprints: SeGoalBlueprint[]
  placementCompleted: boolean
}

export async function loadRoadmapBundle(
  domainSlug: string,
  signal?: AbortSignal,
): Promise<RoadmapBundleData> {
  const [roadmap, learningPath, activeGoalRes, bpRes, domRes] = await Promise.all([
    apiGetDomainRoadmap(domainSlug, signal),
    apiGetLearningPath(domainSlug, signal),
    apiGetActiveLearningPath(signal),
    apiGetGoalBlueprints(signal),
    apiGetDomains(signal),
  ])
  const activeGoal = activeGoalRes.active_path
  const isSeGoal = Boolean(
    activeGoal?.path_mode === 'se_adaptive' || activeGoal?.goal_blueprint_slug === 'fresher-se-core',
  )
  const isLockedPreview = Boolean(
    !isSeGoal &&
      activeGoalRes.has_active_goal &&
      activeGoal &&
      activeGoal.domain_slug !== domainSlug,
  )
  const [rec, seRec] = await Promise.all([
    apiGetV2Recommendation(domainSlug, signal, isLockedPreview),
    isSeGoal ? apiGetV2Recommendation('se_adaptive', signal).catch(() => null) : Promise.resolve(null),
  ])
  const thisDom = domRes.domains.find((d) => d.slug === domainSlug)
  return {
    roadmap,
    rec,
    seRec,
    learningPath,
    activeGoalRes,
    blueprints: bpRes.blueprints,
    placementCompleted: Boolean(thisDom?.user_summary.placement_completed),
  }
}

export function groupRoadmapNodesByTier(nodes: RoadmapBundleData['roadmap']['nodes']) {
  const map = new Map<number, RoadmapBundleData['roadmap']['nodes']>()
  for (const node of nodes) {
    const list = map.get(node.tier) ?? []
    list.push(node)
    map.set(node.tier, list)
  }
  return Array.from(map.entries()).sort((a, b) => a[0] - b[0])
}

export function computeRoadmapSummaryCounts(nodes: RoadmapBundleData['roadmap']['nodes']) {
  return {
    mastery: nodes.filter((n) => n.depth_level_norm >= 1.0).length,
    deep: nodes.filter((n) => n.depth_level_norm >= 0.75 && n.depth_level_norm < 1.0).length,
    pendingLab: nodes.filter(
      (n) => n.has_code_challenge && n.depth_level_norm >= 0.75 && n.depth_level_norm < 1.0,
    ).length,
    completed: nodes.filter((n) =>
      n.has_code_challenge ? n.depth_level_norm >= 1.0 : n.depth_level_norm >= 0.75,
    ).length,
    applied: nodes.filter((n) => n.depth_level_norm >= 0.5 && n.depth_level_norm < 0.75).length,
    locked: nodes.filter((n) => !n.is_eligible).length,
    shared: nodes.filter((n) => n.is_shared).length,
    coreMastered: nodes.filter((n) => CORE_SPINE_SLUGS.has(n.slug) && n.depth_level_norm >= 0.75).length,
    reviewNodes: nodes.filter((n) => n.needs_review),
  }
}

export function resolveRoadmapRecommendationContext(
  isSeAdaptive: boolean,
  nodes: RoadmapBundleData['roadmap']['nodes'],
  domainRec: V2RecommendationResponse | null,
  seRec: V2RecommendationResponse | null,
) {
  if (!isSeAdaptive || !seRec) {
    return {
      bannerRec: domainRec,
      companionRec: domainRec,
      seCrossDomainAction: null,
    }
  }
  const seAction = seRec.recommended_action
  const sePointsInsideDomain = Boolean(
    seAction && nodes.some((n) => n.slug === seAction.concept_slug),
  )
  if (seRec.status === 'active' && seAction && sePointsInsideDomain) {
    return {
      bannerRec: seRec,
      companionRec: seRec,
      seCrossDomainAction: null,
    }
  }
  return {
    bannerRec: domainRec,
    companionRec: seRec,
    seCrossDomainAction: seRec.status === 'active' && seAction ? seAction : null,
  }
}
