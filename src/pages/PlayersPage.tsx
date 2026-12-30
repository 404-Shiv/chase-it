import { useEffect, useMemo, useState } from 'react'
import { Search, FileBarChart2, Trophy, Flame, Shield, Sparkles, Database } from 'lucide-react'
import { PLAYERS, ROLE_LABELS } from '../data/players'
import { ERA_SQUADS } from '../data/eraSquads'
import type { GameFormat, Player, PlayerRole, ScoreBasis } from '../data/types'
import { formatPosShort, getActiveTraits, getPositionRangeForFormat } from '../engine/positions'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import {
  fetchCurrentFormAdjustmentsWithGemini,
  getSavedGeminiKey,
  type GeminiFormUpdate,
} from '../engine/geminiAnalyst'

/**
 * Format-specific efficiency ranking (ZERO career-volume inflation in Current Form!).
 * - IPL/T20: Average + Strike Rate efficiency drive rank (so Rohit's 29.7 IPL avg
 *   accurately ranks mid-pack, while Sai Sudharsan, Klaasen, Abhishek, Kohli, Pooran, Head lead).
 * - ODI/Test: Format average & red-ball discipline dominate.
 * - Bowlers: Wickets-per-match & Economy rate drive rank.
 */
function scorePlayerForFormat(
  p: Player,
  format: GameFormat,
  basis: ScoreBasis,
  category: 'BAT' | 'BOWL' | 'AR',
  aiDelta = 0,
): { score: number; primaryStat: string; secondaryStat: string } {
  const tr = getActiveTraits(p, basis)
  const r = p.records[format]
  const isWhiteShort = format === 'IPL' || format === 'T20'
  const isCurrent = basis === 'CURRENT_FORM'

  if (r.matches === 0) return { score: -999, primaryStat: '—', secondaryStat: 'No matches' }

  let score = 0
  let primaryStat = ''
  let secondaryStat = ''

  if (category === 'BAT') {
    const baseTrait =
      tr.batVsPace * 0.34 +
      tr.batVsSpin * 0.3 +
      (format === 'TEST' ? tr.patience * 0.3 + tr.powerHitting * 0.06 : tr.powerHitting * 0.28 + tr.patience * 0.08)

    let statScore = 0
    if (isWhiteShort) {
      const avgBonus = (r.avg - 30) * 1.15
      const srBonus = (r.sr - 135) * 0.42
      const samplePenalty = r.matches < 12 ? -6 : 0
      const legacy = isCurrent ? 0 : Math.min(4.5, r.runs / 1800)
      statScore = avgBonus + srBonus + samplePenalty + legacy
    } else if (format === 'ODI') {
      const avgBonus = (r.avg - 38) * 1.05
      const srBonus = (r.sr - 88) * 0.35
      const legacy = isCurrent ? 0 : Math.min(5, r.runs / 2500)
      statScore = avgBonus + srBonus + legacy
    } else {
      const avgBonus = (r.avg - 38) * 1.25
      const srBonus = (r.sr - 52) * 0.14
      const legacy = isCurrent ? 0 : Math.min(5.5, r.runs / 2400)
      statScore = avgBonus + srBonus + legacy
    }

    score = baseTrait * 0.58 + 38 + statScore
    primaryStat = `${r.runs.toLocaleString()} runs`
    secondaryStat = `Avg ${r.avg} · SR ${r.sr}`
  } else if (category === 'BOWL') {
    const bestBowlTrait = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)
    const wpm = r.wickets / Math.max(1, r.matches)
    let statScore = 0
    if (isWhiteShort) {
      const econBonus = r.econ > 0 ? (8.4 - r.econ) * 6.5 : -10
      const wpmBonus = (wpm - 1.0) * 15
      const samplePenalty = r.matches < 12 ? -5 : 0
      statScore = econBonus + wpmBonus + samplePenalty
    } else if (format === 'ODI') {
      const econBonus = r.econ > 0 ? (5.4 - r.econ) * 7.5 : -10
      const wpmBonus = (wpm - 1.25) * 14
      statScore = econBonus + wpmBonus
    } else {
      const econBonus = r.econ > 0 ? (3.4 - r.econ) * 8.0 : -10
      const wpmBonus = (wpm - 3.0) * 6.5
      statScore = econBonus + wpmBonus
    }
    const roleBonus = p.role === 'BOWL' ? 6 : p.role === 'AR' ? 2 : -40
    score = bestBowlTrait * 0.68 + 26 + statScore + roleBonus
    primaryStat = `${r.wickets} wkts`
    secondaryStat = r.econ > 0 ? `Econ ${r.econ} · ${wpm.toFixed(2)}/m` : '—'
  } else {
    const batAvg = (tr.batVsPace + tr.batVsSpin + (format === 'TEST' ? tr.patience : tr.powerHitting)) / 3
    const bowlMax = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)
    const arBonus = p.role === 'AR' ? 14 : -20
    const batEff = isWhiteShort ? (r.avg - 22) * 0.55 + (r.sr - 125) * 0.2 : (r.avg - 28) * 0.55
    const wpm = r.wickets / Math.max(1, r.matches)
    const bowlEff = (wpm - (format === 'TEST' ? 1.5 : 0.7)) * 10
    score = Math.min(batAvg, bowlMax) * 0.52 + Math.max(batAvg, bowlMax) * 0.25 + tr.clutch * 0.14 + batEff + bowlEff + arBonus
    primaryStat = `${r.runs.toLocaleString()}r / ${r.wickets}w`
    secondaryStat = `SR ${r.sr || '—'} · Econ ${r.econ || '—'}`
  }

  return {
    score: Math.round((score + aiDelta) * 10) / 10,
    primaryStat,
    secondaryStat,
  }
}

