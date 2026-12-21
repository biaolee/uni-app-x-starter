import { describe, expect, it } from 'vitest'
import { validateReleaseConfig, validateUploadConfig } from '../build/scripts/release-config.mjs'
import { validateArtifact } from '../build/scripts/check-artifact.mjs'

const valid = {
  VITE_FILE_UPLOAD_MODE: 'server-oss',
  VITE_EXCEL_IMPORT_PATH: '/imports/excel',
  VITE_SERVER_UPLOAD_PATH: '/files/upload',
  VITE_QINIU_TOKEN_PATH: '',
  VITE_QINIU_UPLOAD_URL: ''
}

describe('release upload configuration', () => {
  it('accepts server OSS with API-relative upload paths', () => {
    expect(validateUploadConfig(valid)).toEqual([])
  })

  it('requires Excel import configuration regardless of ordinary upload mode', () => {
    expect(validateUploadConfig({ ...valid, VITE_EXCEL_IMPORT_PATH: '' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_EXCEL_IMPORT_PATH')]))
  })

  it('rejects an invalid ordinary upload mode', () => {
    expect(validateUploadConfig({ ...valid, VITE_FILE_UPLOAD_MODE: 'automatic' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_FILE_UPLOAD_MODE')]))
  })

  it('rejects absolute API upload paths', () => {
    expect(validateUploadConfig({ ...valid, VITE_SERVER_UPLOAD_PATH: 'https://outside.example/upload' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_SERVER_UPLOAD_PATH')]))
  })

  it('accepts Qiniu with a real HTTPS host and credential API path', () => {
    expect(validateUploadConfig({
      ...valid,
      VITE_FILE_UPLOAD_MODE: 'qiniu',
      VITE_QINIU_TOKEN_PATH: '/files/qiniu-token',
      VITE_QINIU_UPLOAD_URL: 'https://upload.qiniup.com'
    })).toEqual([])
  })

  it('rejects placeholder and non-HTTPS Qiniu hosts', () => {
    const config = { ...valid, VITE_FILE_UPLOAD_MODE: 'qiniu', VITE_QINIU_TOKEN_PATH: '/files/qiniu-token' }
    expect(validateUploadConfig({ ...config, VITE_QINIU_UPLOAD_URL: 'http://upload.qiniup.com' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_QINIU_UPLOAD_URL')]))
    expect(validateUploadConfig({ ...config, VITE_QINIU_UPLOAD_URL: 'https://upload.example.com' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_QINIU_UPLOAD_URL')]))
    expect(validateUploadConfig({ ...config, VITE_QINIU_UPLOAD_URL: 'https://127.0.0.1' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_QINIU_UPLOAD_URL')]))
  })
})

describe('target release configuration', () => {
  const env = { ...valid, VITE_AUTH_MODE: 'real', VITE_SERVER_BASEURL: 'https://api.acme.cn' }

  it('allows Web without native or Weixin application IDs', () => {
    expect(validateReleaseConfig('web', {}, env)).toEqual([])
    expect(validateReleaseConfig('h5', {}, env)).toEqual([])
  })

  it('requires the Weixin ID only for Weixin releases', () => {
    expect(validateReleaseConfig('mp-weixin', { appid: '__UNI__123' }, env))
      .toEqual(expect.arrayContaining([expect.stringContaining('mp-weixin.appid')]))
    expect(validateReleaseConfig('mp-weixin', { 'mp-weixin': { appid: 'wx1234567890abcdef' } }, env)).toEqual([])
  })

  it('requires a DCloud ID for each native target', () => {
    for (const target of ['app-android', 'app-ios', 'app-harmony']) {
      expect(validateReleaseConfig(target, {}, env)).toEqual(expect.arrayContaining([expect.stringContaining('appid')]))
      expect(validateReleaseConfig(target, { appid: '__UNI__123' }, env)).toEqual([])
    }
  })

  it('rejects placeholder IDs and unsafe API endpoints', () => {
    expect(validateReleaseConfig('mp-weixin', { 'mp-weixin': { appid: 'your-appid' } }, env)).not.toEqual([])
    for (const url of ['https://localhost/api', 'https://127.0.0.1/api', 'https://u:p@api.acme.cn', 'https://api.example.com', 'http://api.acme.cn']) {
      expect(validateReleaseConfig('web', {}, { ...env, VITE_SERVER_BASEURL: url }))
        .toEqual(expect.arrayContaining([expect.stringContaining('VITE_SERVER_BASEURL')]))
    }
  })

  it('rejects unsupported targets and demo authentication', () => {
    expect(validateReleaseConfig('mp-other', {}, env)).not.toEqual([])
    expect(validateReleaseConfig('web', {}, { ...env, VITE_AUTH_MODE: 'demo' }))
      .toEqual(expect.arrayContaining([expect.stringContaining('VITE_AUTH_MODE')]))
  })

  it('rejects API base URL query and fragment components that corrupt appended paths', () => {
    for (const url of ['https://api.acme.cn?debug=yes', 'https://api.acme.cn/#debug']) {
      expect(validateReleaseConfig('web', {}, { ...env, VITE_SERVER_BASEURL: url }))
        .toEqual(expect.arrayContaining([expect.stringContaining('VITE_SERVER_BASEURL')]))
    }
  })
})

describe('release artifacts', () => {
  it('rejects empty artifacts and accepts the actual Web entry for either alias', () => {
    expect(validateArtifact('web', [])).not.toEqual([])
    expect(validateArtifact('h5', [{ path: 'index.html', content: '<html></html>' }])).toEqual([])
    expect(validateArtifact('web', [{ path: 'index.html', content: '<html></html>' }])).toEqual([])
  })

  it('rejects demo authentication in nested executable assets', () => {
    expect(validateArtifact('web', [{ path: 'index.html', content: '' }, { path: 'assets/login.js', content: 'token="demo-token-123"' }]))
      .toEqual(expect.arrayContaining([expect.stringContaining('assets/login.js')]))
    expect(validateArtifact('mp-weixin', [
      { path: 'app.json', content: JSON.stringify({ pages: ['pages/index/index'] }) },
      { path: 'pages/index/index.js', content: '' },
      { path: 'pages/index/index.wxml', content: '' }
    ])).toEqual([])
  })

  it('requires usable Weixin main and subpackage registration with built page files', () => {
    const files = [
      { path: 'app.json', content: JSON.stringify({ pages: ['pages/index/index'], subPackages: [{ root: 'pages-sub', pages: ['pages/auth/login'] }], tabBar: { list: [{ pagePath: 'pages/index/index' }] } }) },
      { path: 'pages/index/index.js', content: '' },
      { path: 'pages/index/index.wxml', content: '' },
      { path: 'pages-sub/pages/auth/login.js', content: '' },
      { path: 'pages-sub/pages/auth/login.wxml', content: '' }
    ]
    expect(validateArtifact('mp-weixin', files)).toEqual([])
    expect(validateArtifact('mp-weixin', files.filter(file => !file.path.endsWith('login.wxml'))))
      .toEqual(expect.arrayContaining([expect.stringContaining('pages-sub/pages/auth/login.wxml')]))
    expect(validateArtifact('mp-weixin', [{ path: 'app.json', content: '{}' }])).not.toEqual([])
    expect(validateArtifact('mp-weixin', [{ path: 'app.json', content: 'invalid' }])).not.toEqual([])
  })

  it('rejects Weixin tabs that are absent or registered inside a subpackage', () => {
    const app = { pages: ['pages/index/index'], subPackages: [{ root: 'pages-sub', pages: ['pages/auth/login'] }], tabBar: { list: [{ pagePath: 'pages-sub/pages/auth/login' }] } }
    expect(validateArtifact('mp-weixin', [{ path: 'app.json', content: JSON.stringify(app) }]))
      .toEqual(expect.arrayContaining([expect.stringContaining('tabBar')]))
    app.tabBar.list[0].pagePath = 'pages/missing/missing'
    expect(validateArtifact('mp-weixin', [{ path: 'app.json', content: JSON.stringify(app) }]))
      .toEqual(expect.arrayContaining([expect.stringContaining('tabBar')]))
  })
})
