import { describe, expect, it } from 'vitest'
import type { ConfigEnv, UserConfig } from 'vite'
import viteConfig from '../vite.config'

describe('development proxy', () => {
  it('routes every /api request to the backend without source-file exceptions', () => {
    const config = (viteConfig as (env: ConfigEnv) => UserConfig)({ command: 'serve', mode: 'development' })
    const proxy = config.server?.proxy?.['/api']
    expect(proxy).toBeDefined()
    expect(typeof proxy).toBe('object')
    if (typeof proxy !== 'object')
      return
    expect(proxy.bypass).toBeUndefined()
  })
})
