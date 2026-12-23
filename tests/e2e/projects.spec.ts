import type { Page } from '@playwright/test'
import { expect, setSize, test } from './launch'

const list = (page: Page) => page.getByRole('complementary').first()
const row = (page: Page, name: string) => list(page).getByRole('button', { name: new RegExp(`^${name}\\b`) })
const names = (page: Page) =>
  list(page)
    .locator('[data-project]')
    .evaluateAll((rows) => rows.map((element) => element.getAttribute('title')))
const title = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })

test('the list says type, status and health of every project', async ({ page }) => {
  await expect(row(page, 'Nimbus')).toHaveAccessibleName('Nimbus 142 ms, Website, Production, Online')
  await expect(row(page, 'Nimbus')).toContainText('142 ms')
  await expect(row(page, 'Halyard')).toHaveAccessibleName('Halyard, Desktop app, Planned, Not monitored')
  await expect(list(page).getByRole('heading', { name: 'Production 7' })).toBeVisible()
})

test('search and filters work together, and Esc clears the search', async ({ page }) => {
  await page.keyboard.press('/')
  await page.keyboard.type('vps-alpha')
  await expect.poll(() => names(page)).toEqual(['Beacon', 'Fathom', 'Nimbus', 'Papertrail', 'Marrow Reading Tracker'])
  // In a low window the filters wait behind a button.
  const toggle = list(page).getByRole('button', { name: 'Filters' })
  if (await toggle.isVisible()) await toggle.click()
  await list(page).getByRole('combobox', { name: 'Filter by type' }).selectOption('Mobile app')
  await expect.poll(() => names(page)).toEqual(['Papertrail', 'Marrow Reading Tracker'])
  await expect(title(page)).toHaveText('Papertrail')
  await list(page).getByRole('button', { name: 'Testing 1' }).click()
  await expect.poll(() => names(page)).toEqual(['Marrow Reading Tracker'])
  await page.getByRole('textbox', { name: 'Search projects' }).press('Escape')
  await expect.poll(() => names(page)).toEqual(['Marrow Reading Tracker'])
  await list(page).getByRole('button', { name: 'Testing 1' }).click()
  await list(page).getByRole('combobox', { name: 'Filter by type' }).selectOption('All types')
  await expect.poll(async () => (await names(page)).length).toBe(15)
})

for (const [width, height] of [[1340, 810], [800, 560]] as const) {
  test(`an unknown search says so, at ${width}×${height}`, async ({ page }) => {
    await setSize(page, width, height)
    // In a compact window the field is only an icon until it is used.
    await page.keyboard.press('/')
    await page.keyboard.type('zzz')
    await expect(page.getByRole('textbox', { name: 'Search projects' })).toHaveValue('zzz')
    await expect(page.getByText('No project matches.')).toBeVisible()
  })
}

test('the arrow keys move through the list', async ({ page }) => {
  await row(page, 'Beacon').click()
  await page.keyboard.press('ArrowDown')
  await expect(title(page)).toHaveText('Fathom')
  await expect(row(page, 'Fathom')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(title(page)).toHaveText('Beacon')
})

test('an idea needs only a name and Enter', async ({ page }) => {
  await page.getByRole('button', { name: 'Add project' }).click()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Write a name first.')).toBeVisible()
  await page.keyboard.type('Paper lantern')
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText('Paper lantern')
  await expect(row(page, 'Paper lantern')).toHaveAccessibleName('Paper lantern, Website, Planned, Not monitored')
})

test('a new repository can be added or ignored', async ({ page }) => {
  await list(page).getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('shoreline-notes')
  await page.keyboard.press('Escape')
  await list(page).getByRole('button', { name: 'Ignore' }).click()
  await expect(page.getByText('is new')).toBeHidden()
  await page.keyboard.press('Control+4')
  await list(page).getByRole('button', { name: 'Data' }).click()
  await page.getByRole('button', { name: 'Stop ignoring' }).click()
  await page.keyboard.press('Control+1')
  await expect(page.getByText('is new')).toBeVisible()
})

test('notes are Markdown, cannot run code, and cancel leaves them as they were', async ({ page }) => {
  await row(page, 'Fathom').click()
  await page.getByRole('button', { name: 'Write a note' }).click()
  await expect(page.getByText('Don’t write passwords or tokens here')).toBeVisible()
  await page
    .getByRole('textbox', { name: 'Notes' })
    .fill('## Steps\n**bold** <img src=x onerror="window.hacked=1"><script>window.hacked=1</script>\n\n[bad](javascript:alert(1)) [good](https://project.example.com)')
  await page.getByRole('button', { name: 'Save' }).click()
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Steps' })).toBeVisible()
  await expect(main.locator('strong', { hasText: 'bold' })).toBeVisible()
  await expect(main.locator('.notes img, .notes script')).toHaveCount(0)
  await expect(main.getByRole('link')).toHaveText(['good'])
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false)

  await page.getByRole('button', { name: 'Edit notes' }).click()
  await page.getByRole('textbox', { name: 'Notes' }).fill('lost')
  await page.keyboard.press('Escape')
  await expect(main.getByText('lost')).toBeHidden()
})

