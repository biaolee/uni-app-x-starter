import { describe, expect, it } from 'vitest'
import { validateRouteConfig } from '../build/scripts/check-routes.mjs'

const pages = {
  pages: [{ path: 'pages/index/index' }, { path: 'pages/me/me' }, { path: 'pages/auth/login' }],
  subPackages: [{ root: 'packages/demo', pages: [{ path: 'ui/index' }] }],
  tabBar: { list: [{ pagePath: 'pages/index/index' }, { pagePath: 'pages/me/me' }] }
}
const router = {
  LOGIN_PAGE: '/pages/auth/login',
  HOME_PAGE: '/pages/index/index',
  TABBAR_PAGES: ['/pages/index/index', '/pages/me/me'],
  PUBLIC_PAGES: ['/pages/auth/login', '/packages/demo/ui/index']
}

describe('registered route consistency', () => {
  it('accepts main and subpackage routes with matching configured tabs', () => {
    expect(validateRouteConfig(pages, router, { tabBar: pages.tabBar })).toEqual([])
  })

  it('rejects authentication routes absent from generated registration', () => {
    expect(validateRouteConfig(pages, { ...router, PUBLIC_PAGES: ['/pages/private/detail'] }, { tabBar: pages.tabBar }))
      .toEqual(expect.arrayContaining([expect.stringContaining('/pages/private/detail')]))
    expect(validateRouteConfig(pages, { ...router, LOGIN_PAGE: '/missing/login' }, { tabBar: pages.tabBar })).not.toEqual([])
  })

  it('rejects tab drift in either generated pages or router configuration', () => {
    expect(validateRouteConfig(pages, { ...router, TABBAR_PAGES: ['/pages/index/index'] }, { tabBar: pages.tabBar })).not.toEqual([])
    expect(validateRouteConfig({ ...pages, tabBar: { list: [{ pagePath: 'pages/index/index' }] } }, router, { tabBar: pages.tabBar })).not.toEqual([])
  })

  it('rejects duplicate registrations and malformed external route configuration', () => {
    expect(validateRouteConfig({ ...pages, pages: [...pages.pages, { path: 'pages/index/index' }] }, router, { tabBar: pages.tabBar })).not.toEqual([])
    expect(validateRouteConfig(pages, { ...router, HOME_PAGE: 'https://outside.test' }, { tabBar: pages.tabBar })).not.toEqual([])
  })
})
