/** Where things are in the interface, so that only this file changes when they move. */
import { expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

export const showPlan = (page: Page) => button(page, 'Plan').click()

/** From the plan or from the other way of moving. */
export async function show3d(page: Page, move: 'Walk' | 'Fly' = 'Walk') {
  await button(page, '3D').click()
  await button(page, move).click()
}

const projects = (page: Page) => page.getByRole('region', { name: 'Projects', exact: true })

/** The open project menu covers a part of the left panel. */
async function closeProjects(page: Page) {
  if (!(await projects(page).isVisible())) return
  await page.keyboard.press('Escape')
  await expect(projects(page)).toHaveCount(0)
}

/** Drawing tools, tracing a picture, rooms and new walls. */
export async function showBuild(page: Page) {
  await closeProjects(page)
  await page.getByRole('tab', { name: 'Build' }).click()
}

type Shelf = 'Furniture' | 'Kitchen' | 'Lamps' | 'Decor' | 'My models'

export async function showFurnish(page: Page, shelf: Shelf = 'Furniture') {
  await closeProjects(page)
  await page.getByRole('tab', { name: 'Furnish' }).click()
  await button(page, shelf).click()
}

/** Opens what belongs to a button in the bar of the 3D view. */
export async function showScene(page: Page, name: 'Light' | 'Camera' | 'Quality') {
  if (!(await page.getByRole('region', { name, exact: true }).isVisible()))
    await button(page, name).click()
}

/** North, the season and the details of the sun. */
export async function showSunDetails(page: Page) {
  await showScene(page, 'Light')
  const light = page.getByRole('region', { name: 'Light', exact: true })
  if (!(await light.getByLabel('North', { exact: true }).isVisible()))
    await light.getByText('More', { exact: true }).click()
}

/** The button with the name of the open project. */
export const projectMenu = (page: Page) => page.getByRole('button', { name: /^Projects, open/ })

export async function showProjects(page: Page) {
  if (!(await projects(page).isVisible())) await projectMenu(page).click()
}

/** One of the pictures of materials in the panel of what is selected. */
export const material = (page: Page, name: string) =>
  page
    .getByRole('group', { name: 'Material', exact: true })
    .getByRole('button', { name, exact: true })
