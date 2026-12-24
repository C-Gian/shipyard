import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { DataStore, paths, serialize, type Entry } from '../../src/main/data/dataStore'
import { moveInto } from '../../src/main/data/localCopy'
import { migrate, withServer } from '../../src/main/data/migration'
import { synchronize } from '../../src/main/data/synchronizer'
import { creditView, ownedCosts } from '../../src/shared/credit'
import { emptyBilling, type OldServer, type Project } from '../../src/shared/model'
import { FakeRepository, shaOf } from './fakeRepository'

/** A server, a project and a balance as Shipyard 0.9 wrote them. */
const server = (id: string, extra: object = {}): OldServer => ({
  schemaVersion: 1,
  id,
  name: id,
  provider: 'Example Hosting',
  panelUrl: `https://panel.example.com/${id}`,
  renewal: { costCents: 999, date: '2027-01-31', frequency: 'monthly' },
  ...extra
})
const oldProject = (id: string, serverId: string | null, extra: object = {}) => ({
  schemaVersion: 1,
  id,
  name: id,
  type: 'website',
  status: 'production',
  description: '',
  repository: null,
  links: { site: null, log: null },
  serverId,
  healthCheck: { kind: 'none' },
  version: { source: 'manual', value: '' },
  notes: '',
  ...extra
})
const oldBilling = {
  schemaVersion: 1,
  balance: { cents: 2000, date: '2027-02-01' },
  vat: { included: true, rateBasisPoints: 2200 }
}
/** What decides, in Shipyard 0.9, whether a file can be shown and written. */
const readableByOld = (text: string | undefined): boolean =>
  z.looseObject({ schemaVersion: z.literal(1) }).safeParse(JSON.parse(text ?? '')).success

const project = (value: object): Project => ({ costs: [], ...value }) as unknown as Project

/** vps-one has one project, vps-two has two, vps-none has none. */
function oldRepository(): FakeRepository {
  const remote = new FakeRepository()
  const files = {
    [paths.project('moonbot')]: oldProject('moonbot', 'vps-one', { notes: '## Hello', colour: 'blue' }),
    [paths.project('nimbus')]: oldProject('nimbus', 'vps-two'),
    [paths.project('quayside')]: oldProject('quayside', 'vps-two'),
    [paths.project('pico')]: oldProject('pico', null),
    [paths.server('vps-one')]: server('vps-one', { rack: 'B' }),
    [paths.server('vps-two')]: server('vps-two'),
    [paths.server('vps-none')]: server('vps-none'),
    [paths.billing]: oldBilling
  }
  for (const [path, value] of Object.entries(files)) remote.files.set(path, serialize(value))
  return remote
}
const read = (remote: FakeRepository, path: string): Project => JSON.parse(remote.files.get(path) ?? '') as Project
const find = (store: DataStore, id: string): Project => {
  const found = store.read().projects.find((each) => each.id === id)
  if (!found) throw new Error(`No ${id}`)
  return found
}
/** Every cost, whoever has it. */
const allCosts = (store: DataStore): string[] =>
  store.read().projects.flatMap(({ id, costs }) => costs.map((cost) => `${id}: ${cost.name}`))

function assign(store: DataStore, serverId: string, projectId: string): void {
  const chosen = store.read().unassigned.find(({ id }) => id === serverId)
  if (!chosen) throw new Error(`No ${serverId}`)
  store.write(paths.project(projectId), withServer(find(store, projectId), chosen))
}

describe('a server becomes a cost', () => {
  it('of its only project, with everything it said', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    await synchronize(store, remote)

    const moonbot = read(remote, paths.project('moonbot'))
    expect(moonbot).toMatchObject({
      schemaVersion: 2,
      colour: 'blue',
      costs: [
        {
          id: 'server-vps-one',
          name: 'vps-one',
          costCents: 999,
          frequency: 'monthly',
          date: '2027-01-31',
          paidFromCredit: true
        }
      ],
      fromServers: [server('vps-one', { rack: 'B' })]
    })
    expect(moonbot.notes).toBe('## Hello\n\n**vps-one**: Example Hosting, <https://panel.example.com/vps-one>')
    expect(remote.files.has(paths.server('vps-one'))).toBe(false)
  })

  it('only when the owner says of which project, if there are several or none', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    await synchronize(store, remote)
    expect(store.read().unassigned.map(({ id }) => id)).toEqual(['vps-none', 'vps-two'])
    expect(remote.files.has(paths.server('vps-two'))).toBe(true)
    expect(remote.files.has(paths.server('vps-none'))).toBe(true)

    assign(store, 'vps-two', 'quayside')
    assign(store, 'vps-none', 'pico')
    expect(store.read().unassigned).toEqual([])
    await synchronize(store, remote)
    expect(allCosts(store).sort()).toEqual(['moonbot: vps-one', 'pico: vps-none', 'quayside: vps-two'])
    expect([...remote.files.keys()].filter((path) => path.startsWith('servers/'))).toEqual([])
    // The other project still remembers where it ran.
    expect(read(remote, paths.project('nimbus')).serverId).toBe('vps-two')
  })

  it('without changing the estimate, before, during and after', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    const credit = () => {
      const { projects, unassigned, waiting, billing } = store.read()
      const { estimateCents, monthlyCents, gap } = creditView(
        billing,
        ownedCosts(projects, [...unassigned, ...waiting]),
        '2027-03-03'
      )
      return { estimateCents, monthlyCents, gap: gap?.date }
    }
    await synchronize(store, remote)
    const expected = { estimateCents: 2000 - 3 * 999, monthlyCents: 3 * 999, gap: '2027-03-31' }
    expect(credit()).toEqual(expected)
    assign(store, 'vps-two', 'nimbus')
    assign(store, 'vps-none', 'nimbus')
    expect(credit()).toEqual(expected)
    await synchronize(store, remote)
    expect(credit()).toEqual(expected)
  })
})

