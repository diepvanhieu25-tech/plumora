import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Settings2, Trash2, X } from 'lucide-react'
import type { DomainListItem } from '../../types/learnerV2'
import { SafetyConfirmModal } from '../ui/SafetyConfirmModal'

interface DomainManageModalProps {
  isOpen: boolean
  domain: DomainListItem | null
  isPublished: boolean
  onClose: () => void
  onUpdate: (slug: string, payload: { title: string; description: string }) => Promise<void>
  onDeleteDraft: (slug: string) => Promise<void>
}

export function DomainManageModal({
  isOpen,
  domain,
  isPublished,
  onClose,
  onUpdate,
  onDeleteDraft,
}: DomainManageModalProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  useEffect(() => {
    if (!isOpen || !domain) return
    setTitle(domain.title.replace(/\s*\[Draft\]\s*$/i, ''))
    setDescription(domain.description ?? '')
    setError(null)
    setConfirmDeleteOpen(false)
  }, [isOpen, domain])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !deleting && !confirmDeleteOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, saving, deleting, confirmDeleteOpen, onClose])

  if (!isOpen || !domain) return null

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (title.trim().length < 2) {
      setError('Tên lĩnh vực phải có ít nhất 2 ký tự.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onUpdate(domain.slug, { title: title.trim(), description: description.trim() })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể cập nhật thông tin lĩnh vực')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmDelete = async () => {
    setDeleting(true)
    setError(null)
    try {
      await onDeleteDraft(domain.slug)
      setConfirmDeleteOpen(false)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xóa lĩnh vực nháp')
      setConfirmDeleteOpen(false)
    } finally {
      setDeleting(false)
    }
  }

  const modalContent = (
    <div
      data-portal="backoffice"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-domain-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-inverse-surface/45 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!saving && !deleting) onClose()
      }}
      data-testid="manage-domain-modal"
    >
        <div
          className="w-full max-w-md rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-outline-variant px-5 py-3.5">
            <h3 id="manage-domain-title" className="text-sm font-bold text-on-surface flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Quản lý Lĩnh vực · {domain.slug}</span>
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng quản lý lĩnh vực"
              className="rounded-lg p-1 text-outline hover:bg-surface-container-low cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSave} className="p-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-error/35 bg-error-container px-3 py-2 text-xs font-semibold text-error"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border border-outline-variant bg-surface-container-low px-3 py-2 text-xs">
              <span className="text-outline">Trạng thái phát hành:</span>
              <span className={`font-semibold ${isPublished ? 'text-primary' : 'text-ai-sunlit-text'}`}>
                {isPublished ? 'Đã xuất bản (Learn)' : 'Bản nháp (Draft)'}
              </span>
            </div>

            <label className="block text-xs font-medium text-on-surface-variant">
              Tên hiển thị tiếng Việt
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                data-testid="manage-domain-title-input"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs text-on-surface"
                required
              />
            </label>

            <label className="block text-xs font-medium text-on-surface-variant">
              Mô tả lĩnh vực
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                data-testid="manage-domain-desc-input"
                className="mt-1 w-full rounded-lg border border-outline-variant bg-background px-3 py-2 text-xs text-on-surface resize-y"
              />
            </label>

            <div className="pt-2 border-t border-outline-variant/70 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={isPublished || saving || deleting}
                data-testid="delete-draft-domain-btn"
                title={
                  isPublished
                    ? 'Không thể xóa lĩnh vực đã xuất bản lên Learn'
                    : 'Xóa vĩnh viễn lĩnh vực nháp này'
                }
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-error/35 bg-surface-bright hover:bg-error-container text-error px-3 py-1.5 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isPublished ? 'Đã xuất bản (Khóa xóa)' : 'Xóa lĩnh vực nháp'}</span>
              </button>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-outline-variant px-3.5 py-1.5 text-xs font-semibold text-on-surface-variant cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || title.trim().length < 2}
                  data-testid="save-domain-meta-btn"
                  className="rounded-xl bg-primary hover:bg-primary-dim text-on-primary px-4 py-1.5 text-xs font-bold disabled:opacity-45 cursor-pointer"
                >
                  {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
  )

  return (
    <>
      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent}

      <SafetyConfirmModal
        isOpen={confirmDeleteOpen}
        variant="danger"
        title={`Xóa lĩnh vực nháp '${domain.slug}'?`}
        description="Toàn bộ các chủ đề nháp thuộc lĩnh vực này sẽ bị xóa vĩnh viễn khỏi cơ sở dữ liệu."
        confirmLabel="Xác nhận xóa lĩnh vực nháp"
        isSubmitting={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  )
}
