import { useState } from 'react'
import { BookOpen, Columns2, Eye, FileEdit } from 'lucide-react'
import type { EditableGraphNode } from '../../hooks/useDagTopologyEditor'
import type { DiagramMicroCheck } from '../../types/learnerV2'
import { buildCanonicalFallbackDsl } from '../../utils/diagramDefaults'
import { MarkdownRenderer } from '../ui/MarkdownRenderer'
import { PlaybookMicroChecksEditor } from './PlaybookMicroChecksEditor'

interface ConceptPlaybookEditorProps {
  selectedNode: EditableGraphNode
  isPersistedOnServer: boolean
  savingPlaybook: boolean
  onQuickSavePlaybook: (slug: string, markdown: string) => void
  onUpdateNode: (slug: string, patch: Partial<EditableGraphNode>) => void
}

export function ConceptPlaybookEditor({
  selectedNode,
  isPersistedOnServer,
  savingPlaybook,
  onQuickSavePlaybook,
  onUpdateNode,
}: ConceptPlaybookEditorProps) {
  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split')
  const charCount = selectedNode.lesson_markdown.trim().length

  return (
    <div className="space-y-5" data-testid="lesson-markdown-editor-panel">
      <div className="rounded-xl border border-outline-variant bg-surface-bright p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
          <div>
            <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Bài giảng Playbook · {selectedNode.title}</span> (
              <span className="font-mono text-xs text-primary">{selectedNode.slug}</span>)
            </h2>
            <p className="text-[11px] text-outline mt-0.5">
              Độ dài hiện tại: <strong className="font-mono">{charCount}</strong> ký tự (tối thiểu 300 ký tự, 60 từ và &ge; 3 đề mục <code className="font-mono">##</code> để xuất bản).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Chế độ soạn thảo Playbook"
              className="inline-flex rounded-lg border border-outline-variant bg-background p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                data-testid="playbook-mode-edit-btn"
                onClick={() => setViewMode('edit')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  viewMode === 'edit' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                <FileEdit className="w-3 h-3" aria-hidden="true" />
                <span>Soạn thảo</span>
              </button>
              <button
                type="button"
                data-testid="playbook-mode-split-btn"
                onClick={() => setViewMode('split')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  viewMode === 'split' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                <Columns2 className="w-3 h-3" aria-hidden="true" />
                <span>Chia đôi</span>
              </button>
              <button
                type="button"
                data-testid="playbook-mode-preview-btn"
                onClick={() => setViewMode('preview')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer ${
                  viewMode === 'preview' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
                }`}
              >
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>Xem trước</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!isPersistedOnServer || savingPlaybook || charCount < 10}
              onClick={() => onQuickSavePlaybook(selectedNode.slug, selectedNode.lesson_markdown)}
              data-testid="quick-save-playbook-btn"
              title={
                isPersistedOnServer
                  ? 'Lưu trực tiếp bài giảng Playbook xuống máy chủ'
                  : 'Hãy bấm Lưu Đồ thị trước khi lưu riêng bài giảng cho chủ đề mới'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-dim disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savingPlaybook ? 'Đang lưu...' : 'Lưu Playbook'}</span>
            </button>
          </div>
        </div>

        {!isPersistedOnServer && (
          <p className="text-xs text-ai-sunlit-text bg-ai-sunlit-bg border border-ai-sunlit-border/50 rounded-lg px-3 py-2">
            Chủ đề nháp chưa lưu lên máy chủ — nội dung Markdown này vẫn được giữ cục bộ, bấm{' '}
            <strong>Lưu Đồ thị</strong> để lưu cả nút và bài giảng.
          </p>
        )}

        <div className={viewMode === 'split' ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-start' : ''}>
          {viewMode !== 'preview' && (
            <textarea
              aria-label="Nội dung bài giảng Playbook Markdown"
              rows={20}
              value={selectedNode.lesson_markdown}
              onChange={(e) => onUpdateNode(selectedNode.slug, { lesson_markdown: e.target.value })}
              placeholder="Nhập nội dung bài giảng Markdown (tiêu đề ##, khối code ```, danh sách -)..."
              className="w-full rounded-xl border border-outline-variant bg-background p-4 text-xs font-mono text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none leading-relaxed min-h-[420px]"
            />
          )}

          {viewMode !== 'edit' && (
            <div className="p-5 rounded-xl bg-background border border-outline-variant min-h-[420px] max-h-[600px] overflow-y-auto">
              <MarkdownRenderer markdown={selectedNode.lesson_markdown} />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-outline-variant bg-surface-bright p-5 space-y-3">
        {(!selectedNode.diagram_dsl_json ||
          !Array.isArray(selectedNode.diagram_dsl_json.nodes) ||
          selectedNode.diagram_dsl_json.nodes.length === 0) && (
          <div
            data-testid="playbook-microcheck-no-diagram-hint"
            className="rounded-lg border border-ai-sunlit-border/50 bg-ai-sunlit-bg px-3 py-2 text-xs text-ai-sunlit-text"
          >
            Chủ đề chưa có Sơ đồ DSL. Khi bạn bấm <strong>Thêm câu kiểm nhanh</strong>, hệ thống sẽ tự khởi tạo khung Sơ đồ mặc định đi kèm — bấm <strong>Lưu Playbook</strong> để lưu lên máy chủ (có thể chỉnh chi tiết sơ đồ ở Bước 2).
          </div>
        )}
        <PlaybookMicroChecksEditor
          microChecks={
            Array.isArray(selectedNode.diagram_dsl_json?.micro_checks)
              ? (selectedNode.diagram_dsl_json?.micro_checks as DiagramMicroCheck[])
              : []
          }
          onChangeMicroChecks={(nextChecks) => {
            const currentDsl = selectedNode.diagram_dsl_json
            const hasValidNodes =
              currentDsl && Array.isArray(currentDsl.nodes) && currentDsl.nodes.length > 0
            const baseDsl = hasValidNodes
              ? currentDsl
              : buildCanonicalFallbackDsl(selectedNode.slug)
            onUpdateNode(selectedNode.slug, {
              diagram_dsl_json: {
                ...baseDsl,
                micro_checks: nextChecks,
              },
            })
          }}
        />
      </div>
    </div>
  )
}
