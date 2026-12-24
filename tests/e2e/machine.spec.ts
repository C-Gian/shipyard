import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { fingerprint } from '../../src/main/machines/sshLink'
import { FakeMachine, goodReading, hostKeyOf } from '../unit/sshServer'
import { expect, test as demo } from './launch'
import { addIdea, connect, openAdd, test, title } from './pc'

const verdict = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 }).first()
const tab = (page: Page, name: 'Overview' | 'Machine') =>
  page.getByRole('group', { name: 'Views of the project' }).getByRole('button', { name })
const warning = (page: Page, id: string) => page.locator(`[data-warning="${id}"]`)
/** Every file that the app wrote. */
const filesIn = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map((name) => join(folder, name))
    .filter((path) => statSync(path).isFile())

test('a machine is connected once, read, shared, and blocked when its key changes', async ({ pc, services }) => {
  const machine = new FakeMachine()
  await machine.start()
  try {
    const { app, page, profile, close } = await pc()
    await connect(page)
    await page.getByRole('button', { name: 'Skip' }).click()

    await openAdd(page)
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Paper lantern')
    await page.getByRole('combobox', { name: 'Machine' }).selectOption({ label: 'A new one…' })
    await page.getByRole('textbox', { name: 'Name of the machine' }).fill('192.0.2.10')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Write a name, not an address')).toBeVisible()
    await page.getByRole('textbox', { name: 'Name of the machine' }).fill('vps-paper')
    await page.keyboard.press('Enter')

    // Saved, it opens where the machine is connected.
    await expect(title(page)).toHaveText('Paper lantern')
    await expect(verdict(page)).toHaveText('Not connected yet')
    await page.getByRole('textbox', { name: 'Address' }).fill('127.0.0.1')
    await page.getByRole('textbox', { name: 'SSH port' }).fill(String(machine.port))
    await page.getByRole('textbox', { name: 'User for the readings' }).fill('root')
    await page.keyboard.press('Enter')
    await expect(page.getByText('Small letters, digits and hyphens. Not root.')).toBeVisible()
    await page.getByRole('textbox', { name: 'User for the readings' }).fill('lantern-reader')
    await page.keyboard.press('Enter')

    await expect(verdict(page)).toHaveText('Run this once on vps-paper')
    await page.getByRole('button', { name: 'Copy the command' }).click()
    await expect(page.getByText('Copied')).toBeVisible()
    const copied = await app.evaluate(({ clipboard }) => clipboard.readText())
    expect(copied).toContain("user='lantern-reader'")
    expect(copied).not.toContain('127.0.0.1')
    machine.accepted = /key='([^']+)'/.exec(copied)?.[1] ?? null

    await page.getByRole('button', { name: 'I ran it: show me its key' }).click()
    await expect(page.getByText(fingerprint(hostKeyOf(machine.hostKeys.private)))).toBeVisible()
    expect(machine.tried).toEqual([])
    await page.getByRole('button', { name: 'It’s the same: connect' }).click()
    await expect(verdict(page)).toHaveText('Plenty of room')
    await expect(page.getByText('1 GB available of 2 GB')).toBeVisible()
    expect(machine.asked).toEqual(['read'])

    // Another project on the same machine finds it ready.
    await openAdd(page)
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Glass harbour')
    await page.getByRole('combobox', { name: 'Machine' }).selectOption('vps-paper')
    await page.keyboard.press('Tab')
    await page.getByRole('main').getByRole('button', { name: 'Add project' }).click()
    await expect(title(page)).toHaveText('Glass harbour')
    await expect(verdict(page)).toHaveText('Plenty of room')

    // Memory almost finished: said on every page, not only here.
    machine.answer = JSON.stringify({ ...goodReading, memory: { total: 1000 * 1024, available: 60 * 1024 } })
    await page.getByRole('button', { name: 'Read again' }).click()
    await expect(verdict(page)).toHaveText('Memory is full')
    await tab(page, 'Overview').click()
    await expect(warning(page, 'vps-paper')).toContainText('vps-paper: Memory is full. 60 MB available of 1,000 MB, 6%.')
    await expect(verdict(page)).not.toHaveText(/down|full/i)

    // Reinstalled, or somebody in its place: nothing is read any more.
    await tab(page, 'Machine').click()
    await machine.replace()
    const asked = machine.asked.length
    await page.getByRole('button', { name: 'Read again' }).click()
    await expect(verdict(page)).toHaveText('The machine’s key has changed')
    await tab(page, 'Overview').click()
    await expect(warning(page, 'vps-paper')).toContainText('has changed')
    expect(machine.asked).toHaveLength(asked)

    // Address, user and private key: neither on GitHub, nor in clear on this PC.
    await expect.poll(() => [...services.data.keys()].filter((path) => path.startsWith('projects/')).length).toBe(2)
    const sent = [...services.data.values()].join('\n')
    expect(sent).toContain('vps-paper')
    await close()
    const written = filesIn(profile).map((path) => readFileSync(path, 'latin1')).join('\n')
    for (const secret of ['lantern-reader', 'PRIVATE KEY', `"port":${machine.port}`]) {
      expect(sent).not.toContain(secret)
      expect(written).not.toContain(secret)
    }
    expect(sent).not.toContain('127.0.0.1')
    expect(JSON.parse(readFileSync(join(profile, 'machines.json'), 'utf8'))).toHaveProperty('encrypted')
  } finally {
    await machine.stop()
  }
})

