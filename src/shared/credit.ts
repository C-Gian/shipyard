import type { Billing, Cost, OldServer, Project, Vat } from './model'
import { addMonths, daysBetween, type PlainDate } from './plainDate'

/** Days before the first renewal that is not covered. */
export const warningDays = { amber: 30, red: 7 } as const
const horizonMonths = 24
const shownRenewals = 8

type Schedule = Pick<Cost, 'date' | 'frequency'>

/** A cost, with the project that it belongs to. Null for an old server still to be assigned. */
export interface OwnedCost {
  project: Pick<Project, 'id' | 'name'> | null
  cost: Cost
}

export interface Renewal {
  costId: string
  projectId: string | null
  projectName: string | null
  name: string
  date: PlainDate
  /** What is really paid, with VAT. */
  costCents: number
  paidFromCredit: boolean
  /** The estimated balance once this renewal is paid. Null without a balance. */
  afterCents: number | null
}

export interface MonthlyCost {
  /** Null for old servers still to be assigned. */
  projectId: string | null
  projectName: string | null
  cents: number
}

export interface CreditView {
  /** Null until a balance is entered. */
  estimateCents: number | null
  balanceDate: PlainDate | null
  /** The next renewals of every cost, in order: at least up to the one that is not covered. */
  renewals: Renewal[]
  /** The first renewal that the balance does not cover, in the next two years. */
  gap: (Pick<Renewal, 'projectId' | 'projectName' | 'name' | 'costCents' | 'date'> & { daysLeft: number; missingCents: number }) | null
  level: 'ok' | 'amber' | 'red'
  /** Every cost, also those paid separately. */
  monthlyCents: number
  /** The same, project by project: the most expensive first. */
  monthly: MonthlyCost[]
}

/** What is really paid. VAT is added and rounded on each single renewal. */
export function withVat(costCents: number, vat: Vat): number {
  if (vat.included) return costCents
  return costCents + Math.floor((costCents * vat.rateBasisPoints + 5000) / 10_000)
}

/** Every date of a renewal after `after` and up to `until`, counted from its first date. */
export function renewalDates({ date: first, frequency }: Schedule, after: PlainDate, until: PlainDate): PlainDate[] {
  const step = frequency === 'yearly' ? 12 : 1
  const dates: PlainDate[] = []
  for (let n = 0; ; n++) {
    const date = addMonths(first, n * step)
    if (date > until) return dates
    if (date > after) dates.push(date)
  }
}

/** The first renewal from today on. */
export function nextRenewal({ date: first, frequency }: Schedule, today: PlainDate): PlainDate {
  const step = frequency === 'yearly' ? 12 : 1
  for (let n = 0; ; n++) {
    const date = addMonths(first, n * step)
    if (date >= today) return date
  }
}

/** One month of a cost: a twelfth of a yearly one. */
export function monthlyCents(cost: Pick<Cost, 'costCents' | 'frequency'>, vat: Vat): number {
  const paid = withVat(cost.costCents, vat)
  return cost.frequency === 'yearly' ? Math.round(paid / 12) : paid
}

/** An old server, seen as the cost that it becomes. */
export function costOfServer(server: OldServer): Cost {
  const { costCents, date, frequency } = server.renewal
  return { id: `server-${server.id}`, name: server.name, costCents, frequency, date, paidFromCredit: true }
}

/** Every cost that is paid: those of projects, and of old servers without one. */
export function ownedCosts(
  projects: readonly Pick<Project, 'id' | 'name' | 'costs'>[],
  unassigned: readonly OldServer[] = []
): OwnedCost[] {
  return [
    ...projects.flatMap(({ id, name, costs }) => costs.map((cost) => ({ project: { id, name }, cost }))),
    ...unassigned.map((server) => ({ project: null, cost: costOfServer(server) }))
  ]
}

type Payment = Omit<Renewal, 'afterCents'>

