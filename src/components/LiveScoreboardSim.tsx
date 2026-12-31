import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BarChart3, ChevronDown, ChevronUp, FastForward, Pause, Play, SlidersHorizontal } from 'lucide-react'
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

const INTENT_OPTS: Array<{ value: BattingIntent; label: string }> = [
  { value: 'DEFEND', label: 'DEF' },
  { value: 'BALANCED', label: 'BAL' },
  { value: 'ATTACK', label: 'ATK' },
]

const BOWL_OPTS: Array<{ value: BowlingPlan; label: string }> = [
  { value: 'CONTAIN', label: 'CON' },
  { value: 'BALANCED', label: 'BAL' },
  { value: 'STRIKE', label: 'STR' },
]

interface FlatBall extends MatchBallEvent {
  innIndex: number
  innTeamName: string
  innShort: string
  oppShort: string
  isFollowOn?: boolean
}

function shortPlayerName(name: string | undefined): string {
  if (!name) return '—'
  const parts = name.trim().split(/\s+/)
  if (parts.length <= 1) return name.slice(0, 12)
  return parts[parts.length - 1].slice(0, 12)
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
  const [showCard, setShowCard] = useState(false)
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
    setShowCard(false)
    triggeredCheckpoints.current = new Set()
  }, [match.id])

  // Keep tactic state synced if parent updates initial values for a new match
  useEffect(() => {
    setLiveIntent(initialIntent)
    setLiveBowlPlan(initialBowlPlan)
  }, [match.id, initialIntent, initialBowlPlan])

  // Trigger stadium broadcast VFX burst & brief shake on BIG events (SIX / WICKET / Finish)!
  useEffect(() => {
    if (finished && flatBalls.length > 0) {
      setBurstSize('big')
      setBurstKey((k) => k + 1)
      return
    }
    const ev = flatBalls[cursor]
    if (!ev) return
    if (ev.isSix || ev.isWicket) {
      setBurstSize('small')
      setBurstKey((k) => k + 1)
      setShakeOn(true)
      const t = window.setTimeout(() => setShakeOn(false), 320)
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
      return `Need ${needed} off ${ballsLeft} · Tgt ${target}`
    }
    // Authentic Test Lead / Trail / Target calculation!
    const prevInns = match.innings.slice(0, curInnIdx)
    const teamTotals: Record<string, number> = {}
    for (const pi of prevInns) teamTotals[pi.teamId] = (teamTotals[pi.teamId] ?? 0) + pi.runs
    const myTotal = (teamTotals[activeInn.teamId] ?? 0) + runsNum
    const oppId = activeInn.teamId === match.teamAId ? match.teamBId : match.teamAId
    const oppTotal = teamTotals[oppId] ?? 0
    if (curInnIdx === 0) return `Day ${current?.day ?? 1} · ${current?.session ?? 'Morning'}`
    if (curInnIdx === 3) {
      const need = Math.max(0, oppTotal + 1 - myTotal)
      return `Tgt ${oppTotal - (teamTotals[activeInn.teamId] ?? 0) + 1} · Need ${need}`
    }
    const diff = myTotal - oppTotal
    if (diff > 0) return `${current?.innShort} lead by ${diff}`
    if (diff < 0) return `${current?.innShort} trail by ${Math.abs(diff)}`
    return 'Scores level'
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

  const strikerStats = current ? liveBatters.find((b) => b.id === current.batterId) : undefined
  const bowlerStats = current ? liveBowlers.find((w) => w.id === current.bowlerId) : undefined

  // Jump straight to start of an innings (great for Test matches!)
  function jumpToInnings(idx: number) {
    const first = flatBalls.findIndex((b) => b.innIndex === idx)
    if (first >= 0) setCursor(first)
  }

  function handleQuickIntent(next: BattingIntent) {
    setLiveIntent(next)
    onTacticChange?.(next, liveBowlPlan, current?.over ?? 0)
  }

  function handleQuickBowl(next: BowlingPlan) {
    setLiveBowlPlan(next)
    onTacticChange?.(liveIntent, next, current?.over ?? 0)
  }

  // Sleek Pinned TV Broadcast Scorebug along the bottom edge of the 2.5D arena
  const scorebug = (
    <div className="overflow-hidden rounded-lg border border-[#FAF6EE]/20 bg-[#1E1916]/90 text-[#FAF6EE] shadow-xl backdrop-blur-md">
      {/* Subtle Crimson Win-Probability Momentum Hairline */}
      <div className="h-[3px] w-full bg-[#FAF6EE]/15">
        <div
          className="h-full bg-[#C82560] transition-all duration-150"
          style={{ width: `${winProb}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 px-2.5 py-1.5 sm:flex-nowrap">
        {/* Team | Score (Overs) | CRR */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#C82560] px-2 py-0.5 font-display text-xs font-black uppercase tracking-wider text-[#FAF6EE]">
            {current?.innShort ?? teamBShort}
            {isTest && <span className="text-[9px] font-bold opacity-85">{ORDINAL[curInnIdx]?.[0] ?? ''}</span>}
          </span>
          <span className="font-display text-lg sm:text-xl font-black leading-none tabular-nums tracking-tight text-[#FAF6EE]">
            {runsNum}
            <span className="text-[#E5B24C]">/{wktsText ?? 0}</span>
          </span>
          <span className="font-display text-[11px] font-bold tabular-nums text-[#FAF6EE]/75 whitespace-nowrap">
            ({current ? `${current.over}.${current.ball}` : '0.0'})
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-[#FAF6EE]/20" />
          <span className="hidden sm:inline-flex items-baseline gap-1 font-display text-[10px] font-bold uppercase text-[#FAF6EE]/65 whitespace-nowrap">
            CRR <strong className="text-[11px] text-[#E5B24C] tabular-nums">{crr}</strong>
          </span>
        </div>

        {/* Active Batter & Bowler */}
        <div className="hidden md:flex items-center gap-3 text-[11px] min-w-0 truncate">
          <span className="truncate">
            <span className="mr-1 font-display text-[9px] uppercase text-[#FAF6EE]/50">BAT</span>
            <strong className="font-display uppercase text-[#FAF6EE]">{shortPlayerName(current?.batterName)}</strong>
            {strikerStats && (
              <span className="ml-1 font-display font-bold text-[#E5B24C] tabular-nums">
                {strikerStats.runs}*<span className="text-[#FAF6EE]/50 font-medium">({strikerStats.balls})</span>
              </span>
            )}
          </span>
          <span className="h-3.5 w-px bg-[#FAF6EE]/20 shrink-0" />
          <span className="truncate">
            <span className="mr-1 font-display text-[9px] uppercase text-[#FAF6EE]/50">BWL</span>
            <strong className="font-display uppercase text-[#FAF6EE]">{shortPlayerName(current?.bowlerName)}</strong>
            {bowlerStats && (
              <span className="ml-1 font-display font-bold text-[#C82560] tabular-nums">
                {bowlerStats.wickets}-{bowlerStats.runs}
              </span>
            )}
          </span>
        </div>

        {/* Last 6 Ball Pills */}
        <div className="flex items-center gap-1 shrink-0">
          {recent6.map((b, i) => (
            <span
              key={i}
              className={`flex h-5 w-5 items-center justify-center rounded font-display text-[10px] font-black tabular-nums ${
                b.declared || b.isWicket
                  ? 'bg-[#C82560] text-[#FAF6EE] ring-1 ring-[#FAF6EE]/40'
                  : b.isSix
                    ? 'bg-[#C82560] text-[#FAF6EE]'
                    : b.isBoundary
                      ? 'bg-[#E5B24C] text-[#1E1916]'
                      : b.runs === 0
                        ? 'bg-[#FAF6EE]/10 text-[#FAF6EE]/65'
                        : 'bg-[#FAF6EE]/20 text-[#FAF6EE]'
              }`}
            >
              {b.declared ? 'D' : b.isWicket ? 'W' : b.runs === 0 ? '·' : b.runs}
            </span>
          ))}
        </div>
      </div>
    </div>
  )

  return (
    <div
      className={`relative war-panel chamfer overflow-hidden p-2 sm:p-2.5 ${shakeOn ? 'ci-shake' : ''}`}
    >
      <CelebrationBurst triggerKey={burstKey} intensity={burstSize} className="z-30" />

      {/* Horizontal Zero-Scroll Mobile Game Cockpit (landscape / desktop 2-column) */}
      <div className="grid grid-cols-1 gap-2 landscape:grid-cols-[minmax(0,1fr)_248px] lg:grid-cols-[minmax(0,1fr)_292px] items-stretch">
        {/* LEFT (~70-74%): Full-height 2.5D Broadcast Arena with Pinned Scorebug */}
        <div className="relative min-w-0">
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
            resetKey={`${match.id}-${curInnIdx}`}
            className="h-[290px] sm:h-[380px] landscape:h-[calc(100dvh-108px)] landscape:min-h-[245px] lg:h-[490px] lg:min-h-[420px]"
            overlayBottom={scorebug}
          />

          {/* Tactical Checkpoint Overlay (Every 5 / 10 Overs) */}
          {checkpointOpen && !finished && current && (
            <div className="absolute inset-x-3 top-1/2 z-20 -translate-y-1/2 rounded-xl border-2 border-[#C82560] bg-[#FAF6EE]/95 p-3 sm:p-4 shadow-2xl backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <p className="font-display text-xs sm:text-sm font-black uppercase text-[#C82560] flex items-center gap-1.5">
                  <SlidersHorizontal className="h-4 w-4" />
                  Over {current.over} Tactics ({intentFrequency === 'EVERY_5' ? '5-Over' : '10-Over'})
                </p>
                <span className="font-display text-xs font-extrabold text-[#1E1916] tabular-nums">
                  {current.innShort} {runsNum}/{wktsText ?? 0}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs mb-3">
                <div className="space-y-1">
                  <p className="font-display text-[10px] font-bold uppercase text-text-muted">Batting Intent</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setLiveIntent(i)}
                        className={`py-1.5 font-display text-[10px] font-bold uppercase rounded border ${
                          liveIntent === i ? 'bg-[#C82560] text-[#FAF6EE] border-[#C82560]' : 'bg-war text-text-primary border-war-border'
                        }`}
                      >
                        {i}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="font-display text-[10px] font-bold uppercase text-text-muted">Bowling Plan</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setLiveBowlPlan(b)}
                        className={`py-1.5 font-display text-[10px] font-bold uppercase rounded border ${
                          liveBowlPlan === b ? 'bg-[#1E1916] text-[#FAF6EE] border-[#1E1916]' : 'bg-war text-text-primary border-war-border'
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
                  className="rounded-lg bg-[#C82560] px-4 py-1.5 font-display text-xs font-bold uppercase text-[#FAF6EE] hover:bg-gold-bright"
                >
                  Apply &amp; Resume →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT (~26-30%): Compact Zero-Scroll Thumb Control Rail */}
        <aside className="flex min-w-0 flex-col gap-2 rounded-xl border border-war-border bg-[#FAF6EE]/95 p-2.5 landscape:max-h-[calc(100dvh-108px)] landscape:min-h-[245px] lg:max-h-[490px] overflow-hidden">
          {/* Match Status Header */}
          <div className="border-b border-war-border pb-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-extrabold uppercase tracking-widest text-gold truncate">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${finished ? 'bg-text-primary' : 'bg-gold animate-pulse'}`} />
                {matchLabel ? `${matchLabel} · ` : ''}
                {isTest ? `Test · D${current?.day ?? 1} ${current?.session ?? 'AM'}` : match.format}
              </span>
              <span className="font-display text-[10px] font-bold uppercase text-text-muted tabular-nums shrink-0">
                CRR {crr}
              </span>
            </div>
            <p className="mt-0.5 font-display text-xs sm:text-[13px] font-extrabold uppercase text-text-primary leading-tight truncate">
              {statusLine}
            </p>
            <p className="text-[10px] text-text-muted truncate">
              {teamAShort} vs {teamBShort}
              {match.followOnEnforced ? ' · Follow-On (f/o)' : ''}
            </p>
          </div>

          {/* Test 4-Innings Tabs (compact pill row) */}
          {isTest && match.innings.length > 1 && (
            <div className="grid grid-cols-4 gap-1">
              {match.innings.map((inn, idx) => {
                const hasLogs = flatBalls.some((b) => b.innIndex === idx)
                const active = curInnIdx === idx
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!hasLogs}
                    onClick={() => jumpToInnings(idx)}
                    className={`rounded border px-1 py-1 font-display text-[9px] font-bold uppercase leading-none disabled:opacity-35 ${
                      active
                        ? 'border-[#C82560] bg-[#C82560] text-[#FAF6EE]'
                        : 'border-war-border bg-white text-text-primary hover:border-gold'
                    }`}
                    title={`${ORDINAL[idx] ?? `#${idx + 1}`} Innings${inn.isFollowOn ? ' (f/o)' : ''}`}
                  >
                    <div>{ORDINAL[idx] ?? `#${idx + 1}`}{inn.isFollowOn ? '*' : ''}</div>
                    <div className="mt-0.5 text-[8px] tabular-nums opacity-85">
                      {idx < curInnIdx || finished ? `${inn.runs}/${inn.wickets}${inn.declared ? 'd' : ''}` : '—'}
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Thumb Playback Controls: 4X / 8X / 16X | Pause | Skip | Next */}
          <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1">
            {([4, 8, 16] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`rounded border py-1.5 font-display text-[11px] font-extrabold uppercase transition-colors ${
                  speed === s
                    ? 'border-[#C82560] bg-[#C82560] text-[#FAF6EE]'
                    : 'border-war-border bg-white text-text-primary hover:border-gold'
                }`}
              >
                {s}X
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="flex items-center justify-center rounded border border-war-border bg-war-elevated px-2.5 py-1.5 text-text-primary hover:border-gold"
              aria-label={paused ? 'Resume scoreboard' : 'Pause scoreboard'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="flex gap-1">
            {canSkip && !finished && (
              <button
                type="button"
                onClick={() => {
                  setCursor(flatBalls.length)
                  if (!showNextButton) onComplete()
                }}
                className="flex flex-1 items-center justify-center gap-1 rounded bg-[#1E1916] px-2.5 py-1.5 font-display text-[11px] font-bold uppercase text-[#FAF6EE]"
              >
                <FastForward className="h-3.5 w-3.5" /> Skip
              </button>
            )}
            {(finished || showNextButton) && (
              <button
                type="button"
                onClick={onComplete}
                className="flex flex-1 items-center justify-center gap-1 rounded bg-[#C82560] px-2.5 py-1.5 font-display text-[11px] font-bold uppercase text-[#FAF6EE]"
              >
                {nextLabel} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick Live Thumb Tactics: Batting Intent & Bowling Plan */}
          <div className="grid grid-cols-2 gap-1.5 border-y border-war-border/70 py-1.5">
            <div>
              <p className="mb-1 font-display text-[9px] font-bold uppercase tracking-wider text-text-muted">
                Bat Intent
              </p>
              <div className="grid grid-cols-3 gap-0.5">
                {INTENT_OPTS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleQuickIntent(opt.value)}
                    className={`rounded border py-1 font-display text-[9px] font-extrabold uppercase transition-colors ${
                      liveIntent === opt.value
                        ? 'border-[#C82560] bg-[#C82560] text-[#FAF6EE]'
                        : 'border-war-border bg-white text-text-primary hover:border-gold'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1 font-display text-[9px] font-bold uppercase tracking-wider text-text-muted">
                Bowl Plan
              </p>
              <div className="grid grid-cols-3 gap-0.5">
                {BOWL_OPTS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleQuickBowl(opt.value)}
                    className={`rounded border py-1 font-display text-[9px] font-extrabold uppercase transition-colors ${
                      liveBowlPlan === opt.value
                        ? 'border-[#1E1916] bg-[#1E1916] text-[#FAF6EE]'
                        : 'border-war-border bg-white text-text-primary hover:border-gold'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Compact Live Commentary + Mobile Striker/Bowler Snapshot */}
          {!showCard && (
            <div className="flex min-h-0 flex-1 flex-col gap-1.5">
              {/* On narrow screens where scorebug hides bat/bowl, show compact line */}
              <div className="flex items-center justify-between gap-2 rounded border border-war-border bg-white px-2 py-1 text-[10px] md:hidden">
                <span className="truncate">
                  <strong className="font-display uppercase">{shortPlayerName(current?.batterName)}</strong>
                  {strikerStats && <span className="ml-1 font-bold text-gold tabular-nums">{strikerStats.runs}*({strikerStats.balls})</span>}
                </span>
                <span className="truncate text-text-muted">
                  <strong className="font-display uppercase text-text-primary">{shortPlayerName(current?.bowlerName)}</strong>
                  {bowlerStats && <span className="ml-1 tabular-nums">{bowlerStats.wickets}-{bowlerStats.runs}</span>}
                </span>
              </div>

              <div className="relative flex-1 overflow-hidden rounded-lg border border-war-border bg-white p-2">
                <div className="mb-1 flex items-center justify-between gap-1">
                  <span className="font-display text-[9px] font-bold uppercase tracking-widest text-text-muted">
                    Commentary
                  </span>
                  {current && (
                    <span
                      key={`badge-${safeIdx}`}
                      className={`ci-stamp rounded px-1.5 py-0.5 font-display text-[9px] font-black uppercase ${
                        current.declared || current.isWicket
                          ? 'bg-[#1E1916] text-[#FAF6EE]'
                          : current.isSix || current.isBoundary
                            ? 'bg-[#C82560] text-[#FAF6EE]'
                            : 'bg-war-elevated text-text-primary'
                      }`}
                    >
                      {current.declared ? 'DECL' : current.isWicket ? 'OUT' : current.isSix ? 'SIX' : current.isBoundary ? 'FOUR' : `${current.runs}R`}
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-snug text-text-primary line-clamp-3">
                  {finished
                    ? `RESULT: ${match.marginText} · PoM: ${match.playerOfMatch}`
                    : current?.commentary ?? 'Players taking guard…'}
                </p>
              </div>
            </div>
          )}

          {/* Collapsible / Toggleable Live Batting & Bowling Mini-Card */}
          <button
            type="button"
            onClick={() => setShowCard((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-war-border bg-war-elevated px-2.5 py-1.5 font-display text-[10px] font-extrabold uppercase tracking-wider text-text-primary hover:border-gold"
          >
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-gold" />
              {showCard ? 'Hide Mini-Card' : 'Live Batting & Bowling'}
            </span>
            {showCard ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showCard && (
            <div className="thin-scroll min-h-0 flex-1 space-y-2 overflow-y-auto rounded-lg border border-war-border bg-white p-2 text-[10px]">
              <div>
                <p className="mb-1 font-display text-[9px] font-bold uppercase tracking-widest text-gold">
                  Batting ({current?.innShort ?? teamBShort})
                </p>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-war-border/60 font-display uppercase text-text-muted">
                      <th className="py-0.5 text-left">Batter</th>
                      <th className="py-0.5 text-right">R</th>
                      <th className="py-0.5 text-right">B</th>
                      <th className="py-0.5 text-right">4/6</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveBatters.slice(-7).map((b) => (
                      <tr
                        key={b.id}
                        className={`border-b border-war-border/30 last:border-0 ${
                          current?.batterId === b.id && !finished ? 'bg-turf-soft' : ''
                        }`}
                      >
                        <td className="py-0.5 pr-1 truncate max-w-[92px]">
                          <span className="font-medium text-text-primary">
                            {shortPlayerName(b.name)}{current?.batterId === b.id && !finished ? '*' : ''}
                          </span>
                          {b.out && <span className="ml-1 text-[8px] text-text-muted">out</span>}
                        </td>
                        <td className="py-0.5 text-right font-display font-bold text-gold tabular-nums">{b.runs}</td>
                        <td className="py-0.5 text-right text-text-muted tabular-nums">{b.balls}</td>
                        <td className="py-0.5 text-right text-text-muted tabular-nums">{b.fours}/{b.sixes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <p className="mb-1 font-display text-[9px] font-bold uppercase tracking-widest text-text-primary">
                  Bowling ({current?.oppShort ?? teamAShort})
                </p>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-war-border/60 font-display uppercase text-text-muted">
                      <th className="py-0.5 text-left">Bowler</th>
                      <th className="py-0.5 text-right">O</th>
                      <th className="py-0.5 text-right">R</th>
                      <th className="py-0.5 text-right">W</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liveBowlers.slice(-6).map((w) => (
                      <tr
                        key={w.id}
                        className={`border-b border-war-border/30 last:border-0 ${
                          current?.bowlerId === w.id && !finished ? 'bg-war-elevated' : ''
                        }`}
                      >
                        <td className="py-0.5 pr-1 font-medium text-text-primary truncate max-w-[92px]">
                          {shortPlayerName(w.name)}{current?.bowlerId === w.id && !finished ? '*' : ''}
                        </td>
                        <td className="py-0.5 text-right text-text-muted tabular-nums">
                          {Math.floor(w.balls / 6)}.{w.balls % 6}
                        </td>
                        <td className="py-0.5 text-right text-text-muted tabular-nums">{w.runs}</td>
                        <td className="py-0.5 text-right font-display font-bold text-gold tabular-nums">{w.wickets}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
