import { useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  Code2,
  Eye,
  FileQuestion,
  Layers,
  Trash2,
} from 'lucide-react'
import type {
  DagCycleAnalysis,
  EditableGraphNode,
} from '../../hooks/useDagTopologyEditor'
import type { BackOfficeView, ExpertReadinessMatrixRow } from '../../types/expert'
import { MarkdownRenderer } from '../ui/MarkdownRenderer'
import { ConceptPublishChecklistCard } from './ConceptPublishChecklistCard'

export interface ExpertNodeInspectorPanelProps {
  selectedDomain: string
  nodes: EditableGraphNode[]
  selectedNode: EditableGraphNode | null
  isPersistedOnServer: boolean
  readinessRow?: ExpertReadinessMatrixRow | null
  publishingConcept?: boolean
  cycleAnalysis: DagCycleAnalysis
  inspectorTab: 'meta' | 'lesson'
  onInspectorTabChange: (tab: 'meta' | 'lesson') => void
  onOpenDiagramTab: () => void
  onPublishConcept: (slug: string) => void
  onUnpublishConcept: (slug: string) => void
  savingPlaybook: boolean
  onQuickSavePlaybook: (slug: string, markdown: string) => void
  onUpdateNode: (slug: string, patch: Partial<EditableGraphNode>) => void
  onTogglePrereq: (targetSlug: string, prereqSlug: string) => void
  onRequestRemoveNode: (slug: string) => void
  onNavigate: (view: BackOfficeView, params?: { domainSlug?: string; conceptSlug?: string }) => void
}

