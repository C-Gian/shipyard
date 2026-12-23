import type { z } from 'zod'
import {
  billingSchema,
  defaultSettings,
  emptyBilling,
  idSchema,
  projectSchema,
  schemaVersion,
  serverSchema,
  settingsSchema,
  type Billing,
  type Project,
  type Server,
  type SharedSettings
} from '../../shared/model'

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
}

export interface BrokenFile {
  path: string
  /** `newer`: written by a later version of Shipyard. */
  reason: 'invalid' | 'newer'
}

export interface Dataset {
  projects: Project[]
  servers: Server[]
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

function parse<T>(schema: z.ZodType<T>, text: string): Parsed<T> {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  const result = schema.safeParse(json)
  if (result.success) return { ok: true, value: result.data }
  const found = typeof json === 'object' && json !== null && 'schemaVersion' in json ? json.schemaVersion : null
  return { ok: false, reason: typeof found === 'number' && found > schemaVersion ? 'newer' : 'invalid' }
}

/**
 * The files of the data repository, with the changes made on this PC.
 * It knows nothing about the network: see `synchronize`.
 */
export class DataStore {
  readonly #entries: Map<string, Entry>
  #dataset: Dataset | null = null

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
      servers: [],
      billing: emptyBilling,
      settings: defaultSettings,
      broken: []
    }
    for (const path of [...this.#entries.keys()].sort()) {
      const text = this.text(path)
      const kind = fileKind(path)
      if (text === null || kind === null) continue
      const broken = (reason: BrokenFile['reason']): void => {
        data.broken.push({ path, reason })
      }
      switch (kind) {
        case 'project': {
          const parsed = parse(projectSchema, text)
          if (!parsed.ok) broken(parsed.reason)
          // The name of the file wins over the id written inside it.
          else data.projects.push({ ...parsed.value, id: path.slice(9, -5) })
          break
        }
        case 'server': {
          const parsed = parse(serverSchema, text)
          if (!parsed.ok) broken(parsed.reason)
          else data.servers.push({ ...parsed.value, id: path.slice(8, -5) })
          break
        }
        case 'billing': {
          const parsed = parse(billingSchema, text)
          if (parsed.ok) data.billing = parsed.value
          else broken(parsed.reason)
          break
        }
        case 'settings': {
          const parsed = parse(settingsSchema, text)
          if (parsed.ok) data.settings = parsed.value
          else broken(parsed.reason)
          break
        }
      }
    }
    const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name)
    data.projects.sort(byName)
    data.servers.sort(byName)
    return data
  }

  #checkWritable(path: string): void {
    // Writing over a file that cannot be read would destroy what is in it.
    if (this.read().broken.some((file) => file.path === path)) throw new DataError('broken-file')
    if (this.#entries.get(path)?.conflict) throw new DataError('conflict')
  }

  write(path: string, value: Project | Server | Billing | SharedSettings): void {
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
    if (keep === 'theirs') this.setEntry(path, theirs ? { base: theirs } : undefined)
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
