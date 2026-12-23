import type { z } from 'zod'

/** The part of Electron's event that the checks need. */
export interface Sender {
  senderFrame: { url: string; parent: unknown } | null
}

/**
 * Wraps an IPC handler: the message must come from Shipyard's own top page,
 * and its arguments must match the schema. Otherwise the handler never runs.
 */
export function guardedHandler<E extends Sender, Args extends z.ZodTuple, Result>(
  isOwnUrl: (url: string) => boolean,
  schema: Args,
  handler: (event: E, ...args: z.output<Args>) => Result
): (event: E, ...args: unknown[]) => Result {
  return (event, ...args) => {
    const frame = event.senderFrame
    if (frame === null || frame.parent !== null || !isOwnUrl(frame.url)) {
      throw new Error('Message refused: unknown sender')
    }
    const parsed = schema.safeParse(args)
    // The content is left out on purpose: it could hold something private.
    if (!parsed.success) throw new Error('Message refused: invalid arguments')
    return handler(event, ...parsed.data)
  }
}
