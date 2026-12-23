import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { expect, test } from './launch'


// Compares the app with the live prototype, both drawn by the same Electron.
const prototype = resolve('referenceUI/prototype.html')
const titleBarHeight = 60
// One pixel is one pixel, whatever the scaling of this PC.
test.use({ switches: ['--demo=good', '--now=2027-03-03T14:32:00', '--force-device-scale-factor=1'] })

// Chromium sometimes paints the soft edge of the chart line a little differently:
// up to 35 pixels in 3.6 million. A changed letter or a shifted line is many more.
const softEdge = 60

const sizes = [
  [800, 560],
  [1000, 600],
  [1340, 810],
  [2560, 1440]
] as const

/** Lays the page out at an exact size, larger than the screen if needed. One pixel is one pixel. */
async function setSize(page: Page, width: number, height: number): Promise<void> {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false
  })
}

async function openPrototype(app: ElectronApplication): Promise<Page> {
  const opened = app.waitForEvent('window')
  await app.evaluate(async ({ BrowserWindow }, file) => {
    await new BrowserWindow({ show: false }).loadFile(file)
  }, prototype)
  const page = await opened
  await page.evaluate(() => document.fonts.ready)
  return page
}

/** Number of pixels where any colour channel differs by more than 8 out of 255. */
const differentPixels = (app: ElectronApplication, a: Buffer, b: Buffer) =>
  app.evaluate(
    ({ nativeImage }, [first, second]) => {
      const [x, y] = [first, second].map((data) =>
        nativeImage.createFromBuffer(Buffer.from(data ?? '', 'base64')).toBitmap()
      )
      if (!x || !y || x.length !== y.length) return -1
      let count = 0
      for (let i = 0; i < x.length; i += 4) {
        if ([0, 1, 2].some((c) => Math.abs((x[i + c] ?? 0) - (y[i + c] ?? 0)) > 8)) count++
      }
      return count
    },
    [a.toString('base64'), b.toString('base64')]
  )

/** Where the page of a project is: below the title bar, right of the list, left of the third column. */
function projectArea(width: number, height: number) {
  const left = width >= 1800 ? 440 : width >= 1280 ? 392 : width >= 1000 ? 320 : 264
  const right = width >= 1800 ? 440 : 0
  return { x: left, y: titleBarHeight, width: width - left - right, height: height - titleBarHeight }
}

for (const [width, height] of sizes) {
  test(`Home matches the prototype at ${width}×${height}`, async ({ app, page }, info) => {
    const reference = await openPrototype(app)
    // Lines are drawn in motion: without it, their edges are always the same.
    for (const each of [page, reference]) await each.emulateMedia({ reducedMotion: 'reduce' })
    await setSize(page, width, height)
    // The prototype has a 52 px strip of its own controls at the bottom.
    await setSize(reference, width, height + 52)
    await reference.evaluate(`cur.size = '${width}x${height}'; S.scen = 'good'; scenario(); fit()`)

    // With a chart, incidents and notes; then one that is only an idea.
    for (const name of ['Moonbot', 'Pico']) {
      const place = await reference.evaluate((wanted) => {
        // `P` is a global of the prototype's script, not a property of window.
        const projects = (0, eval)('P') as { name: string }[]
        return projects.findIndex((project) => project.name === wanted)
      }, name)
      await reference.evaluate(`pick(${place})`)
      await page.getByRole('complementary').getByRole('button', { name: new RegExp(`^${name},`) }).click()
      await page.mouse.move(0, height - 1)
      await reference.mouse.move(0, height - 1)
      // The only thing here that the design does not have.
      await page.getByRole('button', { name: 'Edit project' }).evaluate((button) => {
        button.style.display = 'none'
      })

      for (const [part, clip] of [
        ['title bar', { x: 0, y: 0, width, height: titleBarHeight }],
        ['project', projectArea(width, height)]
      ] as const) {
        const actual = await page.screenshot({ clip, animations: 'disabled' })
        const expected = await reference.screenshot({ clip, animations: 'disabled' })
        const count = await differentPixels(app, actual, expected)
        if (count !== 0) {
          await writeFile(info.outputPath(`${name} ${part}-app.png`), actual)
          await writeFile(info.outputPath(`${name} ${part}-design.png`), expected)
        }
        const allowed = name === 'Moonbot' && part === 'project' ? softEdge : 0
        expect.soft(count, `${name}, ${part}`).toBeLessThanOrEqual(allowed)
      }
    }
  })
}

for (const language of ['English', 'Italiano']) {
  test(`nothing overflows sideways or is cut, in ${language}`, async ({ page }) => {
    await page.keyboard.press('Control+4')
    await page.getByRole('button', { name: language }).click()
    for (const [width, height] of [...sizes, [979, 560], [980, 560], [1279, 700], [1800, 900]] as const) {
      await setSize(page, width, height)
      for (const key of ['1', '2', '3', '4']) {
        await page.keyboard.press(`Control+${key}`)
        const problems = await page.evaluate(() => {
          const visible = [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => e.checkVisibility())
          const outside = visible.filter((e) => e.getBoundingClientRect().right > innerWidth + 0.5)
          // Buttons whose words do not fit. Lists use dots on purpose.
          const cut = visible.filter((e) => e.matches('button') && !e.querySelector('.truncate') && e.scrollWidth > e.clientWidth + 1)
          return [...outside, ...cut].map((e) => `${e.tagName} ${e.textContent.slice(0, 40)}`)
        })
        expect(problems, `page ${key}, ${width}×${height}`).toEqual([])
      }
    }
  })
}
