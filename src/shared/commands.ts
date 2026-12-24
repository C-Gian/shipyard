import { z } from 'zod'
import {
  machineAddressSchema,
  machineCommands,
  machineGuideSchema,
  machineNameSchema,
  machinePortSchema,
  machineUserSchema,
  ownerUserSchema
} from './machine'
import {
  costSchema,
  idSchema,
  maxCosts,
  projectSchema,
  repositoryNameSchema,
  vatSchema,
  webAddressSchema
} from './model'
import { tokenKinds } from './state'

const amount = z.int().min(-100_000_000).max(100_000_000)

/** What a form sends: the id is missing for something new. */
const costInput = z.strictObject({ ...costSchema.shape, id: costSchema.shape.id.nullable() })
const projectInput = z.strictObject({
  ...projectSchema.omit({ schemaVersion: true, id: true, serverId: true, fromServers: true, costs: true }).shape,
  id: idSchema.nullable(),
  costs: z.array(costInput).max(maxCosts),
  machine: machineNameSchema.nullable()
})
export type CostInput = z.infer<typeof costInput>
export type ProjectInput = z.infer<typeof projectInput>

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
  /** Gives the cost of a server of version 1 to a project. */
  z.strictObject({ type: z.literal('server/assign'), serverId: idSchema, projectId: idSchema }),

  /** How this PC reaches a machine. Kept encrypted here, on this PC only. */
  z.strictObject({
    type: z.literal('machine/connect'),
    machine: machineNameSchema,
    address: machineAddressSchema,
    port: machinePortSchema,
    user: machineUserSchema,
    owner: ownerUserSchema
  }),
  /** Only for the commands to copy: nothing is connected. */
  z.strictObject({ type: z.literal('machine/owner'), machine: machineNameSchema, owner: ownerUserSchema }),
  /** Opens a guide, moves to one of its steps, or closes it. */
  z.strictObject({ type: z.literal('machine/guide'), machine: machineNameSchema, guide: machineGuideSchema.nullable() }),
  /** Copies one of the commands that the interface shows. */
  z.strictObject({
    type: z.literal('machine/copy'),
    machine: machineNameSchema,
    which: z.enum(machineCommands)
  }),
  /** Asks the machine for its key, to show it to the owner. */
  z.strictObject({ type: z.literal('machine/ask-key'), machine: machineNameSchema }),
  /** The owner compared this key: from now on only this one is accepted. */
  z.strictObject({
    type: z.literal('machine/trust'),
    machine: machineNameSchema,
    fingerprint: z.string().regex(/^SHA256:[A-Za-z0-9+/]{43}$/)
  }),
  /** It is not the key of the machine: nothing is connected. */
  z.strictObject({ type: z.literal('machine/reject'), machine: machineNameSchema }),
  z.strictObject({ type: z.literal('machine/read'), machine: machineNameSchema }),
  z.strictObject({ type: z.literal('machine/forget'), machine: machineNameSchema }),
  /** The one on screen is read more often. */
  z.strictObject({ type: z.literal('machine/watch'), machine: machineNameSchema.nullable() }),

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
  'machine-unreachable',
  'not-found',
  'no-encryption',
  'not-in-demo',
  'offline',
  'token-rejected',
  'unexpected'
] as const
export type CommandError = (typeof commandErrors)[number]
