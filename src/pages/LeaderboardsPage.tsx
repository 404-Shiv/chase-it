import { useMemo, useState } from 'react'
import { Trophy, FileBarChart2, Flame, Shield, Sparkles, KeyRound, RefreshCw } from 'lucide-react'
import { PLAYERS, ROLE_LABELS } from '../data/players'
import type { GameFormat, Player, ScoreBasis } from '../data/types'
import { formatPosShort, getActiveTraits, getPositionRangeForFormat } from '../engine/positions'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import {
  fetchCurrentFormAdjustmentsWithGemini,
  getSavedGeminiKey,
  saveGeminiKey,
  type GeminiFormUpdate,
} from '../engine/geminiAnalyst'

/**
 * Computes TRUE format-specific rating index (no artificial career-volume inflation!).
 * - In IPL/T20: Batting Average + Strike Rate efficiency drive rank (so Rohit's 29.7 IPL avg
 *   accurately ranks mid-pack, while Sai Sudharsan, Klaasen, Abhishek, Kohli, Pooran, Head lead).
 * - In ODI/Test: Format average, runs efficiency & red-ball patience dominate.
 * - Bowlers: Wickets-per-match & Economy rate drive rank, not just old career wickets.
 */
function scorePlayerForFormat(
  p: Player,
  format: GameFormat,
  basis: ScoreBasis,
  category: 'BAT' | 'BOWL' | 'AR',
  geminiDelta = 0,
): { score: number; primaryStat: string; secondaryStat: string } {
  const tr = getActiveTraits(p, basis)
  const r = p.records[format]
  const isWhiteShort = format === 'IPL' || format === 'T20'
  const isCurrent = basis === 'CURRENT_FORM'

  // Must actually have played this format to rank at the top
  if (r.matches === 0) {
    return { score: -999, primaryStat: '—', secondaryStat: 'No matches' }
  }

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
      // Pure IPL/T20 efficiency: Reward high Avg AND high SR (baseline avg 30, SR 135)
      const avgBonus = (r.avg - 30) * 1.15
      const srBonus = (r.sr - 135) * 0.42
      const samplePenalty = r.matches < 12 ? -6 : 0
      // Small legacy reliability factor ONLY in ALL_TIME (never in CURRENT_FORM!)
      const legacy = isCurrent ? 0 : Math.min(4.5, r.runs / 1800)
      statScore = avgBonus + srBonus + samplePenalty + legacy
    } else if (format === 'ODI') {
      const avgBonus = (r.avg - 38) * 1.05
      const srBonus = (r.sr - 88) * 0.35
      const legacy = isCurrent ? 0 : Math.min(5, r.runs / 2500)
      statScore = avgBonus + srBonus + legacy
    } else {
      // TEST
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
    score: Math.round((score + geminiDelta) * 10) / 10,
    primaryStat,
    secondaryStat,
  }
}

