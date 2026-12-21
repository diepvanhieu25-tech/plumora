import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, Bot, FolderPlus, Plus, X } from 'lucide-react'
import { slugifyVietnamese } from '../../utils/slugify'

interface CreateDomainModalProps {
  isOpen: boolean
  onClose: () => void
  onCreate: (input: { slug: string; title: string; description: string }) => Promise<void>
}

export function CreateDomainModal({ isOpen, onClose, onCreate }: CreateDomainModalProps) {
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setTitle('')
      setSlug('')
      setSlugTouched(false)
      setDescription('')
      setErrorMsg(null)
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  function handleTitleChange(val: string) {
    setTitle(val)
    if (!slugTouched) {
      setSlug(slugifyVietnamese(val))
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanTitle = title.trim()
    const cleanSlug = (slug.trim() || slugifyVietnamese(cleanTitle)).toLowerCase()
    if (!cleanTitle || !cleanSlug) {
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

  const domainModal = (
    <div
      data-portal="backoffice"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-inverse-surface/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-domain-modal-title"
      data-testid="create-domain-modal"
      onClick={() => {
        if (!submitting) onClose()
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-primary-container text-primary flex items-center justify-center shrink-0">
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="create-domain-modal-title" className="text-sm font-bold text-on-surface">
                Tạo Lĩnh vực Mới
              </h2>
              <p className="text-[11px] text-outline">
                Lĩnh vực mới sẽ khởi tạo ở trạng thái Nháp cho đến khi kiểm duyệt đủ chủ đề.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng hộp thoại tạo lĩnh vực"
            className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-bright cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              data-testid="create-domain-error"
              className="rounded-xl border border-error/35 bg-error-container/50 p-3 text-xs font-semibold text-error flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="create-domain-title" className="block text-xs font-bold text-on-surface">
              Tên lĩnh vực
            </label>
            <input
              id="create-domain-title"
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="vd: Bảo mật Hạ tầng Cloud"
              className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="create-domain-slug" className="block text-xs font-bold text-on-surface">
              Mã định danh (slug)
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
              className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs font-mono text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
              required
            />
            <p className="text-[11px] text-outline">
              Tự động tạo từ tên lĩnh vực; chỉ dùng chữ thường, số và dấu gạch ngang.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="create-domain-desc" className="block text-xs font-bold text-on-surface">
              Mô tả lộ trình
            </label>
            <textarea
              id="create-domain-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn mục tiêu kiến thức của lĩnh vực..."
              className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-bright text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting || !title.trim()}
              data-testid="create-domain-submit-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors disabled:opacity-45 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{submitting ? 'Đang tạo...' : 'Tạo lĩnh vực'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(domainModal, document.body) : domainModal
}

interface CreateConceptModalProps {
  isOpen: boolean
  domainSlug: string
  existingSlugs: string[]
  onClose: () => void
  onCreate: (input: { slug: string; title: string; tier: number; isShared: boolean }) => boolean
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
  const [tier, setTier] = useState(1)
  const [isShared, setIsShared] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) {
      setTitle('')
      setSlug('')
      setSlugTouched(false)
      setTier(1)
      setIsShared(false)
      setErrorMsg(null)
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  function handleTitleChange(val: string) {
    setTitle(val)
    if (!slugTouched) {
      setSlug(slugifyVietnamese(val))
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const cleanTitle = title.trim()
    const cleanSlug = (slug.trim() || slugifyVietnamese(cleanTitle)).toLowerCase()
    if (!cleanTitle || !cleanSlug) {
      setErrorMsg('Vui lòng nhập đầy đủ tên chủ đề và mã slug hợp lệ.')
      return
    }
    if (existingSlugs.includes(cleanSlug)) {
      setErrorMsg(`Chủ đề '${cleanSlug}' đã tồn tại trong đồ thị '${domainSlug}'.`)
      return
    }
    const created = onCreate({ slug: cleanSlug, title: cleanTitle, tier, isShared })
    if (created) {
      onClose()
    }
  }

  const conceptModal = (
    <div
      data-portal="backoffice"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-inverse-surface/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-concept-modal-title"
      data-testid="create-concept-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-outline-variant bg-surface-bright shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-outline-variant bg-surface-container-low flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-secondary-container text-secondary flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="create-concept-modal-title" className="text-sm font-bold text-on-surface">
                Thêm Chủ đề Mới ({domainSlug})
              </h2>
              <p className="text-[11px] text-outline">
                Chủ đề mới luôn bắt đầu ở trạng thái Nháp (ẩn khỏi web Learn) cho đến khi đạt 5/5 trụ cột.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại thêm chủ đề"
            className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-bright cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              data-testid="create-concept-error"
              className="rounded-xl border border-error/35 bg-error-container/50 p-3 text-xs font-semibold text-error flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="create-concept-title" className="block text-xs font-bold text-on-surface">
              Tên chủ đề (tiếng Việt)
            </label>
            <input
              id="create-concept-title"
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="vd: Hàng đợi Thông điệp Kafka"
              className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1.5">
              <label htmlFor="create-concept-slug" className="block text-xs font-bold text-on-surface">
                Mã chủ đề (slug)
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
                className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs font-mono text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none"
                required
              />
            </div>

            <div className="sm:col-span-5 space-y-1.5">
              <label htmlFor="create-concept-tier" className="block text-xs font-bold text-on-surface">
                Tầng kiến thức (1–4)
              </label>
              <select
                id="create-concept-tier"
                value={tier}
                onChange={(e) => setTier(Number(e.target.value))}
                className="w-full rounded-xl border border-outline-variant bg-background px-3 py-2 text-xs font-semibold text-on-surface focus:bg-surface-bright focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value={1}>Tầng 1 — Nền tảng</option>
                <option value={2}>Tầng 2 — Cơ chế cốt lõi</option>
                <option value={3}>Tầng 3 — Kiến trúc ứng dụng</option>
                <option value={4}>Tầng 4 — Chuyên sâu &amp; Vận hành</option>
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-outline-variant bg-background p-3 text-xs text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={isShared}
              onChange={(e) => setIsShared(e.target.checked)}
              className="mt-0.5 accent-primary"
            />
            <span>
              <strong className="block">Khái niệm liên thông đa lĩnh vực (Shared Core)</strong>
              <span className="text-[11px] text-outline">
                Dùng chung trạng thái thông thạo nếu chủ đề này xuất hiện ở nhiều ngành SE khác nhau.
              </span>
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => {
                onClose()
                onSwitchToCopilot()
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-primary/30 bg-primary-container/40 text-xs font-semibold text-primary hover:bg-primary-container/70 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hoặc sinh nháp tự động bằng AI Copilot</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-bright text-xs font-semibold text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!title.trim()}
                data-testid="create-concept-submit-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary-dim text-on-primary transition-colors disabled:opacity-45 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Thêm vào đồ thị nháp</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(conceptModal, document.body) : conceptModal
}
