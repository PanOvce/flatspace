import { createHash } from 'node:crypto'
import { defineConfig } from '@playwright/test'

// Every checkout gets its own port, so agents working side by side never test each other's build.
const hash = createHash('sha256')
  .update(import.meta.dirname)
  .digest()
const port = 20_000 + (hash.readUInt16BE(0) % 20_000)
const baseURL = `http://localhost:${port}`

// On GitHub each machine runs one group, and the groups should take about equally long. A file that
// is in no group runs in `rest`. The names must match the list in .github/workflows/ci.yml.
// `viewer3d` is too slow for one machine, so a part of its tests runs on another.
const clicking = /are selected by clicking/
const groups: Record<string, { files: string[]; grep?: RegExp; grepInvert?: RegExp }> = {
  picking: { files: ['viewer3d'], grep: clicking },
  moving: { files: ['viewer3d'], grepInvert: clicking },
  light: { files: ['lighting', 'doors', 'templates', 'sun', 'lamps'] },
  samples: { files: ['journey-samples', 'catalogue'] },
  items: { files: ['journey-flat', 'item-placement', 'placement'] },
  limits: { files: ['touch-view', 'performance-limits'] },
}
const paths = (files: string[]) => files.map((file) => `**/${file}.spec.ts`)

function selectGroup(name: string | undefined) {
  if (!name) return {}
  if (name === 'rest')
    return { testIgnore: paths(Object.values(groups).flatMap(({ files }) => files)) }
  const group = groups[name]
  if (!group) throw new Error(`Unknown E2E_GROUP: ${name}`)
  const { files, ...filter } = group
  return { testMatch: paths(files), ...filter }
}

export default defineConfig({
  ...selectGroup(process.env.E2E_GROUP),
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Two browsers per checkout keeps six checkouts within the machine's memory. On GitHub the
  // processor draws the 3D view, so there every test gets the whole machine and more time.
  workers: process.env.CI ? 1 : 2,
  timeout: process.env.CI ? 120_000 : 30_000,
  expect: { timeout: process.env.CI ? 20_000 : 5000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
})
