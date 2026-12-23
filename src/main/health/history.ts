import { z } from 'zod'
import { historyDays, historyPoints, type HistoryPoint, type HistoryView } from '../../shared/state'

/** A point of the chart covers six hours. */
export const spanMs = (historyDays * 86_400_000) / historyPoints
export const spanOf = (time: number): number => Math.floor(time / spanMs)

/** What was seen in each span: sum and number of the answers, and whether it was ever down. */
export const samplesSchema = z.record(
  z.string().regex(/^\d+$/),
  z.object({ sum: z.number(), count: z.number().int().nonnegative(), down: z.boolean() })
)
export type Samples = z.infer<typeof samplesSchema>

export const watchedSchema = z.object({
  /** Average response time of each span. */
  averages: z.record(z.string().regex(/^\d+$/), z.number()),
  uptimePercent: z.number().nullable(),
  incidents: z.array(z.object({ start: z.string(), end: z.string().nullable() }))
})
/** What UptimeRobot saw, also while Shipyard was closed. */
export type Watched = z.infer<typeof watchedSchema>

export function addSample(samples: Samples, time: number, result: number | 'down'): void {
  const span = (samples[String(spanOf(time))] ??= { sum: 0, count: 0, down: false })
  if (result === 'down') span.down = true
  else {
    span.sum += result
    span.count++
  }
}

/** Forgets what is older than the chart. */
export function recent(samples: Samples, now: number): Samples {
  const oldest = spanOf(now) - historyPoints
  return Object.fromEntries(Object.entries(samples).filter(([span]) => Number(span) > oldest))
}

const usualNeeds = 20

/** The middle value of what it normally takes, or null with too few answers. */
export function usualMs(samples: Samples, watched: Watched | undefined): number | null {
  const own = Object.values(samples).filter(({ count }) => count > 0)
  const averages = own.map(({ sum, count }) => sum / count)
  const answers = own.reduce((total, { count }) => total + count, 0)
  const all = [...(watched ? Object.values(watched.averages) : []), ...averages].sort((a, b) => a - b)
  if (answers < usualNeeds && all.length < usualNeeds) return null
  const middle = all[Math.floor(all.length / 2)]
  return middle === undefined ? null : Math.round(middle)
}

/** 30 days of points. Where nobody was looking there is a gap, never a guess. */
export function historyView(
  samples: Samples,
  watched: Watched | undefined,
  current: HistoryPoint,
  now: number
): HistoryView {
  const last = spanOf(now)
  const oldest = now - historyDays * 86_400_000
  const incidents = (watched?.incidents ?? []).filter(({ end }) => end === null || Date.parse(end) > oldest)
  const points = Array.from({ length: historyPoints }, (_, index): HistoryPoint => {
    const span = last - (historyPoints - 1 - index)
    if (span === last && current !== null) return current
    const [from, to] = [span * spanMs, (span + 1) * spanMs]
    const own = samples[span]
    const wasDown = incidents.some(
      ({ start, end }) => Date.parse(start) < to && (end === null ? now : Date.parse(end)) > from
    )
    if (own?.down || wasDown) return 'down'
    const average = watched?.averages[span] ?? (own && own.count > 0 ? own.sum / own.count : null)
    return average === null ? null : Math.round(average)
  })
  return {
    points,
    uptimePercent: watched?.uptimePercent ?? null,
    incidents: incidents
      .map(({ start, end }) => ({
        start,
        minutes: end === null ? null : Math.max(1, Math.round((Date.parse(end) - Date.parse(start)) / 60_000))
      }))
      .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))
  }
}
