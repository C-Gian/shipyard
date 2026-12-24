import type { z } from 'zod'
import {
  billingSchema,
  defaultSettings,
  emptyBilling,
  idSchema,
  projectSchema,
  schemaVersions,
  serverSchema,
  settingsSchema,
  type Billing,
  type OldServer,
  type Project,
  type SharedSettings
} from '../../shared/model'
import { holdsServer, migrate, withKnownCosts } from './migration'

export interface FileVersion {
  /** GitHub's fingerprint of the content. */
  sha: string
  text: string
}

/** One file of the data repository, as this PC knows it. */
export interface Entry {
  /** The last version known to be on GitHub. Null for a file created here. */
  base: FileVersion | null
  /** Set only when this PC changed it: the new text, or null when deleted. */
  local?: string | null
  /** Set when it also changed elsewhere: the other version, null when deleted there. */
  conflict?: { theirs: FileVersion | null }
  /** The change comes from the migration, not from the owner: it can be calculated again. */
  automatic?: true
}

export interface BrokenFile {
  path: string
  /** `newer`: written by a later version of Shipyard. */
  reason: 'invalid' | 'newer'
}

export interface Dataset {
  /** With the costs that come from the servers of version 1, even before they are saved. */
  projects: Project[]
  /** Old servers whose cost must be given to a project by the owner. */
  unassigned: OldServer[]
  /** Old servers that cannot be placed yet, because a project cannot be read. */
  waiting: OldServer[]
  billing: Billing
  settings: SharedSettings
  broken: BrokenFile[]
}

export class DataError extends Error {
  constructor(readonly code: 'broken-file' | 'conflict' | 'not-found') {
    super(code)
  }
}

export const paths = {
  project: (id: string) => `projects/${id}.json`,
  server: (id: string) => `servers/${id}.json`,
  billing: 'billing.json',
  settings: 'settings.json'
} as const

export type FileKind = 'project' | 'server' | 'billing' | 'settings'

/** What a path of the data repository is, or null when Shipyard ignores it. */
export function fileKind(path: string): FileKind | null {
  if (path === paths.billing) return 'billing'
  if (path === paths.settings) return 'settings'
  const match = /^(project|server)s\/([^/]+)\.json$/.exec(path)
  if (!match?.[1] || !idSchema.safeParse(match[2]).success) return null
  return match[1] === 'project' ? 'project' : 'server'
}

