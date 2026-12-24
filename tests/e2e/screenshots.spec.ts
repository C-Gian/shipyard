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

const machineOf = async (page: Page, project: string): Promise<void> => {
  await page.getByRole('complementary').getByRole('button', { name: new RegExp(`^${project}\\b`) }).click()
  await page.getByRole('group', { name: 'Views of the project' }).getByRole('button', { name: 'Machine' }).click()
}

test.describe('with memory almost full', () => {
  test.use({ switches: demo('down') })
  test('the machine', async ({ page }) => {
    await machineOf(page, 'Moonbot')
    await picture(page, 'machine')
    await picture(page, 'machine-800', 800, 560)
    await picture(page, 'machine-2560', 2560, 1440)
  })
})

test.describe('with a machine to connect', () => {
  test.use({ switches: demo('good') })
  test('address, command, fingerprint', async ({ page }) => {
    await machineOf(page, 'Beacon')
    await picture(page, 'machine-connect')
    await page.getByRole('textbox', { name: 'Address' }).fill('vps-gamma.example.com')
    await page.getByRole('textbox', { name: 'Your SSH user' }).fill('sailor')
    const next = async (button: string, title: string): Promise<void> => {
      await page.getByRole('button', { name: button, exact: true }).click()
      await page.getByRole('main').getByRole('heading', { level: 2, name: title }).waitFor()
    }
    await next('Next', 'Sign in to the VPS')
    await picture(page, 'machine-login')
    await next('Next', 'Get ready for sudo')
    await next('Next', 'Install the reading')
    await picture(page, 'machine-install')
    await picture(page, 'machine-install-800', 800, 560)
    await picture(page, 'machine-install-2560', 2560, 1440)
    await next('Next', 'Do you see lines like these?')
    await picture(page, 'machine-result')
    await next('I see these lines', 'Is this vps-gamma?')
    await page.getByRole('button', { name: 'It matches' }).waitFor()
    await picture(page, 'machine-fingerprint')
    await next('It matches', 'Sign out of the VPS')
    await page.getByText('First reading received').waitFor()
    await picture(page, 'machine-first-reading')
  })
})

test.describe('with a machine that does not answer', () => {
  test.use({ switches: demo('slow') })
  test('its last readings', async ({ page }) => {
    await machineOf(page, 'Tidepool')
    await picture(page, 'machine-unavailable')
    await machineOf(page, 'Beacon')
    await picture(page, 'machine-refused')
  })
})

test.describe('with nothing yet', () => {
  test.use({ switches: demo('empty') })
  test('credit without costs', async ({ page }) => {
    await page.keyboard.press('Control+2')
    await picture(page, 'credit-empty')
  })
})
