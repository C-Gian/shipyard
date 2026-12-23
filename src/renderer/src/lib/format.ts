import { useTranslation } from 'react-i18next'

export type Language = 'en' | 'it'

const locales: Record<Language, string> = { en: 'en-GB', it: 'it-IT' }

/** Dates and numbers in the way of each language. */
export function formatter(language: Language) {
  const locale = locales[language]
  return {
    time: (date: Date) =>
      new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date),
    megabytes: (bytes: number) => `${String(Math.max(1, Math.round(bytes / 1_000_000)))} MB`
  }
}

export function useFormat() {
  const { i18n } = useTranslation()
  return formatter(i18n.language === 'it' ? 'it' : 'en')
}
