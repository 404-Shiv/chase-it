import { useMemo, useState } from 'react'
import { Search, FileBarChart2 } from 'lucide-react'
import { PLAYERS, ROLE_LABELS } from '../data/players'
import { ERA_SQUADS } from '../data/eraSquads'
import type { GameFormat, Player, PlayerRole, ScoreBasis } from '../data/types'
import { formatPosShort, getActiveTraits, getPositionRangeForFormat } from '../engine/positions'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'

export function PlayersPage() {
  const [query, setQuery] = useState('')
  const [basis, setBasis] = useState<ScoreBasis>('ALL_TIME')
  const [format, setFormat] = useState<GameFormat>('IPL')
  const [role, setRole] = useState<'ALL' | PlayerRole>('ALL')
  const [eraId, setEraId] = useState<string>('ALL')
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const era = eraId !== 'ALL' ? ERA_SQUADS.find((e) => e.id === eraId) : undefined
    return PLAYERS.filter((p) => {
      if (era) {
        if (!era.playerIds.includes(p.id)) return false
      } else {
        if (basis === 'CURRENT_FORM' && !p.activeInCurrentForm) return false
      }
      if (role !== 'ALL' && p.role !== role) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) return false
      return true
    })
  }, [query, basis, role, eraId])

  return (
    <main id="main" className="min-h-screen bg-transparent py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="war-panel chamfer p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
              2006–Present Database · Instant Records Popup
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase text-text-primary mt-1">
              Players, Best Positions & 4-Format Records
            </h1>
            <p className="text-xs text-text-muted mt-1">
              Includes Sachin, Sehwag, Dravid, Kallis, Muralitharan, Ponting & more in <strong>All-Time</strong> (played 2006+). Click any player for T20, ODI, Test & IPL records popup.
            </p>
          </div>
          <div className="flex gap-1.5">
            {(['ALL_TIME', 'CURRENT_FORM'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBasis(b)}
                className={`px-3.5 py-2 text-xs font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                  basis === b ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {b === 'ALL_TIME' ? 'All-Time' : 'Current Form'}
              </button>
            ))}
          </div>
        </div>

        {/* Filters */}
        <div className="war-panel chamfer-sm p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search player or country…"
              className="w-full pl-9 pr-3 py-2.5 bg-war border border-war-border text-sm text-text-primary chamfer-sm"
            />
          </div>

          <div className="md:col-span-4 flex gap-1.5 flex-wrap">
            {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`px-3 py-2 text-xs font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                  role === r ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="md:col-span-3 flex gap-1">
            {(['T20', 'ODI', 'TEST', 'IPL'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`flex-1 py-2 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                  format === f ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Era Squads Quick Pills (IND 2010, IND 2015, IND 2020, IND 2025 & More!) */}
        <div className="war-panel chamfer-sm p-4 space-y-2.5">
          <p className="font-display text-[11px] font-bold uppercase tracking-widest text-gold">
            Era Squads (IND 2010 · IND 2015 · IND 2020 · IND 2025 & World Classics)
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setEraId('ALL')}
              className={`px-3 py-1.5 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                eraId === 'ALL' ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'
              }`}
            >
              All Players
            </button>
            {ERA_SQUADS.map((es) => (
              <button
                key={es.id}
                type="button"
                onClick={() => {
                  setEraId(es.id)
                  setFormat(es.format)
                  setBasis('ALL_TIME')
                }}
                className={`px-3 py-1.5 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                  eraId === es.id ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border hover:border-gold/60'
                }`}
                title={es.summary}
              >
                {es.label}
              </button>
            ))}
          </div>
          {eraId !== 'ALL' && (
            <p className="text-xs text-text-muted">
              {ERA_SQUADS.find((e) => e.id === eraId)?.summary}
            </p>
          )}
        </div>

        <p className="text-xs font-display uppercase tracking-wider text-text-muted">
          Showing {filtered.length} players ({basis === 'ALL_TIME' ? '2006–present All-Time' : 'Active Current Form'})
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filtered.map((p) => {
            const tr = getActiveTraits(p, basis)
            const r = p.records[format]
            const pos = getPositionRangeForFormat(p, format)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPopupPlayer(p)}
                className="text-left war-panel chamfer p-4 hover:border-turf transition-colors cursor-pointer space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 bg-war-elevated border border-war-border text-[10px] font-display font-bold uppercase text-gold chamfer-sm">
                    {ROLE_LABELS[p.role]} · {p.isOverseas ? 'OS' : p.isUncapped ? 'UNCAPPED' : 'IND'}
                  </span>
                  <span className="text-[10px] font-display font-bold text-gold">{p.credits.toFixed(1)} Cr</span>
                </div>

                <div>
                  <h2 className="font-display text-lg font-bold uppercase text-text-primary">{p.name}</h2>
                  <p className="text-[11px] text-text-muted">{p.country} · {p.hand} · {p.bowlingType}</p>
                </div>

                <span className="inline-block px-2 py-0.5 bg-turf-soft text-turf-bright font-display text-[11px] font-bold chamfer-sm">
                  Best: {formatPosShort(pos.range)} (Ideal #{pos.ideal})
                </span>

                <div className="grid grid-cols-3 gap-1.5 bg-war p-2 border border-war-border/70 text-center chamfer-sm">
                  <div>
                    <p className="font-display text-xs font-bold tabular-nums">{r.matches}</p>
                    <p className="text-[9px] uppercase text-text-muted">Mat</p>
                  </div>
                  {p.role === 'BOWL' ? (
                    <>
                      <div>
                        <p className="font-display text-xs font-bold text-cyan tabular-nums">{r.wickets}</p>
                        <p className="text-[9px] uppercase text-text-muted">Wkts</p>
                      </div>
                      <div>
                        <p className="font-display text-xs font-bold tabular-nums">{r.econ || '—'}</p>
                        <p className="text-[9px] uppercase text-text-muted">Econ</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <p className="font-display text-xs font-bold text-gold tabular-nums">{r.runs.toLocaleString()}</p>
                        <p className="text-[9px] uppercase text-text-muted">Runs</p>
                      </div>
                      <div>
                        <p className="font-display text-xs font-bold text-turf-bright tabular-nums">{r.sr || '—'}</p>
                        <p className="text-[9px] uppercase text-text-muted">SR</p>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 text-gold font-display font-bold uppercase">
                  <span>Clutch {tr.clutch}</span>
                  <span className="inline-flex items-center gap-1">
                    <FileBarChart2 className="h-3.5 w-3.5" /> Open Records
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <PlayerRecordsPopup
        player={popupPlayer}
        activeFormat={format}
        activeBasis={basis}
        onClose={() => setPopupPlayer(null)}
      />
    </main>
  )
}
