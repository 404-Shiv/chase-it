import { useState } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { RotateCw, X } from 'lucide-react'
import { Header } from './components/Header'
import { CricketLogo } from './components/CricketLogo'
import { CricketFieldBg } from './components/CricketFieldBg'
import { LandingPage } from './pages/LandingPage'
import { HomePage } from './pages/HomePage'
import { RoomPage } from './pages/RoomPage'
import { DualPage } from './pages/DualPage'
import { PlayersPage } from './pages/PlayersPage'
import { AboutPage } from './pages/AboutPage'

const ROTATE_HINT_KEY = 'chase_it_rotate_hint_dismissed_v1'

function readRotateDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(ROTATE_HINT_KEY) === '1'
  } catch {
    return false
  }
}

function AppShell() {
  const { pathname } = useLocation()
  const isLanding = pathname === '/'
  const [rotateDismissed, setRotateDismissed] = useState<boolean>(readRotateDismissed)

  const dismissRotateHint = () => {
    setRotateDismissed(true)
    try {
      window.sessionStorage.setItem(ROTATE_HINT_KEY, '1')
    } catch {
      // sessionStorage may be unavailable in restricted contexts
    }
  }

  return (
    <div
      className={`flex flex-col bg-transparent text-text-primary rc-landscape-shell-pb ${
        isLanding
          ? 'h-dvh overflow-hidden pb-14 md:pb-0'
          : 'min-h-dvh pb-16 md:pb-0'
      }`}
    >
      <Header />
      <div className="flex-1 min-h-0 safe-px">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/play" element={<HomePage />} />
          <Route path="/room" element={<RoomPage />} />
          <Route path="/dual" element={<DualPage />} />
          <Route path="/players" element={<PlayersPage />} />
          <Route path="/leaderboards" element={<PlayersPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<LandingPage />} />
        </Routes>
      </div>

      {/* Non-blocking portrait-only prompt for RC Landscape Mode */}
      {!rotateDismissed && (
        <div
          role="status"
          className="hidden portrait:flex md:hidden fixed bottom-[62px] inset-x-0 z-40 justify-center px-3 pointer-events-none"
        >
          <div className="pointer-events-auto inline-flex items-center gap-2 bg-text-primary/95 text-war border border-gold/80 shadow-lg px-3 py-1.5 chamfer-sm max-w-full">
            <RotateCw className="h-3.5 w-3.5 text-gold shrink-0" />
            <span className="font-display text-[11px] font-bold uppercase tracking-wider leading-tight truncate">
              Rotate phone sideways for RC Landscape Mode
            </span>
            <button
              type="button"
              onClick={dismissRotateHint}
              aria-label="Dismiss rotate phone hint"
              className="ml-0.5 p-0.5 text-war/75 hover:text-gold transition-colors shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {!isLanding && (
        <footer className="cricket-seam-top bg-war/85 backdrop-blur-md py-3 rc-landscape-compact px-3 sm:px-4">
          <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-1.5 text-[11px] sm:text-xs text-text-muted">
            <div className="flex items-center gap-2 text-center sm:text-left">
              <CricketLogo size={18} />
              <p>Chase It · T20 / ODI / 5-Day Test / IPL · Round-Robin Tournaments.</p>
            </div>
            <Link to="/about" className="font-mono font-bold text-gold hover:text-gold-bright transition-colors shrink-0">
              build by "vihS"[::-1]
            </Link>
          </div>
        </footer>
      )}
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      {/* Daylight Animated Low-Poly Stadium with Crowd & Live Cricket Match (ZERO BLUE!) */}
      <CricketFieldBg />
      <AppShell />
    </BrowserRouter>
  )
}

export default App
