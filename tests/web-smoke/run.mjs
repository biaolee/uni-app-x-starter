#!/usr/bin/env node
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import ts from 'typescript'

// Run after `pnpm build:h5:test`. SMOKE_BASE_URL can target an already running demo build.
const root = path.resolve(import.meta.dirname, '../..')
const artifactRoot = path.join(root, 'dist/build/h5')
const output = path.join(root, 'test-results/web-smoke')
const errors = []
const visited = []
async function main() {
  let browser
  let server
  let page

  try {
    const { chromium } = await import('playwright')
    let baseUrl = process.env.SMOKE_BASE_URL
    if (!baseUrl) {
      await fs.access(path.join(artifactRoot, 'index.html'))
      server = http.createServer(async (request, response) => {
        try {
          const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
          if (pathname === '/favicon.ico') {
            response.writeHead(204).end()
            return
          }
          const file = path.resolve(artifactRoot, `.${pathname === '/' ? '/index.html' : pathname}`)
          if (!file.startsWith(`${artifactRoot}${path.sep}`)) {
            response.writeHead(403).end()
            return
          }
          const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' }
          response.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
          response.end(await fs.readFile(file))
        }
        catch {
          response.writeHead(404).end()
        }
      })
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
      baseUrl = `http://127.0.0.1:${server.address().port}`
    }
    browser = await chromium.launch({ headless: true, channel: 'chromium' })
    page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`))
    page.on('console', (message) => {
      if (message.type() === 'error')
        errors.push(`console: ${message.text()}`)
    })
    page.on('response', (response) => {
      if (response.status() >= 400)
        errors.push(`HTTP ${response.status()}: ${response.url()}`)
    })
    page.on('requestfailed', request => errors.push(`request failed: ${request.url()} ${request.failure()?.errorText}`))
    const pages = ts.parseConfigFileTextToJson('pages.json', await fs.readFile(path.join(root, 'pages.json'), 'utf8')).config
    const routes = [
      ...pages.pages.map(item => `/${item.path}`),
      ...pages.subPackages.flatMap(group => group.pages.map(item => `/${group.root}/${item.path}`))
    ]
    for (const route of routes) {
      await page.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' })
      await page.locator('.app-layout').waitFor({ state: 'visible' })
      assert.equal(new URL(page.url()).hash.split('?')[0], `#${route}`, `route did not render: ${route}`)
      const content = await page.locator('.app-layout').textContent()
      assert.ok(content?.trim().length > 0, `empty page: ${route}`)
      if (route === '/packages/demo/paging/index')
        await page.getByText('文章标题 #1', { exact: true }).waitFor({ state: 'visible' })
      if (route === '/packages/demo/ui/index') {
        const input = page.locator('.wd-input input')
        await input.fill('smoke')
        assert.equal(await input.inputValue(), 'smoke')
        const toggle = page.locator('.wd-switch')
        const before = await toggle.getAttribute('class')
        await toggle.click()
        assert.notEqual(await toggle.getAttribute('class'), before, 'demo switch did not change')
      }
      visited.push(route)
    }

    await page.goto(`${baseUrl}/#/pages/index/index`, { waitUntil: 'networkidle' })
    await page.locator('uni-tabbar').getByText('我的', { exact: true }).click()
    await page.waitForURL(/#\/pages\/me\/me$/)
    // wd-button 内含可见文本与原生 button 两层同名文本，按组件根节点定位
    await page.locator('.wd-button').filter({ hasText: '去登录' }).click()
    assert.equal(await page.locator('.wd-input input').nth(0).inputValue(), 'admin', 'smoke requires the demo test build')
    assert.equal(await page.locator('.wd-input input').nth(1).inputValue(), '123456')
    await page.locator('.wd-button').filter({ hasText: '登 录' }).click()
    await page.waitForURL(/#\/(?:pages\/index\/index)?$/, { timeout: 10000 })
    await page.getByText('uni-app x 企业级脚手架', { exact: true }).waitFor({ state: 'visible' })
    await page.locator('uni-tabbar').getByText('我的', { exact: true }).click()
    await page.getByText('admin', { exact: true }).waitFor({ state: 'visible' })
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByText('admin', { exact: true }).waitFor({ state: 'visible' })
    await page.locator('uni-tabbar').getByText('首页', { exact: true }).click()
    await page.waitForURL(/#\/(?:pages\/index\/index)?$/)
    await page.getByText('uni-app x 企业级脚手架', { exact: true }).waitFor({ state: 'visible' })
    assert.deepEqual(errors, [], 'browser errors detected')
    console.log(`[smoke] ${visited.length} scaffold pages, UI input/switch, tabs, demo login and persistence passed`)
  }
  catch (error) {
    errors.push(error.stack || String(error))
    console.error(`[smoke] ${error.message}`)
    process.exitCode = 1
  }
  finally {
    await fs.mkdir(output, { recursive: true })
    if (page)
      await page.screenshot({ path: path.join(output, 'last-page.png'), fullPage: true }).catch(() => {})
    await fs.writeFile(path.join(output, 'report.json'), JSON.stringify({ visited, errors }, null, 2))
    await browser?.close()
    if (server)
      await new Promise(resolve => server.close(resolve))
  }
}

main().catch((error) => {
  console.error(`[smoke] ${error.message}`)
  process.exitCode = 1
})
