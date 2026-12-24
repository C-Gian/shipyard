import { describe, expect, it } from 'vitest'
import { restoredBounds } from '../../src/main/windowBounds'

const area = (width: number, height: number, x = 0, y = 0) => ({ x, y, width, height })

describe('restoredBounds', () => {
  it('takes four fifths of the work area, centred', () => {
    expect(restoredBounds(area(2560, 1400))).toEqual({ x: 256, y: 140, width: 2048, height: 1120 })
  })

  it('never goes below 800×560', () => {
    expect(restoredBounds(area(960, 640))).toEqual({ x: 80, y: 40, width: 800, height: 560 })
  })

  it('respects a taskbar on the left or at the top', () => {
    expect(restoredBounds(area(2000, 1000, 80, 40))).toMatchObject({ x: 280, y: 140 })
  })

  it('keeps the title bar visible when the screen is smaller than the minimum', () => {
    expect(restoredBounds(area(700, 480))).toEqual({ x: 0, y: 0, width: 800, height: 560 })
  })
})
