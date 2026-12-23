import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { projectStatuses } from '../../../shared/model'
import type { ProjectView } from '../../../shared/state'
import { Hero, Main, Side } from '@/components/layout'
import { Notice } from '@/components/Notice'
import { ProjectFilters } from '@/components/ProjectFilters'
import { ProjectRow } from '@/components/ProjectRow'
import { Summary } from '@/components/Summary'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/format'
import { useNavigation } from '@/lib/navigation'
import { matching, statusCounts } from '@/lib/projects'
import { useSearched } from '@/lib/searched'
import { useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'
import { ProjectDetail } from '@/pages/ProjectDetail'

interface HomeProps {
  selected: ProjectView | undefined
  /** Takes the place of the project while it is being edited. */
  editor?: ReactNode
}

export function Home({ selected, editor }: HomeProps) {
  const { t } = useTranslation()
  const { go } = useNavigation()
  const { projects } = useAppState()

  return (
    <>
      <Side label={t('nav.home')}>
        <Summary />
        <Notice />
        {projects.length > 0 ? <ProjectList selected={selected} /> : <div className="flex-1" />}
      </Side>
      {editor ??
        (selected ? (
        <ProjectDetail key={selected.id} project={selected} />
      ) : (
        <Main>
          {projects.length === 0 && (
            <Hero title={t('home.emptyTitle')} text={t('home.emptyText')}>
              <Button
                primary
                onClick={() => {
                  go({ page: 'add', repository: null })
                }}
              >
                {t('form.addProject')}
              </Button>
            </Hero>
          )}
        </Main>
      ))}
    </>
  )
}

function ProjectList({ selected }: { selected: ProjectView | undefined }) {
  const { t } = useTranslation()
  const { projects } = useAppState()
  const { open } = useNavigation()
  const searched = useSearched()
  const shown = matching(projects, searched)

  return (
    <>
      <ProjectFilters counts={statusCounts(projects, searched)} />
      <div className="scroll-y min-h-0 flex-1 pr-1 pb-4 pl-2 medium:pr-2 medium:pl-3 large:pr-3.5 large:pl-6">
        {projectStatuses.map((status) => {
          const group = shown.filter((project) => project.status === status)
          return (
            group.length > 0 && (
              <section key={status} aria-labelledby={`group-${status}`}>
                <h2 id={`group-${status}`} className="px-3 pt-2.75 pb-0.75 text-[15px]/[20px] text-dim">
                  {t(`status.${status}`)} <span className="tabular-nums">{group.length}</span>
                </h2>
                {group.map((project) => (
                  <ProjectRow
                    key={project.id}
                    project={project}
                    selected={project.id === selected?.id}
                    onSelect={open}
                  />
                ))}
              </section>
            )
          )
        })}
        {shown.length === 0 && <p className="px-3 py-4.5 text-dim">{t('search.nothing')}</p>}
      </div>
      <CreditLine />
    </>
  )
}

/** Always at the bottom of the list: how long the money lasts. */
function CreditLine() {
  const { t } = useTranslation()
  const format = useFormat()
  const { go } = useNavigation()
  const { credit, servers } = useAppState()
  if (servers.length === 0 && credit.estimateCents === null) return null
  const last = credit.renewals.at(-1)
  const text =
    credit.estimateCents === null
      ? t('home.creditNone')
      : credit.estimateCents < 0
        ? t('home.creditOut')
        : credit.gap
          ? t('home.creditUntil', { date: format.date(credit.gap.date, true) })
          : last
            ? t('home.creditPast', { date: format.date(last.date, true) })
            : t('home.credit')

  return (
    <button
      type="button"
      className={cn(
        'group flex min-h-13 w-full flex-none items-center justify-between gap-3 border-t border-line py-2.5 pr-4.5 pl-5 text-left text-[15px]/[20px] medium:items-baseline medium:py-3.25 medium:pr-5.5 medium:pl-6 medium:text-[16px]/[24px] large:px-9',
        credit.level === 'red' ? 'text-down' : credit.level === 'amber' ? 'text-slow' : 'text-dim'
      )}
      onClick={() => {
        go({ page: 'credit' })
      }}
    >
      <span className={cn(credit.level === 'ok' && 'group-hover:text-ink')}>{text}</span>
      {credit.estimateCents !== null && (
        <strong
          className={cn(
            'text-[20px]/[24px] font-normal whitespace-nowrap',
            credit.level === 'ok' && 'text-ink'
          )}
        >
          {format.money(credit.estimateCents)}
        </strong>
      )}
    </button>
  )
}
