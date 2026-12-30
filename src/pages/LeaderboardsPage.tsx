import { useMemo, useState } from 'react'
import { Trophy, FileBarChart2, Flame, Shield, Sparkles } from 'lucide-react'
import { PLAYERS, ROLE_LABELS } from '../data/players'
import type { GameFormat, Player, ScoreBasis } from '../data/types'
import { formatPosShort, getActiveTraits, getPositionRangeForFormat } from '../engine/positions'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'

export function LeaderboardsPage() {
  const [limit, setLimit] = useState<10 | 20>(10)
  const [format, setFormat] = useState<GameFormat>('IPL')
  const [basis, setBasis] = useState<ScoreBasis>('ALL_TIME')
  const [category, setCategory] = useState<'BAT' | 'BOWL' | 'AR'>('BAT')
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)

  const eligible = useMemo(
    () => (basis === 'CURRENT_FORM' ? PLAYERS.filter((p) => p.activeInCurrentForm) : PLAYERS),
    [basis],
  )

  const ranked = useMemo(() => {
    const scored = eligible.map((p) => {
      const tr = getActiveTraits(p, basis)
      const r = p.records[format]
      let score = 0
      let primaryStat = ''
      let secondaryStat = ''

      if (category === 'BAT') {
        const traitScore =
          tr.batVsPace * 0.32 +
          tr.batVsSpin * 0.3 +
          (format === 'TEST' ? tr.patience * 0.28 + tr.powerHitting * 0.1 : tr.powerHitting * 0.28 + tr.patience * 0.1)
        const recBoost = Math.min(20, r.runs / (format === 'TEST' ? 500 : format === 'ODI' ? 600 : 350))
        score = traitScore + recBoost
        primaryStat = `${r.runs.toLocaleString()} runs`
        secondaryStat = `Avg ${r.matches ? r.avg : '—'} · SR ${r.matches ? r.sr : '—'}`
      } else if (category === 'BOWL') {
        const bestBowlTrait = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)
        const recBoost = Math.min(24, r.wickets / (format === 'TEST' ? 18 : 8))
        const roleBonus = p.role === 'BOWL' ? 10 : p.role === 'AR' ? 4 : -40
        score = bestBowlTrait + recBoost + roleBonus
        primaryStat = `${r.wickets} wkts`
        secondaryStat = r.econ > 0 ? `Econ ${r.econ} · Best ${r.bestBowl}` : '—'
      } else {
        const batAvg = (tr.batVsPace + tr.batVsSpin + (format === 'TEST' ? tr.patience : tr.powerHitting)) / 3
        const bowlMax = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)
        const arBonus = p.role === 'AR' ? 20 : -20
        score = Math.min(batAvg, bowlMax) * 0.65 + Math.max(batAvg, bowlMax) * 0.35 + tr.clutch * 0.15 + arBonus
        primaryStat = `${r.runs.toLocaleString()}r / ${r.wickets}w`
        secondaryStat = `SR ${r.matches ? r.sr : '—'} · Econ ${r.econ || '—'}`
      }

      return { player: p, score: Math.round(score * 10) / 10, primaryStat, secondaryStat }
    })

    const filtered =
      category === 'BOWL'
        ? scored.filter((x) => x.player.role === 'BOWL' || x.player.role === 'AR')
        : category === 'AR'
          ? scored.filter((x) => x.player.role === 'AR' || x.player.records[format].wickets >= 25)
          : scored.filter((x) => x.player.role !== 'BOWL')

    filtered.sort((a, b) => b.score - a.score)
    return filtered.slice(0, limit)
  }, [eligible, basis, format, category, limit])

  return (
    <main id="main" className="min-h-screen bg-transparent py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="war-panel chamfer p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
              <Trophy className="h-4 w-4" /> Top {limit} Rankings · 2006–Present
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase text-text-primary mt-1">
              Best Batters, Bowlers & All-Rounders
            </h1>
            <p className="text-xs text-text-muted mt-1">
              Switch Top 10 / Top 20, format, and score basis. Click any player for their instant 4-format Records Popup.
            </p>
          </div>

          <div className="flex gap-1.5">
            {([10, 20] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setLimit(n)}
                className={`px-4 py-2 font-display text-xs font-bold uppercase cursor-pointer chamfer-sm border ${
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
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-2.5 text-xs font-display font-bold uppercase cursor-pointer chamfer-sm border ${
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
                className={`flex-1 py-2.5 text-xs font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                  format === f ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex gap-1.5">
            {(['ALL_TIME', 'CURRENT_FORM'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBasis(b)}
                className={`flex-1 py-2.5 text-xs font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                  basis === b ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                {b === 'ALL_TIME' ? 'All-Time' : 'Current Form'}
              </button>
            ))}
          </div>
        </div>

        {/* Leaderboard Table */}
        <div className="war-panel chamfer overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-war-border text-text-muted font-display text-xs uppercase tracking-wider">
                <th className="p-3.5 text-left">Rank</th>
                <th className="p-3.5 text-left">Player</th>
                <th className="p-3.5 text-left">Best Slot</th>
                <th className="p-3.5 text-right">{format} Numbers</th>
                <th className="p-3.5 text-right">Rating Index</th>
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
                        {p.country} · {ROLE_LABELS[p.role]} · {p.eraSpan}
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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-war-elevated hover:border-gold border border-war-border text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm"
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
