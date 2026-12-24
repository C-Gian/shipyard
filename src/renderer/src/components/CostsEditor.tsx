import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { frequencies, maxCosts, type Frequency } from '../../../shared/model'
import { Button } from '@/components/ui/button'
import { Field, Input, Select, Switch } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { editableCents, useFormat } from '@/lib/format'
import { costField, newCost, type CostDraft } from '@/lib/projectDraft'
import { useAppState } from '@/lib/state'

interface CostsEditorProps {
  costs: CostDraft[]
  problems: ReadonlySet<string>
  onChange: (costs: CostDraft[]) => void
}

/** The costs of a project, inside its form: they are saved together with it. */
export function CostsEditor({ costs, problems, onChange }: CostsEditorProps) {
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const { billing, credit } = useAppState()
  const added = useRef(0)
  const { included, rateBasisPoints } = billing.vat
  const rate = format.percent(rateBasisPoints / 100, rateBasisPoints % 100 === 0 ? 0 : 1)
  const change = (key: string, part: Partial<CostDraft>): void => {
    onChange(costs.map((cost) => (cost.key === key ? { ...cost, ...part } : cost)))
  }

  return (
    <fieldset className="min-w-0">
      <legend className="section-title">{t('cost.title')}</legend>
      <p className="text-[14px]/6 text-dim">{t('cost.shared')}</p>
      {costs.length > 0 && (
        <p className="text-[14px]/6 text-dim">
          {[
            included ? t('cost.vatIncluded') : t('cost.vatExcluded', { rate }),
            ...(credit.estimateCents === null ? [] : [t('cost.estimateHint')])
          ].join(' ')}
        </p>
      )}
      {costs.map(({ key, name, amount, frequency, date, paidFromCredit }) => {
        const title = name.trim() || t('cost.new')
        return (
          <div key={key} role="group" aria-label={title} className="cost-editor">
            <div id={`field-${costField(key, 'name')}`} className="cost-name">
              <Field
                label={t('cost.name')}
                error={problems.has(costField(key, 'name')) ? t('cost.nameMissing') : null}
              >
                {(field) => (
                  <Input
                    {...field}
                    autoFocus={key.startsWith('new-')}
                    maxLength={60}
                    value={name}
                    placeholder={t('cost.namePlaceholder')}
                    onChange={(event) => {
                      change(key, { name: event.target.value })
                    }}
                  />
                )}
              </Field>
            </div>
            <div id={`field-${costField(key, 'amount')}`}>
              <Field
                label={t('cost.amount')}
                error={problems.has(costField(key, 'amount')) ? t('cost.amountWrong') : null}
              >
                {(field) => (
                  <Input
                    {...field}
                    inputMode="decimal"
                    value={amount}
                    placeholder={editableCents(999, i18n.language)}
                    onChange={(event) => {
                      change(key, { amount: event.target.value })
                    }}
                  />
                )}
              </Field>
            </div>
            <Field label={t('cost.frequency')}>
              {(field) => (
                <Select
                  {...field}
                  value={frequency}
                  onChange={(event) => {
                    const chosen = frequencies.find((each): each is Frequency => each === event.target.value)
                    if (chosen) change(key, { frequency: chosen })
                  }}
                >
                  {frequencies.map((each) => (
                    <option key={each} value={each}>
                      {t(`cost.${each}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div id={`field-${costField(key, 'date')}`}>
              <Field label={t('cost.date')} error={problems.has(costField(key, 'date')) ? t('cost.dateWrong') : null}>
                {(field) => (
                  <Input
                    {...field}
                    type="date"
                    max="9999-12-31"
                    value={date}
                    onChange={(event) => {
                      change(key, { date: event.target.value })
                    }}
                  />
                )}
              </Field>
            </div>
            <div className="cost-end">
              <span className="flex items-center gap-4">
                <Switch
                  label={t('cost.fromCredit')}
                  checked={paidFromCredit}
                  onChange={(checked) => {
                    change(key, { paidFromCredit: checked })
                  }}
                />
                <span aria-hidden="true">{t('cost.fromCredit')}</span>
              </span>
              <LinkButton
                aria-label={t('cost.removeNamed', { name: title })}
                onClick={() => {
                  onChange(costs.filter((cost) => cost.key !== key))
                }}
              >
                {t('common.remove')}
              </LinkButton>
            </div>
          </div>
        )
      })}
      <Button
        small
        className="mt-4"
        disabled={costs.length >= maxCosts}
        onClick={() => {
          added.current++
          onChange([...costs, newCost(`new-${added.current}`)])
        }}
      >
        {t('cost.add')}
      </Button>
    </fieldset>
  )
}
