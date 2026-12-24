import { historyDays, type HistoryPoint, type HistoryView } from '../../../shared/state'

export interface Day {
  date: Date
  /** Average answer, in ms. Null when nothing answered or nobody looked. */
  ms: number | null
  /** Some checks had no answer. */
  outage: boolean
  /** How long the outages of that day lasted, when it is known. */
  outageMinutes: number | null
}

/** One value for each day of the calendar, the last one is today. */
export function daysOf({ points, incidents }: HistoryView, now: number): Day[] {
  const today = new Date(now)
  const dates = Array.from(
    { length: historyDays },
    (_, index) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - (historyDays - 1 - index), 12)
  )
  const place = new Map(dates.map((date, index) => [date.toDateString(), index]))
  const parts = dates.map((): HistoryPoint[] => [])
  const lengths = dates.map((): number[] => [])
  const step = (historyDays * 86_400_000) / points.length
  points.forEach((point, index) => {
    const day = place.get(new Date(now - (points.length - 1 - index) * step).toDateString())
    if (day !== undefined) parts[day]?.push(point)
  })
  for (const { start, minutes } of incidents) {
    const day = place.get(new Date(start).toDateString())
    if (day !== undefined) lengths[day]?.push(minutes ?? Math.max(1, Math.round((now - Date.parse(start)) / 60_000)))
  }
  return dates.map((date, index) => {
    const answers = (parts[index] ?? []).filter((point) => typeof point === 'number')
    const known = lengths[index] ?? []
    const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)
    return {
      date,
      ms: answers.length > 0 ? Math.round(sum(answers) / answers.length) : null,
      outage: known.length > 0 || (parts[index]?.includes('down') ?? false),
      outageMinutes: known.length > 0 ? sum(known) : null
    }
  })
}

/** The height of each bar, in per cent of the slowest day. An outage fills the whole height. */
export function barHeights(days: readonly Day[]): number[] {
  const top = Math.max(1, ...days.map(({ ms, outage }) => (outage ? 0 : (ms ?? 0)))) * 1.05
  return days.map(({ ms, outage }) => (outage ? 100 : Math.round(((ms ?? 0) / top) * 100)))
}

/** Whether the 30 days are known almost entirely: a day may be missing. */
export function isWholeMonth(points: readonly HistoryPoint[]): boolean {
  return points.filter((point) => point === null).length <= 4
}
