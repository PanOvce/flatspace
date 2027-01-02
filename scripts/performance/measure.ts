/**
 * Measures the app in a real browser on generated projects. See docs/notes/performance.md.
 *
 *   node scripts/performance/measure.ts
 *   node scripts/performance/measure.ts --compare origin/main --rounds 3
 */
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { type Browser, chromium, type Page } from '@playwright/test'
import { build, type PreviewServer, preview } from 'vite'
import type { Kit } from './page.ts'

const { values: options } = parseArgs({
  options: {
    compare: { type: 'string' },
    rounds: { type: 'string', default: '1' },
    quality: { type: 'string', default: 'standard' },
    size: { type: 'string', default: '1920x1080' },
    browser: { type: 'string', default: 'chromium' },
    'slow-cpu': { type: 'string', default: '1' },
    only: { type: 'string', default: '' },
    software: { type: 'boolean', default: false },
    visible: { type: 'boolean', default: false },
    pictures: { type: 'boolean', default: false },
  },
})
declare global {
  interface Window {
    kit: Kit
  }
}

const here = import.meta.dirname
const root = join(here, '../..')
/** Ignored by git, like every `dist`. */
const output = join(here, 'dist')
const [width = 1920, height = 1080] = options.size.split('x').map(Number)

// --- building ---

async function prepare(label: string, source: string) {
  const outDir = join(output, label)
  await build({
    root: source,
    configFile: join(source, 'vite.config.ts'),
    logLevel: 'error',
    build: {
      outDir,
      emptyOutDir: true,
      rolldownOptions: { input: join(source, 'scripts/performance/index.html') },
    },
  })
  const server = await preview({
    configFile: false,
    root: outDir,
    build: { outDir },
    preview: { port: 0, host: '127.0.0.1' },
    logLevel: 'error',
  })
  return server
}

/** The source of another commit, measured with the files of this folder. */
function checkout(ref: string) {
  const folder = join(output, 'source')
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  const archive = join(output, 'source.tar')
  execFileSync('git', ['archive', '-o', archive, ref], { cwd: root })
  execFileSync('tar', ['-xf', relative(folder, archive).replaceAll('\\', '/')], { cwd: folder })
  rmSync(archive)
  rmSync(join(folder, 'scripts/performance'), { recursive: true, force: true })
  for (const entry of readdirSync(here, { withFileTypes: true })) {
    if (entry.isFile()) {
      cpSync(join(here, entry.name), join(folder, 'scripts/performance', entry.name))
    }
  }
  return folder
}

// --- measuring ---

type Numbers = Record<string, number>

async function steps(page: Page, points: [x: number, y: number][]): Promise<Numbers> {
  const client = await page.context().newCDPSession(page)
  await client.send('Performance.enable')
  const busy = async () => {
    const { metrics } = await client.send('Performance.getMetrics')
    return (metrics.find(({ name }) => name === 'TaskDuration')?.value ?? 0) * 1000
  }
  await page.mouse.down()
  const before = await busy()
  for (const [x, y] of points) {
    await page.mouse.move(x, y)
    await page.evaluate(() => window.kit.frame())
  }
  const work = ((await busy()) - before) / points.length
  await page.mouse.up()
  await client.detach()
  return { work }
}

const around = ({ x, y }: { x: number; y: number }, count = 25) =>
  Array.from({ length: count }, (_, i): [number, number] => [
    x + 8 + Math.sin((i / count) * 2 * Math.PI) * 60,
    y + (i % 2) * 3,
  ])

async function heap(page: Page) {
  const client = await page.context().newCDPSession(page)
  for (let i = 0; i < 3; i++) await client.send('HeapProfiler.collectGarbage')
  const { usedSize, backingStorageSize } = await client.send('Runtime.getHeapUsage')
  await client.detach()
  return { script: usedSize / 1e6, data: backingStorageSize / 1e6 }
}

