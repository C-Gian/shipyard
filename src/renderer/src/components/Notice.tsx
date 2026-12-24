import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { OldServer } from '../../../shared/model'
import { ErrorText } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useFormat } from '@/lib/format'
import { useAction } from '@/lib/hooks'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'
import { unbroken } from '@/lib/text'

/** Under the search: one notice at a time, the most urgent first. */
export function Notice() {
  const { t } = useTranslation()
  const { go } = useNavigation()
  const { mode, connections, sync, unassigned } = useAppState()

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
    return <Line text={t('notice.conflict', { count: sync.conflicts.length })}>{open('data')}</Line>
  if (mode === 'real') {
    if (connections.tokens.data.status === 'rejected')
      return <Line text={t('notice.dataTokenRejected')}>{open('connections', t('connections.renewToken'))}</Line>
    if (connections.tokens.github.status === 'rejected')
      return <Line text={t('notice.tokenRejected')}>{open('connections', t('connections.renewToken'))}</Line>
  }
  if (sync.broken.length > 0)
    return <Line text={t('notice.broken', { count: sync.broken.length })}>{open('data')}</Line>
  const [server] = unassigned
  return server ? <Assign key={server.id} server={server} /> : null
}

function Line({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div role="status" className="news text-slow">
      <p>{text}</p>
      {children}
    </div>
  )
}

/** A server of the old version, used by no project or by several: only the owner knows who gets its cost. */
function Assign({ server }: { server: OldServer }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { projects } = useAppState()
  const { perform, busy, error } = useAction()
  const [projectId, setProjectId] = useState('')
  const users = projects.filter(({ serverId }) => serverId === server.id)
  const others = projects.filter((project) => !users.includes(project))
  const price = t(server.renewal.frequency === 'yearly' ? 'cost.aYear' : 'cost.aMonth', {
    amount: format.money(server.renewal.costCents)
  })

  return (
    <form
      className="news"
      onSubmit={(event) => {
        event.preventDefault()
        if (projectId !== '') void perform({ type: 'server/assign', serverId: server.id, projectId })
      }}
    >
      <p className="mb-2 basis-full">
        <span className="block text-ink">{t('notice.assign', { name: unbroken(server.name), price })}</span>
        <span className="block text-dim">
          {users.length > 1
            ? t('notice.assignShared', { projects: users.map(({ name }) => name).join(', ') })
            : t(projects.length === 0 ? 'notice.assignNone' : 'notice.assignHelp')}
        </span>
      </p>
      {projects.length > 0 && (
        <div className="flex basis-full gap-2">
          <Select
            aria-label={t('notice.assignChoose')}
            className="h-10 bg-raised text-[16px]"
            value={projectId}
            onChange={(event) => {
              setProjectId(event.target.value)
            }}
          >
            <option value="">{t('notice.assignChoose')}</option>
            {[...users, ...others].map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Button small primary type="submit" disabled={busy || projectId === ''} className="text-[16px]">
            {t('notice.assignSave')}
          </Button>
        </div>
      )}
      <ErrorText error={error} />
    </form>
  )
}
