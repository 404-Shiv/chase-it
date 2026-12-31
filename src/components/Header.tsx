import { Link, useLocation } from 'react-router-dom'
import { Target, Trophy, Info } from 'lucide-react'
import { CricketLogo } from './CricketLogo'

/**
 * Minimal daylight header matching the reference layout:
 * Left: Pink Leather Ball emblem + `build by "vihS"[::-1]` pill
 * Right corner: ONLY `Players Record`, `About`, and `Play`!
 */
export function Header() {
  const { pathname } = useLocation()
  const isPlay = pathname === '/play' || pathname === '/room'
  const isPlayers = pathname === '/players' || pathname === '/leaderboards'
  const isAbout = pathname === '/about'

  return (
    <>
      <header className="sticky top-0 z-50 px-2.5 sm:px-6 pt-2 sm:pt-3 pb-1.5 sm:pb-2 pointer-events-none">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Pink Ball Logo + Creator Credit Pill */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <Link
              to="/"
              className="flex items-center gap-1.5 sm:gap-2 bg-war-card/95 backdrop-blur-md border border-war-border px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-sm hover:border-gold transition-colors chamfer-sm"
            >
              <CricketLogo size={22} />
              <span className="font-display text-sm sm:text-base font-extrabold tracking-wide text-text-primary">
                CHASE <span className="text-gold">IT</span>
              </span>
            </Link>
            <Link
              to="/about"
              className="hidden sm:inline-flex items-center bg-war-card/92 backdrop-blur-md border border-war-border px-3 py-1.5 font-mono text-[11px] font-bold text-text-primary hover:border-gold transition-colors chamfer-sm shadow-sm"
            >
              build by "vihS"[::-1]
            </Link>
          </div>

          {/* Right Corner: ONLY Players Record, About & Play */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-2 pointer-events-auto">
            <Link
              to="/players"
              className={`px-4 py-2 text-xs font-display font-bold uppercase tracking-wider transition-colors chamfer-sm border ${
                isPlayers
                  ? 'bg-gold text-white border-gold'
                  : 'bg-war-card/92 backdrop-blur-md border-war-border text-text-primary hover:border-gold'
              }`}
            >
              Players Record
            </Link>
            <Link
              to="/about"
              className={`px-4 py-2 text-xs font-display font-bold uppercase tracking-wider transition-colors chamfer-sm border ${
                isAbout
                  ? 'bg-gold text-white border-gold'
                  : 'bg-war-card/92 backdrop-blur-md border-war-border text-text-primary hover:border-gold'
              }`}
            >
              About
            </Link>
            <Link
              to="/play"
              className={`px-5 py-2 font-display text-xs font-bold uppercase tracking-wider transition-colors chamfer-sm shadow-md ${
                isPlay
                  ? 'bg-gold text-white'
                  : 'bg-text-primary hover:bg-gold text-war'
              }`}
            >
              Play
            </Link>
          </nav>

          {/* Compact Mobile Header Action */}
          <Link
            to="/about"
            className="md:hidden pointer-events-auto bg-war-card/95 border border-war-border px-2 py-1 font-mono text-[10px] font-bold text-text-primary chamfer-sm shadow-sm"
          >
            "vihS"[::-1]
          </Link>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar — ONLY 3 crisp actions matching desktop */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-war-card/96 backdrop-blur-lg border-t border-war-border safe-pb shadow-[0_-4px_16px_rgba(30,25,22,0.08)]"
      >
        <div className="grid grid-cols-3">
          {[
            { to: '/play', label: 'Play', icon: Target, active: isPlay },
            { to: '/players', label: 'Records', icon: Trophy, active: isPlayers },
            { to: '/about', label: 'About', icon: Info, active: isAbout },
          ].map((l) => {
            const Icon = l.icon
            return (
              <Link
                key={l.label}
                to={l.to}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-display font-bold uppercase tracking-wider transition-colors ${
                  l.active ? 'text-gold' : 'text-text-muted'
                }`}
              >
                {l.active && (
                  <span className="absolute top-0 inset-x-8 h-[2.5px] rounded-b-full bg-gold" />
                )}
                <Icon className="h-4 w-4" />
                <span>{l.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
