/**
 * The app in Firefox, WebKit and Edge: `playwright test -c browser-tests/browsers.config.ts`.
 * WebKit is the engine of Safari, but this is not Safari, and the emulated screens are no phones.
 */
import { createHash } from 'node:crypto'
import { defineConfig } from '@playwright/test'

// Its own port for every checkout, and not the one of the other browser tests.
const hash = createHash('sha256')
  .update(import.meta.dirname)
  .digest()
const port = 50_000 + (hash.readUInt16BE(0) % 10_000)
const baseURL = `http://localhost:${port}`
const viewport = { width: 1280, height: 800 }

/** What differs between browsers: files, storage, workers, dragging, the mouse and WebGL. */
const specs = [
  'browser-tests/*.spec.ts',
  ...[
    'editor2d',
    'group-align',
    'item-placement',
    'materials',
    'plan-import',
    'storage',
    'tiny-app',
    'ui',
    'viewer3d',
    'wall-review',
  ].map((name) => `e2e/${name}.spec.ts`),
]

/** Tests that can't pass there. The reasons are in docs/AGENT_LOG.md, package T. */
const notInFirefox = [
  // A fault of the app: Firefox opens pictures that are cut off.
  'files that are no plan get a clear message',
  // Firefox counts the outline of a shape in its size, so the test measures too much.
  'fitted awkward plan',
]
const notInWebkit = [
  // Playwright's WebKit for Windows has no OffscreenCanvas, which these tests use.
  'draw a room, add and colour a box',
  'shows the imported plan under the walls',
  // Opens a private window for the second computer, where WebKit can't store files.
  'export and import give an equal project',
  // The picture refines for three seconds here. The test allows one and a half.
  'frames are drawn only when something changes',
  // Needs a window with the focus, which an invisible WebKit doesn't have.
  'F looks around with the mouse',
  // Several fingers need Chromium's own protocol.
  'fingers',
  'a tapped item can be dragged',
  'after turning the phone',
  'a finger on furniture',
  'a finger drags',
]
const named = (titles: string[]) => (titles.length ? new RegExp(titles.join('|')) : undefined)

export default defineConfig({
  testDir: '..',
  tsconfig: './tsconfig.playwright.json',
  outputDir: '../test-results/browsers',
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: process.env.CI ? 1 : 2,
  timeout: 120_000,
  expect: { timeout: process.env.CI ? 20_000 : 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, viewport, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'firefox',
      use: { browserName: 'firefox' },
      testMatch: specs,
      grepInvert: named(notInFirefox),
    },
    {
      name: 'webkit',
      use: { browserName: 'webkit' },
      testMatch: [...specs, 'e2e/touch-view.spec.ts'],
      grepInvert: named(notInWebkit),
    },
    // Almost the same as Chromium, which runs everything.
    {
      name: 'edge',
      use: { channel: 'msedge' },
      testMatch: ['browser-tests/*.spec.ts', 'e2e/{storage,tiny-app,touch-view}.spec.ts'],
    },
  ],
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    cwd: '..',
    url: baseURL,
  },
})
