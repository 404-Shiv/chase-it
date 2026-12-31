import { useMemo, useState } from 'react'
import { Flame, Shield, Zap, Sparkles, Star } from 'lucide-react'
import type { MatchSimulationResult } from '../data/types'
import { computeStatsCorner } from '../engine/roomEngine'

interface StatsCornerProps {
  matches: MatchSimulationResult[]
  totalMatches: number
  /** Player's own team name(s) — highlighted everywhere & default for Team Top 10! */
  highlightTeamNames?: string[]
  /** Optional list of all team names for the "Team Top 10" selector */
  allTeamNames?: string[]
}

type Tab = 'RUNS' | 'WICKETS' | 'SIXES' | 'MVP'

/**
 * Dual-view Stats Corner:
 * 1. WHOLE TOURNAMENT Top 10 (all teams combined, with YOUR team's players highlighted!)
 * 2. PARTICULAR TEAM Top 10 (filter down to any specific team's Top 10!)
 */
export function StatsCorner({
  matches,
  totalMatches,
  highlightTeamNames = [],
  allTeamNames = [],
}: StatsCornerProps) {
  const [tab, setTab] = useState<Tab>('RUNS')
  const [scope, setScope] = useState<'ALL' | 'TEAM'>('ALL')
  const defaultTeam = highlightTeamNames[0] ?? allTeamNames[0] ?? ''
  const [selectedTeam, setSelectedTeam] = useState<string>(defaultTeam)

  const teamOptions = useMemo(() => {
    if (allTeamNames.length > 0) return allTeamNames
    const set = new Set<string>()
    for (const m of matches) {
      set.add(m.teamAName)
      set.add(m.teamBName)
    }
    return Array.from(set)
  }, [allTeamNames, matches])

  const activeTeam = selectedTeam || teamOptions[0] || ''

  const stats = useMemo(() => {
    if (scope === 'ALL' || !activeTeam) return computeStatsCorner(matches)
    // Filter aggregates strictly to the chosen team
    const batAgg = new Map<string, { name: string; teamName: string; runs: number; outs: number; sixes: number; fours: number }>()
    const bowlAgg = new Map<string, { name: string; teamName: string; wickets: number; runs: number; balls: number }>()

    for (const m of matches) {
      for (const inn of m.innings) {
        const oppName = inn.teamId === m.teamAId ? m.teamBName : m.teamAName
        if (inn.teamName === activeTeam) {
          for (const b of inn.battingCard) {
            const prev = batAgg.get(b.playerId) ?? { name: b.name, teamName: inn.teamName, runs: 0, outs: 0, sixes: 0, fours: 0 }
            prev.runs += b.runs
            prev.outs += b.out ? 1 : 0
            prev.sixes += b.sixes
            prev.fours += b.fours
            batAgg.set(b.playerId, prev)
          }
        }
        if (oppName === activeTeam) {
          for (const w of inn.bowlingCard) {
            const prev = bowlAgg.get(w.playerId) ?? { name: w.name, teamName: oppName, wickets: 0, runs: 0, balls: 0 }
            prev.wickets += w.wickets
            prev.runs += w.runs
            prev.balls += w.balls
            bowlAgg.set(w.playerId, prev)
          }
        }
      }
    }

    const bats = Array.from(batAgg.values())
    const bowls = Array.from(bowlAgg.values())
    const mvpMap = new Map<string, { name: string; teamName: string; pts: number }>()
    for (const b of bats) mvpMap.set(b.name, { name: b.name, teamName: b.teamName, pts: b.runs + b.sixes * 2.5 + b.fours * 1.2 })
    for (const w of bowls) {
      const prev = mvpMap.get(w.name) ?? { name: w.name, teamName: w.teamName, pts: 0 }
      prev.pts += w.wickets * 24
      mvpMap.set(w.name, prev)
    }

    return {
      topRuns: [...bats].sort((a, b) => b.runs - a.runs).slice(0, 10).map((b) => ({ name: b.name, teamName: b.teamName, value: b.runs, secondary: `Avg ${(b.runs / Math.max(1, b.outs)).toFixed(1)}` })),
      topWickets: [...bowls].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs).slice(0, 10).map((w) => ({ name: w.name, teamName: w.teamName, value: w.wickets, secondary: `Econ ${((w.runs * 6) / Math.max(1, w.balls)).toFixed(1)}` })),
      topSixes: [...bats].sort((a, b) => b.sixes - a.sixes).slice(0, 10).map((b) => ({ name: b.name, teamName: b.teamName, value: b.sixes, secondary: `${b.runs} runs` })),
      topMvp: Array.from(mvpMap.values()).sort((a, b) => b.pts - a.pts).slice(0, 10).map((m) => ({ name: m.name, teamName: m.teamName, value: Math.round(m.pts), secondary: 'MVP pts' })),
    }
  }, [matches, scope, activeTeam])

  const rows =
    tab === 'RUNS'
      ? stats.topRuns
      : tab === 'WICKETS'
        ? stats.topWickets
        : tab === 'SIXES'
          ? stats.topSixes
          : stats.topMvp

  const unitLabel = tab === 'RUNS' ? 'Runs' : tab === 'WICKETS' ? 'Wkts' : tab === 'SIXES' ? '6s' : 'Pts'
  const highlightSet = useMemo(() => new Set(highlightTeamNames), [highlightTeamNames])

  return (
    <div className="war-panel chamfer p-3 sm:p-5 space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-war-border">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
            {scope === 'ALL' ? 'Whole Tournament · Top 10' : `${activeTeam} · Team Top 10`}
          </p>
          <p className="text-[11px] text-text-muted">
            {matches.length} of {totalMatches} matches completed {highlightTeamNames.length > 0 && '· ★ = Your Team'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Scope Toggle: Whole Tournament vs Particular Team */}
          <button
            type="button"
            onClick={() => setScope('ALL')}
            className={`px-3 py-1.5 text-[10px] font-display font-bold uppercase chamfer-sm border ${
              scope === 'ALL' ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
            }`}
          >
            All Teams Top 10
          </button>
          <button
            type="button"
            onClick={() => setScope('TEAM')}
            className={`px-3 py-1.5 text-[10px] font-display font-bold uppercase chamfer-sm border ${
              scope === 'TEAM' ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
            }`}
          >
            Team Top 10
          </button>
        </div>
      </div>

      {/* Team Picker + Stat Category Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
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
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] font-display font-bold uppercase chamfer-sm border ${
                  tab === t.id ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'
                }`}
              >
                <Icon className="h-3 w-3" /> {t.label}
              </button>
            )
          })}
        </div>

        {scope === 'TEAM' && teamOptions.length > 0 && (
          <select
            value={activeTeam}
            onChange={(e) => setSelectedTeam(e.target.value)}
            aria-label="Choose team for Team Top 10"
            className="bg-war border border-gold/60 px-3 py-1.5 text-xs font-display font-bold uppercase text-text-primary chamfer-sm"
          >
            {teamOptions.map((name) => (
              <option key={name} value={name}>
                {highlightSet.has(name) ? `★ ${name} (Your Team)` : name}
              </option>
            ))}
          </select>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-text-muted">Stats populate as soon as Match #1 finishes.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {rows.map((r, i) => {
            const isMine = highlightSet.has(r.teamName)
            return (
              <div
                key={`${r.teamName}-${r.name}-${i}`}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 border chamfer-sm transition-colors ${
                  isMine
                    ? 'bg-gold/18 border-gold ring-1 ring-gold/60'
                    : i === 0
                      ? 'bg-war-elevated border-text-primary/40'
                      : 'bg-war border-war-border/70'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display font-bold text-text-muted w-6 tabular-nums">
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`}
                  </span>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-text-primary truncate flex items-center gap-1">
                      {isMine && <Star className="h-3 w-3 text-gold fill-gold shrink-0" />}
                      {r.name}
                    </p>
                    <p className="text-[10px] text-text-muted truncate">{r.teamName}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-display font-bold text-gold tabular-nums">
                    {r.value} <span className="text-[10px] font-normal text-text-muted">{unitLabel}</span>
                  </p>
                  <p className="text-[10px] text-text-primary/80 tabular-nums">{r.secondary}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
