import { expect, type Locator, type Page, test } from '@playwright/test'
import { showBuild } from './layout'

const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const picture = (page: Page) => plan(page).locator('image')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog')
const stage = (page: Page, name: string) => dialog(page).getByRole('application', { name })
const fileInput = (page: Page) => page.getByLabel('File with the floor plan')

type File = { name: string; mimeType: string; buffer: Buffer }

/** A made-up flat: two rooms of 800 x 600 pixels together, with their corner at 200, 150. */
async function drawing(page: Page, type = 'image/png', scale = 1): Promise<Buffer> {
  const data = await page.evaluate(
    ([type, scale]) => {
      const canvas = document.createElement('canvas')
      canvas.width = 1200 * scale
      canvas.height = 900 * scale
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No 2D canvas')
      context.scale(scale, scale)
      context.fillStyle = '#fff'
      context.fillRect(0, 0, 1200, 900)
      context.lineWidth = 12
      context.strokeRect(200, 150, 800, 600)
      context.strokeRect(200, 150, 450, 600)
      context.fillStyle = '#000'
      context.font = '40px sans-serif'
      context.fillText('Living', 350, 450)
      context.fillText('Bed', 790, 450)
      return canvas.toDataURL(type, 0.8).split(',')[1] ?? ''
    },
    [type, scale] as const,
  )
  return Buffer.from(data, 'base64')
}

/** A PDF with one page for each drawing. */
function pdf(pages: { size: string; content: string }[], encrypted = false): File {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /ZapfDingbats >>',
    ...pages.flatMap(({ size, content }, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size}] /Contents ${6 + 2 * i} 0 R /Resources << /Font << /F 3 0 R /G 4 0 R >> >> >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ]),
  ]
  const noise = 'ab'.repeat(32)
  if (encrypted) objects.push(`<< /Filter /Standard /V 1 /R 2 /P -4 /O <${noise}> /U <${noise}> >>`)
  let text = '%PDF-1.4\n'
  const starts = objects.map((object, i) => {
    const start = text.length
    text += `${i + 1} 0 obj\n${object}\nendobj\n`
    return `${String(start).padStart(10, '0')} 00000 n \n`
  })
  const table = text.length
  const lock = encrypted ? `/Encrypt ${objects.length} 0 R /ID [<${noise}> <${noise}>]` : ''
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.join('')}`
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${lock} >>\nstartxref\n${table}\n%%EOF`
  return { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(text, 'latin1') }
}
const TWO_PAGES = [
  {
    size: '595 842',
    content: 'BT /F 40 Tf 100 700 Td (Brochure) Tj /G 90 Tf 0 -200 Td (abc) Tj ET',
  },
  {
    size: '842 595',
    content: '8 w 100 100 600 400 re S 400 100 m 400 500 l S BT /F 30 Tf 180 300 Td (Hall) Tj ET',
  },
]

/** Screen position of a pixel of the picture on the stage, which is fitted with a margin of 24. */
async function onStage(area: Locator, size: [number, number], x: number, y: number) {
  const box = await area.boundingBox()
  if (!box) throw new Error('The stage is not visible')
  const scale = Math.min((box.width - 48) / size[0], (box.height - 48) / size[1])
  return [
    box.x + box.width / 2 + (x - size[0] / 2) * scale,
    box.y + box.height / 2 + (y - size[1] / 2) * scale,
  ] as const
}
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number]) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 5 })
  await page.mouse.up()
}
/** Clicks two points and types the distance. */
async function setScale(
  page: Page,
  size: [number, number],
  ends: [number, number][],
  distance: string,
) {
  const area = stage(page, 'Set the scale')
  await expect(area).toBeVisible()
  for (const [x, y] of ends) await page.mouse.click(...(await onStage(area, size, x, y)))
  await expect(dialog(page).getByRole('button', { name: 'Second point' })).toBeVisible()
  await page.getByLabel('Real distance').fill(distance)
}
/** Offset, rotation and scale with which the editor draws the picture. */
async function placement(page: Page) {
  const numbers = (await picture(page).getAttribute('transform'))?.match(/-?[\d.]+(?:e-?\d+)?/g)
  const [x = 0, y = 0, turn = 0, scale = 0] = numbers?.map(Number) ?? []
  const width = Number(await picture(page).getAttribute('width'))
  const height = Number(await picture(page).getAttribute('height'))
  return { x, y, turn, scale, width, height }
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
  page.on('dialog', () => {
    throw new Error('A script in a file was run')
  })
})

