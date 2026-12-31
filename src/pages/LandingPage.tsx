import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ROOM_TEAMS } from '../data/indiaConditions'
import type { MascotMood } from '../data/types'
import { Mascot3D } from '../components/Mascot3D'

/**
 * Single-screen, ZERO-SCROLL landing page matching the sunlit stadium layout:
 * - Animated crowd-filled daylight cricket stadium fills the full viewport
 * - Giant bold white `CHASE IT` title across the sky
 * - Crisp subtitle + `Play solo` (/play) & `Play with friends` (/room) buttons
 * - ONLY the interactive 3D Mascot shown cleanly on screen (NO setup forms, NO scroll down!)
 */
export function LandingPage() {
  const [mood, setMood] = useState<MascotMood>('DANCE')
  const [teamIdx, setTeamIdx] = useState(0)
  const team = ROOM_TEAMS[teamIdx]

  return (
    <main
      id="main"
      className="h-full overflow-hidden px-3 sm:px-6 flex flex-col justify-center items-center"
    >
      <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-6 items-center py-1 sm:py-2">
        {/* Left / Center: Giant White Title + Actions */}
        <div className="lg:col-span-7 text-center lg:text-left space-y-2 sm:space-y-4">
          <div className="ci-rise inline-flex items-center gap-1.5 rounded-full bg-text-primary/80 backdrop-blur-sm border border-white/25 px-3 py-1 text-[10px] sm:text-xs font-display font-bold uppercase tracking-widest text-white shadow">
            <span className="h-2 w-2 rounded-full bg-gold animate-pulse" />
            Live 2-D Match Engine · T20 · ODI · Test · IPL
          </div>
          <h1 className="ci-rise ci-rise-delay-1 font-display font-black uppercase tracking-[0.04em] leading-[0.86] text-white hero-title-shadow text-[3.1rem] sm:text-[6.2rem] xl:text-[8.25rem] select-none">
            CHASE IT
          </h1>
          <p className="ci-rise ci-rise-delay-2 text-xs sm:text-lg font-semibold text-white hero-title-shadow max-w-xs sm:max-w-lg mx-auto lg:mx-0 tracking-wide">
            Draft your Playing XI. Play T20, ODI, 5-Day Test &amp; IPL.
          </p>

          <div className="ci-rise ci-rise-delay-3 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3 pt-0.5 sm:pt-1">
            <Link
              to="/play"
              className="ci-cta-glow inline-flex items-center justify-center bg-white hover:bg-gold hover:text-white text-text-primary font-display font-extrabold text-xs sm:text-sm uppercase tracking-wider px-5 py-2.5 sm:px-7 sm:py-3.5 chamfer-pill shadow-lg transition-all hover:-translate-y-0.5 active:scale-95"
            >
              Play solo
            </Link>
            <Link
              to="/room"
              className="inline-flex items-center justify-center bg-text-primary hover:bg-gold text-white font-display font-extrabold text-xs sm:text-sm uppercase tracking-wider px-5 py-2.5 sm:px-7 sm:py-3.5 chamfer-pill shadow-lg transition-all hover:-translate-y-0.5 active:scale-95"
            >
              Play with friends
            </Link>
          </div>
        </div>

        {/* Right: ONLY the Interactive 3D Mascot */}
        <div className="ci-rise ci-rise-delay-2 lg:col-span-5 flex flex-col items-center gap-2 w-full max-w-[290px] sm:max-w-sm mx-auto">
          <div className="w-full ci-float">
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
              height={250}
              mobileHeight={180}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {([
              { m: 'DANCE', label: 'Victory' },
              { m: 'CRY', label: 'Defeated' },
              { m: 'IDLE', label: 'Ready' },
            ] as const).map((item) => (
              <button
                key={item.m}
                type="button"
                onClick={() => setMood(item.m)}
                className={`px-2.5 py-1 sm:px-3 text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-wider chamfer-sm border shadow-sm transition-colors ${
                  mood === item.m
                    ? item.m === 'CRY'
                      ? 'bg-text-primary text-white border-text-primary'
                      : 'bg-gold text-white border-gold'
                    : 'bg-war-card/92 text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTeamIdx((i) => (i + 1) % ROOM_TEAMS.length)}
              className="px-2.5 py-1 sm:px-3 text-[10px] sm:text-[11px] font-display font-bold uppercase tracking-wider chamfer-sm border bg-war-card/92 text-text-primary border-war-border hover:border-gold shadow-sm"
            >
              Next Jersey
            </button>
          </div>
        </div>
      </div>
    </main>
  )
}
