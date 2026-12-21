import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computed, ref } from 'vue'
import { http } from '../http'
import { installRouteInterceptor } from '../router/interceptor'
import { useUserStore } from '../store/user'

vi.mock('@/utils/env', () => ({
  ENV: { baseUrl: 'https://api.example.test', useProxy: false, authMode: 'real' }
}))

vi.mock('virtual:uni-pages', () => ({
  pages: [{ path: 'pages/index/index' }, { path: 'pages/me/me' }],
  subPackages: [{ root: 'pages-sub', pages: [{ path: 'pages/auth/login' }] }]
}))

let requestCall: { header?: Record<string, string>, success: (value: any) => void }
let reLaunch: ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  reLaunch = vi.fn(({ complete }) => complete?.())
  vi.stubGlobal('uni', {
    addInterceptor: vi.fn(),
    request: (options: typeof requestCall) => { requestCall = options },
    reLaunch,
    showToast: vi.fn()
  })
  setActivePinia(createPinia())
})

describe('route and HTTP session integration', () => {
  it('sends the active token and clears the session on a protected request 401', async () => {
    const user = useUserStore()
    user.setSession({ token: 'server-token', expiresIn: 60 }, { id: 1, nickname: 'alice', avatar: '' })
    installRouteInterceptor()

    const result = http.get('/private')
    expect(requestCall.header?.Authorization).toBe('Bearer server-token')
    requestCall.success({ statusCode: 401, data: 'unauthorized' })

    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(user.token).toBe('')
    expect(user.userInfo).toBeNull()
    expect(reLaunch).toHaveBeenCalledWith(expect.objectContaining({ url: '/pages-sub/pages/auth/login' }))
  })
})
