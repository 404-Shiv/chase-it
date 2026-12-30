import { Link, useLocation } from 'react-router-dom'
import { Target, Users, Trophy, Database, Info } from 'lucide-react'
import { CricketLogo } from './CricketLogo'

const LINKS = [
  { to: '/', label: 'Play', shortLabel: 'Play', icon: Target },
  { to: '/room', label: '10-Team Room', shortLabel: 'Room', icon: Users },
  { to: '/leaderboards', label: 'Top 10/20', shortLabel: 'Ranks', icon: Trophy },
  { to: '/players', label: 'Players', shortLabel: 'Players', icon: Database },
  { to: '/about', label: 'About', shortLabel: 'About', icon: Info },
]

export function Header() {
  const { pathname } = useLocation()

  return (
    <>
      <header className="sticky top-0 z-50 bg-war/95 backdrop-blur-md border-b border-war-border shadow-lg">
        {/* Boundary Rope Accent Line */}
        <div className="cricket-rope-bar rounded-none h-[3px]" />

        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 group shrink-0">
            <CricketLogo
              size={40}
              className="transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3 drop-shadow"
            />
            <div className="leading-none">
              <p className="font-display text-2xl font-extrabold tracking-wide text-text-primary leading-none">
                CHASE <span className="text-turf">IT</span>
              </p>
              <p className="text-[10px] font-display font-bold uppercase tracking-[0.22em] text-gold mt-0.5 flex items-center gap-1.5">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-cherry animate-pulse" />
                Live Cricket · 2006–Now
              </p>
            </div>
          </Link>

          {/* Desktop Broadcast Nav */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1.5">
            {LINKS.map((l) => {
              const Icon = l.icon
              const active = pathname === l.to || (l.to !== '/' && pathname.startsWith(l.to))
              return (
                <Link
                  key={l.to}
                  to={l.to}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-display font-bold uppercase tracking-wider transition-all rounded-lg border ${
                    active
                      ? 'bg-turf text-war border-turf shadow-[0_0_16px_rgba(34,197,94,0.3)]'
                      : 'bg-war-card/90 border-war-border text-text-muted hover:text-text-primary hover:border-gold/70'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{l.label}</span>
                </Link>
              )
            })}
          </nav>

          {/* Mobile Match Badge */}
          <div className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-turf-soft border border-turf/40 text-[10px] font-display font-bold uppercase tracking-widest text-turf-bright">
            <span className="h-1.5 w-1.5 rounded-full bg-cherry animate-pulse" />
            On Air
          </div>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (Thumb-Friendly Native Cricket App Navigation) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-war/96 backdrop-blur-lg border-t border-war-border safe-pb shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
      >
        <div className="grid grid-cols-5">
          {LINKS.map((l) => {
            const Icon = l.icon
            const active = pathname === l.to || (l.to !== '/' && pathname.startsWith(l.to))
            return (
              <Link
                key={l.to}
                to={l.to}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-display font-bold uppercase tracking-wider transition-colors ${
                  active ? 'text-gold' : 'text-text-muted'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-3 h-[3px] rounded-b-full bg-gold shadow-[0_0_10px_rgba(245,185,53,0.75)]" />
                )}
                <Icon className={`h-4 w-4 ${active ? 'text-gold scale-110' : ''} transition-transform`} />
                <span>{l.shortLabel}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
