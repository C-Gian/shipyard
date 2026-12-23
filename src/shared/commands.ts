import { z } from 'zod'
import {
  idSchema,
  projectSchema,
  repositoryNameSchema,
  serverSchema,
  vatSchema,
  webAddressSchema
} from './model'
import { tokenKinds } from './state'

const amount = z.int().min(-100_000_000).max(100_000_000)

/** What a form sends: the id is missing for something new. */
const projectInput = z.strictObject({
  ...projectSchema.omit({ schemaVersion: true, id: true }).shape,
  id: idSchema.nullable()
})
const serverInput = z.strictObject({
  ...serverSchema.omit({ schemaVersion: true, id: true }).shape,
  id: idSchema.nullable()
})
export type ProjectInput = z.infer<typeof projectInput>
export type ServerInput = z.infer<typeof serverInput>

/** Everything the interface can ask for. Validated in the main process. */
export const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('window/minimize') }),
  z.strictObject({ type: z.literal('window/toggle-maximize') }),
  z.strictObject({ type: z.literal('window/close') }),
  z.strictObject({ type: z.literal('link/open'), url: webAddressSchema }),

  z.strictObject({ type: z.literal('updates/check') }),
  z.strictObject({ type: z.literal('updates/download') }),
  z.strictObject({ type: z.literal('updates/cancel') }),
  z.strictObject({ type: z.literal('updates/restart') }),

  z.strictObject({ type: z.literal('preferences/language'), language: z.enum(['en', 'it']) }),
  z.strictObject({ type: z.literal('preferences/start-with-windows'), enabled: z.boolean() }),
  z.strictObject({ type: z.literal('preferences/demo'), enabled: z.boolean() }),
  z.strictObject({ type: z.literal('preferences/last-project'), id: idSchema }),
  z.strictObject({ type: z.literal('setup/finish') }),

  z.strictObject({ type: z.literal('project/save'), project: projectInput }),
  z.strictObject({ type: z.literal('project/notes'), id: idSchema, notes: z.string().max(50_000) }),
  z.strictObject({ type: z.literal('project/delete'), id: idSchema }),
  z.strictObject({ type: z.literal('repository/ignore'), fullName: repositoryNameSchema }),
  z.strictObject({ type: z.literal('repository/restore'), fullName: repositoryNameSchema }),

  z.strictObject({ type: z.literal('server/save'), server: serverInput }),
  z.strictObject({ type: z.literal('server/delete'), id: idSchema }),

  z.strictObject({ type: z.literal('billing/top-up'), cents: amount.min(1) }),
  z.strictObject({ type: z.literal('billing/correct'), cents: amount }),
  z.strictObject({ type: z.literal('billing/vat'), vat: vatSchema }),

  z.strictObject({ type: z.literal('checks/run') }),
  z.strictObject({ type: z.literal('checks/slow-threshold'), ms: z.int().min(50).max(10_000) }),

  z.strictObject({
    type: z.literal('token/save'),
    kind: z.enum(tokenKinds),
    token: z.string().trim().min(8).max(500).regex(/^[\x21-\x7e]+$/)
  }),
  z.strictObject({ type: z.literal('token/remove'), kind: z.enum(tokenKinds) }),
  z.strictObject({ type: z.literal('data/repository'), fullName: repositoryNameSchema }),
  z.strictObject({ type: z.literal('data/sync') }),
  z.strictObject({
    type: z.literal('data/resolve'),
    path: z.string().max(200),
    keep: z.enum(['mine', 'theirs'])
  })
])

export type Command = z.infer<typeof commandSchema>

export const commandErrors = [
  'broken-file',
  'conflict',
  'not-found',
  'server-in-use',
  'no-encryption',
  'not-in-demo',
  'offline',
  'token-rejected',
  'unexpected'
] as const
export type CommandError = (typeof commandErrors)[number]
