import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Renewal } from '../../../shared/credit'
import { ErrorText, Main, Say, Side, toneClass, Top } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Choice, Field, Input } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { useCreditProblem } from '@/lib/credit'
import { editableCents, parseBasisPoints, parseCents, useFormat } from '@/lib/format'
import { useAction, useEscape, useMedia } from '@/lib/hooks'
import { useAppState } from '@/lib/state'
import { cn, cssVariables } from '@/lib/utils'

/** How much credit there is, when it ends, what is next, what a month costs. */
export function Credit() {
  const { t } = useTranslation()
  return (
    <>
      <Side label={t('nav.credit')}>
        <div className="scroll-y flex min-h-0 flex-1 flex-col">
          <Balance />
          <Monthly />
        </div>
      </Side>
      <Outlook />
    </>
  )
}

function Balance() {
  const { t } = useTranslation()
  const format = useFormat()
  const { credit } = useAppState()
  const [form, setForm] = useState<'top-up' | 'correct' | null>(null)
  const { estimateCents, balanceDate, level } = credit

  return (
    <section aria-labelledby="balance-title" className="balance">
      <h2 id="balance-title" className="text-dim">
        {t('credit.estimated')}
      </h2>
      {estimateCents === null ? (
        <p className="section-title">{t('credit.noBalance')}</p>
      ) : (
        <strong className={level === 'red' ? toneClass.down : level === 'amber' ? toneClass.slow : undefined}>
          {format.money(estimateCents)}
        </strong>
      )}
      {balanceDate !== null && (
        <p className="text-[14px]/6 text-dim">{t('credit.since', { date: format.date(balanceDate, true) })}</p>
      )}
      {form ? (
        <AmountForm
          kind={form}
          onClose={() => {
            setForm(null)
          }}
        />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {estimateCents !== null && (
            <Button
              small
              primary
              onClick={() => {
                setForm('top-up')
              }}
            >
              {t('credit.toppedUp')}
            </Button>
          )}
          <Button
            small
            primary={estimateCents === null}
            onClick={() => {
              setForm('correct')
            }}
          >
            {t(estimateCents === null ? 'credit.enterBalance' : 'credit.correct')}
          </Button>
        </div>
      )}
    </section>
  )
}

