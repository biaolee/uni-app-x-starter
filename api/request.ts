import { H5_PROXY_PREFIX } from './proxy'
import { ENV } from '@/utils/env'
import { logTransport } from '@/utils/logger'

// ── 类型与业务异常 ──

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

/** 后端统一响应结构（按自家后端约定调整） */
export interface ApiResult<T = any> {
  code: number
  message?: string
  msg?: string
  data: T
}

export interface HttpRequestOptions {
  /** 接口地址，相对路径（如 /user/info）或完整 URL */
  url: string
  method?: HttpMethod
  /** 请求体（POST/PUT） */
  data?: Record<string, any> | string
  /** URL query 参数 */
  query?: Record<string, any>
  /** 自定义请求头（与全局 header 合并） */
  header?: Record<string, string>
  timeout?: number
  /** 跳过自动携带 token */
  ignoreAuth?: boolean
}

/** 业务异常 */
export class BizError extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.name = 'BizError'
    this.code = code
  }
}

// ── 请求地址 ──

function apiBase(): string {
  // #ifdef WEB
  if (ENV.useProxy)
    return H5_PROXY_PREFIX
  // #endif
  return ENV.baseUrl.replace(/\/$/, '')
}

/**
 * 解析最终请求地址：
 * 1. 完整 http(s) 地址原样使用
 * 2. 仅 H5：代理模式（VITE_H5_USE_PROXY=true）下拼接同源前缀 H5_PROXY_PREFIX，交给 vite/nginx 转发
 * 3. 其余情况拼接 VITE_SERVER_BASEURL
 */
export function resolveUrl(url: string): string {
  if (/^https?:\/\//i.test(url))
    return url
  const path = url.startsWith('/') ? url : `/${url}`
  return `${apiBase()}${path}`
}

/** query 对象序列化为 querystring（跳过 null/undefined/''） */
export function stringifyQuery(query?: Record<string, any>): string {
  if (!query)
    return ''
  const pairs = Object.keys(query)
    .filter(key => query[key] !== null && query[key] !== undefined && query[key] !== '')
    .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(query[key]))}`)
  return pairs.join('&')
}

export function withQuery(url: string, query?: Record<string, any>): string {
  const value = stringifyQuery(query)
  if (!value)
    return url
  return `${url}${url.includes('?') ? '&' : '?'}${value}`
}

// ── 响应约定（请求与业务上传共用） ──

const SUCCESS_CODES = [0, 200]
const EXPIRED_CODES = [401, 40001, 40002]

/** 请求与业务上传共用的后端响应约定。403 仅表示权限不足。 */
export function unwrapResponse<T>(status: number, value: unknown, onExpired: () => void, allowRaw = false, upload = false): T {
  const formatMessage = upload ? '上传响应格式错误' : '响应格式错误'
  if (status < 200 || status >= 300) {
    if (EXPIRED_CODES.includes(status)) {
      onExpired()
      throw new BizError(status, '登录已过期，请重新登录')
    }
    throw new BizError(status, status === 403 ? '没有权限执行此操作' : `${upload ? '上传失败' : '请求错误'}(${status})`)
  }
  if (!value || typeof value !== 'object' || !('code' in value)) {
    if (allowRaw)
      return value as T
    throw new BizError(-1, formatMessage)
  }
  const body = value as Record<string, unknown>
  if (typeof body.code !== 'number')
    throw new BizError(-1, formatMessage)
  if (EXPIRED_CODES.includes(body.code)) {
    onExpired()
    throw new BizError(body.code, '登录已过期，请重新登录')
  }
  if (!SUCCESS_CODES.includes(body.code)) {
    const message = typeof body.message === 'string' ? body.message : typeof body.msg === 'string' ? body.msg : body.code === 403 ? '没有权限执行此操作' : '业务异常'
    throw new BizError(body.code, message)
  }
  if (!Object.prototype.hasOwnProperty.call(body, 'data'))
    throw new BizError(-1, formatMessage)
  return body.data as T
}

// ── 会话与请求 ──

interface HttpAuthAdapter {
  accessToken: () => string
  onUnauthorized: () => void
  sessionVersion?: () => number
}

let authAdapter: HttpAuthAdapter | null = null

export function configureHttpAuth(adapter: HttpAuthAdapter): void {
  authAdapter = adapter
}

export function captureHttpSession(url: string, ignoreAuth = false) {
  const adapter = usesSession(url, ignoreAuth) ? authAdapter : null
  const token = adapter?.accessToken() ?? ''
  return { adapter, token, version: adapter?.sessionVersion?.() }
}

export function notifyHttpUnauthorized(session: ReturnType<typeof captureHttpSession>): void {
  const { adapter, token, version } = session
  if (adapter && adapter === authAdapter && token === adapter.accessToken() && version === adapter.sessionVersion?.())
    adapter.onUnauthorized()
}

function usesSession(url: string, ignoreAuth = false): boolean {
  return !ignoreAuth && !/^https?:\/\//i.test(url)
}

export function requestHeader(url: string, ignoreAuth = false, json = true, extra?: Record<string, string>): Record<string, string> {
  const header: Record<string, string> = json ? { 'Content-Type': 'application/json;charset=utf-8' } : {}
  if (usesSession(url, ignoreAuth)) {
    const token = authAdapter?.accessToken()
    if (token)
      header.Authorization = `Bearer ${token}`
  }
  return { ...header, ...extra }
}

class Request {
  /** 核心请求方法，直接 resolve 业务 data */
  request<T = unknown>(options: HttpRequestOptions): Promise<T> {
    const session = captureHttpSession(options.url, options.ignoreAuth)
    if (options.header && Object.entries(options.header).some(([key, value]) => key.toLowerCase() === 'authorization' && value !== `Bearer ${session.token}`))
      session.adapter = null
    const started = Date.now()
    return new Promise((resolve, reject) => {
      uni.request({
        url: withQuery(resolveUrl(options.url), options.query),
        method: options.method ?? 'GET',
        data: options.data,
        header: requestHeader(options.url, options.ignoreAuth, true, options.header),
        timeout: options.timeout ?? 30_000,
        success: (res) => {
          logTransport(options.url, options.method ?? 'GET', started, res.statusCode, res.header)
          try {
            resolve(unwrapResponse<T>(res.statusCode, res.data, () => notifyHttpUnauthorized(session), true))
          }
          catch (error) {
            reject(error)
          }
        },
        fail: (error: any) => {
          logTransport(options.url, options.method ?? 'GET', started, -1)
          const message = /timeout/i.test(error?.errMsg ?? '') ? '请求超时，请稍后重试' : '网络异常，请检查网络连接'
          reject(new BizError(-1, message))
        }
      })
    })
  }

  get<T = unknown>(url: string, query?: Record<string, any>, options?: Partial<HttpRequestOptions>): Promise<T> {
    return this.request<T>({ url, method: 'GET', query, ...options })
  }

  post<T = unknown>(url: string, data?: Record<string, any>, options?: Partial<HttpRequestOptions>): Promise<T> {
    return this.request<T>({ url, method: 'POST', data, ...options })
  }

  put<T = unknown>(url: string, data?: Record<string, any>, options?: Partial<HttpRequestOptions>): Promise<T> {
    return this.request<T>({ url, method: 'PUT', data, ...options })
  }

  delete<T = unknown>(url: string, query?: Record<string, any>, options?: Partial<HttpRequestOptions>): Promise<T> {
    return this.request<T>({ url, method: 'DELETE', query, ...options })
  }
}

export const http = new Request()
