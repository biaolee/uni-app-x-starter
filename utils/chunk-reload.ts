import { logger } from './logger'

/**
 * H5 发版后，已打开的旧页面再进入未加载过的页面时，旧分块文件已被新版本替换（404），
 * Vite 派发 vite:preloadError。此时整页刷新一次以加载新版 index.html 与分块。
 * 短时间内只刷新一次：网络或服务端故障导致的加载失败不会陷入刷新循环，
 * 而是交给 uni 内置的加载失败页（点击重试）。
 */
export const CHUNK_RELOAD_KEY = 'app:chunk-reload-at'
export const CHUNK_RELOAD_INTERVAL = 10_000

export interface ChunkReloadRuntime {
  addEventListener: (type: 'vite:preloadError', listener: (event: Event) => void) => void
  sessionStorage: Pick<Storage, 'getItem' | 'setItem'>
  location: Pick<Location, 'reload'>
}

const installed = new WeakSet<object>()

export function installChunkReload(runtime: ChunkReloadRuntime = window, now: () => number = Date.now): void {
  if (installed.has(runtime))
    return
  installed.add(runtime)
  runtime.addEventListener('vite:preloadError', (event) => {
    const time = now()
    try {
      const last = Number(runtime.sessionStorage.getItem(CHUNK_RELOAD_KEY))
      if (Number.isFinite(last) && time - last >= 0 && time - last < CHUNK_RELOAD_INTERVAL)
        return
      runtime.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(time))
    }
    catch {
      // 会话存储不可用时无法防止循环刷新，保持原有失败提示。
      return
    }
    logger.error('app.chunkReload', (event as Event & { payload?: unknown }).payload)
    runtime.location.reload()
  })
}
