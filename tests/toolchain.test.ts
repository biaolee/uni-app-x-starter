import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { hbuilderxVersionOf, matchesHBuilderXVersion, validateToolchain } from '../build/scripts/toolchain-config.mjs'

const version = '3.0.0-5030920261208003'
const packageJson = {
  packageManager: 'pnpm@12.6.0',
  engines: { node: '>=24.19.0 <25', pnpm: '>=12.6.0 <13' },
  dependencies: { '@dcloudio/uni-cli-shared': version, '@dcloudio/uni-h5': version, '@dcloudio/vite-plugin-uni': version, 'vue': '3.5.13' },
  devDependencies: { '@dcloudio/uni-app-x': '0.7.134', '@dcloudio/uni-h5-vue': version, '@dcloudio/uni-uts-v1': version, '@uni-helper/vite-plugin-uni-pages': '0.5.0' }
}
const workspace = {
  overrides: { '@vue/compiler-core': '3.5.13', '@vue/runtime-dom': '3.5.13' },
  patchedDependencies: {
    [`@dcloudio/uni-cli-shared@${version}`]: 'build/patches/cli.patch',
    [`@dcloudio/uni-h5-vue@${version}`]: 'build/patches/vue.patch',
    [`@dcloudio/uni-uts-v1@${version}`]: 'build/patches/uts.patch',
    '@uni-helper/vite-plugin-uni-pages@0.5.0': 'build/patches/pages.patch'
  }
}
const valid = { packageJson, workspace, patchFiles: Object.values(workspace.patchedDependencies), nodeVersion: 'v24.19.0', pnpmVersion: '12.6.0', utsTypesVersion: '0.7.134' }

describe('configured toolchain validation', () => {
  it('accepts the configured versions without an optional native CLI', () => {
    expect(validateToolchain(valid)).toEqual([])
  })

  it('keeps the uni-app x type package on the version required by the UTS compiler', () => {
    expect(validateToolchain({ ...valid, utsTypesVersion: '0.7.140' }))
      .toEqual([expect.stringContaining('@dcloudio/uni-app-x 0.7.134 differs from 0.7.140')])
    expect(validateToolchain({ ...valid, utsTypesVersion: '' }))
      .toEqual([expect.stringContaining('unavailable')])
  })

  it('runs the doctor through the package manager lifecycle executable', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const result = process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'pnpm run doctor'], { cwd: root, encoding: 'utf8' })
      : spawnSync('pnpm', ['run', 'doctor'], { cwd: root, encoding: 'utf8' })
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0)
    expect(result.stdout).toContain('compiler alignment and persistent patches accepted')
  })

  it('rejects Node and pnpm outside the configured ranges', () => {
    expect(validateToolchain({ ...valid, nodeVersion: 'v24.18.0' })).toEqual(expect.arrayContaining([expect.stringContaining('Node')]))
    expect(validateToolchain({ ...valid, pnpmVersion: '13.0.0' })).toEqual(expect.arrayContaining([expect.stringContaining('pnpm')]))
  })

  it('rejects DCloud and Vue version drift', () => {
    expect(validateToolchain({ ...valid, packageJson: { ...packageJson, dependencies: { ...packageJson.dependencies, '@dcloudio/uni-h5': '3.0.0-other' } } }))
      .toEqual(expect.arrayContaining([expect.stringContaining('DCloud')]))
    expect(validateToolchain({ ...valid, workspace: { ...workspace, overrides: { '@vue/runtime-dom': '3.5.14' } } }))
      .toEqual(expect.arrayContaining([expect.stringContaining('Vue')]))
  })

  it('rejects missing patch files and missing required patch declarations', () => {
    expect(validateToolchain({ ...valid, patchFiles: [] })).toEqual(expect.arrayContaining([expect.stringContaining('patch')]))
    expect(validateToolchain({ ...valid, workspace: { ...workspace, patchedDependencies: {} } }))
      .toEqual(expect.arrayContaining([expect.stringContaining('@dcloudio/uni-cli-shared')]))
  })

  it('rejects installed package drift and configured incompatible native CLI', () => {
    expect(validateToolchain({ ...valid, installedVersions: { '@dcloudio/uni-h5': '3.0.0-other' } }))
      .toEqual(expect.arrayContaining([expect.stringContaining('installed')]))
    expect(validateToolchain({ ...valid, hbuilderxVersion: 'HBuilderX 5.26.20260917' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('HBuilderX CLI must be 5.39')]))
    expect(validateToolchain({ ...valid, hbuilderxVersion: 'HBuilderX 5.39.20261208' })).toEqual([])
  })

  it('derives the native HBuilderX version from the locked DCloud compiler', () => {
    expect(hbuilderxVersionOf('3.0.0-5030920261208003')).toBe('5.39')
    expect(hbuilderxVersionOf('3.0.0-5020620260917001')).toBe('5.26')
    expect(hbuilderxVersionOf('3.0.0-alpha-5040120261219001')).toBeNull()
    expect(matchesHBuilderXVersion('5.39.20261208', '5.39')).toBe(true)
    expect(matchesHBuilderXVersion('5.390', '5.39')).toBe(false)
    const unpinned = { ...packageJson, dependencies: { ...packageJson.dependencies, '@dcloudio/vite-plugin-uni': undefined } }
    expect(validateToolchain({ ...valid, packageJson: unpinned })).toEqual(expect.arrayContaining([expect.stringContaining('derive the HBuilderX version')]))
  })
})