test('a machine that stops answering does not put its projects down', async ({ pc }) => {
  const machine = new FakeMachine()
  await machine.start()
  const { app, page } = await pc()
  await connect(page)
  await page.getByRole('button', { name: 'Skip' }).click()
  await addIdea(page, 'Paper lantern')
  await page.getByRole('button', { name: 'Edit project' }).click()
  await page.getByRole('combobox', { name: 'Machine' }).selectOption({ label: 'A new one…' })
  await page.getByRole('textbox', { name: 'Name of the machine' }).fill('vps-paper')
  await page.keyboard.press('Enter')
  await page.getByRole('textbox', { name: 'Address' }).fill('127.0.0.1')
  await page.getByRole('textbox', { name: 'SSH port' }).fill(String(machine.port))
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Copy the command' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  machine.accepted = /key='([^']+)'/.exec(await app.evaluate(({ clipboard }) => clipboard.readText()))?.[1] ?? null
  await page.getByRole('button', { name: 'I ran it: show me its key' }).click()
  await page.getByRole('button', { name: 'It’s the same: connect' }).click()
  await expect(verdict(page)).toHaveText('Plenty of room')

  await machine.stop()
  await page.getByRole('button', { name: 'Read again' }).click()
  await expect(verdict(page)).toHaveText('Machine data unavailable')
  await expect(page.getByText('1 GB available of 2 GB')).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('Down')
  await expect(page.getByRole('navigation')).not.toContainText('down')

  // Leaving takes away what this PC knew.
  await page.getByRole('button', { name: 'Undo everything' }).click()
  await expect(page.getByText('userdel "$user"')).toBeVisible()
  await page.getByRole('button', { name: 'Disconnect from this PC' }).click()
  await expect(verdict(page)).toHaveText('Not connected yet')
})

demo.describe('in the demo', () => {
  demo.describe('with memory almost full', () => {
    demo.use({ switches: ['--demo=down', '--now=2027-03-03T14:32:00'] })
    demo('the warning opens the machine, and the view stays from one project to the next', async ({ page }) => {
      await warning(page, 'vps-beta').getByRole('button', { name: 'Machine' }).click()
      await expect(verdict(page)).toHaveText('Memory is almost full')
      await expect(warning(page, 'vps-beta')).toHaveCount(0)
      await page.getByRole('button', { name: /^Nimbus\b/ }).click()
      await expect(verdict(page)).toHaveText('Plenty of room')
      // Kelp runs on this PC: there is no machine to show.
      await page.getByRole('button', { name: /^Kelp\b/ }).click()
      await expect(page.getByRole('group', { name: 'Views of the project' })).toHaveCount(0)
      await page.getByRole('button', { name: /^Nimbus\b/ }).click()
      await tab(page, 'Overview').click()
      await page.getByRole('main').getByRole('button', { name: 'vps-alpha' }).click()
      await expect(verdict(page)).toHaveText('Plenty of room')
    })
  })

  demo.describe('with a machine that does not answer and one that is too busy', () => {
    demo.use({ switches: ['--demo=slow', '--now=2027-03-03T14:32:00'] })
    demo('each says its own', async ({ page }) => {
      await page.getByRole('button', { name: /^Tidepool\b/ }).click()
      await tab(page, 'Machine').click()
      await expect(verdict(page)).toHaveText('Machine data unavailable')
      await page.getByRole('button', { name: /^Nimbus\b/ }).click()
      await expect(verdict(page)).toHaveText('The processor is overloaded')
    })
  })
})
