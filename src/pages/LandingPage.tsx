import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, ChevronRight, Swords, Target, Trophy, Users } from 'lucide-react'
import { ROOM_TEAMS } from '../data/indiaConditions'
import type { MascotMood } from '../data/types'
import { Mascot3D } from '../components/Mascot3D'
import { CricketLogo } from '../components/CricketLogo'

const SECONDARY_MODES = [
  {
    to: '/play',
    title: 'TOURNAMENT',
    sub: 'League & Knockout',
    icon: Trophy,
  },
  {
    to: '/dual',
    title: 'DUAL 1v1',
    sub: 'Head-to-Head Clash',
    icon: Swords,
  },
  {
    to: '/room',
    title: 'ROOM',
    sub: 'Up to 10 Friends',
    icon: Users,
  },
  {
    to: '/players',
    title: 'PLAYER RECORDS',
    sub: 'Career Stats & XI',
    icon: BarChart3,
  },
] as const

/**
 * Zero-scroll RC-style horizontal main menu:
 * - Stadium fills background cleanly
 * - Left: crisp CHASE IT broadcast lockup + compact athletic 3D Mascot (no bobbing)
 * - Right: sharp horizontal game mode action tile grid
 */
export function LandingPage() {
  const [mood, setMood] = useState<MascotMood>('IDLE')
  const [teamIdx, setTeamIdx] = useState(0)
  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return window.innerHeight <= 540 && window.innerWidth > window.innerHeight
  })
  const team = ROOM_TEAMS[teamIdx]

  useEffect(() => {
    const syncViewport = () => {
      setIsShortLandscape(window.innerHeight <= 540 && window.innerWidth > window.innerHeight)
    }
    syncViewport()
    window.addEventListener('resize', syncViewport)
    window.addEventListener('orientationchange', syncViewport)
    return () => {
      window.removeEventListener('resize', syncViewport)
      window.removeEventListener('orientationchange', syncViewport)
    }
  }, [])

  return (
    <main
      id="main"
      className="h-full overflow-hidden flex flex-col justify-center items-center py-1 sm:py-3 rc-landscape-compact"
    >
      <div className="w-full max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-5 lg:gap-7 items-center rc-landscape-grid-2 rc-landscape-tight-gap px-1 sm:px-4">
        {/* Left Side: Broadcast Logo Lockup + Compact Athletic 3D Mascot */}
        <section className="sm:col-span-5 rc-landscape-col-5 flex flex-col items-center sm:items-stretch gap-1.5 sm:gap-2.5 w-full max-w-[330px] sm:max-w-none mx-auto">
          <div className="ci-wipe flex items-center justify-between gap-2 bg-text-primary/92 border border-white/15 border-l-4 border-l-gold px-2.5 py-1.5 sm:px-3.5 sm:py-2 chamfer-sm shadow-lg w-full">
            <div className="flex items-center gap-2 min-w-0">
              <CricketLogo size={isShortLandscape ? 22 : 28} />
              <div className="min-w-0">
                <h1 className="font-display font-black uppercase tracking-[0.06em] leading-none text-white text-xl sm:text-3xl lg:text-4xl select-none">
                  CHASE <span className="text-gold">IT</span>
                </h1>
                <p className="font-display text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-war/80 leading-tight truncate mt-0.5">
                  T20 · ODI · 5-Day Test · IPL
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-sm bg-gold px-1.5 py-0.5 text-[9px] sm:text-[10px] font-display font-black uppercase tracking-wider text-white shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              LIVE
            </span>
          </div>

          {/* 3D Mascot — grounded athletic stance, zero cartoon float */}
          <div className="ci-rise ci-rise-delay-1 w-full">
            <Mascot3D
              name={team.mascotName}
              teamName={`${team.name} · Drag to rotate`}
              archetype={team.mascotType}
              primaryColor={team.primaryColor}
              secondaryColor={team.secondaryColor}
              accentColor={team.accentColor}
              winEmote={team.winEmote}
              loseEmote={team.loseEmote}
              mood={mood}
              height={isShortLandscape ? 136 : 235}
              mobileHeight={165}
              compact={isShortLandscape}
            />
          </div>

          {/* Compact Jersey Switcher & Emote Chips */}
          <div className="ci-rise ci-rise-delay-2 flex flex-wrap items-center justify-center sm:justify-between gap-1 w-full">
            <div className="flex items-center gap-1">
              {([
                { m: 'DANCE', label: 'Victory' },
                { m: 'CRY', label: 'Defeated' },
                { m: 'IDLE', label: 'Ready' },
              ] as const).map((item) => (
                <button
                  key={item.m}
                  type="button"
                  onClick={() => setMood(item.m)}
                  className={`ci-rc-btn px-2 py-1 sm:px-2.5 text-[10px] sm:text-[11px] font-display font-extrabold uppercase tracking-wider chamfer-sm border shadow-sm leading-none ${
                    mood === item.m
                      ? item.m === 'CRY'
                        ? 'bg-text-primary text-white border-text-primary'
                        : 'bg-gold text-white border-gold'
                      : 'bg-war-card/95 text-text-primary border-war-border hover:border-gold'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setTeamIdx((i) => (i + 1) % ROOM_TEAMS.length)}
              className="ci-rc-btn inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 text-[10px] sm:text-[11px] font-display font-extrabold uppercase tracking-wider chamfer-sm border bg-war-card/95 text-text-primary border-war-border hover:border-gold shadow-sm leading-none"
            >
              <span
                className="h-2 w-2 rounded-full border border-text-primary/25 shrink-0"
                style={{ backgroundColor: team.primaryColor }}
              />
              Jersey
            </button>
          </div>
        </section>

        {/* Right Side: RC-Style Horizontal Game Mode Action Tile Grid */}
        <section
          aria-label="Game modes"
          className="sm:col-span-7 rc-landscape-col-7 flex flex-col gap-1.5 sm:gap-2.5 lg:gap-3 w-full max-w-[360px] sm:max-w-none mx-auto"
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="font-display text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-white hero-title-shadow">
              Select Match Mode
            </span>
            <Link
              to="/about"
              className="font-mono text-[10px] sm:text-[11px] font-bold text-white/95 hover:text-gold transition-colors hero-title-shadow"
            >
              build by "vihS"[::-1]
            </Link>
          </div>

          {/* Primary Tile: QUICK MATCH */}
          <Link
            to="/play"
            className={`ci-rc-btn ci-wipe group relative overflow-hidden flex items-center justify-between gap-3 bg-gold hover:bg-turf-bright text-white border-2 border-text-primary chamfer shadow-xl ${
              isShortLandscape ? 'px-3 py-2' : 'px-3.5 py-2.5 sm:px-5 sm:py-4 lg:py-5'
            }`}
          >
            <span className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-gradient-to-l from-white/15 to-transparent" />
            <div className="relative flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div
                className={`flex shrink-0 items-center justify-center bg-text-primary text-white border border-white/25 chamfer-sm shadow-sm ${
                  isShortLandscape ? 'h-8 w-8' : 'h-9 w-9 sm:h-12 sm:w-12'
                }`}
              >
                <Target className={isShortLandscape ? 'h-4 w-4' : 'h-5 w-5 sm:h-6 sm:w-6'} />
              </div>
              <div className="min-w-0">
                <p className="font-display text-[9px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-white/85 leading-none">
                  Instant Kickoff
                </p>
                <p
                  className={`font-display font-black uppercase tracking-wider leading-none mt-0.5 truncate ${
                    isShortLandscape ? 'text-xl' : 'text-xl sm:text-3xl lg:text-4xl'
                  }`}
                >
                  QUICK MATCH
                </p>
                {!isShortLandscape && (
                  <p className="hidden sm:block text-[11px] font-medium text-white/90 mt-1 truncate">
                    Draft XI &amp; play live 2.5-D broadcast match vs AI
                  </p>
                )}
              </div>
            </div>
            <div
              className={`relative flex items-center justify-center shrink-0 bg-text-primary/90 text-white chamfer-sm group-hover:translate-x-0.5 transition-transform ${
                isShortLandscape ? 'h-7 w-7' : 'h-8 w-8 sm:h-10 sm:w-10'
              }`}
            >
              <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </Link>

          {/* Secondary 2x2 Action Grid */}
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5">
            {SECONDARY_MODES.map((tile, idx) => {
              const Icon = tile.icon
              return (
                <Link
                  key={tile.title}
                  to={tile.to}
                  className={`ci-rc-btn ci-rise ci-rise-delay-${Math.min(idx + 1, 3)} group flex items-center justify-between gap-2 bg-war-card/94 backdrop-blur-md hover:bg-text-primary text-text-primary hover:text-white border border-text-primary/20 border-t-[3px] border-t-gold hover:border-gold chamfer-sm shadow-lg min-w-0 ${
                    isShortLandscape ? 'px-2.5 py-2' : 'px-2.5 py-2 sm:px-4 sm:py-3.5'
                  }`}
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <div
                      className={`flex shrink-0 items-center justify-center bg-text-primary group-hover:bg-gold text-white chamfer-sm transition-colors ${
                        isShortLandscape ? 'h-7 w-7' : 'h-7 w-7 sm:h-10 sm:w-10'
                      }`}
                    >
                      <Icon className={isShortLandscape ? 'h-3.5 w-3.5' : 'h-3.5 w-3.5 sm:h-5 sm:w-5'} />
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`font-display font-black uppercase tracking-wider leading-tight truncate ${
                          isShortLandscape ? 'text-xs' : 'text-xs sm:text-lg'
                        }`}
                      >
                        {tile.title}
                      </p>
                      <p
                        className={`text-[10px] font-medium text-text-muted group-hover:text-war/80 truncate transition-colors ${
                          isShortLandscape ? 'block leading-tight' : 'hidden sm:block sm:text-[11px]'
                        }`}
                      >
                        {tile.sub}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="hidden sm:block h-4 w-4 shrink-0 text-gold group-hover:text-white group-hover:translate-x-0.5 transition-transform" />
                </Link>
              )
            })}
          </div>

          {/* Slim Broadcast Footer Strip */}
          <div className="hidden sm:flex rc-landscape-hide items-center justify-between gap-2 bg-text-primary/85 border border-white/15 px-3 py-1.5 chamfer-sm text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-wider text-war/90 shadow">
            <span className="truncate">Real-Time Pitch Physics · Era Legends Draft</span>
            <span className="font-mono text-gold shrink-0">DAYLIGHT BROADCAST</span>
          </div>
        </section>
      </div>
    </main>
  )
}