test('a PNG is cropped, straightened, scaled, and changed afterwards', async ({ page }, info) => {
  await page.goto('/')
  await button(page, 'Import a picture or PDF').click()
  await fileInput(page).setInputFiles({
    name: 'plan.png',
    mimeType: 'image/png',
    buffer: await drawing(page),
  })

  const cropping = stage(page, 'Crop the picture')
  await expect(cropping).toBeVisible()
  await drag(
    page,
    await onStage(cropping, [1200, 900], 100, 50),
    await onStage(cropping, [1200, 900], 1100, 850),
  )
  await page.screenshot({ path: info.outputPath('crop.png') })
  await button(page, 'Next').click()

  // A line along something that is 5 degrees off, in a picture that is straight.
  const straighten = stage(page, 'Straighten the picture')
  const angle = page.getByLabel('Turn right by')
  const from = await onStage(straighten, [1000, 800], 200, 300)
  await drag(page, from, [from[0] + 300, from[1] + 300 * Math.tan((5 * Math.PI) / 180)])
  expect(Number(await angle.inputValue())).toBeCloseTo(-5, 0)
  await page.screenshot({ path: info.outputPath('straighten.png') })
  await angle.fill('0')
  await angle.press('Enter')
  await expect(page.getByLabel('Small turn')).toHaveValue('0')
  await button(page, 'Next').click()

  // The long side of the flat: 800 pixels, here from 100 to 900.
  await setScale(
    page,
    [1000, 800],
    [
      [100, 700],
      [900, 700],
    ],
    '812,5',
  )
  await page.mouse.move(...(await onStage(stage(page, 'Set the scale'), [1000, 800], 896, 690)))
  await expect(page.getByTestId('loupe')).toBeVisible()
  await expect(dialog(page).getByRole('status')).toHaveText(/10\.\d+ × 8\.\d+ m/)
  await page.screenshot({ path: info.outputPath('scale.png') })

  // Going back keeps everything, and nothing has changed in the project.
  await button(page, 'Back').click()
  await button(page, 'Back').click()
  await expect(button(page, 'Whole picture')).toBeEnabled()
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  await expect(page.getByLabel('Real distance')).toHaveValue('812.5')
  await expect(picture(page)).toHaveCount(0)
  await button(page, 'Put it in the plan').click()
  await expect(dialog(page)).toHaveCount(0)

  await expect(picture(page)).toHaveCount(1)
  const first = await placement(page)
  await expect(picture(page)).toHaveAttribute('opacity', '0.6')
  await page.getByLabel('Opacity').selectOption('0.3')
  await button(page, 'Move or turn').click()
  await page.getByLabel('Show picture').uncheck()
  await expect(picture(page)).toHaveCount(0)
  await expect(button(page, 'Move or turn')).toBeDisabled()
  await page.getByLabel('Show picture').check()
  await expect(picture(page)).toHaveAttribute('opacity', '0.3')
  expect(await placement(page)).toEqual(first)
  await button(page, 'Undo').click()
  await expect(picture(page)).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(picture(page)).toHaveAttribute('opacity', '0.3')
  await button(page, 'Undo').click()
  await expect(picture(page)).toHaveAttribute('opacity', '0.6')
  expect(Math.abs(first.width - 1000)).toBeLessThan(6)
  expect(Math.abs(first.height - 800)).toBeLessThan(6)
  expect(first.scale).toBeCloseTo(8125 / 800, 0)
  // In the middle of an empty project.
  expect(first.x + (first.width * first.scale) / 2).toBeCloseTo(4000, 3)
  expect(first.y + (first.height * first.scale) / 2).toBeCloseTo(3000, 3)
  await page.screenshot({ path: info.outputPath('plan.png') })

  // One undo step, and it comes back.
  await button(page, 'Undo').click()
  await expect(picture(page)).toHaveCount(0)
  await expect(button(page, 'Undo')).toBeDisabled()
  await button(page, 'Redo').click()
  await expect(picture(page)).toHaveCount(1)

  await button(page, 'Change scale').click()
  await setScale(
    page,
    [first.width, first.height],
    [
      [100, 700],
      [900, 700],
    ],
    '1600',
  )
  await button(page, 'Use this scale').click()
  await expect.poll(async () => (await placement(page)).scale).toBeGreaterThan(19.5)
  await button(page, 'Undo').click()

  await button(page, 'Move or turn').click()
  const move = page.getByRole('application', { name: 'Move the picture' })
  await expect(move).toBeVisible()
  await drag(page, [500, 400], [560, 440])
  const second = await placement(page)
  expect(second.x).toBeGreaterThan(first.x + 100)
  expect(second.y).toBeGreaterThan(first.y + 50)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await placement(page)).x).toBeCloseTo(second.x - 10, 3)
  await page.screenshot({ path: info.outputPath('adjust.png') })
  // The round handle, dragged from the top to the right. It holds on to the right angle.
  const grip = await page.locator('[aria-label="Turn the picture"] circle').boundingBox()
  const body = await picture(page).boundingBox()
  if (!grip || !body) throw new Error('The picture is not visible')
  await drag(
    page,
    [grip.x + grip.width / 2, grip.y + grip.height / 2],
    [body.x + body.width / 2 + 200, body.y + body.height / 2 + 2],
  )
  await expect.poll(async () => (await placement(page)).turn).toBe(90)
  await button(page, 'Turn a quarter to the right').click()
  await expect.poll(async () => Math.abs((await placement(page)).turn)).toBe(180)
  await page.keyboard.press('Escape')
  await expect(move).toHaveCount(0)

  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await page.reload()
  await expect(picture(page)).toHaveCount(1)
  expect(Math.abs((await placement(page)).turn)).toBe(180)
  await button(page, 'Remove').click()
  await expect(picture(page)).toHaveCount(0)
})

