export type HealthKind = 'online' | 'slow' | 'down' | 'unknown' | 'none'

/**
 * A server's health is not measured. When every monitored project on it is
 * down, the server is the likely cause: that is all Shipyard can say.
 */
export function possibleServerIssue(projects: readonly { health: { kind: HealthKind } }[]): boolean {
  const monitored = projects.filter(({ health }) => health.kind !== 'none')
  return monitored.length > 0 && monitored.every(({ health }) => health.kind === 'down')
}