test('every field of a project can be edited, and wrong ones are explained', async ({ page }) => {
  await row(page, 'Orbit').click()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Orbit two')
  await page.getByRole('button', { name: 'Testing', exact: true }).last().click()
  await page.getByRole('textbox', { name: 'Description' }).fill('A small moon.')
  await page.getByRole('button', { name: 'Web address' }).click()
  await page.getByRole('textbox', { name: 'Address to check' }).fill('project.example.com')
  await page.getByRole('combobox', { name: 'Server', exact: true }).selectOption('vps-beta')
  await page.getByRole('button', { name: 'By hand' }).click()
  await page.getByRole('textbox', { name: 'Version number' }).fill('0.2.0')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Write a full address')).toBeVisible()
  await page.getByRole('textbox', { name: 'Address to check' }).fill('https://project.example.com')
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(title(page)).toHaveText('Orbit two')
  await expect(page.getByText('A small moon.')).toBeVisible()
  await expect(page.getByText('0.2.0')).toBeVisible()
  await expect(row(page, 'Orbit two')).toHaveAccessibleName('Orbit two Unknown, Mobile app, Testing')
})

test('deleting asks first', async ({ page }) => {
  await row(page, 'Pico').click()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('button', { name: 'Delete project' }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Delete project' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(row(page, 'Beacon')).toBeVisible()
  await expect(row(page, 'Pico')).toHaveCount(0)
})

test('Italian is applied at once', async ({ page }) => {
  await page.keyboard.press('Control+4')
  await page.getByRole('button', { name: 'Italiano' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Generali')
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('it')
  await page.keyboard.press('Control+1')
  await page.keyboard.press('/')
  await page.keyboard.type('sito web')
  await expect(row(page, 'Nimbus')).toHaveAccessibleName('Nimbus 142 ms, Sito web, In produzione, Online')
})

test.describe('with one project down', () => {
  test.use({ switches: ['--demo=down', '--now=2027-03-03T14:32:00'] })
  test('opens on it', async ({ page }) => {
    await expect(title(page)).toHaveText('Moonbot')
    await expect(page.getByText('No answer since 14:09 today.')).toBeVisible()
  })
})

test.describe('without a network', () => {
  test.use({ switches: ['--demo=offline', '--now=2027-03-03T14:32:00'] })
  test('nothing is called down', async ({ page }) => {
    await expect(page.getByText('No connection', { exact: true })).toBeVisible()
    await expect(list(page).getByRole('button', { name: /Down$/ })).toHaveCount(0)
    await expect(row(page, 'Nimbus')).toHaveAccessibleName(/Unknown$/)
  })
})

test.describe('the first time', () => {
  test.use({ switches: [] })
  test('demo mode is one click away, and can be left', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Connect your data')
    await page.getByRole('button', { name: 'Try demo mode' }).click()
    await expect(row(page, 'Moonbot')).toBeVisible()
    await page.keyboard.press('Control+4')
    await page.getByRole('switch', { name: 'Demo mode' }).click()
    await page.keyboard.press('Control+1')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add your first project.')
  })
})
