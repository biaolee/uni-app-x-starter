import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { computed, ref } from 'vue'

import { useUserStore } from '../store/modules/user'

const api = vi.hoisted(() => ({
  login: vi.fn(),
  profile: vi.fn(),
  logout: vi.fn()
}))

// 只替换接口调用，响应校验沿用 api/auth.ts 的真实实现
vi.mock('@/api/auth', async importOriginal => ({
  ...await importOriginal<typeof import('../api/auth')>(),
  loginApi: api.login,
  getUserInfoApi: api.profile,
  logoutApi: api.logout
}))

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('uni', { getStorageSync: vi.fn(), setStorageSync: vi.fn() })
  setActivePinia(createPinia())
  vi.clearAllMocks()
})

describe('session', () => {
  it('does not resurrect a session when logout precedes a login response', async () => {
    let complete!: (value: unknown) => void
    api.login.mockReturnValue(new Promise((resolve) => {
      complete = resolve
    }))
    api.profile.mockResolvedValue({ id: 1, nickname: 'alice', avatar: '' })
    const store = useUserStore()
    const login = store.login({ username: 'alice', password: 'secret' })
    const rejection = expect(login).rejects.toThrow()
    await store.logout()
    complete({ token: 'late', expiresIn: 60 })
    await rejection
    expect(store.token).toBe('')
    expect(store.userInfo).toBeNull()
  })

  it('does not attach an old profile to a replacement session', async () => {
    let complete!: (value: unknown) => void
    api.login.mockResolvedValue({ token: 'old', expiresIn: 60 })
    api.profile.mockReturnValue(new Promise((resolve) => {
      complete = resolve
    }))
    const store = useUserStore()
    const login = store.login({ username: 'alice', password: 'secret' })
    const rejection = expect(login).rejects.toThrow()
    await vi.waitFor(() => expect(store.token).toBe('old'))
    store.setSession({ token: 'new' }, { id: 2, nickname: 'bob', avatar: '' })
    complete({ id: 1, nickname: 'alice', avatar: '' })
    await rejection
    expect(store.token).toBe('new')
    expect(store.userInfo?.id).toBe(2)
  })

  it('rejects malformed login and hydrated session values', async () => {
    api.login.mockResolvedValue({ token: '', expiresIn: -1 })
    const store = useUserStore()
    await expect(store.login({ username: 'alice', password: 'secret' })).rejects.toThrow()
    store.$patch({ token: 'corrupt', userInfo: { id: 1 } as any, expireTime: 0 })
    store.initSession()
    expect(store.token).toBe('')
  })
  it('rolls back token and profile when profile fetch fails', async () => {
    api.login.mockResolvedValue({ token: 'server-token', expiresIn: 60 })
    api.profile.mockRejectedValue(new Error('profile unavailable'))
    const store = useUserStore()
    await expect(store.login({ username: 'alice', password: 'secret' })).rejects.toThrow('profile unavailable')
    expect(store.token).toBe('')
    expect(store.userInfo).toBeNull()
    expect(store.isLoggedIn).toBe(false)
  })

  it('clears an expired session including profile', () => {
    const store = useUserStore()
    store.setSession({ token: 'demo', expiresIn: 60 }, { id: 1, nickname: 'alice', avatar: '' })
    store.expireTime = Date.now() - 1
    expect(store.ensureValidSession()).toBe(false)
    expect(store.token).toBe('')
    expect(store.userInfo).toBeNull()
  })

  it('always clears locally when the remote logout fails', async () => {
    api.logout.mockRejectedValue(new Error('offline'))
    const store = useUserStore()
    store.setSession({ token: 'demo', expiresIn: 60 }, { id: 1, nickname: 'alice', avatar: '' })
    await store.logout()
    expect(store.token).toBe('')
    expect(store.userInfo).toBeNull()
  })

  it('clears locally before the remote logout settles', () => {
    api.logout.mockReturnValue(new Promise(() => {}))
    const store = useUserStore()
    store.setSession({ token: 'server-token', expiresIn: 60 }, { id: 1, nickname: 'alice', avatar: '' })
    void store.logout()
    expect(store.token).toBe('')
    expect(store.userInfo).toBeNull()
  })
})
