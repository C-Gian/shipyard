import type { Page } from '@playwright/test'
import { expect, setSize, test } from './launch'

// 3 March 2027, nothing entered yet.
test.use({ switches: ['--demo=empty', '--now=2027-03-03T14:32:00', '--force-device-scale-factor=1'] })

const side = (page: Page) => page.getByRole('complementary').first()
const warning = (page: Page) => page.locator('[data-credit-warning]')
const toneOf = (page: Page) => warning(page).evaluate((element) => getComputedStyle(element).color)

async function picture(page: Page, name: string): Promise<void> {
  if (!process.env['SCREENSHOTS']) return
  await setSize(page, 1340, 810)
  await page.mouse.move(0, 809)
  await page.screenshot({ path: `docs/screenshots/${name}.png`, animations: 'disabled' })
}
async function addServer(page: Page, name: string, cost: string, date: string): Promise<void> {
  await page.getByRole('main').or(side(page)).getByRole('button', { name: 'Add server' }).first().click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  await page.getByRole('textbox', { name: 'Cost per month, in euros' }).fill(cost)
  await page.getByLabel('Renewal date').fill(date)
  await page.getByRole('main').getByRole('button', { name: 'Add server' }).click()
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(name)
}
async function editRenewal(page: Page, name: string, date: string): Promise<void> {
  await page.keyboard.press('Control+2')
  await side(page).getByRole('button', { name: new RegExp(`^${name}`) }).click()
  await page.getByRole('button', { name: 'Edit server' }).click()
  await page.getByLabel('Renewal date').fill(date)
  await expect(page.getByText('A new cost or date also changes the estimated balance.')).toBeVisible()
}
async function setBalance(page: Page, button: string, field: string, amount: string, save: string): Promise<void> {
  await side(page).getByRole('button', { name: button }).click()
  await page.getByRole('textbox', { name: field }).fill(amount)
  await page.getByRole('button', { name: save }).click()
  await expect(page.getByRole('textbox', { name: field })).toBeHidden()
}

test('from the first server to the warnings, a top-up and a correction', async ({ page }) => {
  await page.keyboard.press('Control+2')
  await expect(page.getByText('Add your first server.')).toBeVisible()
  await picture(page, 'servers-empty')
  await addServer(page, 'vps-alpha', '10', '2027-03-20')

  await page.keyboard.press('Control+3')
  await expect(page.getByText('No balance yet')).toBeVisible()
  await expect(warning(page)).toHaveCount(0)
  await picture(page, 'credit-no-balance')

  // Prices without VAT: 10 euros are 12.20.
  await page.getByRole('button', { name: 'VAT: Change' }).click()
  await page.getByRole('button', { name: 'Added to prices' }).click()
  await page.getByRole('textbox', { name: 'VAT rate, %' }).fill('22')
  await picture(page, 'credit-vat')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Prices plus 22% VAT')).toBeVisible()
  await expect(page.getByRole('main').getByText('€12.20').first()).toBeVisible()

  // 17 days left: amber, on every page but Credit, which says it itself.
  await setBalance(page, 'Enter balance', 'Balance shown by your provider, in euros', '5', 'Save balance')
  await expect(side(page).getByText('Top up at least €7.20 before 20 March, or vps-\u2060alpha won’t renew.')).toBeVisible()
  await expect(warning(page)).toHaveCount(0)
  for (const key of ['1', '2', '4']) {
    await page.keyboard.press(`Control+${key}`)
    await expect(warning(page)).toContainText('Top up at least €7.20 before 20 March, or vps-\u2060alpha won’t renew.')
  }
  const amber = await toneOf(page)

  // The date corrected by hand: 12 days left, red.
  await editRenewal(page, 'vps-alpha', '2027-03-15')
  await picture(page, 'server-edit')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(warning(page)).toContainText('before 15 March')
  await expect.poll(() => toneOf(page)).not.toBe(amber)
  await picture(page, 'credit-warning-red')

  // Exactly the amount suggested is enough, and the next one is far away.
  await page.keyboard.press('Control+3')
  await side(page).getByRole('button', { name: 'I topped up' }).click()
  await picture(page, 'credit-top-up')
  await page.keyboard.press('Escape')
  await setBalance(page, 'I topped up', 'Amount added, in euros', '7,20', 'Add to balance')
  await expect(side(page).getByText('€12.20', { exact: true }).first()).toBeVisible()
  await page.keyboard.press('Control+1')
  await expect(warning(page)).toHaveCount(0)

  await page.keyboard.press('Control+3')
  await setBalance(page, 'Correct balance', 'Balance shown by your provider, in euros', '100', 'Save balance')
  await expect(side(page).getByText('€100.00', { exact: true })).toBeVisible()
  await expect(side(page).getByText('Calculated from the balance of 3 March.')).toBeVisible()
})

