import { useTranslation } from 'react-i18next'
import { machineId, memoryUsedPercent, type MachineAlert, type MachineView } from '../../../shared/machine'
import type { ProjectView } from '../../../shared/state'
import type { Tone } from '@/components/layout'
import { useFormat } from './format'
import { useAppState } from './state'

/** The machine a project runs on, or null. */
export function useMachine(project: ProjectView | undefined): MachineView | null {
  const { machines } = useAppState()
  const name = project?.machine
  if (name === undefined || name === null) return null
  const id = machineId(name)
  return machines.find((machine) => machine.id === id) ?? null
}

export const alertTone = ({ level }: MachineAlert): Tone => (level === 'red' ? 'down' : 'slow')

/** A warning in a few words, and the number behind it. */
export function useAlertText(): (alert: MachineAlert, machine: MachineView) => { short: string; detail: string } {
  const { t } = useTranslation()
  const format = useFormat()
  return ({ what, level }, { name, reading, processor }) => {
    const full = level === 'red' ? 'Red' : 'Amber'
    if (what === 'identity' || !reading) return { short: t('machine.alert.identity'), detail: t('machine.alert.identityWhy', { name }) }
    if (what === 'processor')
      return {
        short: t('machine.alert.processor'),
        detail: t('machine.alert.processorWhy', { percent: format.percent(processor ?? reading.cpu.now, 0) })
      }
    const { available, total } = reading[what]
    const amounts = { name, available: format.kilobytes(available), total: format.kilobytes(total) }
    return what === 'memory'
      ? {
          short: t(`machine.alert.memory${full}`),
          detail: t('machine.alert.memoryWhy', { ...amounts, percent: format.percent(100 - memoryUsedPercent(reading), 0) })
        }
      : { short: t(`machine.alert.disk${full}`), detail: t('machine.alert.diskWhy', amounts) }
  }
}