export function serialize(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`
}

type Parsed<T> = { ok: true; value: T } | { ok: false; reason: BrokenFile['reason'] }

function parse<T>(schema: z.ZodType<T>, text: string, current: number): Parsed<T> {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  const result = schema.safeParse(json)
  if (result.success) return { ok: true, value: result.data }
  const found = typeof json === 'object' && json !== null && 'schemaVersion' in json ? json.schemaVersion : null
  return { ok: false, reason: typeof found === 'number' && found > current ? 'newer' : 'invalid' }
}

/**
 * The files of the data repository, with the changes made on this PC.
 * It knows nothing about the network: see `synchronize`.
 */
export class DataStore {
  readonly #entries: Map<string, Entry>
  #dataset: Dataset | null = null
  /** What the migration still has to write or remove. */
  #left: { projects: Set<string>; servers: OldServer[] } = { projects: new Set(), servers: [] }

  constructor(
    entries: Iterable<[string, Entry]> = [],
    private readonly onChange: () => void = () => undefined
  ) {
    this.#entries = new Map(entries)
  }

  entries(): [string, Entry][] {
    return [...this.#entries]
  }

  entry(path: string): Entry | undefined {
    return this.#entries.get(path)
  }

  /** Replaces what is known about a file. Undefined forgets it. */
  setEntry(path: string, entry: Entry | undefined): void {
    if (entry) this.#entries.set(path, entry)
    else this.#entries.delete(path)
    this.#dataset = null
    this.onChange()
  }

  /** The text to show: this PC's version when there is one. */
  text(path: string): string | null {
    const entry = this.#entries.get(path)
    if (!entry) return null
    return entry.local === undefined ? (entry.base?.text ?? null) : entry.local
  }

  read(): Dataset {
    this.#dataset ??= this.#parse()
    return this.#dataset
  }

  #parse(): Dataset {
    const data: Dataset = {
      projects: [],
      unassigned: [],
      waiting: [],
      billing: emptyBilling,
      settings: defaultSettings,
      broken: []
    }
    const servers: OldServer[] = []
    for (const path of [...this.#entries.keys()].sort()) {
      const text = this.text(path)
      const kind = fileKind(path)
      if (text === null || kind === null) continue
      const broken = (reason: BrokenFile['reason']): void => {
        data.broken.push({ path, reason })
      }
      switch (kind) {
        case 'project': {
          const parsed = parse(projectSchema, text, schemaVersions.project)
          if (!parsed.ok) broken(parsed.reason)
          // The name of the file wins over the id written inside it.
          else data.projects.push({ ...parsed.value, id: path.slice(9, -5) })
          break
        }
        case 'server': {
          const parsed = parse(serverSchema, text, schemaVersions.server)
          if (!parsed.ok) broken(parsed.reason)
          else servers.push({ ...parsed.value, id: path.slice(8, -5) })
          break
        }
        case 'billing': {
          const parsed = parse(billingSchema, text, schemaVersions.billing)
          if (parsed.ok) data.billing = parsed.value
          else broken(parsed.reason)
          break
        }
        case 'settings': {
          const parsed = parse(settingsSchema, text, schemaVersions.settings)
          if (parsed.ok) data.settings = parsed.value
          else broken(parsed.reason)
          break
        }
      }
    }

    const { projects, changed, unassigned, waiting } = migrate(data.projects, servers, this.#unclear(data.broken))
    this.#left = { projects: changed, servers }
    const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name)
    return { ...data, projects: projects.sort(byName), unassigned: unassigned.sort(byName), waiting }
  }

  /** Whether a project that cannot be read, or has two versions, names this server. */
  #unclear(broken: readonly BrokenFile[]): (serverId: string) => boolean {
    const texts = this.entries()
      .filter(([path, entry]) => fileKind(path) === 'project' && (entry.conflict ?? broken.some((file) => file.path === path)))
      .flatMap(([path, entry]) => [this.text(path), entry.conflict?.theirs?.text])
    return (serverId) => texts.some((text) => text?.includes(`"${serverId}"`))
  }

  /**
   * Writes what the migration calculated. A server's file goes away only when the
   * project that took its cost is safe: on GitHub, if the server was there.
   * True when something changed. Doing it again changes nothing.
   */
  migrateFiles(): boolean {
    const { projects, billing } = this.read()
    const { projects: changed, servers } = this.#left
    let done = false
    const change = (path: string, value: Project | Billing | null): void => {
      const entry = this.#entries.get(path)
      if (!entry || entry.conflict) return
      // On top of a change of the owner, it is no longer only ours.
      const automatic = entry.local === undefined || entry.automatic === true
      const text = value === null ? null : serialize(value)
      const next: Entry | undefined = text === null && !entry.base ? undefined : { base: entry.base, local: text }
      if (next && automatic && entry.base) next.automatic = true
      this.setEntry(path, next)
      done = true
    }

    for (const project of projects) if (changed.has(project.id)) change(paths.project(project.id), project)
    // An older version would count a balance without costs: from here on it cannot touch it.
    if (this.#entries.has(paths.billing) && billing.schemaVersion !== schemaVersions.billing)
      change(paths.billing, { ...billing, schemaVersion: schemaVersions.billing })
    if (!this.#isBillingSafe()) return done
    for (const server of servers) if (this.#isSafe(server)) change(paths.server(server.id), null)
    return done
  }

  #isSafe(server: OldServer): boolean {
    const onGitHub = this.#entries.get(paths.server(server.id))?.base != null
    return this.entries().some(
      ([path, entry]) =>
        fileKind(path) === 'project' && !entry.conflict && holdsServer(onGitHub ? entry.base?.text : this.text(path), server)
    )
  }

  #isBillingSafe(): boolean {
    const entry = this.#entries.get(paths.billing)
    if (!entry) return true
    const text = entry.base ? entry.base.text : (entry.local ?? '')
    const parsed = parse(billingSchema, text, schemaVersions.billing)
    return !entry.conflict && (!parsed.ok || parsed.value.schemaVersion === schemaVersions.billing)
  }

  /** What another PC wrote. An older version may have dropped the costs: they come back. */
  receive(path: string, theirs: FileVersion | null): void {
    const entry = this.#entries.get(path)
    const forget = theirs === null ? undefined : { base: theirs }
    if (entry?.local === undefined) this.setEntry(path, this.#withKnownCosts(path, theirs, entry?.base?.text) ?? forget)
    // The migration starts again from what they wrote.
    else if (entry.automatic) this.setEntry(path, forget)
    // The same change made in both places is not a conflict.
    else if (entry.local === (theirs?.text ?? null)) this.setEntry(path, forget)
    // Back to the version that my change started from.
    else if ((theirs?.sha ?? null) === (entry.base?.sha ?? null))
      this.setEntry(path, { base: entry.base, local: entry.local })
    else this.setEntry(path, { base: entry.base, local: entry.local, conflict: { theirs } })
  }

  #withKnownCosts(path: string, theirs: FileVersion | null, known: string | null | undefined): Entry | null {
    if (theirs === null || fileKind(path) !== 'project') return null
    const project = withKnownCosts(known, theirs.text)
    return project && { base: theirs, local: serialize(project) }
  }

  #checkWritable(path: string): void {
    // Writing over a file that cannot be read would destroy what is in it.
    if (this.read().broken.some((file) => file.path === path)) throw new DataError('broken-file')
    if (this.#entries.get(path)?.conflict) throw new DataError('conflict')
  }

  write(path: string, value: Project | Billing | SharedSettings): void {
    this.#checkWritable(path)
    const text = serialize(value)
    const base = this.#entries.get(path)?.base ?? null
    this.setEntry(path, base?.text === text ? { base } : { base, local: text })
  }

  remove(path: string): void {
    if (this.text(path) === null) throw new DataError('not-found')
    this.#checkWritable(path)
    const base = this.#entries.get(path)?.base ?? null
    this.setEntry(path, base ? { base, local: null } : undefined)
  }

  /** Keeps one of the two versions of a file that changed in two places. */
  resolve(path: string, keep: 'mine' | 'theirs'): void {
    const entry = this.#entries.get(path)
    if (!entry?.conflict) throw new DataError('not-found')
    const { theirs } = entry.conflict
    if (keep === 'theirs') {
      const known = entry.local ?? entry.base?.text
      this.setEntry(path, this.#withKnownCosts(path, theirs, known) ?? (theirs ? { base: theirs } : undefined))
    }
    // From here on my version is a change on top of theirs, sent like any other.
    else if (theirs === null && entry.local == null) this.setEntry(path, undefined)
    else this.setEntry(path, { base: theirs, local: entry.local ?? null })
  }

  /** Files changed here and not yet on GitHub. */
  pending(): string[] {
    return this.entries()
      .filter(([, entry]) => entry.local !== undefined)
      .map(([path]) => path)
  }

  conflicts(): string[] {
    return this.entries()
      .filter(([, entry]) => entry.conflict)
      .map(([path]) => path)
  }
}
