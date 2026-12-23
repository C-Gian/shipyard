import { webAddressSchema } from '../../../shared/model'

/** A link that may be opened in the browser, or null. The main process checks it again. */
export function externalLink(href: string | undefined): string | null {
  return href !== undefined && webAddressSchema.safeParse(href).success ? href : null
}
