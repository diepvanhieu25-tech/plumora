import {
  apiGetActiveLearningPath,
  apiGetDomainRoadmap,
  apiGetDomains,
  apiGetFitAdvisor,
  apiGetGoalBlueprints,
  apiGetV2Recommendation,
} from '../api'
import type {
  ActiveLearningPathResponse,
  DomainListItem,
  DomainRoadmapNode,
  FitAdvisorResponse,
  SeGoalBlueprint,
  V2RecommendationResponse,
} from '../types'

export const SE_CLUSTER_ORDER = [
  'backend',
  'frontend',
  'devops',
  'data_engineering',
  'testing_qa',
] as const

export type SeClusterKey = 'core' | (typeof SE_CLUSTER_ORDER)[number]

export const SE_CORE_SPINE_SLUGS: readonly string[] = [
  'net-internet',
  'os-basics',
  'web-http',
  'db-relational',
  'docker-containers',
  'api-rest',
]

const CORE_SPINE_SET = new Set<string>(SE_CORE_SPINE_SLUGS)

export interface SeAdaptiveNodeEntry {
  node: DomainRoadmapNode
  canonicalDomainSlug: string
}

export interface SeAdaptiveRoadmapBundle {
  domains: DomainListItem[]
  blueprints: SeGoalBlueprint[]
  activeGoalRes: ActiveLearningPathResponse
  seRec: V2RecommendationResponse | null
  advisor?: FitAdvisorResponse | null
  coreSpineEntries: SeAdaptiveNodeEntry[]
  coreDagNodes: DomainRoadmapNode[]
  clusterEntries: Record<(typeof SE_CLUSTER_ORDER)[number], SeAdaptiveNodeEntry[]>
  clusterNodes: Record<(typeof SE_CLUSTER_ORDER)[number], DomainRoadmapNode[]>
  domainBySlug: Record<string, string>
  totalUniqueNodes: number
  coreMasteredCount: number
  coreCompletedCount?: number
  specCompletedCount: number
  specTotalCount: number
  specStartedCount?: number
  sePhase: 'core_spine' | 'specialization'
  sePlacementCompleted: boolean
}

function isNodeCompleted(node: DomainRoadmapNode): boolean {
  return node.has_code_challenge ? node.depth_level_norm >= 1.0 : node.depth_level_norm >= 0.75
}

export async function loadSeAdaptiveRoadmapBundle(
  signal?: AbortSignal,
): Promise<SeAdaptiveRoadmapBundle> {
  const [domRes, bpRes, activeGoalRes, advisor, ...roadmaps] = await Promise.all([
    apiGetDomains(signal),
    apiGetGoalBlueprints(signal),
    apiGetActiveLearningPath(signal),
    apiGetFitAdvisor(signal).catch(() => null),
    ...SE_CLUSTER_ORDER.map((slug) => apiGetDomainRoadmap(slug, signal)),
  ])
  const activeGoal = activeGoalRes.active_path
  const isSeGoal = Boolean(
    !activeGoal ||
      activeGoal.path_mode === 'se_adaptive' ||
      activeGoal.goal_blueprint_slug === 'fresher-se-core',
  )
  const seRec = await apiGetV2Recommendation('se_adaptive', signal, !isSeGoal).catch(() => null)

  const domainBySlug: Record<string, string> = {}
  const coreBySlug = new Map<string, SeAdaptiveNodeEntry>()
  const clusterEntries = {
    backend: [] as SeAdaptiveNodeEntry[],
    frontend: [] as SeAdaptiveNodeEntry[],
    devops: [] as SeAdaptiveNodeEntry[],
    data_engineering: [] as SeAdaptiveNodeEntry[],
    testing_qa: [] as SeAdaptiveNodeEntry[],
  }
  const clusterNodes = {
    backend: [] as DomainRoadmapNode[],
    frontend: [] as DomainRoadmapNode[],
    devops: [] as DomainRoadmapNode[],
    data_engineering: [] as DomainRoadmapNode[],
    testing_qa: [] as DomainRoadmapNode[],
  }

  const seenSpec = new Map<string, DomainRoadmapNode>()

  SE_CLUSTER_ORDER.forEach((clusterSlug, idx) => {
    const roadmap = roadmaps[idx]
    if (!roadmap) return
    for (const node of roadmap.nodes) {
      if (!domainBySlug[node.slug]) {
        domainBySlug[node.slug] = clusterSlug
      }
      if (CORE_SPINE_SET.has(node.slug)) {
        if (!coreBySlug.has(node.slug)) {
          coreBySlug.set(node.slug, { node, canonicalDomainSlug: clusterSlug })
        }
      } else {
        clusterEntries[clusterSlug].push({ node, canonicalDomainSlug: clusterSlug })
        clusterNodes[clusterSlug].push(node)
        if (!seenSpec.has(node.slug)) {
          seenSpec.set(node.slug, node)
        }
      }
    }
  })

  const coreSpineEntries: SeAdaptiveNodeEntry[] = []
  for (const slug of SE_CORE_SPINE_SLUGS) {
    const found = coreBySlug.get(slug)
    if (found) coreSpineEntries.push(found)
  }

  const coreDagNodes: DomainRoadmapNode[] = coreSpineEntries.map(({ node }) => ({
    ...node,
    prerequisites: node.prerequisites.filter((p) => CORE_SPINE_SET.has(p)),
  }))

  const coreMasteredCount = coreSpineEntries.filter(
    ({ node }) => node.depth_level_norm >= 0.75,
  ).length
  const coreCompletedCount = coreSpineEntries.filter(({ node }) => isNodeCompleted(node)).length
  const specCompletedCount = Array.from(seenSpec.values()).filter(isNodeCompleted).length
  const specStartedCount = Array.from(seenSpec.values()).filter(
    (node) => node.depth_level_norm >= 0.25 || node.playbook_completed,
  ).length
  const specTotalCount = seenSpec.size
  const sePhase: 'core_spine' | 'specialization' =
    coreMasteredCount < coreSpineEntries.length ? 'core_spine' : 'specialization'

  const startedCore = coreSpineEntries.some(
    ({ node }) => node.depth_level_norm >= 0.25 || node.playbook_completed,
  )

  return {
    domains: domRes.domains,
    blueprints: bpRes.blueprints,
    activeGoalRes,
    seRec,
    advisor,
    coreSpineEntries,
    coreDagNodes,
    clusterEntries,
    clusterNodes,
    domainBySlug,
    totalUniqueNodes: coreSpineEntries.length + specTotalCount,
    coreMasteredCount,
    coreCompletedCount,
    specCompletedCount,
    specTotalCount,
    specStartedCount,
    sePhase,
    sePlacementCompleted: Boolean(activeGoalRes.se_placement_completed || startedCore),
  }
}
