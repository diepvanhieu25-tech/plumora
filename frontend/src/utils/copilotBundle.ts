import {
  apiExpertCreateQuestion,
  apiExpertGetDomainGraph,
  apiExpertPublishCodeChallenge,
  apiExpertUpdateGraph,
} from '../api/expertApi'
import type { CrossDomainConceptOption } from '../components/expert/GoalBlueprintEditor'
import type { EditableGraphNode } from '../hooks/useDagTopologyEditor'
import type {
  ExpertCodeTestCase,
  ExpertCopilotDraftResponse,
  ExpertQuestionWritePayload,
  ExpertTaskType,
} from '../types/expert'

/**
 * Persist a Copilot-generated draft node onto the server strictly as `draft` (never auto-published)
 * and attach its generated 5-tier questions + Engineering Lab ready for Expert verification.
 */
export async function persistCopilotDraftBundle(params: {
  domainSlug: string
  existingNodes: EditableGraphNode[]
  newNode: EditableGraphNode
  draft: ExpertCopilotDraftResponse['draft']
}): Promise<{ questionsSaved: number; labSaved: boolean }> {
  const allNodes = [...params.existingNodes, params.newNode]
  const edges = allNodes.flatMap((n) =>
    n.prerequisites.map((p) => ({ concept_slug: n.slug, prereq_slug: p })),
  )
  await apiExpertUpdateGraph(params.domainSlug, {
    nodes: allNodes.map((n) => ({
      slug: n.slug,
      title: n.title,
      tier: n.tier,
      is_shared: n.is_shared,
      lesson_markdown: n.lesson_markdown,
      diagram_dsl_json: n.diagram_dsl_json ?? undefined,
    })),
    edges,
  })

  let questionsSaved = 0
  for (const rawQ of params.draft.questions ?? []) {
    const q = rawQ as Record<string, unknown>
    const payload: ExpertQuestionWritePayload = {
      depth_tier: Number(q.depth_tier ?? 1),
      task_type: String(q.task_type ?? 'mcq') as ExpertTaskType,
      prompt: String(q.prompt ?? ''),
      options: (q.options as Record<string, string> | null) ?? null,
      correct_option_key: (q.correct_option_key as string | null) ?? null,
      rubric: (q.rubric as ExpertQuestionWritePayload['rubric']) ?? null,
    }
    try {
      await apiExpertCreateQuestion(params.newNode.slug, payload)
      questionsSaved += 1
    } catch {
      // Partial draft authoring remains inspectable on the 5-step checklist
    }
  }

  let labSaved = false
  const lab = params.draft.engineering_lab as Record<string, unknown> | undefined
  if (lab && typeof lab.title === 'string' && typeof lab.solution_code === 'string') {
    try {
      const testCases: ExpertCodeTestCase[] = Array.isArray(lab.test_cases)
        ? lab.test_cases.map((tc, i) => {
            const item = (tc ?? {}) as Record<string, unknown>
            return {
              name: String(item.name ?? `case_${i + 1}`),
              call: String(item.call ?? ''),
              expected: item.expected,
              is_hidden: Boolean(item.is_hidden),
            }
          })
        : []
      await apiExpertPublishCodeChallenge(params.newNode.slug, {
        title: lab.title,
        language: (lab.language as 'python' | 'sql' | 'javascript') ?? 'python',
        prompt: String(lab.prompt ?? ''),
        buggy_starter_code: String(lab.buggy_starter_code ?? ''),
        solution_code: lab.solution_code,
        test_cases: testCases,
        timeout_ms: Number(lab.timeout_ms ?? 3000),
        memory_limit_mb: Number(lab.memory_limit_mb ?? 128),
      })
      labSaved = true
    } catch {
      labSaved = false
    }
  }
  return { questionsSaved, labSaved }
}

export async function fetchCrossDomainConcepts(
  domains: Array<{ slug: string }>,
): Promise<CrossDomainConceptOption[]> {
  const groups = await Promise.all(
    domains.map((d) =>
      apiExpertGetDomainGraph(d.slug)
        .then((g) => g.nodes.map((n) => ({ slug: n.slug, title: n.title, domainSlug: d.slug })))
        .catch(() => [] as CrossDomainConceptOption[]),
    ),
  )
  return groups.flat()
}

export async function saveExpertDraftGraph(
  domainSlug: string,
  nodes: EditableGraphNode[],
) {
  const edges = nodes.flatMap((n) =>
    n.prerequisites.map((p) => ({ concept_slug: n.slug, prereq_slug: p })),
  )
  return apiExpertUpdateGraph(domainSlug, {
    nodes: nodes.map((n) => ({
      slug: n.slug,
      title: n.title,
      tier: n.tier,
      is_shared: n.is_shared,
      lesson_markdown: n.lesson_markdown,
      diagram_dsl_json: n.diagram_dsl_json ?? undefined,
    })),
    edges,
  })
}

export function buildDraftNodeFromCopilot(
  draft: ExpertCopilotDraftResponse['draft'],
  existingNodes: EditableGraphNode[],
): EditableGraphNode {
  let candidate = draft.concept_slug
  let suffix = 2
  while (existingNodes.some((n) => n.slug === candidate)) {
    candidate = `${draft.concept_slug}-${suffix}`
    suffix += 1
  }
  return {
    slug: candidate,
    title: draft.title,
    tier: draft.tier,
    is_shared: false,
    lifecycle_status: 'draft',
    lesson_markdown: draft.lesson_markdown,
    diagram_dsl_json: draft.diagram_dsl_json,
    prerequisites: [],
    question_counts_by_tier: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    has_code_challenge: false,
  }
}