test('a page of a PDF is chosen from previews', async ({ page }, info) => {
  const loaded: string[] = []
  page.on('response', (response) => response.ok() && loaded.push(response.url()))
  await page.goto('/')
  await expect(plan(page)).toBeVisible()
  expect(loaded.filter((url) => /pdf/.test(url))).toEqual([])
  await button(page, 'Import a picture or PDF').click()
  await fileInput(page).setInputFiles(pdf(TWO_PAGES))
  await expect(dialog(page).locator('[data-state=ready]')).toHaveCount(2)
  // A font that the PDF names but doesn't contain comes from the site.
  await expect.poll(() => loaded.filter((url) => /FoxitDingbats/.test(url))).toHaveLength(1)
  await page.screenshot({ path: info.outputPath('pages.png') })
  await button(page, 'Page 2').click()
  await expect(stage(page, 'Crop the picture')).toBeVisible()
  await page.screenshot({ path: info.outputPath('page.png') })
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  await setScale(
    page,
    [842, 595],
    [
      [100, 495],
      [700, 495],
    ],
    '900',
  )
  await button(page, 'Put it in the plan').click()
  await expect(picture(page)).toHaveCount(1)
  const { width, height, scale } = await placement(page)
  expect(width).toBe(3500)
  expect(height).toBeCloseTo((3500 * 595) / 842, -1)
  // 600 points are 9 m.
  expect((scale * width) / 842).toBeCloseTo(15, 0)
})

