import { useEffect, useState } from 'react'
import { Bot, FolderPlus, Loader2, Pencil, Plus } from 'lucide-react'
import { slugifyVietnamese } from '../../utils/slugify'
import {
  BO_FIELD_INPUT_CLS,
  BO_FIELD_LABEL_CLS,
  BO_FIELD_SELECT_CLS,
  BO_FIELD_TEXTAREA_CLS,
  BackOfficeFormModal,
} from '../ui/BackOfficeFormModal'
import { InfoTooltip } from '../ui/InfoTooltip'

interface CreateDomainModalProps {
  isOpen: boolean
  onClose: () => void
  onCreate: (input: { slug: string; title: string; description: string }) => Promise<void>
}

export function CreateDomainModal({ isOpen, onClose, onCreate }: CreateDomainModalProps) {
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [editingSlug, setEditingSlug] = useState(false)
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setTitle('')
      setSlug('')
      setSlugTouched(false)
      setEditingSlug(false)
      setDescription('')
      setErrorMsg(null)
    }
  }, [isOpen])

  function handleTitleChange(val: string) {
    setTitle(val)
    if (!slugTouched) setSlug(slugifyVietnamese(val))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanTitle = title.trim()
    const cleanSlug = (slug.trim() || slugifyVietnamese(cleanTitle)).toLowerCase()
    if (!cleanTitle || !cleanSlug) {
      setEditingSlug(true)
      setErrorMsg('Vui lòng nhập đầy đủ tên lĩnh vực và mã slug hợp lệ.')
      return
    }
    setSubmitting(true)
    setErrorMsg(null)
    try {
      await onCreate({
        slug: cleanSlug,
        title: cleanTitle,
        description: description.trim() || `Lộ trình ${cleanTitle}`,
      })
      onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo lĩnh vực mới')
    } finally {
      setSubmitting(false)
    }
  }

  const previewSlug = slug.trim() || slugifyVietnamese(title) || 'tu-dong-tao-tu-ten'

  return (
    <BackOfficeFormModal
      isOpen={isOpen}
      onClose={onClose}
      submitting={submitting}
      testId="create-domain-modal"
      titleId="create-domain-modal-title"
      title="Tạo Lĩnh vực Mới"
      subtitle="Khởi tạo ở trạng thái Nháp cho đến khi kiểm duyệt đủ chủ đề."
      icon={<FolderPlus className="w-[18px] h-[18px]" aria-hidden="true" />}
      tone="emerald"
      errorMessage={errorMsg}
      errorTestId="create-domain-error"
      onSubmit={(e) => void handleSubmit(e)}
      footerRight={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-semibold text-on-surface-variant disabled:opacity-45 cursor-pointer"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            disabled={submitting || !title.trim()}
            data-testid="create-domain-submit-btn"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{submitting ? 'Đang tạo...' : 'Tạo lĩnh vực'}</span>
          </button>
        </>
      }
    >
      <div className="space-y-1.5">
        <label htmlFor="create-domain-title" className={BO_FIELD_LABEL_CLS}>
          Tên lĩnh vực <span className="text-error">*</span>
        </label>
        <input
          id="create-domain-title"
          type="text"
          autoFocus
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="vd: Bảo mật Hạ tầng Cloud"
          className={BO_FIELD_INPUT_CLS}
          required
        />
      </div>

      {!editingSlug ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-outline shrink-0">Mã định danh:</span>
            <code
              data-testid="create-domain-slug-preview"
              className="font-mono font-medium text-on-surface truncate"
            >
              {previewSlug}
            </code>
            <InfoTooltip
              mode="click"
              icon="info"
              label="Giải thích mã định danh slug"
              title="Mã định danh (slug)"
              text="Tự động tạo từ tên lĩnh vực. Chỉ dùng chữ thường không dấu, số và dấu gạch ngang; dùng trong đường dẫn URL và API."
            />
          </div>
          <button
            type="button"
            data-testid="toggle-edit-domain-slug-btn"
            onClick={() => setEditingSlug(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-primary hover:bg-primary-container/60 shrink-0 cursor-pointer"
          >
            <Pencil className="w-3 h-3" aria-hidden="true" />
            <span>Sửa mã</span>
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label htmlFor="create-domain-slug" className={BO_FIELD_LABEL_CLS}>
            <span>Mã định danh (slug)</span>
            <span className="text-error">*</span>
            <InfoTooltip
              mode="click"
              icon="info"
              label="Giải thích mã định danh slug"
              title="Quy tắc đặt slug"
              text="Chỉ dùng chữ thường không dấu, số và dấu gạch ngang (vd: bao-mat-ha-tang-cloud)."
            />
          </label>
          <input
            id="create-domain-slug"
            type="text"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true)
              setSlug(e.target.value)
            }}
            placeholder="vd: bao-mat-ha-tang-cloud"
            className={`${BO_FIELD_INPUT_CLS} font-mono`}
            required
          />
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="create-domain-desc" className={BO_FIELD_LABEL_CLS}>
          <span>Mô tả lộ trình</span>
          <span className="text-[11px] font-normal text-outline">(tùy chọn)</span>
        </label>
        <textarea
          id="create-domain-desc"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả ngắn mục tiêu kiến thức của lĩnh vực..."
          className={BO_FIELD_TEXTAREA_CLS}
        />
      </div>
    </BackOfficeFormModal>
  )
}

