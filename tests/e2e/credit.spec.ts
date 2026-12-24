import type { Page } from '@playwright/test'
import { expect, setSize, test } from './launch'

// 3 March 2027, nothing entered yet.
test.use({ switches: ['--demo=empty', '--now=2027-03-03T14:32:00', '--force-device-scale-factor=1'] })

const main = (page: Page) => page.getByRole('main')
const side = (page: Page) => page.getByRole('complementary')
const verdict = (page: Page) => main(page).getByRole('heading', { level: 2 }).first()
const warning = (page: Page) => page.locator('[data-warning="credit"]')
const renewals = (page: Page) => main(page).getByRole('listitem')

interface Written {
  name: string
  amount: string
  date: string
  yearly?: true
  separately?: true
}
async function addCost(page: Page, { name, amount, date, yearly, separately }: Written): Promise<void> {
  await page.getByRole('button', { name: 'Add a cost' }).click()
  const cost = page.getByRole('group', { name: 'New cost' })
  await cost.getByLabel('Amount, in euros').fill(amount)
  await cost.getByLabel('Next renewal').fill(date)
  if (yearly) await cost.getByLabel('Paid every').selectOption('Year')
  await expect(cost.getByRole('switch', { name: 'Paid from credit' })).toBeChecked()
  if (separately) await cost.getByRole('switch', { name: 'Paid from credit' }).click()
  await cost.getByLabel('Cost', { exact: true }).fill(name)
}
async function addProject(page: Page, name: string, costs: Written[]): Promise<void> {
  await page.keyboard.press('Control+1')
  await page.getByRole('button', { name: 'Add project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  for (const cost of costs) await addCost(page, cost)
  await main(page).getByRole('button', { name: 'Add project' }).click()
  await expect(main(page).getByRole('heading', { level: 1 })).toHaveText(name)
}
async function setBalance(page: Page, button: string, field: string, amount: string, save: string): Promise<void> {
  await side(page).getByRole('button', { name: button }).click()
  await page.getByRole('textbox', { name: field }).fill(amount)
  await page.getByRole('button', { name: save }).click()
  await expect(page.getByRole('textbox', { name: field })).toBeHidden()
}
const enterBalance = (page: Page, amount: string) =>
  setBalance(page, 'Enter balance', 'Balance shown by your provider, in euros', amount, 'Save balance')

test('from the first cost to the warnings, a top-up and a correction', async ({ page }) => {
  await page.keyboard.press('Control+2')
  await expect(verdict(page)).toHaveText('No costs yet')
  await addProject(page, 'Nimbus', [
    { name: 'VPS', amount: '10', date: '2027-03-20' },
    { name: 'Domain', amount: '12', date: '2027-03-10', yearly: true, separately: true }
  ])
  await expect(main(page).getByText('€10.00 a month')).toBeVisible()
  await expect(main(page).getByText('Renews 10 March, paid separately')).toBeVisible()

  await page.keyboard.press('Control+2')
  await expect(verdict(page)).toHaveText('How much credit do you have?')
  await expect(warning(page)).toHaveCount(0)

  // Prices without VAT: 10 euros are 12.20, and a twelfth of 14.64 is 1.22.
  await page.getByRole('button', { name: 'VAT: Change' }).click()
  await page.getByRole('button', { name: 'Added to prices' }).click()
  await page.getByRole('textbox', { name: 'VAT rate, %' }).fill('22')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Prices plus 22% VAT')).toBeVisible()
  await expect(side(page).getByText('€13.42')).toHaveCount(2)

  // The domain comes first, but the credit does not pay for it.
  await enterBalance(page, '5')
  await expect(verdict(page)).toHaveText('Credit runs out on 20 March: Nimbus, VPS won’t renew')
  await expect(main(page).getByText('Add at least €7.20 before then.')).toBeVisible()
  await expect(renewals(page).nth(0)).toContainText('€5.00')
  await expect(renewals(page).nth(1)).toContainText('10 March')
  await expect(renewals(page).nth(1)).toContainText('€5.00')
  await expect(renewals(page).nth(1)).toContainText('Paid separately')
  await expect(renewals(page).nth(2)).toContainText('−€7.20')
  await expect(renewals(page).nth(2)).toContainText('Nimbus')
  await expect(renewals(page).nth(2)).toContainText('VPS, €12.20')
  await expect(page.locator('[data-uncovered]')).toHaveCount(1)
  await expect(renewals(page).nth(2)).toContainText('Not covered')

  // 17 days left: amber, on every page but Credit, which says it itself.
  await expect(warning(page)).toHaveCount(0)
  for (const key of ['1', '3']) {
    await page.keyboard.press(`Control+${key}`)
    await expect(warning(page)).toContainText('Credit runs out on 20 March: Nimbus, VPS won’t renew. Add at least €7.20.')
    await expect(warning(page)).toHaveClass(/text-slow/)
  }

  // The date corrected by hand: 7 days left, red.
  await page.keyboard.press('Control+1')
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('group', { name: 'VPS' }).getByLabel('Next renewal').fill('2027-03-10')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(warning(page)).toContainText('Credit runs out on 10 March')
  await expect(warning(page)).toHaveClass(/text-down/)

  // Exactly the amount suggested is enough, and the next one is far away.
  await page.keyboard.press('Control+2')
  await setBalance(page, 'I topped up', 'Amount added, in euros', '7,20', 'Add to balance')
  await expect(side(page).getByText('€12.20', { exact: true }).first()).toBeVisible()
  await expect(verdict(page)).toContainText('Credit runs out on 10 April')
  await setBalance(page, 'Correct balance', 'Balance shown by your provider, in euros', '1000', 'Save balance')
  await expect(side(page).getByText('€1,000.00', { exact: true })).toBeVisible()
  await expect(side(page).getByText('Calculated from the balance of 3 March.')).toBeVisible()
  await expect(verdict(page)).toHaveText('Everything is covered')
  await page.keyboard.press('Control+1')
  await expect(warning(page)).toHaveCount(0)
})

test('a balance entered today already counts past renewals, and the 31st is remembered', async ({ page }) => {
  await addProject(page, 'Nimbus', [{ name: 'VPS', amount: '10', date: '2027-01-31' }])
  await page.keyboard.press('Control+2')
  await enterBalance(page, '500')
  await expect(side(page).getByText('€500.00', { exact: true })).toBeVisible()
  await setSize(page, 1340, 810)
  await expect(main(page).getByRole('heading', { level: 3 })).toHaveText([
    'Today',
    '31 March',
    '30 April',
    '31 May',
    '30 June',
    '31 July'
  ])
})

test('the first renewal that is not covered is shown even when it is far away', async ({ page }) => {
  await addProject(page, 'Nimbus', [{ name: 'VPS', amount: '10', date: '2027-03-14' }])
  await page.keyboard.press('Control+2')
  await enterBalance(page, '105')
  for (const [width, columns] of [[800, 3], [1340, 5], [2560, 8]] as const) {
    await setSize(page, width, 900)
    await expect(renewals(page)).toHaveCount(columns + 1)
    await expect(renewals(page).last()).toContainText('Not covered')
    await expect(renewals(page).last()).toContainText('renewals in between')
  }
})

test('spending is split by project, and wrong amounts are explained', async ({ page }) => {
  await addProject(page, 'Nimbus', [{ name: 'VPS', amount: '10', date: '2027-03-20' }])
  await addProject(page, 'Moonbot', [{ name: 'VPS', amount: '24', date: '2027-05-01', yearly: true, separately: true }])
  await page.keyboard.press('Control+2')
  await expect(side(page).getByRole('term')).toHaveText(['Every month', 'Nimbus', 'Moonbot'])
  await expect(side(page).getByRole('definition')).toHaveText(['€12.00', '€10.00', '€2.00'])
  await side(page).getByRole('button', { name: 'Enter balance' }).click()
  await page.keyboard.type('ten')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Write an amount, for example 20.00')).toBeVisible()
})

test.describe('the columns', () => {
  test.use({ switches: ['--demo=down', '--now=2027-03-03T14:32:00'] })
  test('no amount or date covers another one', async ({ page }) => {
    await page.keyboard.press('Control+2')
    for (const [width, height] of [[800, 560], [1000, 600], [1340, 810], [1920, 1080], [2560, 1440]] as const) {
      await setSize(page, width, height)
      await expect(renewals(page).first()).toBeVisible()
      const covered = await page.evaluate(() => {
        const texts = [...document.querySelectorAll('main li b, main li h3, main li p')]
        const boxes = texts.map((element) => {
          const range = document.createRange()
          range.selectNodeContents(element)
          return { text: element.textContent, box: range.getBoundingClientRect() }
        })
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
