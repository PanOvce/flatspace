/**
 * Takes the place of `@playwright/test` in the specs of `e2e/` while they run with this folder's
 * config (see `paths` in tsconfig.playwright.json). So they need no changes to run in Firefox and WebKit.
 * Everything here makes up for the test browser. Nothing here may make up for the app.
 */

import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// By its path, because the name leads back here.
const playwright: typeof import('@playwright/test') = createRequire(import.meta.url)(
  '../node_modules/@playwright/test',
)
export const { expect } = playwright

export const test = playwright.test.extend({
  /**
   * Playwright's ordinary WebKit window is a private one, and there WebKit can't keep files in
   * IndexedDB. A profile on disk is what people normally use.
   */
  context: async ({ browserName, playwright, context, contextOptions, launchOptions }, use) => {
    if (browserName !== 'webkit') return use(context)
    const folder = await mkdtemp(join(tmpdir(), 'flatspace-webkit-'))
    const kept = await playwright.webkit.launchPersistentContext(folder, {
      ...launchOptions,
      ...contextOptions,
    })
    await use(kept)
    await kept.close()
    // On Windows the browser may hold its files a little longer. Then they stay in the temporary folder.
    await rm(folder, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined)
  },
  page: async ({ context }, use) => {
    const page = await context.newPage()
    const goto = page.goto.bind(page)
    // WebKit calls the page loaded before the app has drawn anything. Specs that count at once
    // would count nothing.
    page.goto = async (...args) => {
      const response = await goto(...args)
      await page.locator('svg[role=application]').waitFor()
      return response
    }
    await use(page)
  },
})
