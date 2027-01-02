import { expect, type Page, test } from '@playwright/test'
import { showBuild } from './layout'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
function roomPdf() {
  const stroke = '12 w 100 100 600 400 re S'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 600] /Resources << >> /Contents 4 0 R >>',
    `<< /Length ${stroke.length} >>\nstream\n${stroke}\nendstream`,
  ]
  let pdf = '%PDF-1.4\n'
  let table = 'xref\n0 5\n0000000000 65535 f \n'
  for (const [i, object] of objects.entries()) {
    table += `${String(pdf.length).padStart(10, '0')} 00000 n \n`
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`
  }
  return Buffer.from(
    `${pdf}${table}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`,
  )
}
async function picture(page: Page, pdf = false) {
  await button(page, 'Import a picture or PDF').click()
  if (pdf) {
    await page
      .getByLabel('File with the floor plan')
      .setInputFiles({ name: 'room.pdf', mimeType: 'application/pdf', buffer: roomPdf() })
  } else {
    const data = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 800
      canvas.height = 600
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('No canvas')
      ctx.lineWidth = 12
      ctx.strokeRect(100, 100, 600, 400)
      return canvas.toDataURL().split(',')[1] ?? ''
    })
    await page.getByLabel('File with the floor plan').setInputFiles({
      name: 'room.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })
  }
  await button(page, 'Next').click()
  await button(page, 'Next').click()
  const area = page.getByRole('application', { name: 'Set the scale' })
  await expect(area).toBeVisible()
  const box = await area.boundingBox()
  if (!box) throw new Error('Missing stage')
  const scale = Math.min((box.width - 48) / 800, (box.height - 48) / 600)
  for (const x of [-300, 300])
    await page.mouse.click(box.x + box.width / 2 + x * scale, box.y + box.height / 2)
  await page.getByLabel('Real distance').fill('600')
  await button(page, 'Put it in the plan').click()
  await button(page, 'Detect walls').click()
  await expect(page.locator('[data-suggestion]')).toHaveCount(4)
}
test('a PDF forms a closed room and recalibration clears pending suggestions', async ({ page }) => {
  await page.goto('/')
  await picture(page, true)
  await button(page, 'Accept all (4)').click()
  await expect(page.locator('[data-kind=room]').first()).toBeVisible()
  await button(page, 'Undo').click()
  await button(page, 'Detect walls').click()
  await expect(page.locator('[data-suggestion]')).toHaveCount(4)
  await button(page, 'Turn a quarter to the right').click()
  await expect(page.locator('[data-suggestion]')).toHaveCount(0)
})
for (const sample of ['rectangle', 'two-rooms', 'furnished', 'awkward']) {
  test(`review and undo on ${sample}`, async ({ page }) => {
    await page.goto(`/?sample=${sample}`)
    await showBuild(page)
    const walls = page.locator('[data-kind=wall]')
    await expect(walls.first()).toBeVisible()
    const ids = () =>
      walls.evaluateAll((elements) => elements.map((e) => e.getAttribute('data-id')).sort())
    const before = await ids()
    await picture(page)
    expect(await ids()).toEqual(before)
    await button(page, 'Reject').click()
    await button(page, 'Accept all (3)').click()
    expect((await ids()).length).toBeGreaterThan(before.length)
    await button(page, 'Undo').click()
    expect(await ids()).toEqual(before)
    await expect(page.locator('svg image')).toBeVisible()
  })
}
test('correct, cancel, then accept one and return to tracing', async ({ page }) => {
  await page.goto('/')
  await picture(page)
  const handle = page.locator('[data-end=from]')
  const box = await handle.boundingBox()
  if (!box) throw new Error('Missing handle')
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2
  const before = await handle.getAttribute('cx')
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 36, y + 12, { steps: 4 })
  await page.mouse.up()
  await expect(handle).not.toHaveAttribute('cx', before ?? '')
  await page.getByLabel('Thickness (mm)').fill('175')
  await expect(page.locator('[data-suggestion="0"] line').first()).toHaveAttribute(
    'stroke-width',
    '175',
  )
  await button(page, 'Cancel').click()
  await expect(page.locator('[data-kind=wall]')).toHaveCount(0)
  await button(page, 'Detect walls').click()
  await button(page, 'Accept').click()
  await expect(page.locator('[data-kind=wall]')).toHaveCount(1)
  await button(page, 'Wall').click()
  await expect(handle).toHaveCount(0)
})

test.describe('with fingers', () => {
  test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

  test('no hint mentions a key', async ({ page }) => {
    await page.goto('/')
    await showBuild(page)
    await picture(page)
    // The helper used a mouse, and the hints follow what was used last.
    await button(page, 'Next suggestion').tap()
    await expect(page.getByText('Tap a line to review it.')).toBeVisible()
    await button(page, 'Move or turn').tap()
    await expect(page.getByText('Drag the picture, or its round handle')).toBeVisible()
    await expect(page.getByText(/\b(Alt|Shift|Esc|Arrow keys)\b/)).toHaveCount(0)
  })
})
