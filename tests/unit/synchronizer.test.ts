import { describe, expect, it } from 'vitest'
import { DataStore, serialize } from '../../src/main/data/dataStore'
import { moveInto } from '../../src/main/data/localCopy'
import { synchronize } from '../../src/main/data/synchronizer'
import { emptyBilling } from '../../src/shared/model'
import { FakeRepository, shaOf } from './fakeRepository'

const a = 'projects/a.json'
const b = 'projects/b.json'
const change = (store: DataStore, path: string, local: string | null): void => {
  store.setEntry(path, { base: store.entry(path)?.base ?? null, local })
}

/** Two PCs that start from the same file. */
async function twoPcs(): Promise<{ remote: FakeRepository; one: DataStore; two: DataStore }> {
  const remote = new FakeRepository()
  remote.files.set(a, 'first')
  const [one, two] = [new DataStore(), new DataStore()]
  await synchronize(one, remote)
  await synchronize(two, remote)
  return { remote, one, two }
}

describe('synchronize', () => {
  it('reads a repository, ignoring files that are not its own', async () => {
    const { remote, one } = await twoPcs()
    remote.files.set('README.md', 'hello')
    await synchronize(one, remote)
    expect(one.entries()).toEqual([[a, { base: { sha: shaOf('first'), text: 'first' } }]])
  })

  it('fills an empty repository', async () => {
    const remote = new FakeRepository()
    const store = new DataStore()
    store.write('billing.json', emptyBilling)
    await synchronize(store, remote)
    expect(remote.files.get('billing.json')).toBe(serialize(emptyBilling))
    expect(store.pending()).toEqual([])
  })

  it('carries changes and deletions from one PC to the other', async () => {
    const { remote, one, two } = await twoPcs()
    change(one, a, 'second')
    change(one, b, 'new')
    await synchronize(one, remote)
    await synchronize(two, remote)
    expect([two.text(a), two.text(b)]).toEqual(['second', 'new'])
    change(two, a, null)
    await synchronize(two, remote)
    await synchronize(one, remote)
    expect(one.entry(a)).toBeUndefined()
  })

  it('changes to different files never conflict', async () => {
    const { remote, one, two } = await twoPcs()
    change(one, a, 'second')
    change(two, b, 'new')
    await synchronize(one, remote)
    await synchronize(two, remote)
    expect(two.conflicts()).toEqual([])
    expect(Object.fromEntries(remote.files)).toEqual({ [a]: 'second', [b]: 'new' })
  })

  it('shows both versions when the same file changed twice, and overwrites nothing', async () => {
    const { remote, one, two } = await twoPcs()
    change(one, a, 'from one')
    change(two, a, 'from two')
    await synchronize(one, remote)
    await synchronize(two, remote)
    expect(two.entry(a)).toMatchObject({ local: 'from two', conflict: { theirs: { text: 'from one' } } })
    expect(remote.files.get(a)).toBe('from one')
    // It stays there until somebody chooses.
    await synchronize(two, remote)
    expect(two.conflicts()).toEqual([a])

    two.resolve(a, 'mine')
    await synchronize(two, remote)
    expect(remote.files.get(a)).toBe('from two')
    await synchronize(one, remote)
    expect(one.text(a)).toBe('from two')
  })

  it('a deletion against a change is a conflict too, both ways', async () => {
    const { remote, one, two } = await twoPcs()
    change(one, a, null)
    change(two, a, 'kept')
    await synchronize(one, remote)
    remote.files.set(b, 'something else')
    await synchronize(two, remote)
    expect(two.entry(a)?.conflict).toEqual({ theirs: null })
    two.resolve(a, 'mine')
    await synchronize(two, remote)
    expect(remote.files.get(a)).toBe('kept')

    await synchronize(one, remote)
    change(one, a, null)
    change(two, a, 'again')
    await synchronize(two, remote)
    await synchronize(one, remote)
    expect(one.entry(a)?.conflict?.theirs?.text).toBe('again')
    one.resolve(a, 'theirs')
    expect(one.text(a)).toBe('again')
  })

  it('the same change made twice is not a conflict', async () => {
    const { remote, one, two } = await twoPcs()
    change(one, a, 'same')
    change(two, a, 'same')
    await synchronize(one, remote)
    await synchronize(two, remote)
    expect(two.conflicts()).toEqual([])
    expect(two.pending()).toEqual([])
    expect(remote.writes).toBe(1)
  })

  it('notices a change that arrives while it is sending', async () => {
    const { remote, one } = await twoPcs()
    change(one, a, 'mine')
    remote.beforeChange = () => remote.files.set(a, 'faster')
    await synchronize(one, remote)
    expect(remote.files.get(a)).toBe('faster')
    expect(one.entry(a)?.conflict?.theirs?.text).toBe('faster')
  })

  it('keeps what is written while it is sending', async () => {
    const { remote, one } = await twoPcs()
    change(one, a, 'half')
    remote.beforeChange = () => {
      change(one, a, 'whole')
    }
    await synchronize(one, remote)
    expect(one.entry(a)).toEqual({ base: { sha: shaOf('half'), text: 'half' }, local: 'whole' })
    await synchronize(one, remote)
    expect(remote.files.get(a)).toBe('whole')
  })

  it('does not believe that everything was deleted at once', async () => {
    const { remote, one } = await twoPcs()
    remote.files.clear()
    await expect(synchronize(one, remote)).rejects.toThrow()
    expect(one.text(a)).toBe('first')
  })
})

describe('moveInto', () => {
  it('brings along what was written before connecting, without covering anything', () => {
    const before = new DataStore([
      [a, { base: null, local: 'idea' }],
      [b, { base: null, local: 'other' }]
    ])
    const repository = new DataStore([[b, { base: { sha: '1', text: 'theirs' } }]])
    moveInto(before, repository)
    expect(before.entries()).toEqual([])
    expect(repository.entry(a)).toEqual({ base: null, local: 'idea' })
    expect(repository.entry(b)).toMatchObject({ local: 'other', conflict: { theirs: { text: 'theirs' } } })
  })
})
