import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')
const accent = /--color-accent: (#[0-9a-f]{6})/.exec(read('src/app/styles.css'))?.[1]

/** Classes such as `bg-[#dc5327]`, `text-black/60` or `bg-teal-800`. */
const OWN_COLOUR =
  /\b(?:bg|text|border|outline|accent|fill|stroke|ring)-(?:\[#|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|green|emerald|teal|blue)-\d)/g

it('keeps interface colours in one place', () => {
  const problems = globSync('src/**/*.tsx', { cwd: root }).flatMap((path) =>
    [...read(path).matchAll(OWN_COLOUR)].map(([found]) => `${path}: ${found}`),
  )
  expect(problems).toEqual([])
})

it('uses the same accent in the interface, in 3D and in the icon', () => {
  expect(accent).toBeDefined()
  expect(read('src/viewer3d/HighlightLayer.tsx')).toContain(`'${accent}'`)
  expect(read('assets/icon.svg')).toContain(accent)
})
