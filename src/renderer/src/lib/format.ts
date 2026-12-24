import { useTranslation } from 'react-i18next'

export type Language = 'en' | 'it'
export type TimeUnit = 's' | 'min' | 'h' | 'd'

const minus = '\u2212'

/** The biggest unit that still says something: 90 s, 12 min, 5 h, 3 d. */
export function duration(ms: number): { amount: number; unit: TimeUnit } {
  const seconds = Math.max(0, Math.round(ms / 1000))
  if (seconds < 60) return { amount: seconds, unit: 's' }
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return { amount: minutes, unit: 'min' }
  const hours = Math.floor(minutes / 60)
  return hours < 48 ? { amount: hours, unit: 'h' } : { amount: Math.floor(hours / 24), unit: 'd' }
}

/** Dates and numbers in the way of each language. */
export function formatter(language: Language) {
  // The design writes 1,240 and 3 Mar: American numbers, British dates.
  const [numbers, dates] = language === 'it' ? ['it-IT', 'it-IT'] : ['en-US', 'en-GB']
  const plain = (date: string): Date => new Date(`${date}T12:00:00Z`)
  const day = (date: Date, long: boolean, timeZone?: string): string => {
    const otherYear = Math.abs(date.getTime() - Date.now()) > 300 * 86_400_000
    return new Intl.DateTimeFormat(dates, {
      day: 'numeric',
      month: long ? 'long' : 'short',
      ...(otherYear && { year: 'numeric' }),
      ...(timeZone !== undefined && { timeZone })
    }).format(date)
  }
  const digits = (value: number, decimals = 0): string =>
    new Intl.NumberFormat(numbers, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: 'always'
    }).format(value)

  return {
    time: (date: Date) =>
      new Intl.DateTimeFormat(dates, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date),
    /** A moment, as the day on this PC. */
    day: (date: Date, long = false) => day(date, long),
    /** A calendar date, "2027-03-14". */
    date: (date: string, long = false) => day(plain(date), long, 'UTC'),
    number: (value: number) => digits(value),
    ms: (value: number) => `${digits(value)} ms`,
    percent: (value: number, decimals = 1) => `${digits(value, decimals)}%`,
    money: (cents: number) => {
      const amount = digits(Math.abs(cents) / 100, 2)
      return `${cents < 0 ? minus : ''}${language === 'it' ? `${amount} €` : `€${amount}`}`
    },
    decimal: (value: number) => digits(value, 2),
    /** Of a machine: 96 MB, 8.5 GB. */
    kilobytes: (value: number) => {
      const gigabytes = Math.round((value / 1024 / 1024) * 10) / 10
      if (value < 1024 * 1024) return `${digits(Math.round(value / 1024))} MB`
      return `${digits(gigabytes, Number.isInteger(gigabytes) ? 0 : 1)} GB`
    },
    megabytes: (bytes: number) => `${String(Math.max(1, Math.round(bytes / 1_000_000)))} MB`
  }
}

export function useFormat() {
  const { i18n } = useTranslation()
  return formatter(i18n.language === 'it' ? 'it' : 'en')
}

/** Reads an amount typed by hand, with a comma or a point. Null when it is not one. */
export function parseCents(text: string): number | null {
  const match = /^([-\u2212]?)\s*€?\s*(\d{1,6})(?:[.,](\d{1,2}))?\s*€?$/.exec(text.trim())
  if (!match) return null
  const cents = Number(match[2]) * 100 + Number((match[3] ?? '').padEnd(2, '0'))
  return match[1] ? -cents : cents
}

/** 22 or 8.1 per cent, as whole basis points. */
export function parseBasisPoints(text: string): number | null {
  const cents = parseCents(text.replace('%', ''))
  return cents !== null && cents >= 0 && cents <= 10_000 ? cents : null
}

/** For a field: no thousands, and the decimal mark of the language. */
export function editableCents(cents: number, language: string): string {
  const text = (cents / 100).toFixed(2)
  return language === 'it' ? text.replace('.', ',') : text
}
