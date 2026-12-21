import { beforeEach, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { computed, createApp, ref } from 'vue'
import { createPersistedState } from 'pinia-plugin-persistedstate'
import { createStorage } from '../utils/storage'
import { useUserStore } from '../store/modules/user'

vi.mock('@/api/auth', async importOriginal => ({ ...await importOriginal<typeof import('../api/auth')>(), loginApi: vi.fn(), getUserInfoApi: vi.fn(), logoutApi: vi.fn() }))

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
})

it('validates a real persisted Pinia session before exposing hydrated credentials', () => {
  const values = new Map<string, unknown>()
  vi.stubGlobal('uni', {
    getStorageSync: (key: string) => values.get(key),
    setStorageSync: (key: string, value: unknown) => values.set(key, value)
  })
  const storage = createStorage('enterprise', 'test')
  storage.setItem('user', JSON.stringify({ token: 'corrupt-token', expireTime: 0, userInfo: { id: 1 } }))
  const pinia = createPinia()
  pinia.use(createPersistedState({ storage }))
  createApp({}).use(pinia)
  const store = useUserStore(pinia)
  expect(store.token).toBe('')
  expect(store.userInfo).toBeNull()
  expect(store.isLoggedIn).toBe(false)
})
