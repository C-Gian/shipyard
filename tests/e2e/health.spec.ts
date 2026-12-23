import type { Page } from '@playwright/test'
import { healthchecksKey, uptimeRobotKey } from './fakeServices'
import { expect, openSettings } from './launch'
import { connect, test, title } from './pc'

async function addSite(page: Page, name: string, address: string): Promise<void> {
  await page.getByRole('banner').getByRole('button', { name: 'Add project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name)
  await page.getByRole('button', { name: 'Production', exact: true }).last().click()
  await page.getByRole('textbox', { name: /address/i }).fill(address)
  await page.keyboard.press('Enter')
  await expect(title(page)).toHaveText(name)
}
const row = (page: Page, name: string) => page.getByRole('complementary').getByRole('button', { name: new RegExp(`^${name}\\b`) })
async function checkNow(page: Page): Promise<void> {
  const button = page.getByRole('button', { name: 'Check now' })
  await expect(button).toBeEnabled()
  await button.click()
  await expect(button).toBeEnabled()
}

test('a site goes Online, Slow, Down and back, and one failure is not enough', async ({ pc, services }) => {
  services.sites.set('moonbot', 200)
  const { page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await addSite(page, 'Moonbot', `${services.address}/site/moonbot`)
  await expect(row(page, 'Moonbot')).toHaveAccessibleName(/Online/)
  await expect(page.getByText('That’s how long it takes to answer.')).toBeVisible()

  services.siteDelayMs = 900
  await checkNow(page)
  await expect(row(page, 'Moonbot')).toHaveAccessibleName(/Slow/)

  services.siteDelayMs = 0
  services.sites.set('moonbot', 503)
  await checkNow(page)
  await expect(row(page, 'Moonbot')).toHaveAccessibleName(/Unknown/)
  await checkNow(page)
  await expect(row(page, 'Moonbot')).toHaveAccessibleName(/Down/)
  await expect(page.getByText(/^No answer since \d\d:\d\d today/)).toBeVisible()

  services.sites.set('moonbot', 200)
  await checkNow(page)
  await expect(row(page, 'Moonbot')).toHaveAccessibleName(/Online/)
})

test('without network it says so, and does not blame the projects', async ({ pc, services }) => {
  services.sites.set('moonbot', 200)
  const { page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await addSite(page, 'Moonbot', `${services.address}/site/moonbot`)
  await expect(row(page, 'Moonbot')).toHaveAccessibleName(/Online/)
  await services.stop()
  await checkNow(page)
  await checkNow(page)
  await expect(page.getByText('This PC has no connection.', { exact: false }).first()).toBeVisible()
  await expect(row(page, 'Moonbot')).not.toHaveAccessibleName(/Down/)
})

test('a bot shows its last signal, and UptimeRobot the history with gaps', async ({ pc, services }) => {
  services.sites.set('moonbot', 200)
  services.uptime = 99.7
  const hoursAgo = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString()
  services.incidents = [{ startedAt: hoursAgo(60), resolvedAt: hoursAgo(59) }]
  services.signals = [{ name: 'Night backup', status: 'up', last_ping: hoursAgo(3), unique_key: 'invented1' }]
  const { page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await addSite(page, 'Moonbot', `${services.address}/site/moonbot`)

  await openSettings(page, 'Connections')
  for (const key of [healthchecksKey, uptimeRobotKey]) {
    // Healthchecks.io comes first; once connected, only UptimeRobot is left.
    await page.getByRole('button', { name: 'Connect', exact: true }).first().click()
    await page.getByRole('main').getByRole('textbox').fill(key)
    await page.keyboard.press('Enter')
    await expect(page.getByText(`••••••••••••${key.slice(-4)}`)).toBeVisible()
  }
  await expect(page.getByText('Connected', { exact: true })).toHaveCount(4)

  await page.keyboard.press('Control+1')
  await expect(page.getByText('99.7%', { exact: true })).toBeVisible()
  // Only ten days are known: Shipyard does not speak of thirty.
  await expect(page.getByText('Up, on known days')).toBeVisible()
  const { history } = await page.evaluate(async () => {
    const [project] = (await window.shipyard.getState()).projects
    return { history: project?.history }
  })
  expect(history?.points.slice(0, 70).every((point) => point === null)).toBe(true)
  expect(history?.points.filter((point) => point === 'down').length).toBeGreaterThan(0)
  expect(history?.points.filter((point) => typeof point === 'number').length).toBeGreaterThan(30)
  if (process.env['SCREENSHOTS']) await page.screenshot({ path: 'docs/screenshots/history-gaps.png', animations: 'disabled' })

  await page.getByRole('banner').getByRole('button', { name: 'Add project' }).click()
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Beacon')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('button', { name: 'Healthchecks.io' }).click()
  await page.getByRole('combobox', { name: 'Check on Healthchecks.io' }).selectOption({ label: 'Night backup' })
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('That’s how long ago the last signal arrived. It’s on time.')).toBeVisible()
})
