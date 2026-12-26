import {
  apiExpertCreateQuestion,
  apiExpertGetDomainGraph,
  apiExpertListQuestions,
  apiExpertPatchDiagram,
  apiExpertPatchPlaybook,
  apiExpertPublishCodeChallenge,
  apiExpertUpdateGraph,
  apiExpertUpdateQuestion,
} from '../api'
import type { CopilotApplyOptions } from '../components/expert/AiAuthoringCopilotDrawer'
import type { CrossDomainConceptOption } from '../components/expert/GoalBlueprintEditor'
import type { EditableGraphNode } from '../hooks/useDagTopologyEditor'
import type {
  ExpertCopilotDraftResponse,
  ExpertDomainSummaryItem,
  ExpertQuestionItem,
  ExpertQuestionWritePayload,
  ExpertTaskType,
} from '../types/expert'
import type { DomainListItem } from '../types/learnerV2'
import { buildLabPayloadFromDraft, preflightValidateCopilotBundle } from './copilotPreflight'

export { buildLabPayloadFromDraft, preflightValidateCopilotBundle }

export interface CopilotPersistResult {
  questionsSaved: number
  labSaved: boolean
  warnings: string[]
  createdSlug?: string
}

export function mapExpertDomainsToListItems(domains: ExpertDomainSummaryItem[]): DomainListItem[] {
  return domains.map((d) => ({
    slug: d.slug,
    title: d.lifecycle_status === 'draft' ? `${d.title} [Draft]` : d.title,
    description: d.description ?? '',
    graph_version: d.graph_version,
    total_nodes: d.node_count,
    shared_nodes_count: 0,
    user_summary: {
      mastery_count: 0,
      deep_count: 0,
      applied_count: 0,
      surface_count: 0,
      needs_review_count: 0,
      placement_completed: false,
    },
  }))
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
  options: { applyQuestions?: boolean; applyLab?: boolean; replaceByTier?: boolean } = {
    applyQuestions: true,
    applyLab: true,
  },
): Promise<CopilotPersistResult> {
  let questionsSaved = 0
  const warnings: string[] = []
  const shouldApplyQuestions = options.applyQuestions !== false
  const shouldApplyLab = options.applyLab !== false

  if (shouldApplyQuestions) {
    let existingByTier = new Map<number, ExpertQuestionItem>()
    if (options.replaceByTier) {
      try {
        const listRes = await apiExpertListQuestions(conceptSlug)
        existingByTier = new Map(
          listRes.questions.map((item) => [item.depth_tier, item]),
        )
      } catch {
        existingByTier = new Map()
      }
    }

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
        const existing = existingByTier.get(tier)
        if (options.replaceByTier && existing) {
          await apiExpertUpdateQuestion(existing.id, payload)
        } else {
          await apiExpertCreateQuestion(conceptSlug, payload)
        }
        questionsSaved += 1
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Lỗi không xác định'
        warnings.push(`Câu hỏi T${tier} (${taskType}): ${reason}`)
      }
    }
  }

  let labSaved = false
  const lab = draft.engineering_lab as Record<string, unknown> | undefined
  if (shouldApplyLab && lab && typeof lab.title === 'string') {
    try {
      await apiExpertPublishCodeChallenge(conceptSlug, buildLabPayloadFromDraft(lab))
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
 * using fresh server nodes so unrelated unsaved DAG edits are never silently committed.
 */
export async function persistCopilotDraftBundle(params: {
  domainSlug: string
  newNode: EditableGraphNode
  draft: ExpertCopilotDraftResponse['draft']
  options: CopilotApplyOptions
}): Promise<CopilotPersistResult> {
  await preflightValidateCopilotBundle(params.draft, params.options)
  const freshGraph = await apiExpertGetDomainGraph(params.domainSlug)
  const serverNodes = freshGraph.nodes
  const takenSlugs = new Set([
    ...serverNodes.map((n) => n.slug),
    ...(freshGraph.archived_nodes ?? []).map((n) => n.slug),
  ])
  let candidate = params.newNode.slug
  let suffix = 2
  while (takenSlugs.has(candidate)) {
    candidate = `${params.newNode.slug}-${suffix}`
    suffix += 1
  }
  const microChecks = Array.isArray(params.draft.diagram_dsl_json?.micro_checks)
    ? params.draft.diagram_dsl_json.micro_checks
    : []
  const nodeToInsert = {
    slug: candidate,
    title: params.newNode.title,
    tier: params.newNode.tier,
    is_shared: params.newNode.is_shared,
    sdlc_cluster: params.newNode.sdlc_cluster ?? params.draft.sdlc_cluster,
    lesson_markdown: params.options.applyPlaybook
      ? params.newNode.lesson_markdown
      : `## ${params.newNode.title}\n\nNhập nội dung bài giảng tại đây.\n`,
    diagram_dsl_json: params.options.applyDiagram
      ? (params.newNode.diagram_dsl_json ?? undefined)
      : params.options.applyPlaybook && microChecks.length > 0
        ? { title: params.newNode.title, nodes: [], edges: [], steps: [], micro_checks: microChecks }
        : undefined,
  }
  const payloadNodes = [
    ...serverNodes.map((n) => ({
      slug: n.slug,
      title: n.title,
      tier: n.tier,
      is_shared: n.is_shared,
      sdlc_cluster: n.sdlc_cluster,
      lesson_markdown: n.lesson_markdown,
      diagram_dsl_json: n.diagram_dsl_json ?? undefined,
    })),
    nodeToInsert,
  ]
  const edges = serverNodes.flatMap((n) =>
    n.prerequisites.map((p) => ({ concept_slug: n.slug, prereq_slug: p })),
  )
  await apiExpertUpdateGraph(params.domainSlug, { nodes: payloadNodes, edges })
  const child = await persistDraftQuestionsAndLab(candidate, params.draft, {
    applyQuestions: params.options.applyQuestions,
    applyLab: params.options.applyLab,
  })
  return { ...child, createdSlug: candidate }
}

/**
 * Overwrite selected Copilot pillars on an existing Draft concept cleanly without duplicating questions.
 */
export async function persistCopilotOverwriteBundle(params: {
  conceptSlug: string
  draft: ExpertCopilotDraftResponse['draft']
  options: CopilotApplyOptions
  existingDiagramDsl?: Record<string, unknown> | null
  domainSlug?: string
}): Promise<CopilotPersistResult> {
  await preflightValidateCopilotBundle(params.draft, params.options)
  const warnings: string[] = []
  if (params.options.applyPlaybook) {
    try {
      await apiExpertPatchPlaybook(params.conceptSlug, params.draft.lesson_markdown)
    } catch (err) {
      warnings.push(`Playbook: ${err instanceof Error ? err.message : 'Không thể lưu'}`)
    }
  }
  if (
    params.options.applyDiagram &&
    params.draft.diagram_dsl_json &&
    typeof params.draft.diagram_dsl_json === 'object'
  ) {
    try {
      await apiExpertPatchDiagram(params.conceptSlug, params.draft.diagram_dsl_json)
    } catch (err) {
      warnings.push(`Sơ đồ DSL: ${err instanceof Error ? err.message : 'Không thể lưu'}`)
    }
  } else if (
    params.options.applyPlaybook &&
    Array.isArray(params.draft.diagram_dsl_json?.micro_checks) &&
    params.draft.diagram_dsl_json.micro_checks.length > 0
  ) {
    // Preserve existing diagram nodes/edges/steps while updating micro_checks when applyDiagram is unchecked
    try {
      let baseDsl: Record<string, unknown> | null =
        params.existingDiagramDsl && typeof params.existingDiagramDsl === 'object'
          ? params.existingDiagramDsl
          : null
      if (!baseDsl && params.domainSlug) {
        const graph = await apiExpertGetDomainGraph(params.domainSlug)
        const serverNode = graph.nodes.find((n) => n.slug === params.conceptSlug)
        if (!serverNode) {
          throw new Error(`Không tìm thấy chủ đề '${params.conceptSlug}' trên máy chủ để giữ nguyên sơ đồ.`)
        }
        baseDsl =
          serverNode.diagram_dsl_json && typeof serverNode.diagram_dsl_json === 'object'
            ? serverNode.diagram_dsl_json
            : { title: params.draft.title, nodes: [], edges: [], steps: [] }
      }
      if (!baseDsl) {
        warnings.push('Micro-Checks: chưa tải được sơ đồ hiện có, đã bỏ qua ghi đè để tránh mất dữ liệu sơ đồ')
      } else {
        await apiExpertPatchDiagram(params.conceptSlug, {
          ...baseDsl,
          micro_checks: params.draft.diagram_dsl_json.micro_checks,
        })
      }
    } catch (err) {
      warnings.push(`Micro-Checks: ${err instanceof Error ? err.message : 'Không thể lưu'}`)
    }
  }
  const child = await persistDraftQuestionsAndLab(params.conceptSlug, params.draft, {
    applyQuestions: params.options.applyQuestions,
    applyLab: params.options.applyLab,
    replaceByTier: true,
  })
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

export async function persistNewDraftConcept(
  domainSlug: string,
  input: { slug: string; title: string; tier: number; isShared: boolean },
) {
  const freshGraph = await apiExpertGetDomainGraph(domainSlug)
  const serverNodes = freshGraph.nodes
  const existingSlugs = new Set([
    ...serverNodes.map((n) => n.slug),
    ...(freshGraph.archived_nodes ?? []).map((n) => n.slug),
  ])
  if (existingSlugs.has(input.slug)) {
    throw new Error(`Chủ đề '${input.slug}' đã tồn tại hoặc đã lưu trữ trong '${domainSlug}'.`)
  }
  const edges = serverNodes.flatMap((n) =>
    n.prerequisites.map((p) => ({ concept_slug: n.slug, prereq_slug: p })),
  )
  const payloadNodes = [
    ...serverNodes.map((n) => ({
      slug: n.slug,
      title: n.title,
      tier: n.tier,
      is_shared: n.is_shared,
      sdlc_cluster: n.sdlc_cluster,
      lesson_markdown: n.lesson_markdown,
      diagram_dsl_json: n.diagram_dsl_json ?? undefined,
    })),
    {
      slug: input.slug,
      title: input.title,
      tier: input.tier,
      is_shared: input.isShared,
      sdlc_cluster: domainSlug,
      lesson_markdown: `## ${input.title}\n\n### 1. Bản chất & Mục tiêu\nNhập nội dung bài giảng tại đây.\n`,
    },
  ]
  return apiExpertUpdateGraph(domainSlug, { nodes: payloadNodes, edges })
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
      sdlc_cluster: n.sdlc_cluster,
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
    sdlc_cluster: draft.sdlc_cluster,
    lifecycle_status: 'draft',
    lesson_markdown: draft.lesson_markdown,
    diagram_dsl_json: draft.diagram_dsl_json,
    prerequisites: [],
    question_counts_by_tier: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
    has_code_challenge: false,
  }
}

export interface CopilotActionOutcome {
  ok: boolean
  message: string
  warnings: string[]
}

export async function runCopilotApplyWorkflow(params: {
  mode: 'create_node' | 'overwrite_selected'
  domainSlug: string
  selectedNode: EditableGraphNode | null
  existingNodes: EditableGraphNode[]
  isServerPersisted: boolean
  draft: ExpertCopilotDraftResponse['draft']
  options: CopilotApplyOptions
  onUpdateNodeLocal: (slug: string, patch: Partial<EditableGraphNode>) => void
  onReload: (conceptSlug: string) => Promise<void>
  onAfterSave: (headline: string, stats: CopilotPersistResult) => void
  onLocalSuccess: (msg: string) => void
  onFail: (msg: string) => void
}): Promise<CopilotActionOutcome> {
  if (params.mode === 'create_node') {
    const newDraftNode = buildDraftNodeFromCopilot(params.draft, params.existingNodes)
    try {
      const stats = await persistCopilotDraftBundle({
        domainSlug: params.domainSlug,
        newNode: newDraftNode,
        draft: params.draft,
        options: params.options,
      })
      const finalSlug = stats.createdSlug ?? newDraftNode.slug
      await params.onReload(finalSlug)
      params.onAfterSave(`Đã lưu chủ đề NHÁP '${finalSlug}'`, stats)
      return { ok: true, message: `Đã lưu chủ đề NHÁP '${finalSlug}'`, warnings: stats.warnings }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể tạo trọn gói Copilot lên server'
      params.onFail(msg)
      return { ok: false, message: msg, warnings: [] }
    }
  }

  const target = params.selectedNode
  if (!target) {
    return { ok: false, message: 'Chưa chọn chủ đề để ghi đè.', warnings: [] }
  }
  if (target.lifecycle_status === 'published') {
    const msg = `Chủ đề '${target.slug}' đang xuất bản trên Learn — phải chuyển về Nháp trước khi ghi đè.`
    params.onFail(msg)
    return { ok: false, message: msg, warnings: [] }
  }
  if (params.isServerPersisted) {
    try {
      const stats = await persistCopilotOverwriteBundle({
        conceptSlug: target.slug,
        draft: params.draft,
        options: params.options,
        existingDiagramDsl: target.diagram_dsl_json,
        domainSlug: params.domainSlug,
      })
      params.onUpdateNodeLocal(target.slug, {
        ...(params.options.applyPlaybook ? { lesson_markdown: params.draft.lesson_markdown } : {}),
        ...(params.options.applyDiagram ? { diagram_dsl_json: params.draft.diagram_dsl_json } : {}),
      })
      await params.onReload(target.slug)
      params.onAfterSave(`Đã cập nhật bản Nháp '${target.slug}' từ Copilot`, stats)
      return { ok: true, message: `Đã cập nhật '${target.slug}'`, warnings: stats.warnings }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể ghi đè nội dung từ Copilot'
      params.onFail(msg)
      return { ok: false, message: msg, warnings: [] }
    }
  }
  try {
    await preflightValidateCopilotBundle(params.draft, params.options)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể ghi đè nội dung từ Copilot'
    params.onFail(msg)
    return { ok: false, message: msg, warnings: [] }
  }
  params.onUpdateNodeLocal(target.slug, {
    ...(params.options.applyPlaybook ? { lesson_markdown: params.draft.lesson_markdown } : {}),
    ...(params.options.applyDiagram ? { diagram_dsl_json: params.draft.diagram_dsl_json } : {}),
  })
  const localMsg = `Đã cập nhật Playbook/DSL từ Copilot vào bản nháp cục bộ '${target.slug}'.`
  params.onLocalSuccess(localMsg)
  return { ok: true, message: localMsg, warnings: [] }
}