export function ExpertNodeInspectorPanel({
  selectedDomain,
  nodes,
  selectedNode,
  isPersistedOnServer,
  readinessRow,
  publishingConcept = false,
  cycleAnalysis,
  inspectorTab,
  onInspectorTabChange,
  onOpenDiagramTab,
  onPublishConcept,
  onUnpublishConcept,
  savingPlaybook,
  onQuickSavePlaybook,
  onUpdateNode,
  onTogglePrereq,
  onRequestRemoveNode,
  onNavigate,
}: ExpertNodeInspectorPanelProps) {
  const [lessonPreview, setLessonPreview] = useState(false)

  return (
    <div className="lg:col-span-5 space-y-5">
      <div className="pl-surface-card p-6 space-y-4">
        {!selectedNode ? (
          <div className="p-6 text-center text-xs text-outline">
            Chọn một khái niệm trên đồ thị bên trái để chỉnh sửa thuộc tính, cạnh tiên quyết và nội dung bài giảng.
          </div>
        ) : (
          <>
            {/* Inspector Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4EFE9]">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E4F7EB] font-mono text-xs font-bold text-[#15803D]">
                    {selectedNode.slug}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#F3F8F5] text-[11px] font-mono text-outline">
                    Tầng {selectedNode.tier}/4
                  </span>
                  {!isPersistedOnServer && (
                    <span className="px-2.5 py-0.5 rounded-full bg-ai-sunlit-bg border border-ai-sunlit-border text-[10px] font-bold text-ai-sunlit-text">
                      Bản nháp mới
                    </span>
                  )}
                </div>
                <h2 className="font-semibold text-base text-on-surface mt-1.5">
                  {selectedNode.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onRequestRemoveNode(selectedNode.slug)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFF1F2] text-[#BE123C] hover:bg-[#BE123C] hover:text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Xóa Node</span>
              </button>
            </div>

            {/* Sequential 5-Pillar Readiness & Publish Gate Checklist */}
            <ConceptPublishChecklistCard
              conceptSlug={selectedNode.slug}
              lifecycleStatus={selectedNode.lifecycle_status ?? 'draft'}
              isPersistedOnServer={isPersistedOnServer}
              readinessRow={readinessRow}
              publishing={publishingConcept}
              onOpenLessonTab={() => onInspectorTabChange('lesson')}
              onOpenDiagramTab={onOpenDiagramTab}
              onOpenQuestions={() =>
                onNavigate('expert_questions', {
                  domainSlug: selectedDomain,
                  conceptSlug: selectedNode.slug,
                })
              }
              onOpenCodeLab={() =>
                onNavigate('expert_code', {
                  domainSlug: selectedDomain,
                  conceptSlug: selectedNode.slug,
                })
              }
              onPublishConcept={onPublishConcept}
              onUnpublishConcept={onUnpublishConcept}
            />

            {/* Inspector Tabs: Properties vs Lesson Markdown */}
            <div className="flex items-center gap-1 p-1 rounded-full bg-[#F1F6F3] border border-[#E4EFE9] text-xs font-semibold">
              <button
                type="button"
                onClick={() => onInspectorTabChange('meta')}
                className={`flex-1 py-1.5 px-3 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  inspectorTab === 'meta'
                    ? 'bg-[#143C29] text-white shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thuộc tính &amp; Cạnh</span>
              </button>
              <button
                type="button"
                onClick={() => onInspectorTabChange('lesson')}
                className={`flex-1 py-1.5 px-3 rounded-full inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  inspectorTab === 'lesson'
                    ? 'bg-[#143C29] text-white shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bài giảng Playbook</span>
              </button>
            </div>

            {inspectorTab === 'meta' ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="inspector-node-title"
                    className="text-xs font-bold text-on-surface block"
                  >
                    Tên hiển thị tiếng Việt
                  </label>
                  <input
                    id="inspector-node-title"
                    type="text"
                    value={selectedNode.title}
                    onChange={(e) => onUpdateNode(selectedNode.slug, { title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-background text-xs font-medium text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="inspector-node-tier"
                      className="text-xs font-bold text-on-surface block"
                    >
                      Tầng DAG (1–4)
                    </label>
                    <select
                      id="inspector-node-tier"
                      value={selectedNode.tier}
                      onChange={(e) =>
                        onUpdateNode(selectedNode.slug, { tier: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-outline-variant bg-background text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
                    >
                      {[1, 2, 3, 4].map((t) => (
                        <option key={t} value={t}>
                          Tầng {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-on-surface block">
                      Liên thông đa lĩnh vực
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNode(selectedNode.slug, { is_shared: !selectedNode.is_shared })
                      }
                      className={`w-full px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                        selectedNode.is_shared
                          ? 'bg-primary-container border-primary-fixed text-on-primary-container'
                          : 'bg-background border-outline-variant text-outline'
                      }`}
                    >
                      {selectedNode.is_shared ? 'Khái niệm Liên thông' : 'Nội bộ Lĩnh vực'}
                    </button>
                  </div>
                </div>

                {/* Prerequisite Toggle Chips */}
                <div className="space-y-2 pt-2 border-t border-outline-variant/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-on-surface">
                      Cạnh Tiên quyết Trực tiếp ({selectedNode.prerequisites.length})
                    </span>
                    <span className="text-[11px] text-outline">Nhấp để bật/tắt</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto p-1">
                    {nodes
                      .filter((other) => other.slug !== selectedNode.slug)
                      .map((other) => {
                        const checked = selectedNode.prerequisites.includes(other.slug)
                        const edgeKey = `${other.slug}->${selectedNode.slug}`
                        const cyclic = cycleAnalysis.cycleEdgeKeys.has(edgeKey)
                        return (
                          <button
                            key={other.slug}
                            type="button"
                            onClick={() => onTogglePrereq(selectedNode.slug, other.slug)}
                            className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] cursor-pointer transition-colors ${
                              cyclic
                                ? 'bg-error text-on-error border-error font-bold'
                                : checked
                                  ? 'bg-primary text-on-primary border-primary font-bold'
                                  : 'bg-background text-on-surface-variant border-outline-variant hover:border-primary'
                            }`}
                          >
                            [T{other.tier}] {other.slug}
                          </button>
                        )
                      })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3" data-testid="lesson-markdown-editor-panel">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-on-surface">
                    Nội dung Playbook ({selectedNode.lesson_markdown.length} ký tự)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        !isPersistedOnServer ||
                        savingPlaybook ||
                        selectedNode.lesson_markdown.trim().length < 10
                      }
                      onClick={() =>
                        onQuickSavePlaybook(selectedNode.slug, selectedNode.lesson_markdown)
                      }
                      data-testid="quick-save-playbook-btn"
                      title={
                        isPersistedOnServer
                          ? 'Lưu trực tiếp bài giảng xuống cơ sở dữ liệu'
                          : 'Hãy bấm Lưu cấu trúc Đồ thị trước khi lưu riêng Playbook cho node mới'
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg pl-btn-tactile-emerald disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-bold cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{savingPlaybook ? 'Đang lưu...' : 'Lưu riêng Playbook'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLessonPreview((p) => !p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg pl-btn-tactile-ghost text-[11px] font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>{lessonPreview ? 'Quay về Soạn thảo' : 'Xem trước Playbook'}</span>
                    </button>
                  </div>
                </div>

                {!isPersistedOnServer && (
                    <p className="text-[11px] text-ai-sunlit-text bg-ai-sunlit-bg border border-ai-sunlit-border/40 rounded-lg px-2.5 py-1.5">
                    Nút mới chưa tồn tại trên server — hãy bấm <strong>Lưu bản nháp Đồ thị</strong> ở thanh trên để lưu cả nút và bài giảng này.
                  </p>
                )}

                {lessonPreview ? (
                  <div className="p-4 rounded-xl bg-background border border-outline-variant max-h-96 overflow-y-auto">
                    <MarkdownRenderer markdown={selectedNode.lesson_markdown} />
                  </div>
                ) : (
                  <textarea
                    aria-label="Nội dung bài giảng Playbook Markdown"
                    rows={12}
                    value={selectedNode.lesson_markdown}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.slug, { lesson_markdown: e.target.value })
                    }
                    placeholder="Nhập nội dung bài giảng Markdown (tiêu đề ##, khối code ```, danh sách -)..."
                    className="w-full rounded-xl border border-outline-variant bg-background p-3 text-xs font-mono text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none leading-relaxed"
                  />
                )}
              </div>
            )}

            {/* Context-Preserving Jump Links to Questions & Code Challenges */}
            <div className="pt-3 border-t border-[#E4EFE9] grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onNavigate('expert_questions', {
                    domainSlug: selectedDomain,
                    conceptSlug: selectedNode.slug,
                  })
                }
                className="py-2 px-3 rounded-full bg-[#158AE2] hover:bg-[#0E6CB5] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileQuestion className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đề 5 Tầng &amp; Rubric</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate('expert_code', {
                    domainSlug: selectedDomain,
                    conceptSlug: selectedNode.slug,
                  })
                }
                className="py-2 px-3 rounded-full border border-[#E4EFE9] bg-[#F4F8F6] hover:bg-[#EDF5F1] text-on-surface text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Code2 className="w-3.5 h-3.5 text-[#28B857]" aria-hidden="true" />
                <span>Bài tập Code Sandbox</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
