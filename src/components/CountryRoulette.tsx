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
  India: { code: 'IND', color: '#C82560' },
  Australia: { code: 'AUS', color: '#D49A2A' },
  England: { code: 'ENG', color: '#9E3228' },
  'South Africa': { code: 'RSA', color: '#4E7A38' },
  'West Indies': { code: 'WI', color: '#7D2036' },
  'New Zealand': { code: 'NZ', color: '#1E1916' },
  'Sri Lanka': { code: 'SL', color: '#A65B2B' },
  Afghanistan: { code: 'AFG', color: '#B04A6E' },
  Pakistan: { code: 'PAK', color: '#3F6A34' },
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
          Top Picks + Mostly Random from <span style={{ color: badge.color }}>{targetCountry}</span>
        </p>
      )}
    </div>
  )
}
