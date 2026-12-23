import './styles/index.css'
import './i18n'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { connect } from './lib/state'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root')
await connect()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