export function PlayersPage() {
  const [view, setView] = useState<'TOP' | 'ALL'>('TOP')
  const [limit, setLimit] = useState<10 | 20>(10)
  const [category, setCategory] = useState<'BAT' | 'BOWL' | 'AR'>('BAT')
  const [query, setQuery] = useState('')
  const [basis, setBasis] = useState<ScoreBasis>('CURRENT_FORM')
  const [format, setFormat] = useState<GameFormat>('IPL')
  const [role, setRole] = useState<'ALL' | PlayerRole>('ALL')
  const [eraId, setEraId] = useState<string>('ALL')
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)
  const [aiUpdate, setAiUpdate] = useState<Record<string, GeminiFormUpdate>>({})

  // Silently enhance Current Form rankings behind the scenes when configured (zero API key UI!)
  useEffect(() => {
    if (basis !== 'CURRENT_FORM' || aiUpdate[format]) return
    const key = getSavedGeminiKey()
    if (!key) return
    let cancelled = false
    const pool = PLAYERS.filter((p) => p.activeInCurrentForm && p.records[format].matches > 0)
      .filter((p) => (category === 'BOWL' ? p.role === 'BOWL' || p.role === 'AR' : category === 'AR' ? p.role === 'AR' : p.role !== 'BOWL'))
      .slice(0, 42)
      .map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        country: p.country,
        avg: p.records[format].avg,
        sr: p.records[format].sr,
        wkts: p.records[format].wickets,
        econ: p.records[format].econ,
        matches: p.records[format].matches,
      }))
    fetchCurrentFormAdjustmentsWithGemini(key, format, pool)
      .then((res) => {
        if (!cancelled) setAiUpdate((prev) => ({ ...prev, [format]: res }))
      })
      .catch(() => {
        // Silent graceful fallback to local efficiency engine
      })
    return () => {
      cancelled = true
    }
  }, [basis, format, category, aiUpdate])

  const activeAi = aiUpdate[format]

  const eligible = useMemo(
    () => (basis === 'CURRENT_FORM' ? PLAYERS.filter((p) => p.activeInCurrentForm) : PLAYERS),
    [basis],
  )

  const ranked = useMemo(() => {
    const baseList = eligible.filter((p) => {
      if (p.records[format].matches === 0) return false
      if (category === 'BOWL') return p.role === 'BOWL' || p.role === 'AR'
      if (category === 'AR') return p.role === 'AR' || p.records[format].wickets >= 25
      return p.role !== 'BOWL'
    })

    const scored = baseList.map((p) => {
      const delta = basis === 'CURRENT_FORM' ? (activeAi?.deltas[p.id] ?? 0) : 0
      const res = scorePlayerForFormat(p, format, basis, category, delta)
      return {
        player: p,
        ...res,
        aiNote: basis === 'CURRENT_FORM' ? activeAi?.notes[p.id] : undefined,
      }
    })

    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, limit)
  }, [eligible, basis, format, category, limit, activeAi])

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
    <main id="main" className="min-h-screen bg-transparent py-6 sm:py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-5">
        {/* Top Header + Combined View Switcher */}
        <div className="war-panel chamfer p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
              <Trophy className="h-4 w-4" /> Players Record · Top 10 / Top 20 & Full Database
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-text-primary mt-1">
              {view === 'TOP' ? `Top ${limit} ${format} Rankings` : 'All Players & 4-Format Records'}
            </h1>
            <p className="text-xs text-text-muted mt-1">
              Efficiency-weighted rankings across T20, ODI, Test & IPL. Click any player for their complete Records Popup.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setView('TOP')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                view === 'TOP' ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border hover:border-gold'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" /> Top 10 / Top 20
            </button>
            <button
              type="button"
              onClick={() => setView('ALL')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                view === 'ALL' ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border hover:border-gold'
              }`}
            >
              <Database className="h-3.5 w-3.5" /> All Players ({PLAYERS.length})
            </button>
          </div>
        </div>

        {/* Shared Format & Score Basis Controls */}
        <div className="war-panel chamfer-sm p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 flex gap-1.5">
            {(['T20', 'ODI', 'TEST', 'IPL'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`flex-1 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                  format === f ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="md:col-span-4 flex gap-1.5">
            {(['CURRENT_FORM', 'ALL_TIME'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBasis(b)}
                className={`flex-1 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                  basis === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border'
                }`}
              >
                {b === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
              </button>
            ))}
          </div>

          {view === 'TOP' ? (
            <div className="md:col-span-4 flex gap-1.5">
              {([10, 20] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLimit(n)}
                  className={`flex-1 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                    limit === n ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                  }`}
                >
                  Top {n}
                </button>
              ))}
            </div>
          ) : (
            <div className="md:col-span-4 relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search player or country…"
                className="w-full pl-9 pr-3 py-2 bg-war border border-war-border text-sm text-text-primary chamfer-sm"
              />
            </div>
          )}
        </div>

        {/* === TOP 10 / TOP 20 LEADERBOARD VIEW === */}
        {view === 'TOP' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {([
                { id: 'BAT', label: 'Batters', icon: Flame },
                { id: 'BOWL', label: 'Bowlers', icon: Shield },
                { id: 'AR', label: 'All-Rounders', icon: Sparkles },
              ] as const).map((c) => {
                const Icon = c.icon
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-display font-bold uppercase chamfer-sm border ${
                      category === c.id ? 'bg-text-primary text-war border-text-primary' : 'bg-war-card text-text-primary border-war-border hover:border-gold'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {c.label}
                  </button>
                )
              })}
            </div>

            <div className="war-panel chamfer overflow-x-auto">
              <table className="w-full text-sm min-w-[580px]">
                <thead>
                  <tr className="border-b border-war-border text-text-muted font-display text-xs uppercase tracking-wider">
                    <th className="p-3.5 text-left">Rank</th>
                    <th className="p-3.5 text-left">Player</th>
                    <th className="p-3.5 text-left">Best Slot</th>
                    <th className="p-3.5 text-right">{format} Numbers</th>
                    <th className="p-3.5 text-right">Rating</th>
                    <th className="p-3.5 text-right">Records</th>
                  </tr>
                </thead>
                <tbody>
                  {ranked.map((item, idx) => {
                    const p = item.player
                    const pos = getPositionRangeForFormat(p, format)
                    return (
                      <tr
                        key={p.id}
                        className={`border-b border-war-border/60 last:border-0 hover:bg-war-elevated/65 transition-colors ${
                          idx === 0 ? 'bg-turf-soft/75' : ''
                        }`}
                      >
                        <td className="p-3.5 font-display font-bold tabular-nums">
                          {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                        </td>
                        <td className="p-3.5">
                          <p className="font-display font-bold uppercase text-text-primary">{p.name}</p>
                          <p className="text-[11px] text-text-muted">
                            {p.country} · {ROLE_LABELS[p.role]} {item.aiNote ? `· ${item.aiNote}` : ''}
                          </p>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 bg-war-elevated border border-gold/40 text-gold font-display text-[11px] font-bold chamfer-sm">
                            {formatPosShort(pos.range)}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <p className="font-display font-bold text-gold tabular-nums">{item.primaryStat}</p>
                          <p className="text-[11px] text-text-muted tabular-nums">{item.secondaryStat}</p>
                        </td>
                        <td className="p-3.5 text-right font-display font-bold text-text-primary tabular-nums">
                          {item.score}
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setPopupPlayer(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-war-elevated hover:border-gold border border-war-border text-[11px] font-display font-bold uppercase chamfer-sm"
                          >
                            <FileBarChart2 className="h-3.5 w-3.5 text-gold" /> Popup
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* === ALL PLAYERS DATABASE VIEW === */}
        {view === 'ALL' && (
          <div className="space-y-4">
            <div className="war-panel chamfer-sm p-4 space-y-3">
              <div className="flex flex-wrap gap-1.5 items-center justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`px-3 py-1.5 text-xs font-display font-bold uppercase chamfer-sm border ${
                        role === r ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <span className="text-xs font-display uppercase text-text-muted">
                  Showing {filtered.length} players
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-war-border/60">
                <button
                  type="button"
                  onClick={() => setEraId('ALL')}
                  className={`px-2.5 py-1 text-[11px] font-display font-bold uppercase chamfer-sm border ${
                    eraId === 'ALL' ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-muted border-war-border'
                  }`}
                >
                  All Eras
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
                    className={`px-2.5 py-1 text-[11px] font-display font-bold uppercase chamfer-sm border ${
                      eraId === es.id ? 'bg-gold text-white border-gold' : 'bg-war text-text-muted border-war-border hover:border-gold'
                    }`}
                  >
                    {es.label}
                  </button>
                ))}
              </div>
            </div>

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
                    className="text-left war-panel chamfer p-4 hover:border-gold transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2 py-0.5 bg-war-elevated border border-war-border text-[10px] font-display font-bold uppercase text-text-primary chamfer-sm">
                        {ROLE_LABELS[p.role]} · {p.isOverseas ? 'OS' : p.isUncapped ? 'UNCAPPED' : 'IND'}
                      </span>
                      <span className="text-[10px] font-display font-bold text-gold">{p.credits.toFixed(1)} Cr</span>
                    </div>

                    <div>
                      <h2 className="font-display text-lg font-bold uppercase text-text-primary">{p.name}</h2>
                      <p className="text-[11px] text-text-muted">{p.country} · {p.hand} · {p.bowlingType}</p>
                    </div>

                    <span className="inline-block px-2 py-0.5 bg-turf-soft text-gold font-display text-[11px] font-bold chamfer-sm">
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
                            <p className="font-display text-xs font-bold text-gold tabular-nums">{r.wickets}</p>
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
                            <p className="font-display text-xs font-bold text-text-primary tabular-nums">{r.sr || '—'}</p>
                            <p className="text-[9px] uppercase text-text-muted">SR</p>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1 text-gold font-display font-bold uppercase">
                      <span>Clutch {tr.clutch}</span>
                      <span className="inline-flex items-center gap-1">
                        <FileBarChart2 className="h-3.5 w-3.5" /> Records
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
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
