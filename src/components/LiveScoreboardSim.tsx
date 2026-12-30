import { useEffect, useMemo, useState } from 'react'
import { FastForward, Pause, Play, ArrowRight } from 'lucide-react'
import type { MatchSimulationResult } from '../data/types'
import { FORMAT_META } from '../data/indiaConditions'

interface LiveScoreboardSimProps {
  match: MatchSimulationResult
  teamBShort: string
  teamAShort: string
  defaultSpeed?: Speed
  canSkip?: boolean
  matchLabel?: string
  showNextButton?: boolean
  autoAdvance?: boolean
  nextLabel?: string
  onComplete: () => void
}

export type Speed = 4 | 8 | 16

const SPEED_MS: Record<Speed, number> = {
  4: 220,
  8: 105,
  16: 46,
}

export function LiveScoreboardSim({
  match,
  teamBShort,
  teamAShort,
  defaultSpeed = 16,
  canSkip = true,
  matchLabel,
  showNextButton = false,
  autoAdvance = true,
  nextLabel = 'Next Match',
  onComplete,
}: LiveScoreboardSimProps) {
  const chaseInnings = match.innings[match.innings.length - 1]
  const balls = chaseInnings.ballLog
  const [speed, setSpeed] = useState<Speed>(defaultSpeed)
  const [paused, setPaused] = useState(false)
  const [cursor, setCursor] = useState(0)
  const finished = cursor >= balls.length

  useEffect(() => {
    setCursor(0)
    setPaused(false)
  }, [match.id])

  useEffect(() => {
    if (paused) return
    if (finished) {
      if (showNextButton && !autoAdvance) return
      const doneTimer = window.setTimeout(onComplete, autoAdvance ? 550 : 320)
      return () => window.clearTimeout(doneTimer)
    }
    const timer = window.setTimeout(() => {
      setCursor((c) => c + 1)
    }, SPEED_MS[speed])
    return () => window.clearTimeout(timer)
  }, [cursor, balls.length, finished, speed, paused, showNextButton, onComplete])

  const safeIdx = Math.min(cursor, Math.max(0, balls.length - 1))
  const current = balls[safeIdx]
  const seen = useMemo(() => balls.slice(0, safeIdx + 1), [balls, safeIdx])
  const recent6 = seen.slice(-6)
  const legalBalls = Math.min(safeIdx + 1, chaseInnings.balls)
  const maxBalls = match.format === 'TEST' ? 420 : FORMAT_META[match.format].overs * 6
  const ballsLeft = Math.max(0, maxBalls - legalBalls)
  const [runsText, wktsText] = (current?.scoreText ?? '0/0').split('/')
  const runsNum = Number(runsText) || 0
  const target = match.target ?? (chaseInnings.runs + 1)
  const needed = Math.max(0, target - runsNum)
  const crr = legalBalls > 0 ? ((runsNum * 6) / legalBalls).toFixed(2) : '0.00'
  const rrr = ballsLeft > 0 ? ((needed * 6) / ballsLeft).toFixed(2) : '0.00'
  const winProb = current?.winProbAfter ?? 50

  // Compute LIVE person-by-person batting & bowling scoreboard directly from balls seen so far!
  const { liveBatters, liveBowlers } = useMemo(() => {
    const bat = new Map<string, { id: string; name: string; runs: number; balls: number; fours: number; sixes: number; out: boolean; dismissal: string }>()
    const bowl = new Map<string, { id: string; name: string; balls: number; runs: number; wickets: number }>()
    for (const b of seen) {
      const bt = bat.get(b.batterId) ?? { id: b.batterId, name: b.batterName, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, dismissal: 'not out' }
      bt.balls += 1
      bt.runs += b.runs
      if (b.isSix) bt.sixes += 1
      else if (b.isBoundary) bt.fours += 1
      if (b.isWicket) {
        bt.out = true
        bt.dismissal = `${b.wicketType ?? 'out'} b ${b.bowlerName}`
      }
      bat.set(b.batterId, bt)

      const bw = bowl.get(b.bowlerId) ?? { id: b.bowlerId, name: b.bowlerName, balls: 0, runs: 0, wickets: 0 }
      bw.balls += 1
      bw.runs += b.runs
      if (b.isWicket) bw.wickets += 1
      bowl.set(b.bowlerId, bw)
    }
    return {
      liveBatters: Array.from(bat.values()),
      liveBowlers: Array.from(bowl.values()),
    }
  }, [seen])

  return (
    <div className="war-panel chamfer p-4 sm:p-6 space-y-5 border-turf/60 overflow-hidden">
      {/* Broadcast Boundary Rope Strip */}
      <div className="cricket-rope-bar -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 mb-2 rounded-none" />
      {/* Top Broadcast Bar: 4X, 8X, 16X, SKIP, Next Match */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-war-border">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-widest text-turf-bright">
            <span className={`h-2 w-2 rounded-full ${finished ? 'bg-gold' : 'bg-cherry animate-pulse'}`} />
            {matchLabel ? `${matchLabel} · ` : ''}Live Scoreboard · {match.format}
          </span>
          <p className="text-xs text-text-muted mt-0.5">
            {teamAShort} set {target - 1} · {teamBShort} chasing {target}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {([4, 8, 16] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={`px-3 py-1.5 font-display text-xs font-bold uppercase chamfer-sm border ${
                speed === s ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border hover:text-text-primary'
              }`}
            >
              {s}X
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="p-1.5 bg-war-elevated border border-war-border text-text-primary chamfer-sm"
            aria-label={paused ? 'Resume scoreboard' : 'Pause scoreboard'}
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          {canSkip && !finished && (
            <button
              type="button"
              onClick={() => {
                setCursor(balls.length)
                if (!showNextButton) onComplete()
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-turf text-war font-display text-xs font-bold uppercase chamfer-sm"
            >
              <FastForward className="h-3.5 w-3.5" /> Skip
            </button>
          )}
          {!canSkip && !finished && (
            <span className="px-2.5 py-1.5 bg-war border border-war-border text-[10px] font-display uppercase text-text-muted chamfer-sm">
              AI Match
            </span>
          )}
          {(finished || showNextButton) && (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-cyan text-war font-display text-xs font-bold uppercase chamfer-sm"
            >
              {nextLabel} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Score & Rate Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-5 bg-war border border-war-border p-4 chamfer-sm text-center">
          <p className="font-display text-xs font-bold uppercase tracking-widest text-text-muted">
            {teamBShort} {current?.day ? `· Day ${current.day}` : ''}
          </p>
          <p className="font-display text-5xl font-bold text-text-primary tabular-nums leading-none mt-2">
            {runsNum}<span className="text-cherry">/{wktsText ?? 0}</span>
          </p>
          <p className="mt-2 font-display text-xs uppercase tracking-wider text-gold tabular-nums">
            Overs {current ? `${current.over}.${current.ball}` : '0.0'} · Target {target}
          </p>
          {finished && (
            <p className="mt-2 text-xs font-display font-bold uppercase text-turf-bright">
              {match.marginText}
            </p>
          )}
        </div>

        <div className="md:col-span-7 space-y-3">
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="bg-war border border-war-border p-2.5 chamfer-sm">
              <p className="font-display text-lg font-bold text-turf-bright tabular-nums">{needed}</p>
              <p className="text-[10px] uppercase text-text-muted">Need</p>
            </div>
            <div className="bg-war border border-war-border p-2.5 chamfer-sm">
              <p className="font-display text-lg font-bold text-cyan tabular-nums">{ballsLeft}</p>
              <p className="text-[10px] uppercase text-text-muted">Balls Left</p>
            </div>
            <div className="bg-war border border-war-border p-2.5 chamfer-sm">
              <p className="font-display text-lg font-bold text-gold tabular-nums">{crr} / {rrr}</p>
              <p className="text-[10px] uppercase text-text-muted">CRR / RRR</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-war-elevated/70 border border-war-border px-3.5 py-2 chamfer-sm text-xs">
            <span><span className="text-text-muted mr-1">BAT:</span><strong className="font-display uppercase">{current?.batterName ?? '—'}</strong></span>
            <span><span className="text-text-muted mr-1">BOWL:</span><strong className="font-display uppercase text-cyan">{current?.bowlerName ?? '—'}</strong></span>
            {current && (
              <span className={`px-2 py-0.5 font-display font-bold uppercase text-[10px] chamfer-sm ${current.isWicket ? 'bg-cherry text-white' : current.isSix ? 'bg-gold text-war' : current.isBoundary ? 'bg-turf text-war' : 'bg-war text-text-muted'}`}>
                {current.isWicket ? 'WICKET!' : current.isSix ? 'SIX!' : current.isBoundary ? 'FOUR!' : `${current.runs} RUN`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-display uppercase tracking-wider text-text-muted">Last 6:</span>
            <div className="flex gap-1.5">
              {recent6.map((b, i) => (
                <span key={i} className={`h-7 w-7 flex items-center justify-center font-display text-xs font-bold chamfer-sm ${b.isWicket ? 'bg-cherry text-white' : b.isSix ? 'bg-gold text-war' : b.isBoundary ? 'bg-turf text-war' : 'bg-war border border-war-border text-text-primary'}`}>
                  {b.isWicket ? 'W' : b.runs === 0 ? '•' : b.runs}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Commentary + Win Prob */}
      <div className="space-y-2">
        <p className="text-xs sm:text-sm text-text-primary bg-war border border-war-border px-3.5 py-2 chamfer-sm">
          {finished ? `RESULT: ${match.marginText} · PoM: ${match.playerOfMatch}` : current?.commentary ?? 'Match starting…'}
        </p>
        <div className="h-2 bg-war overflow-hidden rounded-full">
          <div className="h-full bg-gradient-to-r from-turf to-gold transition-all duration-100" style={{ width: `${winProb}%` }} />
        </div>
      </div>

      {/* LIVE Player-by-Player Scoreboard (Shown Right Inside the Match!) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-war-border/70">
        <div className="bg-war border border-war-border p-3 chamfer-sm overflow-x-auto">
          <p className="font-display text-[10px] font-bold uppercase tracking-widest text-gold mb-2">
            Live Batting Scoreboard ({teamBShort})
          </p>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/60">
                <th className="py-1 text-left">Batter</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">B</th>
                <th className="py-1 text-right">4/6</th>
                <th className="py-1 text-right">SR</th>
              </tr>
            </thead>
            <tbody>
              {liveBatters.map((b) => (
                <tr key={b.id} className={`border-b border-war-border/30 last:border-0 ${current?.batterId === b.id && !finished ? 'bg-turf-soft/45' : ''}`}>
                  <td className="py-1 pr-2">
                    <span className="font-medium text-text-primary">
                      {b.name}{current?.batterId === b.id && !finished ? '*' : ''}
                    </span>
                    <span className="ml-1.5 text-[10px] text-text-muted">{b.out ? b.dismissal : 'batting'}</span>
                  </td>
                  <td className="py-1 text-right font-display font-bold text-gold tabular-nums">{b.runs}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{b.balls}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{b.fours}/{b.sixes}</td>
                  <td className="py-1 text-right text-turf-bright tabular-nums">
                    {b.balls > 0 ? ((b.runs * 100) / b.balls).toFixed(0) : '0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-war border border-war-border p-3 chamfer-sm overflow-x-auto">
          <p className="font-display text-[10px] font-bold uppercase tracking-widest text-cyan mb-2">
            Live Bowling Scoreboard ({teamAShort})
          </p>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/60">
                <th className="py-1 text-left">Bowler</th>
                <th className="py-1 text-right">O</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">W</th>
                <th className="py-1 text-right">Econ</th>
              </tr>
            </thead>
            <tbody>
              {liveBowlers.map((w) => (
                <tr key={w.id} className={`border-b border-war-border/30 last:border-0 ${current?.bowlerId === w.id && !finished ? 'bg-cyan-soft/45' : ''}`}>
                  <td className="py-1 pr-2 font-medium text-text-primary">
                    {w.name}{current?.bowlerId === w.id && !finished ? '*' : ''}
                  </td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{Math.floor(w.balls / 6)}.{w.balls % 6}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{w.runs}</td>
                  <td className="py-1 text-right font-display font-bold text-cyan tabular-nums">{w.wickets}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">
                    {w.balls > 0 ? ((w.runs * 6) / w.balls).toFixed(1) : '0.0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
