import { useTranslation } from 'react-i18next'
import { machineId } from '../../../shared/machine'
import { toneClass, type Tone } from '@/components/layout'
import { LinkButton } from '@/components/ui/link-button'
import { useCreditProblem } from '@/lib/credit'
import { useMedia } from '@/lib/hooks'
import { alertTone, useAlertText } from '@/lib/machine'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

interface Warning {
  id: string
  tone: Tone
  text: string
  link: string
  open: () => void
}

/** What needs money or care, except on the page that already says it all. The worst first. */
function useWarnings(): Warning[] {
  const { t } = useTranslation()
  const { credit, machines, projects } = useAppState()
  const { route, tab, selectedId, go, open } = useNavigation()
  const problem = useCreditProblem()
  const alertText = useAlertText()
  const warnings: Warning[] = []

  if (credit.level !== 'ok' && route.page !== 'credit')
    warnings.push({
      id: 'credit',
      tone: credit.level === 'red' ? 'down' : 'slow',
      text: problem
        ? `${problem.verdict} ${problem.detail}. ${t('credit.addAtLeast', { amount: problem.amount })}`
        : t('credit.ranOut'),
      link: t('nav.credit'),
      open: () => {
        go({ page: 'credit' })
      }
    })
  const runsOn = (id: string) => projects.filter(({ machine }) => machine !== null && machineId(machine) === id)
  for (const machine of machines) {
    const [worst] = machine.alerts
    const [user] = runsOn(machine.id)
    if (!worst || !user) continue
    if (route.page === 'home' && tab === 'machine' && runsOn(machine.id).some(({ id }) => id === selectedId)) continue
    warnings.push({
      id: machine.id,
      tone: alertTone(worst),
      text: `${machine.name}: ${machine.alerts
        .map((alert) => alertText(alert, machine))
        .map(({ short, detail }) => `${short}. ${detail}`)
        .join(' ')}`,
      link: t('machine.open'),
      open: () => {
        open(user.id, 'machine')
      }
    })
  }
  return warnings.sort((a, b) => Number(b.tone === 'down') - Number(a.tone === 'down'))
}

/** On a wide screen the first one has room in the bar. The others, or all of them, go below. */
export function Warnings({ place }: { place: 'in-bar' | 'below' }) {
  const roomy = useMedia('(min-width: 1701px)')
  const warnings = useWarnings()
  const inBar = roomy ? 1 : 0
  const shown = place === 'in-bar' ? warnings.slice(0, inBar) : warnings.slice(inBar)
  return shown.map(({ id, tone, text, link, open }) => (
    <div
      key={id}
      role="status"
      data-warning={id}
      className={cn('warning', place, place === 'in-bar' && 'app-no-drag', toneClass[tone])}
    >
      <p title={text}>{text}</p>
      <LinkButton className="text-ink" onClick={open}>
        {link}
      </LinkButton>
    </div>
  ))
}
