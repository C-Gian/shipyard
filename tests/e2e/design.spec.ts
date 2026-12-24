import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, setSize, test } from './launch'

// One pixel is one pixel, whatever the scaling of this PC.
test.use({ switches: ['--demo=down', '--now=2027-03-03T14:32:00', '--force-device-scale-factor=1'] })

const sizes = [
  [800, 560],
  [1000, 600],
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
  [2560, 1440]
] as const

/** Everything that goes out of the window, or a button whose words do not fit. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const visible = [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => e.checkVisibility() && !e.closest('.sr-only'))
    const outside = visible.filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5)
    // Lists use dots on purpose.
    const cut = visible.filter((e) => e.matches('button') && !e.querySelector('.truncate') && e.scrollWidth > e.clientWidth + 1)
    return [...outside, ...cut].map((e) => `${e.tagName} ${e.textContent.slice(0, 40)}`)
  })

for (const language of ['English', 'Italiano']) {
  test(`nothing overflows sideways or is cut, in ${language}`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.keyboard.press('Control+3')
    await page.getByRole('button', { name: language }).click()
    const check = async (name: string): Promise<void> => {
      for (const [width, height] of [...sizes, [1100, 700], [1101, 700], [1400, 800], [1401, 800], [1701, 900], [2300, 1200]] as const) {
        await setSize(page, width, height)
        expect(await problems(page), `${name}, ${width}×${height}`).toEqual([])
      }
    }
    for (const key of ['1', '2', '3']) {
      await page.keyboard.press(`Control+${key}`)
      await check(`page ${key}`)
    }
    await page.keyboard.press('Control+1')
    for (const project of ['Moonbot', 'Beacon']) {
      await page.locator('[data-project]').filter({ hasText: project }).click()
      await page.getByRole('button', { name: /^(Machine|Macchina)$/ }).last().click()
      await check(`machine of ${project}`)
    }
    await page.getByRole('textbox', { name: /^(Address|Indirizzo)$/ }).fill('vps.example.com')
    await page.getByRole('textbox', { name: /^(Your SSH user|Il tuo utente SSH)$/ }).fill('sailor')
    for (const [step, next] of [/^(Next|Avanti)$/, /^(Next|Avanti)$/, /^(Next|Avanti)$/, /^(Next|Avanti)$/, /^(I see these lines|Vedo queste righe)$/].entries()) {
      await page.getByRole('button', { name: next }).click()
      await page.locator('[aria-current="step"]').getByText(String(step + 1)).waitFor()
      if (step >= 2) await check(`step ${step + 1}`)
    }
    await page.getByRole('button', { name: /^(Edit project|Modifica progetto)$/ }).click()
    await check('form')
  })
}

test('the colours are those of the design', async ({ page }) => {
  const design = await readFile('referenceUI/DESIGN_RULES.md', 'utf8')
  const tokens = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)
    return ['bg', 'surface', 'raised', 'ink', 'dim', 'down', 'slow', 'online'].map((name) => style.getPropertyValue(`--color-${name}`).trim())
  })
  for (const colour of tokens) {
    expect(colour).not.toBe('')
    expect(design.toLowerCase()).toContain(colour.toLowerCase())
  }
})

test('a large window is used: the page reaches its edges and the text grows', async ({ page }) => {
  const measure = () =>
    page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect() ?? new DOMRect()
      const verdict = document.querySelector('.verdict')
      return {
        list: box('.side').width,
        lineRight: box('.path').right,
        lowerBottom: box('.lower').bottom,
        verdict: verdict ? parseFloat(getComputedStyle(verdict).fontSize) : 0
      }
    })
  await setSize(page, 1280, 720)
  const small = await measure()
  await setSize(page, 2560, 1440)
  const large = await measure()
  expect(large.list).toBeGreaterThan(small.list)
  expect(large.verdict).toBeGreaterThan(small.verdict * 1.5)
  expect(large.lineRight).toBeGreaterThan(2560 * 0.9)
  expect(large.lowerBottom).toBeGreaterThan(1440 * 0.8)
})
