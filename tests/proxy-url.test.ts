import { describe, expect, it, vi } from 'vitest'
import { resolveUrl } from '../api/request'
import { H5_PROXY_PREFIX } from '../api/proxy'

vi.mock('@/utils/env', () => ({ ENV: { baseUrl: 'https://api.example.test/', useProxy: true } }))

// vitest 不执行条件编译，等价于 WEB 端行为；小程序/App 端编译时 #ifdef WEB 块被移除
describe('resolveUrl with VITE_H5_USE_PROXY=true', () => {
  it('sends business paths to the same-origin proxy prefix', () => {
    expect(resolveUrl('/user/info')).toBe(`${H5_PROXY_PREFIX}/user/info`)
    expect(resolveUrl('user/info')).toBe(`${H5_PROXY_PREFIX}/user/info`)
  })

  it('leaves absolute third-party URLs untouched', () => {
    expect(resolveUrl('https://upload.qiniup.com')).toBe('https://upload.qiniup.com')
  })
})
