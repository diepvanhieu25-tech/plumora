import type { ActiveView, LearnerUser, PortalKind } from '../types'

export type AssessmentSessionMode = 'depth_probe' | 'spaced_review'
export type PublicPageKind = 'home' | 'how_it_works' | 'curriculum' | 'about'

export interface ParsedRoute {
  portal: PortalKind
  view: ActiveView
  isLoginPath: boolean
  isRegisterPath: boolean
  isVerifyEmailPath?: boolean
  verifyToken?: string
  oauthError?: string
  blueprintSlug?: string
  publicPage?: PublicPageKind
  domainSlug?: string
  conceptSlug?: string
  sessionMode?: AssessmentSessionMode
  cluster?: string
}

export function defaultPathForRole(role?: LearnerUser['role']): string {
  if (role === 'admin') return '/backoffice/mlops/observability'
  if (role === 'expert') return '/backoffice/studio/domains'
  return '/domains'
}

export function loginPathForPortal(portal: PortalKind): string {
  if (portal === 'admin' || portal === 'expert') return '/backoffice/login'
  return '/login'
}

export function parseRoute(pathname: string, search: string = ''): ParsedRoute {
  const clean = pathname.replace(/\/+$/, '') || '/'
  const params = new URLSearchParams(search)
  const modeParam = params.get('mode')
  const sessionMode: AssessmentSessionMode =
    modeParam === 'spaced_review' ? 'spaced_review' : 'depth_probe'
  const queryDomain = params.get('domain') || undefined
  const blueprintSlug = params.get('blueprint') || undefined
  const oauthError = params.get('oauth_error') || undefined

  if (clean === '/verify-email') {
    return {
      portal: 'learner',
      view: 'domains',
      isLoginPath: false,
      isRegisterPath: false,
      isVerifyEmailPath: true,
      verifyToken: params.get('token') || '',
    }
  }
  if (clean === '/onboarding/discover') {
    return {
      portal: 'learner',
      view: 'onboarding_discover',
      isLoginPath: false,
      isRegisterPath: false,
    }
  }
  if (clean === '/se-roadmap') {
    const cluster = params.get('cluster') || undefined
    return {
      portal: 'learner',
      view: 'se_roadmap',
      isLoginPath: false,
      isRegisterPath: false,
      cluster,
    }
  }

  // Back-Office Auth & Routes (Canonical /backoffice/* + legacy /admin/* & /expert/* aliases)
  if (clean === '/backoffice/login') {
    return { portal: 'expert', view: 'expert_domains', isLoginPath: true, isRegisterPath: false }
  }
  if (clean === '/admin/login') {
    return { portal: 'admin', view: 'admin_rl_observability', isLoginPath: true, isRegisterPath: false }
  }
  if (clean === '/expert/login') {
    return { portal: 'expert', view: 'expert_domains', isLoginPath: true, isRegisterPath: false }
  }

  if (
    clean === '/backoffice/mlops/observability' ||
    clean === '/admin/observability'
  ) {
    return { portal: 'admin', view: 'admin_rl_observability', isLoginPath: false, isRegisterPath: false }
  }
  if (
    clean === '/backoffice/mlops/online-rl' ||
    clean === '/admin' ||
    clean === '/admin/online-rl'
  ) {
    return { portal: 'admin', view: 'admin_online_rl', isLoginPath: false, isRegisterPath: false }
  }
  if (
    clean === '/backoffice/mlops/model-registry' ||
    clean === '/admin/model-registry'
  ) {
    return { portal: 'admin', view: 'admin_registry', isLoginPath: false, isRegisterPath: false }
  }
  if (clean === '/backoffice/mlops/llm' || clean === '/admin/llm') {
    return { portal: 'admin', view: 'admin_llm_monitor', isLoginPath: false, isRegisterPath: false }
  }
  if (clean === '/backoffice/admin/users' || clean === '/admin/users') {
    return { portal: 'admin', view: 'admin_users', isLoginPath: false, isRegisterPath: false }
  }
  if (clean === '/backoffice/admin/pilot' || clean === '/admin/pilot') {
    return { portal: 'admin', view: 'admin_pilot', isLoginPath: false, isRegisterPath: false }
  }
  if (
    clean.startsWith('/backoffice/mlops/') ||
    clean.startsWith('/backoffice/admin/') ||
    clean.startsWith('/admin/')
  ) {
    return { portal: 'admin', view: 'admin_rl_observability', isLoginPath: false, isRegisterPath: false }
  }

  const safeDecode = (raw: string): string => {
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }

  const studioConceptMatch = clean.match(
    /^\/backoffice\/studio\/domains\/([^/]+)\/concepts\/([^/]+)\/(playbook|diagram|questions|lab)$/,
  )
  if (studioConceptMatch) {
    const step = studioConceptMatch[3]
    const view: ActiveView =
      step === 'diagram'
        ? 'expert_diagram'
        : step === 'questions'
          ? 'expert_questions'
          : step === 'lab'
            ? 'expert_code'
            : 'expert_playbook'
    return {
      portal: 'expert',
      view,
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: safeDecode(studioConceptMatch[1]),
      conceptSlug: safeDecode(studioConceptMatch[2]),
    }
  }
  const studioReadinessMatch = clean.match(/^\/backoffice\/studio\/domains\/([^/]+)\/readiness$/)
  if (studioReadinessMatch) {
    return {
      portal: 'expert',
      view: 'expert_readiness',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: safeDecode(studioReadinessMatch[1]),
    }
  }
  if (clean === '/backoffice/studio/blueprints') {
    return {
      portal: 'expert',
      view: 'expert_blueprints',
      isLoginPath: false,
      isRegisterPath: false,
    }
  }
  const studioDomainMatch = clean.match(/^\/backoffice\/studio\/domains\/([^/]+)$/)
  if (studioDomainMatch) {
    return {
      portal: 'expert',
      view: 'expert_domains',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: safeDecode(studioDomainMatch[1]),
    }
  }
  if (
    clean === '/backoffice' ||
    clean === '/backoffice/studio/domains' ||
    clean === '/expert' ||
    clean === '/expert/domains'
  ) {
    return { portal: 'expert', view: 'expert_domains', isLoginPath: false, isRegisterPath: false }
  }
  if (clean === '/backoffice/studio/questions' || clean === '/expert/questions') {
    return { portal: 'expert', view: 'expert_questions', isLoginPath: false, isRegisterPath: false }
  }
  if (clean === '/backoffice/studio/code-challenges' || clean === '/expert/code-challenges') {
    return { portal: 'expert', view: 'expert_code', isLoginPath: false, isRegisterPath: false }
  }
  if (clean === '/backoffice/notifications') {
    return {
      portal: 'expert',
      view: 'backoffice_notifications',
      isLoginPath: false,
      isRegisterPath: false,
    }
  }
  if (clean === '/backoffice/cohort' || clean === '/expert/cohort') {
    return { portal: 'expert', view: 'expert_cohort', isLoginPath: false, isRegisterPath: false }
  }
  if (clean.startsWith('/backoffice/') || clean.startsWith('/expert/')) {
    return { portal: 'expert', view: 'expert_domains', isLoginPath: false, isRegisterPath: false }
  }

  // Canonical Learner Routes with Domain Context in URL
  const domainPlaybookMatch = clean.match(/^\/domains\/([^/]+)\/concepts\/([^/]+)\/playbook$/)
  if (domainPlaybookMatch) {
    return {
      portal: 'learner',
      view: 'playbook',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: decodeURIComponent(domainPlaybookMatch[1]),
      conceptSlug: decodeURIComponent(domainPlaybookMatch[2]),
    }
  }

  const domainDepthMatch = clean.match(/^\/domains\/([^/]+)\/concepts\/([^/]+)\/depth-probe$/)
  if (domainDepthMatch) {
    return {
      portal: 'learner',
      view: 'depth_probe',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: decodeURIComponent(domainDepthMatch[1]),
      conceptSlug: decodeURIComponent(domainDepthMatch[2]),
      sessionMode,
    }
  }

  const domainSandboxMatch = clean.match(/^\/domains\/([^/]+)\/concepts\/([^/]+)\/code-sandbox$/)
  if (domainSandboxMatch) {
    return {
      portal: 'learner',
      view: 'code_sandbox',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: decodeURIComponent(domainSandboxMatch[1]),
      conceptSlug: decodeURIComponent(domainSandboxMatch[2]),
    }
  }

  const placementMatch = clean.match(/^\/domains\/([^/]+)\/placement$/)
  if (placementMatch) {
    return {
      portal: 'learner',
      view: 'placement',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: decodeURIComponent(placementMatch[1]),
      blueprintSlug,
    }
  }

  const roadmapMatch = clean.match(/^\/domains\/([^/]+)\/roadmap$/)
  if (roadmapMatch) {
    return {
      portal: 'learner',
      view: 'domain_roadmap',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: decodeURIComponent(roadmapMatch[1]),
    }
  }

  // Backward-compatible Learner Concept Aliases (/concepts/:slug/*)
  const playbookMatch = clean.match(/^\/concepts\/([^/]+)\/playbook$/)
  if (playbookMatch) {
    return {
      portal: 'learner',
      view: 'playbook',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: queryDomain || 'backend',
      conceptSlug: decodeURIComponent(playbookMatch[1]),
    }
  }

  const depthMatch = clean.match(/^\/concepts\/([^/]+)\/depth-probe$/)
  if (depthMatch) {
    return {
      portal: 'learner',
      view: 'depth_probe',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: queryDomain || 'backend',
      conceptSlug: decodeURIComponent(depthMatch[1]),
      sessionMode,
    }
  }

  const sandboxMatch = clean.match(/^\/concepts\/([^/]+)\/code-sandbox$/)
  if (sandboxMatch) {
    return {
      portal: 'learner',
      view: 'code_sandbox',
      isLoginPath: false,
      isRegisterPath: false,
      domainSlug: queryDomain || 'backend',
      conceptSlug: decodeURIComponent(sandboxMatch[1]),
    }
  }

  // Public Showcase Routes (PUB-01..PUB-04 — D-42)
  if (clean === '/') {
    return {
      portal: 'learner',
      view: 'domains',
      isLoginPath: false,
      isRegisterPath: false,
      publicPage: 'home',
    }
  }
  if (clean === '/how-it-works') {
    return {
      portal: 'learner',
      view: 'domains',
      isLoginPath: false,
      isRegisterPath: false,
      publicPage: 'how_it_works',
    }
  }
  if (clean === '/curriculum') {
    return {
      portal: 'learner',
      view: 'domains',
      isLoginPath: false,
      isRegisterPath: false,
      publicPage: 'curriculum',
    }
  }
  if (clean === '/about') {
    return {
      portal: 'learner',
      view: 'domains',
      isLoginPath: false,
      isRegisterPath: false,
      publicPage: 'about',
    }
  }

  return {
    portal: 'learner',
    view: 'domains',
    isLoginPath: clean === '/login',
    isRegisterPath: clean === '/register',
    oauthError,
  }
}

