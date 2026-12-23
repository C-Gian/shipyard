import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { withVat } from '../../../shared/credit'
import { daysBetween, localDate } from '../../../shared/plainDate'
import { ErrorText, Main, PageTitle, Side } from '@/components/layout'
import { Button } from '@/components/ui/button'
import { Choice, Field, Input } from '@/components/ui/fields'
import { LinkButton } from '@/components/ui/link-button'
import { editableCents, parseBasisPoints, parseCents, useFormat } from '@/lib/format'
import { useAction, useEscape, useNow, useSize } from '@/lib/hooks'
import { useAppState } from '@/lib/state'
import { unbroken } from '@/lib/text'
import { cn } from '@/lib/utils'

const padding = 'pr-3.5 pl-5 medium:pr-5 medium:pl-6 large:px-9'

export function Credit() {
  const { t } = useTranslation()
  return (
    <>
      <Side label={t('nav.credit')} className="scroll-y">
        <Balance />
        <div className="flex-1" />
        <Monthly />
      </Side>
      <Renewals />
    </>
  )
}

function Balance() {
  const { t } = useTranslation()
  const format = useFormat()
  const { credit, servers } = useAppState()
  const [form, setForm] = useState<'top-up' | 'correct' | null>(null)
  const { estimateCents, gap, renewals, balanceDate } = credit
  const last = renewals.at(-1)

  let text = null
  if (estimateCents === null) text = t('credit.noBalanceText')
  else if (gap && renewals.some(({ afterCents }) => afterCents !== null && afterCents < 0)) {
    const parts = [
      t('credit.topUp', {
        amount: format.money(gap.missingCents),
        date: format.date(gap.date, true),
        server: unbroken(gap.name)
      })
    ]
    if (last?.afterCents != null && last.afterCents < 0 && last.date !== gap.date)
      parts.push(t('credit.topUpCover', { amount: format.money(-last.afterCents), date: format.date(last.date, true) }))
    if (estimateCents < 0) parts.unshift(t('credit.ranOut'))
    text = parts.join(' ')
  } else if (last?.afterCents != null)
    text = t('credit.covers', { date: format.date(last.date, true), amount: format.money(last.afterCents) })
  else if (servers.length === 0) text = t('credit.noServers')

  return (
    <div className={cn('flex flex-none flex-col gap-3 pt-3.5 pb-5', padding)}>
      <h2 className="text-dim">{t('credit.estimated')}</h2>
      {estimateCents === null ? (
        <strong className="text-[40px]/[46px] font-light tracking-[-0.05em]">{t('credit.noBalance')}</strong>
      ) : (
        <strong
          className={cn(
            'text-[60px]/[58px] font-light tracking-[-0.065em] whitespace-nowrap medium:text-[76px]/[72px]',
            credit.level === 'red' && 'text-down',
            credit.level === 'amber' && 'text-slow'
          )}
        >
          {format.money(estimateCents)}
        </strong>
      )}
      {text !== null && <p className="text-pretty text-text">{text}</p>}
      {balanceDate !== null && (
        <p className="text-[15px]/[21px] text-dim">{t('credit.since', { date: format.date(balanceDate, true) })}</p>
      )}
      {form ? (
        <AmountForm
          kind={form}
          onClose={() => {
            setForm(null)
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {estimateCents !== null && (
            <Button
              primary
              onClick={() => {
                setForm('top-up')
              }}
            >
              {t('credit.toppedUp')}
            </Button>
          )}
          <Button
            primary={estimateCents === null}
            onClick={() => {
              setForm('correct')
            }}
          >
            {t(estimateCents === null ? 'credit.enterBalance' : 'credit.correct')}
          </Button>
        </div>
      )}
    </div>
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
      className="flex flex-col gap-2.5"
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
            className="tabular-nums"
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
        <Button primary type="submit" disabled={busy}>
          {t(kind === 'top-up' ? 'credit.addToBalance' : 'credit.saveBalance')}
        </Button>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

function Monthly() {
  const { t } = useTranslation()
  const format = useFormat()
  const { servers, billing, credit } = useAppState()
  const [editing, setEditing] = useState(false)
  const { included, rateBasisPoints } = billing.vat
  const rate = format.percent(rateBasisPoints / 100, rateBasisPoints % 100 === 0 ? 0 : 1)

  return (
    <div className={cn('flex-none border-t border-line py-4', padding)}>
      <dl>
        <div className="flex justify-between gap-4 py-1 text-[18px]">
          <dt>{t('credit.monthly')}</dt>
          <dd className="tabular-nums">{format.money(credit.monthlyCents)}</dd>
        </div>
        {servers.map((server) => (
          <div key={server.id} className="flex justify-between gap-4 py-1">
            <dt className="min-w-0 truncate text-dim">{server.name}</dt>
            <dd className="tabular-nums">
              {format.money(
                Math.round(
                  withVat(server.renewal.costCents, billing.vat) / (server.renewal.frequency === 'yearly' ? 12 : 1)
                )
              )}
            </dd>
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
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 text-[15px]">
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
    </div>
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
      className="mt-3 flex flex-col gap-3"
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
              className="tabular-nums"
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
        <Button primary type="submit" disabled={busy}>
          {t('common.save')}
        </Button>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
      </div>
    </form>
  )
}

function Renewals() {
  const { t } = useTranslation()
  const format = useFormat()
  const { credit, servers } = useAppState()
  const { renewals, gap, estimateCents } = credit
  const isGap = (index: number): boolean =>
    gap !== null && index === renewals.findIndex(({ afterCents }) => afterCents !== null && afterCents < 0)
  const cell = 'h-10.5 border-t border-line pr-4'
  const number = 'pr-0 text-right whitespace-nowrap tabular-nums'

  return (
    <Main wide focusable>
      <PageTitle title={t('credit.next')} detail={t('credit.nextDetail')} />
      {renewals.length === 0 ? (
        <p className="mt-5 text-dim">{servers.length === 0 && t('credit.noServers')}</p>
      ) : (
        <>
          {estimateCents !== null && <Steps />}
          <table className={cn('w-full border-collapse text-left', estimateCents === null && 'mt-5')}>
            <thead className="text-[15px] text-dim">
              <tr>
                <th className="h-8 pr-4 font-normal">{t('credit.date')}</th>
                <th className="h-8 pr-4 font-normal">{t('credit.renewal')}</th>
                <th className="h-8 text-right font-normal">{t('credit.costColumn')}</th>
                <th className="h-8 pl-4 text-right font-normal">{t('credit.after')}</th>
              </tr>
            </thead>
            <tbody>
              {renewals.map((renewal, index) => (
                <tr key={`${renewal.serverId}-${renewal.date}`} className={cn(isGap(index) && 'text-slow')}>
                  <td className={cn(cell, 'w-28 whitespace-nowrap')}>{format.date(renewal.date)}</td>
                  <td className={cn(cell, 'wrap-anywhere')}>
                    {isGap(index) ? `${renewal.name}, ${t('credit.notCovered')}` : renewal.name}
                  </td>
                  <td className={cn(cell, number)}>{format.money(renewal.costCents)}</td>
                  <td className={cn(cell, number, 'pl-4')}>
                    {renewal.afterCents === null ? '–' : format.money(renewal.afterCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Main>
  )
}

/** The balance going down step by step, renewal after renewal. */
function Steps() {
  const { t } = useTranslation()
  const format = useFormat()
  const now = useNow(60_000)
  const { credit } = useAppState()
  const box = useRef<HTMLDivElement>(null)
  const { width, height } = useSize(box)
  const start = credit.estimateCents ?? 0
  const today = localDate(new Date(now))

  // Renewals of the same day are one step: labels would cover each other.
  const steps = new Map<string, number>()
  for (const { date, afterCents } of credit.renewals) steps.set(date, afterCents ?? 0)
  const points = [...steps].map(([date, after]) => ({ date, after, day: daysBetween(today, date) }))
  const lastDay = Math.max(1, points.at(-1)?.day ?? 1)
  const horizon = (lastDay * 64) / 60

  const high = Math.max(start, 100) * 1.1
  const x = (day: number): number => (day / horizon) * width
  /** In a narrow chart the last amount goes under its point, where there is more space. */
  const crowded = (index: number): boolean => {
    const day = points[index]?.day ?? 0
    return day > horizon * 0.84 && x(day) - x(points[index - 1]?.day ?? 0) < 140
  }
  const lowest = Math.min(0, points.at(-1)?.after ?? 0)
  // Then it needs some room above the dates.
  const low = crowded(points.length - 1) ? lowest - (high - lowest) * 0.2 : lowest * 1.05
  const y = (cents: number): number => ((high - cents) / (high - low || 1)) * height
  const line = `M0 ${y(start)}${points.map(({ day, after }) => `H${x(day)}V${y(after)}`).join('')}H${width}`
  const first = points.findIndex(({ after }) => after < 0)
  const uncovered = points.slice(first)
  const area =
    first < 0
      ? null
      : `M${x(uncovered[0]?.day ?? 0)} ${y(0)}${uncovered.map(({ day, after }) => `H${x(day)}V${y(after)}`).join('')}H${width}V${y(0)}z`

  /** Labels too close to the one before are left to the table. */
  const room = (index: number): boolean => {
    const previous = points[index - 1]
    const point = points[index]
    return !previous || !point || x(point.day) - x(previous.day) > 58
  }

  return (
    <div
      ref={box}
      role="img"
      aria-label={t('credit.chartLabel')}
      className="relative my-8.5 h-[clamp(170px,calc(100vh-512px),440px)] flex-none wide:h-[clamp(300px,calc(100vh-620px),760px)]"
    >
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true" className="draw-line block overflow-visible">
            {area !== null && <path d={area} className="fill-slow" fillOpacity=".12" />}
            <path d={`M0 ${y(0)}H${width}`} className="stroke-control" />
            <path d={line} className="fill-none stroke-trace" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          {points.map(({ date, day, after }, index) => {
            const bad = index === first
            const end = day > horizon * 0.84
            return (
              <div key={date} aria-hidden="true" className="whitespace-nowrap tabular-nums">
                <span className="absolute" style={{ left: x(day), top: y(after) }}>
                  <i
                    className={cn(
                      'absolute rounded-full',
                      bad ? '-top-1.5 -left-1.5 size-3 bg-slow' : '-top-[4.5px] -left-[4.5px] size-2.25 bg-ink'
                    )}
                  />
                  <span className={cn(
                      'absolute text-[15px]/[20px]',
                      end ? 'right-2.5' : 'left-2.5',
                      crowded(index) ? 'top-1' : '-top-6.25',
                      bad && 'text-slow'
                    )}>
                    {format.money(after)}
                  </span>
                </span>
                {room(index) && (
                  <span
                    className="absolute -bottom-7 -translate-x-1/2 text-[14px]/[20px] text-dim"
                    style={{ left: x(day) }}
                  >
                    {format.date(date)}
                  </span>
                )}
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}
