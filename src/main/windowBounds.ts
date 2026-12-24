export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const minWindowSize = { width: 800, height: 560 } as const
const share = 0.8

/** Shipyard opens maximised. This is where it goes when it is restored: centred, inside the work area. */
export function restoredBounds(workArea: Rect): Rect {
  const width = Math.max(minWindowSize.width, Math.round(workArea.width * share))
  const height = Math.max(minWindowSize.height, Math.round(workArea.height * share))
  return {
    // On a work area smaller than the minimum, keep the title bar reachable.
    x: Math.max(workArea.x, workArea.x + Math.round((workArea.width - width) / 2)),
    y: Math.max(workArea.y, workArea.y + Math.round((workArea.height - height) / 2)),
    width,
    height
  }
}
