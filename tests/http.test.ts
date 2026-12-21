import { beforeEach, describe, expect, it, vi } from 'vitest'

import { configureHttpAuth, http } from '../http/request'

const session = vi.hoisted(() => ({ token: 'private-token', cleared: false }))

vi.mock('@/utils/env', () => ({ ENV: { baseUrl: 'https://api.example.test', useProxy: false } }))

type RequestCall = { url: string, header?: Record<string, string>, success: (value: any) => void }
let requestCall: RequestCall
let showToast: ReturnType<typeof vi.fn>

beforeEach(() => {
  session.token = 'private-token'
  session.cleared = false
  configureHttpAuth({
    accessToken: () => session.token,
    onUnauthorized: () => { session.cleared = true }
  })
  showToast = vi.fn()
  ;(globalThis as any).uni = {
    request: (options: RequestCall) => { requestCall = options },
    showToast,
    reLaunch: vi.fn(({ complete }) => complete?.())
  }
})

describe('hTTP contract', () => {
  it('does not clear the app session when custom authorization fails', async () => {
    const result = http.get('/private', undefined, { header: { Authorization: 'Bearer override-token' } })
    expect(requestCall.header?.Authorization).toBe('Bearer override-token')
    requestCall.success({ statusCode: 401, data: null })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(false)
  })
  it.each([403])('keeps the session on HTTP permission denial %s', async (code) => {
    const result = http.get('/private')
    requestCall.success({ statusCode: code, data: null })
    await expect(result).rejects.toMatchObject({ code })
    expect(session.cleared).toBe(false)
  })

  it('keeps the session on business permission denial', async () => {
    const result = http.get('/private')
    requestCall.success({ statusCode: 200, data: { code: 403, data: null } })
    await expect(result).rejects.toMatchObject({ code: 403 })
    expect(session.cleared).toBe(false)
  })

  it('ignores an old 401 after replacing the token', async () => {
    const result = http.get('/private')
    session.token = 'replacement'
    requestCall.success({ statusCode: 401, data: null })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(false)
  })

  it('ignores an old 401 after replacing a session with the same token', async () => {
    let revision = 1
    configureHttpAuth({
      accessToken: () => session.token,
      sessionVersion: () => revision,
      onUnauthorized: () => { session.cleared = true }
    })
    const result = http.get('/private')
    revision++
    requestCall.success({ statusCode: 401, data: null })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(false)
  })
  it('resolves base URL, serializes query and attaches session token', async () => {
    const result = http.get('/items', { page: 2, search: 'a b' })
    expect(requestCall.url).toBe('https://api.example.test/items?page=2&search=a%20b')
    expect(requestCall.header?.Authorization).toBe('Bearer private-token')
    requestCall.success({ statusCode: 200, data: { code: 0, data: [1] } })
    await expect(result).resolves.toEqual([1])
  })

  it('does not send credentials to an external host or anonymous endpoint', async () => {
    const external = http.get('https://outside.example/items')
    expect(requestCall.header?.Authorization).toBeUndefined()
    requestCall.success({ statusCode: 200, data: { code: 0, data: [] } })
    await external
    const anonymous = http.get('/public', undefined, { ignoreAuth: true })
    expect(requestCall.header?.Authorization).toBeUndefined()
    requestCall.success({ statusCode: 200, data: { code: 0, data: [] } })
    await anonymous
  })

  it('clears the complete session and rejects on 401', async () => {
    const result = http.get('/private')
    requestCall.success({ statusCode: 401, data: 'unauthorized' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(true)
  })

  it('does not redirect on an anonymous login failure', async () => {
    const result = http.post('/auth/login', { username: 'a' }, { ignoreAuth: true })
    requestCall.success({ statusCode: 401, data: 'denied' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(false)
  })

  it('does not invalidate the app session for an external host 401', async () => {
    const result = http.get('https://outside.example/private')
    requestCall.success({ statusCode: 401, data: 'unauthorized' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(false)
  })

  it('treats an uppercase HTTPS scheme as an external URL', async () => {
    const result = http.get('HTTPS://outside.example/private')
    expect(requestCall.url).toBe('HTTPS://outside.example/private')
    expect(requestCall.header?.Authorization).toBeUndefined()
    requestCall.success({ statusCode: 401, data: 'unauthorized' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(session.cleared).toBe(false)
  })

  it('rejects a failed business envelope without presenting a toast', async () => {
    const result = http.get('/items')
    requestCall.success({ statusCode: 200, data: { code: 4222, message: 'not found', data: null } })
    await expect(result).rejects.toMatchObject({ code: 4222, message: 'not found' })
    expect(showToast).not.toHaveBeenCalled()
  })

  it('preserves null business data instead of falling back to the envelope', async () => {
    const result = http.get<null>('/empty')
    requestCall.success({ statusCode: 200, data: { code: 0, data: null } })
    await expect(result).resolves.toBeNull()
  })

  it('rejects a success envelope missing data', async () => {
    const result = http.get('/items')
    requestCall.success({ statusCode: 200, data: { code: 0 } })
    await expect(result).rejects.toMatchObject({ code: -1, message: '响应格式错误' })
  })

  it('rejects a non-numeric business code', async () => {
    const result = http.get('/items')
    requestCall.success({ statusCode: 200, data: { code: '401', data: null } })
    await expect(result).rejects.toMatchObject({ code: -1, message: '响应格式错误' })
    expect(session.cleared).toBe(false)
  })

  it('rejects transport failures as BizError without presenting a toast', async () => {
    const result = http.get('/items')
    ;(requestCall as any).fail({ errMsg: 'request:fail timeout' })
    await expect(result).rejects.toMatchObject({ code: -1, message: '请求超时，请稍后重试' })
    expect(showToast).not.toHaveBeenCalled()
  })
})
