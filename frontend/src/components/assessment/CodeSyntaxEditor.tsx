import { useMemo, useRef, useState } from 'react'
import { FileCode2, Play, RotateCcw } from 'lucide-react'
import { tokenizeCodeLine, type SyntaxTokenType } from '../../utils/syntaxTokenizer'

interface CodeSyntaxEditorProps {
  filename: string
  language: string
  value: string
  onChange: (next: string) => void
  onReset: () => void
  onTryRun?: () => void
  onRun: () => void
  isLocked?: boolean
  readOnly?: boolean
  running?: boolean
  trying?: boolean
  errorLine?: number | null
  embedded?: boolean
}

const TOKEN_COLOR_CLASS: Record<SyntaxTokenType, string> = {
  keyword: 'text-syntax-keyword font-semibold',
  string: 'text-syntax-string',
  number: 'text-syntax-number',
  comment: 'text-syntax-comment italic',
  function: 'text-syntax-function',
  operator: 'text-syntax-operator',
  plain: 'text-obsidian-ink',
}

export function CodeSyntaxEditor({
  filename,
  language,
  value,
  onChange,
  onReset,
  onTryRun,
  onRun,
  isLocked = false,
  readOnly = false,
  running = false,
  trying = false,
  errorLine = null,
  embedded = false,
}: CodeSyntaxEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const gutterRef = useRef<HTMLDivElement | null>(null)
  const highlightRef = useRef<HTMLDivElement | null>(null)
  const [activeLine, setActiveLine] = useState<number>(1)

  const lines = useMemo(() => value.split('\n'), [value])
  const lineCount = Math.max(14, lines.length)

  const tokenizedLines = useMemo(
    () => lines.map((line) => tokenizeCodeLine(line, language)),
    [lines, language],
  )

  function syncActiveLine(el: HTMLTextAreaElement) {
    const pos = el.selectionStart ?? 0
    const lineNum = el.value.slice(0, pos).split('\n').length
    setActiveLine(lineNum)
  }

  function handleScroll() {
    if (!textareaRef.current) return
    const { scrollTop, scrollLeft } = textareaRef.current
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop
      highlightRef.current.scrollLeft = scrollLeft
    }
  }

  const editorBlocked = isLocked || readOnly

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      if (readOnly) return
      if (e.shiftKey) {
        if (!editorBlocked) onRun()
      } else if (onTryRun) {
        onTryRun()
      } else if (!editorBlocked) {
        onRun()
      }
      return
    }
    if (readOnly) return
    if (e.key === 'Tab') {
      e.preventDefault()
      const el = e.currentTarget
      const start = el.selectionStart
      const end = el.selectionEnd

      if (e.shiftKey) {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1
        if (value.slice(lineStart, lineStart + 4) === '    ') {
          const next = value.slice(0, lineStart) + value.slice(lineStart + 4)
          onChange(next)
          requestAnimationFrame(() => {
            el.selectionStart = Math.max(lineStart, start - 4)
            el.selectionEnd = Math.max(lineStart, end - 4)
            syncActiveLine(el)
          })
        }
      } else {
        const next = `${value.slice(0, start)}    ${value.slice(end)}`
        onChange(next)
        requestAnimationFrame(() => {
          el.selectionStart = start + 4
          el.selectionEnd = start + 4
          syncActiveLine(el)
        })
      }
    }
  }

  return (
    <div
      className={
        embedded
          ? 'bg-obsidian overflow-hidden shrink-0'
          : 'bg-obsidian rounded-xl overflow-hidden border border-obsidian-border shrink-0'
      }
    >
      {/* IDE Header Bar */}
      <div className="bg-obsidian-surface px-4 py-2.5 border-b border-obsidian-border flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-obsidian border border-obsidian-border text-obsidian-ink text-xs font-mono">
            <FileCode2 className="w-3.5 h-3.5 text-obsidian-accent" aria-hidden="true" />
            <span>{filename}</span>
          </div>
          <span className="text-xs text-obsidian-muted hidden sm:inline">
            Tab: thụt lề · Ctrl+Enter: chạy thử
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {readOnly ? (
            <span
              data-testid="code-editor-readonly-badge"
              className="inline-flex items-center px-2.5 py-1 rounded-md bg-primary/15 border border-primary/35 text-xs font-semibold text-obsidian-accent"
            >
              Chế độ chỉ đọc — Bài đã đạt 100%
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-obsidian border border-obsidian-border hover:border-obsidian-muted text-obsidian-ink text-xs font-medium cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Khôi phục mã gốc</span>
              </button>
              {onTryRun && (
                <button
                  type="button"
                  disabled={editorBlocked || !value.trim() || running || trying}
                  onClick={onTryRun}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-obsidian border border-obsidian-border text-obsidian-ink text-xs font-semibold transition-colors ${
                    isLocked
                      ? 'opacity-75 cursor-not-allowed'
                      : 'hover:border-obsidian-accent disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer'
                  }`}
                  data-testid="run-tests-btn"
                >
                  <Play className="w-3.5 h-3.5 text-obsidian-accent" aria-hidden="true" />
                  <span>{trying ? 'Đang chạy thử...' : 'Chạy thử'}</span>
                </button>
              )}
              <button
                type="button"
                disabled={editorBlocked || !value.trim() || running || trying}
                onClick={onRun}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isLocked
                    ? 'bg-obsidian border border-obsidian-border text-obsidian-ink opacity-80 cursor-not-allowed'
                    : 'bg-accent hover:bg-accent-hover text-on-accent disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer'
                }`}
                data-testid="run-code-sandbox-btn"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isLocked
                    ? 'Cần đạt >= 75% để mở khóa'
                    : running
                      ? 'Đang nộp...'
                      : 'Nộp bài'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Execution Progress Sweep */}
      {(running || trying) && (
        <div className="h-0.5 w-full bg-obsidian-border pl-runner-bar" aria-hidden="true" />
      )}

      {/* Layered Highlighted Editor */}
      <div className="py-3 px-2 font-mono text-[13px] leading-6 text-obsidian-ink flex h-[360px] relative">
        <div
          ref={gutterRef}
          className="select-none text-obsidian-muted text-right pr-3 pl-2 border-r border-obsidian-border overflow-hidden shrink-0 tabular-nums"
          aria-hidden="true"
        >
          {Array.from({ length: lineCount }, (_, i) => {
            const lineNum = i + 1
            const isErr = errorLine === lineNum
            const isAct = activeLine === lineNum
            return (
              <div
                key={lineNum}
                className={
                  isErr
                    ? 'text-rose-400 font-semibold'
                    : isAct
                      ? 'text-obsidian-accent font-semibold'
                      : ''
                }
              >
                {String(lineNum).padStart(2, '0')}
              </div>
            )
          })}
        </div>

        <div className="relative flex-1 h-full overflow-hidden">
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden px-4 whitespace-pre font-mono text-[13px] leading-6"
          >
            {tokenizedLines.map((tokens, idx) => {
              const lineNum = idx + 1
              const isErr = errorLine === lineNum
              const isAct = activeLine === lineNum
              return (
                <div
                  key={idx}
                  className={`min-h-6 -mx-4 px-4 ${
                    isErr
                      ? 'bg-rose-500/15 border-l-2 border-rose-400'
                      : isAct
                        ? 'bg-white/[0.04]'
                        : ''
                  }`}
                >
                  {tokens.length === 0 ? (
                    <span>&nbsp;</span>
                  ) : (
                    tokens.map((tok, tIdx) => (
                      <span key={tIdx} className={TOKEN_COLOR_CLASS[tok.type]}>
                        {tok.value}
                      </span>
                    ))
                  )}
                </div>
              )
            })}
          </div>

          <textarea
            ref={textareaRef}
            id="sandbox-editor"
            aria-label="Trình soạn thảo mã nguồn"
            readOnly={readOnly}
            value={value}
            onChange={(e) => {
              if (readOnly) return
              onChange(e.target.value)
              syncActiveLine(e.target)
            }}
            onClick={(e) => syncActiveLine(e.currentTarget)}
            onKeyUp={(e) => syncActiveLine(e.currentTarget)}
            onKeyDown={handleKeyDown}
            onScroll={handleScroll}
            spellCheck={false}
            wrap="off"
            className="relative z-10 w-full h-full bg-transparent text-transparent caret-accent selection:bg-accent/25 font-mono text-[13px] leading-6 px-4 focus:outline-none resize-none overflow-auto whitespace-pre"
          />
        </div>
      </div>
    </div>
  )
}
