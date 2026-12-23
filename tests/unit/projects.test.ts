import { describe, expect, it } from 'vitest'
import { axisMaximum, curve } from '../../src/renderer/src/lib/chart'
import { duration, editableCents, formatter, parseBasisPoints, parseCents } from '../../src/renderer/src/lib/format'
import { firstToShow, matching, noFilters, ordered, statusCounts } from '../../src/renderer/src/lib/projects'
import { demoData } from '../../src/main/demo/demoData'
import { noHealth, type ProjectView } from '../../src/shared/state'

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

  it('counts each status with the other filters applied', () => {
    const searched = { query: '', words, filters: { ...noFilters, type: 'website', status: 'planned' } as const }
    expect(matching(projects, searched)).toEqual([])
    expect(Object.fromEntries(statusCounts(projects, searched))).toMatchObject({ production: 2, testing: 1, planned: 0 })
  })

  it('finds projects without a server', () => {
    const shown = matching(projects, { query: '', words, filters: { ...noFilters, serverId: 'none', status: 'production' } })
    expect(shown.map((project) => project.name)).toEqual(['Kelp'])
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

describe('the chart', () => {
  it('grows its axis by hundreds, and ignores gaps', () => {
    expect(axisMaximum([10, null, 'down', 600])).toBe(600)
    expect(axisMaximum([1240])).toBe(1300)
    expect(axisMaximum([])).toBe(600)
  })

  it('breaks the line where nobody was looking, and shows a lonely point', () => {
    const { line, area, down, end } = curve([100, 100, null, 100, 'down', null], 500, 100, 600)
    expect(line.match(/M/g)).toHaveLength(2)
    expect(line).toMatch(/h0$/)
    expect(area).toBeNull()
    expect(down).toEqual([400])
    expect(end).toBeNull()
  })
})
