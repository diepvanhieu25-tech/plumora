import { useEffect, useId, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Maximize2,
  Pause,
  Play,
  ShieldAlert,
  X,
} from 'lucide-react'
import type { DiagramDsl } from '../../types'
import { computeDiagramSvgLayout } from '../../utils/diagramSvgLayout'

interface ArchitectureMotionPlayerProps {
  dsl: DiagramDsl
}

function edgeMatchesActiveStep(
  from: string,
  to: string,
  activeEdges: Array<[string, string]> | string[] | undefined,
  activeNodes: Set<string>,
): boolean {
  if (activeEdges && activeEdges.length > 0) {
    return activeEdges.some((item) => {
      if (Array.isArray(item)) return item[0] === from && item[1] === to
      return item === `${from}->${to}` || item === `${from}:${to}`
    })
  }
  return activeNodes.has(from) && activeNodes.has(to)
}

export function ArchitectureMotionPlayer({ dsl }: ArchitectureMotionPlayerProps) {
  const uid = useId().replace(/:/g, '')
  const [stepIdx, setStepIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [failureMode, setFailureMode] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const steps = useMemo(() => dsl.steps ?? [], [dsl.steps])
  const currentStep = steps[stepIdx] ?? null
  const failure = dsl.failure_scenario ?? null

  const layout = useMemo(
    () => computeDiagramSvgLayout(dsl.nodes ?? [], dsl.edges ?? []),
    [dsl.nodes, dsl.edges],
  )

  useEffect(() => {
    setStepIdx(0)
    setFailureMode(false)
    setPlaying(false)
  }, [dsl.title])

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
  const labelById = new Map((dsl.nodes ?? []).map((n) => [n.id, n.label]))

  function handleSelectNode(nodeId: string) {
    const matchIdx = steps.findIndex((s) => (s.active_nodes ?? []).includes(nodeId))
    if (matchIdx >= 0) {
      setFailureMode(false)
      setPlaying(false)
      setStepIdx(matchIdx)
    }
  }

  function renderStage(isModal: boolean) {
    const scope = `${uid}-${isModal ? 'modal' : 'stage'}`
    const markerIdle = `${scope}-arrow-idle`
    const markerActive = `${scope}-arrow-active`
    const markerError = `${scope}-arrow-error`
    const gridId = `${scope}-dotgrid`

    return (
      <div className="p-4 sm:p-5 bg-surface-container-low/65 space-y-4">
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
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-primary text-on-primary shadow-2xs'
                      : 'bg-surface-bright border border-outline-variant text-on-surface-variant hover:border-primary/50'
                  }`}
                >
                  Bước {idx + 1}
                  {st.title ? `: ${st.title}` : ''}
                </button>
              )
            })}
          </div>
        )}

        {/* Interactive Architectural Flow SVG Canvas */}
        <div className="rounded-xl border border-outline-variant bg-surface-bright overflow-x-auto">
          <svg
            data-testid={isModal ? 'architecture-svg-canvas-modal' : 'architecture-svg-canvas'}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className={`w-full h-auto block ${isModal ? 'min-w-[680px]' : 'min-w-[540px]'}`}
            role="img"
            aria-label={`Sơ đồ kiến trúc ${dsl.title}`}
          >
            <defs>
              <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="10" cy="10" r="1" fill="var(--color-outline-variant)" />
              </pattern>
              <marker
                id={markerIdle}
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--color-outline)" />
              </marker>
              <marker
                id={markerActive}
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--color-primary)" />
              </marker>
              <marker
                id={markerError}
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 z" fill="var(--color-error)" />
              </marker>
            </defs>

            <rect width={layout.width} height={layout.height} fill={`url(#${gridId})`} />

            {/* Directed Architecture Edges */}
            {layout.edges.map((edge) => {
              const isEdgeFail =
                failureMode && (activeNodes.has(edge.spec.from) || activeNodes.has(edge.spec.to))
              const isEdgeActive =
                !failureMode &&
                edgeMatchesActiveStep(
                  edge.spec.from,
                  edge.spec.to,
                  currentStep?.active_edges,
                  activeNodes,
                )
              const strokeColor = isEdgeFail
                ? 'var(--color-error)'
                : isEdgeActive
                  ? 'var(--color-primary)'
                  : 'var(--color-outline)'
              const markerRef = isEdgeFail
                ? `url(#${markerError})`
                : isEdgeActive
                  ? `url(#${markerActive})`
                  : `url(#${markerIdle})`
              return (
                <path
                  key={`${edge.spec.from}-${edge.spec.to}-${edge.index}`}
                  d={edge.pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isEdgeFail || isEdgeActive ? 2.4 : 1.4}
                  strokeOpacity={isEdgeFail || isEdgeActive ? 1 : 0.55}
                  className={isEdgeActive && !isEdgeFail ? 'pl-water-flow' : undefined}
                  markerEnd={markerRef}
                />
              )
            })}

            {/* Architectural Component Nodes */}
            {layout.nodes.map((node) => {
              const isActive = activeNodes.has(node.spec.id)
              const stroke = isActive
                ? failureMode
                  ? 'var(--color-error)'
                  : 'var(--color-primary)'
                : 'var(--color-outline-variant)'
              const fill = isActive
                ? failureMode
                  ? 'var(--color-error-container)'
                  : 'var(--color-primary-container)'
                : 'var(--color-surface-bright)'

              return (
                <g
                  key={node.spec.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`diagram-node-${node.spec.id}`}
                  onClick={() => handleSelectNode(node.spec.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleSelectNode(node.spec.id)
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={10}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isActive ? 2.2 : 1.2}
                  />
                  <text
                    x={node.x + 12}
                    y={node.y + 20}
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                    fontWeight="600"
                    fill={
                      isActive
                        ? failureMode
                          ? 'var(--color-error)'
                          : 'var(--color-primary)'
                        : 'var(--color-outline)'
                    }
                  >
                    {`${String(node.index + 1).padStart(2, '0')} · ${node.spec.role ?? 'node'}`}
                  </text>
                  {node.lines.map((line, lineIdx) => (
                    <text
                      key={lineIdx}
                      x={node.x + 12}
                      y={node.y + 40 + lineIdx * 16}
                      fontSize="12"
                      fontWeight="700"
                      fontFamily="var(--font-sans)"
                      fill="var(--color-on-surface)"
                    >
                      {line}
                    </text>
                  ))}
                </g>
              )
            })}

            {/* Edge Label Pills on Top Layer */}
            <g className="diagram-edge-labels-layer">
              {layout.edges.map((edge) => {
                if (!edge.labelText) return null
                const isFail =
                  failureMode && (activeNodes.has(edge.spec.from) || activeNodes.has(edge.spec.to))
                const isActive =
                  !failureMode &&
                  edgeMatchesActiveStep(
                    edge.spec.from,
                    edge.spec.to,
                    currentStep?.active_edges,
                    activeNodes,
                  )
                const halfW = edge.labelW / 2
                return (
                  <g
                    key={`label-${edge.spec.from}-${edge.spec.to}-${edge.index}`}
                    transform={`translate(${edge.labelX.toFixed(1)}, ${edge.labelY.toFixed(1)})`}
                  >
                    <rect
                      x={-halfW}
                      y={-10}
                      width={edge.labelW}
                      height={edge.labelH}
                      rx={4}
                      fill="var(--color-surface-bright)"
                      stroke="var(--color-outline-variant)"
                      strokeWidth="1"
                    />
                    <text
                      x="0"
                      y="2"
                      textAnchor="middle"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                      fontWeight={isActive || isFail ? '600' : '500'}
                      fill={
                        isFail
                          ? 'var(--color-error)'
                          : isActive
                            ? 'var(--color-primary)'
                            : 'var(--color-on-surface-variant)'
                      }
                    >
                      {edge.labelText}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>
        </div>

        {/* Plain-Language Step / Failure Explanation */}
        <div
          className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
            failureMode
              ? 'bg-error-container/35 border-error/45 text-on-surface'
              : 'bg-surface-bright border-outline-variant text-on-surface'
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
                const activeEdges = (dsl.edges ?? []).filter((e) =>
                  edgeMatchesActiveStep(e.from, e.to, currentStep.active_edges, activeNodes),
                )
                if (activeEdges.length === 0) return null
                return (
                  <div className="pt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-outline">
                      Luồng dữ liệu đang kích hoạt:
                    </span>
                    {activeEdges.slice(0, 3).map((e, eIdx) => (
                      <span
                        key={`${e.from}-${e.to}-${eIdx}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-container/60 text-on-primary-container text-[10px] font-mono font-semibold"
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
      className="rounded-xl border border-outline-variant bg-surface-bright overflow-hidden"
    >
      <div className="px-4 py-3.5 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-headline font-bold text-on-surface">
              Sơ đồ Luồng Kiến trúc: {dsl.title}
            </h2>
            <p className="text-[11px] text-on-surface-variant">
              {failureMode
                ? 'Đang mô phỏng sự cố hệ thống'
                : `Bước ${Math.min(stepIdx + 1, Math.max(1, steps.length))} / ${Math.max(1, steps.length)} — Nhấn node hoặc từng bước để quan sát luồng xử lý`}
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
                  ? 'bg-error text-on-error border-error'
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
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto bg-surface-bright rounded-xl border border-outline-variant shadow-xl">
            <div className="px-5 py-3.5 border-b border-outline-variant flex items-center justify-between gap-3">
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
