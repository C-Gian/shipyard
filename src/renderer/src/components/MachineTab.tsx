import { useTranslation } from 'react-i18next'
import type { MachineView } from '../../../shared/machine'
import { ErrorText, Say } from '@/components/layout'
import { MachineGuide } from '@/components/MachineGuide'
import { MachineReadings } from '@/components/MachineReadings'
import { MachineRefused } from '@/components/MachineRefused'
import { Button } from '@/components/ui/button'
import { LinkButton } from '@/components/ui/link-button'
import { duration, useFormat } from '@/lib/format'
import { useAction } from '@/lib/hooks'
import { alertTone, useAlertText } from '@/lib/machine'
import { useAppState } from '@/lib/state'

/** How the machine under a project is doing. It says nothing about the project itself. */
export function MachineTab({ machine }: { machine: MachineView }) {
  if (machine.guide) return <MachineGuide key={machine.id} machine={machine} guide={machine.guide} />
  if (machine.step === 'changed') return <Changed key={machine.id} machine={machine} />
  return <Connected key={machine.id} machine={machine} />
}

/** Another key: it was reinstalled, or something else answers in its place. */
function Changed({ machine: { name } }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  return (
    <>
      <Say verdict={t('machine.alert.identity')} tone="down">
        {t('machine.changed.text', { name })}
      </Say>
      <div className="machine-links">
        <Button
          disabled={busy}
          onClick={() => void perform({ type: 'machine/guide', machine: name, guide: { which: 'install', step: 'login' } })}
        >
          {t('machine.changed.show')}
        </Button>
        <Button disabled={busy} onClick={() => void perform({ type: 'machine/forget', machine: name })}>
          {t('machine.disconnect')}
        </Button>
        <ErrorText error={error} className="basis-full" />
      </div>
    </>
  )
}

/** Under the readings: the two guides. */
function Links({ machine: { name, problem } }: { machine: MachineView }) {
  const { t } = useTranslation()
  const { perform, busy, error } = useAction()
  return (
    <section aria-label={t('machine.connection')} className="machine-links text-dim">
      {(problem === 'refused' ? (['uninstall'] as const) : (['install', 'uninstall'] as const)).map((which) => (
        <LinkButton
          key={which}
          disabled={busy}
          onClick={() => void perform({ type: 'machine/guide', machine: name, guide: { which, step: 'login' } })}
        >
          {t(`machine.${which}.open`)}
        </LinkButton>
      ))}
      <ErrorText error={error} className="basis-full" />
    </section>
  )
}

function Connected({ machine }: { machine: MachineView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const alertText = useAlertText()
  const { network } = useAppState()
  const { name, reading, readAt, problem, alerts } = machine
  const [worst, ...others] = alerts
  const offline = network === 'offline'
  const last =
    reading && readAt !== null
      ? t('machine.lastReadings', { time: format.time(new Date(readAt)), day: format.day(new Date(readAt), true) })
      : t('machine.noReadings')

  const verdict = () => {
    if (offline) return <Say verdict={t('verdict.offline')}>{last}</Say>
    if (problem === 'refused') return <Say verdict={t('machine.unavailable')}>{`${t('machine.refused.short', { name })} ${last}`}</Say>
    if (problem !== null)
      return <Say verdict={t('machine.unavailable')}>{`${t(`machine.problem.${problem}`, { name })} ${last}`}</Say>
    if (!reading) return <Say verdict={t('verdict.checking')}>{t('machine.reading')}</Say>
    if (worst) {
      const { short, detail } = alertText(worst, machine)
      const rest = others.map((alert) => alertText(alert, machine)).map((text) => `${text.short}. ${text.detail}`)
      return (
        <Say verdict={short} tone={alertTone(worst)}>
          {[detail, ...rest].join(' ')}
        </Say>
      )
    }
    const { amount, unit } = duration(reading.uptime * 1000)
    return (
      <Say verdict={t('machine.fine')}>
        {[
          t('machine.fineWhy', { name, duration: t(`duration.${unit}`, { count: amount }) }),
          ...(reading.restart ? [t('machine.restartWhy')] : [])
        ].join(' ')}
      </Say>
    )
  }

  return (
    <>
      {verdict()}
      {problem === 'refused' && !offline && <MachineRefused machine={machine} />}
      {(reading !== null || problem !== 'refused') && <MachineReadings machine={machine} old={offline || problem !== null} />}
      <Links machine={machine} />
    </>
  )
}