interface CreateConceptModalProps {
  isOpen: boolean
  domainSlug: string
  existingSlugs: string[]
  onClose: () => void
  onCreate: (input: { slug: string; title: string; tier: number; isShared: boolean }) => boolean | Promise<boolean>
  onSwitchToCopilot: () => void
}

export function CreateConceptModal({
  isOpen,
  domainSlug,
  existingSlugs,
  onClose,
  onCreate,
  onSwitchToCopilot,
}: CreateConceptModalProps) {
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [editingSlug, setEditingSlug] = useState(false)
  const [tier, setTier] = useState(1)
  const [isShared, setIsShared] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setTitle('')
      setSlug('')
      setSlugTouched(false)
      setEditingSlug(false)
      setTier(1)
      setIsShared(false)
      setErrorMsg(null)
    }
  }, [isOpen])

  function handleTitleChange(val: string) {
    setTitle(val)
    if (!slugTouched) setSlug(slugifyVietnamese(val))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanTitle = title.trim()
    const cleanSlug = (slug.trim() || slugifyVietnamese(cleanTitle)).toLowerCase()
    if (!cleanTitle || !cleanSlug) {
      setEditingSlug(true)
      setErrorMsg('Vui lòng nhập đầy đủ tên chủ đề và mã slug hợp lệ.')
      return
    }
    if (existingSlugs.includes(cleanSlug)) {
      setEditingSlug(true)
      setErrorMsg(`Chủ đề '${cleanSlug}' đã tồn tại trong đồ thị '${domainSlug}'.`)
      return
    }
    setSubmitting(true)
    setErrorMsg(null)
    try {
      const created = await onCreate({ slug: cleanSlug, title: cleanTitle, tier, isShared })
      if (created) onClose()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tạo chủ đề nháp lên máy chủ.')
    } finally {
      setSubmitting(false)
    }
  }

  const previewSlug = slug.trim() || slugifyVietnamese(title) || 'tu-dong-tao-tu-ten'

  return (
    <BackOfficeFormModal
      isOpen={isOpen}
      onClose={onClose}
      submitting={submitting}
      testId="create-concept-modal"
      titleId="create-concept-modal-title"
      title={`Thêm Chủ đề Mới (${domainSlug})`}
      subtitle="Lưu ngay lên máy chủ ở trạng thái Nháp để soạn đủ 4 bước trong Studio."
      icon={<Plus className="w-[18px] h-[18px]" aria-hidden="true" />}
      tone="emerald"
      errorMessage={errorMsg}
      errorTestId="create-concept-error"
      onSubmit={(e) => void handleSubmit(e)}
      footerLeft={
        <button
          type="button"
          onClick={() => {
            onClose()
            onSwitchToCopilot()
          }}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-primary/25 bg-primary-container/50 hover:bg-primary-container text-xs font-semibold text-primary cursor-pointer"
        >
          <Bot className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Tạo nhanh bằng AI Copilot</span>
        </button>
      }
      footerRight={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-9 px-4 rounded-xl border border-outline-variant bg-surface-bright hover:bg-surface-container-low text-xs font-semibold text-on-surface-variant disabled:opacity-45 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || !title.trim()}
            data-testid="create-concept-submit-btn"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-semibold disabled:opacity-45 cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{submitting ? 'Đang tạo...' : 'Tạo chủ đề Nháp'}</span>
          </button>
        </>
      }
    >
      <div className="space-y-1.5">
        <label htmlFor="create-concept-title" className={BO_FIELD_LABEL_CLS}>
          Tên chủ đề (tiếng Việt) <span className="text-error">*</span>
        </label>
        <input
          id="create-concept-title"
          type="text"
          autoFocus
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="vd: Hàng đợi Thông điệp Kafka"
          className={BO_FIELD_INPUT_CLS}
          required
        />
      </div>

      {!editingSlug ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-outline shrink-0">Mã chủ đề:</span>
            <code
              data-testid="create-concept-slug-preview"
              className="font-mono font-medium text-on-surface truncate"
            >
              {previewSlug}
            </code>
          </div>
          <button
            type="button"
            data-testid="toggle-edit-concept-slug-btn"
            onClick={() => setEditingSlug(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-primary hover:bg-primary-container/60 shrink-0 cursor-pointer"
          >
            <Pencil className="w-3 h-3" aria-hidden="true" />
            <span>Sửa mã</span>
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <label htmlFor="create-concept-slug" className={BO_FIELD_LABEL_CLS}>
            Mã chủ đề (slug) <span className="text-error">*</span>
          </label>
          <input
            id="create-concept-slug"
            type="text"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true)
              setSlug(e.target.value)
            }}
            placeholder="vd: hang-doi-thong-diep-kafka"
            className={`${BO_FIELD_INPUT_CLS} font-mono`}
            required
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div className="space-y-1.5">
          <label htmlFor="create-concept-tier" className={BO_FIELD_LABEL_CLS}>
            Tầng kiến thức (1–4)
          </label>
          <select
            id="create-concept-tier"
            value={tier}
            onChange={(e) => setTier(Number(e.target.value))}
            className={BO_FIELD_SELECT_CLS}
          >
            <option value={1}>Tầng 1 — Nền tảng</option>
            <option value={2}>Tầng 2 — Cơ chế cốt lõi</option>
            <option value={3}>Tầng 3 — Kiến trúc ứng dụng</option>
            <option value={4}>Tầng 4 — Chuyên sâu &amp; Vận hành</option>
          </select>
        </div>

        <label className="h-10 flex items-center gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low px-3 text-xs font-medium text-on-surface cursor-pointer">
          <input
            type="checkbox"
            checked={isShared}
            onChange={(e) => setIsShared(e.target.checked)}
            className="w-4 h-4 accent-primary shrink-0"
          />
          <span className="truncate">Liên thông (Shared Core)</span>
          <InfoTooltip
            mode="click"
            icon="info"
            align="right"
            label="Giải thích khái niệm Shared Core"
            title="Khái niệm liên thông đa lĩnh vực"
            text="Dùng chung trạng thái nắm vững của học viên nếu chủ đề này xuất hiện trên nhiều chuyên ngành SE khác nhau."
          />
        </label>
      </div>
    </BackOfficeFormModal>
  )
}
