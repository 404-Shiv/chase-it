import { useEffect, useMemo, useRef, useState } from 'react'
import { FastForward, Pause, Play, ArrowRight, SlidersHorizontal } from 'lucide-react'
import type { BattingIntent, BowlingPlan, IntentFrequency, MatchBallEvent, MatchSimulationResult } from '../data/types'
import { FORMAT_META } from '../data/indiaConditions'
import { MatchArena2D } from './MatchArena2D'
import { CelebrationBurst } from './CelebrationBurst'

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
  intentFrequency?: IntentFrequency
  initialIntent?: BattingIntent
  initialBowlPlan?: BowlingPlan
  onTacticChange?: (intent: BattingIntent, bowlPlan: BowlingPlan, over: number) => void
  onComplete: () => void
}

export type Speed = 4 | 8 | 16

const SPEED_MS: Record<Speed, number> = {
  4: 220,
  8: 105,
  16: 46,
}

const ORDINAL = ['1st', '2nd', '3rd', '4th']

interface FlatBall extends MatchBallEvent {
  innIndex: number
  innTeamName: string
  innShort: string
  oppShort: string
  isFollowOn?: boolean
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
  intentFrequency = 'ONCE',
  initialIntent = 'BALANCED',
  initialBowlPlan = 'BALANCED',
  onTacticChange,
  onComplete,
}: LiveScoreboardSimProps) {
  const isTest = match.format === 'TEST'

  // Flatten all logged innings into one continuous timeline (all 4 innings for 5-day Test!)
  const flatBalls = useMemo<FlatBall[]>(() => {
    const list: FlatBall[] = []
    match.innings.forEach((inn, idx) => {
      const innShort = inn.teamId === match.teamAId ? teamAShort : teamBShort
      const oppShort = inn.teamId === match.teamAId ? teamBShort : teamAShort
      for (const b of inn.ballLog) {
        list.push({
          ...b,
          innIndex: idx,
          innTeamName: inn.teamName,
          innShort,
          oppShort,
          isFollowOn: inn.isFollowOn,
        })
      }
    })
    return list
  }, [match, teamAShort, teamBShort])

  const [speed, setSpeed] = useState<Speed>(defaultSpeed)
  const [paused, setPaused] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [liveIntent, setLiveIntent] = useState<BattingIntent>(initialIntent)
  const [liveBowlPlan, setLiveBowlPlan] = useState<BowlingPlan>(initialBowlPlan)
  const [checkpointOpen, setCheckpointOpen] = useState(false)
  const [burstKey, setBurstKey] = useState(0)
  const [burstSize, setBurstSize] = useState<'small' | 'big'>('small')
  const [shakeOn, setShakeOn] = useState(false)
  const triggeredCheckpoints = useRef<Set<string>>(new Set())
  const finished = cursor >= flatBalls.length

  const checkpointStep = intentFrequency === 'EVERY_5' ? 5 : intentFrequency === 'EVERY_10' ? 10 : 0

  useEffect(() => {
    setCursor(0)
    setPaused(false)
    setCheckpointOpen(false)
    setBurstKey(0)
    triggeredCheckpoints.current = new Set()
  }, [match.id])

  // Trigger confetti burst & brief card shake on BIG events (SIX / WICKET / Finish)!
  useEffect(() => {
    if (finished && flatBalls.length > 0) {
      setBurstSize('big')
      setBurstKey((k) => k + 1)
      return
    }
    const ev = flatBalls[cursor]
    if (!ev) return
    if (ev.isSix || ev.isWicket) {
      setBurstSize(ev.isSix ? 'small' : 'small')
      setBurstKey((k) => k + 1)
      setShakeOn(true)
      const t = window.setTimeout(() => setShakeOn(false), 360)
      return () => window.clearTimeout(t)
    }
  }, [cursor, finished, flatBalls])

  useEffect(() => {
    if (paused || checkpointOpen) return
    if (finished) {
      if (showNextButton && !autoAdvance) return
      const doneTimer = window.setTimeout(onComplete, autoAdvance ? 550 : 320)
      return () => window.clearTimeout(doneTimer)
    }
    // Check if we crossed an over checkpoint (5 or 10 overs)
    if (checkpointStep > 0 && cursor > 0) {
      const ev = flatBalls[cursor]
      if (ev && ev.over > 0 && ev.over % checkpointStep === 0 && ev.ball === 1) {
        const key = `${ev.innIndex}-${ev.over}`
        if (!triggeredCheckpoints.current.has(key)) {
          triggeredCheckpoints.current.add(key)
          setCheckpointOpen(true)
          setPaused(true)
          return
        }
      }
    }
    const timer = window.setTimeout(() => {
      setCursor((c) => c + 1)
    }, SPEED_MS[speed])
    return () => window.clearTimeout(timer)
  }, [cursor, flatBalls, finished, speed, paused, checkpointOpen, checkpointStep, showNextButton, autoAdvance, onComplete])

  const safeIdx = Math.min(cursor, Math.max(0, flatBalls.length - 1))
  const current = flatBalls[safeIdx]
  const curInnIdx = current?.innIndex ?? 0
  const activeInn = match.innings[curInnIdx] ?? match.innings[match.innings.length - 1]
  const seenInInn = useMemo(
    () => flatBalls.slice(0, safeIdx + 1).filter((b) => b.innIndex === curInnIdx),
    [flatBalls, safeIdx, curInnIdx],
  )
  const recent6 = seenInInn.slice(-6)
  const [runsText, wktsText] = (current?.scoreText ?? '0/0').split('/')
  const runsNum = Number(runsText.replace('d', '')) || 0
  const oversPlayed = current ? current.over + current.ball / 6 : 0
  const crr = oversPlayed > 0.1 ? (runsNum / oversPlayed).toFixed(2) : '0.00'
  const winProb = current?.winProbAfter ?? 50

  // Compute live Lead/Trail/Target for Test or Chase
  const statusLine = useMemo(() => {
    if (finished) return match.marginText
    if (!isTest) {
      const target = match.target ?? (activeInn.runs + 1)
      const needed = Math.max(0, target - runsNum)
      const ballsLeft = Math.max(0, FORMAT_META[match.format].overs * 6 - Math.round(oversPlayed * 6))
      return `Need ${needed} runs off ${ballsLeft} balls · Target ${target}`
    }
    // Authentic Test Lead / Trail / Target calculation!
    const prevInns = match.innings.slice(0, curInnIdx)
    const teamTotals: Record<string, number> = {}
    for (const pi of prevInns) teamTotals[pi.teamId] = (teamTotals[pi.teamId] ?? 0) + pi.runs
    const myTotal = (teamTotals[activeInn.teamId] ?? 0) + runsNum
    const oppId = activeInn.teamId === match.teamAId ? match.teamBId : match.teamAId
    const oppTotal = teamTotals[oppId] ?? 0
    if (curInnIdx === 0) return `Day ${current?.day ?? 1} · ${current?.session ?? 'Morning'} Session`
    if (curInnIdx === 3) {
      const need = Math.max(0, oppTotal + 1 - myTotal)
      return `Target ${oppTotal - (teamTotals[activeInn.teamId] ?? 0) + 1} · Need ${need} more`
    }
    const diff = myTotal - oppTotal
    if (diff > 0) return `${current?.innShort} lead by ${diff} runs`
    if (diff < 0) return `${current?.innShort} trail by ${Math.abs(diff)} runs`
    return 'Scores level!'
  }, [finished, match, isTest, activeInn, runsNum, oversPlayed, curInnIdx, current])

  // Live player-by-player scorecard inside active innings
  const { liveBatters, liveBowlers } = useMemo(() => {
    const bat = new Map<string, { id: string; name: string; runs: number; balls: number; fours: number; sixes: number; out: boolean; dismissal: string }>()
    const bowl = new Map<string, { id: string; name: string; balls: number; runs: number; wickets: number }>()
    for (const b of seenInInn) {
      const inc = isTest ? 3 : 1
      const bt = bat.get(b.batterId) ?? { id: b.batterId, name: b.batterName, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, dismissal: 'not out' }
      bt.balls += inc
      bt.runs += b.runs
      if (b.isSix) bt.sixes += 1
      else if (b.isBoundary) bt.fours += 1
      if (b.isWicket) {
        bt.out = true
        bt.dismissal = `${b.wicketType ?? 'out'} b ${b.bowlerName}`
      }
      bat.set(b.batterId, bt)

      const bw = bowl.get(b.bowlerId) ?? { id: b.bowlerId, name: b.bowlerName, balls: 0, runs: 0, wickets: 0 }
      bw.balls += inc
      bw.runs += b.runs
      if (b.isWicket) bw.wickets += 1
      bowl.set(b.bowlerId, bw)
    }
    return { liveBatters: Array.from(bat.values()), liveBowlers: Array.from(bowl.values()) }
  }, [seenInInn, isTest])

  // Jump straight to start of an innings (great for Test matches!)
  function jumpToInnings(idx: number) {
    const first = flatBalls.findIndex((b) => b.innIndex === idx)
    if (first >= 0) setCursor(first)
  }

  return (
    <div className={`relative war-panel chamfer p-3 sm:p-6 space-y-3.5 sm:space-y-5 overflow-hidden ${shakeOn ? 'ci-shake' : ''}`}>
      <CelebrationBurst triggerKey={burstKey} intensity={burstSize} className="z-20" />
      <div className="cricket-rope-bar -mx-3 sm:-mx-6 -mt-3 sm:-mt-6 mb-1 sm:mb-2 rounded-none" />

      {/* Top Broadcast Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 pb-3 sm:pb-4 border-b border-war-border">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-widest text-gold">
            <span className={`h-2 w-2 rounded-full ${finished ? 'bg-text-primary' : 'bg-gold animate-pulse'}`} />
            {matchLabel ? `${matchLabel} · ` : ''}
            {isTest
              ? `5-Day Test · Day ${current?.day ?? 1} · ${current?.session ?? 'Morning'}`
              : `Live Scoreboard · ${match.format}`}
          </span>
          <p className="text-xs text-text-muted mt-0.5">
            {teamAShort} vs {teamBShort}
            {match.followOnEnforced ? ' · Follow-On (f/o) Enforced!' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {([4, 8, 16] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={`px-3 py-1.5 font-display text-xs font-bold uppercase chamfer-sm border ${
                speed === s ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border hover:border-gold'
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
                setCursor(flatBalls.length)
                if (!showNextButton) onComplete()
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-text-primary text-war font-display text-xs font-bold uppercase chamfer-sm"
            >
              <FastForward className="h-3.5 w-3.5" /> Skip
            </button>
          )}
          {(finished || showNextButton) && (
            <button
              type="button"
              onClick={onComplete}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-gold text-white font-display text-xs font-bold uppercase chamfer-sm"
            >
              {nextLabel} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Innings Tabs for 5-Day Test */}
      {isTest && match.innings.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {match.innings.map((inn, idx) => {
            const hasLogs = flatBalls.some((b) => b.innIndex === idx)
            const active = curInnIdx === idx
            return (
              <button
                key={idx}
                type="button"
                disabled={!hasLogs}
                onClick={() => jumpToInnings(idx)}
                className={`px-3 py-1.5 text-[11px] font-display font-bold uppercase chamfer-sm border disabled:opacity-40 ${
                  active ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {ORDINAL[idx] ?? `#${idx + 1}`} Inn{inn.isFollowOn ? ' (f/o)' : ''}{' '}
                {idx < curInnIdx || finished ? `· ${inn.runs}/${inn.wickets}${inn.declared ? 'd' : ''}` : ''}
              </button>
            )
          })}
        </div>
      )}

      {/* Tactical Checkpoint Overlay (Every 5 / 10 Overs) */}
      {checkpointOpen && !finished && current && (
        <div className="rounded-xl border-2 border-gold bg-turf-soft p-4 space-y-3 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-xs sm:text-sm font-extrabold uppercase text-gold flex items-center gap-1.5">
              <SlidersHorizontal className="h-4 w-4" />
              Over {current.over} Tactical Checkpoint ({intentFrequency === 'EVERY_5' ? 'Every 5 Overs' : 'Every 10 Overs'})
            </p>
            <span className="font-display text-[11px] font-bold text-text-primary tabular-nums">
              {current.innShort} {runsNum}/{wktsText ?? 0}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1.5">
              <p className="font-display text-[10px] font-bold uppercase text-text-muted">Batting Intent</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setLiveIntent(i)}
                    className={`py-1.5 font-display text-[10px] font-bold uppercase chamfer-sm border ${
                      liveIntent === i ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                    }`}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-[10px] font-bold uppercase text-text-muted">Bowling Plan</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setLiveBowlPlan(b)}
                    className={`py-1.5 font-display text-[10px] font-bold uppercase chamfer-sm border ${
                      liveBowlPlan === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onTacticChange?.(liveIntent, liveBowlPlan, current.over)
                setCheckpointOpen(false)
                setPaused(false)
              }}
              className="rounded-lg bg-gold px-4 py-2 font-display text-xs font-bold uppercase text-white hover:bg-gold-bright"
            >
              Apply Tactics &amp; Resume →
            </button>
          </div>
        </div>
      )}

      {/* Live 2-D Animated Cricket Ground */}
      <MatchArena2D
        event={current}
        ballTick={safeIdx}
        speed={speed}
        paused={paused || checkpointOpen}
        finished={finished}
        battingShort={current?.innShort ?? teamBShort}
        bowlingShort={current?.oppShort ?? teamAShort}
        marginText={match.marginText}
        isTest={isTest}
      />

      {/* Main Score & Match Situation */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-5 items-center">
        <div className="md:col-span-5 bg-war border border-war-border p-3 sm:p-4 chamfer-sm text-center">
          <p className="font-display text-[11px] sm:text-xs font-bold uppercase tracking-widest text-text-muted">
            {current?.innShort ?? teamBShort}
            {isTest ? ` · ${ORDINAL[curInnIdx] ?? ''} Inn${current?.isFollowOn ? ' (f/o)' : ''}` : ''}
          </p>
          <p className="font-display text-4xl sm:text-5xl font-extrabold text-text-primary tabular-nums leading-none mt-1.5 sm:mt-2">
            {runsNum}<span className="text-gold">/{wktsText ?? 0}</span>
          </p>
          <p className="mt-1.5 sm:mt-2 font-display text-[11px] sm:text-xs uppercase tracking-wider text-gold tabular-nums">
            Overs {current ? `${current.over}.${current.ball}` : '0.0'} · RR {crr}
          </p>
        </div>

        <div className="md:col-span-7 space-y-3">
          <div className="bg-war-elevated border border-war-border p-3 chamfer-sm text-center">
            <p className="font-display text-sm sm:text-base font-bold uppercase text-text-primary">
              {statusLine}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-war border border-war-border px-3.5 py-2 chamfer-sm text-xs">
            <span><span className="text-text-muted mr-1">BAT:</span><strong className="font-display uppercase">{current?.batterName ?? '—'}</strong></span>
            <span><span className="text-text-muted mr-1">BOWL:</span><strong className="font-display uppercase text-gold">{current?.bowlerName ?? '—'}</strong></span>
            {current && (
              <span
                key={`badge-${safeIdx}`}
                className={`ci-stamp px-2.5 py-0.5 font-display font-bold uppercase text-[10px] chamfer-sm ${current.declared ? 'bg-text-primary text-war' : current.isWicket ? 'bg-text-primary text-war' : current.isSix || current.isBoundary ? 'bg-gold text-white' : 'bg-war-elevated text-text-primary'}`}
              >
                {current.declared ? 'DECLARED!' : current.isWicket ? 'WICKET!' : current.isSix ? 'SIX!' : current.isBoundary ? 'FOUR!' : `${current.runs} RUN`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-display uppercase tracking-wider text-text-muted">Recent:</span>
            <div className="flex gap-1.5">
              {recent6.map((b, i) => (
                <span key={i} className={`h-7 w-7 flex items-center justify-center font-display text-xs font-bold chamfer-sm ${b.declared ? 'bg-text-primary text-war' : b.isWicket ? 'bg-text-primary text-war' : b.isSix || b.isBoundary ? 'bg-gold text-white' : 'bg-war border border-war-border text-text-primary'}`}>
                  {b.declared ? 'D' : b.isWicket ? 'W' : b.runs === 0 ? '•' : b.runs}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Commentary + Momentum Bar */}
      <div className="space-y-2">
        <p className="text-xs sm:text-sm text-text-primary bg-war border border-war-border px-3.5 py-2 chamfer-sm">
          {finished ? `RESULT: ${match.marginText} · PoM: ${match.playerOfMatch}` : current?.commentary ?? 'Match starting…'}
        </p>
        <div className="h-2 bg-war-elevated overflow-hidden rounded-full">
          <div className="h-full bg-gold transition-all duration-100" style={{ width: `${winProb}%` }} />
        </div>
      </div>

      {/* Live Player-by-Player Scoreboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-war-border/70">
        <div className="bg-war border border-war-border p-3 chamfer-sm overflow-x-auto">
          <p className="font-display text-[10px] font-bold uppercase tracking-widest text-gold mb-2">
            Live Batting ({current?.innShort ?? teamBShort})
          </p>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/60">
                <th className="py-1 text-left">Batter</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">B</th>
                <th className="py-1 text-right">4/6</th>
              </tr>
            </thead>
            <tbody>
              {liveBatters.slice(-7).map((b) => (
                <tr key={b.id} className={`border-b border-war-border/30 last:border-0 ${current?.batterId === b.id && !finished ? 'bg-turf-soft' : ''}`}>
                  <td className="py-1 pr-2">
                    <span className="font-medium text-text-primary">
                      {b.name}{current?.batterId === b.id && !finished ? '*' : ''}
                    </span>
                    <span className="ml-1.5 text-[10px] text-text-muted">{b.out ? b.dismissal : 'batting'}</span>
                  </td>
                  <td className="py-1 text-right font-display font-bold text-gold tabular-nums">{b.runs}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{b.balls}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{b.fours}/{b.sixes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-war border border-war-border p-3 chamfer-sm overflow-x-auto">
          <p className="font-display text-[10px] font-bold uppercase tracking-widest text-text-primary mb-2">
            Live Bowling ({current?.oppShort ?? teamAShort})
          </p>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/60">
                <th className="py-1 text-left">Bowler</th>
                <th className="py-1 text-right">O</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">W</th>
              </tr>
            </thead>
            <tbody>
              {liveBowlers.slice(-6).map((w) => (
                <tr key={w.id} className={`border-b border-war-border/30 last:border-0 ${current?.bowlerId === w.id && !finished ? 'bg-war-elevated' : ''}`}>
                  <td className="py-1 pr-2 font-medium text-text-primary">
                    {w.name}{current?.bowlerId === w.id && !finished ? '*' : ''}
                  </td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{Math.floor(w.balls / 6)}.{w.balls % 6}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{w.runs}</td>
                  <td className="py-1 text-right font-display font-bold text-gold tabular-nums">{w.wickets}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
