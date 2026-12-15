export interface ExplanationValidationResult {
  valid: boolean
  alphaWordCount: number
  reason?: string
}

export function validateExplanation(rawText: string): ExplanationValidationResult {
  const cleaned = rawText.trim()
  const preWordCount = cleaned
    ? cleaned.split(/\s+/).filter((token) => /\p{L}/u.test(token)).length
    : 0
  if (cleaned.length < 25) {
    return {
      valid: false,
      alphaWordCount: preWordCount,
      reason: 'Cần ít nhất 25 ký tự để trình bày lập luận kỹ thuật đầy đủ.',
    }
  }
  const tokens = cleaned.split(/\s+/).filter(Boolean)
  const alphaWords = tokens
    .map((tok) => tok.toLowerCase().replace(/[^\p{L}]/gu, ''))
    .filter((w) => w.length > 0)
  const uniqueAlpha = new Set(alphaWords)
  const nonWs = cleaned.replace(/\s+/g, '')
  const alphaChars = (nonWs.match(/\p{L}/gu) ?? []).length
  const alphaRatio = alphaChars / Math.max(1, nonWs.length)

  if (alphaWords.length < 5 || uniqueAlpha.size < 4 || alphaRatio < 0.45) {
    return {
      valid: false,
      alphaWordCount: alphaWords.length,
      reason:
        'Câu trả lời cần ít nhất 5 từ kỹ thuật có nghĩa (không chấp nhận chỉ nhập số hoặc lặp từ vô nghĩa).',
    }
  }
  return { valid: true, alphaWordCount: alphaWords.length }
}
