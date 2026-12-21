import { createRequire } from 'node:module'
import path from 'node:path'
import process from 'node:process'
import { stripVTControlCharacters } from 'node:util'

const require = createRequire(import.meta.url)

async function run() {
  process.env.UNI_INPUT_DIR = process.cwd()
  process.env.UNI_UTS_PLATFORM = 'web'
  const { uts2js } = require('@dcloudio/uni-uts-v1/dist/tsc')
  const diagnostics = []
  const plugins = uts2js({
    inputDir: process.cwd(),
    platform: 'web',
    check: true,
    verbosity: 1,
    abortOnError: false,
    modules: { uniCliShared: require('@dcloudio/uni-cli-shared') }
  })
  const context = {
    meta: { rollupVersion: '4.0.0' },
    warn: message => diagnostics.push(String(message)),
    error: message => diagnostics.push(String(message)),
    info() {},
    getCombinedSourcemap: () => ({ version: 3, sources: [], names: [], mappings: '' })
  }
  const plugin = plugins[0]
  await plugin.options.call(context, {})
  await plugin.buildStart.call(context, {})
  const source = process.argv.includes('--invalid')
    ? 'import { missingScaffoldHelper } from \'vue\'; export const x = missingScaffoldHelper();'
    : 'import { createApp, createSSRApp, createVueApp, mergeModels, useCssVars } from \'vue\'; import { resolveEasycom } from \'@dcloudio/uni-app\'; export const app = createVueApp({}); createApp({}); createSSRApp({}); useCssVars(() => ({ color: \'red\' })); export const model = mergeModels([\'a\'], [\'b\']); export const component = resolveEasycom(\'rice-input\', {});'
  const result = await plugin.transform.call(context, source, path.resolve('uni_modules/rice-ui/components/rice-input/rice-input.uvue?vue&type=script&setup=true&lang.uts'))
  const messages = stripVTControlCharacters(diagnostics.join('\n'))
  if (!result?.code || /error\s+TS\d+/.test(messages)) {
    console.error(messages || 'UTS produced no code')
    process.exitCode = 1
  }
  else {
    console.log('UTS Web helper compilation passed')
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
