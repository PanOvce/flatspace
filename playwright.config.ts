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
const groups: Record<string, string[]> = {
  view: ['viewer3d'],
  light: ['lighting', 'doors', 'templates', 'sun', 'lamps'],
  samples: ['journey-samples'],
  items: ['journey-flat', 'catalogue', 'item-placement', 'placement'],
}
const files = (names: string[]) => names.map((name) => `**/${name}.spec.ts`)

function selectGroup(group: string | undefined) {
  if (!group) return {}
  if (group === 'rest') return { testIgnore: files(Object.values(groups).flat()) }
  const names = groups[group]
  if (!names) throw new Error(`Unknown E2E_GROUP: ${group}`)
  return { testMatch: files(names) }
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
