import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Server } from '../../../shared/model'
import { possibleServerIssue } from '../../../shared/serverHealth'
import type { ProjectView } from '../../../shared/state'
import { HealthMark } from '@/components/HealthMark'
import { Icon } from '@/components/Icon'
import { BigNumber, Headline, Hero, Main, PageTitle, Side } from '@/components/layout'
import { useHealthValue } from '@/components/ProjectRow'
import { Plot, PointerLine, pointUnder, usePointLabel } from '@/components/ResponseChart'
import { TwoLineRow } from '@/components/TwoLineRow'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { useFormat } from '@/lib/format'
import { thisPc, useNavigation } from '@/lib/navigation'
import { ordered } from '@/lib/projects'
import { run, useAppState } from '@/lib/state'
import { unbroken } from '@/lib/text'
import { cn } from '@/lib/utils'

const hostedBy = (projects: readonly ProjectView[], id: string): ProjectView[] =>
  ordered(
    projects.filter((p) => (id === thisPc ? p.serverId === null && p.status === 'production' : p.serverId === id))
  )

interface ServersProps {
  serverId: string | null
  /** Takes the place of the server while it is being added or edited. */
  editor?: ReactNode
}

export function Servers({ serverId, editor }: ServersProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const { go } = useNavigation()
  const { servers, projects, credit } = useAppState()
  const chosen = serverId === thisPc ? null : (servers.find(({ id }) => id === serverId) ?? servers[0] ?? null)
  const empty = servers.length === 0 && serverId !== thisPc
  const selectedId = chosen?.id ?? thisPc
  const names = (id: string): string =>
    hostedBy(projects, id)
      .map(({ name }) => name)
      .join(', ')
  const add = (): void => {
    go({ page: 'server-form', serverId: null })
  }

  return (
    <>
      <Side label={t('nav.servers')}>
        <div className="flex flex-none flex-wrap items-baseline gap-x-3 pt-2 pr-3.5 pb-2 pl-5 medium:pt-3.5 medium:pr-5 medium:pb-3 medium:pl-6 large:px-9">
          <strong className="text-[44px]/[46px] font-light tracking-[-0.06em] medium:text-[52px]/[52px]">
            {servers.length}
          </strong>
          <span className="text-dim tabular-nums">
            {t('servers.count', { count: servers.length, amount: format.money(credit.monthlyCents) })}
          </span>
        </div>
        <div className="scroll-y min-h-0 flex-1 pr-1 pb-4 pl-2 medium:pr-2 medium:pl-3 large:pr-3.5 large:pl-6">
          {servers.map((server) => {
            const issue = possibleServerIssue(hostedBy(projects, server.id))
            return (
              <TwoLineRow
                key={server.id}
                icon="servers"
                title={server.name}
                detail={issue ? t('servers.possibleIssue') : names(server.id)}
                selected={server.id === selectedId}
                down={issue}
                mark={issue && <HealthMark kind="down" />}
                onClick={() => {
                  go({ page: 'servers', serverId: server.id })
                }}
              />
            )
          })}
          <TwoLineRow
            icon="desktop-app"
            title={t('project.thisPc')}
            detail={names(thisPc)}
            selected={selectedId === thisPc && !empty}
            onClick={() => {
              go({ page: 'servers', serverId: thisPc })
            }}
          />
        </div>
        <div className="flex-none border-t border-line px-5 py-3.5 medium:px-6 large:px-9">
          <Button onClick={add}>{t('servers.add')}</Button>
        </div>
      </Side>
      {editor ?? (empty ? (
        <Main key="empty">
          <Hero title={t('servers.emptyTitle')} text={t('servers.emptyText')}>
            <Button primary onClick={add}>
              {t('servers.add')}
            </Button>
          </Hero>
        </Main>
      ) : (
        <ServerDetail key={selectedId} server={chosen} hosted={hostedBy(projects, selectedId)} />
      ))}
    </>
  )
}

