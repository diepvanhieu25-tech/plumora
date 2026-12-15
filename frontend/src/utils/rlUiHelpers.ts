import type { V2RecommendationResponse } from '../types'
import type { MascotMood } from '../components/ui/PlumoraMascot'

export function deriveMascotMood(
  rec: V2RecommendationResponse | null | undefined,
  shouldSuggestPivot = false,
): MascotMood {
  if (!rec) return 'loading'
  if (rec.status === 'completed') return 'celebrating'
  if (shouldSuggestPivot || (rec.session_fatigue_signal ?? 0) >= 0.5) return 'supporting'
  if (rec.recommended_action?.learning_mode === 'Spaced_Review' || rec.retention_alert) {
    return 'reminding'
  }
  return 'guiding'
}

export function getTotalClusterAttempts(
  rec: V2RecommendationResponse | null | undefined,
): number {
  const stats = rec?.cluster_attempt_stats
  if (!stats) return 0
  let total = 0
  for (const entry of Object.values(stats)) {
    total += entry.total ?? 0
  }
  return total
}

export function hasMeasuredClusterTelemetry(
  rec: V2RecommendationResponse | null | undefined,
): boolean {
  if (!rec) return false
  const stats = rec.cluster_attempt_stats
  if (stats && Object.keys(stats).length > 0) {
    return getTotalClusterAttempts(rec) > 0
  }
  const rates = rec.cluster_pass_rates
  if (!rates || Object.keys(rates).length === 0) return false
  return Object.values(rates).some((rate) => rate !== 0.5)
}

export function getMascotStatusCaption(mood: MascotMood): string {
  switch (mood) {
    case 'loading':
      return 'Đang đồng bộ'
    case 'reminding':
      return 'Nhắc ôn tập'
    case 'supporting':
      return 'Hỗ trợ ZPD'
    case 'celebrating':
      return 'Hoàn thành'
    default:
      return 'Đang dẫn đường'
  }
}
