import { useEffect, useState } from 'react'
import { AlertCircle, Cpu, Save } from 'lucide-react'

interface DiagramDslEditorProps {
  conceptSlug: string
  initialDsl: Record<string, unknown> | null | undefined
  onSaveDiagram: (conceptSlug: string, dsl: Record<string, unknown>) => Promise<void>
}

export function DiagramDslEditor({
  conceptSlug,
  initialDsl,
  onSaveDiagram,
}: DiagramDslEditorProps) {
  const [rawJson, setRawJson] = useState('')
  const [parseError, setParseError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setRawJson(
      initialDsl
        ? JSON.stringify(initialDsl, null, 2)
        : JSON.stringify(
            {
              title: `Luồng Kiến trúc: ${conceptSlug}`,
              nodes: [
                { id: 'client', label: 'Client', role: 'entry', detail: 'Gửi yêu cầu' },
                { id: 'service', label: 'Core Service', role: 'processor', detail: 'Xử lý logic' },
              ],
              steps: [{ from: 'client', to: 'service', label: '1. Gửi request' }],
              failure_mode: {
                node_id: 'service',
                title: 'Mô phỏng sự cố timeout',
                impact: 'Tăng độ trễ p95',
                mitigation: 'Áp dụng circuit breaker & fallback',
              },
              micro_checks: [],
            },
            null,
            2,
          ),
    )
    setParseError(null)
  }, [conceptSlug, initialDsl])

  const handleSave = async () => {
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.nodes)) {
        setParseError('JSON phải có trường "nodes" dạng mảng.')
        return
      }
      setParseError(null)
      setSaving(true)
      await onSaveDiagram(conceptSlug, parsed)
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Cú pháp JSON không hợp lệ.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl border border-outline-variant bg-surface-bright p-4" data-testid="expert-diagram-dsl-editor">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-secondary" />
          <h4 className="text-sm font-semibold text-on-surface">
            Sơ đồ kiến trúc động (JSON/DSL) · <span className="font-mono text-xs">{conceptSlug}</span>
          </h4>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 text-xs font-semibold text-on-secondary hover:opacity-90 disabled:opacity-45 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? 'Đang lưu...' : 'Lưu Sơ đồ DSL'}
        </button>
      </div>

      {parseError && (
        <div className="mb-2 flex items-center gap-1.5 rounded-lg bg-error-container px-3 py-2 text-xs text-error">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {parseError}
        </div>
      )}

      <textarea
        value={rawJson}
        onChange={(e) => setRawJson(e.target.value)}
        rows={10}
        spellCheck={false}
        className="w-full rounded-lg border border-outline-variant bg-background p-3 font-mono text-xs text-on-surface focus:border-secondary focus:bg-surface-bright focus:outline-none"
      />
    </div>
  )
}
