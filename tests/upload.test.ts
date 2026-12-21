import { beforeEach, describe, expect, it, vi } from 'vitest'
import { configureHttpAuth } from '../http/request'
import { importExcel, uploadFile } from '../api/upload'

const env = vi.hoisted(() => ({
  baseUrl: 'https://api.example.test',
  useProxy: false,
  fileUploadMode: 'server-oss',
  excelImportPath: '/imports/excel',
  serverUploadPath: '/files',
  qiniuTokenPath: '/files/qiniu-token',
  qiniuUploadUrl: 'https://upload.qiniup.com'
}))
vi.mock('@/utils/env', () => ({ ENV: env }))

type UploadCall = {
  url: string
  filePath: string
  name: string
  formData?: Record<string, string>
  header?: Record<string, string>
  success: (value: { statusCode: number, data: unknown }) => void
  fail: (value: { errMsg: string }) => void
}
type RequestCall = {
  url: string
  method: string
  header?: Record<string, string>
  success: (value: { statusCode: number, data: unknown }) => void
}

let uploadCall: UploadCall | undefined
let requestCall: RequestCall | undefined
let unauthorized: ReturnType<typeof vi.fn>
let showToast: ReturnType<typeof vi.fn>

beforeEach(() => {
  env.fileUploadMode = 'server-oss'
  env.excelImportPath = '/imports/excel'
  env.serverUploadPath = '/files'
  env.qiniuTokenPath = '/files/qiniu-token'
  env.qiniuUploadUrl = 'https://upload.qiniup.com'
  uploadCall = undefined
  requestCall = undefined
  unauthorized = vi.fn()
  showToast = vi.fn()
  configureHttpAuth({ accessToken: () => 'private-token', onUnauthorized: unauthorized })
  vi.stubGlobal('uni', {
    uploadFile: (options: UploadCall) => { uploadCall = options },
    request: (options: RequestCall) => { requestCall = options },
    showToast
  })
})

