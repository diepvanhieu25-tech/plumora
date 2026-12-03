import { useState } from 'react'

interface ServiceNode {
  id: string
  name: string
  port: string
  schema: string
  note: string
  x: number
  y: number
}

const SERVICES: ServiceNode[] = [
  {
    id: 'auth',
    name: 'user-auth-service',
    port: ':8001',
    schema: 'auth_svc',
    note: 'Argon2id, HttpOnly Session & RBAC 3 vai trò',
    x: 24,
    y: 122,
  },
  {
    id: 'content',
    name: 'content-kg-service',
    port: ':8002',
    schema: 'content_svc',
    note: '33 khái niệm DAG, Playbook, Câu hỏi 5 tầng & Rubric',
    x: 158,
    y: 122,
  },
  {
    id: 'assess',
    name: 'assessment-grader-svc',
    port: ':8003',
    schema: 'assess_svc',
    note: '5-Depth Probing, Sandbox Worker & Ebbinghaus Outbox',
    x: 292,
    y: 122,
  },
  {
    id: 'rec',
    name: 'recommendation-ai-svc',
    port: ':8004',
    schema: 'rec_ai_svc',
    note: 'Zero-Torch GNN-PPO 12-dim, Guardrail & Safe Online RL',
    x: 426,
    y: 122,
  },
]

export function MicroservicesTopologyDiagram() {
  const [selectedId, setSelectedId] = useState<string>('rec')
  const active = SERVICES.find((s) => s.id === selectedId) ?? SERVICES[3]

  return (
    <div
      data-testid="microservices-topology-diagram"
      className="rounded-xl border border-outline-variant bg-surface-bright p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono font-medium text-primary">
          Topology hệ thống cô lập schema
        </span>
        <span className="font-mono text-on-surface-variant">Nhấn vào dịch vụ để xem chi tiết</span>
      </div>

      <svg
        viewBox="0 0 568 240"
        className="w-full h-auto block"
        role="img"
        aria-label="Sơ đồ kiến trúc 4 microservices kết nối qua API Gateway, PostgreSQL và Redis Streams"
      >
        <rect x="174" y="14" width="220" height="44" rx="8" fill="#0F1412" />
        <text
          x="284"
          y="33"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#F4F6F3"
          fontFamily="JetBrains Mono, monospace"
        >
          API Gateway · :8000
        </text>
        <text
          x="284"
          y="48"
          textAnchor="middle"
          fontSize="9.5"
          fill="#6EE7B7"
          fontFamily="JetBrains Mono, monospace"
        >
          /api/v2/* · Rate Limit · JWT/Session
        </text>

        {SERVICES.map((svc) => {
          const cx = svc.x + 59
          const isSel = svc.id === active.id
          return (
            <g
              key={svc.id}
              onClick={() => setSelectedId(svc.id)}
              className="cursor-pointer"
            >
              <path
                d={`M284,58 L284,88 L${cx},88 L${cx},122`}
                fill="none"
                stroke={isSel ? '#146C43' : '#CBD5CC'}
                strokeWidth={isSel ? 2 : 1.3}
              />
              <line
                x1={cx}
                y1="176"
                x2={cx}
                y2="196"
                stroke={isSel ? '#B45309' : '#CBD5CC'}
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <rect
                x={svc.x}
                y={svc.y}
                width="118"
                height="54"
                rx="8"
                fill={isSel ? '#E6F4EC' : '#FAF9F5'}
                stroke={isSel ? '#146C43' : '#C9D3CA'}
                strokeWidth={isSel ? 2 : 1.2}
              />
              <text
                x={cx}
                y={svc.y + 21}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill="#111A15"
                fontFamily="JetBrains Mono, monospace"
              >
                {svc.schema}
              </text>
              <text
                x={cx}
                y={svc.y + 39}
                textAnchor="middle"
                fontSize="9.5"
                fill="#146C43"
                fontFamily="JetBrains Mono, monospace"
              >
                {svc.port}
              </text>
            </g>
          )
        })}

        <rect x="24" y="196" width="248" height="32" rx="6" fill="#F2EFE8" stroke="#D1D9D1" />
        <text
          x="148"
          y="216"
          textAnchor="middle"
          fontSize="10"
          fontWeight="600"
          fill="#111A15"
          fontFamily="JetBrains Mono, monospace"
        >
          PostgreSQL 16 (4 Isolated Schemas)
        </text>

        <rect x="296" y="196" width="248" height="32" rx="6" fill="#FEF5E7" stroke="#E5C07B" />
        <text
          x="420"
          y="216"
          textAnchor="middle"
          fontSize="10"
          fontWeight="600"
          fill="#92400E"
          fontFamily="JetBrains Mono, monospace"
        >
          Redis 7 · Streams Outbox &amp; Feature Cache
        </text>
      </svg>

      <div className="rounded-lg bg-background border border-outline-variant px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono font-semibold text-primary">
          {active.name} ({active.port})
        </span>
        <span className="text-on-surface-variant">{active.note}</span>
      </div>
    </div>
  )
}
