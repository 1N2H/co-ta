import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startAnalytics } from './firebase/analytics'
import { startPwa } from './pwa'
import { UpdateToast } from './ui/Pwa'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <UpdateToast />
  </StrictMode>,
)

void startAnalytics()
startPwa()