export function pathForView(
  view: ActiveView,
  params?: {
    domainSlug?: string
    conceptSlug?: string
    sessionMode?: AssessmentSessionMode
    blueprintSlug?: string
    cluster?: string
  },
): string {
  const domain = encodeURIComponent(params?.domainSlug || 'backend')
  const concept = encodeURIComponent(params?.conceptSlug || 'net-internet')
  switch (view) {
    case 'onboarding_discover':
      return '/onboarding/discover'
    case 'domains':
      return '/domains'
    case 'placement':
      return params?.blueprintSlug
        ? `/domains/${domain}/placement?blueprint=${encodeURIComponent(params.blueprintSlug)}`
        : `/domains/${domain}/placement`
    case 'se_roadmap':
      return params?.cluster
        ? `/se-roadmap?cluster=${encodeURIComponent(params.cluster)}`
        : '/se-roadmap'
    case 'domain_roadmap':
      return `/domains/${domain}/roadmap`
    case 'playbook':
      return `/domains/${domain}/concepts/${concept}/playbook`
    case 'depth_probe': {
      const modeQuery =
        params?.sessionMode === 'spaced_review' ? '?mode=spaced_review' : '?mode=depth_probe'
      return `/domains/${domain}/concepts/${concept}/depth-probe${modeQuery}`
    }
    case 'code_sandbox':
      return `/domains/${domain}/concepts/${concept}/code-sandbox`
    case 'expert_domains':
      return params?.domainSlug
        ? `/backoffice/studio/domains/${domain}`
        : '/backoffice/studio/domains'
    case 'expert_readiness':
      return `/backoffice/studio/domains/${domain}/readiness`
    case 'expert_blueprints':
      return '/backoffice/studio/blueprints'
    case 'expert_playbook':
      return `/backoffice/studio/domains/${domain}/concepts/${concept}/playbook`
    case 'expert_diagram':
      return `/backoffice/studio/domains/${domain}/concepts/${concept}/diagram`
    case 'expert_questions':
      return `/backoffice/studio/domains/${domain}/concepts/${concept}/questions`
    case 'expert_code':
      return `/backoffice/studio/domains/${domain}/concepts/${concept}/lab`
    case 'expert_cohort':
      return '/backoffice/cohort'
    case 'backoffice_notifications':
      return '/backoffice/notifications'
    case 'admin_rl_observability':
      return '/backoffice/mlops/observability'
    case 'admin_online_rl':
      return '/backoffice/mlops/online-rl'
    case 'admin_registry':
      return '/backoffice/mlops/model-registry'
    case 'admin_llm_monitor':
      return '/backoffice/mlops/llm'
    case 'admin_users':
      return '/backoffice/admin/users'
    case 'admin_pilot':
      return '/backoffice/admin/pilot'
  }
}

/** Validates an internal learner relative URL and returns its parsed route, or null if disallowed. */
export function parseLearnerInternalUrl(url: string): ParsedRoute | null {
  if (!url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return null
  try {
    const [pathname, search = ''] = url.split('?')
    const parsed = parseRoute(pathname, search ? `?${search}` : '')
    return parsed.portal === 'learner' ? parsed : null
  } catch {
    return null
  }
}
