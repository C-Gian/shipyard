import { useTranslation } from 'react-i18next'
import type { Tone } from '@/components/layout'
import { useFormat } from './format'
import { useAppState } from './state'
import { unbroken } from './text'

/** "Nimbus, VPS": who needs it, and what it is. */
export function costTitle({ projectName, name }: { projectName: string | null; name: string }): string {
  return [projectName, name].filter((part) => part !== null).map(unbroken).join(', ')
}

/** When the credit is not enough any more, in the same words everywhere. Null when it is enough. */
export function useCreditProblem(): { verdict: string; detail: string; amount: string; tone: Tone } | null {
  const { t } = useTranslation()
  const format = useFormat()
  const { gap, level, estimateCents } = useAppState().credit
  if (!gap) return null
  const date = format.date(gap.date, true)
  // Below zero it has already run out: the date is only the one of the next renewal.
  const out = estimateCents !== null && estimateCents < 0
  return {
    verdict: out ? t('credit.alreadyOut') : t('credit.runsOut', { date }),
    detail: t(out ? 'credit.wontRenewOn' : 'credit.wontRenew', { cost: costTitle(gap), date }),
    amount: format.money(gap.missingCents),
    tone: level === 'red' ? 'down' : level === 'amber' ? 'slow' : 'normal'
  }
}
