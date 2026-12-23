import { resolve } from 'node:path'
import type { ElectronApplication, Page } from '@playwright/test'
import { expect, test } from './launch'

// Compares the app with the live prototype, both drawn by the same Electron.
const prototype = resolve('referenceUI/prototype.html')
const titleBarHeight = 60
const sizes = [
  [800, 560],
  [1000, 600],
  [1340, 810],
  [2560, 1440]
] as const

/** Lays the page out at an exact size, larger than the screen if needed. Pixels follow Windows scaling. */
async function setSize(page: Page, width: number, height: number): Promise<void> {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 0,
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

for (const [width, height] of sizes) {
  test(`the title bar matches the prototype at ${width}×${height}`, async ({ app, page }, info) => {
    const clip = { x: 0, y: 0, width, height: titleBarHeight }
    const reference = await openPrototype(app)
    await setSize(page, width, height)
    // The prototype has a 52 px strip of its own controls at the bottom.
    await setSize(reference, width, height + 52)
    await reference.evaluate(`cur.size = '${width}x${height}'; go('first'); fit()`)

    const actual = await page.screenshot({ clip })
    const expected = await reference.screenshot({ clip })
    await page.screenshot({ path: info.outputPath(`app-${width}.png`) })
    expect(await differentPixels(app, actual, expected)).toBe(0)
  })
}

test('nothing overflows sideways at any size', async ({ page }) => {
  for (const [width, height] of [...sizes, [979, 560], [980, 560], [1279, 700], [1800, 900]] as const) {
    await setSize(page, width, height)
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter((element) => element.getBoundingClientRect().right > innerWidth + 0.5)
        .map((element) => element.tagName)
    )
    expect(overflow, `${width}×${height}`).toEqual([])
  }
})
