import { describe, expect, it } from 'vitest'
import { barHeights, daysOf, isWholeMonth } from '../../src/renderer/src/lib/chart'
import { duration, editableCents, formatter, parseBasisPoints, parseCents } from '../../src/renderer/src/lib/format'
import { firstToShow, matching, ordered } from '../../src/renderer/src/lib/projects'
import { demoData } from '../../src/main/demo/demoData'
import { historyPoints, noHealth, type HistoryPoint, type ProjectView } from '../../src/shared/state'

const demo = demoData('down', new Date(2027, 2, 3, 14, 32))
const projects: ProjectView[] = demo.projects.map((project) => ({
  ...project,
  health: demo.health.get(project.id) ?? noHealth,
  history: null,
  release: null
}))
const words = (project: ProjectView): string[] => [project.name, project.type]

describe('the project list', () => {
  it('puts what is down first in its group', () => {
    expect(ordered(projects)[0]?.name).toBe('Moonbot')
    expect(ordered(projects).at(-1)?.status).toBe('archived')
  })

  it('is searched by any part of the words of a project', () => {
    expect(matching(projects, ' NIM ', words).map(({ name }) => name)).toEqual(['Nimbus'])
    expect(matching(projects, 'zzz', words)).toEqual([])
    expect(matching(projects, '', words)).toEqual(ordered(projects))
  })

  it('opens on what is down, then on the last one viewed', () => {
    expect(firstToShow(projects, 'nimbus')?.id).toBe('moonbot')
    const calm = projects.map((project) => ({ ...project, health: noHealth }))
    expect(firstToShow(calm, 'nimbus')?.id).toBe('nimbus')
    expect(firstToShow([], 'nimbus')).toBeUndefined()
  })
})

describe('amounts typed by hand', () => {
  it.each([
    ['20', 2000],
    ['20,5', 2050],
    ['9.99', 999],
    ['€ 9.99', 999],
    ['−1,20 €', -120],
    ['0', 0],
    ['1.234,50', null],
    ['1e3', null],
    ['abc', null],
    ['', null],
    ['9.999', null]
  ])('%s is %s', (text, cents) => {
    expect(parseCents(text)).toBe(cents)
  })

  it('reads a VAT rate, and comes back to the same text', () => {
    expect(parseBasisPoints('22')).toBe(2200)
    expect(parseBasisPoints('8,1 %')).toBe(810)
    expect(parseBasisPoints('101')).toBeNull()
    expect(editableCents(1234, 'it')).toBe('12,34')
  })
})

describe('formats', () => {
  it('follows each language', () => {
    const [en, it_] = [formatter('en'), formatter('it')]
    expect([en.money(-620), it_.money(-620)]).toEqual(['−€6.20', '−6,20 €'])
    expect([en.money(123456), it_.money(123456)]).toEqual(['€1,234.56', '1.234,56 €'])
    expect([en.ms(1240), it_.percent(97.5)]).toEqual(['1,240 ms', '97,5%'])
    expect(en.date('2001-03-14')).toBe('14 Mar 2001')
  })

  it('chooses a unit that says something', () => {
    expect(duration(8_400)).toEqual({ amount: 8, unit: 's' })
    expect(duration(23 * 60_000)).toEqual({ amount: 23, unit: 'min' })
    expect(duration(30 * 3_600_000)).toEqual({ amount: 30, unit: 'h' })
    expect(duration(4 * 86_400_000)).toEqual({ amount: 4, unit: 'd' })
    expect(duration(-5)).toEqual({ amount: 0, unit: 's' })
  })
})

describe('the chart of the last 30 days', () => {
  const now = new Date(2027, 2, 3, 14, 32).getTime()
  /** Every point is 100 ms, but for those said here, counted back from now. */
  const points = (changed: Record<number, HistoryPoint> = {}): HistoryPoint[] =>
    Array.from({ length: historyPoints }, (_, index) => {
      const back = historyPoints - 1 - index
      return back in changed ? (changed[back] ?? null) : 100
    })
  const history = (part: HistoryPoint[], incidents: { start: string; minutes: number | null }[] = []) => ({
    points: part,
    uptimePercent: null,
    incidents
  })

  it('has one day of the calendar for each bar, and the last is today', () => {
    const days = daysOf(history(points()), now)
    expect(days).toHaveLength(30)
    expect([days[0], days[29]].map((day) => day?.date.toDateString())).toEqual(['Tue Feb 02 2027', 'Wed Mar 03 2027'])
    expect(days.every(({ ms, outage }) => ms === 100 && !outage)).toBe(true)
  })

  it('averages the answers of a day, and does not invent those that are missing', () => {
    // At 14:32 today has the points of 14:32, 8:32 and 2:32.
    const days = daysOf(history(points({ 0: 400, 3: null, 4: null, 5: null, 6: null })), now)
    expect(days[29]?.ms).toBe(200)
    expect(days[28]).toMatchObject({ ms: null, outage: false })
  })

  it('marks a day with an outage, and says how long it lasted when it is known', () => {
    const start = new Date(2027, 1, 20, 9, 0).toISOString()
    const seen = daysOf(history(points({ 1: 'down' })), now)[29]
    expect(seen).toMatchObject({ outage: true, outageMinutes: null, ms: 100 })
    const told = daysOf(history(points(), [{ start, minutes: 42 }]), now)
    expect(told.filter(({ outage }) => outage)).toMatchObject([{ outageMinutes: 42 }])
    const open = daysOf(history(points(), [{ start: new Date(now - 23 * 60_000).toISOString(), minutes: null }]), now)
    expect(open[29]?.outageMinutes).toBe(23)
  })

  it('makes an outage as tall as the chart, without flattening the other days', () => {
    const day = { date: new Date(now), outageMinutes: null }
    const heights = barHeights([
      { ...day, ms: 100, outage: false },
      { ...day, ms: 200, outage: false },
      { ...day, ms: 9000, outage: true },
      { ...day, ms: null, outage: false }
    ])
    expect(heights).toEqual([48, 95, 100, 0])
    expect(barHeights([{ ...day, ms: null, outage: false }])).toEqual([0])
  })

  it('speaks of the whole month only when it is known', () => {
    expect(isWholeMonth(points({ 0: null }))).toBe(true)
    expect(isWholeMonth(points({ 0: null, 1: null, 2: null, 3: null, 4: null }))).toBe(false)
  })
})
