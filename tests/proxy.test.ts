import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ConfigEnv, ProxyOptions, UserConfig } from 'vite'
import viteConfig from '../vite.config'
import { H5_PROXY_PREFIX } from '../api/proxy'

const root = path.resolve(__dirname, '..')

function devProxy(): Record<string, string | ProxyOptions> {
  const config = (viteConfig as (env: ConfigEnv) => UserConfig)({ command: 'serve', mode: 'development' })
  return config.server?.proxy ?? {}
}

describe('same-origin H5 proxy', () => {
  it('uses a prefix that cannot shadow source modules served from root directories', () => {
    const rootDirectories = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => `/${entry.name}`)
    expect(H5_PROXY_PREFIX).toMatch(/^\/[\w-]+$/)
    expect(rootDirectories).toContain('/api')
    expect(rootDirectories).not.toContain(H5_PROXY_PREFIX)
  })

  it('forwards only the proxy prefix in development and strips it like nginx', () => {
    const proxy = devProxy()
    expect(Object.keys(proxy)).toEqual([`${H5_PROXY_PREFIX}/`])
    const options = proxy[`${H5_PROXY_PREFIX}/`]
    if (typeof options !== 'object')
      throw new Error('proxy options must be an object')
    expect(options.bypass).toBeUndefined()
    expect(options.rewrite?.(`${H5_PROXY_PREFIX}/auth/login?next=%2Fme`)).toBe('/auth/login?next=%2Fme')
  })

  it('keeps the nginx template on the same prefix with a runtime-resolved upstream', () => {
    const template = readFileSync(path.join(root, 'build/deploy/nginx.conf.template'), 'utf8')
    expect(template).toContain(`"~^${H5_PROXY_PREFIX}(?<api_rest>/.*)$"`)
    expect(template).toContain(`location ${H5_PROXY_PREFIX}/ {`)
    expect(template).toMatch(/resolver\s+\$\{NGINX_LOCAL_RESOLVERS\}/)
    expect(template).toMatch(/proxy_pass\s+\$\{API_UPSTREAM\}\$api_request_path;/)
    expect(template).not.toMatch(/location \/api\//)
  })

  it('ships the template where the official nginx image renders it', () => {
    const dockerfile = readFileSync(path.join(root, 'build/deploy/Dockerfile'), 'utf8')
    expect(dockerfile).toContain('COPY build/deploy/nginx.conf.template /etc/nginx/templates/default.conf.template')
    expect(dockerfile).toMatch(/NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1/)
    expect(dockerfile).toMatch(/API_UPSTREAM=/)
  })
})
