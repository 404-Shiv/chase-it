import { Link, useLocation } from 'react-router-dom'
import { Target, Users, Trophy, Database, Info, BarChart3 } from 'lucide-react'

const LINKS = [
  { to: '/', label: 'Play', icon: Target },
  { to: '/room', label: '10-Team Room', icon: Users },
  { to: '/leaderboards', label: 'Top 10/20', icon: Trophy },
  { to: '/players', label: 'Players', icon: Database },
  { to: '/about', label: 'About', icon: Info },
]

export function Header() {
  const { pathname } = useLocation()

  return (
    <header className="sticky top-0 z-50 bg-war/92 backdrop-blur-md border-b border-war-border">
      <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group shrink-0">
          <span className="flex h-9 w-9 items-center justify-center bg-turf text-war chamfer-sm transition-transform group-hover:scale-105">
            <BarChart3 className="h-5 w-5 stroke-[2.5]" />
          </span>
          <div className="leading-none">
            <p className="font-display text-lg font-bold tracking-wide text-text-primary">
              CHASE <span className="text-turf">IT</span>
            </p>
            <p className="text-[10px] font-display uppercase tracking-[0.2em] text-gold">
              India · 2006–Present
            </p>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
          {LINKS.map((l) => {
            const Icon = l.icon
            const active = pathname === l.to || (l.to !== '/' && pathname.startsWith(l.to))
            return (
              <Link
                key={l.to}
                to={l.to}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-display font-bold uppercase tracking-wider transition-colors chamfer-sm shrink-0 ${
                  active
                    ? 'bg-turf text-war'
                    : 'bg-war-card border border-war-border text-text-muted hover:text-text-primary hover:border-turf/60'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{l.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
