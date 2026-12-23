import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from '@/components/Icon'
import { Side } from '@/components/layout'
import { TwoLineRow } from '@/components/TwoLineRow'
import { Input } from '@/components/ui/fields'
import { duration, useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'
import { ProjectForm } from '@/pages/ProjectForm'

/** Starts from one of the GitHub repositories, or from a line of text. */
export function AddProject({ repository }: { repository: string | null }) {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow(60_000)
  const { go } = useNavigation()
  const { repositories, projects } = useAppState()
  const [query, setQuery] = useState('')
  const added = new Set(projects.map((project) => project.repository?.toLowerCase()))
  const found = (repositories ?? []).filter(({ fullName }) => fullName.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <>
      <Side label={t('form.fromGitHub')}>
        {repositories && (
          <div className="mx-2 mt-3.5 mb-1.5 medium:mx-3 large:mx-6">
            <Input
              value={query}
              placeholder={t('search.repositories')}
              aria-label={t('search.repositories')}
              onChange={(event) => {
                setQuery(event.target.value)
              }}
            />
          </div>
        )}
        <div className="scroll-y min-h-0 flex-1 pt-1 pr-1 pb-4 pl-2 medium:pr-2 medium:pl-3 large:pr-3.5 large:pl-6">
          <TwoLineRow
            icon="other"
            title={t('form.withoutRepository')}
            detail={t('form.withoutRepositoryDetail')}
            selected={repository === null}
            onClick={() => {
              go({ page: 'add', repository: null })
            }}
          />
          <h2 className="px-3 pt-2.75 pb-0.75 text-[15px]/[20px] text-dim">{t('form.fromGitHub')}</h2>
          {found.map(({ fullName, updatedAt }) => {
            const exists = added.has(fullName.toLowerCase())
            const age = updatedAt === null ? null : duration(now - Date.parse(updatedAt))
            return (
              <button
                key={fullName}
                type="button"
                title={fullName}
                disabled={exists}
                aria-current={fullName === repository || undefined}
                className="group grid h-8.75 w-full grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-md px-3 text-left enabled:hover:bg-row-hover disabled:cursor-default disabled:text-disabled aria-[current]:bg-row-selected medium:gap-x-3.25"
                onClick={() => {
                  go({ page: 'add', repository: fullName })
                }}
              >
                <Icon name="link" className="group-aria-[current]:text-ink" />
                <span className="truncate text-[17px]">{fullName.split('/')[1]}</span>
                <span className="text-[15px] whitespace-nowrap text-dim tabular-nums group-disabled:text-disabled group-aria-[current]:text-ink">
                  {exists
                    ? t('form.alreadyAdded')
                    : age && `${format.number(age.amount)} ${t(`unit.${age.unit}`)}`}
                </span>
              </button>
            )
          })}
          {repositories === null && <p className="px-3 py-1.5 text-dim">{t('form.noRepositories')}</p>}
          {repositories !== null && found.length === 0 && (
            <p className="px-3 py-1.5 text-dim">{t('form.nothingFound')}</p>
          )}
        </div>
      </Side>
      <ProjectForm key={repository ?? ''} project={null} repository={repository} />
    </>
  )
}
