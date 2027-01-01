import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { createTranslations, loadModules, moduleList } from '@/app/load-modules'
import { registries, service } from '@/core'

const SRC = resolve(import.meta.dirname, '../src')
const slashes = (path: string) => path.replaceAll('\\', '/')
const files = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name)
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : []
  })
/** `geometry`, or `features/room-list`. */
const owner = (path: string) => {
  const parts = slashes(path).split('/')
  return parts.slice(0, parts[0] === 'features' ? 2 : 1).join('/')
}

describe('modules', () => {
  beforeAll(loadModules)

  it('are named after their folder', () => {
    for (const { folder, module } of moduleList) expect(`${module.name}`).toBe(folder)
  })

  it('exist for every folder in the plan', () => {
    const planned =
      'geometry editor2d viewer3d lighting storage plan-import detect models materials catalogue kitchen placement ui'
    expect(moduleList.map(({ folder }) => folder)).toEqual(
      expect.arrayContaining(planned.split(' ')),
    )
  })

  it('provide every service', () => {
    for (const name of [
      'geometry',
      'placement',
      'catalogue',
      'materials',
      'storage',
      'models',
      'planImport',
      'detect',
      'kitchen',
      'viewer',
      'ui',
    ] as const) {
      expect(service(name)).toBeDefined()
    }
  })

  it('have a text for every label', () => {
    const { i18n } = createTranslations()
    const { tools, panels, actions, itemTypes, materials } = registries
    const labels = [tools, panels, actions, itemTypes, materials].flatMap((registry) =>
      registry.list().map(({ label }) => label),
    )
    for (const type of itemTypes.list()) labels.push(...type.parts.map(({ label }) => label))
    expect(labels.filter((label) => !i18n.exists(label))).toEqual([])
  })
})

describe('imports', () => {
  it('reach other modules only through contracts, core and ui/controls', () => {
    const problems: string[] = []
    for (const file of files(SRC)) {
      const from = owner(relative(SRC, file))
      if (from === 'app' || file.includes('.test.')) continue
      for (const [, path = ''] of readFileSync(file, 'utf8').matchAll(
        /(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g,
      )) {
        if (path.endsWith('.svg')) continue
        if (path === '@fixtures') problems.push(`${from} -> fixtures`)
        const target = path.startsWith('@/')
          ? path.slice(2)
          : path.startsWith('.')
            ? slashes(relative(SRC, resolve(dirname(file), path)))
            : undefined
        if (target === undefined) continue
        const to = owner(target)
        const shared =
          to === 'contracts' ||
          (from !== 'contracts' && (to === 'core' || target === 'ui/controls')) ||
          to === from
        const allowed = from === 'core' ? to === 'core' || to === 'contracts' : shared
        if (!allowed) problems.push(`${slashes(relative(SRC, file))} imports ${path}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('keep the whole source in known folders', () => {
    for (const folder of readdirSync(SRC)) {
      if (['contracts', 'core', 'app', 'features'].includes(folder)) continue
      expect(existsSync(join(SRC, folder, 'module.ts'))).toBe(true)
    }
  })
})
