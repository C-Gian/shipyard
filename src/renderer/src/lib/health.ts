import { useTranslation } from 'react-i18next'
import type { HealthKind } from '../../../shared/health'
import type { ProjectView } from '../../../shared/state'
import { duration, useFormat } from './format'
import { useNow } from './hooks'
import { useAppState } from './state'

export interface ShownHealth {
  /** Without a network nothing is known: it is never the project's fault. */
  kind: HealthKind
  /** The first check has not finished yet. */
  waiting: boolean
  /** What the list says about it, in a word or a number. */
  value: string
}

/** Desktop and background apps run on this PC: there is nothing online to check. */
export function runsHere({ type, status }: Pick<ProjectView, 'type' | 'status'>): boolean {
  return status === 'production' && (type === 'desktop-app' || type === 'background-app')
}

export function useShownHealth(): (project: ProjectView) => ShownHealth {
  const { t } = useTranslation()
  const format = useFormat()
  const { checks, network } = useAppState()
  const now = useNow(30_000)
  const waiting = checks.running && checks.lastAt === null
  return (project) => {
    const { health } = project
    if (health.kind === 'none')
      return { kind: 'none', waiting: false, value: runsHere(project) ? t('project.thisPc') : '' }
    const offline = network === 'offline'
    const kind = offline || waiting ? 'unknown' : health.kind
    const value = (): string => {
      if (waiting) return '–'
      if (health.kind === 'down' && !offline) return t('health.down')
      if (kind === 'unknown' && !offline) return t('health.unknown')
      if (health.ms !== null) return format.ms(health.ms)
      if (health.lastSignalAt === null) return t(`health.${kind}`)
      const { amount, unit } = duration(now - Date.parse(health.lastSignalAt))
      return `${format.number(amount)} ${t(`unit.${unit}`)}`
    }
    return { kind, waiting, value: value() }
  }
}
