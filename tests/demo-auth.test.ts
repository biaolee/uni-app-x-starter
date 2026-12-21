import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { transformWithEsbuild } from 'vite'
import { expect, it } from 'vitest'

it('removes demo token generation from real-mode compiled modules', async () => {
  const source = readFileSync(new URL('../services/auth.ts', import.meta.url), 'utf8')
  const result = await transformWithEsbuild(source, 'demo/auth.ts', {
    loader: 'ts',
    format: 'cjs',
    minify: true,
    define: { 'import.meta.env.VITE_AUTH_MODE': '"real"' }
  })
  expect(result.code).not.toContain('demo-token-')
  const module = { exports: {} as { createDemoSession: (name: string) => unknown } }
  runInNewContext(result.code, { module, exports: module.exports })
  expect(() => module.exports.createDemoSession('admin')).toThrow('演示登录未启用')
})

it('keeps demo login working in explicitly configured demo builds', async () => {
  const source = readFileSync(new URL('../services/auth.ts', import.meta.url), 'utf8')
  const result = await transformWithEsbuild(source, 'demo/auth.ts', {
    loader: 'ts',
    format: 'cjs',
    minify: true,
    define: { 'import.meta.env.VITE_AUTH_MODE': '"demo"' }
  })
  const module = { exports: {} as { createDemoSession: (name: string) => { token: string, user: { nickname: string } } } }
  runInNewContext(result.code, { module, exports: module.exports })
  expect(module.exports.createDemoSession('admin')).toMatchObject({ token: expect.stringContaining('demo-token-'), user: { nickname: 'admin' } })
})