describe('excel import', () => {
  it('retains the session on business upload 403', async () => {
    const result = importExcel('/tmp/data.xlsx')
    uploadCall?.success({ statusCode: 200, data: '{"code":403,"data":null}' })
    await expect(result).rejects.toMatchObject({ code: 403 })
    expect(unauthorized).not.toHaveBeenCalled()
  })

  it('ignores an old business upload 401 after session replacement', async () => {
    let revision = 1
    configureHttpAuth({ accessToken: () => 'same-token', sessionVersion: () => revision, onUnauthorized: unauthorized })
    const result = importExcel('/tmp/data.xlsx')
    revision++
    uploadCall?.success({ statusCode: 200, data: '{"code":401,"data":null}' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(unauthorized).not.toHaveBeenCalled()
  })
  it('always uploads to the API and returns its report even in qiniu mode', async () => {
    env.fileUploadMode = 'qiniu'
    const result = importExcel<{ imported: number }>('/tmp/data.xlsx', { formData: { batch: '42' } })
    expect(uploadCall).toMatchObject({ url: 'https://api.example.test/imports/excel', filePath: '/tmp/data.xlsx', name: 'file', formData: { batch: '42' } })
    expect(uploadCall?.header?.Authorization).toBe('Bearer private-token')
    uploadCall?.success({ statusCode: 200, data: JSON.stringify({ code: 0, data: { imported: 3 } }) })
    await expect(result).resolves.toEqual({ imported: 3 })
    expect(requestCall).toBeUndefined()
  })

  it('preserves a successful null data result', async () => {
    const result = importExcel<null>('/tmp/data.xlsx')
    uploadCall?.success({ statusCode: 200, data: '{"code":0,"data":null}' })
    await expect(result).resolves.toBeNull()
  })

  it('rejects a success envelope missing data', async () => {
    const result = importExcel('/tmp/data.xlsx')
    uploadCall?.success({ statusCode: 200, data: '{"code":0}' })
    await expect(result).rejects.toMatchObject({ code: -1, message: '上传响应格式错误' })
  })

  it('rejects business errors without showing a toast', async () => {
    const result = importExcel('/tmp/data.xlsx')
    uploadCall?.success({ statusCode: 200, data: '{"code":422,"message":"invalid spreadsheet","data":null}' })
    await expect(result).rejects.toMatchObject({ code: 422, message: 'invalid spreadsheet' })
    expect(showToast).not.toHaveBeenCalled()
  })

  it('rejects malformed API upload responses', async () => {
    const result = importExcel('/tmp/data.xlsx')
    uploadCall?.success({ statusCode: 200, data: '<html>unexpected</html>' })
    await expect(result).rejects.toMatchObject({ code: -1, message: '上传响应格式错误' })
  })

  it('invalidates the session for an API upload 401', async () => {
    const result = importExcel('/tmp/data.xlsx')
    uploadCall?.success({ statusCode: 401, data: '<html>unauthorized</html>' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(unauthorized).toHaveBeenCalledOnce()
  })

  it('rejects missing import path before starting upload', async () => {
    env.excelImportPath = ''
    await expect(importExcel('/tmp/data.xlsx')).rejects.toMatchObject({ message: expect.stringContaining('VITE_EXCEL_IMPORT_PATH') })
    expect(uploadCall).toBeUndefined()
  })
})

describe('ordinary file upload', () => {
  it('uses the API in server-oss mode and validates the returned file', async () => {
    const result = uploadFile('/tmp/photo.png')
    expect(uploadCall?.url).toBe('https://api.example.test/files')
    expect(uploadCall?.header?.Authorization).toBe('Bearer private-token')
    uploadCall?.success({ statusCode: 200, data: '{"code":0,"data":{"key":"photos/a.png","url":"https://cdn.example.test/a.png"}}' })
    await expect(result).resolves.toEqual({ key: 'photos/a.png', url: 'https://cdn.example.test/a.png' })
  })

  it('rejects a server response with no key', async () => {
    const result = uploadFile('/tmp/photo.png')
    uploadCall?.success({ statusCode: 200, data: '{"code":0,"data":null}' })
    await expect(result).rejects.toMatchObject({ code: -1 })
  })

  it('rejects a server response with a URL that has no host', async () => {
    const result = uploadFile('/tmp/photo.png')
    uploadCall?.success({ statusCode: 200, data: '{"code":0,"data":{"key":"photos/a.png","url":"https://"}}' })
    await expect(result).rejects.toMatchObject({ code: -1 })
  })

  it('rejects an invalid mode before starting upload', async () => {
    env.fileUploadMode = 'unknown'
    await expect(uploadFile('/tmp/photo.png')).rejects.toMatchObject({ message: expect.stringContaining('VITE_FILE_UPLOAD_MODE') })
    expect(uploadCall).toBeUndefined()
    expect(requestCall).toBeUndefined()
  })

  it('rejects an API upload path containing whitespace before starting upload', async () => {
    env.serverUploadPath = '/files upload'
    await expect(uploadFile('/tmp/photo.png')).rejects.toMatchObject({ code: -1 })
    expect(uploadCall).toBeUndefined()
  })

  it('gets a short-lived credential then sends token and key without bearer to Qiniu', async () => {
    env.fileUploadMode = 'qiniu'
    const result = uploadFile('/tmp/photo.png', { formData: { category: 'avatars' } })
    expect(requestCall).toMatchObject({ url: 'https://api.example.test/files/qiniu-token', method: 'POST' })
    expect(requestCall?.header?.Authorization).toBe('Bearer private-token')
    requestCall?.success({ statusCode: 200, data: { code: 0, data: { token: 'short-token', key: 'photos/a.png' } } })
    await vi.waitFor(() => expect(uploadCall).toBeDefined())
    expect(uploadCall).toMatchObject({ url: 'https://upload.qiniup.com', formData: { category: 'avatars', token: 'short-token', key: 'photos/a.png' } })
    expect(uploadCall?.header?.Authorization).toBeUndefined()
    uploadCall?.success({ statusCode: 200, data: '{"key":"photos/a.png"}' })
    await expect(result).resolves.toEqual({ key: 'photos/a.png' })
  })

  it('rejects invalid credentials before Qiniu upload', async () => {
    env.fileUploadMode = 'qiniu'
    const result = uploadFile('/tmp/photo.png')
    requestCall?.success({ statusCode: 200, data: { code: 0, data: { token: '', key: 'photos/a.png' } } })
    await expect(result).rejects.toMatchObject({ code: -1 })
    expect(uploadCall).toBeUndefined()
  })

  it('rejects a Qiniu key different from the backend-issued key', async () => {
    env.fileUploadMode = 'qiniu'
    const result = uploadFile('/tmp/photo.png')
    requestCall?.success({ statusCode: 200, data: { code: 0, data: { token: 'short-token', key: 'photos/a.png' } } })
    await vi.waitFor(() => expect(uploadCall).toBeDefined())
    uploadCall?.success({ statusCode: 200, data: '{"key":"photos/other.png"}' })
    await expect(result).rejects.toMatchObject({ code: -1 })
  })

  it('does not expose an unverified URL from the Qiniu upload response', async () => {
    env.fileUploadMode = 'qiniu'
    const result = uploadFile('/tmp/photo.png')
    requestCall?.success({ statusCode: 200, data: { code: 0, data: { token: 'short-token', key: 'photos/a.png' } } })
    await vi.waitFor(() => expect(uploadCall).toBeDefined())
    uploadCall?.success({ statusCode: 200, data: '{"key":"photos/a.png","url":"https://unverified.example.test/a.png"}' })
    await expect(result).resolves.toEqual({ key: 'photos/a.png' })
  })

  it('rejects Qiniu provider failures without logging out', async () => {
    env.fileUploadMode = 'qiniu'
    const result = uploadFile('/tmp/photo.png')
    requestCall?.success({ statusCode: 200, data: { code: 0, data: { token: 'short-token', key: 'photos/a.png' } } })
    await vi.waitFor(() => expect(uploadCall).toBeDefined())
    uploadCall?.success({ statusCode: 401, data: '{"error":"expired upload token"}' })
    await expect(result).rejects.toMatchObject({ code: 401 })
    expect(unauthorized).not.toHaveBeenCalled()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('rejects non-HTTPS Qiniu hosts before requesting a credential', async () => {
    env.fileUploadMode = 'qiniu'
    env.qiniuUploadUrl = 'http://upload.qiniup.com'
    await expect(uploadFile('/tmp/photo.png')).rejects.toMatchObject({ code: -1 })
    expect(requestCall).toBeUndefined()
  })

  it('keeps an uppercase HTTPS Qiniu host absolute and bearer-free', async () => {
    env.fileUploadMode = 'qiniu'
    env.qiniuUploadUrl = 'HTTPS://upload.qiniup.com'
    const result = uploadFile('/tmp/photo.png')
    requestCall?.success({ statusCode: 200, data: { code: 0, data: { token: 'short-token', key: 'photos/a.png' } } })
    await vi.waitFor(() => expect(uploadCall).toBeDefined())
    expect(uploadCall?.url).toBe('HTTPS://upload.qiniup.com')
    expect(uploadCall?.header?.Authorization).toBeUndefined()
    uploadCall?.success({ statusCode: 200, data: '{"key":"photos/a.png"}' })
    await expect(result).resolves.toEqual({ key: 'photos/a.png' })
  })
})