function AmountForm({ kind, onClose }: { kind: 'top-up' | 'correct'; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { perform, busy, error } = useAction()
  const [amount, setAmount] = useState('')
  const [checked, setChecked] = useState(false)
  useEscape(onClose)
  const cents = parseCents(amount)
  const valid = cents !== null && (kind === 'correct' || cents > 0)

  return (
    <form
      noValidate
      className="mt-4 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (!valid) return
        void perform({ type: kind === 'top-up' ? 'billing/top-up' : 'billing/correct', cents }).then((saved) => {
          if (saved) onClose()
        })
      }}
    >
      <Field
        label={t(kind === 'top-up' ? 'credit.amountAdded' : 'credit.amountShown')}
        help={t(kind === 'top-up' ? 'credit.topUpHelp' : 'credit.correctHelp')}
        error={checked && !valid ? t('credit.amountWrong') : null}
      >
        {(field) => (
          <Input
            {...field}
            autoFocus
            inputMode="decimal"
            className="bg-raised"
            value={amount}
            placeholder={editableCents(2000, i18n.language)}
            onChange={(event) => {
              setAmount(event.target.value)
            }}
          />
        )}
      </Field>
      <ErrorText error={error} />
      <div className="flex flex-wrap gap-2">
        <Button small primary type="submit" disabled={busy}>
          {t(kind === 'top-up' ? 'credit.addToBalance' : 'credit.saveBalance')}
        </Button>
        <Button small onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

function Monthly() {
  const { t } = useTranslation()
  const format = useFormat()
  const { billing, credit } = useAppState()
  const [editing, setEditing] = useState(false)
  const { included, rateBasisPoints } = billing.vat
  const rate = format.percent(rateBasisPoints / 100, rateBasisPoints % 100 === 0 ? 0 : 1)

  return (
    <section aria-label={t('credit.monthly')} className="spending">
      <dl>
        <div>
          <dt>{t('credit.monthly')}</dt>
          <dd>{format.money(credit.monthlyCents)}</dd>
        </div>
        {credit.monthly.map(({ projectId, projectName, cents }) => (
          <div key={projectId ?? ''}>
            <dt className="min-w-0 truncate" title={projectName ?? undefined}>
              {projectName ?? t('credit.noProject')}
            </dt>
            <dd>{format.money(cents)}</dd>
          </div>
        ))}
      </dl>
      {editing ? (
        <VatForm
          onClose={() => {
            setEditing(false)
          }}
        />
      ) : (
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 text-[14px]/6">
          <span className="text-dim">
            {included ? t('credit.vatSummaryIncluded') : t('credit.vatSummaryExcluded', { rate })}
          </span>
          <LinkButton
            aria-label={`${t('credit.vat')}: ${t('credit.vatChange')}`}
            onClick={() => {
              setEditing(true)
            }}
          >
            {t('credit.vatChange')}
          </LinkButton>
        </div>
      )}
    </section>
  )
}

function VatForm({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { billing } = useAppState()
  const { perform, busy, error } = useAction()
  const [included, setIncluded] = useState(billing.vat.included)
  const [rate, setRate] = useState(
    editableCents(billing.vat.rateBasisPoints, i18n.language).replace(/[.,]00$/, '')
  )
  const [checked, setChecked] = useState(false)
  useEscape(onClose)
  const rateBasisPoints = parseBasisPoints(rate)

  return (
    <form
      noValidate
      className="mt-4 flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setChecked(true)
        if (rateBasisPoints === null) return
        void perform({ type: 'billing/vat', vat: { included, rateBasisPoints } }).then((saved) => {
          if (saved) onClose()
        })
      }}
    >
      <Choice
        label={t('credit.vat')}
        value={included ? 'included' : 'excluded'}
        options={[
          { value: 'included', label: t('credit.vatIncluded') },
          { value: 'excluded', label: t('credit.vatExcluded') }
        ]}
        onChange={(value) => {
          setIncluded(value === 'included')
        }}
      />
      {!included && (
        <Field
          label={t('credit.vatRate')}
          help={t('credit.vatRateHelp')}
          error={checked && rateBasisPoints === null ? t('credit.vatRateWrong') : null}
        >
          {(field) => (
            <Input
              {...field}
              inputMode="decimal"
              className="bg-raised"
              value={rate}
              onChange={(event) => {
                setRate(event.target.value)
              }}
            />
          )}
        </Field>
      )}
      <ErrorText error={error} />
      <div className="flex flex-wrap gap-2">
        <Button small primary type="submit" disabled={busy}>
          {t('common.save')}
        </Button>
        <Button small onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

/** The verdict, and one column for each renewal. */
function Outlook() {
  const { t } = useTranslation()
  const format = useFormat()
  const { credit } = useAppState()
  const problem = useCreditProblem()
  const huge = useMedia('(min-width: 2300px)')
  const narrow = useMedia('(max-width: 1100px)')
  const { renewals, estimateCents, gap } = credit
  const shown = columns(renewals, gap, huge ? 8 : narrow ? 3 : 5)
  const last = shown.at(-1)?.renewal

  const say = (): { verdict: string; detail?: string; text: string } => {
    if (renewals.length === 0)
      return estimateCents !== null && estimateCents < 0
        ? { verdict: t('credit.ranOutTitle'), text: t('credit.ranOut') }
        : { verdict: t('credit.noCostsTitle'), text: t('credit.noCosts') }
    if (estimateCents === null) return { verdict: t('credit.noBalanceTitle'), text: t('credit.noBalanceText') }
    if (problem) {
      const parts = [t('credit.addBefore', { amount: problem.amount })]
      if (last?.afterCents != null && -last.afterCents > (gap?.missingCents ?? 0))
        parts.push(t('credit.coversAll', { amount: format.money(-last.afterCents), date: format.date(last.date, true) }))
      return { verdict: problem.verdict, detail: problem.detail, text: parts.join(' ') }
    }
    if (!renewals.some(({ paidFromCredit }) => paidFromCredit))
      return { verdict: t('credit.covered'), text: t('credit.allSeparate') }
    return {
      verdict: t('credit.covered'),
      text: last
        ? t('credit.coveredUntil', { date: format.date(last.date, true), amount: format.money(last.afterCents ?? 0) })
        : ''
    }
  }
  const { verdict, detail, text } = say()

  return (
    <Main focusable>
      <Top title={t('nav.credit')} />
      <Say verdict={verdict} detail={detail} tone={problem?.tone ?? (credit.level === 'red' ? 'down' : 'normal')}>
        {text}
      </Say>
      {shown.length > 0 && <Run shown={shown} />}
    </Main>
  )
}

interface Column {
  renewal: Renewal
  uncovered: boolean
  /** Renewals left out just before this one, for lack of space. */
  skipped: number
}

/** The next renewals that fit. The first one not covered is always there. */
function columns(renewals: readonly Renewal[], gap: { date: string } | null, count: number): Column[] {
  const first = gap
    ? renewals.findIndex(({ paidFromCredit, afterCents }) => paidFromCredit && afterCents !== null && afterCents < 0)
    : -1
  const places = renewals.slice(0, count).map((_, index) => index)
  const skipped = first >= count ? first - count + 1 : 0
  if (skipped > 0) places[places.length - 1] = first
  return places.flatMap((place, index) => {
    const renewal = renewals[place]
    if (!renewal) return []
    return [{ renewal, uncovered: place === first, skipped: index === places.length - 1 ? skipped : 0 }]
  })
}

function Run({ shown }: { shown: readonly Column[] }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { estimateCents, level } = useAppState().credit
  const known = estimateCents !== null
  const amounts = [estimateCents, ...shown.map(({ renewal }) => renewal.afterCents)].map((cents) => cents ?? 0)
  const highest = Math.max(1, ...amounts.map(Math.abs))
  const height = (cents: number): string => `${Math.max(4, (Math.abs(cents) / highest) * 78)}%`
  /** The dashed line starts where the money ends. */
  const edge = (index: number): boolean => (amounts[index] ?? 0) >= 0 && (amounts[index + 1] ?? 0) < 0

  const column = (cents: number | null) =>
    cents !== null && (
      <div className="column" style={cssVariables({ '--height': height(cents) })}>
        <b>{format.money(cents)}</b>
        <i />
      </div>
    )

  return (
    <section aria-labelledby="run-title" className="contents">
      <h2 id="run-title" className="sr-only">
        {t('credit.next')}
      </h2>
      <ol
        className={cn('run', !known && 'plain', level === 'red' && 'urgent')}
        style={cssVariables({ '--days': shown.length + (known ? 1 : 0) })}
      >
        {known && (
          <li className={cn('day', estimateCents < 0 && 'negative', edge(0) && 'edge')}>
            {column(estimateCents)}
            <div className="dot" />
            <div>
              <h3>{t('time.today')}</h3>
              <p>{t('credit.balanceNow')}</p>
            </div>
          </li>
        )}
        {shown.map(({ renewal, uncovered, skipped }, index) => {
          const { costId, projectId, projectName, name, date, costCents, paidFromCredit, afterCents } = renewal
          return (
            <li
              key={`${projectId ?? ''} ${costId} ${date}`}
              data-uncovered={uncovered || undefined}
              className={cn(
                'day',
                afterCents !== null && afterCents < 0 && 'negative',
                known && edge(index + 1) && 'edge',
                uncovered && 'first',
                !paidFromCredit && 'separate'
              )}
            >
              {column(afterCents)}
              <div className="dot" />
              <div>
                <h3>{format.date(date, true)}</h3>
                <p className="what">{projectName ?? t('credit.noProject')}</p>
                <p>{`${name}, ${format.money(costCents)}`}</p>
                {uncovered && <p className="state">{t('credit.notCovered')}</p>}
                {!paidFromCredit && <p className="state">{t('credit.separately')}</p>}
                {skipped > 0 && <p>{t('credit.skipped', { count: skipped })}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
