import type { Page } from '@playwright/test'
import { openSettings, test } from './launch'

// Pictures of the screens that are not in the design, with invented data.
// They are made only on request: `npm run screenshots`.
test.skip(!process.env['SCREENSHOTS'], 'Only with npm run screenshots')
const demo = (scenario: string) => [`--demo=${scenario}`, '--now=2027-03-03T14:32:00', '--force-device-scale-factor=1']

async function picture(page: Page, name: string, width = 1340, height = 810): Promise<void> {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await page.mouse.move(0, height - 1)
  await page.screenshot({ path: `docs/screenshots/${name}.png`, animations: 'disabled' })
}

test.describe('with one project down', () => {
  test.use({ switches: demo('down') })
  test('home, filters and forms', async ({ page }) => {
    await picture(page, 'home')
    await picture(page, 'home-800', 800, 560)
    await picture(page, 'home-2560', 2560, 1440)
    await picture(page, 'home')
    await page.getByRole('combobox', { name: 'Filter by server' }).selectOption('vps-alpha')
    await page.getByRole('button', { name: /^Testing \d/ }).click()
    await picture(page, 'home-filters')
    await page.getByRole('button', { name: 'Write a note' }).click()
    await page.getByRole('textbox', { name: 'Notes' }).fill('## Before a release\n- Update the *what’s new* page')
    await picture(page, 'notes-editor')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Edit project' }).click()
    await picture(page, 'project-edit', 1340, 1100)
  })
})

test.describe('when all is well', () => {
  test.use({ switches: demo('good') })
  test('a bot without an address, and settings', async ({ page }) => {
    await page.getByRole('button', { name: /^Beacon\b/ }).click()
    await picture(page, 'project-signal')
    await openSettings(page, 'General')
    await picture(page, 'settings-general')
  })
})
