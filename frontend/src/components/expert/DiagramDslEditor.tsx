import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Code2, Cpu, Eye, EyeOff, LayoutGrid, Save } from 'lucide-react'
import { useOptionalBackOfficeStudio } from '../../hooks/useBackOfficeStudio'
import type { DiagramDsl } from '../../types/learnerV2'
import { ArchitectureMotionPlayer } from '../learner/ArchitectureMotionPlayer'
import { SafetyConfirmModal } from '../ui/SafetyConfirmModal'
import { DiagramDslVisualForm } from './DiagramDslVisualForm'

interface DiagramDslEditorProps {
  conceptSlug: string
  initialDsl: Record<string, unknown> | null | undefined
  isPersistedOnServer?: boolean
  embedded?: boolean
  conceptOptions?: Array<{ slug: string; title: string; tier: number; hasDsl: boolean }>
  onSelectConcept?: (slug: string) => void
  onSaveDiagram: (conceptSlug: string, dsl: Record<string, unknown>) => Promise<void>
  onApplyDraftLocally?: (conceptSlug: string, dsl: Record<string, unknown>) => void
}

function buildCanonicalFallbackDsl(conceptSlug: string): Record<string, unknown> {
  return {
    title: `Luồng Kiến trúc: ${conceptSlug}`,
    nodes: [
      { id: 'client', label: 'Client / Caller', role: 'client' },
      { id: 'service', label: 'Core Service', role: 'service' },
      { id: 'store', label: 'State / Storage', role: 'database' },
    ],
    edges: [
      { from: 'client', to: 'service', label: '1. Gửi request' },
      { from: 'service', to: 'store', label: '2. Đọc / Ghi trạng thái' },
    ],
    steps: [
      {
        step: 1,
        active_nodes: ['client', 'service'],
        caption: 'Client khởi tạo yêu cầu gửi qua tầng xử lý trung tâm.',
      },
      {
        step: 2,
        active_nodes: ['service', 'store'],
        caption: 'Service kiểm tra bất biến và đồng bộ trạng thái bền vững.',
      },
    ],
    failure_scenario: {
      trigger_label: 'Giả lập sự cố timeout tại tầng lưu trữ',
      failed_node: 'store',
      impact: 'Tăng độ trễ p95 và nguy cơ tắc nghẽn luồng xử lý.',
      mitigation: 'Áp dụng timeout cứng, circuit breaker & fallback an toàn.',
    },
    micro_checks: [],
  }
}

function toPreviewDsl(
  raw: string,
  conceptSlug: string,
): { dsl: DiagramDsl | null; jsonError: string | null } {
  if (!raw.trim()) return { dsl: null, jsonError: 'JSON đang trống.' }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.nodes)) {
      return { dsl: null, jsonError: 'JSON phải là object và có trường "nodes" dạng mảng.' }
    }
    const nodes = parsed.nodes
      .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
      .map((n, idx) => ({
        id: String(n.id ?? `node-${idx}`),
        label: String(n.label ?? n.id ?? `Node ${idx + 1}`),
        role: typeof n.role === 'string' ? n.role : undefined,
      }))
    const edges = Array.isArray(parsed.edges)
      ? parsed.edges
          .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
          .map((e) => ({
            from: String(e.from ?? ''),
            to: String(e.to ?? ''),
            label: typeof e.label === 'string' ? e.label : undefined,
          }))
      : []
    const steps = Array.isArray(parsed.steps)
      ? parsed.steps
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .map((s, idx) => ({
            step: typeof s.step === 'number' ? s.step : idx + 1,
            title: typeof s.title === 'string' ? s.title : undefined,
            caption: typeof s.caption === 'string' ? s.caption : undefined,
            description: typeof s.description === 'string' ? s.description : undefined,
            active_nodes: Array.isArray(s.active_nodes)
              ? s.active_nodes.map((x) => String(x))
              : [],
          }))
      : []
    const microChecks = Array.isArray(parsed.micro_checks)
      ? parsed.micro_checks
          .filter((mc): mc is Record<string, unknown> => Boolean(mc && typeof mc === 'object'))
          .map((mc, idx) => ({
            id: String(mc.id ?? `mc-${idx}`),
            prompt: typeof mc.prompt === 'string' ? mc.prompt : undefined,
            question: typeof mc.question === 'string' ? mc.question : undefined,
            options:
              mc.options && typeof mc.options === 'object'
                ? (mc.options as Record<string, string>)
                : {},
            correct_key:
              typeof mc.correct_key === 'string'
                ? mc.correct_key
                : typeof mc.correct_option_key === 'string'
                  ? mc.correct_option_key
                  : undefined,
            explanation: typeof mc.explanation === 'string' ? mc.explanation : undefined,
          }))
      : []

    return {
      dsl: {
        title: typeof parsed.title === 'string' ? parsed.title : conceptSlug,
        nodes,
        edges,
        steps,
        failure_scenario:
          parsed.failure_scenario && typeof parsed.failure_scenario === 'object'
            ? (parsed.failure_scenario as DiagramDsl['failure_scenario'])
            : undefined,
        micro_checks: microChecks,
      },
      jsonError: null,
    }
  } catch (err) {
    return {
      dsl: null,
      jsonError: err instanceof Error ? err.message : 'Cú pháp JSON không hợp lệ.',
    }
  }
}

