import { Plus, Trash2 } from 'lucide-react'

interface VisualNodeRow {
  id: string
  label: string
  role?: string
  [key: string]: unknown
}

interface VisualEdgeRow {
  from: string
  to: string
  label?: string
  [key: string]: unknown
}

interface VisualStepRow {
  step: number
  title?: string
  description?: string
  caption?: string
  active_nodes: string[]
  active_edges?: string[]
  [key: string]: unknown
}

const DEFAULT_NODE_ROLES = ['client', 'gateway', 'service', 'compute', 'cache', 'queue', 'database', 'infra'] as const

interface VisualFailureScenario {
  trigger_label?: string
  failed_node?: string
  impact?: string
  mitigation?: string
}

interface DiagramDslVisualFormProps {
  dslObject: Record<string, unknown>
  onChangeDslObject: (next: Record<string, unknown>) => void
}

function asNodes(raw: unknown): VisualNodeRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
    .map((n, i) => ({
      ...n,
      id: String(n.id ?? `node_${i + 1}`),
      label: String(n.label ?? `Node ${i + 1}`),
      role: typeof n.role === 'string' ? n.role : 'service',
    }))
}

function asEdges(raw: unknown): VisualEdgeRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
    .map((e) => ({
      ...e,
      from: String(e.from ?? ''),
      to: String(e.to ?? ''),
      label: typeof e.label === 'string' ? e.label : '',
    }))
}

function asSteps(raw: unknown): VisualStepRow[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, i) => ({
      ...s,
      step: typeof s.step === 'number' ? s.step : i + 1,
      caption: typeof s.caption === 'string' ? s.caption : '',
      active_nodes: Array.isArray(s.active_nodes) ? s.active_nodes.map(String) : [],
    }))
}

