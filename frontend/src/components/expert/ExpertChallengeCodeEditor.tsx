import { useRef, useState } from 'react'
import { CheckCircle2, Code2 } from 'lucide-react'

export interface ExpertChallengeCodeEditorProps {
  starterCode: string
  solutionCode: string
  onStarterCodeChange: (val: string) => void
  onSolutionCodeChange: (val: string) => void
}

export function ExpertChallengeCodeEditor({
  starterCode,
  solutionCode,
  onStarterCodeChange,
  onSolutionCodeChange,
}: ExpertChallengeCodeEditorProps) {
  const [activeEditorTab, setActiveEditorTab] = useState<'starter' | 'solution'>('starter')
  const gutterRef = useRef<HTMLDivElement>(null)
  const activeCode = activeEditorTab === 'starter' ? starterCode : solutionCode
  const lineCount = Math.max(10, activeCode.split('\n').length)

  const syncScroll = (scrollTop: number) => {
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop
  }

  return (
    <div className="lg:col-span-6 bg-surface-bright rounded-xl border border-outline-variant overflow-hidden">
      <div className="flex items-center justify-between bg-background px-4 pt-3 border-b border-outline-variant">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveEditorTab('starter')}
            className={`px-3.5 py-2 text-xs rounded-t-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeEditorTab === 'starter'
                ? 'bg-obsidian text-tertiary-fixed'
                : 'text-outline hover:text-on-surface'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Buggy Starter Code (Phải Fail &ge; 1 test)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveEditorTab('solution')}
            className={`px-3.5 py-2 text-xs rounded-t-lg font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeEditorTab === 'solution'
                ? 'bg-obsidian text-obsidian-accent'
                : 'text-outline hover:text-on-surface'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reference Solution (Phải Pass 100%)</span>
          </button>
        </div>
      </div>

      <div className="bg-obsidian p-4 flex font-mono text-xs leading-6">
        <div
          ref={gutterRef}
          className="select-none text-obsidian-muted text-right pr-3 border-r border-obsidian-border max-h-[304px] overflow-hidden"
          aria-hidden="true"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{String(i + 1).padStart(2, '0')}</div>
          ))}
        </div>
        {activeEditorTab === 'starter' ? (
          <textarea
            aria-label="Buggy Starter Code"
            rows={12}
            value={starterCode}
            onChange={(e) => onStarterCodeChange(e.target.value)}
            onScroll={(e) => syncScroll(e.currentTarget.scrollTop)}
            spellCheck={false}
            className="flex-1 w-full h-[304px] overflow-y-auto bg-transparent text-obsidian-ink pl-3 font-mono text-xs leading-6 focus:outline-none resize-none"
          />
        ) : (
          <textarea
            aria-label="Reference Solution Code"
            rows={12}
            value={solutionCode}
            onChange={(e) => onSolutionCodeChange(e.target.value)}
            onScroll={(e) => syncScroll(e.currentTarget.scrollTop)}
            spellCheck={false}
            className="flex-1 w-full h-[304px] overflow-y-auto bg-transparent text-obsidian-accent pl-3 font-mono text-xs leading-6 focus:outline-none resize-none"
          />
        )}
      </div>
    </div>
  )
}
