/**
 * 路由鉴权配置
 *
 * 官方原生根目录布局：主包页面位于 pages/，分包位于 packages/业务域/
 * （每个业务域目录为分包 root），
 * 路由 URL 与 pages.json 路径一致，不带 src 前缀。
 */

/** 登录页（位于主包 pages/auth） */
export const LOGIN_PAGE = '/pages/auth/login'

/** 首页（tabBar 页） */
export const HOME_PAGE = '/pages/index/index'

/** tabBar 页面集合（登录后回跳时用于区分 switchTab / reLaunch） */
export const TABBAR_PAGES = [
  '/pages/index/index',
  '/pages/me/me'
]

/** 免登录页面；未列入的页面默认需要登录（新增页面无需登记即受保护）。 */
export const PUBLIC_PAGES: string[] = [
  LOGIN_PAGE,
  HOME_PAGE,
  '/pages/me/me',
  '/packages/demo/ui/index',
  '/packages/demo/paging/index'
]
