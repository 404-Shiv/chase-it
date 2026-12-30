import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { Header } from './components/Header'
import { CricketLogo } from './components/CricketLogo'
import { CricketFieldBg } from './components/CricketFieldBg'
import { HomePage } from './pages/HomePage'
import { RoomPage } from './pages/RoomPage'
import { LeaderboardsPage } from './pages/LeaderboardsPage'
import { PlayersPage } from './pages/PlayersPage'
import { AboutPage } from './pages/AboutPage'

export function App() {
  return (
    <BrowserRouter>
      {/* Live 2D Simulated Cricket Match running across the entire background */}
      <CricketFieldBg />
      <div className="min-h-screen flex flex-col bg-transparent text-text-primary pb-16 md:pb-0">
        <Header />
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/room" element={<RoomPage />} />
            <Route path="/leaderboards" element={<LeaderboardsPage />} />
            <Route path="/players" element={<PlayersPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </div>
        <footer className="cricket-seam-top bg-war/90 backdrop-blur-md py-6 px-4">
          <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-muted">
            <div className="flex items-center gap-2.5 text-center sm:text-left">
              <CricketLogo size={24} />
              <p>
                Chase It (2006–Present) · T20 / ODI / Test / IPL · 15 IPL Teams (incl. Classic) · Pure 10-Team Round-Robin.
              </p>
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
