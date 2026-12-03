export type SyntaxLanguage = 'sql' | 'python' | 'javascript' | string

export type SyntaxTokenType =
  | 'keyword'
  | 'string'
  | 'number'
  | 'comment'
  | 'function'
  | 'operator'
  | 'plain'

export interface SyntaxToken {
  type: SyntaxTokenType
  value: string
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'ON',
  'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'AS', 'AND', 'OR', 'NOT',
  'IN', 'IS', 'NULL', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'INDEX', 'ALTER', 'DROP', 'BEGIN', 'COMMIT', 'ROLLBACK',
  'TRANSACTION', 'EXPLAIN', 'ANALYZE', 'WITH', 'DISTINCT', 'COUNT', 'SUM',
  'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'OVER',
  'PARTITION', 'ROW_NUMBER', 'RANK', 'UNION', 'ALL', 'EXISTS', 'PRIMARY', 'KEY',
])

const PY_KEYWORDS = new Set([
  'def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and',
  'or', 'is', 'None', 'True', 'False', 'import', 'from', 'as', 'class', 'try',
  'except', 'finally', 'raise', 'with', 'async', 'await', 'yield', 'pass',
  'break', 'continue', 'lambda', 'assert', 'len', 'range', 'dict', 'list', 'set',
])

const JS_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while',
  'of', 'in', 'async', 'await', 'try', 'catch', 'finally', 'throw', 'new',
  'class', 'extends', 'import', 'export', 'from', 'default', 'true', 'false',
  'null', 'undefined', 'switch', 'case', 'break', 'continue', 'typeof', 'Promise',
])

function getKeywordSet(language: SyntaxLanguage): { words: Set<string>; caseInsensitive: boolean } {
  const lang = language.toLowerCase()
  if (lang === 'sql') return { words: SQL_KEYWORDS, caseInsensitive: true }
  if (lang === 'javascript' || lang === 'js' || lang === 'ts' || lang === 'typescript') {
    return { words: JS_KEYWORDS, caseInsensitive: false }
  }
  return { words: PY_KEYWORDS, caseInsensitive: false }
}

const TOKEN_RE =
  /(--[^\n]*|#[^\n]*|\/\/[^\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b(?=\s*\()|\b[A-Za-z_][A-Za-z0-9_]*\b|[=<>!+\-*/%]+|\s+|.)/g

export function tokenizeCodeLine(line: string, language: SyntaxLanguage): SyntaxToken[] {
  if (!line) return []
  const { words, caseInsensitive } = getKeywordSet(language)
  const lang = language.toLowerCase()
  const tokens: SyntaxToken[] = []
  let match: RegExpExecArray | null
  TOKEN_RE.lastIndex = 0

  while ((match = TOKEN_RE.exec(line)) !== null) {
    const val = match[0]
    if (
      (lang === 'sql' && val.startsWith('--')) ||
      (lang === 'python' && val.startsWith('#')) ||
      ((lang === 'javascript' || lang === 'js') && val.startsWith('//'))
    ) {
      tokens.push({ type: 'comment', value: val })
    } else if (val.startsWith("'") || val.startsWith('"') || val.startsWith('`')) {
      tokens.push({ type: 'string', value: val })
    } else if (/^\d/.test(val)) {
      tokens.push({ type: 'number', value: val })
    } else if (/^[A-Za-z_]/.test(val)) {
      const normalized = caseInsensitive ? val.toUpperCase() : val
      if (words.has(normalized)) {
        tokens.push({ type: 'keyword', value: val })
      } else {
        const rest = line.slice(match.index + val.length)
        if (/^\s*\(/.test(rest)) {
          tokens.push({ type: 'function', value: val })
        } else {
          tokens.push({ type: 'plain', value: val })
        }
      }
    } else if (/^[=<>!+\-*/%]+$/.test(val)) {
      tokens.push({ type: 'operator', value: val })
    } else {
      tokens.push({ type: 'plain', value: val })
    }
  }
  return tokens
}

export function extractErrorLineNumber(stderrText: string | null | undefined): number | null {
  if (!stderrText) return null
  const pyMatch = stderrText.match(/line\s+(\d+)/i)
  if (pyMatch) {
    const n = Number(pyMatch[1])
    return Number.isFinite(n) && n > 0 ? n : null
  }
  const jsMatch = stderrText.match(/:(\d+):\d+/)
  if (jsMatch) {
    const n = Number(jsMatch[1])
    return Number.isFinite(n) && n > 0 ? n : null
  }
  return null
}