async function start(browser: Browser, address: string) {
  const context = await browser.newContext({ viewport: { width, height } })
  const page = await context.newPage()
  page.on('pageerror', (error) => console.error(error))
  await page.goto(`${address}scripts/performance/index.html?sample=rectangle`)
  await page.waitForFunction(() => 'kit' in window)
  await page.evaluate((quality) => {
    localStorage.setItem('flatspace.lighting.quality', quality)
  }, options.quality)
  const rate = Number(options['slow-cpu'])
  if (rate > 1) {
    const client = await context.newCDPSession(page)
    await client.send('Emulation.setCPUThrottlingRate', { rate })
  }
  return page
}

const wanted = (name: string) => !options.only || options.only.split(',').includes(name)

async function measure(browser: Browser, address: string) {
  const results: Record<string, Numbers> = {}
  const page = await start(browser, address)
  let renderer = ''
  if (wanted('small')) {
    // Before anything else, so that no shader is ready.
    results['small: first opening of 3D'] = await page.evaluate(() =>
      window.kit.firstOpening('small'),
    )
    renderer = await page.evaluate(() => window.kit.renderer())
  }
  for (const name of ['mixed', 'lamps', 'imported', 'large']) {
    if (!wanted(name)) continue
    results[`${name}: open 3D`] = {
      shown: await page.evaluate((project) => window.kit.open(project, 'walk'), name),
    }
    await page.evaluate(() => window.kit.settled())
    renderer ||= await page.evaluate(() => window.kit.renderer())
    results[`${name}: move camera`] = await page.evaluate(() => window.kit.move(120))
    for (const kind of ['corner', 'item', 'paint'] as const) {
      results[`${name}: edit ${kind}`] = await page.evaluate((k) => window.kit.edits(k, 5), kind)
    }
    const grip = await page.evaluate(() => window.kit.grip())
    if (grip) {
      await page.mouse.move(grip.x, grip.y)
      results[`${name}: drag in 3D`] = await steps(page, around(grip))
    }
    results[`${name}: idle in 3D`] = await page.evaluate(() => window.kit.idle())
    await page.evaluate(() => window.kit.mode('plan'))
    const spot = await page.evaluate(() => window.kit.planGrip('item'))
    if (spot) {
      await page.mouse.move(spot.x, spot.y)
      results[`${name}: drag item in plan`] = await steps(page, around(spot))
    }
    const wall = await page.evaluate(() => window.kit.planGrip('wall'))
    if (wall) {
      await page.mouse.move(wall.x, wall.y)
      results[`${name}: drag wall in plan`] = await steps(page, around(wall))
    }
    results[`${name}: idle in plan`] = await page.evaluate(() => window.kit.idle())
  }
  if (wanted('storage')) {
    await page.evaluate(() => window.kit.open('mixed'))
    results['large: storage'] = await page.evaluate(() => window.kit.storage('large'))
  }
  if (wanted('memory')) {
    const snapshot = async () => {
      const { script, data } = await heap(page)
      return {
        'script MB': script,
        'data MB': data,
        ...(await page.evaluate(() => window.kit.kept())),
      }
    }
    const visit = async (names: string[]) => {
      for (const name of names) {
        await page.evaluate((project) => window.kit.open(project, 'walk'), name)
        await page.evaluate(() => window.kit.settled(100))
      }
    }
    await visit(['mixed', 'imported'])
    await page.evaluate(() => window.kit.mode('plan'))
    await page.waitForTimeout(600)
    results['memory: plan, after 3D once'] = await snapshot()
    for (let i = 0; i < 5; i++) {
      await page.evaluate(() => window.kit.mode('walk'))
      await page.evaluate(() => window.kit.settled(100))
      await page.evaluate(() => window.kit.mode('plan'))
      await page.waitForTimeout(700)
    }
    results['memory: plan, after 3D 6 times'] = await snapshot()
    await visit(['mixed', 'imported', 'mixed'])
    results['memory: 3D, project switched twice'] = await snapshot()
    for (let i = 0; i < 3; i++) await visit(['imported', 'mixed'])
    results['memory: 3D, project switched 8 times'] = await snapshot()
  }
  await page.context().close()
  return { renderer, results }
}

