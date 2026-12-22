import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { startAnalytics } from './firebase/analytics'
import { startPwa } from './pwa'
import { UpdateToast } from './ui/Pwa'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { IconMasks } from './ui/PieceSvg'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <IconMasks />
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    <UpdateToast />
  </StrictMode>,
)

void startAnalytics()
startPwa()
