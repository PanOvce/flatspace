/**
 * Draws the pictures of the item list again. Run it after changing how an item looks:
 * `node src/catalogue/thumbnails/render.ts`, with ids such as `table` or `kitchen.base` to do only those.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = resolve(import.meta.dirname, '../../..')
const out = resolve(root, 'public/assets/catalogue/thumbnails')
mkdirSync(out, { recursive: true })

const texts = JSON.parse(readFileSync(resolve(root, 'src/catalogue/locales/en.json'), 'utf8'))
const wanted = process.argv.slice(2)
const kitchen = 'base oven wall tall fridge worktop sink hob plinth filler'
const names = wanted.length
  ? wanted
  : [...Object.keys(texts.types), ...kitchen.split(' ').map((kind) => `kitchen.${kind}`)]

const server = await createServer({ root, server: { port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 200, height: 200 } })
  // The page is in a subfolder, the files are not.
  await page.route('**/thumbnails/assets/**', (route) =>
    route.fulfill({
      path: resolve(root, 'public', route.request().url().split('/thumbnails/')[1] ?? ''),
    }),
  )
  for (const name of names) {
    const base = server.resolvedUrls?.local[0]
    await page.goto(
      `${base}src/catalogue/thumbnails/index.html?type=${name.includes('.') ? name : `catalogue.${name}`}`,
    )
    await page.waitForSelector('body[data-picture]', { timeout: 30_000, state: 'attached' })
    const data = (await page.locator('body').getAttribute('data-picture')) ?? ''
    writeFileSync(resolve(out, `${name}.webp`), Buffer.from(data.split(',')[1] ?? '', 'base64'))
  }
  console.log(`${names.length} thumbnails written`)
} finally {
  await browser.close()
  await server.close()
}
