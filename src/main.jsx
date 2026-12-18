import React from 'react'
import ReactDOM from 'react-dom/client'
import './features/feedback/beta-feedback.js'
import './features/gifts/renderer/gift-engine.js'
import './features/live/host-live-v2-resume.js'
import { prepareFameverseBeforeMount } from './services/app/pwaUpdate.js'
import App from './App.jsx'
import GifterBadgeGallery from './components/profile/GifterBadgeGallery.jsx'
import WebStore from './components/web/WebStore.jsx'
import './styles/base/global.css'
import './styles/gifts/base.css'
import './styles/live/core.css'
import './styles/live/sheets.css'
import './styles/base/foundation.css'
import './styles/base/viewport-lock.css'
import './styles/legacy/nonlive-preserved.css'
import './styles/live/polish.css'
import './styles/feedback/beta-feedback.css'
import './styles/gifts/ui.css'
import './styles/gifts/resilience.css'
import './styles/base/fam1.css'
import './styles/home/fam1.css'
import './styles/live/fam1-shell.css'
import './styles/live/fam1-chat.css'
import './styles/discover/fam1.css'
import './styles/profile/follows.css'
import './styles/base/fam1-v2.css'
import './styles/home/fam1-v2.css'
import './styles/discover/fam1-v2.css'
import './styles/live/fam1-v2.css'
import './styles/live/prelive-setup.css'
import './styles/live/end-live-summary.css'
import './styles/live/viewer-live.css'
import './styles/live/viewer-live-effects.css'
import './styles/profile/fam1-v2.css'
import './styles/profile/gifter-badges.css'
import './styles/profile/algorithm-diagnostics.css'
import './styles/live/profile-sheet.css'
import './styles/profile/gifter-gallery-mobile-lock.css'
import './styles/live/live-layout-v1-refinement.css'
import './styles/live/live-contract.css'
import './styles/live/cohost.css'
import './styles/live/host-live-v2.css'
import './styles/live/host-live-v2-cohost.css'
import './styles/live/host-live-v2-video-lock.css'

function isInstalledFameverseApp() {
  const standaloneDisplay = window.matchMedia?.('(display-mode: standalone)').matches
  const iosStandalone = window.navigator.standalone === true
  return Boolean(standaloneDisplay || iosStandalone)
}

async function bootFameverse() {
  const canMount = await prepareFameverseBeforeMount()
  if (!canMount) return

  const params = new URLSearchParams(window.location.search)
  const RootComponent = params.get('badge-gallery') === '1'
    ? GifterBadgeGallery
    : isInstalledFameverseApp() && !['/settings','/coins'].includes(window.location.pathname) ? App : WebStore

  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <RootComponent />
    </React.StrictMode>
  )
}

void bootFameverse()
