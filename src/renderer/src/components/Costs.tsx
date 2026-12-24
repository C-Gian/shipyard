import { useTranslation } from 'react-i18next'
import { nextRenewal, withVat } from '../../../shared/credit'
import { localDate } from '../../../shared/plainDate'
import type { ProjectView } from '../../../shared/state'
import { useFormat } from '@/lib/format'
import { useNow } from '@/lib/hooks'
import { useAppState } from '@/lib/state'

/** What the project costs, with VAT: the amount that is really paid. */
export function Costs({ project }: { project: ProjectView }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { billing } = useAppState()
  const today = localDate(new Date(useNow(60_000)))
  return (
    <section aria-labelledby="costs-title" className="min-w-0">
      <h2 id="costs-title" className="section-title">
        {t('cost.title')}
      </h2>
      {project.costs.length === 0 ? (
        <p className="text-dim">{t('cost.none')}</p>
      ) : (
        <ul>
          {project.costs.map((cost) => (
            <li key={cost.id} className="cost">
              <span className="min-w-0 wrap-anywhere">{cost.name}</span>
              <span>
                {t(cost.frequency === 'yearly' ? 'cost.aYear' : 'cost.aMonth', {
                  amount: format.money(withVat(cost.costCents, billing.vat))
                })}
              </span>
              <span className="when">
                {[
                  t('cost.renews', { date: format.date(nextRenewal(cost, today), true) }),
                  ...(cost.paidFromCredit ? [] : [t('cost.separately')])
                ].join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
