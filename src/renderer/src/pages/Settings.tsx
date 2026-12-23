import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IconName } from '@/components/Icon'
import { HealthMark } from '@/components/HealthMark'
import { ErrorText, Main, PageTitle, Side } from '@/components/layout'
import { SettingsRow, SettingsRows } from '@/components/SettingsRow'
import { TwoLineRow } from '@/components/TwoLineRow'
import { Button } from '@/components/ui/button'
import { Choice, Input, Switch } from '@/components/ui/fields'
import { UpdatesRow } from '@/components/UpdatesRow'
import { useAction, useEscape } from '@/lib/hooks'
import { useNavigation, type SettingsSection } from '@/lib/navigation'
import { run, useAppState } from '@/lib/state'
import { ConnectionsSettings } from '@/pages/ConnectionsSettings'
import { DataSettings } from '@/pages/DataSettings'

const sections: { id: SettingsSection; icon: IconName }[] = [
  { id: 'general', icon: 'settings' },
  { id: 'connections', icon: 'link' },
  { id: 'data', icon: 'servers' },
  { id: 'updates', icon: 'update' }
]

export function Settings({ section }: { section: SettingsSection }) {
  const { t } = useTranslation()
  const { go } = useNavigation()
  const { version, mode, connections, sync } = useAppState()
  const attention: Record<SettingsSection, boolean> = {
    general: false,
    connections: mode === 'real' && Object.values(connections.tokens).some(({ status }) => status === 'rejected'),
    data: sync.conflicts.length > 0 || sync.broken.length > 0,
    updates: false
  }

  return (
    <>
      <Side label={t('nav.settings')}>
        <div className="scroll-y min-h-0 flex-1 pt-3 pr-1 pb-4 pl-2 medium:pr-2 medium:pl-3 large:pr-3.5 large:pl-6">
          {sections.map(({ id, icon }) => (
            <TwoLineRow
              key={id}
              icon={icon}
              title={t(`settings.${id}`)}
              detail={id === 'updates' ? t('app.version', { version }) : t(`settings.${id}Detail`)}
              selected={id === section}
              mark={attention[id] && <HealthMark kind="slow" />}
              onClick={() => {
                go({ page: 'settings', section: id })
              }}
            />
          ))}
        </div>
      </Side>
      <Main key={section}>
        <PageTitle title={t(`settings.${section}`)} />
        {section === 'general' && <GeneralSettings />}
        {section === 'connections' && <ConnectionsSettings />}
        {section === 'data' && <DataSettings />}
        {section === 'updates' && (
          <SettingsRows>
            <UpdatesRow />
          </SettingsRows>
        )}
      </Main>
    </>
  )
}

function GeneralSettings() {
  const { t } = useTranslation()
  const { preferences, mode } = useAppState()
  return (
    <SettingsRows>
      <SettingsRow title={t('settings.language')}>
        <Choice
          label={t('settings.language')}
          hideLabel
          value={preferences.language}
          // Each language is written in its own words, so anyone can find it.
          options={[
            { value: 'en', label: 'English' },
            { value: 'it', label: 'Italiano' }
          ]}
          onChange={(language) => void run({ type: 'preferences/language', language })}
        />
      </SettingsRow>
      <SettingsRow title={t('settings.start')} detail={t('settings.startDetail')}>
        <Switch
          label={t('settings.start')}
          checked={preferences.startWithWindows}
          onChange={(enabled) => void run({ type: 'preferences/start-with-windows', enabled })}
        />
      </SettingsRow>
      <SettingsRow title={t('settings.demo')} detail={t('settings.demoDetail')}>
        <Switch
          label={t('settings.demo')}
          checked={mode === 'demo'}
          onChange={(enabled) => void run({ type: 'preferences/demo', enabled })}
        />
      </SettingsRow>
      <SlowThreshold />
    </SettingsRows>
  )
}

function SlowThreshold() {
  const { t } = useTranslation()
  const { settings } = useAppState()
  const { perform, busy, error, reset } = useAction()
  const [draft, setDraft] = useState<string | null>(null)
  const [wrong, setWrong] = useState(false)
  const cancel = (): void => {
    setDraft(null)
    setWrong(false)
    reset()
  }
  useEscape(cancel, draft !== null)
  const save = (): void => {
    const ms = Number(draft)
    if (!Number.isInteger(ms) || ms < 50 || ms > 10_000) {
      setWrong(true)
      return
    }
    void perform({ type: 'checks/slow-threshold', ms }).then((saved) => {
      if (saved) cancel()
    })
  }

  return (
    <SettingsRow
      title={t('settings.slow')}
      detail={
        <>
          {wrong ? <span className="text-down">{t('settings.slowWrong')}</span> : t('settings.slowDetail')}
          <ErrorText error={error} />
        </>
      }
    >
      <form
        noValidate
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (draft !== null) save()
        }}
      >
        <Input
          aria-label={t('settings.slow')}
          aria-invalid={wrong}
          inputMode="numeric"
          className="w-24 text-right tabular-nums"
          value={draft ?? String(settings.slowThresholdMs)}
          onChange={(event) => {
            setDraft(event.target.value)
            setWrong(false)
          }}
        />
        <span className="text-dim">{t('unit.ms')}</span>
        {draft !== null && (
          <>
            <Button primary type="submit" disabled={busy}>
              {t('common.save')}
            </Button>
            <Button onClick={cancel}>{t('common.cancel')}</Button>
          </>
        )}
      </form>
    </SettingsRow>
  )
}
