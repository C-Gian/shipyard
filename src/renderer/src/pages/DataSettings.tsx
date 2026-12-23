import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type en from '@/i18n/en.json'
import type { ConflictView } from '../../../shared/state'
import { ErrorText } from '@/components/layout'
import { SettingsRow, SettingsRows } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { useFormat } from '@/lib/format'
import { useAction } from '@/lib/hooks'
import { run, useAppState } from '@/lib/state'

type FieldName = keyof typeof en.data.field

export function DataSettings() {
  const { t } = useTranslation()
  const format = useFormat()
  const { mode, sync, settings } = useAppState()
  const heading = 'mt-7 text-[18px]/[24px]'
  const time = sync.lastAt === null ? '' : format.time(new Date(sync.lastAt))

  return (
    <>
      {sync.conflicts.map((conflict) => (
        <Conflict key={conflict.path} conflict={conflict} />
      ))}
      <SettingsRows>
        <SettingsRow
          title={t('data.sync')}
          detail={
            mode === 'demo' ? (
              t('data.demo')
            ) : (
              <>
                <span className="tabular-nums">{t(`data.${sync.state}`, { time })}</span>
                {sync.pending > 0 && <span className="block">{t('data.pending', { count: sync.pending })}</span>}
              </>
            )
          }
        >
          {mode !== 'demo' && sync.state !== 'off' && (
            <Button disabled={sync.state === 'syncing'} onClick={() => void run({ type: 'data/sync' })}>
              {t('data.syncNow')}
            </Button>
          )}
        </SettingsRow>
      </SettingsRows>
      {sync.broken.length > 0 && (
        <>
          <h2 className={heading}>{t('data.broken')}</h2>
          <SettingsRows>
            {sync.broken.map(({ path, reason }) => (
              <SettingsRow
                key={path}
                title={path}
                detail={t(reason === 'newer' ? 'data.brokenNewer' : 'data.brokenInvalid')}
              />
            ))}
          </SettingsRows>
        </>
      )}
      <h2 className={heading}>{t('data.ignored')}</h2>
      {settings.ignoredRepositories.length === 0 ? (
        <p className="mt-1.5 text-dim">{t('data.ignoredNone')}</p>
      ) : (
        <SettingsRows>
          {settings.ignoredRepositories.map((fullName) => (
            <div key={fullName} className="flex items-center justify-between gap-4 border-t border-line py-2.5">
              <span className="min-w-0 truncate">{fullName}</span>
              <LinkButton onClick={() => void run({ type: 'repository/restore', fullName })}>{t('data.restore')}</LinkButton>
            </div>
          ))}
        </SettingsRows>
      )}
    </>
  )
}

type Fields = Record<string, unknown>

function parsed(text: string | null): Fields | null {
  if (text === null) return null
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null ? { ...value } : null
  } catch {
    return null
  }
}

/** The two versions side by side, only where they differ. */
function Conflict({ conflict }: { conflict: ConflictView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { perform, busy, error } = useAction()
  const { path } = conflict
  const mine = parsed(conflict.mine)
  const theirs = parsed(conflict.theirs)
  const written = mine?.name ?? theirs?.name
  const name =
    path === 'billing.json'
      ? t('data.billing')
      : path === 'settings.json'
        ? t('data.settings')
        : typeof written === 'string'
          ? written
          : path

  const known = t('data.field', { returnObjects: true })
  const isField = (key: string): key is FieldName => key in known
  const keys = [...new Set([...Object.keys(mine ?? {}), ...Object.keys(theirs ?? {})])]
    .filter(isField)
    .filter((key) => JSON.stringify(mine?.[key]) !== JSON.stringify(theirs?.[key]))

  const show = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return '–'
    if (typeof value === 'string') return value
    if (typeof value !== 'object') return JSON.stringify(value)
    // Amounts are cents in the file, euros for people.
    return Object.entries(value)
      .map(([part, content]) =>
        typeof content === 'number' && (part === 'cents' || part === 'costCents')
          ? format.money(content)
          : `${part}: ${typeof content === 'object' ? JSON.stringify(content) : String(content)}`
      )
      .join('\n')
  }
  const side = (title: string, value: Fields | null, text: string | null, action: ReactNode) => (
    <section className="min-w-0">
      <h3 className="mb-2 text-[17px]">{title}</h3>
      {text === null ? (
        <p className="mb-3 text-dim">{t('data.deleted')}</p>
      ) : value === null ? (
        <pre className="scroll-y mb-3 max-h-60 rounded-sm bg-code px-3 py-2 font-sans text-[15px] wrap-anywhere whitespace-pre-wrap select-text">
          {text}
        </pre>
      ) : (
        <dl className="mb-3 flex flex-col gap-2">
          {keys.map((key) => (
            <div key={key}>
              <dt className="text-[15px]/[20px] text-dim">{t(`data.field.${key}`)}</dt>
              <dd className="scroll-y max-h-40 wrap-anywhere whitespace-pre-wrap select-text">{show(value[key])}</dd>
            </div>
          ))}
          {keys.length === 0 && mine && theirs && <p className="text-dim">{t('data.sameFields')}</p>}
        </dl>
      )}
      {action}
    </section>
  )
  const keep = (which: 'mine' | 'theirs', label: string) => (
    <Button disabled={busy} onClick={() => void perform({ type: 'data/resolve', path, keep: which })}>
      {label}
    </Button>
  )

  return (
    <div role="group" aria-label={name} className="mt-4.5 max-w-190 border-t border-line pt-4">
      <h2 className="text-[18px]/[24px] text-slow">{t('data.conflict', { name })}</h2>
      <p className="mb-4 text-dim">{t('data.conflictDetail')}</p>
      <div className="grid gap-x-8 gap-y-6 medium:grid-cols-2">
        {side(t('data.mine'), mine, conflict.mine, keep('mine', t('data.keepMine')))}
        {side(t('data.theirs'), theirs, conflict.theirs, keep('theirs', t('data.keepTheirs')))}
      </div>
      <ErrorText error={error} />
    </div>
  )
}
