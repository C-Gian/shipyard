export const appScheme = 'app'
export const appHost = 'shipyard'
export const appUrl = `${appScheme}://${appHost}/index.html`

function parse(url: string): URL | null {
  return URL.canParse(url) ? new URL(url) : null
}

/** True only for Shipyard's own pages, or for the local dev server when there is one. */
export function isOwnUrl(url: string, devServerUrl?: string): boolean {
  const parsed = parse(url)
  if (!parsed) return false
  // Node gives custom schemes the origin "null", so compare the parts instead.
  if (parsed.protocol === `${appScheme}:` && parsed.host === appHost) return true
  const dev = devServerUrl === undefined ? null : parse(devServerUrl)
  return dev !== null && parsed.origin === dev.origin
}

/** The address to open in the browser, or null when it must not be opened. */
export function externalUrl(url: string): string | null {
  const parsed = parse(url)
  if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) return null
  // `https://known-site@other-site` is a common way to disguise a link.
  if (parsed.username !== '' || parsed.password !== '') return null
  return parsed.href
}
