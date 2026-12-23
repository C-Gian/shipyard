/** Calendar dates as "YYYY-MM-DD": no hours, so no time zone can move them. */
export type PlainDate = string

const dayMs = 86_400_000

function toUtc(date: PlainDate): number {
  return Date.parse(`${date}T00:00:00Z`)
}

/** The date on the wall calendar of this PC. */
export function localDate(moment: Date): PlainDate {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${String(moment.getFullYear()).padStart(4, '0')}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`
}

export function daysBetween(from: PlainDate, to: PlainDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / dayMs)
}

export function addDays(date: PlainDate, days: number): PlainDate {
  return new Date(toUtc(date) + days * dayMs).toISOString().slice(0, 10)
}

/** Keeps the original day where it exists: 31 January + 1 is 28 February, + 2 is 31 March. */
export function addMonths(date: PlainDate, months: number): PlainDate {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  const targetYear = Math.floor(index / 12)
  const targetMonth = index - targetYear * 12
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay))).toISOString().slice(0, 10)
}