export function LeaderboardsPage() {
  const [limit, setLimit] = useState<10 | 20>(10)
  const [format, setFormat] = useState<GameFormat>('IPL')
  const [basis, setBasis] = useState<ScoreBasis>('CURRENT_FORM')
  const [category, setCategory] = useState<'BAT' | 'BOWL' | 'AR'>('BAT')
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)

  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey())
  const [geminiLoading, setGeminiLoading] = useState(false)
  const [geminiError, setGeminiError] = useState<string | null>(null)
  const [geminiUpdate, setGeminiUpdate] = useState<Record<string, GeminiFormUpdate>>({})

  const activeGemini = geminiUpdate[format]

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
      const delta = basis === 'CURRENT_FORM' ? (activeGemini?.deltas[p.id] ?? 0) : 0
      const res = scorePlayerForFormat(p, format, basis, category, delta)
      return {
        player: p,
        ...res,
        geminiDelta: delta,
        geminiNote: basis === 'CURRENT_FORM' ? activeGemini?.notes[p.id] : undefined,
      }
    })

    scored.sort((a, b) => b.score - a.score)
    return scored.slice(0, limit)
  }, [eligible, basis, format, category, limit, activeGemini])

  async function refreshWithGemini() {
    if (!geminiKey.trim()) return
    saveGeminiKey(geminiKey)
    setGeminiLoading(true)
    setGeminiError(null)
    try {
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

      const update = await fetchCurrentFormAdjustmentsWithGemini(geminiKey, format, pool)
      setGeminiUpdate((prev) => ({ ...prev, [format]: update }))
      setBasis('CURRENT_FORM')
    } catch (err) {
      setGeminiError(err instanceof Error ? err.message : 'Failed to refresh current form via Gemini')
    } finally {
      setGeminiLoading(false)
    }
  }

  return (
    <main id="main" className="min-h-screen bg-transparent py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="war-panel chamfer p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
              <Trophy className="h-4 w-4" /> Top {limit} {format} Rankings · Efficiency-Weighted
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-text-primary mt-1">
              Best Batters, Bowlers & All-Rounders
            </h1>
            <p className="text-xs text-text-muted mt-1">
              Ranked by <strong>real {format} efficiency</strong> (Avg, SR, Economy & Wkts/Match) — zero career-volume bias in Current Form.
              {format === 'IPL' && ' Veterans with modest IPL averages rank accurately mid-pack.'}
            </p>
          </div>

          <div className="flex gap-1.5">
            {([10, 20] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setLimit(n)}
                className={`px-4 py-2 font-display text-xs font-bold uppercase chamfer-sm border ${
                  limit === n ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                Top {n}
              </button>
            ))}
          </div>
        </div>

        {/* Category + Format + Basis Controls */}
        <div className="war-panel chamfer-sm p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="flex gap-1.5">
            {([
              { id: 'BAT', label: 'Batters', icon: Flame },
              { id: 'BOWL', label: 'Bowlers', icon: Shield },
              { id: 'AR', label: 'All-Round', icon: Sparkles },
            ] as const).map((c) => {
              const Icon = c.icon
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-2.5 text-xs font-display font-bold uppercase chamfer-sm border ${
                    category === c.id ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {c.label}
                </button>
              )
            })}
          </div>

          <div className="flex gap-1.5">
            {(['T20', 'ODI', 'TEST', 'IPL'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFormat(f)}
                className={`flex-1 py-2.5 text-xs font-display font-bold uppercase chamfer-sm border ${
                  format === f ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            {(['CURRENT_FORM', 'ALL_TIME'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBasis(b)}
                className={`flex-1 py-2.5 text-xs font-display font-bold uppercase chamfer-sm border ${
                  basis === b ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {b === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
              </button>
            ))}
          </div>
        </div>

        {/* Live Gemini Current-Form Sync Panel */}
        <div className="war-panel chamfer-sm p-4 space-y-2.5 border-cyan/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-xs font-bold uppercase tracking-wider text-cyan flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" />
              Live Current Form with Gemini ({format})
            </p>
            {activeGemini && (
              <span className="px-2 py-0.5 bg-turf-soft text-turf-bright text-[10px] font-display font-bold uppercase rounded-full border border-turf/40">
                Gemini Synced
              </span>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="Gemini API key (reads saved or .env.local key)…"
              className="flex-1 bg-war border border-war-border px-3 py-2 text-xs text-text-primary chamfer-sm"
            />
            <button
              type="button"
              onClick={() => void refreshWithGemini()}
              disabled={!geminiKey.trim() || geminiLoading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-cyan text-war font-display text-xs font-bold uppercase chamfer-sm disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${geminiLoading ? 'animate-spin' : ''}`} />
              {geminiLoading ? 'Refreshing…' : `Update ${format} Form`}
            </button>
          </div>
          {geminiError && <p className="text-xs text-cherry">{geminiError}</p>}
          {activeGemini && <p className="text-xs text-turf-bright">{activeGemini.summary}</p>}
        </div>

        {/* Leaderboard Table */}
        <div className="war-panel chamfer overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead>
              <tr className="border-b border-war-border text-text-muted font-display text-xs uppercase tracking-wider">
                <th className="p-3.5 text-left">Rank</th>
                <th className="p-3.5 text-left">Player</th>
                <th className="p-3.5 text-left">Best Slot</th>
                <th className="p-3.5 text-right">{format} Numbers</th>
                <th className="p-3.5 text-right">Form Index</th>
                <th className="p-3.5 text-right">Popup</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((item, idx) => {
                const p = item.player
                const pos = getPositionRangeForFormat(p, format)
                return (
                  <tr
                    key={p.id}
                    className={`border-b border-war-border/60 last:border-0 hover:bg-war-elevated/60 transition-colors ${
                      idx === 0 ? 'bg-gold/10' : ''
                    }`}
                  >
                    <td className="p-3.5 font-display font-bold tabular-nums">
                      {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                    </td>
                    <td className="p-3.5">
                      <p className="font-display font-bold uppercase text-text-primary flex items-center gap-2">
                        {p.name}
                        {item.geminiDelta !== 0 && (
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${item.geminiDelta > 0 ? 'bg-turf-soft text-turf-bright' : 'bg-cherry-soft text-cherry'}`}>
                            {item.geminiDelta > 0 ? `+${item.geminiDelta}` : item.geminiDelta} AI
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {p.country} · {ROLE_LABELS[p.role]} · {item.geminiNote || p.eraSpan}
                      </p>
                    </td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 bg-turf-soft text-turf-bright font-display text-[11px] font-bold chamfer-sm">
                        {formatPosShort(pos.range)}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <p className="font-display font-bold text-gold tabular-nums">{item.primaryStat}</p>
                      <p className="text-[11px] text-text-muted tabular-nums">{item.secondaryStat}</p>
                    </td>
                    <td className="p-3.5 text-right font-display font-bold text-turf-bright tabular-nums">
                      {item.score}
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPopupPlayer(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-war-elevated hover:border-gold border border-war-border text-[11px] font-display font-bold uppercase chamfer-sm"
                      >
                        <FileBarChart2 className="h-3.5 w-3.5 text-gold" /> Records
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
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