describe('doing it again', () => {
  it('changes nothing', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    await synchronize(store, remote)
    const files = new Map(remote.files)
    const { writes } = remote
    await synchronize(store, remote)
    await synchronize(new DataStore(), remote)
    expect(remote.files).toEqual(files)
    expect(remote.writes).toBe(writes)
    expect(store.pending()).toEqual([])
  })

  it('from two PCs at the same moment gives one cost and no conflict', async () => {
    const remote = oldRepository()
    const [one, two] = [new DataStore(), new DataStore()]
    // The second PC migrates everything while the first one is about to write.
    remote.beforeChange = () => {
      for (const [path, text] of fastPc) if (text === null) remote.files.delete(path)
      else remote.files.set(path, text)
    }
    const other = oldRepository()
    await synchronize(two, other)
    const fastPc: [string, string | null][] = [
      ...other.files,
      [paths.server('vps-one'), null]
    ]
    await synchronize(one, remote)
    await synchronize(one, remote)
    expect(one.conflicts()).toEqual([])
    expect(allCosts(one)).toEqual(['moonbot: vps-one'])
    expect(remote.files).toEqual(other.files)
  })

  it('does not bring back a cost that was deleted', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    await synchronize(store, remote)
    store.write(paths.project('moonbot'), { ...find(store, 'moonbot'), costs: [] })
    // An older version puts the server back.
    remote.files.set(paths.server('vps-one'), serialize(server('vps-one', { rack: 'B' })))
    await synchronize(store, remote)
    expect(find(store, 'moonbot').costs).toEqual([])
    expect(remote.files.has(paths.server('vps-one'))).toBe(false)
  })

  it('keeps one cost when two PCs gave the same server to different projects', () => {
    const vps = server('vps-two')
    const [a, b] = [oldProject('a', 'vps-two'), oldProject('b', 'vps-two')].map((each) => withServer(project(each), vps))
    if (!a || !b) throw new Error('Missing')
    const { projects, changed } = migrate([b, a], [])
    expect(projects.map(({ id, costs }) => [id, costs.length])).toEqual([['a', 1], ['b', 0]])
    expect([...changed]).toEqual(['b'])
  })
})

describe('old files stay until the new ones are safe', () => {
  it('when sending stops half way', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    let writes = 0
    const real = remote.write.bind(remote)
    remote.write = (path, text, sha) => {
      writes++
      return writes > 1 ? Promise.reject(new Error('The network is gone')) : real(path, text, sha)
    }
    await expect(synchronize(store, remote)).rejects.toThrow('The network is gone')
    expect([...remote.files.keys()].filter((path) => path.startsWith('servers/'))).toHaveLength(3)
    remote.write = real
    await synchronize(store, remote)
    expect(allCosts(store)).toEqual(['moonbot: vps-one'])
    expect(remote.files.has(paths.server('vps-one'))).toBe(false)
  })

  it('deletes a server only after its project is on GitHub', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    const real = remote.delete.bind(remote)
    let checked = false
    remote.delete = (path, sha) => {
      expect(path).toBe(paths.server('vps-one'))
      expect(read(remote, paths.project('moonbot')).costs).toHaveLength(1)
      expect(readableByOld(remote.files.get(paths.billing))).toBe(false)
      checked = true
      return real(path, sha)
    }
    await synchronize(store, remote)
    expect(checked).toBe(true)
  })

  it('works on this PC only, without GitHub, and follows to a repository later', () => {
    const mine = (value: unknown): Entry => ({ base: null, local: serialize(value) })
    const store = new DataStore([
      [paths.project('moonbot'), mine(oldProject('moonbot', 'vps-one'))],
      [paths.server('vps-one'), mine(server('vps-one'))],
      [paths.server('vps-none'), mine(server('vps-none'))],
      [paths.billing, mine(oldBilling)]
    ])
    expect(store.migrateFiles()).toBe(true)
    expect(store.migrateFiles()).toBe(false)
    expect(store.entry(paths.server('vps-one'))).toBeUndefined()
    expect(store.read()).toMatchObject({ unassigned: [{ id: 'vps-none' }], broken: [] })
    const repository = new DataStore()
    moveInto(store, repository)
    expect(allCosts(repository)).toEqual(['moonbot: vps-one'])
  })

  it('waits when a project that uses the server cannot be read, and still counts its cost', async () => {
    const remote = oldRepository()
    remote.files.set(paths.project('moonbot'), '{ "schemaVersion": 1, "serverId": "vps-one", "na')
    const store = new DataStore()
    await synchronize(store, remote)
    expect(store.read().waiting.map(({ id }) => id)).toEqual(['vps-one'])
    expect(store.read().unassigned.map(({ id }) => id)).not.toContain('vps-one')
    expect(remote.files.has(paths.server('vps-one'))).toBe(true)
  })
})

