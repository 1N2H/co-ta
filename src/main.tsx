import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startAnalytics } from './firebase/analytics'
import { startCrashReports } from './crash'
import { startPwa } from './pwa'
import { refreshAi } from './ui/aiProfile'
import { UpdateToast } from './ui/Pwa'
import { ErrorBoundary } from './ui/ErrorBoundary'

startCrashReports()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <UpdateToast />
  </StrictMode>,
)

void startAnalytics()
setTimeout(() => void refreshAi(), 3000) // after the page is up
startPwa()
