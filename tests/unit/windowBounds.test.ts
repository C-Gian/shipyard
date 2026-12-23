import { describe, expect, it } from 'vitest'
import { openingBounds } from '../../src/main/windowBounds'

const area = (width: number, height: number, x = 0, y = 0) => ({ x, y, width, height })

describe('openingBounds', () => {
  it('takes 52% of the width and 56% of the height, centred', () => {
    expect(openingBounds(area(2560, 1400))).toEqual({ x: 615, y: 308, width: 1331, height: 784 })
  })

  it('opens at 998 px on a Full HD screen, above the compact layout', () => {
    expect(openingBounds(area(1920, 1040))).toMatchObject({ width: 998, height: 582 })
  })

  it('never goes below 800×560', () => {
    expect(openingBounds(area(1280, 680))).toEqual({ x: 240, y: 60, width: 800, height: 560 })
  })

  it('respects a taskbar on the left or at the top', () => {
    expect(openingBounds(area(2000, 1000, 80, 40))).toMatchObject({ x: 560, y: 260 })
  })

  it('keeps the title bar visible when the screen is smaller than the minimum', () => {
    expect(openingBounds(area(700, 480))).toEqual({ x: 0, y: 0, width: 800, height: 560 })
  })
})
