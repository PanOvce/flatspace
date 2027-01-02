import { createHash } from 'node:crypto'
import { defineConfig } from '@playwright/test'

// Every checkout gets its own port, so agents working side by side never test each other's build.
const hash = createHash('sha256')
  .update(import.meta.dirname)
  .digest()
const port = 20_000 + (hash.readUInt16BE(0) % 20_000)
const baseURL = `http://localhost:${port}`

export default defineConfig({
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
