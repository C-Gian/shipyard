import { useTranslation } from 'react-i18next'
import type { MachineView } from '../../../shared/machine'
import type { ProjectStatus } from '../../../shared/model'
import type { ProjectView } from '../../../shared/state'
import { Line, type Leg, type Stop } from '@/components/Line'
import type { IconName } from '@/components/Icon'
import { useFormat } from '@/lib/format'
import { runsHere, useShownHealth } from '@/lib/health'
import { alertTone, useAlertText, useMachine } from '@/lib/machine'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'

/** From this PC to the project, or from the idea to production. */
export function ProjectLine({ project }: { project: ProjectView }) {
  const health = useShownHealth()(project)
  return health.kind === 'none' ? <Progress project={project} /> : <Route project={project} />
}

function Route({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { network, signals } = useAppState()
  const { kind, waiting, value } = useShownHealth()(project)
  const { health, release, type, healthCheck } = project
  const { open } = useNavigation()
  const machine = useMachine(project)
  const alertText = useAlertText()
  const offline = network === 'offline'
  const cut = offline || waiting
  const signal = healthCheck.kind === 'healthchecks'
  /** Without its key, Healthchecks.io says nothing. */
  const deaf = signal && signals === null

  const last = (): Leg => {
    if (cut || deaf) return { state: 'off' }
    if (kind === 'down') return { state: 'bad', text: t(signal ? 'line.noSignal' : 'line.noAnswer'), pulse: true }
    if (kind === 'unknown') return { state: 'off', text: t(signal ? 'line.noSignal' : 'line.unclear') }
    const text = signal && health.lastSignalAt !== null ? t('line.signalAgo', { value }) : value
    return { state: kind === 'slow' ? 'slow' : 'on', text, pulse: true }
  }
  const worst = cut ? undefined : machine?.alerts[0]
  /** Not reading the machine is not a problem of the project. */
  const machineDetail = (of: MachineView): string => {
    if (worst) return alertText(worst, of).short
    if (of.step !== 'connected') return t('machine.none.title')
    if (of.problem === 'refused') return t('machine.paused')
    return t(of.problem !== null ? 'machine.unavailable' : of.reading ? 'machine.fine' : 'line.checking')
  }
  const middle: Stop = signal
    ? {
        icon: 'live',
        title: 'Healthchecks.io',
        detail: cut ? '' : t(deaf ? 'line.notConnected' : 'line.receives'),
        state: cut || deaf ? 'off' : 'ok',
        leg: last()
      }
    : machine
      ? {
          icon: 'servers',
          title: machine.name,
          detail: cut ? '' : machineDetail(machine),
          onOpen: () => {
            open(project.id, 'machine')
          },
          tone: worst ? alertTone(worst) : 'normal',
          state: cut ? 'off' : 'ok',
          leg: last()
        }
      : {
        icon: 'live',
        title: t('line.internet'),
        detail: cut ? '' : t('line.reachable'),
        state: cut ? 'off' : 'ok',
        leg: last()
      }

  return (
    <Line
      label={t('line.label')}
      stops={[
        {
          icon: 'desktop-app',
          title: t('project.thisPc'),
          detail: t(offline ? 'line.noConnection' : waiting ? 'line.checking' : 'line.connected'),
          state: offline ? 'slow' : 'ok',
          leg: { state: cut || deaf ? 'off' : 'on', pulse: !cut && !deaf }
        },
        middle,
        {
          icon: type,
          title: project.name,
          detail: release
            ? [
                t('line.version', { version: release.version }),
                ...(release.publishedAt === null ? [] : [format.day(new Date(release.publishedAt))])
              ].join(', ')
            : t(`type.${type}`),
          state: kind === 'down' ? 'bad' : kind === 'slow' ? 'slow' : kind === 'online' ? 'ok' : 'off'
        }
      ]}
    />
  )
}

const steps = ['planned', 'in-progress', 'testing', 'production'] as const satisfies ProjectStatus[]
const stepIcons: IconName[] = ['idea', 'build', 'test', 'live']

function Progress({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const current = steps.findIndex((step) => step === project.status)

  return (
    <Line
      label={t('line.progress')}
      stops={steps.map((step, index): Stop => {
        const stop: Stop = {
          icon: stepIcons[index] ?? 'other',
          title: t(`status.${step}`),
          detail:
            index === current
              ? t(runsHere(project) ? 'line.runsHere' : 'line.here')
              : t(index < current ? 'line.done' : `line.step.${step}`),
          state: index === current ? 'ok' : index < current ? 'done' : 'off'
        }
        return index < steps.length - 1 ? { ...stop, leg: { state: index < current ? 'on' : 'off' } } : stop
      })}
    />
  )
}
