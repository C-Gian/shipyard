import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { HealthMark } from '@/components/HealthMark'
import { Icon } from '@/components/Icon'
import { duration, useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

/** What the list says about a project, in a word or a number. */
export function useHealthValue(): (project: ProjectView) => string {
  const { t } = useTranslation()
  const format = useFormat()
  const { checks, network } = useAppState()
  const now = useNow(30_000)
  return ({ health, status, serverId }) => {
    if (health.kind === 'none') return status === 'production' && serverId === null ? t('project.thisPc') : ''
    if (checks.running && checks.lastAt === null) return '–'
    if (health.kind === 'down') return t('health.down')
    if (health.kind === 'unknown' && network === 'online') return t('health.unknown')
    if (health.ms !== null) return format.ms(health.ms)
    if (health.lastSignalAt === null) return t('health.unknown')
    const { amount, unit } = duration(now - Date.parse(health.lastSignalAt))
    return `${format.number(amount)} ${t(`unit.${unit}`)}`
  }
}

interface ProjectRowProps {
  project: ProjectView
  selected?: boolean
  onSelect: (id: string) => void
}

export function ProjectRow({ project, selected = false, onSelect }: ProjectRowProps) {
  const { t } = useTranslation()
  const value = useHealthValue()(project)
  const { checks } = useAppState()
  const { health, name, type, status } = project
  const down = health.kind === 'down'
  const waiting = checks.running && checks.lastAt === null
  const healthName = t(`health.${health.kind}`)
  // Read aloud: first what is written, then what the icon, the group and the mark say.
  const spoken = [
    value === '' ? name : `${name} ${value}`,
    t(`type.${type}`),
    t(`status.${status}`),
    ...(value === healthName ? [] : [healthName])
  ].join(', ')

  return (
    <button
      type="button"
      title={name}
      aria-label={spoken}
      aria-current={selected || undefined}
      data-project={project.id}
      className="group grid h-8.75 w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-md px-3 text-left hover:bg-row-hover aria-[current]:bg-row-selected medium:gap-x-3.25"
      onClick={() => {
        onSelect(project.id)
      }}
    >
      <Icon name={type} className={down ? 'text-down' : 'group-aria-[current]:text-ink'} />
      <span className={cn('truncate text-[17px]', down && 'text-down')}>{name}</span>{' '}
      <span
        className={cn(
          'flex items-center gap-2.5 text-[15px] whitespace-nowrap tabular-nums',
          down ? 'text-down' : 'text-dim group-aria-[current]:text-ink'
        )}
      >
        {value}
        {!waiting && <HealthMark kind={health.kind} />}
      </span>
    </button>
  )
}
