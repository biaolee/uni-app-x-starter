import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { initializeProject } from '../build/scripts/init-project.mjs'

const source = path.resolve(import.meta.dirname, '..')
const script = path.join(source, 'build/scripts/init-project.mjs')
const roots: string[] = []
const config = {
  projectName: 'acme-mobile',
  appTitle: 'Acme <Mobile>',
  platforms: ['web', 'mp-weixin'],
  appid: '',
  weixinAppid: 'wx1234567890abcdef',
  baseUrl: 'https://api.acme.test',
  fileUploadMode: 'server-oss',
  storageNamespace: 'acme-mobile',
  profile: 'base'
}

function fixture(overrides = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'uni-init-'))
  roots.push(root)
  const configPath = path.join(root, 'project.json')
  writeFileSync(configPath, JSON.stringify({ ...config, ...overrides }))
  return { root, target: path.join(root, 'project'), configPath }
}

function run(configPath: string, args: string[] = []) {
  return spawnSync(process.execPath, [script, '--config', configPath, ...args], { cwd: source, encoding: 'utf8' })
}

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true })
})

describe('safe project initializer', () => {
  it('defaults to a dry run without writing a destination or modifying the source', () => {
    const { root, target, configPath } = fixture()
    const manifest = readFileSync(path.join(source, 'manifest.json'), 'utf8')
    const result = run(configPath, ['--target', target])
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('dry-run')
    expect(existsSync(target)).toBe(false)
    expect(readdirSync(root)).toEqual(['project.json'])
    expect(readFileSync(path.join(source, 'manifest.json'), 'utf8')).toBe(manifest)
  })

  it.each([
    { projectName: '../escape' },
    { platforms: ['unknown'] },
    { platforms: ['mp-weixin'], weixinAppid: '' },
    { platforms: ['app-ios'], appid: '' },
    { baseUrl: 'javascript:alert(1)' },
    { appTitle: 'Title\nVITE_AUTH_MODE=demo' },
    { storageNamespace: '../../shared' },
    { profile: 'automatic' },
    { fileUploadMode: 'automatic' }
  ])('rejects invalid configuration before creating files: %j', (override) => {
    const { target, configPath } = fixture(override)
    expect(run(configPath, ['--write', '--target', target]).status).not.toBe(0)
    expect(existsSync(target)).toBe(false)
  })

  it('requires a new explicit target and protects existing directories outside the checkout', () => {
    const { root, configPath } = fixture()
    const marker = path.join(root, 'keep.txt')
    writeFileSync(marker, 'keep')
    expect(run(configPath, ['--write']).status).not.toBe(0)
    expect(run(configPath, ['--write', '--target', root]).status).not.toBe(0)
    expect(run(configPath, ['--write', '--target', source]).status).not.toBe(0)
    expect(run(configPath, ['--write', '--target', path.join(source, 'new-project')]).status).not.toBe(0)
    expect(readFileSync(marker, 'utf8')).toBe('keep')
    expect(existsSync(path.join(source, 'new-project'))).toBe(false)
  })

  it('rejects junction aliases into the source before creating a target', () => {
    const { root, configPath } = fixture()
    const alias = path.join(root, 'alias')
    symlinkSync(source, alias, 'junction')
    expect(run(configPath, ['--write', '--target', path.join(alias, 'new-project')]).status).not.toBe(0)
    expect(existsSync(path.join(source, 'new-project'))).toBe(false)
  })

  it('excludes local secrets and output artifacts even when nested in copied source directories', () => {
    const { root } = fixture()
    const sourceRoot = path.join(root, 'source')
    mkdirSync(sourceRoot)
    for (const name of ['package.json', 'manifest.json', 'pages.config.json', 'index.html', 'pages', 'packages', 'router', 'store', 'utils'])
      cpSync(path.join(source, name), path.join(sourceRoot, name), { recursive: true })
    for (const name of ['utils/.env.local', 'utils/private.key', 'utils/account.pem', 'utils/secret.local', 'utils/credentials.json', 'utils/service-account.json', 'utils/.npmrc'])
      writeFileSync(path.join(sourceRoot, name), 'PRIVATE_SECRET')
    writeFileSync(path.join(sourceRoot, '.npmrc'), '//registry.npmjs.org/:_authToken=PRIVATE_SECRET')
    const target = path.join(root, 'project')
    initializeProject({ sourceRoot, target, config, write: true })
    for (const name of ['utils/.env.local', 'utils/private.key', 'utils/account.pem', 'utils/secret.local', 'utils/credentials.json', 'utils/service-account.json', 'utils/.npmrc'])
      expect(existsSync(path.join(target, name)), name).toBe(false)
    // .npmrc 可能含认证 token，任何层级都不复制；镜像源在 pnpm-workspace.yaml
    expect(existsSync(path.join(target, '.npmrc'))).toBe(false)
  })

  it('generates base browser smoke without depending on the demo runner selectors', () => {
    const { root } = fixture()
    const sourceRoot = path.join(root, 'source')
    mkdirSync(sourceRoot)
    for (const name of ['package.json', 'manifest.json', 'pages.config.json', 'index.html', 'pages', 'packages', 'router', 'store', 'utils'])
      cpSync(path.join(source, name), path.join(sourceRoot, name), { recursive: true })
    mkdirSync(path.join(sourceRoot, 'tests/web-smoke'), { recursive: true })
    writeFileSync(path.join(sourceRoot, 'tests/web-smoke/run.mjs'), 'throw new Error(\'Unrelated demo runner implementation with /demo/ and new selectors\')')
    const target = path.join(root, 'project')
    expect(() => initializeProject({ sourceRoot, target, config, write: true })).not.toThrow()
    const smoke = readFileSync(path.join(target, 'tests/web-smoke/run.mjs'), 'utf8')
    expect(smoke).not.toContain('Unrelated demo runner')
    expect(smoke).not.toContain('/demo/')
    const syntax = spawnSync(process.execPath, ['--check', path.join(target, 'tests/web-smoke/run.mjs')], { encoding: 'utf8' })
    expect(syntax.status, syntax.stderr).toBe(0)
    const lint = spawnSync(process.execPath, [path.join(source, 'node_modules/eslint/bin/eslint.js'), '--stdin', '--stdin-filename', 'tests/web-smoke/generated.mjs'], { cwd: source, encoding: 'utf8', input: smoke })
    expect(lint.status, lint.stdout + lint.stderr).toBe(0)
  })

  it.each([
    { appTitle: 23 },
    { platforms: 'app-ios' },
    { platforms: [null] },
    { storageNamespace: null },
    { profile: null },
    { qiniuUploadUrl: 'https://upload.qiniup.com\nVITE_AUTH_MODE=demo' }
  ])('rejects malformed typed or optional inputs without writing: %j', (override) => {
    const { target } = fixture()
    expect(() => initializeProject({ target, config: { ...config, ...override }, write: true })).toThrow()
    expect(existsSync(target)).toBe(false)
  })

  it('writes a working base shell with configured identity, clean routes, and fresh environments', () => {
    const { target, configPath } = fixture()
    const result = run(configPath, ['--write', '--target', target])
    expect(result.status, result.stderr).toBe(0)
    const read = (file: string) => readFileSync(path.join(target, file), 'utf8')
    expect(JSON.parse(read('package.json')).name).toBe('acme-mobile')
    expect(JSON.parse(read('manifest.json'))).toMatchObject({ 'name': 'Acme <Mobile>', 'appid': '', 'mp-weixin': { appid: 'wx1234567890abcdef' } })
    expect(JSON.parse(read('platformConfig.json')).targets).toEqual(['WEB', 'MP-WEIXIN'])
    expect(read('index.html')).toContain('<title>Acme &lt;Mobile&gt;</title>')
    expect(read('index.html')).toContain('src="/main"')
    for (const file of ['main.uts', 'App.uvue', 'AGENTS.md', 'CLAUDE.md', '.mcp.json', 'api/auth.ts', 'api/request.ts', 'api/upload.ts', 'pages/index/index.uvue', 'pages/me/me.uvue', 'pages/auth/login.uvue', 'docs/quality.md', 'docs/structure.md'])
      expect(existsSync(path.join(target, file))).toBe(true)
    for (const file of ['pages/index/index.uvue', 'pages/me/me.uvue', 'pages/auth/login.uvue', 'router/config.ts', 'store/modules/user.ts', 'build/scripts/page-options.mjs'])
      expect(read(file)).not.toMatch(/@\/services\/auth|packages\/demo|createDemoSession|authMode\s*[!=]==?\s*'demo'/)
    expect(read('pages/auth/login.uvue')).toContain('useUserStore().login(')
    const pages = JSON.parse(read('pages.json'))
    expect(pages.pages.map((page: { path: string }) => page.path)).toEqual(['pages/index/index', 'pages/auth/login', 'pages/me/me'])
    expect(pages.subPackages).toEqual([])
    // 删除演示分包后不得残留指向它的预下载规则
    expect(pages.preloadRule).toBeUndefined()
    expect(JSON.parse(read('pages.config.json')).preloadRule).toBeUndefined()
    // 本机 env 覆盖文件可能含私密配置，新项目同样不得提交
    expect(read('.gitignore')).toMatch(/^env\/\*\.local$/m)
    expect(existsSync(path.join(target, '.npmrc'))).toBe(false)
    for (const file of ['env/.env', 'env/.env.development', 'env/.env.test', 'env/.env.production']) {
      expect(read(file)).toContain('VITE_AUTH_MODE=real')
      expect(read(file)).toContain('VITE_SERVER_BASEURL="https://api.acme.test"')
      expect(read(file)).toContain('VITE_STORAGE_NAMESPACE="acme-mobile"')
    }
    for (const excluded of ['node_modules', 'dist', 'unpackage', '.git', '.hx-tmp', 'endpoints', 'demo', 'http', 'pages-sub', 'packages/demo', 'services/auth.ts', 'tests/demo-auth.test.ts', 'types/uni-pages.d.ts', 'docs/superpowers'])
      expect(existsSync(path.join(target, excluded))).toBe(false)
    const smoke = read('tests/web-smoke/run.mjs')
    expect(smoke).not.toContain('/demo/')
    expect(smoke).not.toContain('fill(\'admin\')')
    // Validate actual route discovery after initialization, using the existing installed generator.
    execFileSync(process.execPath, ['--input-type=module', '-e', `import { generateAll } from '@uni-helper/vite-plugin-uni-pages'; import { uniPageOptions } from './build/scripts/page-options.mjs'; await generateAll(uniPageOptions, { root: ${JSON.stringify(target)}, platform: 'web' });`], { cwd: source })
    expect(read('pages.json')).not.toContain('packages/demo')
    symlinkSync(path.join(source, 'node_modules'), path.join(target, 'node_modules'), 'junction')
    const types = spawnSync(process.execPath, [path.join(source, 'node_modules/vue-tsc/bin/vue-tsc.js'), '--noEmit', '--project', path.join(target, 'tsconfig.json')], { cwd: target, encoding: 'utf8' })
    expect(types.status, types.stdout + types.stderr).toBe(0)
    const tests = spawnSync(process.execPath, [path.join(source, 'node_modules/vitest/vitest.mjs'), 'run'], { cwd: target, encoding: 'utf8' })
    expect(tests.status, tests.stdout + tests.stderr).toBe(0)
  }, 40000)

  it('preserves literal title characters through Vite environment loading', () => {
    const appTitle = 'Acme "$HOME" # mobile'
    const { target, configPath } = fixture({ appTitle })
    expect(run(configPath, ['--write', '--target', target]).status).toBe(0)
    expect(loadEnv('development', path.join(target, 'env')).VITE_APP_TITLE).toBe(appTitle)
  })

  it('preserves demo login and routes only for the demo profile and supports explicit CLI overrides', () => {
    const { target, configPath } = fixture()
    const result = run(configPath, ['--profile', 'demo', '--project-name', 'demo-mobile', '--write', '--target', target])
    expect(result.status, result.stderr).toBe(0)
    expect(JSON.parse(readFileSync(path.join(target, 'package.json'), 'utf8')).name).toBe('demo-mobile')
    expect(existsSync(path.join(target, 'services/auth.ts'))).toBe(true)
    expect(existsSync(path.join(target, 'packages/demo/ui/index.uvue'))).toBe(true)
    expect(JSON.parse(readFileSync(path.join(target, 'pages.json'), 'utf8')).preloadRule).toEqual({ 'pages/index/index': { network: 'all', packages: ['packages/demo'] } })
    expect(readFileSync(path.join(target, 'env/.env.development'), 'utf8')).toContain('VITE_AUTH_MODE=demo')
    expect(readFileSync(path.join(target, 'env/.env.production'), 'utf8')).toContain('VITE_AUTH_MODE=real')
  })
})
