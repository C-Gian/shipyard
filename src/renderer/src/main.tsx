import './styles/index.css'
import i18n from './i18n'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect } from './lib/state'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root')
await connect(({ preferences: { language } }) => {
  if (i18n.language === language) return
  document.documentElement.lang = language
  void i18n.changeLanguage(language)
})
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
