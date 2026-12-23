import { useTranslation } from 'react-i18next'
import { SettingsRow } from '@/components/SettingsRow'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/format'
import { run, useAppState } from '@/lib/state'

export function UpdatesRow() {
  const { t } = useTranslation()
  const format = useFormat()
  const { updates, version } = useAppState()

  const check = (label: string, disabled = false) => (
    <Button disabled={disabled} onClick={() => void run({ type: 'updates/check' })}>
      {label}
    </Button>
  )

  switch (updates.step) {
    case 'idle':
      return (
        <SettingsRow title={t('app.version', { version })} detail={t('updates.idle')}>
          {check(t('updates.check'))}
        </SettingsRow>
      )
    case 'checking':
      return <SettingsRow title={t('updates.checking')}>{check(t('updates.check'), true)}</SettingsRow>
    case 'current':
      return (
        <SettingsRow
          title={t('updates.current')}
          detail={t('updates.checkedAt', { time: format.time(new Date(updates.checkedAt)) })}
        >
          {check(t('updates.check'))}
        </SettingsRow>
      )
    case 'available':
      return (
        <SettingsRow
          title={t('updates.available', { version: updates.version })}
          detail={t('updates.availableDetail', { size: format.megabytes(updates.bytes) })}
        >
          <Button primary onClick={() => void run({ type: 'updates/download' })}>
            {t('updates.download')}
          </Button>
        </SettingsRow>
      )
    case 'downloading':
      return (
        <SettingsRow
          title={t('updates.downloading', { version: updates.version })}
          detail={
            <>
              <span className="tabular-nums">
                {t('updates.progress', {
                  percent: updates.percent,
                  size: format.megabytes(updates.bytes)
                })}
              </span>
              <div
                role="progressbar"
                aria-label={t('updates.downloading', { version: updates.version })}
                aria-valuenow={updates.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-2.5 h-1 overflow-hidden rounded-[2px] bg-line"
              >
                <div
                  className="h-full origin-left bg-ink transition-transform duration-160 ease-linear"
                  style={{ transform: `scaleX(${updates.percent / 100})` }}
                />
              </div>
            </>
          }
        >
          <Button onClick={() => void run({ type: 'updates/cancel' })}>{t('common.cancel')}</Button>
        </SettingsRow>
      )
    case 'ready':
      return (
        <SettingsRow
          title={t('updates.ready', { version: updates.version })}
          detail={t('updates.readyDetail')}
        >
          <Button primary onClick={() => void run({ type: 'updates/restart' })}>
            {t('updates.restart')}
          </Button>
        </SettingsRow>
      )
    case 'failed':
      return updates.during === 'check' ? (
        <SettingsRow title={t('updates.checkFailed')} detail={t('updates.checkFailedDetail')}>
          {check(t('common.retry'))}
        </SettingsRow>
      ) : (
        <SettingsRow title={t('updates.downloadFailed')} detail={t('updates.downloadFailedDetail')}>
          <Button onClick={() => void run({ type: 'updates/download' })}>{t('common.retry')}</Button>
        </SettingsRow>
      )
  }
}
