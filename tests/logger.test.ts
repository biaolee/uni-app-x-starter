import { afterEach, expect, it, vi } from 'vitest'
import { configureLogger, installGlobalLogging, logger } from '../utils/logger'

afterEach(() => configureLogger())

it('redacts quoted credentials in arbitrary exception text', () => {
  const records: unknown[] = []
  configureLogger(record => records.push(record))
  logger.error('app.error', new Error('{"password":"private123","token":"private456","Authorization":"Bearer abc"}'))
  logger.error('app.error', new Error('password=\'quoted secret\' access_token=plain'))
  logger.error('app.error', new Error('Authorization: Bearer bearer-secret'))
  const text = JSON.stringify(records)
  for (const secret of ['private123', 'private456', 'abc', 'quoted secret', 'plain', 'bearer-secret'])
    expect(text).not.toContain(secret)
})

it('redacts nested credentials, URL queries and bearer strings', () => {
  const records: unknown[] = []
  configureLogger(record => records.push(record))
  logger.error('request', {
    password: 'supersecret',
    nested: [{ Authorization: 'Bearer private', qiniuToken: 'upload-secret' }],
    url: 'https://user:pass@example.test/items?token=leak&search=personal',
    error: new Error('Bearer abc123 token=another')
  })
  const text = JSON.stringify(records)
  for (const secret of ['supersecret', 'private', 'upload-secret', 'user:pass', 'leak', 'personal', 'abc123', 'another'])
    expect(text).not.toContain(secret)
  expect(text).toContain('/items')
})

it('normalizes cyclic data and swallows failing adapters', () => {
  const value: Record<string, unknown> = {}
  value.self = value
  const records: unknown[] = []
  configureLogger(record => records.push(record))
  expect(() => logger.error('cyclic', value)).not.toThrow()
  expect(() => JSON.stringify(records)).not.toThrow()
  configureLogger(() => {
    throw new Error('adapter down')
  })
  expect(() => logger.error('business', new Error('failure'))).not.toThrow()
})

it('installs global hooks once and safely collects runtime errors', () => {
  const records: unknown[] = []
  configureLogger(record => records.push(record))
  let callback!: (value: unknown) => void
  const onUnhandledRejection = vi.fn((fn) => {
    callback = fn
  })
  vi.stubGlobal('uni', { onUnhandledRejection })
  const app: Parameters<typeof installGlobalLogging>[0] = { config: {} }
  installGlobalLogging(app)
  installGlobalLogging(app)
  callback({ reason: new Error('password=secret') })
  app.config.errorHandler?.(new Error('token=private'), null, 'render')
  expect(onUnhandledRejection).toHaveBeenCalledOnce()
  expect(records).toHaveLength(2)
  expect(JSON.stringify(records)).not.toContain('private')
  expect(JSON.stringify(records)).not.toContain('secret')
})
