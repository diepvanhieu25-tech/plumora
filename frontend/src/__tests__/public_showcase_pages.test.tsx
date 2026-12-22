import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { parseRoute } from '../core/router'
import { CAREER_TRACKS, SHARED_BRIDGE_TOPICS } from '../data/publicStoryData'

const EMOJI_REGEX = /\p{Extended_Pictographic}/u

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>()
  return {
    ...actual,
    apiGetMe: vi.fn().mockResolvedValue(null),
  }
})

describe('Public Showcase Storytelling Pages (PUB-01..PUB-04)', () => {
  afterEach(() => {
    window.history.pushState({}, '', '/')
  })

  it('parses all 4 public showcase routes without colliding with auth or back-office routes', () => {
    expect(parseRoute('/')).toMatchObject({ publicPage: 'home', isLoginPath: false })
    expect(parseRoute('/how-it-works')).toMatchObject({ publicPage: 'how_it_works' })
    expect(parseRoute('/curriculum')).toMatchObject({ publicPage: 'curriculum' })
    expect(parseRoute('/about')).toMatchObject({ publicPage: 'about' })
    expect(parseRoute('/login')).toMatchObject({ isLoginPath: true })
    expect(parseRoute('/login').publicPage).toBeUndefined()
    expect(parseRoute('/register')).toMatchObject({ isRegisterPath: true })
    expect(parseRoute('/register').publicPage).toBeUndefined()
    expect(parseRoute('/backoffice/login')).toMatchObject({
      portal: 'expert',
      isLoginPath: true,
    })
    expect(parseRoute('/backoffice/login').publicPage).toBeUndefined()
  })

  it('renders PUB-01 Botanical Editorial Home Page with Interactive Curriculum Index and Product Stage', () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    const home = screen.getByTestId('pub01-home-page')
    expect(home).toBeInTheDocument()
    expect(EMOJI_REGEX.test(home.textContent || '')).toBe(false)
    expect(home.textContent).not.toContain('PlumoraDemo#2026')
    expect(home.textContent).not.toContain('learner_new')
    expect(home.textContent).not.toContain('Critic R²')
    expect(home.textContent).toContain('Học lập trình từ gốc rễ')
    expect(home.textContent).toContain('Fresher SE Core')
    expect(screen.getByTestId('pub-hero-cta-register').className).toContain('bg-surface-bright')
    expect(home.innerHTML).toContain('bg-gold-accent')

    // Interactive Editorial Curriculum Index
    fireEvent.click(screen.getByTestId('pub-home-track-backend'))
    expect(home.textContent).toContain('Kỹ sư Backend & Hệ thống Chịu tải Cao')

    // Full-Width Product Proof Stage (Diagram -> Depth -> Engineering Lab)
    const stage = screen.getByTestId('pub-product-stage')
    expect(stage).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('pub-stage-fault-toggle'))
    expect(stage.textContent).toContain('Đang mô phỏng sự cố')

    fireEvent.click(screen.getByTestId('pub-stage-tab-depth'))
    expect(stage.textContent).toContain('Phản hồi từ Gia sư gợi mở')

    fireEvent.click(screen.getByTestId('pub-stage-tab-lab'))
    expect(stage.textContent).toContain('PR Review')
    expect(stage.textContent).toContain('Incident Triage')

    fireEvent.click(screen.getByTestId('pub-nav-login-btn'))
    expect(screen.getByTestId('learner-auth-page')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('auth-back-home-btn'))
    expect(screen.getByTestId('pub01-home-page')).toBeInTheDocument()
  })

  it('syncs public curriculum with 47 DAG domain-concept mappings, 6 Core Spine bridges, and 3 lab modes', () => {
    const counts = CAREER_TRACKS.map((t) => ({
      slug: t.slug,
      count: t.stages.reduce((acc, st) => acc + st.concepts.length, 0),
    }))
    expect(counts).toEqual([
      { slug: 'backend', count: 12 },
      { slug: 'frontend', count: 10 },
      { slug: 'devops', count: 9 },
      { slug: 'data_engineering', count: 8 },
      { slug: 'testing_qa', count: 8 },
    ])
    expect(SHARED_BRIDGE_TOPICS).toHaveLength(6)
  })

  it('navigates across PUB-02 (/how-it-works), PUB-03 (/curriculum), and PUB-04 (/about) without internal system jargon', () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    fireEvent.click(screen.getByTestId('pub-nav-how-it-works'))
    const howItWorks = screen.getByTestId('pub02-how-it-works-page')
    expect(howItWorks).toBeInTheDocument()
    expect(EMOJI_REGEX.test(howItWorks.textContent || '')).toBe(false)
    expect(howItWorks.textContent).toContain('Ebbinghaus')
    expect(howItWorks.textContent).not.toContain('Zero-Torch')

    fireEvent.click(screen.getByTestId('pub-nav-curriculum'))
    const curriculum = screen.getByTestId('pub03-curriculum-page')
    expect(curriculum).toBeInTheDocument()
    expect(EMOJI_REGEX.test(curriculum.textContent || '')).toBe(false)
    expect(curriculum.textContent).not.toContain('net-internet')
    expect(curriculum.textContent).toContain('Giao thức Web HTTP & HTTPS')
    expect(curriculum.textContent).toContain('Code Fix')
    expect(curriculum.textContent).toContain('PR Review')
    fireEvent.click(screen.getByTestId('pub-curriculum-tab-frontend'))
    expect(curriculum.textContent).toContain('Cây giao diện DOM & Cơ chế Sự kiện')
    fireEvent.click(screen.getByTestId('pub-curriculum-tab-devops'))
    expect(curriculum.textContent).toContain('Đóng gói Ứng dụng với Container')
    fireEvent.click(screen.getByTestId('pub-curriculum-tab-data_engineering'))
    expect(curriculum.textContent).toContain('Xử lý Phân tán Quy mô lớn')
    fireEvent.click(screen.getByTestId('pub-curriculum-tab-testing_qa'))
    expect(curriculum.textContent).toContain('Kiểm thử Hợp đồng Dịch vụ')

    fireEvent.click(screen.getByTestId('pub-nav-about'))
    const about = screen.getByTestId('pub04-about-page')
    expect(about).toBeInTheDocument()
    expect(EMOJI_REGEX.test(about.textContent || '')).toBe(false)
    expect(about.textContent).toContain('Plumule')
    expect(about.textContent).not.toContain('API Gateway')
    expect(about.textContent).not.toContain('Microservices')
    expect(about.textContent).not.toContain('PostgreSQL')
    expect(screen.queryByTestId('pub-about-backoffice-link')).toBeNull()
    expect(screen.queryByTestId('pub-footer-backoffice-btn')).toBeNull()
  })

  it('places Google and GitHub OAuth full-width stacked buttons above Email/Password form on /login', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: RequestInfo | URL) => {
        const href = String(url)
        if (href.includes('/api/v1/auth/providers')) {
          return new Response(
            JSON.stringify({ google_enabled: true, github_enabled: true, smtp_enabled: true }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(JSON.stringify({ authenticated: false, user: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }),
    )
    window.history.pushState({}, '', '/login')
    render(<App />)

    const googleBtn = await screen.findByTestId('oauth-google-btn')
    const githubBtn = await screen.findByTestId('oauth-github-btn')
    const usernameInput = screen.getByTestId('input-username')

    expect(googleBtn.className).toContain('w-full')
    expect(githubBtn.className).toContain('w-full')
    expect(
      Boolean(googleBtn.compareDocumentPosition(usernameInput) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true)
    expect(
      Boolean(githubBtn.compareDocumentPosition(usernameInput) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true)
  })

  it('toggles mobile navigation menu cleanly', () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    expect(screen.queryByTestId('pub-mobile-menu')).toBeNull()
    fireEvent.click(screen.getByTestId('pub-mobile-menu-toggle'))
    expect(screen.getByTestId('pub-mobile-menu')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('pub-mobile-menu-toggle'))
    expect(screen.queryByTestId('pub-mobile-menu')).toBeNull()
  })

  it('renders Back to Top button in PublicShowcaseShell and toggles visibility cleanly', () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    const backToTop = screen.getByTestId('pub-back-to-top-btn')
    expect(backToTop).toBeInTheDocument()
    expect(backToTop.className).toContain('opacity-0')

    Object.defineProperty(window, 'scrollY', { value: 600, writable: true, configurable: true })
    fireEvent.scroll(window)
    expect(backToTop.className).toContain('opacity-100')

    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true })
    fireEvent.scroll(window)
  })
})