describe('an older version on the other PC', () => {
  it('cannot read, and so cannot write, the new projects and the balance', async () => {
    const remote = oldRepository()
    await synchronize(new DataStore(), remote)
    expect(readableByOld(remote.files.get(paths.project('moonbot')))).toBe(false)
    expect(readableByOld(remote.files.get(paths.billing))).toBe(false)
    // What did not change stays as it was, for both.
    expect(readableByOld(remote.files.get(paths.project('pico')))).toBe(true)
  })

  it('does not lose the costs even if it writes its own copy over them', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    await synchronize(store, remote)
    const old = serialize(oldProject('moonbot', 'vps-one', { notes: 'Written by the old one' }))
    remote.files.set(paths.project('moonbot'), old)
    await synchronize(store, remote)
    expect(read(remote, paths.project('moonbot'))).toMatchObject({
      schemaVersion: 2,
      notes: 'Written by the old one',
      costs: [{ name: 'vps-one' }]
    })
    expect(store.conflicts()).toEqual([])
  })

  it('changes a project while the migration is being sent: both changes are kept', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    remote.beforeChange = () =>
      remote.files.set(paths.project('moonbot'), serialize(oldProject('moonbot', 'vps-one', { notes: 'Faster' })))
    await synchronize(store, remote)
    await synchronize(store, remote)
    expect(store.conflicts()).toEqual([])
    expect(find(store, 'moonbot').notes).toMatch(/^Faster/)
    expect(allCosts(store)).toEqual(['moonbot: vps-one'])
  })

  it('changes a price after the move: the new price counts, unless it changed here too', async () => {
    const remote = oldRepository()
    const store = new DataStore()
    await synchronize(store, remote)
    const dearer = (costCents: number) =>
      serialize(server('vps-one', { rack: 'B', renewal: { costCents, date: '2027-01-31', frequency: 'monthly' } }))
    remote.files.set(paths.server('vps-one'), dearer(1200))
    await synchronize(store, remote)
    expect(find(store, 'moonbot').costs).toMatchObject([{ costCents: 1200 }])
    expect(remote.files.has(paths.server('vps-one'))).toBe(false)

    const moonbot = find(store, 'moonbot')
    store.write(paths.project('moonbot'), { ...moonbot, costs: moonbot.costs.map((c) => ({ ...c, costCents: 1300 })) })
    remote.files.set(paths.server('vps-one'), dearer(1400))
    await synchronize(store, remote)
    expect(find(store, 'moonbot').costs).toMatchObject([{ costCents: 1300 }])
  })

  it('keeps the costs when the owner prefers its version of a conflict', () => {
    const known = withServer(project(oldProject('moonbot', 'vps-one')), server('vps-one'))
    const theirs = serialize(oldProject('moonbot', 'vps-one', { notes: 'theirs' }))
    const path = paths.project('moonbot')
    const store = new DataStore([
      [
        path,
        {
          base: { sha: 'one', text: serialize(known) },
          local: serialize({ ...known, notes: 'mine' }),
          conflict: { theirs: { sha: shaOf(theirs), text: theirs } }
        }
      ]
    ])
    store.resolve(path, 'theirs')
    expect(find(store, 'moonbot')).toMatchObject({ notes: 'theirs', costs: [{ name: 'vps-one' }] })
  })

  it('leaves new data alone: what this version writes is never read as version 1', () => {
    const store = new DataStore()
    store.write(paths.billing, emptyBilling)
    expect(readableByOld(store.text(paths.billing) ?? '')).toBe(false)
  })
})
