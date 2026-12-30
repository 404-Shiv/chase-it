import { useEffect, useMemo, useState } from 'react'
import { Trophy, FileBarChart2, Flame, Shield, Sparkles } from 'lucide-react'
import { PLAYERS, ROLE_LABELS } from '../data/players'
import type { GameFormat, Player, ScoreBasis } from '../data/types'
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

export function LeaderboardsPage() {
  const [limit, setLimit] = useState<10 | 20>(10)
  const [format, setFormat] = useState<GameFormat>('IPL')
  const [basis, setBasis] = useState<ScoreBasis>('CURRENT_FORM')
  const [category, setCategory] = useState<'BAT' | 'BOWL' | 'AR'>('BAT')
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

  return (
    <main id="main" className="min-h-screen bg-transparent py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="war-panel chamfer p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
              <Trophy className="h-4 w-4" /> Top {limit} {format} Rankings
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-text-primary mt-1">
              Best Batters, Bowlers & All-Rounders
            </h1>
            <p className="text-xs text-text-muted mt-1">
              Ranked by true {format} efficiency (Avg, SR, Economy & Wkts/Match). Click any player for their 4-format Records Popup.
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
                    category === c.id ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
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
                  format === f ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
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

        <div className="war-panel chamfer overflow-x-auto">
          <table className="w-full text-sm min-w-[580px]">
            <thead>
              <tr className="border-b border-war-border text-text-muted font-display text-xs uppercase tracking-wider">
                <th className="p-3.5 text-left">Rank</th>
                <th className="p-3.5 text-left">Player</th>
                <th className="p-3.5 text-left">Best Slot</th>
                <th className="p-3.5 text-right">{format} Numbers</th>
                <th className="p-3.5 text-right">Rating</th>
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
