import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'

const plan = (page: Page) => page.getByRole('application', { name: 'Floor plan' })
const boxes = (page: Page) => plan(page).locator('[data-kind=item]')
const panel = (page: Page) => page.getByRole('region', { name: 'Projects' })
const rows = (page: Page) => panel(page).getByRole('listitem')
const openRow = (page: Page) => panel(page).locator('li[aria-current]')
const saved = (page: Page) => expect(page.getByText('Saved', { exact: true })).toBeVisible()
const showProjects = (page: Page) =>
  page.getByRole('button', { name: 'Projects', exact: true }).click()
const addBox = (page: Page) => page.getByRole('button', { name: 'Add box' }).click()

async function choose(page: Page, project: string, action: string) {
  await panel(page)
    .getByRole('button', { name: `Options for ${project}`, exact: true })
    .click()
  await page.getByRole('menuitem', { name: action }).click()
}

async function rename(page: Page, from: string, to: string) {
  await choose(page, from, 'Rename')
  await expect(page.getByLabel('Project name')).toBeFocused()
  await page.getByLabel('Project name').fill(to)
  await page.getByLabel('Project name').press('Enter')
  await expect(panel(page).getByText(to, { exact: true })).toBeVisible()
}

/** The stored projects and files, as the database has them. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('flatspace')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const all = <T>(table: string) =>
      new Promise<T[]>((resolve, reject) => {
        const request = database.transaction(table).objectStore(table).getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    const projects = await all<{ name: string; data: Record<string, unknown> }>('projects')
    const files = await all<{ id: string; file: Blob }>('assets')
    const assets = await Promise.all(
      files.map(async ({ id, file }) => ({ id, type: file.type, text: await file.text() })),
    )
    database.close()
    return { projects, assets }
  })

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => {
    throw error
  })
})

test('a reload keeps everything, also right after a change', async ({ page }, info) => {
  await page.goto('/?sample=furnished')
  await expect(boxes(page).first()).toBeVisible()
  const count = await boxes(page).count()
  await showProjects(page)
  await panel(page).getByRole('button', { name: 'Save as my project' }).click()
  await expect(openRow(page)).toHaveCount(1)
  await expect(openRow(page).locator('img')).toBeVisible()
  await page.screenshot({ path: info.outputPath('projects.png') })

  await addBox(page)
  await expect(boxes(page)).toHaveCount(count + 1)
  // Without waiting until it is saved.
  await page.reload()
  await expect(boxes(page)).toHaveCount(count + 1)
})

test('switch between projects, rename, duplicate and delete', async ({ page }, info) => {
  await page.goto('/')
  await addBox(page)
  await saved(page)
  await showProjects(page)
  await rename(page, 'Unnamed', 'First')

  await panel(page).getByRole('button', { name: 'New' }).click()
  await expect(openRow(page)).toContainText('My flat')
  await expect(boxes(page)).toHaveCount(0)
  await addBox(page)
  await addBox(page)
  await expect(boxes(page)).toHaveCount(2)

  // At once, so the last change is still waiting to be saved.
  await panel(page).getByRole('button', { name: 'First' }).first().click()
  await expect(openRow(page)).toContainText('First')
  await expect(boxes(page)).toHaveCount(1)
  // It was opened last, although the other one was changed last.
  await page.reload()
  await expect(boxes(page)).toHaveCount(1)

  await showProjects(page)
  await choose(page, 'My flat', 'Duplicate')
  await expect(rows(page)).toHaveCount(3)
  await rename(page, 'My flat (2)', 'Copy')
  await choose(page, 'Copy', 'Delete')
  await page.screenshot({ path: info.outputPath('delete.png') })
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(rows(page)).toHaveCount(3)

  // Deleting the open project shows another one.
  await choose(page, 'First', 'Delete')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await expect(rows(page)).toHaveCount(2)
  await expect(boxes(page)).toHaveCount(2)
})

test('export and import give an equal project with its files', async ({ page }, info) => {
  await page.goto('/?sample=awkward')
  await showProjects(page)
  await panel(page).getByRole('button', { name: 'Save as my project' }).click()
  await expect(openRow(page)).toHaveCount(1)
  // No interface adds files yet, so put one into the database like an import does.
  await page.evaluate(async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"/>'
    const file = new Blob([svg], { type: 'image/svg+xml' })
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const assetId = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('')
    const request = indexedDB.open('flatspace')
    const database = await new Promise<IDBDatabase>((resolve) => {
      request.onsuccess = () => resolve(request.result)
    })
    const change = database.transaction(['projects', 'assets'], 'readwrite')
    change.objectStore('assets').put({ id: assetId, file, addedAt: Date.now() })
    const projects = change.objectStore('projects')
    const all = projects.getAll()
    all.onsuccess = () => {
      const [project] = all.result
      project.data.levels[0].underlay = {
        assetId,
        mmPerPixel: 10,
        rotation: 0,
        offset: { x: 0, y: 0 },
      }
      projects.put(project)
    }
    await new Promise((resolve) => {
      change.oncomplete = resolve
    })
    database.close()
  })
  await page.reload()
  await showProjects(page)
  const before = await stored(page)
  const original = before.projects[0]?.data
  expect(before.assets).toHaveLength(1)

  const download = page.waitForEvent('download')
  await choose(page, String(original?.name), 'Export')
  const file = await download
  expect(file.suggestedFilename()).toMatch(/\.flatspace$/)
  const path = info.outputPath('home.flatspace')
  await file.saveAs(path)
  expect((await readFile(path)).subarray(0, 2).toString()).toBe('PK')
  await expect(panel(page).getByText(/is up to date/)).toBeVisible()

  // Like another computer: nothing is stored there yet.
  const context = await page.context().browser()?.newContext()
  if (!context) throw new Error('No browser')
  const other = await context.newPage()
  await other.goto(page.url())
  await showProjects(other)
  await other.getByLabel('Flatspace file').setInputFiles(path)
  await expect(openRow(other)).toContainText(String(original?.name))
  const after = await stored(other)
  expect(after.projects).toHaveLength(1)
  expect({ ...after.projects[0]?.data, id: original?.id }).toEqual(original)
  expect(after.assets).toEqual(before.assets)

  await other.getByLabel('Flatspace file').setInputFiles({
    name: 'photo.flatspace',
    mimeType: '',
    buffer: Buffer.from('not a project'),
  })
  await expect(other.getByRole('alert')).toHaveText('This is not a Flatspace file.')
  await expect(rows(other)).toHaveCount(1)
  await context.close()
})

test('a second tab with the same project follows the first', async ({ page, context }) => {
  await page.goto('/')
  await addBox(page)
  await saved(page)
  const second = await context.newPage()
  await second.goto('/')
  await expect(boxes(second)).toHaveCount(1)
  await addBox(page)
  await expect(boxes(second)).toHaveCount(2)
  await addBox(second)
  await expect(boxes(page)).toHaveCount(3)
  await saved(second)
  expect((await stored(page)).projects).toHaveLength(1)
})

test('a project of the first published version still opens', async ({ page }) => {
  await page.goto('/')
  await addBox(page)
  await saved(page)
  // That version wrote only these fields.
  await page.evaluate(async () => {
    const request = indexedDB.open('flatspace')
    const database = await new Promise<IDBDatabase>((resolve) => {
      request.onsuccess = () => resolve(request.result)
    })
    const change = database.transaction('projects', 'readwrite')
    const projects = change.objectStore('projects')
    const all = projects.getAll()
    all.onsuccess = () => {
      const { id, name, updatedAt, data } = all.result[0]
      projects.put({ id, name, updatedAt, data })
    }
    await new Promise((resolve) => {
      change.oncomplete = resolve
    })
    database.close()
    sessionStorage.clear()
  })
  await page.reload()
  await expect(boxes(page)).toHaveCount(1)
  await addBox(page)
  await saved(page)
  await page.reload()
  await expect(boxes(page)).toHaveCount(2)
})

test('on a narrow screen the list is a panel and covers no other button', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/')
  await expect(panel(page).getByRole('button', { name: 'New' })).toBeAttached()
  await expect(page.getByRole('button', { name: 'Projects', exact: true })).toHaveCount(0)
  // Checks that nothing lies on top of it, without opening the 3D view.
  await page.getByRole('button', { name: 'Walk' }).click({ trial: true })
  await page.setViewportSize({ width: 720, height: 640 })
  await expect(page.getByRole('button', { name: 'Projects', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Fly' }).click({ trial: true })
})

test('a picture of the 3D view that is still loading says so', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/assets/SceneView-*.js', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/?sample=rectangle')
  await showProjects(page)
  await page.getByRole('button', { name: 'Walk', exact: true }).click()
  await panel(page).getByRole('button', { name: 'Export 3D view as PNG' }).click()
  await expect(page.getByText("The 3D view isn't ready for a picture yet")).toBeVisible()
  await expect(page.getByText(/could not be stored/)).toHaveCount(0)
  release()
  await expect(page.locator('canvas')).toBeVisible()
  // The camera is placed once the view can draw.
  await expect(page.locator('[data-marker][transform]')).toHaveCount(1)
  const download = page.waitForEvent('download')
  await panel(page).getByRole('button', { name: 'Export 3D view as PNG' }).click()
  expect((await download).suggestedFilename()).toBe('flatspace.png')
})
