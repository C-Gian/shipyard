import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, openSettings, setSize, test } from './launch'

async function problems(page: Page): Promise<string[]> {
  // Colours are measured when nothing is moving.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Legacy mode: Electron cannot open the extra page that the other one needs.
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().analyze()
  return violations.flatMap(({ id, nodes }) => nodes.map(({ target, failureSummary }) => `${id}: ${target.join(' ')} ${failureSummary ?? ''}`))
}

for (const scenario of ['down', 'slow', 'offline', 'loading', 'empty']) {
  test.describe(`demo "${scenario}"`, () => {
    test.use({ switches: [`--demo=${scenario}`, '--now=2027-03-03T14:32:00'] })
    test(`every page passes the accessibility rules: ${scenario}`, async ({ page }) => {
      await setSize(page, 1340, 810)
      const found: Record<string, string[]> = {}
      for (const key of ['1', '2', '3']) {
        await page.keyboard.press(`Control+${key}`)
        found[`page ${key}`] = await problems(page)
      }
      for (const section of ['Connections', 'Data', 'Updates']) {
        await openSettings(page, section)
        found[section] = await problems(page)
      }
      await page.keyboard.press('Control+1')
      await page.getByRole('button', { name: 'Add project' }).click()
      await page.getByRole('button', { name: 'Add a cost' }).click()
      found['add project'] = await problems(page)
      if (scenario !== 'empty') {
        await page.keyboard.press('Control+1')
        for (const project of ['Moonbot', 'Beacon']) {
          await page.locator('[data-project]').filter({ hasText: project }).click()
          await page.getByRole('button', { name: 'Machine', exact: true }).last().click()
          found[`machine of ${project}`] = await problems(page)
        }
        // In "slow" that machine is connected, and refuses the key.
        if (scenario !== 'slow') {
          await page.getByRole('textbox', { name: 'Address' }).fill('vps.example.com')
          await page.getByRole('textbox', { name: 'Your SSH user' }).fill('sailor')
          for (const [step, next] of ['Next', 'Next', 'Next', 'Next', 'I see these lines', 'It matches'].entries()) {
            await page.getByRole('button', { name: next, exact: true }).click()
            await page.locator(`[aria-current="step"]`).getByText(String(step + 1)).waitFor()
            if (step === 2) await page.getByRole('button', { name: 'What does this do?' }).click()
            if (step === 4) await page.getByRole('button', { name: 'It matches' }).waitFor()
            found[`step ${step + 1}`] = await problems(page)
          }
        }
        await page.getByRole('button', { name: 'Edit project' }).click()
        found['edit project'] = await problems(page)
      }
      expect(Object.entries(found).filter(([, list]) => list.length > 0)).toEqual([])
    })
  })
}

test('the compact layout passes them too, in Italian, and says its language', async ({ page }) => {
  await page.keyboard.press('Control+3')
  await page.getByRole('button', { name: 'Italiano' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'it')
  await setSize(page, 800, 560)
  const found: string[] = []
  for (const key of ['1', '2', '3']) {
    await page.keyboard.press(`Control+${key}`)
    found.push(...(await problems(page)))
  }
  expect(found).toEqual([])
})

test('everything can be reached with Tab, and the focus is always visible', async ({ page }) => {
  const seen = new Set<string>()
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => {
      const element = document.activeElement
      if (!(element instanceof HTMLElement) || element === document.body) return null
      const { outlineStyle, boxShadow } = getComputedStyle(element)
      const around = element.closest('label')
      const visible = outlineStyle !== 'none' || boxShadow !== 'none' || (around !== null && getComputedStyle(around).outlineStyle !== 'none')
      return { name: element.getAttribute('aria-label') ?? element.textContent, visible }
    })
    if (!focused) continue
    expect(focused.visible, `focus on "${focused.name}"`).toBe(true)
    seen.add(focused.name)
  }
  for (const name of ['Home', 'Credit', 'Settings', 'Search projects', 'Add project', 'Check now', 'Edit project'])
    expect([...seen].some((each) => each.startsWith(name)), name).toBe(true)
})