/** Part of the processor that was free since the last call. */
let lastCpu = os.cpus()
function freeCpu() {
  const now = os.cpus()
  let [idle, all] = [0, 0]
  now.forEach(({ times }, i) => {
    const before = lastCpu[i]?.times ?? times
    idle += times.idle - before.idle
    for (const key of Object.keys(times) as (keyof typeof times)[]) all += times[key] - before[key]
  })
  lastCpu = now
  return all ? (100 * idle) / all : 100
}

// --- reporting ---

const short = (value: number) =>
  Math.abs(value) >= 1e6
    ? `${(value / 1e6).toFixed(2)}M`
    : Math.abs(value) >= 100
      ? value.toFixed(0)
      : value.toFixed(Math.abs(value) >= 10 ? 1 : 2)

function report(all: Record<string, Record<string, Numbers>[]>) {
  const labels = Object.keys(all)
  const first = all[labels[0] as string]?.[0] ?? {}
  const lines = [`| | | ${labels.join(' | ')} |`, `|---|---|${labels.map(() => '---').join('|')}|`]
  for (const [name, numbers] of Object.entries(first)) {
    for (const key of Object.keys(numbers)) {
      const cells = labels.map((label) => {
        const values = (all[label] ?? [])
          .map((run) => run[name]?.[key])
          .filter((value) => value !== undefined)
          .sort((a, b) => a - b)
        const middle = values[Math.floor(values.length / 2)] ?? Number.NaN
        const [low, high] = [values[0] ?? Number.NaN, values.at(-1) ?? Number.NaN]
        return short(low) === short(high)
          ? short(middle)
          : `${short(middle)} (${short(low)} to ${short(high)})`
      })
      lines.push(`| ${name} | ${key} | ${cells.join(' | ')} |`)
    }
  }
  return lines.join('\n')
}

const servers = new Map<string, PreviewServer>()
if (options.compare) servers.set('before', await prepare('before', checkout(options.compare)))
servers.set(options.compare ? 'after' : 'now', await prepare('after', root))

const own = options.browser === 'chromium'
const browser = await chromium.launch({
  // The full browser, because the small headless one draws with the processor.
  channel: own ? 'chromium' : options.browser,
  headless: !options.visible,
  args: [
    '--disable-gpu-vsync',
    '--disable-frame-rate-limit',
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    ...(options.software
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : process.platform === 'win32'
        ? ['--use-angle=d3d11']
        : []),
  ],
})
const all: Record<string, Record<string, Numbers>[]> = {}
const free: number[] = []
const began = performance.now()
let renderer = ''
const address = (server: PreviewServer) => server.resolvedUrls?.local[0] ?? ''
try {
  if (options.pictures) {
    const { takePictures } = await import('./pictures.ts')
    await takePictures(
      browser,
      [...servers].map(([label, server]) => [label, address(server)]),
      output,
    )
  } else {
    for (let round = 0; round < Number(options.rounds); round++) {
      // The other order every time, so that a slow moment doesn't always hit the same one.
      const order = round % 2 ? [...servers].reverse() : [...servers]
      for (const [label] of servers) all[label] ??= []
      for (const [label, server] of order) {
        freeCpu()
        const run = await measure(browser, address(server))
        free.push(freeCpu())
        renderer = run.renderer
        all[label]?.push(run.results)
      }
    }
    const lines = [
      `Graphics: ${renderer}`,
      `Processor: ${os.cpus()[0]?.model.trim()}, ${free.map((part) => `${part.toFixed(0)}%`).join(', ')} free during the runs`,
      `Browser: ${options.browser} ${browser.version()}, ${width} x ${height}, quality ${options.quality}, processor slowed ${options['slow-cpu']} times`,
      `Rounds: ${options.rounds}, ${((performance.now() - began) / 1000).toFixed(0)} s. Median (lowest to highest). Times in ms.`,
      '',
      report(all),
      '',
    ]
    console.log(lines.join('\n'))
    if (!existsSync(output)) mkdirSync(output, { recursive: true })
    writeFileSync(join(output, 'report.md'), lines.join('\n'))
    writeFileSync(join(output, 'report.json'), JSON.stringify(all, null, 1))
  }
} finally {
  await browser.close()
  for (const server of servers.values()) await server.close()
}
