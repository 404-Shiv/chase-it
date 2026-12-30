import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { Header } from './components/Header'
import { CricketLogo } from './components/CricketLogo'
import { CricketFieldBg } from './components/CricketFieldBg'
import { HomePage } from './pages/HomePage'
import { RoomPage } from './pages/RoomPage'
import { PlayersPage } from './pages/PlayersPage'
import { AboutPage } from './pages/AboutPage'

export function App() {
  return (
    <BrowserRouter>
      {/* Daylight Animated Low-Poly Stadium with Crowd & Live Cricket Match (ZERO BLUE!) */}
      <CricketFieldBg />
      <div className="min-h-screen flex flex-col bg-transparent text-text-primary pb-16 md:pb-0">
        <Header />
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/room" element={<RoomPage />} />
            <Route path="/players" element={<PlayersPage />} />
            <Route path="/leaderboards" element={<PlayersPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </div>
        <footer className="cricket-seam-top bg-war/85 backdrop-blur-md py-4 px-4">
          <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-text-muted">
            <div className="flex items-center gap-2 text-center sm:text-left">
              <CricketLogo size={20} />
              <p>Chase It · T20 / ODI / 5-Day Test / IPL · Round-Robin Tournaments.</p>
            </div>
            <Link to="/about" className="font-mono font-bold text-gold hover:text-gold-bright transition-colors shrink-0">
              build by "vihS"[::-1]
            </Link>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
