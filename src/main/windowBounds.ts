export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const minWindowSize = { width: 800, height: 560 } as const
const widthShare = 0.52
const heightShare = 0.56

/** Opening position and size: centred, a share of the work area, never below the minimum. */
export function openingBounds(workArea: Rect): Rect {
  const width = Math.max(minWindowSize.width, Math.round(workArea.width * widthShare))
  const height = Math.max(minWindowSize.height, Math.round(workArea.height * heightShare))
  return {
    // On a work area smaller than the minimum, keep the title bar reachable.
    x: Math.max(workArea.x, workArea.x + Math.round((workArea.width - width) / 2)),
    y: Math.max(workArea.y, workArea.y + Math.round((workArea.height - height) / 2)),
    width,
    height
  }
}
