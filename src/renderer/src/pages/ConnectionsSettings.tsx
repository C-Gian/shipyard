import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TokenKind } from '../../../shared/state'
import { DataRepositoryForm } from '@/components/DataRepositoryForm'
import { HealthMark } from '@/components/HealthMark'
import { SettingsRow, SettingsRows } from '@/components/SettingsRow'
import { TokenForm } from '@/components/TokenForm'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { useFormat } from '@/lib/format'
import { run, useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

const order: TokenKind[] = ['data', 'github', 'healthchecks', 'uptimerobot']
const dataProblems = {
  'not-found': 'connections.dataNotFound',
  public: 'connections.dataPublic',
  'read-only': 'connections.dataReadOnly'
} as const

export function ConnectionsSettings() {
  const { t } = useTranslation()
  const { mode, connections } = useAppState()
  const [editing, setEditing] = useState<TokenKind | 'repository' | null>(null)
  const close = (): void => {
    setEditing(null)
  }

  if (mode === 'demo')
    return (
      <SettingsRows>
        <SettingsRow title={t('settings.demo')} detail={t('connections.demo')}>
          <Button onClick={() => void run({ type: 'preferences/demo', enabled: false })}>
            {t('connections.demoOff')}
          </Button>
        </SettingsRow>
      </SettingsRows>
    )

  const { dataRepository, dataProblem } = connections
  return (
    <>
      <p className={cn('mt-2', connections.encryption ? 'text-dim' : 'text-slow')}>
        {t(connections.encryption ? 'connections.encrypted' : 'connections.noEncryption')}
      </p>
      <SettingsRows>
        {order.map((kind) => (
          <TokenRow
            key={kind}
            kind={kind}
            editing={editing === kind}
            onEdit={() => {
              setEditing(kind)
            }}
            onClose={close}
          />
        ))}
        <SettingsRow
          title={t('connections.data')}
          detail={
            <>
              {dataRepository ?? t('connections.dataHelp')}
              {dataProblem && (
                <p role="alert" className="text-slow">
                  {t(dataProblems[dataProblem])}
                </p>
              )}
            </>
          }
        >
          {editing === 'repository' ? (
            <DataRepositoryForm current={dataRepository} submit={t('common.save')} onSaved={close} onCancel={close} />
          ) : (
            <Button
              disabled={connections.tokens.data.lastFour === null}
              onClick={() => {
                setEditing('repository')
              }}
            >
              {t(dataRepository === null ? 'connections.dataChoose' : 'connections.dataChange')}
            </Button>
          )}
        </SettingsRow>
      </SettingsRows>
    </>
  )
}

interface TokenRowProps {
  kind: TokenKind
  editing: boolean
  onEdit: () => void
  onClose: () => void
}

function TokenRow({ kind, editing, onEdit, onClose }: TokenRowProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const { connections } = useAppState()
  const { lastFour, status, expiresAt } = connections.tokens[kind]
  const rejected = status === 'rejected'

  return (
    <SettingsRow
      title={t(`connections.token.${kind}`)}
      detail={
        <>
          {lastFour !== null && <span className="block tabular-nums">{`••••••••••••${lastFour}`}</span>}
          <span className="block">{t(`connections.tokenHelp.${kind}`)}</span>
        </>
      }
    >
      {editing ? (
        <TokenForm kind={kind} onClose={onClose} />
      ) : (
        <>
          <span className={cn('flex items-center gap-2.25', rejected ? 'text-slow' : status !== 'connected' && 'text-dim')}>
            {status === 'connected' && <HealthMark kind="online" />}
            {rejected && <HealthMark kind="slow" />}
            {status === 'connected' && expiresAt !== null
              ? t('connections.connectedUntil', { date: format.day(new Date(expiresAt)) })
              : t(`connections.${status}`)}
          </span>
          <div className="flex items-center gap-4">
            {lastFour !== null && (
              <LinkButton className="text-dim" onClick={() => void run({ type: 'token/remove', kind })}>
                {t('common.remove')}
              </LinkButton>
            )}
            <Button primary={rejected} disabled={!connections.encryption} onClick={onEdit}>
              {t(
                lastFour === null
                  ? 'connections.connect'
                  : rejected
                    ? 'connections.renewToken'
                    : 'connections.replace'
              )}
            </Button>
          </div>
        </>
      )}
    </SettingsRow>
  )
}
