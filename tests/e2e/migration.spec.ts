import type { FakeServices } from './fakeServices'
import { expect } from './launch'
import { connect, test, title } from './pc'

// What version 0.9 left on GitHub, all invented.
const oldProject = (id: string, serverId: string | null, name: string) => ({
  schemaVersion: 1,
  id,
  name,
  type: 'website',
  status: 'production',
  description: '',
  repository: `example/${id}`,
  links: { site: null, log: null },
  serverId,
  healthCheck: { kind: 'none' },
  version: { source: 'manual', value: '' },
  notes: 'Kept as it was.'
})
const oldServer = (id: string, costCents: number, date: string) => ({
  schemaVersion: 1,
  id,
  name: id,
  provider: 'Example Hosting',
  panelUrl: null,
  renewal: { costCents, date, frequency: 'monthly' }
})
function fill(services: FakeServices): void {
  const write = (path: string, value: unknown): void => {
    services.data.set(path, `${JSON.stringify(value, null, 2)}\n`)
  }
  write('projects/moonbot.json', oldProject('moonbot', 'vps-one', 'Moonbot'))
  write('projects/nimbus.json', oldProject('nimbus', 'vps-two', 'Nimbus'))
  write('projects/quayside.json', oldProject('quayside', 'vps-two', 'Quayside'))
  write('servers/vps-one.json', oldServer('vps-one', 599, '2027-03-08'))
  write('servers/vps-two.json', oldServer('vps-two', 999, '2027-03-14'))
  write('servers/vps-none.json', oldServer('vps-none', 400, '2027-03-20'))
  write('billing.json', { schemaVersion: 1, balance: { cents: 100_000, date: '2027-03-01' }, vat: { included: true, rateBasisPoints: 2200 } })
}
const costsOf = (services: FakeServices, id: string) => {
  const { costs } = JSON.parse(services.data.get(`projects/${id}.json`) ?? '{}') as { costs?: { name: string; costCents: number }[] }
  return (costs ?? []).map(({ name, costCents }) => `${name} ${costCents}`)
}

test('old servers become costs, and Shipyard asks where those it cannot place go', async ({ pc, services }) => {
  fill(services)
  const first = await pc()
  const { page } = first
  await connect(page)
  await page.getByRole('button', { name: 'Skip for now' }).click()

  // Used by one project only: done without asking. The old file goes after the new one is safe.
  await expect.poll(() => costsOf(services, 'moonbot')).toEqual(['vps-one 599'])
  await expect.poll(() => services.data.has('servers/vps-one.json')).toBe(false)
  const writes = services.requests.filter((request) => /^(PUT|DELETE)/.test(request))
  const place = (part: string): number => writes.findIndex((request) => request.includes(part))
  expect(place('projects/moonbot.json')).toBeLessThan(place('servers/vps-one.json'))
  expect(costsOf(services, 'nimbus')).toEqual([])
  expect(services.data.has('servers/vps-two.json')).toBe(true)

  // The keys for the pages work only once the first run is over.
  await expect(title(page)).toHaveText('Moonbot')
  // Until they are placed, their cost still counts.
  await page.keyboard.press('Control+2')
  await expect(page.getByRole('definition').first()).toHaveText('€19.98')
  await expect(page.getByRole('complementary').getByText('Not assigned')).toBeVisible()
  await page.keyboard.press('Control+1')

  const side = page.getByRole('complementary')
  await expect(side.getByText('which project pays for it?', { exact: false })).toContainText('€4.00 a month')
  await expect(side.getByText('No project used this server.', { exact: false })).toBeVisible()
  if (process.env['SCREENSHOTS']) await page.screenshot({ path: 'docs/screenshots/assign-server.png', animations: 'disabled' })
  const choose = side.getByRole('combobox', { name: 'Choose a project' })
  await choose.selectOption('Moonbot')
  await side.getByRole('button', { name: 'Assign' }).click()
  await expect(side.getByText('It was used by Nimbus, Quayside.', { exact: false })).toBeVisible()
  await expect(choose.getByRole('option')).toHaveText(['Choose a project', 'Nimbus', 'Quayside', 'Moonbot'])
  await choose.selectOption('Quayside')
  await side.getByRole('button', { name: 'Assign' }).click()
  await expect(side.getByText('which project pays for it?', { exact: false })).toHaveCount(0)

  await expect.poll(() => costsOf(services, 'moonbot')).toEqual(['vps-one 599', 'vps-none 400'])
  await expect.poll(() => costsOf(services, 'quayside')).toEqual(['vps-two 999'])
  await expect.poll(() => [...services.data.keys()].filter((path) => path.startsWith('servers/'))).toEqual([])
  expect(services.data.get('projects/moonbot.json')).toContain('Kept as it was.')
  expect(JSON.parse(services.data.get('billing.json') ?? '')).toMatchObject({ schemaVersion: 2, balance: { cents: 100_000 } })
  await page.keyboard.press('Control+2')
  await expect(page.getByRole('definition').first()).toHaveText('€19.98')
  await first.close()

  // Opened again: nothing is done twice.
  const before = new Map(services.data)
  services.requests = []
  const second = await pc(first.profile)
  await expect(title(second.page)).toBeVisible()
  await second.page.waitForTimeout(2000)
  expect(services.data).toEqual(before)
  expect(services.requests.filter((request) => /^(PUT|DELETE)/.test(request))).toEqual([])
})
