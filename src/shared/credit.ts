import type { Billing, Server, Vat } from './model'
import { addMonths, daysBetween, type PlainDate } from './plainDate'

/** Days before the first renewal that is not covered. */
export const warningDays = { amber: 30, red: 14 } as const
const horizonMonths = 24
const shownRenewals = 5

export interface Renewal {
  serverId: string
  name: string
  date: PlainDate
  costCents: number
  /** The estimated balance once this renewal is paid. Null without a balance. */
  afterCents: number | null
}

export interface CreditView {
  /** Null until a balance is entered. */
  estimateCents: number | null
  balanceDate: PlainDate | null
  /** The next renewals, in order. */
  renewals: Renewal[]
  /** The first renewal that the balance does not cover, in the next two years. */
  gap: { name: string; date: PlainDate; daysLeft: number; missingCents: number } | null
  level: 'ok' | 'amber' | 'red'
  monthlyCents: number
}

/** What is really paid. VAT is added and rounded on each single renewal. */
export function withVat(costCents: number, vat: Vat): number {
  if (vat.included) return costCents
  return costCents + Math.floor((costCents * vat.rateBasisPoints + 5000) / 10_000)
}

/** Every date of a renewal after `after` and up to `until`, counted from its first date. */
export function renewalDates(renewal: Server['renewal'], after: PlainDate, until: PlainDate): PlainDate[] {
  const step = renewal.frequency === 'yearly' ? 12 : 1
  const dates: PlainDate[] = []
  for (let n = 0; ; n++) {
    const date = addMonths(renewal.date, n * step)
    if (date > until) return dates
    if (date > after) dates.push(date)
  }
}

function renewalsBetween(
  servers: readonly Server[],
  vat: Vat,
  after: PlainDate,
  until: PlainDate
): Omit<Renewal, 'afterCents'>[] {
  return servers
    .flatMap((server) =>
      renewalDates(server.renewal, after, until).map((date) => ({
        serverId: server.id,
        name: server.name,
        date,
        costCents: withVat(server.renewal.costCents, vat)
      }))
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name))
}

/** The balance entered, minus the renewals after its date and up to today. Never saved. */
export function estimateCents(billing: Billing, servers: readonly Server[], today: PlainDate): number | null {
  if (!billing.balance) return null
  const paid = renewalsBetween(servers, billing.vat, billing.balance.date, today)
  return paid.reduce((left, renewal) => left - renewal.costCents, billing.balance.cents)
}

export function creditView(billing: Billing, servers: readonly Server[], today: PlainDate): CreditView {
  const estimate = estimateCents(billing, servers, today)
  let left = estimate
  const upcoming = renewalsBetween(servers, billing.vat, today, addMonths(today, horizonMonths)).map((renewal) => {
    if (left !== null) left -= renewal.costCents
    return { ...renewal, afterCents: left }
  })

  const uncovered = upcoming.find((renewal) => renewal.afterCents !== null && renewal.afterCents < 0)
  const gap =
    uncovered && uncovered.afterCents !== null
      ? {
          name: uncovered.name,
          date: uncovered.date,
          daysLeft: daysBetween(today, uncovered.date),
          missingCents: -uncovered.afterCents
        }
      : null

  let level: CreditView['level'] = 'ok'
  // A balance already below zero is urgent, whatever the next date is.
  if ((estimate !== null && estimate < 0) || (gap && gap.daysLeft <= warningDays.red)) level = 'red'
  else if (gap && gap.daysLeft <= warningDays.amber) level = 'amber'

  return {
    estimateCents: estimate,
    balanceDate: billing.balance?.date ?? null,
    renewals: upcoming.slice(0, shownRenewals),
    gap,
    level,
    monthlyCents: servers.reduce((sum, server) => {
      const cost = withVat(server.renewal.costCents, billing.vat)
      return sum + (server.renewal.frequency === 'yearly' ? Math.round(cost / 12) : cost)
    }, 0)
  }
}

/** "I topped up": the amount goes on top of today's estimate, which gets today's date. */
export function toppedUp(
  billing: Billing,
  servers: readonly Server[],
  amountCents: number,
  today: PlainDate
): Billing {
  const cents = (estimateCents(billing, servers, today) ?? 0) + amountCents
  return { ...billing, balance: { cents, date: today } }
}

/** "Correct balance": the estimate restarts from this number. */
export function corrected(billing: Billing, balanceCents: number, today: PlainDate): Billing {
  return { ...billing, balance: { cents: balanceCents, date: today } }
}
