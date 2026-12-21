import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = path.resolve(import.meta.dirname, '..')
const pages = JSON.parse(fs.readFileSync(path.join(root, 'pages.config.json'), 'utf8'))
const theme = JSON.parse(fs.readFileSync(path.join(root, 'theme.json'), 'utf8'))

describe('theme configuration', () => {
  it('defines both light and dark values for every page theme reference', () => {
    const values = [
      ...Object.values(pages.globalStyle),
      ...Object.values(pages.tabBar)
    ].filter((value): value is string => typeof value === 'string' && value.startsWith('@'))
    for (const value of values) {
      const key = value.slice(1)
      expect(theme.light[key], `light.${key}`).toBeDefined()
      expect(theme.dark[key], `dark.${key}`).toBeDefined()
    }
  })

  it('sets native page content background before the first render', () => {
    expect(pages.globalStyle.backgroundColorContent).toBe('@backgroundColorContent')
    expect(theme.light.backgroundColorContent).toBe('#f7f8fa')
    expect(theme.dark.backgroundColorContent).toBe('#141618')
  })
})
