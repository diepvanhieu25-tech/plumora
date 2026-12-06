export function formatTestValue(val: unknown): string {
  if (val === undefined) return 'undefined'
  try {
    return typeof val === 'string' ? val : JSON.stringify(val)
  } catch {
    return String(val)
  }
}

export function formatTestInputCall(call: string | undefined, language: string): string | null {
  if (!call) return null
  if (call === 'SQL_QUERY' || (language === 'sql' && call.trim() === 'SQL_QUERY')) {
    return 'Thực thi truy vấn SQLite trên bảng dữ liệu mẫu'
  }
  return call
}
