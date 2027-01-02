/** Takes the same pictures with both versions and says how much they differ. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Browser, Page } from '@playwright/test'

const SUNS = {
  high: { elevation: 55, direction: 200, strength: 1 },
  low: { elevation: 12, direction: 250, strength: 1 },
  strong: { elevation: 35, direction: 160, strength: 2 },
  cloudy: { elevation: 40, direction: 200, strength: 0 },
  night: { elevation: -30, direction: 200, strength: 1 },
}
type Pose = [x: number, y: number, z: number, yaw: number, pitch: number]
const PLACES: Record<string, Pose> = {
  furnished: [800, 1650, 3000, -140, -15],
  awkward: [2000, 1650, 2000, -120, -12],
  mixed: [1000, 1650, 3200, -60, -15],
  lamps: [6000, 1650, 3200, -50, -12],
  imported: [1000, 1650, 3200, -60, -15],
}
const SIZE = { width: 960, height: 600 }

type Shots = Map<string, string>

async function shoot(browser: Browser, address: string, quality: string): Promise<Shots> {
  const page = await browser.newPage({ viewport: SIZE })
  page.on('pageerror', (error) => console.error(error))
  await page.goto(`${address}scripts/performance/index.html?sample=rectangle`)
  await page.waitForFunction(() => 'kit' in window)
  await page.evaluate((q) => localStorage.setItem('flatspace.lighting.quality', q), quality)
  const shots: Shots = new Map()
  for (const [place, pose] of Object.entries(PLACES)) {
    await page.evaluate((name) => window.kit.open(name, 'walk'), place)
    for (const [sun, values] of Object.entries(SUNS)) {
      const picture = await page.evaluate(
        ([[x, y, z, yaw, pitch], sun]) =>
          window.kit.picture({ position: { x, y, z }, yaw, pitch }, sun),
        [pose, values] as const,
      )
      shots.set(`${place}, ${sun} sun, ${quality}`, picture)
    }
  }
  await page.close()
  return shots
}

/** Differences in steps of 0 to 255. */
const compare = (page: Page, before: string, after: string) =>
  page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (url) => {
          const bitmap = await createImageBitmap(await (await fetch(url)).blob())
          const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
          context?.drawImage(bitmap, 0, 0)
          return context?.getImageData(0, 0, bitmap.width, bitmap.height).data ?? []
        }),
      )
      let [sum, most, visible] = [0, 0, 0]
      const pixels = (a?.length ?? 0) / 4
      for (let i = 0; i < pixels * 4; i += 4) {
        let worst = 0
        for (let c = 0; c < 3; c++) {
          const difference = Math.abs((a?.[i + c] ?? 0) - (b?.[i + c] ?? 0))
          sum += difference
          worst = Math.max(worst, difference)
        }
        most = Math.max(most, worst)
        if (worst > 3) visible++
      }
      return { mean: sum / pixels / 3, most, visible: (100 * visible) / pixels }
    },
    [before, after],
  )

export async function takePictures(browser: Browser, addresses: [string, string][], out: string) {
  const all = await Promise.all(
    addresses.map(async ([label, address]) => {
      const shots = await Promise.all(
        ['standard', 'low'].map((quality) => shoot(browser, address, quality)),
      )
      return [label, new Map(shots.flatMap((map) => [...map]))] as const
    }),
  )
  for (const [label, shots] of all) {
    const folder = join(out, 'pictures', label)
    mkdirSync(folder, { recursive: true })
    for (const [name, url] of shots) {
      const file = `${name.replaceAll(', ', '-').replaceAll(' ', '-')}.png`
      writeFileSync(join(folder, file), Buffer.from(url.split(',')[1] ?? '', 'base64'))
    }
  }
  const [before, after] = all
  if (!before || !after) return
  const page = await browser.newPage()
  console.log('| Picture | Mean difference | Largest | Pixels differing by more than 3 |')
  console.log('|---|---|---|---|')
  for (const [name, picture] of before[1]) {
    const { mean, most, visible } = await compare(page, picture, after[1].get(name) ?? '')
    console.log(`| ${name} | ${mean.toFixed(3)} | ${most} | ${visible.toFixed(3)}% |`)
  }
  await page.close()
}