function paymentsBetween(costs: readonly OwnedCost[], vat: Vat, after: PlainDate, until: PlainDate): Payment[] {
  return costs
    .flatMap(({ project, cost }) =>
      renewalDates(cost, after, until).map((date) => ({
        costId: cost.id,
        projectId: project?.id ?? null,
        projectName: project?.name ?? null,
        name: cost.name,
        date,
        costCents: withVat(cost.costCents, vat),
        paidFromCredit: cost.paidFromCredit
      }))
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.projectName ?? '').localeCompare(b.projectName ?? '') ||
        a.name.localeCompare(b.name)
    )
}

const taken = (payment: Payment): number => (payment.paidFromCredit ? payment.costCents : 0)

/** The balance entered, minus the renewals after its date and up to today. Never saved. */
export function estimateCents(billing: Billing, costs: readonly OwnedCost[], today: PlainDate): number | null {
  if (!billing.balance) return null
  const paid = paymentsBetween(costs, billing.vat, billing.balance.date, today)
  return paid.reduce((left, payment) => left - taken(payment), billing.balance.cents)
}

function monthlyByProject(costs: readonly OwnedCost[], vat: Vat): MonthlyCost[] {
  const totals = new Map<string | null, MonthlyCost>()
  for (const { project, cost } of costs) {
    const key = project?.id ?? null
    const total = totals.get(key) ?? { projectId: key, projectName: project?.name ?? null, cents: 0 }
    total.cents += monthlyCents(cost, vat)
    totals.set(key, total)
  }
  return [...totals.values()].sort(
    (a, b) => b.cents - a.cents || (a.projectName ?? '').localeCompare(b.projectName ?? '')
  )
}

export function creditView(billing: Billing, costs: readonly OwnedCost[], today: PlainDate): CreditView {
  const estimate = estimateCents(billing, costs, today)
  let left = estimate
  const upcoming = paymentsBetween(costs, billing.vat, today, addMonths(today, horizonMonths)).map(
    (payment): Renewal => {
      if (left !== null) left -= taken(payment)
      return { ...payment, afterCents: left }
    }
  )

  // Only what the credit pays can be left unpaid by it.
  const uncovered = upcoming.find(({ paidFromCredit, afterCents }) => paidFromCredit && afterCents !== null && afterCents < 0)
  const gap =
    uncovered && uncovered.afterCents !== null
      ? {
          projectId: uncovered.projectId,
          projectName: uncovered.projectName,
          name: uncovered.name,
          costCents: uncovered.costCents,
          date: uncovered.date,
          daysLeft: daysBetween(today, uncovered.date),
          missingCents: -uncovered.afterCents
        }
      : null

  let level: CreditView['level'] = 'ok'
  // A balance already below zero is urgent, whatever the next date is.
  if ((estimate !== null && estimate < 0) || (gap && gap.daysLeft <= warningDays.red)) level = 'red'
  else if (gap && gap.daysLeft <= warningDays.amber) level = 'amber'

  const monthly = monthlyByProject(costs, billing.vat)
  return {
    estimateCents: estimate,
    balanceDate: billing.balance?.date ?? null,
    renewals: upcoming.slice(0, Math.max(shownRenewals, uncovered ? upcoming.indexOf(uncovered) + 1 : 0)),
    gap,
    level,
    monthlyCents: monthly.reduce((sum, { cents }) => sum + cents, 0),
    monthly
  }
}

/** "I topped up": the amount goes on top of today's estimate, which gets today's date. */
export function toppedUp(
  billing: Billing,
  costs: readonly OwnedCost[],
  amountCents: number,
  today: PlainDate
): Billing {
  const cents = (estimateCents(billing, costs, today) ?? 0) + amountCents
  return { ...billing, balance: { cents, date: today } }
}

/** "Correct balance": the estimate restarts from this number. */
export function corrected(billing: Billing, balanceCents: number, today: PlainDate): Billing {
  return { ...billing, balance: { cents: balanceCents, date: today } }
}
