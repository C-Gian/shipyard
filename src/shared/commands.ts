import { z } from 'zod'

/** Everything the interface can ask for. Validated in the main process. */
export const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('window/minimize') }),
  z.strictObject({ type: z.literal('window/toggle-maximize') }),
  z.strictObject({ type: z.literal('window/close') }),
  z.strictObject({ type: z.literal('updates/check') }),
  z.strictObject({ type: z.literal('updates/download') }),
  z.strictObject({ type: z.literal('updates/cancel') }),
  z.strictObject({ type: z.literal('updates/restart') })
])

export type Command = z.infer<typeof commandSchema>
