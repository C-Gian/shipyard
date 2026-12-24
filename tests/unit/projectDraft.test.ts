import { describe, expect, it } from 'vitest'
import { commandSchema } from '../../src/shared/commands'
import type { Project } from '../../src/shared/model'
import {
  costField,
  draftOf,
  inputOf,
  newCost,
  problemsOf,
  repositoryName,
  type ProjectDraft
} from '../../src/renderer/src/lib/projectDraft'

const today = '2027-03-03'
const project: Project = {
  schemaVersion: 2,
  id: 'nimbus',
  name: 'Nimbus',
  type: 'website',
  status: 'production',
  description: 'A small cloud.',
  repository: 'example/nimbus',
  links: { site: 'https://project.example.com', log: null },
  healthCheck: { kind: 'http', url: 'https://project.example.com/health' },
  version: { source: 'github' },
  notes: '## Hello',
  costs: [
    { id: 'vps', name: 'VPS', costCents: 999, frequency: 'monthly', date: '2027-01-31', paidFromCredit: true },
    { id: 'domain', name: 'Domain', costCents: 1200, frequency: 'yearly', date: '2027-08-01', paidFromCredit: false }
  ],
  machine: null
}
const empty = (part: Partial<ProjectDraft> = {}): ProjectDraft => ({ ...draftOf(null, today, 'en'), ...part })

describe('the form of a project', () => {
  it('has the same fields, empty to add and filled in to edit', () => {
    const [add, edit] = [draftOf(null, today, 'en'), draftOf(project, today, 'en')]
    expect(Object.keys(add)).toEqual(Object.keys(edit))
    expect(add).toMatchObject({ name: '', status: 'planned', check: 'none', costs: [], repository: '' })
    expect(edit).toMatchObject({
      name: 'Nimbus',
      check: 'http',
      address: 'https://project.example.com/health',
      repository: 'example/nimbus',
      versionSource: 'github'
    })
  })

  it('saved without touching anything, changes nothing', () => {
    for (const language of ['en', 'it']) {
      const { id, ...input } = inputOf(draftOf(project, today, language), project, today)
      expect(id).toBe('nimbus')
      expect(project).toMatchObject(input)
    }
  })

  it('needs only a name', () => {
    expect(problemsOf(empty())).toEqual(['name'])
    const draft = empty({ name: '  Paper lantern ' })
    expect(problemsOf(draft)).toEqual([])
    const input = inputOf(draft, null, today)
    expect(input).toMatchObject({ id: null, name: 'Paper lantern', repository: null, costs: [], healthCheck: { kind: 'none' } })
    expect(commandSchema.safeParse({ type: 'project/save', project: input }).success).toBe(true)
  })

  it('finds what to correct, in the order of the form', () => {
    const draft = empty({
      check: 'http',
      address: 'project.example.com',
      costs: [{ ...newCost('new-1'), amount: '-1' }],
      site: 'ftp://project.example.com',
      log: 'https://project.example.com/log',
      repository: 'just a name'
    })
    expect(problemsOf(draft)).toEqual([
      'name',
      'address',
      costField('new-1', 'name'),
      costField('new-1', 'amount'),
      costField('new-1', 'date'),
      'site',
      'repository'
    ])
    expect(problemsOf(empty({ name: 'Beacon', check: 'healthchecks' }))).toEqual(['signal'])
  })

  it('takes the version from GitHub only if there is a repository', () => {
    const draft = empty({ name: 'Orbit', versionSource: 'github', versionValue: '0.2.0' })
    expect(inputOf(draft, null, today).version).toEqual({ source: 'manual', value: '0.2.0' })
    expect(inputOf({ ...draft, repository: 'example/orbit' }, null, today).version).toEqual({ source: 'github' })
  })

  it.each([
    ['example/nimbus', 'example/nimbus'],
    [' https://github.com/example/nimbus ', 'example/nimbus'],
    ['github.com/example/nimbus/releases?page=2', 'example/nimbus'],
    ['git@github.com:example/nimbus.git', 'example/nimbus'],
    ['', '']
  ])('reads the repository in "%s"', (text, name) => {
    expect(repositoryName(text)).toBe(name)
  })
})

describe('the costs in the form', () => {
  it('a new one is paid from credit, every month', () => {
    const costs = [{ ...newCost('new-1'), name: ' Database ', amount: '4,50', date: '2027-03-28' }]
    expect(inputOf(empty({ name: 'Fathom', costs }), null, today).costs).toEqual([
      { id: null, name: 'Database', costCents: 450, frequency: 'monthly', date: '2027-03-28', paidFromCredit: true }
    ])
  })

  it('shows the next renewal, but remembers the 31st until the date is changed', () => {
    const draft = draftOf(project, today, 'en')
    const [vps] = draft.costs
    if (!vps) throw new Error('No cost')
    expect(vps).toMatchObject({ amount: '9.99', date: '2027-03-31' })
    const saved = (part: Partial<typeof vps>) => inputOf({ ...draft, costs: [{ ...vps, ...part }] }, project, today).costs[0]
    expect(saved({ amount: '10.99' })).toMatchObject({ id: 'vps', date: '2027-01-31', costCents: 1099 })
    expect(saved({ date: '2027-03-20' })).toMatchObject({ id: 'vps', date: '2027-03-20' })
    expect(saved({ frequency: 'yearly' })).toMatchObject({ date: '2027-03-31', frequency: 'yearly' })
  })

  it('one that is removed is no longer sent', () => {
    const draft = draftOf(project, today, 'en')
    expect(inputOf({ ...draft, costs: draft.costs.slice(1) }, project, today).costs.map(({ id }) => id)).toEqual(['domain'])
  })
})
