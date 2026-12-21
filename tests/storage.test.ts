import { beforeEach, expect, it, vi } from 'vitest'
import { createStorage } from '../utils/storage'

vi.mock('@/utils/env', () => ({ ENV: { storageNamespace: 'starter', mode: 'test' } }))
const values = new Map<string, unknown>()
beforeEach(() => {
  values.clear()
  vi.stubGlobal('uni', {
    getStorageSync: (key: string) => values.get(key),
    setStorageSync: (key: string, value: unknown) => values.set(key, value),
    removeStorageSync: (key: string) => values.delete(key)
  })
})

it('round-trips objects and strings through namespaced records', () => {
  const storage = createStorage('acme', 'production')
  storage.set('user', { id: 42 })
  storage.set('literal', 'not JSON')
  expect(storage.get('user')).toEqual({ id: 42 })
  expect(storage.get('literal')).toBe('not JSON')
  expect(createStorage('other', 'production').get('user')).toBeNull()
  expect(createStorage('acme', 'test').get('user')).toBeNull()
  expect(values.has('user')).toBe(false)
})

it('ignores damaged and incompatible records without trusting casts', () => {
  const storage = createStorage('acme', 'test')
  storage.set('user', { id: 42 })
  const key = Array.from(values.keys())[0]
  values.set(key, '{broken')
  expect(storage.get('user')).toBeNull()
  values.set(key, JSON.stringify({ version: 2, scope: 'acme:test', value: { id: 42 } }))
  expect(storage.get('user')).toBeNull()
  values.set(key, JSON.stringify({ version: 1, scope: 'other:test', value: { id: 42 } }))
  expect(storage.get('user')).toBeNull()
})

it('degrades safely when storage is unavailable', () => {
  vi.stubGlobal('uni', {
    getStorageSync: () => { throw new Error('blocked') },
    setStorageSync: () => { throw new Error('full') },
    removeStorageSync: () => { throw new Error('blocked') }
  })
  const storage = createStorage('acme', 'test')
  expect(storage.get('user')).toBeNull()
  expect(() => storage.set('user', { id: 1 })).not.toThrow()
  expect(() => storage.remove('user')).not.toThrow()
})

it('provides the same safe string storage contract for Pinia', () => {
  const storage = createStorage('acme', 'test')
  storage.setItem('user', '{"token":"private"}')
  expect(storage.getItem('user')).toBe('{"token":"private"}')
  storage.set('user', { token: 'wrong-shape' })
  expect(storage.getItem('user')).toBeNull()
  storage.remove('user')
  expect(storage.getItem('user')).toBeNull()
})
