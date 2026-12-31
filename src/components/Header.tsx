import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Info, Maximize2, Minimize2, Swords, Target, Trophy, Users } from 'lucide-react'
import { CricketLogo } from './CricketLogo'

/**
 * Compact broadcast game HUD header:
 * - Desktop: Crisp top bar with `CHASE IT` + `build by "vihS"[::-1]` credit + nav pills + Fullscreen toggle.
 * - Mobile Portrait: Compact top bar + 3-tab bottom bar (safe-pb).
 * - Mobile Landscape (`max-height: 540px` & `orientation: landscape`):
 *   Collapses into ONE ultra-slim 36px top game HUD bar with logo + icon+short-label pills + Fullscreen toggle;
 *   bottom mobile tab bar is hidden to maximize vertical match real estate.
 */
export function Header() {
  const { pathname } = useLocation()
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null }
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement))
    }
    onFsChange()
    document.addEventListener('fullscreenchange', onFsChange)
    document.addEventListener('webkitfullscreenchange', onFsChange)
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange)
      document.removeEventListener('webkitfullscreenchange', onFsChange)
    }
  }, [])

  const toggleFullscreen = async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null
      webkitExitFullscreen?: () => Promise<void> | void
    }
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void
    }
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen()
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen()
      } else {
        if (el.requestFullscreen) await el.requestFullscreen()
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen()
      }
    } catch {
      // Fullscreen may be blocked by browser policy or unsupported on iOS Safari
    }
  }

  const isPlay = pathname === '/play'
  const isRoom = pathname === '/room'
  const isDual = pathname === '/dual'
  const isPlayers = pathname === '/players' || pathname === '/leaderboards'
  const isAbout = pathname === '/about'

  const hudItems = [
    { to: '/play', label: 'PLAY', icon: Target, active: isPlay },
    { to: '/room', label: 'ROOM', icon: Users, active: isRoom },
    { to: '/dual', label: 'DUAL', icon: Swords, active: isDual },
    { to: '/players', label: 'RECORDS', icon: Trophy, active: isPlayers },
    { to: '/about', label: 'ABOUT', icon: Info, active: isAbout },
  ]

  return (
    <>
      {/* Desktop & Upright Mobile Portrait Top Header */}
      <header className="rc-landscape-hide sticky top-0 z-50 safe-px pt-2 sm:pt-3 pb-1.5 sm:pb-2 pointer-events-none">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Pink Ball Logo + Creator Credit Pill */}
          <div className="flex items-center gap-2 pointer-events-auto">
            <Link
              to="/"
              className="ci-rc-btn flex items-center gap-1.5 sm:gap-2 bg-war-card/95 backdrop-blur-md border border-war-border px-2 sm:px-2.5 py-1 sm:py-1.5 shadow-sm hover:border-gold chamfer-sm"
            >
              <CricketLogo size={22} />
              <span className="font-display text-sm sm:text-base font-extrabold tracking-wide text-text-primary leading-none">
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

          {/* Right Corner: Desktop Broadcast Nav + Fullscreen */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1.5 pointer-events-auto">
            {hudItems.map((item) => {
              const Icon = item.icon
              const isPrimary = item.label === 'PLAY'
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`ci-rc-btn inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-xs font-extrabold uppercase tracking-wider chamfer-sm border shadow-sm ${
                    item.active
                      ? 'bg-gold text-white border-gold'
                      : isPrimary
                        ? 'bg-text-primary hover:bg-gold text-war border-text-primary hover:border-gold'
                        : 'bg-war-card/92 backdrop-blur-md border-war-border text-text-primary hover:border-gold'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="ci-rc-btn inline-flex items-center justify-center h-[30px] w-[30px] bg-war-card/92 backdrop-blur-md border border-war-border text-text-primary hover:border-gold hover:text-gold chamfer-sm shadow-sm"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </nav>

          {/* Compact Mobile Portrait Header Action */}
          <div className="md:hidden flex items-center gap-1.5 pointer-events-auto">
            <Link
              to="/about"
              className="bg-war-card/95 border border-war-border px-2 py-1 font-mono text-[10px] font-bold text-text-primary chamfer-sm shadow-sm"
            >
              "vihS"[::-1]
            </Link>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="ci-rc-btn inline-flex items-center justify-center h-6 w-6 bg-war-card/95 border border-war-border text-text-primary hover:border-gold hover:text-gold chamfer-sm shadow-sm"
            >
              {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Landscape Ultra-Slim Single Top Game HUD Bar (36px) */}
      <header className="rc-landscape-only rc-landscape-hud sticky top-0 z-50 safe-px bg-text-primary/95 backdrop-blur-md border-b border-gold/70 shadow-sm items-center">
        <div className="w-full max-w-7xl mx-auto flex items-center justify-between gap-2 h-full">
          {/* Left: Compact Logo + Wordmark */}
          <Link
            to="/"
            className="flex items-center gap-1.5 shrink-0 pr-1"
            aria-label="Chase It Home"
          >
            <CricketLogo size={18} />
            <span className="font-display text-sm font-black tracking-wider text-war leading-none">
              CHASE <span className="text-gold">IT</span>
            </span>
          </Link>

          {/* Right: Crisp Icon + Short-Label HUD Pills + Fullscreen Toggle */}
          <nav
            aria-label="Landscape game navigation"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0"
          >
            {hudItems.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={`ci-rc-btn inline-flex items-center gap-1 px-2 py-1 text-[10px] font-display font-extrabold uppercase tracking-wider leading-none chamfer-sm border shrink-0 ${
                    item.active
                      ? 'bg-gold text-white border-gold'
                      : 'bg-war-card/10 text-war border-war/20 hover:border-gold hover:text-white'
                  }`}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              )
            })}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="ci-rc-btn inline-flex items-center justify-center h-[24px] w-[24px] shrink-0 bg-war-card/15 text-war border border-war/25 hover:border-gold hover:bg-gold hover:text-white chamfer-sm"
            >
              {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          </nav>
        </div>
      </header>

      {/* Upright Mobile Portrait Bottom Tab Bar — hidden in mobile landscape */}
      <nav
        aria-label="Mobile navigation"
        className="rc-landscape-hide md:hidden fixed bottom-0 inset-x-0 z-50 bg-war-card/96 backdrop-blur-lg border-t border-war-border safe-pb shadow-[0_-4px_16px_rgba(30,25,22,0.08)]"
      >
        <div className="grid grid-cols-3">
          {[
            { to: '/play', label: 'Play', icon: Target, active: isPlay || isRoom || isDual },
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
