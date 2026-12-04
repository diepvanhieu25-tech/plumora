import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as apiModule from '../api'
import { GoalChangeModal } from '../components/learner/GoalChangeModal'
import { NotificationPopover } from '../components/learner/NotificationPopover'
import { PlaybookQuickCheckPanel } from '../components/learner/PlaybookQuickCheckPanel'
import { TopicCompletionCard } from '../components/learner/TopicCompletionCard'
import { AdaptivePlacementPage } from '../pages/learner/AdaptivePlacementPage'
import { OnboardingDiscoveryPage } from '../pages/learner/OnboardingDiscoveryPage'
import type { DiagramMicroCheck, SeGoalBlueprint } from '../types'

const SAMPLE_CHECKS: DiagramMicroCheck[] = [
  {
    id: 'mc-1',
    review_section: '2. Cơ chế Hoạt động Tầng sâu',
    prompt: 'Vì sao cần Connection Pool?',
    options: {
      A: 'Tái sử dụng socket tránh TIME_WAIT',
      B: 'Tắt giao thức TLS',
    },
  },
  {
    id: 'mc-2',
    review_section: '4. Các Sự cố & Bẫy Phổ biến',
    prompt: 'Hạ DNS TTL trước khi failover để làm gì?',
    options: {
      A: 'Mã hóa bản ghi DNS',
      B: 'Chuyển hướng nhanh sang IP mới',
    },
  },
]

const SAMPLE_BLUEPRINTS: SeGoalBlueprint[] = [
  {
    slug: 'backend-api-architect',
    title: 'Backend API Architect',
    description: 'Thiết kế API & dữ liệu chịu tải.',
    target_role: 'Backend Engineer',
    primary_domain_slug: 'backend',
    goal_nodes: ['api-data', 'cache-redis'],
    default_weekly_minutes: 180,
  },
]

describe('Web Learn Overhaul UI Behaviors', () => {
  it('PlaybookQuickCheckPanel never leaks answers on click and shows 422 guidance + cooldown', () => {
    const onSelect = vi.fn()
    render(
      <PlaybookQuickCheckPanel
        microChecks={SAMPLE_CHECKS}
        selectedAnswers={{ 'mc-1': 'A', 'mc-2': 'B' }}
        onSelectAnswer={onSelect}
        isPlaybookCompleted={false}
        submitting={false}
        cooldownSeconds={15}
        errorFeedback={{
          message: 'Bạn mới trả lời đúng 1/2 câu.',
          correct: 1,
          total: 2,
          reviewSections: ['2. Cơ chế Hoạt động Tầng sâu'],
        }}
        onSubmit={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByTestId('micro-check-opt-mc-1-A'))
    expect(onSelect).toHaveBeenCalledWith('mc-1', 'A')
    expect(screen.queryByText(/Chính xác!/i)).not.toBeInTheDocument()
    expect(screen.getByTestId('quick-check-error-banner')).toHaveTextContent(
      '2. Cơ chế Hoạt động Tầng sâu',
    )
    expect(screen.getByTestId('complete-playbook-btn')).toBeDisabled()
  })

  it('TopicCompletionCard displays unlocked concepts and 100% completion guidance', () => {
    const onOpenConcept = vi.fn()
    const onOpenHub = vi.fn()
    render(
      <TopicCompletionCard
        conceptTitle="HTTP/HTTPS"
        masteryNorm={1.0}
        stabilityDays={5.4}
        unlockedConcepts={[{ slug: 'api-rest', title: 'Thiết kế RESTful API' }]}
        pathCompleted
        onOpenConcept={onOpenConcept}
        onBackToRoadmap={vi.fn()}
        onOpenHub={onOpenHub}
      />,
    )
    expect(screen.getByTestId('topic-completion-card')).toHaveTextContent('100%')
    fireEvent.click(screen.getByRole('button', { name: /Học ngay/i }))
    expect(onOpenConcept).toHaveBeenCalledWith('api-rest')
    expect(screen.getByTestId('path-completion-banner')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Chọn mục tiêu tiếp theo/i }))
    expect(onOpenHub).toHaveBeenCalled()
  })

  it('GoalChangeModal requires explicit checkbox confirmation before enabling submit', () => {
    render(
      <GoalChangeModal
        open
        blueprints={SAMPLE_BLUEPRINTS}
        currentDomainSlug="backend"
        currentBlueprintSlug="backend-api-architect"
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    )
    const confirmBtn = screen.getByTestId('confirm-goal-change-btn')
    expect(confirmBtn).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    expect(confirmBtn).not.toBeDisabled()
  })

  it('NotificationPopover badge reflects unreadCount strictly without totalDueReviews fallback', async () => {
    vi.spyOn(apiModule, 'apiGetNotifications').mockResolvedValue({
      unread_count: 0,
      total: 1,
      notifications: [],
    })
    render(
      <NotificationPopover
        domains={[]}
        totalDueReviews={5}
        onNavigateRoadmap={vi.fn()}
        onNavigatePlacement={vi.fn()}
      />,
    )
    await waitFor(() => {
      expect(apiModule.apiGetNotifications).toHaveBeenCalled()
    })
    const btn = screen.getByTestId('header-notifications-btn')
    expect(btn).not.toHaveTextContent('5')
    vi.restoreAllMocks()
  })

  it('OnboardingDiscoveryPage switches to read-only profile when status is completed', async () => {
    vi.spyOn(apiModule, 'apiGetDiscoveryStatus').mockResolvedValue({
      completed: true,
      skipped: false,
      should_prompt_discovery: false,
      completed_at: '2026-12-03T10:00:00Z',
      profile: {
        interest_tracks: ['backend'],
        experience_level: 'beginner',
        weekly_minutes: 240,
        cluster_scores: {
          backend: 0.75,
          frontend: 0.5,
          devops: 0.25,
          data_engineering: 0.25,
          testing_qa: 0.5,
        },
        recommended_blueprints: [],
        answered_count: 10,
      },
    })
    render(
      <OnboardingDiscoveryPage
        onSkipToHub={vi.fn()}
        onSelectBlueprintForPlacement={vi.fn()}
        onOpenRoadmap={vi.fn()}
      />,
    )
    expect(await screen.findByTestId('discovery-readonly-profile')).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('AdaptivePlacementPage renders locked card when start returns 409 PLACEMENT_ALREADY_COMPLETED', async () => {
    vi.spyOn(apiModule, 'apiStartPlacement').mockRejectedValue(
      new apiModule.ApiDomainError(409, 'PLACEMENT_ALREADY_COMPLETED', 'Đã hoàn thành định vị.'),
    )
    render(
      <AdaptivePlacementPage domainSlug="backend" onFinished={vi.fn()} onBack={vi.fn()} />,
    )
    expect(await screen.findByTestId('placement-locked-card')).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
