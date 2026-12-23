import { useTranslation } from 'react-i18next'
import { LinkButton } from '@/components/ui/link-button'
import { useFormat } from '@/lib/format'
import { useNavigation } from '@/lib/navigation'
import { useAppState } from '@/lib/state'
import { unbroken } from '@/lib/text'
import { cn } from '@/lib/utils'

/** At the top of every page but Credit, which already says it all. */
export function CreditWarning() {
  const { t } = useTranslation()
  const format = useFormat()
  const { credit } = useAppState()
  const { route, go } = useNavigation()
  if (credit.level === 'ok' || route.page === 'credit') return null
  const { gap } = credit

  return (
    <div
      role="status"
      data-credit-warning
      className={cn(
        'flex min-h-10 flex-none items-center gap-x-4 border-y border-line py-1.5 pr-3.5 pl-5 text-[15px]/[22px] medium:pr-5 medium:pl-6 large:px-9',
        credit.level === 'red' ? 'text-down' : 'text-slow'
      )}
    >
      <p>
        {gap
          ? t('credit.topUp', {
              amount: format.money(gap.missingCents),
              date: format.date(gap.date, true),
              server: unbroken(gap.name)
            })
          : t('credit.ranOut')}
      </p>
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
