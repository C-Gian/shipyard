import { useTranslation } from 'react-i18next'
import type { MachineView } from '../../../shared/machine'
import { Say } from '@/components/layout'
import { MachineReadings } from '@/components/MachineReadings'
import { MachineConnection, MachineSetup } from '@/components/MachineSetup'
import { duration, useFormat } from '@/lib/format'
import { alertTone, useAlertText } from '@/lib/machine'
import { useAppState } from '@/lib/state'

/** How the machine under a project is doing. It says nothing about the project itself. */
export function MachineTab({ machine }: { machine: MachineView }) {
  if (machine.step !== 'connected') return <MachineSetup key={machine.id} machine={machine} />
  return <Connected key={machine.id} machine={machine} />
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
      <MachineReadings machine={machine} old={offline || problem !== null} />
      <MachineConnection machine={machine} />
    </>
  )
}
