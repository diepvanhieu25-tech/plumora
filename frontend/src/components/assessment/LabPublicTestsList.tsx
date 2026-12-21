import { formatTestInputCall, formatTestValue } from '../../utils/labFormatting'

interface PublicTestCase {
  name: string
  call: string
  expected: unknown
}

interface LabPublicTestsListProps {
  language: string
  publicTestCases: PublicTestCase[]
}

export function LabPublicTestsList({ language, publicTestCases }: LabPublicTestsListProps) {
  return (
    <div className="p-5 space-y-3 flex-1 bg-surface-bright">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-mono font-semibold text-on-surface-variant">
          Bộ kiểm thử công khai ({publicTestCases.length})
        </h2>
        <span className="text-xs text-outline font-medium">+ Kiểm thử biên tự động</span>
      </div>

      <div className="divide-y divide-outline-variant border-t border-outline-variant">
        {publicTestCases.map((tc, idx) => (
          <div key={`${tc.name}-${idx}`} className="py-3 flex items-start gap-2.5">
            <span className="px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant flex items-center justify-center text-[11px] font-mono font-semibold shrink-0 mt-0.5 tabular-nums">
              {String(idx + 1).padStart(2, '0')}
            </span>
            <div className="text-xs min-w-0 flex-1 space-y-1.5">
              <p className="font-semibold text-on-surface">{tc.name}</p>
              <div className="font-mono text-[11px] text-on-surface-variant space-y-1">
                <div>
                  <span className="text-outline">Đầu vào: </span>
                  <code className="bg-surface-container-low px-1.5 py-0.5 rounded text-on-surface font-medium border border-outline-variant break-words">
                    {formatTestInputCall(tc.call, language) ?? tc.call}
                  </code>
                </div>
                <div>
                  <span className="text-outline">Kỳ vọng: </span>
                  <code className="bg-surface-container-low px-1.5 py-0.5 rounded text-primary font-medium border border-outline-variant break-words">
                    {formatTestValue(tc.expected)}
                  </code>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
