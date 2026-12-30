import { useState } from 'react'
import { Flame, Shield, Zap, Sparkles } from 'lucide-react'
import type { TournamentStatsCorner } from '../engine/roomEngine'

interface StatsCornerProps {
  stats: TournamentStatsCorner
  matchesCompleted: number
  totalMatches: number
}

type Tab = 'RUNS' | 'WICKETS' | 'SIXES' | 'MVP'

export function StatsCorner({ stats, matchesCompleted, totalMatches }: StatsCornerProps) {
  const [tab, setTab] = useState<Tab>('RUNS')

  const rows =
    tab === 'RUNS'
      ? stats.topRuns
      : tab === 'WICKETS'
        ? stats.topWickets
        : tab === 'SIXES'
          ? stats.topSixes
          : stats.topMvp

  const unitLabel =
    tab === 'RUNS' ? 'Runs' : tab === 'WICKETS' ? 'Wkts' : tab === 'SIXES' ? '6s' : 'Pts'

  return (
    <div className="war-panel chamfer p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-war-border">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
            Stats Corner · Top 10 (From Match #1)
          </p>
          <p className="text-[11px] text-text-muted">
            Updated live across {matchesCompleted} of {totalMatches} matches
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {([
            { id: 'RUNS', label: 'Runs', icon: Flame },
            { id: 'WICKETS', label: 'Wickets', icon: Shield },
            { id: 'SIXES', label: 'Sixes', icon: Zap },
            { id: 'MVP', label: 'MVP', icon: Sparkles },
          ] as const).map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-display font-bold uppercase chamfer-sm border ${
                  tab === t.id ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                <Icon className="h-3 w-3" /> {t.label}
              </button>
            )
          })}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-text-muted">Stats populate as soon as Match #1 finishes.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
          {rows.map((r, i) => (
            <div
              key={`${r.teamName}-${r.name}-${i}`}
              className={`flex items-center justify-between gap-2 px-3 py-2 border chamfer-sm ${
                i === 0 ? 'bg-gold/10 border-gold/50' : 'bg-war border-war-border/70'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display font-bold text-text-muted w-5 tabular-nums">
                  {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}
                </span>
                <div className="min-w-0">
                  <p className="font-display font-bold text-text-primary truncate">{r.name}</p>
                  <p className="text-[10px] text-text-muted truncate">{r.teamName}</p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display font-bold text-gold tabular-nums">
                  {r.value} <span className="text-[10px] font-normal text-text-muted">{unitLabel}</span>
                </p>
                <p className="text-[10px] text-turf-bright tabular-nums">{r.secondary}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
