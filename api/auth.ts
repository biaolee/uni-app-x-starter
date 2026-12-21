import { http } from '@/api/request'

/** 账号密码登录 */
export function loginApi(data: LoginParams) {
  return http.post<LoginResult>('/auth/login', data as Record<string, any>, { ignoreAuth: true })
}

/** 获取当前用户信息 */
export function getUserInfoApi() {
  return http.get<UserInfo>('/user/info')
}

/** 退出登录（通知后端作废 token） */
export function logoutApi() {
  return http.post<void>('/auth/logout')
}

/** 用户与鉴权相关接口定义（按后端实际响应结构调整） */
export interface LoginParams {
  username: string
  password: string
}

export interface LoginResult {
  token: string
  /** 有效期（秒） */
  expiresIn: number
}

export interface UserInfo {
  id: number | string
  nickname: string
  avatar: string
  /** 可扩展：手机号、角色、权限标识等 */
  phone?: string
  roles?: string[]
}

// ── 响应校验 ──

export interface SessionToken {
  token: string
  expiresIn?: number
}

export function isSessionToken(value: unknown): value is SessionToken {
  if (!value || typeof value !== 'object')
    return false
  const data = value as Record<string, unknown>
  return typeof data.token === 'string' && !!data.token.trim()
    && (data.expiresIn === undefined || (typeof data.expiresIn === 'number' && Number.isFinite(data.expiresIn) && data.expiresIn > 0 && data.expiresIn <= Number.MAX_SAFE_INTEGER / 1000))
}

export function isUserInfo(value: unknown): value is UserInfo {
  if (!value || typeof value !== 'object')
    return false
  const data = value as Record<string, unknown>
  return ((typeof data.id === 'number' && Number.isFinite(data.id)) || (typeof data.id === 'string' && !!data.id.trim()))
    && typeof data.nickname === 'string' && typeof data.avatar === 'string'
    && (data.phone === undefined || typeof data.phone === 'string')
    && (data.roles === undefined || (Array.isArray(data.roles) && data.roles.every(role => typeof role === 'string')))
}