test('a photo is turned as its camera says, and a large one is made smaller', async ({ page }) => {
  await page.goto('/')
  const jpeg = await drawing(page, 'image/jpeg', 5)
  // "Orientation 6": the camera was held upright, so the picture must be turned clockwise.
  const exif = Buffer.from(
    '457869660000' + '4d4d002a00000008' + '0001' + '0112000300000001' + '00060000' + '00000000',
    'hex',
  )
  const head = Buffer.from([0xff, 0xe1, 0, exif.length + 2])
  await button(page, 'Import a picture or PDF').click()
  await fileInput(page).setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([jpeg.subarray(0, 2), head, exif, jpeg.subarray(2)]),
  })
  await expect(stage(page, 'Crop the picture')).toBeVisible()
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  await setScale(
    page,
    [3072, 4096],
    [
      [500, 300],
      [500, 3800],
    ],
    '350',
  )
  await button(page, 'Put it in the plan').click()
  await expect(picture(page)).toHaveCount(1)
  const { width, height, scale } = await placement(page)
  expect([width, height]).toEqual([3072, 4096])
  expect(scale).toBeCloseTo(1, 1)
})

test('files that are no plan get a clear message', async ({ page }) => {
  await page.goto('/')
  const png = await drawing(page)
  await button(page, 'Import a picture or PDF').click()
  const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer })
  const broken = { ...pdf(TWO_PAGES), buffer: Buffer.from('%PDF-1.4\nnothing else') }
  for (const [input, message] of [
    [file('plan.png', Buffer.from('<svg onload="alert(1)"/>')), /can't be read. Use PNG/],
    [file('plan.png', Buffer.alloc(0)), /empty/],
    [file('plan.png', png.subarray(0, 60)), /damaged/],
    [broken, /damaged/],
    [pdf(TWO_PAGES, true), /password/],
  ] as const) {
    await fileInput(page).setInputFiles(input)
    await expect(dialog(page).getByRole('alert')).toHaveText(message)
  }
  // The dialog still works afterwards.
  await fileInput(page).setInputFiles(file('plan.png', png))
  await expect(stage(page, 'Crop the picture')).toBeVisible()
  await expect(dialog(page).getByRole('alert')).toHaveCount(0)
  await button(page, 'Cancel').click()
  await expect(picture(page)).toHaveCount(0)
  await expect(button(page, 'Undo')).toBeDisabled()
})

for (const sample of ['rectangle', 'two-rooms', 'furnished', 'awkward']) {
  test(`the sample ${sample} stays where it is`, async ({ page }, info) => {
    await page.goto(`/?sample=${sample}`)
    await showBuild(page)
    const shapes = plan(page).locator('[data-kind=wall]')
    await expect(shapes.first()).toBeVisible()
    const read = () => shapes.evaluateAll((all) => all.map((shape) => shape.outerHTML))
    const before = await read()
    await button(page, 'Import a picture or PDF').click()
    await fileInput(page).setInputFiles({
      name: 'plan.png',
      mimeType: 'image/png',
      buffer: await drawing(page),
    })
    await expect(stage(page, 'Crop the picture')).toBeVisible()
    await button(page, 'Next').click()
    await button(page, 'Next').click()
    await setScale(
      page,
      [1200, 900],
      [
        [200, 750],
        [1000, 750],
      ],
      '800',
    )
    await button(page, 'Put it in the plan').click()
    await expect(picture(page)).toHaveCount(1)
    await page.screenshot({ path: info.outputPath('plan.png') })
    // The invisible shapes for clicks can have a border that depends on the zoom.
    const plain = (all: string[]) => all.map((html) => html.replace(/stroke-width="[^"]*"/g, ''))
    expect(plain(await read())).toEqual(plain(before))
  })
}
