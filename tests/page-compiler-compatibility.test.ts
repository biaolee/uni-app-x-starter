import { spawnSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'

describe('page compiler compatibility', () => {
  it('uses the active DCloud SFC parser when shared lacks genCacheKey', () => {
    // HBuilderX aliases CommonJS Vue dependencies, while ESM package imports
    // can still load the project compiler. Run in isolation to preserve Vitest.
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import { createRequire } from 'node:module'
      import path from 'node:path'
      const require = createRequire(import.meta.url)
      process.env.UNI_PLATFORM = 'web'
      require('@dcloudio/uni-cli-shared/dist/alias.js')
      delete require('@vue/shared').genCacheKey
      const { evaluateDefinePage, findDefinePageMacro } = await import('@uni-helper/vite-plugin-uni-pages')
      const code = '<script setup lang="uts">definePage({ style: { navigationBarTitleText: "首页" } })</script><template><view>home</view></template>'
      const pagePath = path.resolve('pages/index/index.uvue')
      const meta = await evaluateDefinePage(code, pagePath, 'web')
      if (meta?.style?.navigationBarTitleText !== '首页') throw new Error('Page metadata was lost')
      if (!findDefinePageMacro(code, pagePath)) throw new Error('Page macro was not found')
      if (findDefinePageMacro('<script setup lang="uts">const value = 1</script>', path.resolve('App.uvue'))) throw new Error('Unexpected page macro')
      console.log('Page parsing succeeded')
    `], { cwd: process.cwd(), encoding: 'utf8' })

    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('Page parsing succeeded')
  })
})
