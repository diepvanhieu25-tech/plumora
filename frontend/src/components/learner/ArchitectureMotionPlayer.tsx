import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  Globe,
  Layers,
  Maximize2,
  Pause,
  Play,
  Server,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react'
import type { DiagramDsl, DiagramNodeSpec } from '../../types'

interface ArchitectureMotionPlayerProps {
  dsl: DiagramDsl
  selectedAnswers: Record<string, string>
  onSelectAnswer: (questionId: string, optionKey: string) => void
}

function resolveNodeIcon(node: DiagramNodeSpec) {
  const key = `${node.role ?? ''} ${node.id} ${node.label}`.toLowerCase()
  if (key.includes('client') || key.includes('browser') || key.includes('user')) return Globe
  if (key.includes('db') || key.includes('sql') || key.includes('store') || key.includes('warehouse')) return Database
  if (key.includes('gateway') || key.includes('auth') || key.includes('tls') || key.includes('sec')) return Shield
  if (key.includes('cache') || key.includes('queue') || key.includes('kafka') || key.includes('stream')) return Layers
  return Server
}

export function ArchitectureMotionPlayer({
  dsl,
  selectedAnswers,
  onSelectAnswer,
}: ArchitectureMotionPlayerProps) {
  const [stepIdx, setStepIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [failureMode, setFailureMode] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const steps = dsl.steps ?? []
  const currentStep = steps[stepIdx] ?? null
  const failure = dsl.failure_scenario ?? null
  const microChecks = dsl.micro_checks ?? []

  useEffect(() => {
    if (!playing || steps.length <= 1) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      setPlaying(false)
      return
    }
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % steps.length)
    }, 2600)
    return () => window.clearInterval(timer)
  }, [playing, steps.length])

  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded])

  const failedNodeList = failure
    ? [...(failure.failed_nodes ?? []), ...(failure.failed_node ? [failure.failed_node] : [])]
    : []
  const activeNodes = new Set(failureMode ? failedNodeList : (currentStep?.active_nodes ?? []))
  const labelById = new Map(dsl.nodes.map((n) => [n.id, n.label]))

  function renderStage(isModal: boolean) {
    return (
      <div className="p-4 sm:p-5 bg-surface-container-low/65 space-y-4">
        {/* Clickable Step Selector Pills */}
        {steps.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {steps.map((st, idx) => {
              const selected = !failureMode && idx === stepIdx
              return (
                <button
                  key={st.id ?? idx}
                  type="button"
                  onClick={() => {
                    setFailureMode(false)
                    setPlaying(false)
                    setStepIdx(idx)
                  }}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'bg-white border border-outline-variant/60 text-on-surface-variant hover:border-primary/50'
                  }`}
                >
                  Bước {idx + 1}
                  {st.title ? `: ${st.title}` : ''}
                </button>
              )
            })}
          </div>
        )}

        {/* Compact Sequence Overview Bar (Always fits cleanly without breaking) */}
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-outline-variant/50 text-[11px]">
          {dsl.nodes.map((node, idx) => {
            const isActive = activeNodes.has(node.id)
            return (
              <span key={node.id} className="inline-flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold ${
                    isActive
                      ? failureMode
                        ? 'bg-error text-white'
                        : 'bg-primary text-on-primary'
                      : 'bg-surface-container-low text-on-surface-variant'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80">{idx + 1}.</span>
                  <span>{node.label}</span>
                </span>
                {idx < dsl.nodes.length - 1 && (
                  <ArrowRight className="w-3 h-3 text-outline shrink-0" aria-hidden="true" />
                )}
              </span>
            )
          })}
        </div>

        {/* Balanced 2-Column Component Grid (4-col in fullscreen modal) — Zero overflow, zero truncation */}
        <div
          className={`grid gap-3 ${
            isModal ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {dsl.nodes.map((node, idx) => {
            const Icon = resolveNodeIcon(node)
            const isActive = activeNodes.has(node.id)
            const outgoing = dsl.edges.filter((e) => e.from === node.id)

            return (
              <div
                key={node.id}
                className={`rounded-xl p-3.5 border transition-all flex flex-col justify-between gap-2.5 ${
                  isActive
                    ? failureMode
                      ? 'bg-error-container/35 border-2 border-error shadow-xs'
                      : 'bg-white border-2 border-primary shadow-xs ring-2 ring-primary/15'
                    : 'bg-white border-outline-variant/60'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          isActive
                            ? failureMode
                              ? 'bg-error text-white'
                              : 'bg-primary text-on-primary'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <span className="text-[10px] font-mono font-bold text-outline uppercase">
                        0{idx + 1} • {node.role ?? 'node'}
                      </span>
                    </div>
                    {isActive && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          failureMode
                            ? 'bg-error text-white'
                            : 'bg-primary-container text-on-primary-container'
                        }`}
                      >
                        {failureMode ? 'Điểm lỗi' : 'Đang hoạt động'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm font-bold text-on-surface leading-snug">
                    {node.label}
                  </p>
                </div>

                {outgoing.length > 0 && (
                  <div className="pt-2 border-t border-surface-container space-y-1">
                    {outgoing.map((edge, eIdx) => (
                      <div
                        key={`${edge.from}-${edge.to}-${eIdx}`}
                        className="flex items-center gap-1.5 text-[11px] text-on-surface-variant"
                      >
                        <ArrowRight
                          className={`w-3 h-3 shrink-0 ${
                            isActive ? (failureMode ? 'text-error' : 'text-primary') : 'text-outline'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-on-surface truncate">
                          {labelById.get(edge.to) ?? edge.to}
                        </span>
                        {edge.label && (
                          <span className="font-mono text-[10px] text-outline truncate">
                            ({edge.label})
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Plain-Language Step / Failure Explanation */}
        <div
          className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
            failureMode
              ? 'bg-error-container/30 border-error/40 text-on-surface'
              : 'bg-white border-outline-variant/50 text-on-surface'
          }`}
        >
          {failureMode && failure ? (
            <div className="space-y-1">
              <p className="font-bold text-error flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{failure.title ?? failure.trigger_label ?? 'Kịch bản sự cố hệ thống'}</span>
              </p>
              <p>{failure.description ?? failure.impact ?? ''}</p>
              {failure.mitigation && (
                <p className="text-primary font-semibold pt-0.5">
                  Cách xử lý chuẩn SE: {failure.mitigation}
                </p>
              )}
            </div>
          ) : currentStep ? (
            <div className="space-y-1.5">
              <p className="font-bold text-primary">
                Bước {stepIdx + 1}
                {currentStep.title ? `: ${currentStep.title}` : ''}
              </p>
              <p className="text-on-surface-variant leading-relaxed">
                {currentStep.description ?? currentStep.caption ?? ''}
              </p>
              {(() => {
                const activeEdges = dsl.edges.filter(
                  (e) => activeNodes.has(e.from) || activeNodes.has(e.to),
                )
                if (activeEdges.length === 0) return null
                return (
                  <div className="pt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-outline">
                      Luồng dữ liệu đang kích hoạt:
                    </span>
                    {activeEdges.slice(0, 3).map((e, eIdx) => (
                      <span
                        key={`${e.from}-${e.to}-${eIdx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-container/50 text-on-primary-container text-[10px] font-mono font-semibold"
                      >
                        <span>{labelById.get(e.from) ?? e.from}</span>
                        <ArrowRight className="w-2.5 h-2.5" aria-hidden="true" />
                        <span>{labelById.get(e.to) ?? e.to}</span>
                        {e.label ? <span className="opacity-80">({e.label})</span> : null}
                      </span>
                    ))}
                  </div>
                )
              })()}
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <section
      data-testid="architecture-motion-player"
      className="rounded-2xl border border-outline-variant/60 bg-white overflow-hidden shadow-2xs"
    >
      {/* Header & Controls */}
      <div className="px-4 py-3.5 border-b border-surface-container flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-headline font-bold text-on-surface truncate">
              Sơ đồ Luồng Kiến trúc: {dsl.title}
            </h2>
            <p className="text-[11px] text-on-surface-variant">
              {failureMode
                ? 'Đang mô phỏng sự cố hệ thống'
                : `Bước ${Math.min(stepIdx + 1, Math.max(1, steps.length))} / ${Math.max(1, steps.length)} — Bấm từng bước để quan sát luồng xử lý`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={steps.length <= 1}
            onClick={() => {
              setFailureMode(false)
              setStepIdx((prev) => (prev - 1 + steps.length) % steps.length)
            }}
            className="p-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface disabled:opacity-40 cursor-pointer"
            aria-label="Bước trước"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={steps.length <= 1}
            onClick={() => {
              setFailureMode(false)
              setPlaying((p) => !p)
            }}
            data-testid="diagram-play-toggle"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            {playing ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tạm dừng</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Chạy tự động</span>
              </>
            )}
          </button>
          <button
            type="button"
            disabled={steps.length <= 1}
            onClick={() => {
              setFailureMode(false)
              setStepIdx((prev) => (prev + 1) % steps.length)
            }}
            className="p-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface disabled:opacity-40 cursor-pointer"
            aria-label="Bước tiếp theo"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {failure && (
            <button
              type="button"
              onClick={() => {
                setPlaying(false)
                setFailureMode((f) => !f)
              }}
              data-testid="diagram-inject-failure-btn"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                failureMode
                  ? 'bg-error text-white border-error'
                  : 'bg-ai-sunlit-bg text-ai-sunlit-text border-ai-sunlit-border/60 hover:bg-tertiary-container'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{failureMode ? 'Đang mô phỏng lỗi' : 'Mô phỏng sự cố'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Phóng to sơ đồ"
            aria-label="Phóng to sơ đồ"
            className="p-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface-variant cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {renderStage(false)}

      {/* Interactive Diagram Micro-Checks */}
      {microChecks.length > 0 && (
        <div className="p-4 bg-white border-t border-surface-container space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-headline font-bold text-on-surface">
              Kiểm tra Hiểu nhanh Bắt buộc ({microChecks.length} câu)
            </h3>
            <span className="text-[11px] font-bold text-primary bg-primary-container/60 px-2.5 py-0.5 rounded-full">
              Cần đạt &ge; 80% để xác nhận hoàn thành Lý thuyết
            </span>
          </div>

          {microChecks.map((mc, idx) => {
            const picked = selectedAnswers[mc.id] ?? ''
            const expectedOpt =
              (mc as { correct_key?: string; correct_option?: string }).correct_key ??
              (mc as { correct_option?: string }).correct_option
            const explanation = (mc as { explanation?: string }).explanation
            const isChecked = Boolean(picked && expectedOpt)
            const isRight = isChecked && picked.toUpperCase() === expectedOpt?.toUpperCase()
            return (
              <div
                key={mc.id}
                data-testid={`diagram-micro-check-${mc.id}`}
                className="p-3.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 space-y-2.5"
              >
                <p className="text-xs font-bold text-on-surface">
                  <span className="font-mono text-primary mr-1.5">MC{idx + 1}.</span>
                  {mc.question ?? mc.prompt ?? ''}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Object.entries(mc.options).map(([key, text]) => {
                    const isSelected = picked === key
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onSelectAnswer(mc.id, key)}
                        data-testid={`micro-check-opt-${mc.id}-${key}`}
                        className={`text-left px-3 py-2 rounded-lg text-xs border transition-colors cursor-pointer flex items-start gap-2 ${
                          isSelected
                            ? isChecked && !isRight
                              ? 'bg-ai-sunlit-bg border-tertiary text-ai-sunlit-text font-bold'
                              : 'bg-primary-container/50 border-primary text-on-primary-container font-bold'
                            : 'bg-white border-outline-variant/50 text-on-surface hover:border-primary/40'
                        }`}
                      >
                        <span className="font-mono font-bold shrink-0">{key}.</span>
                        <span className="flex-1">{text}</span>
                        {isSelected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                        )}
                      </button>
                    )
                  })}
                </div>
                {isChecked && (
                  <p
                    className={`text-[11px] font-medium px-3 py-2 rounded-lg ${
                      isRight
                        ? 'bg-primary-container/35 text-on-primary-container'
                        : 'bg-ai-sunlit-bg text-ai-sunlit-text border border-ai-sunlit-border/40'
                    }`}
                  >
                    {isRight
                      ? `Chính xác! ${explanation ?? 'Bạn đã nắm đúng cơ chế từ sơ đồ.'}`
                      : `Chưa chính xác — hãy đối chiếu lại luồng các bước trên sơ đồ hoặc bài giảng bên dưới rồi chọn lại.`}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Expanded Fullscreen Modal Popup */}
      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Phóng to sơ đồ ${dsl.title}`}
          className="fixed inset-0 z-50 bg-inverse-surface/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setExpanded(false)
          }}
        >
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-outline-variant shadow-2xl">
            <div className="px-5 py-3.5 border-b border-surface-container flex items-center justify-between gap-3">
              <h3 className="text-sm font-headline font-bold text-on-surface">
                Sơ đồ Luồng Kiến trúc: {dsl.title}
              </h3>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Đóng cửa sổ phóng to"
                className="p-1.5 rounded-lg text-outline hover:bg-surface-container-low cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {renderStage(true)}
          </div>
        </div>
      )}
    </section>
  )
}
