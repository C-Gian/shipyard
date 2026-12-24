import { useTranslation } from 'react-i18next'
import { toneClass } from '@/components/layout'
import { LinkButton } from '@/components/ui/link-button'
import { useCreditProblem } from '@/lib/credit'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'
import { cn } from '@/lib/utils'

/** At the top of every page but Credit, which already says it all. */
export function CreditWarning({ className }: { className: string }) {
  const { t } = useTranslation()
  const { credit } = useAppState()
  const { route, go } = useNavigation()
  const problem = useCreditProblem()
  if (credit.level === 'ok' || route.page === 'credit') return null
  const text = problem
    ? `${problem.verdict} ${problem.detail}. ${t('credit.addAtLeast', { amount: problem.amount })}`
    : t('credit.ranOut')

  return (
    <div
      role="status"
      data-credit-warning
      className={cn('credit-warning', credit.level === 'red' ? toneClass.down : toneClass.slow, className)}
    >
      <p title={text}>{text}</p>
      <LinkButton
        className="text-ink"
        onClick={() => {
          go({ page: 'credit' })
        }}
      >
        {t('nav.credit')}
      </LinkButton>
    </div>
  )
}
