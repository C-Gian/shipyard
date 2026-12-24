import { z } from 'zod'

/**
 * Raised when an older Shipyard must not touch the file any more: it calls a
 * later version "newer", shows a notice and never writes over it.
 * 2: costs belong to projects, and there are no servers.
 */
export const schemaVersions = { project: 2, billing: 2, server: 1, settings: 1 } as const

export const projectTypes = ['website', 'mobile-app', 'desktop-app', 'background-app', 'bot', 'other'] as const
export const projectStatuses = ['production', 'testing', 'in-progress', 'planned', 'paused', 'archived'] as const
export const frequencies = ['monthly', 'yearly'] as const

export type ProjectType = (typeof projectTypes)[number]
export type ProjectStatus = (typeof projectStatuses)[number]
export type Frequency = (typeof frequencies)[number]

const oldOrNew = z.union([z.literal(1), z.literal(2)])

/** Also the name of the file: only characters that are safe in a path. */
export const idSchema = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/)

export const plainDateSchema = z.iso.date()
export const repositoryNameSchema = z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/)

export const webAddressSchema = z
  .string()
  .max(2000)
  .refine((value) => {
    if (!URL.canParse(value)) return false
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && url.username === '' && url.password === ''
  }, 'Not a web address')

const cents = z.int().min(-1_000_000_00).max(1_000_000_00)

export const healthCheckSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({ kind: z.literal('http'), url: webAddressSchema }),
  /** The check is found by its read-only key: Healthchecks.io's `unique_key`. */
  z.object({ kind: z.literal('healthchecks'), key: z.string().regex(/^[A-Za-z0-9-]{8,64}$/) })
])

export const versionSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('github') }),
  z.object({ source: z.literal('manual'), value: z.string().trim().max(60) })
])

const price = z.int().min(0).max(1_000_000_00)

/** Something that is paid again and again: a VPS, a database, a domain. */
export const costSchema = z.looseObject({
  /** Unique inside its project. */
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
  name: z.string().trim().min(1).max(60),
  costCents: price,
  frequency: z.enum(frequencies),
  /** The next renewal when it was written. The following ones keep its day. */
  date: plainDateSchema,
  paidFromCredit: z.boolean()
})

/** Files written before version 2. Read only to turn them into costs. */
export const serverSchema = z.looseObject({
  schemaVersion: z.literal(1),
  id: idSchema,
  name: z.string().trim().min(1).max(60),
  provider: z.string().trim().max(60),
  panelUrl: webAddressSchema.nullable(),
  renewal: z.object({ costCents: price, date: plainDateSchema, frequency: z.enum(frequencies) })
})

export const maxCosts = 100

export const projectSchema = z.looseObject({
  schemaVersion: oldOrNew,
  id: idSchema,
  name: z.string().trim().min(1).max(100),
  type: z.enum(projectTypes),
  status: z.enum(projectStatuses),
  description: z.string().max(500),
  repository: repositoryNameSchema.nullable(),
  links: z.object({ site: webAddressSchema.nullable(), log: webAddressSchema.nullable() }),
  healthCheck: healthCheckSchema,
  version: versionSchema,
  notes: z.string().max(50_000),
  costs: z.array(costSchema).default([]),
  /**
   * The name of the Linux machine it runs on, the same for all its projects. Only the name:
   * address, user and key stay encrypted on each PC. Version 0.10 keeps it without knowing it.
   */
  machine: z.string().trim().min(1).max(60).nullable().default(null),
  /** Where it ran, in version 1. Kept as it was, used only to give costs to projects. */
  serverId: idSchema.nullable().optional(),
  /** The old servers whose cost is now here, complete: nothing they said is lost. */
  fromServers: z.array(serverSchema).optional()
})

export const vatSchema = z.object({
  /** True when the prices already include VAT. */
  included: z.boolean(),
  /** 22% is 2200: whole numbers only, like every amount. */
  rateBasisPoints: z.int().min(0).max(10_000)
})

export const billingSchema = z.looseObject({
  schemaVersion: oldOrNew,
  balance: z.object({ cents, date: plainDateSchema }).nullable(),
  vat: vatSchema
})

export const settingsSchema = z.looseObject({
  schemaVersion: z.literal(1),
  /** No longer used. Older versions need it to read the file. */
  ignoredRepositories: z.array(repositoryNameSchema).max(2000),
  slowThresholdMs: z.int().min(50).max(10_000)
})

export type HealthCheck = z.infer<typeof healthCheckSchema>
export type Project = z.infer<typeof projectSchema>
export type Cost = z.infer<typeof costSchema>
export type OldServer = z.infer<typeof serverSchema>
export type Vat = z.infer<typeof vatSchema>
export type Billing = z.infer<typeof billingSchema>
export type SharedSettings = z.infer<typeof settingsSchema>

export const emptyBilling: Billing = {
  schemaVersion: schemaVersions.billing,
  balance: null,
  vat: { included: true, rateBasisPoints: 2200 }
}

export const defaultSettings: SharedSettings = {
  schemaVersion: schemaVersions.settings,
  ignoredRepositories: [],
  slowThresholdMs: 800
}

/** A readable id for a new file, different from the ones already used. */
export function newId(name: string, used: ReadonlySet<string>): string {
  const base =
    name
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 50)
      .replace(/^-+|-+$/g, '') || 'item'
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`
  return id
}

/** Paused and archived projects are never checked. */
export function isMonitored(project: Pick<Project, 'healthCheck' | 'status'>): boolean {
  return project.healthCheck.kind !== 'none' && project.status !== 'paused' && project.status !== 'archived'
}
