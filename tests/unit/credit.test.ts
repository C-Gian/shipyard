import { describe, expect, it } from 'vitest'
import { corrected, creditView, estimateCents, renewalDates, toppedUp, withVat } from '../../src/shared/credit'
import { emptyBilling, type Billing, type Frequency, type Server } from '../../src/shared/model'
import { addMonths, daysBetween, localDate } from '../../src/shared/plainDate'

const included = { included: true, rateBasisPoints: 2200 }
const excluded = { included: false, rateBasisPoints: 2200 }

function server(name: string, costCents: number, date: string, frequency: Frequency = 'monthly'): Server {
  return {
    schemaVersion: 1,
    id: name,
    name,
    provider: 'Example Hosting',
    panelUrl: null,
    renewal: { costCents, date, frequency }
  }
}
const billing = (cents: number, date: string, vat = included): Billing => ({
  ...emptyBilling,
  balance: { cents, date },
  vat
})

// The invented servers of the design.
const alpha = server('vps-alpha', 999, '2027-03-14')
const beta = server('vps-beta', 599, '2027-03-08')

describe('calendar', () => {
  it('remembers the original day after a short month', () => {
    expect([0, 1, 2].map((n) => addMonths('2027-01-29', n))).toEqual(['2027-01-29', '2027-02-28', '2027-03-29'])
    expect([1, 2, 3].map((n) => addMonths('2027-01-31', n))).toEqual(['2027-02-28', '2027-03-31', '2027-04-30'])
  })

  it('knows leap years', () => {
    expect(addMonths('2028-01-29', 1)).toBe('2028-02-29')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect([1, 2, 3, 4].map((n) => addMonths('2028-02-29', n * 12))).toEqual([
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29'
    ])
  })

  it('counts days across the change of summer time', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(localDate(new Date(2027, 2, 3, 23, 59))).toBe('2027-03-03')
  })
})

describe('renewalDates', () => {
  it('lists monthly and yearly dates, without the first limit and with the last', () => {
    const monthly = server('a', 100, '2027-01-31').renewal
    expect(renewalDates(monthly, '2027-01-31', '2027-04-30')).toEqual(['2027-02-28', '2027-03-31', '2027-04-30'])
    const yearly = server('b', 100, '2028-02-29', 'yearly').renewal
    expect(renewalDates(yearly, '2027-01-01', '2030-12-31')).toEqual(['2028-02-29', '2029-02-28', '2030-02-28'])
  })

  it('has nothing before the first date', () => {
    expect(renewalDates(alpha.renewal, '2026-01-01', '2027-03-13')).toEqual([])
  })
})

describe('withVat', () => {
  it('adds and rounds VAT only when prices exclude it', () => {
    expect(withVat(599, included)).toBe(599)
    expect(withVat(599, excluded)).toBe(731) // 599 + 131.78
    expect(withVat(25, { included: false, rateBasisPoints: 1000 })).toBe(28) // 2.5 rounds up
    expect(withVat(1000, { included: false, rateBasisPoints: 810 })).toBe(1081)
    expect(withVat(1000, { included: false, rateBasisPoints: 0 })).toBe(1000)
  })

  it('rounds each renewal, not the total', () => {
    const servers = [server('a', 599, '2027-03-05'), server('b', 599, '2027-03-05')]
    expect(estimateCents(billing(10_000, '2027-03-01', excluded), servers, '2027-04-06')).toBe(10_000 - 4 * 731)
  })
})

describe('estimateCents', () => {
  it('subtracts the renewals after the date of the balance, up to today', () => {
    const entered = billing(5000, '2027-03-08')
    expect(estimateCents(entered, [alpha, beta], '2027-03-13')).toBe(5000) // the one on the 8th is already in
    expect(estimateCents(entered, [alpha, beta], '2027-03-14')).toBe(5000 - 999)
    expect(estimateCents(entered, [alpha, beta], '2027-04-08')).toBe(5000 - 999 - 599)
  })

  it('gives the same result every time: nothing is saved', () => {
    const entered = Object.freeze(billing(5000, '2027-03-01'))
    const first = estimateCents(entered, [alpha], '2027-06-01')
    expect(estimateCents(entered, [alpha], '2027-06-01')).toBe(first)
    expect(entered.balance).toEqual({ cents: 5000, date: '2027-03-01' })
  })

  it('is unknown without a balance', () => {
    expect(estimateCents(emptyBilling, [alpha], '2027-03-01')).toBeNull()
    expect(creditView(emptyBilling, [alpha], '2027-03-01')).toMatchObject({ estimateCents: null, gap: null, level: 'ok' })
  })
})

