import { expect, test } from '@playwright/test'
import { sample } from './sample'

test('reviews a batch and reuses a saved model in another sample', async ({ page }) => {
  await page.goto('/?sample=awkward')
  const panel = page.getByRole('region', { name: 'My models' })
  const chooser = page.waitForEvent('filechooser')
  await panel.getByRole('button', { name: 'Import .glb files' }).click()
  const file = async (name: string, blob: Blob) => ({
    name,
    mimeType: 'model/gltf-binary',
    buffer: Buffer.from(await blob.arrayBuffer()),
  })
  await (await chooser).setFiles([
    await file('bad.glb', sample({ images: [{ uri: 'evil.png' }] })),
    await file('Shelf.glb', sample()),
  ])
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('External resources')
  await dialog.getByText('Skip').click()
  await expect(dialog.locator('canvas')).toBeVisible()
  await dialog.getByLabel('Width').fill('1000')
  await dialog.getByLabel('Width').blur()
  await expect(dialog.getByLabel('Height')).toHaveValue('500')
  await dialog.getByText('Turn front', { exact: false }).click()
  await expect(dialog.getByLabel('Width')).toHaveValue('250')
  await dialog.getByText('Save model').click()
  await expect(panel.getByText('+ Shelf')).toBeVisible()
  await page.goto('/?sample=furnished')
  await panel.getByText('+ Shelf').click()
  await expect(panel.getByRole('status')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Remove Shelf' }).click()
  await expect(panel.getByText('+ Shelf')).toHaveCount(0)
})

test('drops a GLB with an oversized embedded image', async ({ page }) => {
  await page.goto('/?sample=awkward')
  await expect(page.getByRole('heading', { name: 'My models', exact: true })).toBeVisible()
  const uri = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 4096
    canvas.height = 32
    return canvas.toDataURL()
  })
  const blob = sample({
    images: [{ uri }],
    textures: [{ source: 0 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
  })
  await page.getByRole('application', { name: 'Floor plan' }).evaluate(
    (plan, bytes) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([new Uint8Array(bytes)], 'Wide.glb'))
      plan.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true }))
    },
    Array.from(new Uint8Array(await blob.arrayBuffer())),
  )
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('2048')
  await dialog.getByText('Save model').click()
  await expect(page.getByText('+ Wide')).toBeVisible()
})