function ServerDetail({ server, hosted }: { server: Server | null; hosted: ProjectView[] }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { go } = useNavigation()
  const { credit, billing } = useAppState()
  const issue = server !== null && possibleServerIssue(hosted)
  const next = credit.renewals.find((renewal) => renewal.serverId === server?.id)
  const count = hosted.length
  const down = hosted.filter(({ health }) => health.kind === 'down').length

  let text
  if (server === null)
    text = t(count === 0 ? 'servers.thisPcNone' : count === 1 ? 'servers.thisPcOne' : 'servers.thisPc')
  else if (issue) text = t('servers.allDown', { server: unbroken(server.name) })
  else text = t(count === 0 ? 'servers.nothingHere' : count === 1 ? 'servers.runHereOne' : 'servers.runHere')

  const facts: [string, string][] = []
  if (server) {
    const amount = format.money(server.renewal.costCents)
    const cost = t(server.renewal.frequency === 'yearly' ? 'servers.aYear' : 'servers.aMonth', { amount })
    facts.push([t('servers.cost'), billing.vat.included ? cost : t('servers.plusVat', { amount: cost })])
    facts.push([t('servers.renews'), format.date(next?.date ?? server.renewal.date, true)])
    if (server.provider !== '') facts.push([t('servers.provider'), server.provider])
  }

  return (
    <Main wide>
      <PageTitle
        icon={<Icon name={server ? 'servers' : 'desktop-app'} size={30} />}
        title={server?.name ?? t('project.thisPc')}
        detail={issue ? <span className="text-down">{t('servers.possibleIssue')}</span> : undefined}
        actions={
          server?.panelUrl != null && (
            <Button primary onClick={() => void run({ type: 'link/open', url: server.panelUrl ?? '' })}>
              {t('servers.panel')}
            </Button>
          )
        }
      />
      <Headline text={text}>
        <BigNumber
          tone={issue ? 'down' : 'normal'}
          unit={issue ? t('servers.down', { count: down }) : t('servers.projects', { count })}
        >
          {issue ? down : count}
        </BigNumber>
      </Headline>
      <Timeline projects={hosted} />
      {server && (
        <>
          <dl className="mt-5.5 flex flex-wrap gap-x-8 gap-y-3 medium:gap-x-14">
            {facts.map(([name, value]) => (
              <div key={name}>
                <dt className="text-dim">{name}</dt>
                <dd className="text-[18px] tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3">
            <LinkButton
              onClick={() => {
                go({ page: 'server-form', serverId: server.id })
              }}
            >
              {t('servers.editLink')}
            </LinkButton>
          </div>
        </>
      )}
    </Main>
  )
}

const columns =
  'grid grid-cols-[140px_minmax(0,1fr)_92px] gap-x-3 medium:grid-cols-[170px_minmax(0,1fr)_100px] medium:gap-x-5 large:grid-cols-[210px_minmax(0,1fr)_106px]'

/** One line for each project on the same time axis: if they slow down together, it is the server. */
function Timeline({ projects }: { projects: ProjectView[] }) {
  const { t } = useTranslation()
  const format = useFormat()
  const value = useHealthValue()
  const { open } = useNavigation()
  const { checks } = useAppState()
  const waiting = checks.running && checks.lastAt === null
  const track = useRef<HTMLSpanElement>(null)
  const [under, setUnder] = useState<number | null>(null)
  const charts = projects.flatMap(({ history }) => (history ? [history.points] : []))
  const length = charts[0]?.length ?? 0
  const day = usePointLabel(length)
  const maximum = Math.max(480, ...charts.flat().filter((point) => typeof point === 'number'))
  if (projects.length === 0) return null

  const shown = (project: ProjectView): string => {
    const point = under === null ? undefined : project.history?.points[under]
    if (point === undefined) return value(project)
    if (point === null) return t('project.noData')
    return point === 'down' ? t('health.down') : format.ms(point)
  }

  return (
    <>
      <div
        className="relative mt-6.5 flex-none border-b border-line"
        onPointerMove={(event) => {
          const area = track.current?.getBoundingClientRect()
          setUnder(area && length > 0 ? pointUnder(event, area, length) : null)
        }}
        onPointerLeave={() => {
          setUnder(null)
        }}
      >
        {projects.map((project) => {
          const down = project.health.kind === 'down'
          return (
            <button
              key={project.id}
              type="button"
              title={project.name}
              className={cn(columns, 'h-16 w-full items-center border-t border-line text-left hover:bg-row-hover low:h-13')}
              onClick={() => {
                open(project.id)
              }}
            >
              <span className="flex min-w-0 items-center gap-3.25">
                <Icon name={project.type} {...(down && { className: 'text-down' })} />
                <span className={cn('truncate text-[17px]', down && 'text-down')}>{project.name}</span>
              </span>
              <span className="relative block h-10.5 low:h-8">
                {project.history ? (
                  <Plot points={project.history.points} maximum={maximum} health={project.health.kind} />
                ) : (
                  <span className="block truncate leading-10.5 text-dim low:leading-8">
                    {project.health.kind === 'none' ? t('health.none') : t('form.checkHealthchecks')}
                  </span>
                )}
              </span>
              <span
                className={cn(
                  'flex items-center justify-end gap-2.5 whitespace-nowrap tabular-nums',
                  down ? 'text-down' : 'text-dim'
                )}
              >
                {project.health.kind !== 'none' && shown(project)}
                <HealthMark kind={waiting ? 'none' : project.health.kind} />
              </span>
            </button>
          )
        })}
        <div aria-hidden="true" className={cn(columns, 'pointer-events-none absolute inset-0')}>
          <span ref={track} className="relative col-start-2">
            {under !== null && <PointerLine at={under} length={length} text={day(under)} className="-top-1.5" />}
          </span>
        </div>
      </div>
      {length > 0 && (
        <div className={cn(columns, 'mt-2 text-[14px]/[20px] text-dim')}>
          <div className="col-start-2 flex justify-end gap-3 medium:justify-between">
            <span className="hidden whitespace-nowrap medium:inline">{day(0)}</span>
            <span className="hidden medium:inline">{t('servers.compare')}</span>
            <span className="whitespace-nowrap">{t('time.today')}</span>
          </div>
        </div>
      )}
    </>
  )
}
