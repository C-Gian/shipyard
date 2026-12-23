import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProjectView } from '../../../shared/state'
import { possibleServerIssue } from '../../../shared/serverHealth'
import { Icon } from '@/components/Icon'
import { BigNumber, BigWord, Facts, Headline, Main, PageTitle } from '@/components/layout'
import { Notes } from '@/components/Notes'
import { ProjectRow } from '@/components/ProjectRow'
import { ResponseChart } from '@/components/ResponseChart'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { isWholeMonth } from '@/lib/chart'
import { duration, useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { useNavigation } from '@/lib/navigation'
import { ordered } from '@/lib/projects'
import { run, useAppState } from '@/lib/state'
import { unbroken } from '@/lib/text'

export function ProjectDetail({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const { servers } = useAppState()
  const { type, status, history, health } = project
  const server = servers.find(({ id }) => id === project.serverId)
  const site = project.links.site ?? (project.healthCheck.kind === 'http' && !project.links.log ? project.healthCheck.url : null)
  const links: [string, string | null][] = [
    [t('project.openSite'), site],
    [t('project.openLog'), project.links.log],
    [t('project.repository'), project.repository && `https://github.com/${project.repository}`],
    [t('project.serverPanel'), server?.panelUrl ?? null]
  ]
  // The main button is the project itself. A repository alone is not.
  const main = links.slice(0, 2).find(([, url]) => url !== null)

  return (
    <>
      <Main>
        <PageTitle
          icon={<Icon name={type} size={30} />}
          title={project.name}
          detail={t('project.typeAndStatus', {
            type: t(`type.${type}`),
            status: t(`status.${status}`).toLowerCase()
          })}
          actions={links.map(
            (link) =>
              link[1] !== null && (
                <Button
                  key={link[0]}
                  primary={link === main}
                  onClick={() => void run({ type: 'link/open', url: link[1] ?? '' })}
                >
                  {link[0]}
                </Button>
              )
          )}
        />
        {project.description !== '' && <p className="mt-1.5 max-w-[68ch] text-dim wrap-anywhere">{project.description}</p>}
        <HealthHeadline project={project} />
        {history && <ResponseChart points={history.points} health={health.kind} />}
        <div className="mt-5 grid gap-x-8 gap-y-5 border-t border-line pt-4.5 medium:grid-cols-[minmax(0,1fr)_220px] large:grid-cols-[minmax(0,1fr)_270px] large:gap-x-12 wide:grid-cols-[minmax(0,1fr)_320px]">
          <Notes project={project} />
          <Details project={project} />
        </div>
      </Main>
      <Rail project={project} />
    </>
  )
}

function Details({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { go } = useNavigation()
  const { servers, credit } = useAppState()
  const { release, history, serverId } = project
  const server = servers.find(({ id }) => id === serverId)
  const renewal = credit.renewals.find((r) => r.serverId === serverId)
  const digits = (text: string) => <span className="tabular-nums">{text}</span>
  const items: [string, ReactNode][] = [
    [t('project.version'), release ? digits(release.version) : t('project.notReleased')]
  ]
  if (release?.publishedAt) items.push([t('project.released'), format.day(new Date(release.publishedAt))])
  items.push([t('project.server'), server?.name ?? t('common.none')])
  if (history?.uptimePercent != null) items.push([t(isWholeMonth(history.points) ? 'project.uptime' : 'project.uptimeKnown'), digits(format.percent(history.uptimePercent))])
  if (renewal) items.push([t('project.serverRenews'), format.date(renewal.date)])

  return (
    <div>
      <Facts items={items} />
      <LinkButton
        className="mt-2"
        onClick={() => {
          go({ page: 'edit', projectId: project.id })
        }}
      >
        {t('project.edit')}
      </LinkButton>
    </div>
  )
}

/** The huge number and its sentence: the first thing to read. */
function HealthHeadline({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow()
  const { projects, servers, network, checks } = useAppState()
  const { health, status, history } = project
  const lastCheck = checks.lastAt === null ? null : format.time(new Date(checks.lastAt))
  const signal = project.healthCheck.kind === 'healthchecks'

  const moment = (iso: string): string => {
    const date = new Date(iso)
    const time = format.time(date)
    return date.toDateString() === new Date(now).toDateString()
      ? t('time.todayAt', { time })
      : t('time.dayAt', { time, day: format.day(date) })
  }
  const since = (iso: string, tone?: 'down' | 'dim') => {
    const { amount, unit } = duration(now - Date.parse(iso))
    return (
      <BigNumber unit={t(`unit.${unit}`)} {...(tone && { tone })}>
        {format.number(amount)}
      </BigNumber>
    )
  }
  const milliseconds = (ms: number, tone?: 'slow' | 'dim') => (
    <BigNumber unit={t('unit.ms')} {...(tone && { tone })}>
      {format.number(ms)}
    </BigNumber>
  )
  const unknown = <BigWord tone="dim">{t('health.unknown')}</BigWord>

  if (health.kind === 'none') {
    const text = status === 'production' && project.serverId !== null ? 'productionServer' : status
    return (
      <Headline text={t(`say.${text}`)}>
        <BigWord>{t(`status.${status}`)}</BigWord>
      </Headline>
    )
  }
  if (checks.running && checks.lastAt === null)
    return (
      <Headline text={t('say.checking')}>
        <BigNumber tone="dim">{'–'}</BigNumber>
      </Headline>
    )
  if (health.kind === 'down') {
    if (health.downSince === null)
      return (
        <Headline text={t(signal ? 'say.signalUnknown' : 'say.unknown')}>
          <BigWord>{t('health.down')}</BigWord>
        </Headline>
      )
    const when = moment(health.downSince)
    const server = servers.find(({ id }) => id === project.serverId)
    const neighbours = projects.filter((p) => p.serverId !== null && p.serverId === project.serverId)
    const monitoredNeighbours = neighbours.filter((p) => p.health.kind !== 'none')
    const text = signal
      ? t('say.signalDown', { when })
      : server && monitoredNeighbours.length > 1 && possibleServerIssue(neighbours)
        ? t('say.downTogether', { when, server: unbroken(server.name) })
        : health.usualMs !== null
          ? t('say.down', { when, ms: format.number(health.usualMs) })
          : t('say.downOnly', { when })
    return <Headline text={text}>{since(health.downSince, 'down')}</Headline>
  }
  if (network === 'offline') {
    const text = lastCheck === null ? t('say.offlineOnly') : t('say.offline', { time: lastCheck })
    if (health.ms !== null) return <Headline text={text}>{milliseconds(health.ms, 'dim')}</Headline>
    if (health.lastSignalAt !== null) return <Headline text={text}>{since(health.lastSignalAt, 'dim')}</Headline>
    return <Headline text={t('say.offlineOnly')}>{unknown}</Headline>
  }
  if (health.kind === 'unknown')
    return <Headline text={t(signal ? 'say.signalUnknown' : 'say.unknown')}>{unknown}</Headline>
  if (health.ms === null)
    return health.lastSignalAt === null ? (
      <Headline text={t('say.signalUnknown')}>
        <BigWord>{t('health.online')}</BigWord>
      </Headline>
    ) : (
      <Headline text={t(health.late ? 'say.signalLate' : 'say.signal')}>{since(health.lastSignalAt)}</Headline>
    )
  if (health.kind === 'slow')
    return (
      <Headline
        text={
          health.usualMs !== null && health.ms > health.usualMs * 1.5
            ? t('say.slow', { ms: format.number(health.usualMs) })
            : t('say.slowOnly')
        }
      >
        {milliseconds(health.ms, 'slow')}
      </Headline>
    )
  const uptime = history?.uptimePercent
  const whole = history !== null && isWholeMonth(history.points)
  return (
    <Headline
      text={
        uptime == null || (!whole && uptime >= 100)
          ? t('say.answers')
          : uptime >= 100
            ? t('say.neverDown')
            : t(whole ? 'say.upFor' : 'say.upForKnown', { percent: format.percent(uptime) })
      }
    >
      {milliseconds(health.ms)}
    </Headline>
  )
}

/** On very wide windows: what is around this project. */
function Rail({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { open } = useNavigation()
  const { projects, servers, credit } = useAppState()
  const server = servers.find(({ id }) => id === project.serverId)
  const others = ordered(projects.filter((p) => p.id !== project.id && p.serverId === project.serverId))
  const incidents = project.history?.incidents ?? []
  const known = project.history !== null && project.history.uptimePercent !== null
  const heading = 'mb-2 text-[18px]/[24px]'

  return (
    <aside
      aria-label={t('project.server')}
      className="scroll-y hidden w-110 flex-none border-l border-line px-9 py-6 wide:block [&>section+section]:mt-7.5"
    >
      {server && (
        <section>
          <h2 className={heading}>{t('project.alsoOn', { server: server.name })}</h2>
          <div className="-mx-3">
            {others.map((other) => (
              <ProjectRow key={other.id} project={other} onSelect={open} />
            ))}
          </div>
        </section>
      )}
      {project.history && (
        <section>
          <h2 className={heading}>{t('project.incidents')}</h2>
          {incidents.length > 0 ? (
            <Facts
              items={incidents.map(({ start, minutes }) => {
                const date = new Date(start)
                const length = minutes === null ? null : duration(minutes * 60_000)
                return [
                  `${format.day(date)}, ${format.time(date)}`,
                  length === null ? t('project.stillOpen') : `${length.amount} ${t(`unit.${length.unit}`)}`
                ]
              })}
            />
          ) : (
            <p className="text-dim">{t(
                !known ? 'project.incidentsUnknown' : isWholeMonth(project.history.points) ? 'project.noIncidents' : 'project.noIncidentsKnown'
              )}</p>
          )}
        </section>
      )}
      {credit.renewals.length > 0 && (
        <section>
          <h2 className={heading}>{t('credit.next')}</h2>
          <dl>
            {credit.renewals.slice(0, 4).map((renewal) => (
              <div key={`${renewal.serverId}-${renewal.date}`} className="flex justify-between gap-4 py-1">
                <dt className="text-dim">{format.date(renewal.date)}</dt>
                <dd
                  className={
                    renewal.date === credit.gap?.date && renewal.name === credit.gap.name
                      ? 'text-right text-slow tabular-nums'
                      : 'text-right tabular-nums'
                  }
                >
                  {`${renewal.name}, ${format.money(renewal.costCents)}`}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </aside>
  )
}
