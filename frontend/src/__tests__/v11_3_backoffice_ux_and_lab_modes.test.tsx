import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestJson } from '../api/httpClient'
import { AiOverviewTab } from '../components/admin/AiOverviewTab'
import { COHORT_OPTIONS } from '../components/admin/usersRbacOptions'
import { InteractiveReviewLabPanel } from '../components/assessment/InteractiveReviewLabPanel'
import { ExpertChallengeMetadataBar } from '../components/expert/ExpertChallengeMetadataBar'
import { ExpertDagCanvas } from '../components/expert/ExpertDagCanvas'
import { ExpertReviewLabConfigPanel } from '../components/expert/ExpertReviewLabConfigPanel'
import { BackOfficeLoginPage } from '../pages/auth/BackOfficeLoginPage'
import type { CodeChallengeOut } from '../types'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Plumora v11.3 Back-Office UX, Validation Detail & Lab Mode Differentiation', () => {
  it('formats 422 VALIDATION_ERROR detail array into clear field-level Vietnamese error message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error_code: 'VALIDATION_ERROR',
          message: 'Dữ liệu đầu vào không hợp lệ.',
          detail: [
            {
              type: 'string_too_long',
              loc: ['body', 'rubric', 'criteria', 0, 'name'],
              msg: 'String should have at most 256 characters',
              ctx: { max_length: 256 },
            },
          ],
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    await expect(requestJson('/api/v2/expert/rubric/dry-run')).rejects.toThrow(/Tên tiêu chí/i)
  })

  it('collapses archived lab versions inside version history toggle on ExpertChallengeMetadataBar', () => {
    render(
      <ExpertChallengeMetadataBar
        embedded
        domains={[{ slug: 'backend', title: 'Backend' }]}
        selectedDomain="backend"
        onSelectDomain={() => {}}
        conceptSlug="net-internet"
        onSelectConcept={() => {}}
        conceptQuery=""
        onConceptQueryChange={() => {}}
        matchingConcepts={[{ slug: 'net-internet', title: 'Mạng & Internet', tier: 1 }]}
        labType="code_fix"
        onLabTypeChange={() => {}}
        language="python"
        onLanguageChange={() => {}}
        timeoutMs={3000}
        onTimeoutChange={() => {}}
        memoryLimitMb={128}
        onMemoryChange={() => {}}
        existingChallenges={[
          {
            id: 'ch-v2',
            concept_slug: 'net-internet',
            title: 'Active v2',
            language: 'python',
            lab_type: 'code_fix',
            prompt: 'Fix port parser',
            buggy_starter_code: '',
            solution_code: '',
            test_cases: [],
            timeout_ms: 3000,
            memory_limit_mb: 128,
            setup_sql: null,
            is_active: true,
            version: 2,
          },
          {
            id: 'ch-v1',
            concept_slug: 'net-internet',
            title: 'Archived v1',
            language: 'python',
            lab_type: 'code_fix',
            prompt: 'Old parser',
            buggy_starter_code: '',
            solution_code: '',
            test_cases: [],
            timeout_ms: 3000,
            memory_limit_mb: 128,
            setup_sql: null,
            is_active: false,
            version: 1,
          },
        ]}
        selectedChallengeId="ch-v2"
        onHydrateChallenge={() => {}}
        onResetNew={() => {}}
        title="Active v2"
        onTitleChange={() => {}}
        prompt="Fix port parser"
        onPromptChange={() => {}}
        setupSql=""
        onSetupSqlChange={() => {}}
      />,
    )

    const toggle = screen.getByTestId('lab-version-history-toggle')
    expect(screen.queryByTestId('archived-version-ch-v1')).not.toBeInTheDocument()
    fireEvent.click(toggle)
    expect(screen.getByTestId('archived-version-ch-v1')).toBeInTheDocument()
  })

  it('renders distinct CMS panels for pr_review vs incident_triage in ExpertReviewLabConfigPanel', () => {
    const baseProps = {
      labConfig: {
        artifact_filename: 'deploy.yml',
        artifact_lines: ['line 1', 'line 2'],
        buggy_lines: [2],
        root_cause_options: [{ id: 'c1', label: 'Cause 1' }, { id: 'c2', label: 'Cause 2' }],
        correct_causes: ['c1'],
        rubric_criteria: [{ name: 'Crit', weight: 1.0, required_keywords: ['k1'] }],
      },
      onLabConfigChange: () => {},
      errorMsg: null,
      statusMsg: null,
      verificationResults: [],
      dryRunning: false,
      submitting: false,
      onDryRun: () => {},
      onPublish: () => {},
      hideActionFooter: true,
    }

    const { rerender } = render(<ExpertReviewLabConfigPanel {...baseProps} labType="pr_review" />)
    expect(screen.getByTestId('cms-pr-review-meta')).toBeInTheDocument()
    expect(screen.queryByTestId('cms-incident-triage-meta')).not.toBeInTheDocument()

    const onCfgChange = vi.fn()
    rerender(
      <ExpertReviewLabConfigPanel
        {...baseProps}
        labType="incident_triage"
        onLabConfigChange={onCfgChange}
      />,
    )
    expect(screen.getByTestId('cms-incident-triage-meta')).toBeInTheDocument()
    expect(screen.queryByTestId('cms-pr-review-meta')).not.toBeInTheDocument()

    // P1 regression: Checklist Ứng cứu tức thời preserves trailing spaces/newlines on change and trims on blur
    const stepBox = screen.getByLabelText(/Checklist Ứng cứu tức thời/i)
    fireEvent.change(stepBox, { target: { value: 'Step 1 \n' } })
    expect(onCfgChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ mitigation_steps: ['Step 1 ', ''] }),
    )
    fireEvent.blur(stepBox, { target: { value: 'Step 1 \n\nStep 2  ' } })
    expect(onCfgChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ mitigation_steps: ['Step 1', 'Step 2'] }),
    )
  })

  it('renders distinct Learner workspaces for pr_review vs incident_triage in InteractiveReviewLabPanel', () => {
    const makeChallenge = (labType: 'pr_review' | 'incident_triage'): CodeChallengeOut => ({
      challenge_id: `lab-${labType}`,
      concept_slug: 'ci-cd-pipelines',
      title: 'Test Lab',
      language: 'python',
      lab_type: labType,
      lab_config: {
        artifact_filename: 'service.py',
        artifact_lines: ['def run():', '    return True'],
        pr_branch: 'feat/canary-gate',
        pr_author: 'minh.nguyen',
        pr_summary: 'Review canary rollback check',
        diff_added_lines: [2],
        incident_severity: 'SEV-1',
        service_name: 'checkout-worker',
        alert_metric: 'p99=2400ms',
        incident_log: '[ERROR] Timeout exceeded',
        mitigation_steps: ['Rollback image', 'Scale replicas'],
        root_cause_options: [{ id: 'c1', label: 'Cause 1' }, { id: 'c2', label: 'Cause 2' }],
      },
      prompt: 'Analyze issue',
      buggy_starter_code: '',
      public_test_cases: [],
      timeout_ms: 3000,
      memory_limit_mb: 128,
      is_locked: false,
      current_depth_norm: 0.75,
      required_depth_norm: 0.75,
      already_passed: false,
    })

    const { rerender } = render(
      <InteractiveReviewLabPanel
        domainSlug="devops"
        conceptSlug="ci-cd-pipelines"
        challenge={makeChallenge('pr_review')}
        isLocked={false}
        openedAtMs={Date.now()}
        onSubmitted={() => {}}
      />,
    )
    expect(screen.getByTestId('pr-review-diff-header')).toBeInTheDocument()
    expect(screen.queryByTestId('incident-triage-console')).not.toBeInTheDocument()

    rerender(
      <InteractiveReviewLabPanel
        domainSlug="devops"
        conceptSlug="ci-cd-pipelines"
        challenge={makeChallenge('incident_triage')}
        isLocked={false}
        openedAtMs={Date.now()}
        onSubmitted={() => {}}
      />,
    )
    expect(screen.getByTestId('incident-triage-console')).toBeInTheDocument()
    expect(screen.queryByTestId('pr-review-diff-header')).not.toBeInTheDocument()
  })

  it('makes the entire DAG card clickable to select while Biên soạn stops propagation, exposes demo cohort, and renders ZPD pilot feedback rate', () => {
    const onSelectNode = vi.fn()
    const onOpenStudio = vi.fn()
    render(
      <ExpertDagCanvas
        nodes={[
          {
            slug: 'web-http',
            title: 'Giao thức HTTP/HTTPS',
            tier: 2,
            is_shared: true,
            prerequisites: [],
            question_counts_by_tier: { '1': 2, '2': 2 },
            has_code_challenge: true,
            lifecycle_status: 'published',
            lesson_markdown: 'HTTP playbook',
          },
        ]}
        selectedNodeSlug={null}
        allEdges={[]}
        outDegreeMap={{}}
        cycleAnalysis={{ hasCycle: false, cyclePath: [], cycleNodeSet: new Set(), cycleEdgeKeys: new Set(), topoOrder: ['web-http'] }}
        sharedNodesCount={1}
        loadingGraph={false}
        onSelectNode={onSelectNode}
        onOpenStudio={onOpenStudio}
        onOpenCreateConcept={() => {}}
        onTogglePrereq={() => {}}
      />,
    )

    fireEvent.click(screen.getByTestId('dag-select-node-web-http'))
    expect(onSelectNode).toHaveBeenCalledWith('web-http')
    expect(onOpenStudio).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('dag-open-studio-web-http'))
    expect(onOpenStudio).toHaveBeenCalledWith('web-http')
    expect(onSelectNode).toHaveBeenCalledTimes(1)

    expect(COHORT_OPTIONS.map((o) => o.value)).toEqual(['pilot', 'standard', 'demo', 'qa_internal'])

    render(
      <AiOverviewTab
        analytics={{
          total_recommendations: 12,
          guardrail_intervention_rate: 0.1,
          unmasked_policy_accuracy: 0.95,
          fallback_rate: 0.0,
          redis_cache_hit_rate: 0.9,
          follow_through_rate: 0.75,
          zpd_distribution: {
            from_outcomes: { just_right: 0, too_hard: 2, too_easy: 0, total: 2, zpd_hit_rate: 0.0 },
            from_pilot_feedback: { just_right: 2, too_hard: 0, too_easy: 0, total: 2, just_right_rate: 1.0 },
            effective_zpd_rate: 1.0,
            effective_source: 'pilot_feedback',
            effective_sample_count: 2,
          },
          by_mode: [],
          by_domain: [],
          top_concepts: [],
          recent_decisions: [],
        }}
        domainFilter=""
        onDomainFilterChange={() => {}}
      />,
    )
    expect(screen.getByTestId('ai-overview-zpd-value').textContent).toContain('100.0%')
    expect(screen.getByText(/Phản hồi học viên: 2\/2 vừa sức/)).toBeInTheDocument()
  })

  it('renders BackOfficeLoginPage with Plumora Back-Office scene visual and RBAC staff notice', () => {
    render(
      <BackOfficeLoginPage
        usernameInput=""
        setUsernameInput={() => {}}
        passwordInput=""
        setPasswordInput={() => {}}
        authError={null}
        isLoading={false}
        onSubmit={vi.fn().mockResolvedValue(undefined)}
        onBackHome={() => {}}
      />,
    )
    const root = screen.getByTestId('backoffice-login-page')
    expect(root.querySelector('img[src="/images/auth-backoffice-scene.webp"]')).toBeInTheDocument()
    expect(screen.getByText(/Điều hành học liệu và mô hình khuyến nghị/)).toBeInTheDocument()
    expect(screen.getByText(/Đồ thị Tri thức/)).toBeInTheDocument()
    expect(screen.getByTestId('staff-portal-notice')).toBeInTheDocument()
  })
})
