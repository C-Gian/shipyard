import type { HistoryPoint } from '../../../shared/state'

const usualMaximum = 600

/** The top of the vertical axis: 600 ms, or the next hundred. */
export function axisMaximum(points: readonly HistoryPoint[]): number {
  const top = Math.max(0, ...points.filter((point) => typeof point === 'number'))
  return top <= usualMaximum ? usualMaximum : Math.ceil(top / 100) * 100
}

/** Whether the 30 days are known almost entirely: a day may be missing. */
export function isWholeMonth(points: readonly HistoryPoint[]): boolean {
  return points.filter((point) => point === null).length <= 4
}

export interface Curve {
  line: string
  /** The line closed down to the bottom, when it has no gaps. */
  area: string | null
  /** Horizontal positions with no answer. */
  down: number[]
  end: { x: number; y: number } | null
  y: (ms: number) => number
}

/** The curve gives more room to small values, where most projects are. */
export function curve(points: readonly HistoryPoint[], width: number, height: number, maximum: number): Curve {
  const x = (index: number): number => (index * width) / (points.length - 1)
  const y = (ms: number): number => height - 1 - Math.pow(Math.min(ms, maximum) / maximum, 0.72) * (height - 3)
  const parts: string[] = []
  points.forEach((point, index) => {
    if (typeof point !== 'number') return
    const place = `${x(index).toFixed(1)} ${y(point).toFixed(1)}`
    const joined = typeof points[index - 1] === 'number'
    const alone = !joined && typeof points[index + 1] !== 'number'
    parts.push(`${joined ? 'L' : 'M'}${place}${alone ? 'h0' : ''}`)
  })
  const line = parts.join('')
  const last = points.at(-1)
  return {
    line,
    area: points.every((point) => typeof point === 'number') ? `${line}L${width} ${height}L0 ${height}z` : null,
    down: points.flatMap((point, index) => (point === 'down' ? [x(index)] : [])),
    end: typeof last === 'number' ? { x: width, y: y(last) } : null,
    y
  }
}

/** The moment of a point: four each day, the last one is now. */
export function pointDate(index: number, length: number, now: number): Date {
  return new Date(now - Math.round((length - 1 - index) / 4) * 86_400_000)
}
