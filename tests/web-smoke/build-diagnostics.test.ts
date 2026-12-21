import { describe, expect, it } from 'vitest'
import { validateBuildDiagnostics } from '../../build/scripts/check-build.mjs'

describe('compiler diagnostic gate', () => {
  it('rejects compiler errors even when the compiler reports successful completion', () => {
    expect(validateBuildDiagnostics('error: Module @dcloudio/uni-app has no exported member resolveEasycom\nDONE Build complete.'))
      .toEqual(expect.arrayContaining([expect.stringContaining('resolveEasycom')]))
    expect(validateBuildDiagnostics('\u001B[31merror TS2305: missing UTSJSONObject\u001B[0m\nBuild complete.')).not.toEqual([])
  })

  it('accepts warnings and success output without misreading source text', () => {
    expect(validateBuildDiagnostics('warning: vue has no createVueApp\n22 | console.error(error)\nDONE Build complete.')).toEqual([])
  })

  it('rejects plugin errors and uncaught runtime exceptions', () => {
    expect(validateBuildDiagnostics('[plugin:uni:uts] error: Type mismatch')).not.toEqual([])
    expect(validateBuildDiagnostics('TypeError: compiler failed')).not.toEqual([])
  })

  it('rejects real UTS plugin diagnostics with a zero width prefix and inline TypeScript error', () => {
    expect(validateBuildDiagnostics('\u200B[plugin:uts] pages/me/me.uvue?vue&type=script&lang.uts:1:194 - error TS2305: Module @dcloudio/uni-app has no exported member resolveEasycom'))
      .toEqual(expect.arrayContaining([expect.stringContaining('TS2305')]))
    expect(validateBuildDiagnostics('\u200B[plugin:uts] pages/me/me.uvue:1:194 - warning TS2305: missing createVueApp')).toEqual([])
  })
})
