import { costOfServer } from '../../shared/credit'
import { projectSchema, schemaVersions, type Cost, type OldServer, type Project } from '../../shared/model'

// Version 1 had servers, each in its own file, and projects that ran on them.
// Version 2 has costs, inside the project that needs them. These rules only
// calculate: the same files always give the same result, on every PC and every
// time, so doing it again changes nothing. `migrateFiles` does the writing.

export interface Migrated {
  projects: Project[]
  /** Projects that differ from their file. */
  changed: Set<string>
  /** Used by no project, or by several: only the owner knows where the cost goes. */
  unassigned: OldServer[]
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const terms = ({ name, costCents, frequency, date }: Cost): unknown[] => [name, costCents, frequency, date]
const maxNotes = 50_000

/** Who provided it and its panel have no field any more: they go to the notes. */
function notesWith(notes: string, { name, provider, panelUrl }: OldServer): string {
  const facts = [provider, panelUrl === null ? '' : `<${new URL(panelUrl).href}>`].filter((fact) => fact !== '')
  if (facts.length === 0) return notes
  const longer = `${notes}${notes === '' ? '' : '\n\n'}**${name}**: ${facts.join(', ')}`
  return longer.length > maxNotes ? notes : longer
}

export function movedInto(project: Project, serverId: string): OldServer | undefined {
  return project.fromServers?.find(({ id }) => id === serverId)
}

/** The project with the cost of that server. Giving it twice changes nothing. */
export function withServer(project: Project, server: OldServer): Project {
  const before = movedInto(project, server.id)
  if (before && same(before, server)) return project
  const cost = costOfServer(server)
  const rest = {
    ...project,
    schemaVersion: schemaVersions.project,
    fromServers: [...(project.fromServers ?? []).filter(({ id }) => id !== server.id), server].sort(byId)
  }
  if (before) {
    // An older version changed the server after the move. Its new price counts,
    // unless the cost was changed here too, or deleted.
    const old = costOfServer(before)
    const costs = project.costs.map((each) =>
      each.id === cost.id && same(terms(each), terms(old))
        ? { ...cost, paidFromCredit: each.paidFromCredit }
        : each
    )
    return { ...rest, costs }
  }
  const costs = project.costs.some(({ id }) => id === cost.id) ? project.costs : [...project.costs, cost]
  return { ...rest, costs, notes: notesWith(project.notes, server) }
}

/**
 * Gives each server to the only project that uses it.
 * `unclear`: some project that may use this server cannot be read now, so it waits.
 */
export function migrate(
  projects: readonly Project[],
  servers: readonly OldServer[],
  unclear: (serverId: string) => boolean = () => false
): Migrated & { waiting: OldServer[] } {
  const result = new Map(projects.toSorted(byId).map((project) => [project.id, project]))
  const unassigned: OldServer[] = []
  const waiting: OldServer[] = []
  for (const server of servers.toSorted(byId)) {
    const all = [...result.values()]
    const moved = all.filter((project) => movedInto(project, server.id))
    const linked = all.filter(({ serverId }) => serverId === server.id)
    if (moved.length > 0) for (const project of moved) result.set(project.id, withServer(project, server))
    else if (unclear(server.id)) waiting.push(server)
    else if (linked.length === 1 && linked[0]) result.set(linked[0].id, withServer(linked[0], server))
    else unassigned.push(server)
  }

  // Two PCs may have given the same server to two projects: the cost is one.
  const seen = new Set<string>()
  for (const project of result.values()) {
    const moved = new Set(project.fromServers?.map((server) => costOfServer(server).id))
    const costs = project.costs.filter(({ id }) => !moved.has(id) || !seen.has(id))
    for (const { id } of project.costs) if (moved.has(id)) seen.add(id)
    if (costs.length < project.costs.length) result.set(project.id, { ...project, costs })
  }

  const before = new Map(projects.map((project) => [project.id, project]))
  const changed = new Set([...result.values()].filter((p) => p !== before.get(p.id)).map(({ id }) => id))
  return { projects: [...result.values()], changed, unassigned, waiting }
}

function readProject(text: string | null | undefined): Project | null {
  if (text == null) return null
  try {
    return projectSchema.safeParse(JSON.parse(text)).data ?? null
  } catch {
    return null
  }
}

/**
 * An older version can write its own copy over a project, without costs.
 * Gives that copy with the costs we know, or null when there is nothing to save.
 */
export function withKnownCosts(known: string | null | undefined, received: string): Project | null {
  const before = readProject(known)
  const after = readProject(received)
  if (!before || !after || before.schemaVersion === 1 || after.schemaVersion !== 1) return null
  const { costs, fromServers } = before
  return { ...after, schemaVersion: schemaVersions.project, costs, ...(fromServers && { fromServers }) }
}

/** Whether this text of a project already holds everything about the server. */
export function holdsServer(text: string | null | undefined, server: OldServer): boolean {
  const project = readProject(text)
  return project !== null && same(movedInto(project, server.id), server)
}
