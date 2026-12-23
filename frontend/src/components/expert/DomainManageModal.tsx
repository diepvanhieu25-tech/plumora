import { useEffect, useState } from 'react'
import { Loader2, Settings2, Trash2 } from 'lucide-react'
import type { DomainListItem } from '../../types/learnerV2'
import {
  BO_FIELD_INPUT_CLS,
  BO_FIELD_LABEL_CLS,
  BO_FIELD_TEXTAREA_CLS,
  BackOfficeFormModal,
} from '../ui/BackOfficeFormModal'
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

  return (
    <>
      <BackOfficeFormModal
        isOpen={isOpen && !confirmDeleteOpen}
        onClose={onClose}
        submitting={saving || deleting}
        testId="manage-domain-modal"
        titleId="manage-domain-title"
        title={`Quản lý Lĩnh vực · ${domain.slug}`}
        subtitle="Cập nhật tên hiển thị tiếng Việt và mô tả ngắn cho lộ trình."
        icon={<Settings2 className="h-[18px] w-[18px]" aria-hidden="true" />}
        tone="neutral"
        errorMessage={error}
        onSubmit={(e) => void handleSave(e)}
        footerRight={
          <>
            <button
              type="button"
              disabled={saving || deleting}
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-semibold text-on-surface-variant disabled:opacity-45 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || deleting || title.trim().length < 2}
              data-testid="save-domain-meta-btn"
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{saving ? 'Đang lưu...' : 'Lưu thông tin'}</span>
            </button>
          </>
        }
      >
        <div className="flex items-center justify-between rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs">
          <span className="text-on-surface-variant">Trạng thái phát hành</span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              isPublished
                ? 'bg-primary-container text-primary'
                : 'bg-tertiary-container text-tertiary'
            }`}
          >
            {isPublished ? 'Đã xuất bản (Learn)' : 'Bản nháp (Draft)'}
          </span>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="manage-domain-title-input" className={BO_FIELD_LABEL_CLS}>
            Tên hiển thị tiếng Việt <span className="text-error">*</span>
          </label>
          <input
            id="manage-domain-title-input"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            data-testid="manage-domain-title-input"
            className={BO_FIELD_INPUT_CLS}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="manage-domain-desc-input" className={BO_FIELD_LABEL_CLS}>
            Mô tả lĩnh vực
          </label>
          <textarea
            id="manage-domain-desc-input"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            data-testid="manage-domain-desc-input"
            className={BO_FIELD_TEXTAREA_CLS}
          />
        </div>

        <div className="rounded-xl border border-error/25 bg-error-container/35 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-on-surface">Vùng nguy hiểm</p>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              {isPublished
                ? 'Lĩnh vực đã xuất bản lên Learn nên đang khóa xóa. Để xóa, hãy chuyển về bản nháp (Hủy xuất bản) ở tab Kiểm duyệt trước.'
                : 'Xóa vĩnh viễn lĩnh vực nháp và toàn bộ chủ đề nháp bên trong.'}
            </p>
          </div>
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
            className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-error/35 bg-surface-bright hover:bg-error-container text-error px-3 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isPublished ? 'Đã xuất bản (Khóa xóa)' : 'Xóa lĩnh vực nháp'}</span>
          </button>
        </div>
      </BackOfficeFormModal>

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
