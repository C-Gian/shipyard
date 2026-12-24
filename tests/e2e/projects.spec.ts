import type { Page } from '@playwright/test'
import { expect, setSize, test } from './launch'

const list = (page: Page) => page.getByRole('complementary').first()
const row = (page: Page, name: string) => list(page).getByRole('button', { name: new RegExp(`^${name}\\b`) })
const names = (page: Page) =>
  list(page)
    .locator('[data-project]')
    .evaluateAll((rows) => rows.map((element) => element.getAttribute('title')))
const main = (page: Page) => page.getByRole('main')
const title = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })

test('the list says type, status and health of every project', async ({ page }) => {
  await expect(row(page, 'Nimbus')).toHaveAccessibleName('Nimbus 142 ms, Website, Production, Online')
  await expect(row(page, 'Nimbus')).toContainText('142 ms')
  await expect(row(page, 'Halyard')).toHaveAccessibleName('Halyard, Desktop app, Planned, Not monitored')
  await expect(list(page).getByRole('heading', { name: 'Production 7' })).toBeVisible()
})

test('the search finds names, types and notes, and Esc clears it', async ({ page }) => {
  await page.keyboard.press('/')
  await page.keyboard.type('mobile app')
  await expect.poll(() => names(page)).toEqual(['Papertrail', 'Marrow Reading Tracker', 'Orbit'])
  await expect(title(page)).toHaveText('Papertrail')
  await page.getByRole('textbox', { name: 'Search projects' }).press('Escape')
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

test('notes are Markdown, cannot run code, and cancel leaves them as they were', async ({ page }) => {
  await row(page, 'Fathom').click()
  await page.getByRole('button', { name: 'Write a note' }).click()
  await expect(page.getByText('Don’t write passwords or tokens here')).toBeVisible()
  await page
    .getByRole('textbox', { name: 'Notes' })
    .fill('## Steps\n**bold** <img src=x onerror="window.hacked=1"><script>window.hacked=1</script>\n\n[bad](javascript:alert(1)) [good](https://project.example.com)')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(main(page).getByRole('heading', { name: 'Steps' })).toBeVisible()
  await expect(main(page).locator('strong', { hasText: 'bold' })).toBeVisible()
  await expect(main(page).locator('.notes img, .notes script')).toHaveCount(0)
  await expect(main(page).getByRole('link')).toHaveText(['good'])
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false)

  await page.getByRole('button', { name: 'Edit notes' }).click()
  await page.getByRole('textbox', { name: 'Notes' }).fill('lost')
  await page.keyboard.press('Escape')
  await expect(main(page).getByText('lost')).toBeHidden()
})

/** What a form asks, in order: every label, and the choices of every group. */
const fields = (page: Page) =>
  main(page).evaluate((element) =>
    [...element.querySelectorAll('form label, form legend, form [role="group"] button')].map((each) => each.textContent.trim())
  )

test('Add and Edit are the same form, and Edit is filled in', async ({ page }) => {
  await row(page, 'Pico').click()
  await page.getByRole('button', { name: 'Edit project' }).click()
  const edit = await fields(page)
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Pico')
  await expect(page.getByRole('button', { name: 'Planned', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Delete project' })).toBeVisible()

  await page.getByRole('button', { name: 'Add project' }).click()
  await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('')
  // With a repository, both also ask where the version comes from.
  await page.getByRole('textbox', { name: 'Repository on GitHub' }).fill('example/pico')
  expect(edit.length).toBeGreaterThan(15)
  expect(await fields(page)).toEqual(edit)
  await expect(page.getByRole('button', { name: 'Delete project' })).toHaveCount(0)
})

test('every field of a project can be edited, and wrong ones are explained', async ({ page }) => {
  await row(page, 'Orbit').click()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Orbit two')
  await page.getByRole('button', { name: 'Testing', exact: true }).click()
  await page.getByRole('textbox', { name: 'Description' }).fill('A small moon.')
  await page.getByRole('button', { name: 'Web address' }).click()
  await page.getByRole('textbox', { name: 'Address to check' }).fill('project.example.com')
  await page.getByRole('textbox', { name: 'Repository on GitHub' }).fill('example/orbit')
  await page.getByRole('textbox', { name: 'Version number' }).fill('0.2.0')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Write a full address')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Address to check' })).toBeFocused()
  await page.getByRole('textbox', { name: 'Address to check' }).fill('https://project.example.com')
  await page.getByRole('button', { name: 'Save' }).click()

  await expect(title(page)).toHaveText('Orbit two')
  await expect(page.getByText('A small moon.')).toBeVisible()
  await expect(page.getByText('Version 0.2.0')).toBeVisible()
  await expect(main(page).getByRole('button', { name: 'Repository' })).toBeVisible()
  await expect(row(page, 'Orbit two')).toHaveAccessibleName('Orbit two Not sure, Mobile app, Testing')
})

test('costs are added, changed and removed in the form, and seen in the project', async ({ page }) => {
  await row(page, 'Pico').click()
  await expect(main(page).getByText('No costs.')).toBeVisible()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await expect(page.getByText('If more projects share a cost, write it in only one of them.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Add a cost' }).click()
  await page.keyboard.type('Database')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Write an amount, for example 9.99')).toBeVisible()
  await expect(page.getByText('Choose a date.')).toBeVisible()
  const cost = page.getByRole('group', { name: 'Database' })
  await cost.getByLabel('Amount, in euros').fill('4,50')
  await cost.getByLabel('Next renewal').fill('2027-03-28')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(main(page).getByText('€4.50 a month')).toBeVisible()
  await expect(main(page).getByText('Renews 28 March')).toBeVisible()

  await page.getByRole('button', { name: 'Edit project' }).click()
  await cost.getByLabel('Paid every').selectOption('Year')
  await cost.getByRole('switch', { name: 'Paid from credit' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(main(page).getByText('€4.50 a year')).toBeVisible()
  await expect(main(page).getByText('Renews 28 March, paid separately')).toBeVisible()

  // Cancel leaves it, Save removes it.
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('button', { name: 'Remove Database' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(main(page).getByText('€4.50 a year')).toBeVisible()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('button', { name: 'Remove Database' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(main(page).getByText('No costs.')).toBeVisible()
})

test('deleting asks first', async ({ page }) => {
  await row(page, 'Pico').click()
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('button', { name: 'Delete project' }).click()
  await expect(page.getByText('Delete Pico, with its notes and costs?', { exact: false })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(row(page, 'Pico')).toBeVisible()
  await page.getByRole('button', { name: 'Delete project' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(row(page, 'Beacon')).toBeVisible()
  await expect(row(page, 'Pico')).toHaveCount(0)
})

test('Italian is applied at once', async ({ page }) => {
  await page.keyboard.press('Control+3')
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
    await expect(page.getByText('Moonbot hasn’t answered since 14:09 today.', { exact: false })).toBeVisible()
  })
})

test.describe('without a network', () => {
  test.use({ switches: ['--demo=offline', '--now=2027-03-03T14:32:00'] })
  test('nothing is called down', async ({ page }) => {
    await expect(page.getByText('This PC is offline')).toBeVisible()
    await expect(list(page).getByRole('button', { name: /Down$/ })).toHaveCount(0)
    await expect(row(page, 'Nimbus')).toHaveAccessibleName(/Not sure/)
  })
})

test.describe('the first time', () => {
  test.use({ switches: [] })
  test('demo mode is one click away, and can be left', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Connect your data' })).toBeVisible()
    await page.getByRole('button', { name: 'Try demo mode' }).click()
    await expect(row(page, 'Moonbot')).toBeVisible()
    await page.keyboard.press('Control+3')
    await page.getByRole('switch', { name: 'Demo mode' }).click()
    await page.keyboard.press('Control+1')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add your first project')
  })
})
