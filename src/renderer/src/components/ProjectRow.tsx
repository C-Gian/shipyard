import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { HealthMark } from '@/components/HealthMark'
import { Icon } from '@/components/Icon'
import type { ShownHealth } from '@/lib/health'
import { cn } from '@/lib/utils'

interface ProjectRowProps {
  project: ProjectView
  health: ShownHealth
  selected: boolean
  onSelect: (id: string) => void
}

export function ProjectRow({ project, health, selected, onSelect }: ProjectRowProps) {
  const { t } = useTranslation()
  const { name, type, status } = project
  const { kind, value, waiting } = health
  const healthName = t(`health.${kind}`)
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
      className={cn('row', kind === 'down' && 'down')}
      onClick={() => {
        onSelect(project.id)
      }}
    >
      <Icon name={type} />
      <span className="name truncate">{name}</span>{' '}
      <span className="value">
        {value}
        {!waiting && <HealthMark kind={kind} />}
      </span>
    </button>
  )
}
