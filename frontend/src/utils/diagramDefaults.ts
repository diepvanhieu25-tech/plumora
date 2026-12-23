/**
 * Shared canonical fallback Diagram DSL object reused by DiagramDslEditor
 * and ConceptPlaybookEditor (when adding micro-checks before Step 2 is authored).
 */
export function buildCanonicalFallbackDsl(conceptSlug: string): Record<string, unknown> {
  return {
    title: `Luồng Kiến trúc: ${conceptSlug}`,
    nodes: [
      { id: 'client', label: 'Client / Caller', role: 'client' },
      { id: 'service', label: 'Core Service', role: 'service' },
      { id: 'store', label: 'State / Storage', role: 'database' },
    ],
    edges: [
      { from: 'client', to: 'service', label: '1. Gửi request' },
      { from: 'service', to: 'store', label: '2. Đọc / Ghi trạng thái' },
    ],
    steps: [
      {
        step: 1,
        active_nodes: ['client', 'service'],
        caption: 'Client khởi tạo yêu cầu gửi qua tầng xử lý trung tâm.',
      },
      {
        step: 2,
        active_nodes: ['service', 'store'],
        caption: 'Service kiểm tra bất biến và đồng bộ trạng thái bền vững.',
      },
    ],
    failure_scenario: {
      trigger_label: 'Giả lập sự cố timeout tại tầng lưu trữ',
      failed_node: 'store',
      impact: 'Tăng độ trễ p95 và nguy cơ tắc nghẽn luồng xử lý.',
      mitigation: 'Áp dụng timeout cứng, circuit breaker & fallback an toàn.',
    },
    micro_checks: [],
  }
}
