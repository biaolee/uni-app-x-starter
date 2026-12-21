import { afterEach, expect, it, vi } from 'vitest'
import { CHUNK_RELOAD_INTERVAL, CHUNK_RELOAD_KEY, installChunkReload } from '../utils/chunk-reload'
import { configureLogger } from '../utils/logger'

afterEach(() => configureLogger())

function runtime(storage: Map<string, string> | null = new Map()) {
  const listeners: ((event: Event) => void)[] = []
  const reload = vi.fn()
  return {
    reload,
    fire: () => listeners.forEach(listener => listener(new Event('vite:preloadError'))),
    value: {
      addEventListener: (_type: 'vite:preloadError', listener: (event: Event) => void) => listeners.push(listener),
      sessionStorage: {
        getItem: (key: string) => {
          if (!storage)
            throw new Error('storage disabled')
          return storage.get(key) ?? null
        },
        setItem: (key: string, value: string) => {
          if (!storage)
            throw new Error('storage disabled')
          storage.set(key, value)
        }
      },
      location: { reload }
    }
  }
}

it('reloads once when a stale chunk fails to load and records the time', () => {
  configureLogger(() => {})
  const storage = new Map<string, string>()
  const target = runtime(storage)
  installChunkReload(target.value, () => 50_000)
  target.fire()
  expect(target.reload).toHaveBeenCalledTimes(1)
  expect(storage.get(CHUNK_RELOAD_KEY)).toBe('50000')
})

it('does not reload again within the interval, so persistent failures cannot loop', () => {
  configureLogger(() => {})
  const storage = new Map([[CHUNK_RELOAD_KEY, '50000']])
  let now = 50_000 + CHUNK_RELOAD_INTERVAL - 1
  const target = runtime(storage)
  installChunkReload(target.value, () => now)
  target.fire()
  expect(target.reload).not.toHaveBeenCalled()
  now = 50_000 + CHUNK_RELOAD_INTERVAL
  target.fire()
  expect(target.reload).toHaveBeenCalledTimes(1)
})

it('keeps the built-in failure page when session storage is unavailable', () => {
  const target = runtime(null)
  installChunkReload(target.value, () => 50_000)
  target.fire()
  expect(target.reload).not.toHaveBeenCalled()
})

it('installs a single listener per runtime', () => {
  configureLogger(() => {})
  const target = runtime()
  installChunkReload(target.value, () => 50_000)
  installChunkReload(target.value, () => 50_000)
  target.fire()
  expect(target.reload).toHaveBeenCalledTimes(1)
})
