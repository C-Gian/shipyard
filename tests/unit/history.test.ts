import { describe, expect, it } from 'vitest'
import { addSample, historyView, recent, spanMs, usualMs, type Samples, type Watched } from '../../src/main/health/history'
import { historyPoints } from '../../src/shared/state'

const now = Date.parse('2027-03-03T14:32:00Z')
const hours = (count: number): number => now - count * 3_600_000
const iso = (time: number): string => new Date(time).toISOString()

describe('history', () => {
  it('shows gaps where nobody was looking', () => {
    const samples: Samples = {}
    addSample(samples, hours(24), 100)
    addSample(samples, hours(24), 200)
    const { points, uptimePercent } = historyView(samples, undefined, null, now)
    expect(points).toHaveLength(historyPoints)
    expect(points.filter((point) => point !== null)).toEqual([150])
    expect(points.at(-5)).toBe(150)
    expect(uptimePercent).toBeNull()
  })

  it('ends with what is true now', () => {
    const samples: Samples = {}
    addSample(samples, now, 'down')
    expect(historyView(samples, undefined, 90, now).points.at(-1)).toBe(90)
    expect(historyView({}, undefined, 'down', now).points.at(-1)).toBe('down')
    expect(historyView(samples, undefined, null, now).points.at(-1)).toBe('down')
  })

  it('adds what UptimeRobot saw, with its interruptions', () => {
    const watched: Watched = {
      averages: { [String(Math.floor(hours(48) / spanMs))]: 210.4 },
      uptimePercent: 99.9,
      incidents: [
        { start: iso(hours(72)), end: iso(hours(72) + 25 * 60_000) },
        { start: iso(hours(40 * 24)), end: iso(hours(39 * 24)) },
        { start: iso(hours(1)), end: null }
      ]
    }
    const view = historyView({}, watched, 'down', now)
    expect(view.points.filter((point) => typeof point === 'number')).toEqual([210])
    expect(view.points.at(-13)).toBe('down')
    // The old one is outside the 30 days.
    expect(view.incidents.map(({ minutes }) => minutes)).toEqual([null, 25])
  })

  it('forgets what is older than the chart', () => {
    const samples: Samples = {}
    addSample(samples, hours(31 * 24), 100)
    addSample(samples, hours(5), 100)
    expect(Object.keys(recent(samples, now))).toHaveLength(1)
  })

  it('says what is usual only with enough answers', () => {
    const samples: Samples = {}
    for (let i = 0; i < 19; i++) addSample(samples, now, 100)
    expect(usualMs(samples, undefined)).toBeNull()
    addSample(samples, now, 100)
    expect(usualMs(samples, undefined)).toBe(100)
  })
})
