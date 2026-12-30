import { useEffect, useState } from 'react'
import { Globe } from 'lucide-react'

interface CountryRouletteProps {
  countries: string[]
  targetCountry: string
  spinningKey: string
  onLanded: () => void
  isSpinning: boolean
}

const COUNTRY_BADGE: Record<string, { code: string; color: string }> = {
  India: { code: 'IND', color: '#19C37D' },
  Australia: { code: 'AUS', color: '#F5C400' },
  England: { code: 'ENG', color: '#38BDF8' },
  'South Africa': { code: 'RSA', color: '#22C55E' },
  'West Indies': { code: 'WI', color: '#B91C1C' },
  'New Zealand': { code: 'NZ', color: '#94A3B8' },
  'Sri Lanka': { code: 'SL', color: '#2563EB' },
  Afghanistan: { code: 'AFG', color: '#06B6D4' },
  Pakistan: { code: 'PAK', color: '#15803D' },
}

export function CountryRoulette({
  countries,
  targetCountry,
  spinningKey,
  onLanded,
  isSpinning,
}: CountryRouletteProps) {
  const [displayCountry, setDisplayCountry] = useState(targetCountry)
  const [reelIndex, setReelIndex] = useState(0)

  useEffect(() => {
    if (!isSpinning || countries.length === 0) {
      setDisplayCountry(targetCountry)
      return
    }

    let tick = 0
    const totalTicks = 15
    let cancelled = false

    const step = () => {
      if (cancelled) return
      tick++
      if (tick >= totalTicks) {
        setDisplayCountry(targetCountry)
        onLanded()
        return
      }
      const pick = countries[(tick + reelIndex) % countries.length]
      setDisplayCountry(pick)
      setReelIndex((i) => i + 1)
      const delay = 42 + Math.pow(tick, 1.85) * 6.0
      window.setTimeout(step, delay)
    }

    step()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinningKey, isSpinning, targetCountry])

  const badge = COUNTRY_BADGE[displayCountry] ?? { code: displayCountry.slice(0, 3).toUpperCase(), color: '#F0B429' }

  const centerIdx = Math.max(0, countries.indexOf(displayCountry))
  const windowItems = [-2, -1, 0, 1, 2].map((offset) => {
    const idx = (centerIdx + offset + countries.length * 4) % Math.max(1, countries.length)
    return { name: countries[idx] ?? displayCountry, isCenter: offset === 0 }
  })

  return (
    <div className="war-panel chamfer p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
          <Globe className="h-4 w-4" />
          {isSpinning ? 'Scrolling Random Country…' : `Selected Country: ${targetCountry}`}
        </p>
        <span className="text-[11px] font-display uppercase tracking-wider text-text-muted">
          Auto-Scroll Reel
        </span>
      </div>

      {/* Smooth Scrolling Country Strip (NO Spin Country button!) */}
      <div className="relative overflow-hidden bg-war border border-war-border py-3 px-2 chamfer-sm">
        <div className="grid grid-cols-5 gap-2 items-center transition-all duration-100">
          {windowItems.map((item, i) => {
            const b = COUNTRY_BADGE[item.name] ?? { code: item.name.slice(0, 3).toUpperCase(), color: '#94A3B8' }
            return (
              <div
                key={`${item.name}-${i}`}
                className={`text-center py-2.5 px-2 transition-all chamfer-sm border ${
                  item.isCenter
                    ? isSpinning
                      ? 'bg-gold/20 border-gold scale-105 text-text-primary shadow-lg'
                      : 'bg-turf-soft border-turf scale-105 text-text-primary shadow-[0_0_20px_rgba(25,195,125,0.25)]'
                    : 'bg-war-card/40 border-war-border/40 text-text-muted opacity-45 scale-95'
                }`}
              >
                <span
                  className="inline-block px-1.5 py-0.5 text-[9px] font-display font-bold text-war rounded-sm mb-1"
                  style={{ backgroundColor: item.isCenter ? b.color : '#475569' }}
                >
                  {b.code}
                </span>
                <p className="font-display text-[11px] sm:text-xs font-bold uppercase truncate">
                  {item.name}
                </p>
              </div>
            )
          })}
        </div>
      </div>

      {!isSpinning && (
        <p className="text-center text-xs font-display font-bold uppercase tracking-wider text-turf-bright">
          Showing up to 15 random players from <span style={{ color: badge.color }}>{targetCountry}</span>
        </p>
      )}
    </div>
  )
}