describe('creditView', () => {
  it('matches the example in the design', () => {
    const view = creditView(billing(978, '2027-03-03'), [alpha, beta], '2027-03-03')
    expect(view.renewals.map((r) => [r.date, r.name, r.afterCents])).toEqual([
      ['2027-03-08', 'vps-beta', 379],
      ['2027-03-14', 'vps-alpha', -620],
      ['2027-04-08', 'vps-beta', -1219],
      ['2027-04-14', 'vps-alpha', -2218],
      ['2027-05-08', 'vps-beta', -2817]
    ])
    expect(view.gap).toEqual({ name: 'vps-alpha', date: '2027-03-14', daysLeft: 11, missingCents: 620 })
    expect(view.monthlyCents).toBe(1598)
  })

  it.each([
    ['2027-02-11', 31, 'ok'],
    ['2027-02-12', 30, 'amber'],
    ['2027-02-27', 15, 'amber'],
    ['2027-02-28', 14, 'red'],
    ['2027-03-13', 1, 'red']
  ])('on %s, %i days before, the level is %s', (today, daysLeft, level) => {
    const view = creditView(billing(100, today), [alpha], today)
    expect(view.gap?.daysLeft).toBe(daysLeft)
    expect(view.level).toBe(level)
  })

  it('puts renewals of the same day in a fixed order, and finds which one is not covered', () => {
    const servers = [server('zeta', 500, '2027-03-10'), server('eta', 500, '2027-03-10')]
    const view = creditView(billing(700, '2027-03-01'), servers, '2027-03-01')
    expect(view.gap).toMatchObject({ name: 'zeta', missingCents: 300 })
    expect(creditView(billing(700, '2027-03-01'), servers.toReversed(), '2027-03-01')).toEqual(view)
  })

  it('covers a renewal that takes the balance to exactly zero', () => {
    const view = creditView(billing(999, '2027-03-01'), [alpha], '2027-03-01')
    expect(view.renewals[0]?.afterCents).toBe(0)
    expect(view.gap?.date).toBe('2027-04-14')
  })

  it('is urgent when the balance is already below zero', () => {
    const view = creditView(billing(500, '2027-03-01'), [alpha], '2027-03-20')
    expect(view.estimateCents).toBe(-499)
    expect(view.gap).toMatchObject({ date: '2027-04-14', missingCents: 1498 })
    expect(view.level).toBe('red')
  })

  it('counts yearly renewals on their date, and a twelfth of them each month', () => {
    const yearly = server('yearly', 1190, '2027-05-02', 'yearly')
    const view = creditView(billing(1000, '2027-03-01'), [yearly], '2027-03-01')
    expect(view.renewals.map((r) => r.date)).toEqual(['2027-05-02', '2028-05-02'])
    expect(view.gap).toMatchObject({ date: '2027-05-02', missingCents: 190 })
    expect(view.monthlyCents).toBe(99)
  })

  it('has nothing to warn about without servers', () => {
    expect(creditView(billing(0, '2027-03-01'), [], '2027-03-01')).toMatchObject({ gap: null, level: 'ok', renewals: [] })
  })
})

describe('changing the balance', () => {
  const entered = billing(2000, '2027-03-01')

  it('a top-up goes on today’s estimate and takes today’s date', () => {
    const after = toppedUp(entered, [alpha, beta], 1000, '2027-03-20')
    expect(after.balance).toEqual({ cents: 2000 - 999 - 599 + 1000, date: '2027-03-20' })
    expect(estimateCents(after, [alpha, beta], '2027-03-20')).toBe(1402)
  })

  it('a top-up on the day of a renewal does not pay it twice', () => {
    const after = toppedUp(entered, [alpha], 1000, '2027-03-14')
    expect(estimateCents(after, [alpha], '2027-03-14')).toBe(2000 - 999 + 1000)
    expect(estimateCents(after, [alpha], '2027-04-14')).toBe(2000 - 999 + 1000 - 999)
  })

  it('the amount suggested is exactly enough', () => {
    const { gap } = creditView(billing(978, '2027-03-03'), [alpha, beta], '2027-03-03')
    const after = toppedUp(billing(978, '2027-03-03'), [alpha, beta], gap?.missingCents ?? 0, '2027-03-03')
    expect(creditView(after, [alpha, beta], '2027-03-03').gap?.date).toBe('2027-04-08')
  })

  it('a correction replaces the estimate', () => {
    expect(corrected(entered, 1234, '2027-03-20').balance).toEqual({ cents: 1234, date: '2027-03-20' })
  })

  it('the first top-up starts from zero', () => {
    expect(toppedUp(emptyBilling, [alpha], 500, '2027-03-20').balance?.cents).toBe(500)
  })
})
