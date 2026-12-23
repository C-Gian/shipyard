import i18next, { type PostProcessorModule } from 'i18next'
import { initReactI18next } from 'react-i18next'
import { elideDates } from './elision'
import en from './en.json'
import it from './it.json'

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof en }
  }
}

const dates: PostProcessorModule = {
  type: 'postProcessor',
  name: 'dates',
  process: (text: string) => (i18next.language === 'it' ? elideDates(text) : text)
}

void i18next.use(initReactI18next).use(dates).init({
  resources: { en: { translation: en }, it: { translation: it } },
  lng: 'en',
  fallbackLng: 'en',
  postProcess: 'dates',
  // React already escapes text.
  interpolation: { escapeValue: false }
})

export default i18next