export function DiagramDslVisualForm({
  dslObject,
  onChangeDslObject,
}: DiagramDslVisualFormProps) {
  const title = typeof dslObject.title === 'string' ? dslObject.title : ''
  const nodes = asNodes(dslObject.nodes)
  const edges = asEdges(dslObject.edges)
  const steps = asSteps(dslObject.steps)
  const failure = (
    dslObject.failure_scenario && typeof dslObject.failure_scenario === 'object'
      ? dslObject.failure_scenario
      : {}
  ) as VisualFailureScenario

  const patch = (updates: Record<string, unknown>) => {
    onChangeDslObject({ ...dslObject, ...updates })
  }

  return (
    <div className="space-y-4 text-xs" data-testid="diagram-dsl-visual-form">
      <label className="block font-semibold text-on-surface">
        Tiêu đề Sơ đồ Động
        <textarea
          rows={2}
          aria-label="Tiêu đề Sơ đồ Động"
          value={title}
          onChange={(e) => patch({ title: e.target.value })}
          className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-bright px-3 py-1.5 text-xs text-on-surface leading-relaxed focus:border-primary focus:outline-none resize-y"
        />
      </label>

      {/* Nodes */}
      <div className="space-y-2 rounded-lg border border-outline-variant bg-background p-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-on-surface">Thành phần Kiến trúc (Nodes: {nodes.length})</span>
          <button
            type="button"
            onClick={() =>
              patch({
                nodes: [...nodes, { id: `node_${nodes.length + 1}`, label: 'New Component', role: 'service' }],
              })
            }
            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Node
          </button>
        </div>
        {nodes.map((n, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
            <input
              type="text"
              aria-label={`Node ID ${idx + 1}`}
              value={n.id}
              onChange={(e) =>
                patch({ nodes: nodes.map((item, i) => (i === idx ? { ...item, id: e.target.value } : item)) })
              }
              placeholder="id"
              className="col-span-3 rounded border border-outline-variant bg-surface-bright px-2 py-1 font-mono text-[11px]"
            />
            <input
              type="text"
              aria-label={`Node Label ${idx + 1}`}
              value={n.label}
              onChange={(e) =>
                patch({ nodes: nodes.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)) })
              }
              placeholder="Nhãn hiển thị"
              className="col-span-5 rounded border border-outline-variant bg-surface-bright px-2 py-1 text-[11px]"
            />
            <select
              value={n.role ?? 'service'}
              onChange={(e) =>
                patch({ nodes: nodes.map((item, i) => (i === idx ? { ...item, role: e.target.value } : item)) })
              }
              className="col-span-3 rounded border border-outline-variant bg-surface-bright px-1.5 py-1 text-[11px]"
            >
              {DEFAULT_NODE_ROLES.map((roleOpt) => (
                <option key={roleOpt} value={roleOpt}>{roleOpt}</option>
              ))}
              {n.role && !(DEFAULT_NODE_ROLES as readonly string[]).includes(n.role) && (
                <option value={n.role}>{n.role}</option>
              )}
            </select>
            <button
              type="button"
              onClick={() => patch({ nodes: nodes.filter((_, i) => i !== idx) })}
              className="col-span-1 text-error cursor-pointer flex justify-center"
              aria-label={`Xóa node ${n.id}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Edges */}
      <div className="space-y-2 rounded-lg border border-outline-variant bg-background p-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-on-surface">Luồng kết nối (Edges: {edges.length})</span>
          <button
            type="button"
            onClick={() =>
              patch({
                edges: [
                  ...edges,
                  { from: nodes[0]?.id ?? 'client', to: nodes[1]?.id ?? 'service', label: 'Request' },
                ],
              })
            }
            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Edge
          </button>
        </div>
        {edges.map((ed, idx) => {
          const fromOptions = nodes.some((n) => n.id === ed.from) || !ed.from ? nodes : [{ id: ed.from, label: `${ed.from} (ngoài danh sách)` }, ...nodes]
          const toOptions = nodes.some((n) => n.id === ed.to) || !ed.to ? nodes : [{ id: ed.to, label: `${ed.to} (ngoài danh sách)` }, ...nodes]
          return (
            <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
              <select
                aria-label={`Nguồn edge ${idx + 1}`}
                value={ed.from}
                onChange={(e) =>
                  patch({ edges: edges.map((item, i) => (i === idx ? { ...item, from: e.target.value } : item)) })
                }
                className="col-span-3 rounded border border-outline-variant bg-surface-bright px-1.5 py-1 font-mono text-[11px] cursor-pointer"
              >
                {fromOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.id}
                  </option>
                ))}
              </select>
              <select
                aria-label={`Đích edge ${idx + 1}`}
                value={ed.to}
                onChange={(e) =>
                  patch({ edges: edges.map((item, i) => (i === idx ? { ...item, to: e.target.value } : item)) })
                }
                className="col-span-3 rounded border border-outline-variant bg-surface-bright px-1.5 py-1 font-mono text-[11px] cursor-pointer"
              >
                {toOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.id}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={ed.label ?? ''}
                onChange={(e) =>
                  patch({ edges: edges.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)) })
                }
                placeholder="Nhãn luồng"
                className="col-span-5 rounded border border-outline-variant bg-surface-bright px-2 py-1 text-[11px]"
              />
              <button
                type="button"
                onClick={() => patch({ edges: edges.filter((_, i) => i !== idx) })}
                className="col-span-1 text-error cursor-pointer flex justify-center"
                aria-label={`Xóa edge ${idx + 1}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })}
      </div>

      {/* Animation Steps */}
      <div className="space-y-2 rounded-lg border border-outline-variant bg-background p-3">
        <div className="flex items-center justify-between">
          <span className="font-bold text-on-surface">Các bước mô phỏng (Steps: {steps.length})</span>
          <button
            type="button"
            onClick={() =>
              patch({
                steps: [
                  ...steps,
                  { step: steps.length + 1, caption: '', active_nodes: nodes[0] ? [nodes[0].id] : [] },
                ],
              })
            }
            className="inline-flex items-center gap-1 text-[11px] font-bold text-primary cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Bước
          </button>
        </div>
        {steps.map((st, idx) => (
          <div key={idx} className="rounded-lg border border-outline-variant/80 bg-surface-bright p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="font-mono font-bold text-primary shrink-0 mr-1">Bước #{idx + 1}</span>
                {nodes.map((nodeOpt) => {
                  const active = st.active_nodes.includes(nodeOpt.id)
                  return (
                    <button
                      key={nodeOpt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        const nextActive = active
                          ? st.active_nodes.filter((x) => x !== nodeOpt.id)
                          : [...st.active_nodes, nodeOpt.id]
                        patch({
                          steps: steps.map((item, i) =>
                            i === idx ? { ...item, active_nodes: nextActive } : item,
                          ),
                        })
                      }}
                      className={`px-2 py-0.5 rounded-md border font-mono text-[10px] cursor-pointer transition-colors ${
                        active
                          ? 'bg-primary text-on-primary border-primary font-semibold'
                          : 'bg-background text-on-surface-variant border-outline-variant hover:border-primary/50'
                      }`}
                    >
                      {nodeOpt.id}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={() => patch({ steps: steps.filter((_, i) => i !== idx) })}
                className="text-error cursor-pointer p-1 shrink-0"
                aria-label={`Xóa step ${idx + 1}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              value={st.caption ?? ''}
              onChange={(e) =>
                patch({ steps: steps.map((item, i) => (i === idx ? { ...item, caption: e.target.value } : item)) })
              }
              placeholder="Diễn giải bước này"
              className="w-full rounded border border-outline-variant bg-background px-2.5 py-1.5 text-[11px] leading-relaxed focus:bg-surface-bright focus:border-primary focus:outline-none resize-y"
            />
          </div>
        ))}
      </div>

      {/* Failure Scenario */}
      <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-outline-variant bg-background p-3">
        <label className="text-[11px] font-medium text-on-surface-variant">
          Kịch bản sự cố (Trigger)
          <textarea
            rows={2}
            value={failure.trigger_label ?? ''}
            onChange={(e) => patch({ failure_scenario: { ...failure, trigger_label: e.target.value } })}
            placeholder="vd: Giả lập DB timeout"
            className="mt-1 w-full rounded border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-[11px] leading-relaxed focus:border-primary focus:outline-none resize-y"
          />
        </label>
        <label className="text-[11px] font-medium text-on-surface-variant">
          Nút lỗi &amp; Cách khắc phục (Mitigation)
          <textarea
            rows={2}
            value={failure.mitigation ?? ''}
            onChange={(e) => patch({ failure_scenario: { ...failure, mitigation: e.target.value } })}
            placeholder="vd: Circuit breaker + retry backoff"
            className="mt-1 w-full rounded border border-outline-variant bg-surface-bright px-2.5 py-1.5 text-[11px] leading-relaxed focus:border-primary focus:outline-none resize-y"
          />
        </label>
      </div>
    </div>
  )
}
