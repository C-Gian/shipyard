import type { Page } from '@playwright/test'
import { openSettings, test } from './launch'

// Pictures of the app, with invented data: the screens the design does not have, and the main ones.
// They are made only on request: `npm run screenshots`.
test.skip(!process.env['SCREENSHOTS'], 'Only with npm run screenshots')
const demo = (scenario: string) => [`--demo=${scenario}`, '--now=2027-03-03T14:32:00', '--force-device-scale-factor=1']

async function picture(page: Page, name: string, width = 1920, height = 1080): Promise<void> {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await page.mouse.move(0, height - 1)
  await page.screenshot({ path: `docs/screenshots/${name}.png`, animations: 'disabled' })
}

test.describe('with one project down', () => {
  test.use({ switches: demo('down') })
  test('home, credit and forms', async ({ page }) => {
    await picture(page, 'home')
    await picture(page, 'home-800', 800, 560)
    await picture(page, 'home-2560', 2560, 1440)
    await page.keyboard.press('Control+2')
    await picture(page, 'credit')
    await picture(page, 'credit-800', 800, 560)
    await picture(page, 'credit-2560', 2560, 1440)
    await page.getByRole('button', { name: 'I topped up' }).click()
    await picture(page, 'credit-top-up')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'VAT: Change' }).click()
    await page.getByRole('button', { name: 'Added to prices' }).click()
    await picture(page, 'credit-vat')
    await page.keyboard.press('Control+1')
    await page.getByRole('button', { name: 'Edit project' }).click()
    await picture(page, 'project-edit')
    await page.getByRole('button', { name: 'Delete project' }).click()
    await picture(page, 'project-delete')
  })
})

test.describe('when all is well', () => {
  test.use({ switches: demo('good') })
  test('a bot without an address, notes and settings', async ({ page }) => {
    await page.getByRole('button', { name: /^Beacon\b/ }).click()
    await picture(page, 'project-signal')
    await page.getByRole('button', { name: /^(Write a note|Edit notes)$/ }).click()
    await page.getByRole('textbox', { name: 'Notes' }).fill('## Before a release\n- Update the *what’s new* page')
    await picture(page, 'notes-editor')
    await page.keyboard.press('Escape')
    await openSettings(page, 'General')
    await picture(page, 'settings-general')
  })
})

test.describe('with nothing yet', () => {
  test.use({ switches: demo('empty') })
  test('credit without costs', async ({ page }) => {
    await page.keyboard.press('Control+2')
    await picture(page, 'credit-empty')
  })
})
