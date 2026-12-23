import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { projectStatuses, projectTypes, type ProjectStatus, type ProjectType } from '../../../shared/model'
import { Select } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useNavigation } from '@/lib/navigation'
import { noFilters, withoutServer } from '@/lib/projects'
import { useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

const all = ''

/** Counters that also filter, and the two other filters. They work together. */
export function ProjectFilters({ counts }: { counts: ReadonlyMap<ProjectStatus, number> }) {
  const { t } = useTranslation()
  const { servers } = useAppState()
  const { filters, setFilters } = useNavigation()
  const [open, setOpen] = useState(false)
  const active = Object.values(filters).filter((value) => value !== null).length

  const select = 'h-8 border-line pr-7 pl-2.5 text-[15px] text-dim hover:border-control'

  return (
    <div className="mx-2 mb-1 flex flex-none flex-col gap-1.5 medium:mx-3 large:mx-6">
      <div className="hidden items-center gap-3 px-3 text-[15px]/[24px] short:flex">
        <LinkButton
          aria-expanded={open}
          className="text-dim"
          onClick={() => {
            setOpen(!open)
          }}
        >
          {active > 0 ? `${t('filters.title')} (${active})` : t('filters.title')}
        </LinkButton>
        {active > 0 && (
          <LinkButton
            className="text-dim"
            onClick={() => {
              setFilters(noFilters)
            }}
          >
            {t('filters.clear')}
          </LinkButton>
        )}
      </div>
      <div className={cn('flex flex-col gap-1.5', !open && 'short:hidden')}>
        <div role="group" aria-label={t('filters.status')} className="flex flex-wrap gap-1.5">
          {projectStatuses.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={filters.status === status}
              className="h-7.5 rounded-md border border-line px-2.25 text-[15px] whitespace-nowrap text-dim tabular-nums hover:border-control aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-primary-foreground"
              onClick={() => {
                setFilters({ ...filters, status: filters.status === status ? null : status })
              }}
            >
              {`${t(`status.${status}`)} ${counts.get(status) ?? 0}`}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <Select
            aria-label={t('filters.type')}
            value={filters.type ?? all}
            className={cn(select, filters.type && 'border-ink text-ink')}
            onChange={(event) => {
              setFilters({ ...filters, type: projectTypes.find((type): type is ProjectType => type === event.target.value) ?? null })
            }}
          >
            <option value={all}>{t('filters.allTypes')}</option>
            {projectTypes.map((type) => (
              <option key={type} value={type}>
                {t(`type.${type}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('filters.server')}
            value={filters.serverId ?? all}
            className={cn(select, filters.serverId && 'border-ink text-ink')}
            onChange={(event) => {
              setFilters({ ...filters, serverId: event.target.value || null })
            }}
          >
            <option value={all}>{t('filters.allServers')}</option>
            {servers.map((server) => (
              <option key={server.id} value={server.id}>
                {server.name}
              </option>
            ))}
            <option value={withoutServer}>{t('filters.noServer')}</option>
          </Select>
        </div>
      </div>
    </div>
  )
}
