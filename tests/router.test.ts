import { beforeEach, describe, expect, it, vi } from 'vitest'

const session = vi.hoisted(() => ({ valid: false }))

vi.mock('@/store/modules/user', () => ({
  useUserStore: () => ({
    ensureValidSession: () => session.valid,
    accessToken: () => '',
    sessionVersion: () => 0,
    clearSession: vi.fn()
  })
}))
vi.mock('@/api/request', () => ({ configureHttpAuth: vi.fn() }))
vi.mock('../router/config', () => ({
  HOME_PAGE: '/pages/index/index',
  LOGIN_PAGE: '/pages/auth/login',
  PUBLIC_PAGES: ['/pages/auth/login', '/pages/index/index', '/pages/me/me'],
  TABBAR_PAGES: ['/pages/index/index', '/pages/me/me']
}))
vi.mock('virtual:uni-pages', () => ({
  pages: [{ path: 'pages/index/index' }, { path: 'pages/me/me' }, { path: 'pages/auth/login' }],
  subPackages: [{
    root: 'packages/sample',
    pages: [{ path: 'detail/index' }]
  }]
}))

let router: typeof import('../router/interceptor')
let reLaunch: ReturnType<typeof vi.fn>
let switchTab: ReturnType<typeof vi.fn>
let addInterceptor: ReturnType<typeof vi.fn>
let interceptors: Record<string, { invoke: (options: { url: string }) => unknown }>

beforeEach(async () => {
  vi.resetModules()
  session.valid = false
  interceptors = {}
  reLaunch = vi.fn(({ complete }) => complete?.())
  switchTab = vi.fn()
  addInterceptor = vi.fn((method, interceptor) => {
    interceptors[method] = interceptor
  })
  vi.stubGlobal('uni', { reLaunch, switchTab, addInterceptor })
  router = await import('../router/interceptor')
})

describe('route authentication and login return', () => {
  it('round-trips the complete encoded detail URL through login', () => {
    router.installRouteInterceptor()
    const url = '/packages/sample/detail/index?id=42&name=A%2FB&nested=%252F'

    expect(interceptors.navigateTo.invoke({ url })).toBe(false)
    const loginUrl = reLaunch.mock.calls[0][0].url as string
    expect(loginUrl).toBe('/pages/auth/login?redirect=%2Fpackages%2Fsample%2Fdetail%2Findex%3Fid%3D42%26name%3DA%252FB%26nested%3D%25252F')

    session.valid = true
    router.navigateAfterLogin(decodeURIComponent(loginUrl.split('?redirect=')[1]))
    expect(reLaunch).toHaveBeenLastCalledWith({ url })
  })

  it('preserves decoded cold-entry and share query values when serializing redirect', () => {
    router.checkDirectEntry({
      path: 'packages/sample/detail/index',
      query: { id: '42', name: 'A/B & C', nested: '%2F', empty: '' }
    })

    const loginUrl = reLaunch.mock.calls[0][0].url as string
    const redirect = decodeURIComponent(loginUrl.split('?redirect=')[1])
    expect(redirect).toBe('/packages/sample/detail/index?id=42&name=A%2FB%20%26%20C&nested=%252F&empty=')
    session.valid = true
    router.navigateAfterLogin(redirect)
    expect(reLaunch).toHaveBeenLastCalledWith({ url: redirect })
  })

  it('preserves query already supplied on a direct-entry path', () => {
    router.checkDirectEntry({ path: '/packages/sample/detail/index?id=42&name=A%2FB' })
    expect(decodeURIComponent(reLaunch.mock.calls[0][0].url.split('?redirect=')[1]))
      .toBe('/packages/sample/detail/index?id=42&name=A%2FB')
  })

  it('still requires login when a protected cold-entry query is malformed', () => {
    router.checkDirectEntry({ path: '/packages/sample/detail/index?id=%ZZ' })
    expect(reLaunch).toHaveBeenCalledWith(expect.objectContaining({ url: '/pages/auth/login' }))
  })

  it('switches to tabBar destinations without passing query', () => {
    router.navigateAfterLogin('pages/me/me?source=login')
    expect(switchTab).toHaveBeenCalledWith({ url: '/pages/me/me' })
    expect(reLaunch).not.toHaveBeenCalled()
  })

  it.each([
    'https://example.test/packages/sample/detail/index',
    '//example.test/packages/sample/detail/index',
    '/pages/missing/missing?id=42',
    '/pages/auth/login?redirect=loop',
    '/packages/sample/detail/index?id=%ZZ',
    '/packages/sample/detail/index#fragment',
    '/packages/sample/../detail/index',
    '/packages\\sample\\detail\\index',
    '/packages/sample/detail/index?bad=\nvalue'
  ])('falls home for unsafe, malformed, or unknown redirect %s', (redirect) => {
    router.navigateAfterLogin(redirect)
    expect(switchTab).toHaveBeenCalledWith({ url: '/pages/index/index' })
    expect(reLaunch).not.toHaveBeenCalled()
  })

  it('defaults missing redirect to home', () => {
    router.navigateAfterLogin()
    expect(switchTab).toHaveBeenCalledWith({ url: '/pages/index/index' })
  })

  it('installs route interceptors only once', () => {
    router.installRouteInterceptor()
    router.installRouteInterceptor()
    expect(addInterceptor.mock.calls.map(([method]) => method))
      .toEqual(['navigateTo', 'redirectTo', 'reLaunch', 'switchTab'])
  })

  it('allows authenticated protected navigation without changing its URL', () => {
    session.valid = true
    router.installRouteInterceptor()
    const options = { url: '/packages/sample/detail/index?id=42' }
    expect(interceptors.navigateTo.invoke(options)).toBe(options)
    expect(reLaunch).not.toHaveBeenCalled()
  })

  it('protects pages that are not listed as public by default', () => {
    router.installRouteInterceptor()
    expect(interceptors.navigateTo.invoke({ url: '/packages/sample/detail/index' })).toBe(false)
    expect(interceptors.switchTab.invoke({ url: '/pages/me/me' })).toEqual({ url: '/pages/me/me' })
  })

  it('fails closed for relative navigation targets', () => {
    router.installRouteInterceptor()
    expect(interceptors.navigateTo.invoke({ url: '../detail/index' })).toBe(false)
    expect(reLaunch).toHaveBeenCalledWith(expect.objectContaining({ url: '/pages/auth/login' }))
  })

  it('keeps an outstanding login redirect from being duplicated', () => {
    reLaunch.mockImplementation(() => {})
    router.installRouteInterceptor()
    const options = { url: '/packages/sample/detail/index?id=42' }
    expect(interceptors.navigateTo.invoke(options)).toBe(false)
    expect(interceptors.redirectTo.invoke(options)).toBe(false)
    expect(reLaunch).toHaveBeenCalledTimes(1)
  })
})
