import {
  apiExpertCreateQuestion,
  apiExpertGetDomainGraph,
  apiExpertPatchDiagram,
  apiExpertPatchPlaybook,
  apiExpertPublishCodeChallenge,
  apiExpertUpdateGraph,
} from '../api/expertApi'
import type { CrossDomainConceptOption } from '../components/expert/GoalBlueprintEditor'
import type { EditableGraphNode } from '../hooks/useDagTopologyEditor'
import type {
  CodeLanguage,
  EngineeringLabType,
  ExpertCodeTestCase,
  ExpertCopilotDraftResponse,
  ExpertQuestionWritePayload,
  ExpertTaskType,
} from '../types/expert'

export interface CopilotPersistResult {
  questionsSaved: number
  labSaved: boolean
  warnings: string[]
}

export function formatCopilotSummary(
  headline: string,
  stats: CopilotPersistResult,
): { text: string; hasWarnings: boolean } {
  const warn = stats.warnings.length > 0 ? ` Lưu ý: ${stats.warnings.join('; ')}` : ''
  return {
    text: `${headline} (${stats.questionsSaved} câu hỏi, ${stats.labSaved ? '1 Engineering Lab' : '0 Lab'}).${warn}`,
    hasWarnings: stats.warnings.length > 0,
  }
}

export async function persistDraftQuestionsAndLab(
  conceptSlug: string,
  draft: ExpertCopilotDraftResponse['draft'],
): Promise<CopilotPersistResult> {
  let questionsSaved = 0
  const warnings: string[] = []

  for (const rawQ of draft.questions ?? []) {
    const q = rawQ as Record<string, unknown>
    const tier = Number(q.depth_tier ?? 1)
    const taskType = String(q.task_type ?? 'mcq') as ExpertTaskType
    const payload: ExpertQuestionWritePayload = {
      depth_tier: tier,
      task_type: taskType,
      prompt: String(q.prompt ?? ''),
      options: (q.options as Record<string, string> | null) ?? null,
      correct_option_key: (q.correct_option_key as string | null) ?? null,
      rubric: (q.rubric as ExpertQuestionWritePayload['rubric']) ?? null,
    }
    try {
      await apiExpertCreateQuestion(conceptSlug, payload)
      questionsSaved += 1
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Lỗi không xác định'
      warnings.push(`Câu hỏi T${tier} (${taskType}): ${reason}`)
    }
  }

  let labSaved = false
  const lab = draft.engineering_lab as Record<string, unknown> | undefined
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
      await apiExpertPublishCodeChallenge(conceptSlug, {
        title: lab.title,
        language: (lab.language as CodeLanguage) ?? 'python',
        lab_type: (lab.lab_type as EngineeringLabType | undefined) ?? 'code_fix',
        lab_config:
          lab.lab_config && typeof lab.lab_config === 'object'
            ? (lab.lab_config as Record<string, unknown>)
            : undefined,
        prompt: String(lab.prompt ?? ''),
        buggy_starter_code: String(lab.buggy_starter_code ?? ''),
        solution_code: lab.solution_code,
        test_cases: testCases,
        timeout_ms: Number(lab.timeout_ms ?? 3000),
        memory_limit_mb: Number(lab.memory_limit_mb ?? 128),
        setup_sql: typeof lab.setup_sql === 'string' ? lab.setup_sql : undefined,
      })
      labSaved = true
    } catch (err) {
      labSaved = false
      const reason = err instanceof Error ? err.message : 'Lỗi không xác định'
      warnings.push(`Engineering Lab: ${reason}`)
    }
  }
  return { questionsSaved, labSaved, warnings }
}

/**
 * Persist a Copilot-generated draft node onto the server strictly as `draft` (never auto-published)
 * and attach its generated 5-tier questions + Engineering Lab ready for Expert verification.
 */
export async function persistCopilotDraftBundle(params: {
  domainSlug: string
  existingNodes: EditableGraphNode[]
  newNode: EditableGraphNode
  draft: ExpertCopilotDraftResponse['draft']
}): Promise<CopilotPersistResult> {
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
  return persistDraftQuestionsAndLab(params.newNode.slug, params.draft)
}

/**
 * Overwrite Playbook, Diagram DSL, and optionally Questions + Engineering Lab
 * on an already-persisted concept in one coordinated sequence.
 */
export async function persistCopilotOverwriteBundle(params: {
  conceptSlug: string
  draft: ExpertCopilotDraftResponse['draft']
  includeQuestionsAndLab: boolean
}): Promise<CopilotPersistResult> {
  const warnings: string[] = []
  try {
    await apiExpertPatchPlaybook(params.conceptSlug, params.draft.lesson_markdown)
  } catch (err) {
    warnings.push(`Playbook: ${err instanceof Error ? err.message : 'Không thể lưu'}`)
  }
  if (params.draft.diagram_dsl_json && typeof params.draft.diagram_dsl_json === 'object') {
    try {
      await apiExpertPatchDiagram(params.conceptSlug, params.draft.diagram_dsl_json)
    } catch (err) {
      warnings.push(`Sơ đồ DSL: ${err instanceof Error ? err.message : 'Không thể lưu'}`)
    }
  }
  if (!params.includeQuestionsAndLab) {
    return { questionsSaved: 0, labSaved: false, warnings }
  }
  const child = await persistDraftQuestionsAndLab(params.conceptSlug, params.draft)
  return {
    questionsSaved: child.questionsSaved,
    labSaved: child.labSaved,
    warnings: [...warnings, ...child.warnings],
  }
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
