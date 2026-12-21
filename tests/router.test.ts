import { beforeEach, describe, expect, it, vi } from 'vitest'

const session = vi.hoisted(() => ({ valid: false }))

vi.mock('@/store/user', () => ({
  useUserStore: () => ({
    ensureValidSession: () => session.valid,
    accessToken: () => '',
    sessionVersion: () => 0,
    clearSession: vi.fn()
  })
}))
vi.mock('@/http', () => ({ configureHttpAuth: vi.fn() }))
vi.mock('../router/config', () => ({
  GLOBAL_NEED_LOGIN: false,
  HOME_PAGE: '/pages/index/index',
  LOGIN_PAGE: '/pages-sub/pages/auth/login',
  NEED_LOGIN_PAGES: ['/pages-sub/pages/detail/detail'],
  TABBAR_PAGES: ['/pages/index/index', '/pages/me/me'],
  WHITE_LIST: []
}))
vi.mock('virtual:uni-pages', () => ({
  pages: [{ path: 'pages/index/index' }, { path: 'pages/me/me' }],
  subPackages: [{
    root: 'pages-sub',
    pages: [{ path: 'pages/auth/login' }, { path: 'pages/detail/detail' }]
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
    const url = '/pages-sub/pages/detail/detail?id=42&name=A%2FB&nested=%252F'

    expect(interceptors.navigateTo.invoke({ url })).toBe(false)
    const loginUrl = reLaunch.mock.calls[0][0].url as string
    expect(loginUrl).toBe('/pages-sub/pages/auth/login?redirect=%2Fpages-sub%2Fpages%2Fdetail%2Fdetail%3Fid%3D42%26name%3DA%252FB%26nested%3D%25252F')

    session.valid = true
    router.navigateAfterLogin(decodeURIComponent(loginUrl.split('?redirect=')[1]))
    expect(reLaunch).toHaveBeenLastCalledWith({ url })
  })

  it('preserves decoded cold-entry and share query values when serializing redirect', () => {
    router.checkDirectEntry({
      path: 'pages-sub/pages/detail/detail',
      query: { id: '42', name: 'A/B & C', nested: '%2F', empty: '' }
    })

    const loginUrl = reLaunch.mock.calls[0][0].url as string
    const redirect = decodeURIComponent(loginUrl.split('?redirect=')[1])
    expect(redirect).toBe('/pages-sub/pages/detail/detail?id=42&name=A%2FB%20%26%20C&nested=%252F&empty=')
    session.valid = true
    router.navigateAfterLogin(redirect)
    expect(reLaunch).toHaveBeenLastCalledWith({ url: redirect })
  })

  it('preserves query already supplied on a direct-entry path', () => {
    router.checkDirectEntry({ path: '/pages-sub/pages/detail/detail?id=42&name=A%2FB' })
    expect(decodeURIComponent(reLaunch.mock.calls[0][0].url.split('?redirect=')[1]))
      .toBe('/pages-sub/pages/detail/detail?id=42&name=A%2FB')
  })

  it('still requires login when a protected cold-entry query is malformed', () => {
    router.checkDirectEntry({ path: '/pages-sub/pages/detail/detail?id=%ZZ' })
    expect(reLaunch).toHaveBeenCalledWith(expect.objectContaining({ url: '/pages-sub/pages/auth/login' }))
  })

  it('switches to tabBar destinations without passing query', () => {
    router.navigateAfterLogin('pages/me/me?source=login')
    expect(switchTab).toHaveBeenCalledWith({ url: '/pages/me/me' })
    expect(reLaunch).not.toHaveBeenCalled()
  })

  it.each([
    'https://example.test/pages-sub/pages/detail/detail',
    '//example.test/pages-sub/pages/detail/detail',
    '/pages/missing/missing?id=42',
    '/pages-sub/pages/auth/login?redirect=loop',
    '/pages-sub/pages/detail/detail?id=%ZZ',
    '/pages-sub/pages/detail/detail#fragment',
    '/pages-sub/pages/../detail/detail',
    '/pages-sub\\pages\\detail\\detail',
    '/pages-sub/pages/detail/detail?bad=\nvalue'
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
    const options = { url: '/pages-sub/pages/detail/detail?id=42' }
    expect(interceptors.navigateTo.invoke(options)).toBe(options)
    expect(reLaunch).not.toHaveBeenCalled()
  })

  it('keeps an outstanding login redirect from being duplicated', () => {
    reLaunch.mockImplementation(() => {})
    router.installRouteInterceptor()
    const options = { url: '/pages-sub/pages/detail/detail?id=42' }
    expect(interceptors.navigateTo.invoke(options)).toBe(false)
    expect(interceptors.redirectTo.invoke(options)).toBe(false)
    expect(reLaunch).toHaveBeenCalledTimes(1)
  })
})
