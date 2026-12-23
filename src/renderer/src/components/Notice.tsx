import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { possibleServerIssue } from '../../../shared/serverHealth'
import { LinkButton } from '@/components/ui/link-button'
import { useNavigation } from '@/lib/navigation'
import { run, useAppState } from '@/lib/state'
import { unbroken } from '@/lib/text'
import { cn } from '@/lib/utils'

/** One notice at a time, the most urgent first. */
export function Notice() {
  const { t } = useTranslation()
  const { go } = useNavigation()
  const { projects, servers, mode, connections, sync, newRepositories, network, checks } = useAppState()

  const open = (section: 'connections' | 'data', label = t('common.open')) => (
    <LinkButton
      onClick={() => {
        go({ page: 'settings', section })
      }}
    >
      {label}
    </LinkButton>
  )

  if (sync.conflicts.length > 0)
    return (
      <Line tone="slow" text={t('notice.conflict', { count: sync.conflicts.length })}>
        {open('data')}
      </Line>
    )
  if (mode === 'real') {
    if (connections.tokens.data.status === 'rejected')
      return (
        <Line tone="slow" text={t('notice.dataTokenRejected')}>
          {open('connections', t('common.renew'))}
        </Line>
      )
    if (connections.tokens.github.status === 'rejected')
      return (
        <Line tone="slow" text={t('notice.tokenRejected')}>
          {open('connections', t('common.renew'))}
        </Line>
      )
  }
  if (sync.broken.length > 0)
    return (
      <Line tone="slow" text={t('notice.broken', { count: sync.broken.length })}>
        {open('data')}
      </Line>
    )

  const server = servers.find(({ id }) => possibleServerIssue(projects.filter((p) => p.serverId === id)))
  if (server)
    return (
      <Line tone="down" text={t('notice.serverIssue', { server: unbroken(server.name) })}>
        <LinkButton
          onClick={() => {
            go({ page: 'servers', serverId: server.id })
          }}
        >
          {t('common.open')}
        </LinkButton>
      </Line>
    )

  const [repository] = newRepositories
  if (repository === undefined || network === 'offline' || checks.running) return null
  return (
    <Line text={t('notice.newRepository', { name: unbroken(repository.split('/')[1] ?? repository) })}>
      <LinkButton
        onClick={() => {
          go({ page: 'add', repository })
        }}
      >
        {t('common.add')}
      </LinkButton>
      <LinkButton className="text-dim" onClick={() => void run({ type: 'repository/ignore', fullName: repository })}>
        {t('common.ignore')}
      </LinkButton>
    </Line>
  )
}

function Line({ text, tone, children }: { text: string; tone?: 'slow' | 'down'; children: ReactNode }) {
  return (
    <div
      role="status"
      className="mx-2 mb-1.5 flex flex-none flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border border-line px-3 py-2 text-[15px]/[22px] medium:mx-3 medium:flex-nowrap large:mx-6"
    >
      <p
        className={cn(
          'min-w-0 flex-auto basis-full wrap-anywhere medium:flex-1 medium:basis-0',
          tone === 'slow' && 'text-slow',
          tone === 'down' && 'text-down'
        )}
      >
        {text}
      </p>
      {children}
    </div>
  )
}