export function DiagramDslEditor({
  conceptSlug,
  initialDsl,
  isPersistedOnServer = true,
  embedded = false,
  conceptOptions,
  onSelectConcept,
  onSaveDiagram,
  onApplyDraftLocally,
}: DiagramDslEditorProps) {
  const studio = useOptionalBackOfficeStudio()
  const [rawJson, setRawJson] = useState('')
  const [baselineJson, setBaselineJson] = useState('')
  const [parseError, setParseError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const [editorMode, setEditorMode] = useState<'visual' | 'raw'>('visual')
  const [pendingConceptSwitch, setPendingConceptSwitch] = useState<string | null>(null)

  const isDirty = Boolean(baselineJson) && rawJson !== baselineJson
  const studioSetIsDirty = studio?.setIsDirty
  const studioRequestGuard = studio?.requestGuardedAction

  useEffect(() => {
    studioSetIsDirty?.(isDirty)
    return () => studioSetIsDirty?.(false)
  }, [isDirty, studioSetIsDirty])

  useEffect(() => {
    const formatted = initialDsl
      ? JSON.stringify(initialDsl, null, 2)
      : JSON.stringify(buildCanonicalFallbackDsl(conceptSlug), null, 2)
    setRawJson(formatted)
    setBaselineJson(formatted)
    setParseError(null)
  }, [conceptSlug, initialDsl])

  const previewResult = useMemo(() => toPreviewDsl(rawJson, conceptSlug), [rawJson, conceptSlug])

  const parsedDslObject = useMemo(() => {
    try {
      const p = JSON.parse(rawJson) as Record<string, unknown>
      return p && typeof p === 'object' ? p : null
    } catch {
      return null
    }
  }, [rawJson])

  const handleSave = async () => {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.nodes)) {
        setParseError('JSON phải có trường "nodes" dạng mảng.')
        return
      }
      setParseError(null)
      if (!isPersistedOnServer) {
        onApplyDraftLocally?.(conceptSlug, parsed)
        return
      }
      setSaving(true)
      await onSaveDiagram(conceptSlug, parsed)
      setBaselineJson(rawJson)
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Cú pháp JSON không hợp lệ.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4" data-testid="expert-diagram-dsl-editor">
      {!embedded && conceptOptions && onSelectConcept && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-bright px-4 py-3">
          <label className="flex flex-wrap items-center gap-2 text-xs font-semibold text-on-surface">
            <span>Khái niệm đang sửa Sơ đồ Động:</span>
            <select
              aria-label="Chọn khái niệm sửa Sơ đồ DSL"
              value={conceptSlug}
              onChange={(e) => {
                const nextSlug = e.target.value
                if (!isDirty) {
                  onSelectConcept(nextSlug)
                } else if (studioRequestGuard) {
                  studioRequestGuard(() => onSelectConcept(nextSlug))
                } else {
                  setPendingConceptSwitch(nextSlug)
                }
              }}
              className="rounded-lg border border-outline-variant bg-background px-3 py-1.5 text-xs font-bold text-primary focus:border-primary focus:outline-none cursor-pointer"
            >
              {conceptOptions.map((n) => (
                <option key={n.slug} value={n.slug}>
                  [T{n.tier}] {n.title} ({n.slug}){n.hasDsl ? ' — Có DSL' : ''}
                </option>
              ))}
            </select>
          </label>
          <span className="text-[11px] text-outline">
            Xem trước bên phải cập nhật trực tiếp theo từng dòng JSON bạn sửa.
          </span>
        </div>
      )}
      <div className="rounded-xl border border-outline-variant bg-surface-bright p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-primary" />
            <div>
              <h4 className="text-sm font-semibold text-on-surface">
                Sơ đồ kiến trúc động (JSON/DSL) ·{' '}
                <span className="font-mono text-xs text-primary">{conceptSlug}</span>
              </h4>
              <p className="text-[11px] text-outline">
                {initialDsl
                  ? 'Đang chỉnh sửa dữ liệu DSL thật của khái niệm trong cơ sở dữ liệu.'
                  : 'Khái niệm chưa có DSL — đang dùng khung chuẩn để bạn biên soạn mới.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-outline-variant bg-background p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                data-testid="diagram-mode-visual-btn"
                onClick={() => setEditorMode('visual')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  editorMode === 'visual' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                <LayoutGrid className="h-3 w-3" />
                Biểu mẫu trực quan
              </button>
              <button
                type="button"
                data-testid="diagram-mode-raw-btn"
                onClick={() => setEditorMode('raw')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  editorMode === 'raw' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                <Code2 className="h-3 w-3" />
                JSON thô
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
            >
              {showPreview ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-primary" />
              )}
              <span>{showPreview ? 'Ẩn xem trước' : 'Xem trước Sơ đồ Động'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              data-testid="save-diagram-dsl-btn"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-3.5 py-1.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving
                ? 'Đang lưu...'
                : isPersistedOnServer
                  ? 'Lưu Sơ đồ DSL lên Server'
                  : 'Cập nhật DSL vào Bản nháp'}
            </button>
          </div>
        </div>

        {!isPersistedOnServer && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-ai-sunlit-border/50 bg-ai-sunlit-bg px-3 py-2 text-xs text-ai-sunlit-text">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              Khái niệm <strong>{conceptSlug}</strong> là bản nháp mới chưa lưu lên đồ thị. Hãy lưu vào bản nháp rồi bấm{' '}
              <strong>Lưu cấu trúc Đồ thị</strong> ở thanh trên để ghi xuống cơ sở dữ liệu.
            </span>
          </div>
        )}

        {(parseError || previewResult.jsonError) && (
          <div
            role="alert"
            className="mb-3 flex items-center gap-1.5 rounded-lg bg-error-container px-3 py-2 text-xs font-semibold text-error"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{parseError ?? previewResult.jsonError}</span>
          </div>
        )}

        {initialDsl && !parseError && !previewResult.jsonError && (
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-secondary-container/70 px-2.5 py-1 text-[11px] font-semibold text-on-secondary-container">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>JSON hợp lệ ({previewResult.dsl?.nodes.length ?? 0} nodes, {previewResult.dsl?.steps.length ?? 0} bước)</span>
          </div>
        )}

        <div className={`grid gap-4 ${showPreview ? 'grid-cols-1 xl:grid-cols-2 items-start' : 'grid-cols-1'}`}>
          {editorMode === 'visual' && parsedDslObject ? (
            <DiagramDslVisualForm
              dslObject={parsedDslObject}
              onChangeDslObject={(nextObj) => {
                setRawJson(JSON.stringify(nextObj, null, 2))
                setParseError(null)
              }}
            />
          ) : (
            <textarea
              aria-label="JSON Sơ đồ Kiến trúc Động"
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value)
                setParseError(null)
              }}
              rows={16}
              spellCheck={false}
              className="w-full rounded-xl border border-outline-variant bg-background p-3 font-mono text-xs text-on-surface focus:border-primary focus:bg-surface-bright focus:outline-none leading-relaxed"
            />
          )}

          {showPreview && previewResult.dsl && (
            <div data-testid="diagram-dsl-live-preview">
              <ArchitectureMotionPlayer dsl={previewResult.dsl} />
            </div>
          )}
        </div>
      </div>

      <SafetyConfirmModal
        isOpen={pendingConceptSwitch !== null}
        variant="warning"
        title="Bạn có thay đổi Sơ đồ DSL chưa lưu"
        description="Nếu chuyển sang chủ đề khác, các thay đổi Sơ đồ DSL hiện tại sẽ bị hủy bỏ."
        cancelLabel="Ở lại chỉnh sửa"
        confirmLabel="Hủy thay đổi & Chuyển"
        onCancel={() => setPendingConceptSwitch(null)}
        onConfirm={() => {
          const target = pendingConceptSwitch
          setPendingConceptSwitch(null)
          if (target) onSelectConcept?.(target)
        }}
      />
    </div>
  )
}
