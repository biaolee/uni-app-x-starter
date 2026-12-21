const patchedPackages = ['@dcloudio/uni-cli-shared', '@dcloudio/uni-h5-vue', '@dcloudio/uni-uts-v1', '@uni-helper/vite-plugin-uni-pages']

/** DCloud npm 版本与 HBuilderX 版本一一对应：3.0.0-50309xxxxxxxxxx → 5.39（主版本 5、次版本 03、修订 09）。 */
export function hbuilderxVersionOf(dcloudVersion) {
  const match = /^3\.0\.0-(\d)(\d{2})(\d{2})\d{8,}$/.exec(dcloudVersion || '')
  return match ? `${Number(match[1])}.${Number(match[2])}${Number(match[3])}` : null
}

/** package.json 锁定的 DCloud 编译器对应的 HBuilderX 版本。 */
export function requiredHBuilderXVersion(packageJson) {
  return hbuilderxVersionOf(packageJson?.dependencies?.['@dcloudio/vite-plugin-uni'])
}

/** HBuilderX `cli ver` 输出是否为指定版本（5.39 匹配 5.39 / 5.39.x，不匹配 5.390）。 */
export function matchesHBuilderXVersion(output, version) {
  return !!version && new RegExp(`\\b${version.replace('.', '\\.')}(?:\\.|\\b)`).test(output || '')
}

function versionParts(value) {
  const match = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(value || '')
  return match ? match.slice(1).map(part => Number(part || 0)) : null
}

function satisfies(version, range) {
  const actual = versionParts(version)
  if (!actual || typeof range !== 'string')
    return false
  return range.trim().split(/\s+/).every((clause) => {
    const match = /^(>=|<=|[><=])?(\d+(?:\.\d+){0,2})$/.exec(clause)
    if (!match)
      return false
    const wanted = versionParts(match[2])
    const index = actual.findIndex((part, i) => part !== wanted[i])
    const delta = index < 0 ? 0 : actual[index] - wanted[index]
    return { '>=': delta >= 0, '<=': delta <= 0, '>': delta > 0, '<': delta < 0, '=': delta === 0 }[match[1] || '=']
  })
}

/**
 * @param {{ packageJson: any, workspace: any, nodeVersion: string, pnpmVersion: string, patchFiles: string[], installedVersions?: Record<string, string>, hbuilderxVersion?: string, utsTypesVersion?: string }} config
 *   utsTypesVersion：已安装 @dcloudio/uni-uts-v1 依赖的 @dcloudio/uni-app-x 版本
 */
export function validateToolchain({ packageJson, workspace, nodeVersion, pnpmVersion, patchFiles, installedVersions = {}, hbuilderxVersion, utsTypesVersion }) {
  const errors = []
  const dependencies = { ...packageJson.dependencies, ...packageJson.devDependencies }
  for (const [name, version, range] of [
    ['Node', nodeVersion, packageJson.engines?.node],
    ['pnpm', pnpmVersion, packageJson.engines?.pnpm]
  ]) {
    if (range && !satisfies(version, range))
      errors.push(`${name} ${version || 'unavailable'} does not satisfy configured ${range}`)
  }
  const manager = /^pnpm@([^+]+)/.exec(packageJson.packageManager || '')
  if (manager && manager[1] !== pnpmVersion)
    errors.push(`pnpm ${pnpmVersion || 'unavailable'} differs from packageManager ${manager[1]}`)

  // @dcloudio/uni-app-x 是独立发版的类型包，不随编译器版本号，单独与 uni-uts-v1 的依赖对齐
  const dcloud = Object.entries(dependencies).filter(([name]) => name !== '@dcloudio/uni-app-x' && /^@dcloudio\/(?:uni-|vite-plugin-uni)/.test(name))
  if (new Set(dcloud.map(([, version]) => version)).size > 1)
    errors.push('DCloud compiler/runtime package versions must be aligned')
  if (dcloud.some(([, version]) => !/^3\.0\.0-\d+$/.test(version)))
    errors.push('DCloud compiler/runtime versions must pin an exact matching release')
  const utsTypes = dependencies['@dcloudio/uni-app-x']
  if (utsTypes && utsTypesVersion !== undefined && utsTypes !== utsTypesVersion)
    errors.push(`@dcloudio/uni-app-x ${utsTypes} differs from ${utsTypesVersion || 'unavailable'} required by @dcloudio/uni-uts-v1`)
  for (const [name, version] of Object.entries(workspace.overrides || {})) {
    if (name.startsWith('@vue/') && version !== dependencies.vue)
      errors.push(`Vue override ${name}@${version} differs from vue@${dependencies.vue}`)
  }
  for (const name of patchedPackages) {
    if (dependencies[name] && !workspace.patchedDependencies?.[`${name}@${dependencies[name]}`])
      errors.push(`required patch declaration missing for ${name}@${dependencies[name]}`)
  }
  for (const [name, file] of Object.entries(workspace.patchedDependencies || {})) {
    if (!patchFiles.includes(file))
      errors.push(`patch file missing for ${name}: ${file}`)
  }
  for (const [name, installed] of Object.entries(installedVersions)) {
    const configured = dependencies[name] || workspace.overrides?.[name]
    if (configured && installed !== configured)
      errors.push(`installed ${name}@${installed || 'missing'} differs from configured ${configured}`)
  }
  const required = requiredHBuilderXVersion(packageJson)
  if (!required)
    errors.push('cannot derive the HBuilderX version from @dcloudio/vite-plugin-uni')
  else if (hbuilderxVersion !== undefined && !matchesHBuilderXVersion(hbuilderxVersion, required))
    errors.push(`HBuilderX CLI must be ${required}; got ${hbuilderxVersion || 'unavailable'}`)
  return errors
}
