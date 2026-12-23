import { z } from 'zod'

/** Raised only when old files can no longer be read as they are. */
export const schemaVersion = 1

export const projectTypes = ['website', 'mobile-app', 'desktop-app', 'background-app', 'bot', 'other'] as const
export const projectStatuses = ['production', 'testing', 'in-progress', 'planned', 'paused', 'archived'] as const
export const frequencies = ['monthly', 'yearly'] as const

export type ProjectType = (typeof projectTypes)[number]
export type ProjectStatus = (typeof projectStatuses)[number]
export type Frequency = (typeof frequencies)[number]

const version = z.literal(schemaVersion)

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

export const projectSchema = z.looseObject({
  schemaVersion: version,
  id: idSchema,
  name: z.string().trim().min(1).max(100),
  type: z.enum(projectTypes),
  status: z.enum(projectStatuses),
  description: z.string().max(500),
  repository: repositoryNameSchema.nullable(),
  links: z.object({ site: webAddressSchema.nullable(), log: webAddressSchema.nullable() }),
  serverId: idSchema.nullable(),
  healthCheck: healthCheckSchema,
  version: versionSchema,
  notes: z.string().max(50_000)
})

export const renewalSchema = z.object({
  costCents: z.int().min(0).max(1_000_000_00),
  /** The first renewal that counts. The next ones keep its day. */
  date: plainDateSchema,
  frequency: z.enum(frequencies)
})

export const serverSchema = z.looseObject({
  schemaVersion: version,
  id: idSchema,
  name: z.string().trim().min(1).max(60),
  provider: z.string().trim().max(60),
  panelUrl: webAddressSchema.nullable(),
  renewal: renewalSchema
})

export const vatSchema = z.object({
  /** True when the prices already include VAT. */
  included: z.boolean(),
  /** 22% is 2200: whole numbers only, like every amount. */
  rateBasisPoints: z.int().min(0).max(10_000)
})

export const billingSchema = z.looseObject({
  schemaVersion: version,
  balance: z.object({ cents, date: plainDateSchema }).nullable(),
  vat: vatSchema
})

export const settingsSchema = z.looseObject({
  schemaVersion: version,
  ignoredRepositories: z.array(repositoryNameSchema).max(2000),
  slowThresholdMs: z.int().min(50).max(10_000)
})

export type HealthCheck = z.infer<typeof healthCheckSchema>
export type Project = z.infer<typeof projectSchema>
export type Server = z.infer<typeof serverSchema>
export type Vat = z.infer<typeof vatSchema>
export type Billing = z.infer<typeof billingSchema>
export type SharedSettings = z.infer<typeof settingsSchema>

export const emptyBilling: Billing = {
  schemaVersion,
  balance: null,
  vat: { included: true, rateBasisPoints: 2200 }
}

export const defaultSettings: SharedSettings = {
  schemaVersion,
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
