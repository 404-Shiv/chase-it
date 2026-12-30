import { useMemo, useState } from 'react'
import { Search, FileBarChart2, Database } from 'lucide-react'
import { PLAYERS, ROLE_LABELS } from '../data/players'
import { ERA_SQUADS } from '../data/eraSquads'
import type { GameFormat, Player, PlayerRole } from '../data/types'
import { formatPosShort, getPositionRangeForFormat } from '../engine/positions'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'

export function PlayersPage() {
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState<GameFormat>('ODI')
  const [role, setRole] = useState<'ALL' | PlayerRole>('ALL')
  const [country, setCountry] = useState<string>('ALL')
  const [eraId, setEraId] = useState<string>('ALL')
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)

  const countries = useMemo(
    () => ['ALL', ...Array.from(new Set(PLAYERS.map((p) => p.country))).sort()],
    [],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const era = eraId !== 'ALL' ? ERA_SQUADS.find((e) => e.id === eraId) : undefined
    return PLAYERS.filter((p) => {
      if (era && !era.playerIds.includes(p.id)) return false
      if (country !== 'ALL' && p.country !== country) return false
      if (role !== 'ALL' && p.role !== role) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.country.toLowerCase().includes(q)) return false
      return true
    })
  }, [query, role, country, eraId])

  return (
    <main id="main" className="min-h-screen bg-transparent py-6 sm:py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Clean Header — No fake ratings, no Top 10 / Top 20 */}
        <div className="war-panel chamfer p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
              <Database className="h-4 w-4" /> Players &amp; Records ({PLAYERS.length})
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-text-primary mt-1">
              All Players
            </h1>
            <p className="text-xs text-text-muted mt-1">
              Scroll down and click any player to view their T20, ODI, Test &amp; IPL records.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-full bg-war border border-war-border font-display text-xs font-bold text-text-primary tabular-nums">
            Showing {filtered.length} players
          </span>
        </div>

        {/* Search + Format + Country + Role + Era Squad Filters */}
        <div className="war-panel chamfer-sm p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className="md:col-span-5 relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search player or country…"
                className="w-full pl-9 pr-3 py-2 bg-war border border-war-border text-sm text-text-primary chamfer-sm"
              />
            </div>

            <div className="md:col-span-4 flex gap-1.5">
              {(['T20', 'ODI', 'TEST', 'IPL'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`flex-1 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                    format === f ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border hover:border-gold'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <div className="md:col-span-3">
              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value)
                  setEraId('ALL')
                }}
                aria-label="Filter by country"
                className="w-full bg-war border border-war-border px-3 py-2 text-xs font-display font-bold uppercase text-text-primary chamfer-sm"
              >
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {c === 'ALL' ? 'All Countries' : c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-war-border/60">
            {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`px-3 py-1 text-xs font-display font-bold uppercase chamfer-sm border ${
                  role === r ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-war-border/60">
            <button
              type="button"
              onClick={() => setEraId('ALL')}
              className={`px-2.5 py-1 text-[11px] font-display font-bold uppercase chamfer-sm border ${
                eraId === 'ALL' ? 'bg-gold text-white border-gold' : 'bg-war text-text-muted border-war-border hover:border-gold'
              }`}
            >
              All Squads
            </button>
            {ERA_SQUADS.map((es) => (
              <button
                key={es.id}
                type="button"
                onClick={() => {
                  setEraId(es.id)
                  setCountry('ALL')
                  setFormat(es.format)
                }}
                className={`px-2.5 py-1 text-[11px] font-display font-bold uppercase chamfer-sm border ${
                  eraId === es.id ? 'bg-gold text-white border-gold' : 'bg-war text-text-muted border-war-border hover:border-gold'
                }`}
              >
                {es.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean Vertical Scroll-Down List of Players — Click Any Player for Record */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {filtered.map((p) => {
            const r = p.records[format]
            const pos = getPositionRangeForFormat(p, format)
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPopupPlayer(p)}
                className="text-left war-panel chamfer p-4 hover:border-gold transition-colors space-y-2.5 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2 py-0.5 bg-war-elevated border border-war-border text-[10px] font-display font-bold uppercase text-text-primary chamfer-sm">
                    {ROLE_LABELS[p.role]} · {p.country}
                  </span>
                  <span className="text-[10px] font-display font-bold text-gold shrink-0">
                    Slot {formatPosShort(pos.range)}
                  </span>
                </div>

                <div>
                  <h2 className="font-display text-lg font-bold uppercase text-text-primary leading-tight">
                    {p.name}
                  </h2>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    {p.hand} · {p.bowlingType === 'NONE' ? 'Does not bowl' : p.bowlingType}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-1.5 bg-war p-2 border border-war-border/70 text-center chamfer-sm">
                  <div>
                    <p className="font-display text-xs font-bold tabular-nums">{r.matches}</p>
                    <p className="text-[9px] uppercase text-text-muted">Mat</p>
                  </div>
                  {p.role === 'BOWL' ? (
                    <>
                      <div>
                        <p className="font-display text-xs font-bold text-gold tabular-nums">{r.wickets}</p>
                        <p className="text-[9px] uppercase text-text-muted">Wkts</p>
                      </div>
                      <div>
                        <p className="font-display text-xs font-bold tabular-nums">{r.econ > 0 ? r.econ : '—'}</p>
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
                        <p className="font-display text-xs font-bold text-text-primary tabular-nums">{r.matches ? r.avg : '—'}</p>
                        <p className="text-[9px] uppercase text-text-muted">Avg</p>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-end text-[11px] text-gold font-display font-bold uppercase gap-1">
                  <FileBarChart2 className="h-3.5 w-3.5" /> Click for Record
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <PlayerRecordsPopup
        player={popupPlayer}
        activeFormat={format}
        activeBasis="ALL_TIME"
        onClose={() => setPopupPlayer(null)}
      />
    </main>
  )
}
