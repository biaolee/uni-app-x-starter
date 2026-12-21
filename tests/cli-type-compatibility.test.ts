import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'

it('compiles generated helpers with the actual UTS compiler and rejects an unknown export', () => {
  const root = path.resolve(import.meta.dirname, '..')
  const fixture = path.join(root, 'tests/fixtures/uts-web-helpers.mjs')
  const invalid = spawnSync(process.execPath, [fixture, '--invalid'], { cwd: root, encoding: 'utf8' })
  expect(invalid.status).toBe(1)
  expect(invalid.stdout + invalid.stderr).toContain('TS2305')
  const valid = spawnSync(process.execPath, [fixture], { cwd: root, encoding: 'utf8' })
  expect(valid.status, valid.stdout + valid.stderr).toBe(0)
  expect(valid.stdout).toContain('UTS Web helper compilation passed')
}, 30000)

it('keeps generated Web helpers typed when the UTS compiler loads its empty uni-app ambient module', () => {
  const root = path.resolve(import.meta.dirname, '..')
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'uni-cli-types-'))
  const require = createRequire(import.meta.url)
  try {
    fs.writeFileSync(path.join(temp, 'entry.ts'), `import { createVueApp, mergeModels } from 'vue'; import { resolveEasycom } from '@dcloudio/uni-app'; createVueApp; resolveEasycom; mergeModels(['a'], ['b']);`)
    fs.writeFileSync(path.join(temp, 'tsconfig.json'), JSON.stringify({
      compilerOptions: {
        noEmit: true,
        skipLibCheck: true,
        moduleResolution: 'bundler',
        module: 'esnext',
        target: 'esnext',
        baseUrl: root,
        paths: { 'vue': [require.resolve('vue/dist/vue.d.ts')], '@dcloudio/uni-app': [require.resolve('@dcloudio/uni-app/dist/uni-app.d.ts')] }
      },
      files: [path.join(temp, 'entry.ts'), path.join(root, 'types/cli-compat.d.ts'), path.join(root, 'node_modules/@dcloudio/uni-uts-v1/lib/tsconfig/types/dcloudio__uni-app/types/index.d.ts')]
    }))
    const result = spawnSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', path.join(temp, 'tsconfig.json')], { encoding: 'utf8' })
    expect(result.stdout + result.stderr).toBe('')
    expect(result.status).toBe(0)
  }
  finally {
    fs.rmSync(temp, { recursive: true, force: true })
  }
})