test('a balance entered today already counts past renewals, and the 31st is remembered', async ({ page }) => {
  await page.keyboard.press('Control+2')
  await addServer(page, 'vps-alpha', '10', '2027-01-31')
  await page.keyboard.press('Control+3')
  // Today is after 31 January and 28 February: a balance entered today already counts them.
  await setBalance(page, 'Enter balance', 'Balance shown by your provider, in euros', '50', 'Save balance')
  await expect(side(page).getByText('€50.00', { exact: true })).toBeVisible()
  const dates = await page.getByRole('main').getByRole('row').locator('td:first-child').allTextContents()
  expect(dates).toEqual(['31 Mar', '30 Apr', '31 May', '30 Jun', '31 Jul'])
})

test('wrong amounts are explained, and a server in use cannot be deleted', async ({ page }) => {
  await page.keyboard.press('Control+2')
  await page.getByRole('main').getByRole('button', { name: 'Add server' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('vps-alpha')
  await page.getByRole('textbox', { name: 'Cost per month, in euros' }).fill('ten')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Write an amount, for example 9.99')).toBeVisible()
  await page.getByRole('textbox', { name: 'Cost per month, in euros' }).fill('10')
  await page.getByLabel('Renewal date').fill('2027-03-20')
  await page.keyboard.press('Enter')

  await page.keyboard.press('Control+1')
  await page.getByRole('banner').getByRole('button', { name: 'Add project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Paper lantern')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('main').getByRole('combobox', { name: 'Server' }).selectOption('vps-alpha')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('main').getByText('vps-alpha')).toBeVisible()

  await page.keyboard.press('Control+2')
  await side(page).getByRole('button', { name: /^vps-alpha/ }).click()
  await page.getByRole('button', { name: 'Edit server' }).click()
  await page.getByRole('button', { name: 'Delete server' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.keyboard.press('Control+2')
  await expect(side(page).getByRole('button', { name: /^vps-alpha/ })).toBeVisible()
})

test.describe('the chart', () => {
  test.use({ switches: ['--demo=down', '--now=2027-03-03T14:32:00'] })
  test('no amount or date covers another one', async ({ page }) => {
    await page.keyboard.press('Control+3')
    for (const [width, height] of [[800, 560], [1000, 600], [1340, 810], [2560, 1440]] as const) {
      await setSize(page, width, height)
      await expect(page.getByRole('img', { name: /Balance after each renewal/ })).toBeVisible()
      const covered = await page.evaluate(() => {
        const texts = [...document.querySelectorAll('[aria-label^="Balance after each renewal"] span')].filter((e) => e.children.length === 0)
        const boxes = texts.map((e) => ({ text: e.textContent, box: e.getBoundingClientRect() }))
        return boxes.flatMap((a, i) =>
          boxes.slice(i + 1).flatMap((b) =>
            a.box.left < b.box.right && b.box.left < a.box.right && a.box.top + 3 < b.box.bottom && b.box.top + 3 < a.box.bottom
              ? [`${a.text} and ${b.text}`]
              : []
          )
        )
      })
      expect(covered, `${width}×${height}`).toEqual([])
    }
  })
})
