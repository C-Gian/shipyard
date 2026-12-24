import { describe, expect, it } from 'vitest'
import { DataStore, fileKind, paths, serialize, type Entry } from '../../src/main/data/dataStore'
import { emptyBilling, newId, type Project } from '../../src/shared/model'

const project = (id: string, extra: object = {}): Project => ({
  schemaVersion: 2,
  id,
  name: id,
  type: 'website',
  status: 'planned',
  description: '',
  repository: null,
  links: { site: null, log: null },
  healthCheck: { kind: 'none' },
  version: { source: 'manual', value: '' },
  notes: '',
  costs: [],
  machine: null,
  ...extra
})
const synced = (value: unknown, sha = 'one'): Entry => ({
  base: { sha, text: typeof value === 'string' ? value : serialize(value) }
})

describe('DataStore', () => {
  it('reads good files even when others are broken', () => {
    const store = new DataStore([
      [paths.project('nimbus'), synced(project('nimbus'))],
      [paths.project('torn'), synced('{ "schemaVersion": 1, "na')],
      [paths.project('wrong'), synced(project('wrong', { status: 'flying' }))],
      [paths.project('future'), synced(project('future', { schemaVersion: 3 }))],
      [paths.billing, synced('[]')],
      ['README.md', synced('hello')]
    ])
    const data = store.read()
    expect(data.projects.map((p) => p.id)).toEqual(['nimbus'])
    expect(data.billing).toEqual(emptyBilling)
    expect(data.broken).toEqual([
      { path: 'billing.json', reason: 'invalid' },
      { path: 'projects/future.json', reason: 'newer' },
      { path: 'projects/torn.json', reason: 'invalid' },
      { path: 'projects/wrong.json', reason: 'invalid' }
    ])
  })

  it('never writes over a file it cannot read', () => {
    const store = new DataStore([[paths.billing, synced('oops')]])
    expect(() => {
      store.write(paths.billing, emptyBilling)
    }).toThrow('broken-file')
    expect(store.text(paths.billing)).toBe('oops')
  })

  it('keeps fields it does not know', () => {
    const store = new DataStore([[paths.project('a'), synced(project('a', { colour: 'blue' }))]])
    const [read] = store.read().projects
    if (!read) throw new Error('Missing')
    store.write(paths.project('a'), { ...read, notes: 'hello' })
    expect(JSON.parse(store.text(paths.project('a')) ?? '')).toMatchObject({ colour: 'blue', notes: 'hello' })
  })

  it('knows what is still to be sent', () => {
    const store = new DataStore([[paths.project('a'), synced(project('a'))]])
    store.write(paths.project('b'), project('b'))
    store.remove(paths.project('a'))
    expect(store.pending().sort()).toEqual([paths.project('a'), paths.project('b')])
    expect(store.read().projects.map((p) => p.id)).toEqual(['b'])
    // A file that never reached GitHub leaves nothing behind.
    store.remove(paths.project('b'))
    expect(store.pending()).toEqual([paths.project('a')])
  })

  it('writing the same content back is not a change', () => {
    const store = new DataStore([[paths.project('a'), synced(project('a'))]])
    store.write(paths.project('a'), project('a', { notes: 'x' }))
    store.write(paths.project('a'), project('a'))
    expect(store.pending()).toEqual([])
  })

  it('keeps the version chosen in a conflict', () => {
    const conflict = (): DataStore =>
      new DataStore([
        ['billing.json', { ...synced('base'), local: 'mine', conflict: { theirs: { sha: 'two', text: 'theirs' } } }]
      ])
    const theirs = conflict()
    theirs.resolve('billing.json', 'theirs')
    expect(theirs.entry('billing.json')).toEqual({ base: { sha: 'two', text: 'theirs' } })

    const mine = conflict()
    expect(() => {
      mine.write('billing.json', emptyBilling)
    }).toThrow()
    mine.resolve('billing.json', 'mine')
    expect(mine.entry('billing.json')).toEqual({ base: { sha: 'two', text: 'theirs' }, local: 'mine' })
    expect(mine.pending()).toEqual(['billing.json'])
  })
})

describe('fileKind', () => {
  it('recognises only the paths in the specification', () => {
    expect(fileKind('projects/moon-bot.json')).toBe('project')
    expect(fileKind('servers/vps-alpha.json')).toBe('server')
    for (const path of ['projects/a/b.json', 'projects/../x.json', 'projects/Bad.json', 'other.json', 'projects/a.txt'])
      expect(fileKind(path)).toBeNull()
  })
})

describe('newId', () => {
  it('makes safe and different names', () => {
    expect(newId('Perché No? 2', new Set())).toBe('perche-no-2')
    expect(newId('Nimbus', new Set(['nimbus', 'nimbus-2']))).toBe('nimbus-3')
    expect(newId('船', new Set())).toBe('item')
  })
})
