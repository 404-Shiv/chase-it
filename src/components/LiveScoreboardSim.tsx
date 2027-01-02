import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronUp,
  FastForward,
  Flame,
  Gamepad2,
  Megaphone,
  Pause,
  Play,
  Shield,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import type {
  BatterLine,
  BattingIntent,
  BowlerLine,
  BowlingPlan,
  IntentFrequency,
  MatchBallEvent,
  MatchSimulationResult,
} from '../data/types'
import { FORMAT_META } from '../data/indiaConditions'
import {
  advanceEmotion,
  applyScoreDelta,
  initialEmotion,
  isKeyMomentBall,
  MOOD_META,
  resolveInteractiveBall,
  type EmotionSnapshot,
  type InteractiveShot,
  type TimingGrade,
} from '../engine/liveIntentEngine'
import {
  isAudioMuted,
  playBatCrack,
  playChantBeat,
  playCrowdGasp,
  playCrowdRoar,
  playPerfectTiming,
  playStumpsRattle,
  playTap,
  playTensionPulse,
  setAudioMuted,
  unlockStadiumAudio,
} from '../utils/stadiumAudio'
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
  /** True ONLY in Solo Quick Match; false in Room / Dual / Tournament (scorecard update only) */
  interactiveEnabled?: boolean
  onTacticChange?: (intent: BattingIntent, bowlPlan: BowlingPlan, over: number) => void
  onComplete: (finalMatch?: MatchSimulationResult) => void
}

export type Speed = 4 | 8 | 16
type PlayMode = 'AUTO' | 'KEY' | 'BALL'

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

const SHOT_OPTS: Array<{ value: InteractiveShot; label: string; hint: string }> = [
  { value: 'DEFEND', label: 'DEF', hint: 'Safe' },
  { value: 'ROTATE', label: 'ROT', hint: '1-2R' },
  { value: 'DRIVE', label: 'DRV', hint: '4R' },
  { value: 'LOFT', label: 'LOFT', hint: '6R!' },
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

function flattenMatch(match: MatchSimulationResult, teamAShort: string, teamBShort: string): FlatBall[] {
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
}

function rebuildMatchWithEdits(
  base: MatchSimulationResult,
  balls: FlatBall[],
  editedCount: number,
): MatchSimulationResult {
  if (editedCount <= 0) return base
  const isTest = base.format === 'TEST'
  const isOdi = base.format === 'ODI'
  let firstInnTarget: number | null = null

  const updatedInnings = base.innings.map((inn, idx) => {
    const myBalls = balls.filter((b) => b.innIndex === idx)
    if (myBalls.length === 0) return inn

    // For Test matches with sampled ball logs, keep original cards to avoid miscounting skipped balls
    if (isTest && myBalls.length * 2 < inn.balls) {
      return inn
    }

    const batMap = new Map<string, BatterLine>()
    const bowlMap = new Map<string, BowlerLine>()
    const phaseRuns = { powerplay: 0, middle: 0, death: 0 }
    const fallOfWickets: Array<{ wicket: number; score: number; batterName: string; overText: string }> = []
    const keptLog: MatchBallEvent[] = []
    let runs = 0
    let wickets = 0
    let legalBalls = 0
    let fours = 0
    let sixes = 0
    let nextPos = 1
    let declared = Boolean(inn.declared)

    for (const b of myBalls) {
      if (wickets >= 10) break
      if (!isTest && idx === 1 && firstInnTarget !== null && runs >= firstInnTarget) break

      legalBalls += 1
      const overIdx = Math.floor((legalBalls - 1) / 6)
      const ballNum = ((legalBalls - 1) % 6) + 1
      const overText = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`
      const phase: 'powerplay' | 'middle' | 'death' = isTest
        ? 'middle'
        : isOdi
          ? overIdx < 10
            ? 'powerplay'
            : overIdx < 40
              ? 'middle'
              : 'death'
          : overIdx < 6
            ? 'powerplay'
            : overIdx < 15
              ? 'middle'
              : 'death'

      const existingBat = batMap.get(b.batterId)
      const bLine: BatterLine = existingBat ?? {
        playerId: b.batterId,
        name: b.batterName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: 'not out',
        batPos: nextPos++,
      }
      if (!existingBat) batMap.set(b.batterId, bLine)

      const existingBowl = bowlMap.get(b.bowlerId)
      const wLine: BowlerLine = existingBowl ?? {
        playerId: b.bowlerId,
        name: b.bowlerName,
        balls: 0,
        runs: 0,
        wickets: 0,
        dots: 0,
      }
      if (!existingBowl) bowlMap.set(b.bowlerId, wLine)

      bLine.balls += 1
      wLine.balls += 1

      if (b.isWicket) {
        wickets += 1
        wLine.wickets += 1
        wLine.dots += 1
        bLine.out = true
        const wType = b.wicketType ?? 'caught'
        bLine.dismissal = `${wType} b ${b.bowlerName}`
        fallOfWickets.push({
          wicket: wickets,
          score: runs,
          batterName: b.batterName,
          overText,
        })
      } else {
        runs += b.runs
        bLine.runs += b.runs
        wLine.runs += b.runs
        phaseRuns[phase] += b.runs
        if (b.runs === 0) {
          wLine.dots += 1
        } else if (b.isSix) {
          sixes += 1
          bLine.sixes += 1
        } else if (b.isBoundary) {
          fours += 1
          bLine.fours += 1
        }
      }

      const { innIndex: _i, innTeamName: _t, innShort: _s, oppShort: _o, isFollowOn: _f, ...rest } = b
      keptLog.push({
        ...rest,
        over: overIdx,
        ball: ballNum,
        scoreText: `${runs}/${wickets}${b.declared ? 'd' : ''}`,
      })

      if (b.declared) {
        declared = true
        break
      }
      if (!isTest && idx === 1 && firstInnTarget !== null && runs >= firstInnTarget) break
    }

    if (idx === 0) firstInnTarget = runs + 1

    const battingCard = Array.from(batMap.values()).sort((a, b) => a.batPos - b.batPos)
    const battedIds = new Set(battingCard.map((b) => b.playerId))
    const battedNames = new Set(battingCard.map((b) => b.name))
    // Preserve full Did Not Bat list from the original XI (unused batters + anyone replaced/not reached)
    const originalNames: string[] = [
      ...inn.battingCard.filter((b) => !battedIds.has(b.playerId) && !battedNames.has(b.name)).map((b) => b.name),
      ...(inn.didNotBat ?? []).filter((n) => !battedNames.has(n)),
    ]
    const didNotBat = Array.from(new Set(originalNames))
    const bowlingCard = Array.from(bowlMap.values()).filter((w) => w.balls > 0)

    return {
      ...inn,
      runs,
      wickets,
      balls: legalBalls,
      oversText: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
      fours,
      sixes,
      declared,
      extras: 0,
      phaseRuns,
      didNotBat,
      fallOfWickets,
      battingCard,
      bowlingCard,
      ballLog: keptLog,
    }
  })

  // Recompute Player of the Match from the actual rebuilt batting & bowling cards
  const pomScores = new Map<string, number>()
  for (const inn of updatedInnings) {
    for (const b of inn.battingCard) {
      pomScores.set(b.name, (pomScores.get(b.name) ?? 0) + b.runs + b.sixes * 3 + b.fours * 1.2)
    }
    for (const w of inn.bowlingCard) {
      const econ = w.balls > 0 ? (w.runs * 6) / w.balls : 6
      pomScores.set(w.name, (pomScores.get(w.name) ?? 0) + w.wickets * 24 + Math.max(0, (8 - econ) * 2.5))
    }
  }
  let playerOfMatch = base.playerOfMatch
  let bestScore = -1
  for (const [name, score] of pomScores.entries()) {
    if (score > bestScore) {
      bestScore = score
      playerOfMatch = name
    }
  }

  // Rebuild Win Probability Series from the final ballLog
  const secondLog = updatedInnings[1]?.ballLog ?? updatedInnings[0]?.ballLog ?? []
  const winProbSeries: MatchSimulationResult['winProbSeries'] = [{ label: '0.0', probB: 50 }]
  if (secondLog.length > 0) {
    const stride = Math.max(1, Math.floor(secondLog.length / 24))
    for (let i = 0; i < secondLog.length; i++) {
      const ev = secondLog[i]
      if (i % stride === 0 || ev.isWicket || i === secondLog.length - 1) {
        winProbSeries.push({ label: ev.day ? `D${ev.day}` : `${ev.over}.${ev.ball}`, probB: ev.winProbAfter, wicket: ev.isWicket })
      }
    }
  }

  if (isTest || updatedInnings.length < 2) {
    return { ...base, innings: updatedInnings, playerOfMatch, winProbSeries }
  }
  const first = updatedInnings[0]
  const second = updatedInnings[1]
  let winnerId = base.winnerId
  let winnerName = base.winnerName
  let marginText = base.marginText
  if (second.runs > first.runs) {
    winnerId = second.teamId
    winnerName = second.teamName
    marginText = `${second.teamName} won by ${Math.max(1, 10 - second.wickets)} wkts (Interactive)`
  } else if (first.runs > second.runs) {
    winnerId = first.teamId
    winnerName = first.teamName
    marginText = `${first.teamName} won by ${first.runs - second.runs} runs (Interactive)`
  } else {
    winnerId = 'TIE'
    winnerName = 'Match Tied'
    marginText = 'Match Tied — Super Over Thriller!'
  }
  return {
    ...base,
    innings: updatedInnings,
    target: first.runs + 1,
    winnerId,
    winnerName,
    marginText,
    playerOfMatch,
    winProbSeries,
  }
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
  interactiveEnabled = false,
  onTacticChange,
  onComplete,
}: LiveScoreboardSimProps) {
  const isTest = match.format === 'TEST'

  const baseFlatBalls = useMemo<FlatBall[]>(
    () => flattenMatch(match, teamAShort, teamBShort),
    [match, teamAShort, teamBShort],
  )

  const [flatBalls, setFlatBalls] = useState<FlatBall[]>(baseFlatBalls)
  const [editedCount, setEditedCount] = useState(0)
  const [speed, setSpeed] = useState<Speed>(defaultSpeed)
  const [paused, setPaused] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [playMode, setPlayMode] = useState<PlayMode>(interactiveEnabled ? 'KEY' : 'AUTO')
  const [muted, setMuted] = useState<boolean>(() => isAudioMuted())

  const [liveIntent, setLiveIntent] = useState<BattingIntent>(initialIntent)
  const [liveBowlPlan, setLiveBowlPlan] = useState<BowlingPlan>(initialBowlPlan)
  const [checkpointOpen, setCheckpointOpen] = useState(false)
  const [showCard, setShowCard] = useState(false)
  const [burstKey, setBurstKey] = useState(0)
  const [burstSize, setBurstSize] = useState<'small' | 'big'>('small')
  const [shakeOn, setShakeOn] = useState(false)

  // Live Emotion, Momentum & Crowd Atmosphere
  const [emotion, setEmotion] = useState<EmotionSnapshot>(() => initialEmotion())
  const [emotionPulse, setEmotionPulse] = useState<{ label: string; tone: 'hype' | 'tension' | 'wicket' | 'calm'; key: number } | null>(null)
  const [reactionCooldown, setReactionCooldown] = useState(false)

  // Interactive Shot-Timing Duel state (REAL intent & timing!)
  const [shotPromptOpen, setShotPromptOpen] = useState(false)
  const [selectedShot, setSelectedShot] = useState<InteractiveShot>('DRIVE')
  const [timingPos, setTimingPos] = useState(50) // 0..100 (center 42..58 = PERFECT!)
  const timingDirRef = useRef<1 | -1>(1)
  const timingPosRef = useRef(50)
  const [lastTimingFeedback, setLastTimingFeedback] = useState<{ label: string; grade: TimingGrade; key: number } | null>(null)

  const triggeredCheckpoints = useRef<Set<string>>(new Set())
  const promptedBalls = useRef<Set<number>>(new Set())
  const lastResolvedBallRef = useRef<number>(-1)
  const innDeltasRef = useRef<Record<number, { runs: number; wkts: number }>>({})
  const finished = cursor >= flatBalls.length

  const checkpointStep = intentFrequency === 'EVERY_5' ? 5 : intentFrequency === 'EVERY_10' ? 10 : 0

  const firePulse = useCallback((label: string, tone: 'hype' | 'tension' | 'wicket' | 'calm') => {
    setEmotionPulse((prev) => ({ label, tone, key: (prev?.key ?? 0) + 1 }))
  }, [])

  // Reset cleanly on new match
  useEffect(() => {
    setFlatBalls(baseFlatBalls)
    setEditedCount(0)
    setCursor(0)
    setPaused(false)
    setCheckpointOpen(false)
    setShotPromptOpen(false)
    setBurstKey(0)
    setShowCard(false)
    setEmotion(initialEmotion())
    setEmotionPulse(null)
    setLastTimingFeedback(null)
    triggeredCheckpoints.current = new Set()
    promptedBalls.current = new Set()
    lastResolvedBallRef.current = -1
    innDeltasRef.current = {}
  }, [match.id, baseFlatBalls])

  useEffect(() => {
    setLiveIntent(initialIntent)
    setLiveBowlPlan(initialBowlPlan)
  }, [match.id, initialIntent, initialBowlPlan])

  // Animate smooth oscillating Timing Meter while Shot Duel is open
  useEffect(() => {
    if (!shotPromptOpen) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const spd = 112 // responsive sweet-spot sweep (~0.9s edge-to-edge)
      let next = timingPosRef.current + timingDirRef.current * spd * dt
      if (next >= 98) {
        next = 98
        timingDirRef.current = -1
      } else if (next <= 2) {
        next = 2
        timingDirRef.current = 1
      }
      timingPosRef.current = next
      setTimingPos(next)
      raf = window.requestAnimationFrame(step)
    }
    raf = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(raf)
  }, [shotPromptOpen])

  const finishMatchNow = useCallback(() => {
    const finalMatch = rebuildMatchWithEdits(match, flatBalls, editedCount)
    onComplete(finalMatch)
  }, [match, flatBalls, editedCount, onComplete])

  // Live audio + emotion + stadium VFX sync on every ball!
  useEffect(() => {
    if (finished && flatBalls.length > 0) {
      setBurstSize('big')
      setBurstKey((k) => k + 1)
      playCrowdRoar(0.95)
      firePulse('MATCH COMPLETE!', 'hype')
      return
    }
    const ev = flatBalls[cursor]
    if (!ev) return

    const curInn = ev.innIndex
    const priorInInn = flatBalls.slice(0, cursor).filter((b) => b.innIndex === curInn)
    const prevBatterRuns = priorInInn.filter((b) => b.batterId === ev.batterId).reduce((acc, b) => acc + b.runs, 0)
    const batterRunsNow = prevBatterRuns + ev.runs
    const [rRaw, wRaw] = (ev.scoreText ?? '0/0').split('/')
    const runsNow = Number(rRaw.replace('d', '')) || 0
    const wktsNow = Number(wRaw) || 0
    const totalBalls = FORMAT_META[match.format].overs * 6
    const ballsLeft = Math.max(0, totalBalls - (ev.over * 6 + ev.ball))
    const target = !isTest ? (match.target ?? (match.innings[0]?.runs ? match.innings[0].runs + 1 : null)) : null

    const nextEmo = advanceEmotion(emotion, ev, {
      format: match.format,
      isTest,
      target,
      runsNow,
      wktsNow,
      ballsLeft,
      batterRunsNow,
      prevBatterRuns,
    })
    setEmotion(nextEmo)
    if (nextEmo.bannerLabel) {
      firePulse(nextEmo.bannerLabel, nextEmo.bannerTone)
    }

    // Play expressive stadium sound effects synced with the ball event
    if (!shotPromptOpen) {
      if (ev.isSix) {
        playBatCrack('six')
        playCrowdRoar(0.88)
      } else if (ev.isBoundary) {
        playBatCrack('four')
        playCrowdRoar(0.55)
      } else if (ev.isWicket) {
        playStumpsRattle()
        playCrowdGasp()
      } else if (ev.runs > 0 && speed <= 8) {
        playBatCrack('soft')
      } else if (nextEmo.isClutch && ev.ball === 1) {
        playTensionPulse()
      }
    }

    if (ev.isSix || ev.isWicket) {
      setBurstSize('small')
      setBurstKey((k) => k + 1)
      setShakeOn(true)
      const t = window.setTimeout(() => setShakeOn(false), 320)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, finished])

  // Main ball ticker + Key Moment interactive trigger
  useEffect(() => {
    if (paused || checkpointOpen || shotPromptOpen) return
    if (finished) {
      if (showNextButton && !autoAdvance) return
      const doneTimer = window.setTimeout(finishMatchNow, autoAdvance ? 650 : 320)
      return () => window.clearTimeout(doneTimer)
    }

    const ev = flatBalls[cursor]
    if (ev && checkpointStep > 0 && cursor > 0 && ev.over > 0 && ev.over % checkpointStep === 0 && ev.ball === 1) {
      const key = `${ev.innIndex}-${ev.over}`
      if (!triggeredCheckpoints.current.has(key)) {
        triggeredCheckpoints.current.add(key)
        setCheckpointOpen(true)
        setPaused(true)
        playTensionPulse()
        return
      }
    }

    // Trigger Interactive Shot-Timing Duel on Key Moments ONLY when interactiveEnabled (Solo Match!)
    if (interactiveEnabled && ev && playMode !== 'AUTO' && !promptedBalls.current.has(cursor)) {
      const prevBall = cursor > 0 ? flatBalls[cursor - 1] : null
      const priorInInn = flatBalls.slice(0, cursor).filter((b) => b.innIndex === ev.innIndex)
      const batterRunsNow = priorInInn.filter((b) => b.batterId === ev.batterId).reduce((acc, b) => acc + b.runs, 0)
      const [rRaw] = (ev.scoreText ?? '0/0').split('/')
      const runsNow = Number(rRaw.replace('d', '')) || 0
      const ballsLeft = Math.max(0, FORMAT_META[match.format].overs * 6 - (ev.over * 6 + ev.ball))
      const target = !isTest ? (match.target ?? (match.innings[0]?.runs ? match.innings[0].runs + 1 : null)) : null
      const shouldPrompt =
        playMode === 'BALL'
          ? true
          : isKeyMomentBall(ev, {
              isTest,
              format: match.format,
              ballsLeft,
              target,
              runsNow,
              batterRunsNow,
              lastBallWasWicket: Boolean(prevBall && prevBall.innIndex === ev.innIndex && prevBall.isWicket),
            })

      if (shouldPrompt) {
        promptedBalls.current.add(cursor)
        timingPosRef.current = 12
        timingDirRef.current = 1
        setTimingPos(12)
        setSelectedShot(liveIntent === 'ATTACK' ? 'LOFT' : liveIntent === 'DEFEND' ? 'DEFEND' : 'DRIVE')
        setShotPromptOpen(true)
        setPaused(true)
        playTensionPulse()
        return
      }
    }

    const delay = lastResolvedBallRef.current === cursor ? 680 : SPEED_MS[speed]
    const timer = window.setTimeout(() => {
      setCursor((c) => c + 1)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [cursor, flatBalls, finished, speed, paused, checkpointOpen, shotPromptOpen, playMode, interactiveEnabled, checkpointStep, showNextButton, autoAdvance, finishMatchNow, isTest, match.format, match.innings, match.target, liveIntent])

  const commitInteractiveShot = useCallback(
    (shotOverride?: InteractiveShot) => {
      if (!shotPromptOpen) return
      unlockStadiumAudio()
      const ev = flatBalls[cursor]
      if (!ev) {
        setShotPromptOpen(false)
        setPaused(false)
        return
      }
      const pos = timingPosRef.current
      const dist = Math.abs(pos - 50)
      const timing: TimingGrade = dist <= 10 ? 'PERFECT' : dist <= 23 ? 'GOOD' : pos < 50 ? 'EARLY' : 'LATE'
      const chosenShot = shotOverride ?? selectedShot

      const curInn = ev.innIndex
      const existingDelta = innDeltasRef.current[curInn] ?? { runs: 0, wkts: 0 }
      const seed = cursor * 73 + Math.round(pos * 13) + editedCount * 17
      const resolved = resolveInteractiveBall(
        ev,
        { shot: chosenShot, timing, intent: liveIntent, bowlPlan: liveBowlPlan },
        emotion,
        0,
        0,
        seed,
      )

      const runDiff = resolved.runs - ev.runs
      const wktDiff = (resolved.isWicket ? 1 : 0) - (ev.isWicket ? 1 : 0)
      innDeltasRef.current[curInn] = {
        runs: existingDelta.runs + runDiff,
        wkts: existingDelta.wkts + wktDiff,
      }

      // Compute exact updated ball list and STOP this innings cleanly if wicket #10 falls or target chased!
      const [newRunsRaw, newWktsRaw] = resolved.scoreText.split('/')
      const newRunsNow = Number(newRunsRaw.replace('d', '')) || 0
      const newWktsNow = Number(newWktsRaw) || 0
      const allOutNow = newWktsNow >= 10
      let firstInnTarget: number | null = null
      if (!isTest && curInn === 1) {
        const inn0 = flatBalls.filter((b) => b.innIndex === 0)
        const last0 = inn0[inn0.length - 1]
        if (last0) {
          const [r0] = last0.scoreText.split('/')
          firstInnTarget = (Number(r0.replace('d', '')) || 0) + 1
        }
      }
      const chasedNow = !isTest && curInn === 1 && firstInnTarget !== null && newRunsNow >= firstInnTarget

      setFlatBalls((prev) => {
        const updated = prev.map((b, idx) => {
          if (idx === cursor) return { ...b, ...resolved }
          if (idx > cursor && b.innIndex === curInn && (runDiff !== 0 || wktDiff !== 0)) {
            return { ...b, ...applyScoreDelta(b, runDiff, wktDiff) }
          }
          return b
        })
        if (!allOutNow && !chasedNow) return updated
        // Remove unreachable deliveries after 10th wicket or winning shot in the same innings
        return updated.filter((b, idx) => !(idx > cursor && b.innIndex === curInn))
      })
      setEditedCount((c) => c + 1)

      if (timing === 'PERFECT') {
        playPerfectTiming()
        playBatCrack(resolved.isSix ? 'six' : 'four')
        playCrowdRoar(resolved.isSix ? 0.95 : 0.65)
        firePulse(resolved.isSix ? 'PERFECT SIX!' : 'SWEET SPOT!', 'hype')
        setBurstSize('small')
        setBurstKey((k) => k + 1)
      } else if (resolved.isWicket) {
        playStumpsRattle()
        playCrowdGasp()
        firePulse('MISTIMED! OUT!', 'wicket')
        setShakeOn(true)
        window.setTimeout(() => setShakeOn(false), 320)
      } else if (resolved.isBoundary) {
        playBatCrack('four')
        playCrowdRoar(0.55)
        firePulse('CRACKING FOUR!', 'hype')
      } else {
        playTap(timing === 'GOOD' ? 620 : 340)
      }

      setLastTimingFeedback({
        label: timing === 'PERFECT' ? 'PERFECT TIMING!' : timing === 'GOOD' ? 'GOOD TIMING' : timing === 'EARLY' ? 'TOO EARLY' : 'TOO LATE',
        grade: timing,
        key: Date.now(),
      })

      lastResolvedBallRef.current = cursor
      setShotPromptOpen(false)
      setPaused(false)
    },
    [shotPromptOpen, flatBalls, cursor, selectedShot, editedCount, liveIntent, liveBowlPlan, emotion, firePulse],
  )

  // Spacebar support for instant RC-style timing hit!
  useEffect(() => {
    if (!shotPromptOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault()
        commitInteractiveShot()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shotPromptOpen, commitInteractiveShot])

  function triggerEmotionReaction(kind: 'ROAR' | 'APPEAL' | 'FOCUS' | 'CHARGE') {
    unlockStadiumAudio()
    if (reactionCooldown) return
    setReactionCooldown(true)
    window.setTimeout(() => setReactionCooldown(false), 900)

    if (kind === 'ROAR') {
      playCrowdRoar(0.85)
      playChantBeat()
      setEmotion((prev) => ({
        ...prev,
        crowdEnergy: Math.min(100, prev.crowdEnergy + 14),
        batterStreak: Math.min(6, prev.batterStreak + 1),
        batterMood: prev.crowdEnergy + 14 >= 72 ? 'ON_FIRE' : prev.batterMood,
      }))
      firePulse('STADIUM ROARS!!', 'hype')
    } else if (kind === 'APPEAL') {
      playCrowdGasp()
      setEmotion((prev) => ({
        ...prev,
        pressure: Math.min(100, prev.pressure + 12),
        crowdEnergy: Math.min(100, prev.crowdEnergy + 8),
        bowlerMood: 'LOCKED_IN',
      }))
      firePulse('HOWZAT!! HUGE APPEAL', 'wicket')
    } else if (kind === 'FOCUS') {
      playTap(480)
      setEmotion((prev) => ({
        ...prev,
        pressure: Math.max(12, prev.pressure - 14),
        batterMood: prev.batterMood === 'SHAKEN' ? 'FOCUSED' : prev.batterMood,
      }))
      firePulse('LOCKED IN · KEEP COOL', 'calm')
    } else {
      playPerfectTiming()
      if (interactiveEnabled) {
        setLiveIntent('ATTACK')
        onTacticChange?.('ATTACK', liveBowlPlan, current?.over ?? 0)
      }
      setEmotion((prev) => ({
        ...prev,
        crowdEnergy: Math.min(100, prev.crowdEnergy + 12),
        batterMood: 'ON_FIRE',
      }))
      firePulse('ALL-OUT ATTACK!!', 'hype')
    }
  }

  function toggleMute() {
    const next = !muted
    setMuted(next)
    setAudioMuted(next)
    if (!next) {
      unlockStadiumAudio()
      playTap(640)
    }
  }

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

  const statusLine = useMemo(() => {
    if (finished) {
      const rebuilt = rebuildMatchWithEdits(match, flatBalls, editedCount)
      return rebuilt.marginText
    }
    if (!isTest) {
      const target = match.target ?? (activeInn.runs + 1)
      const needed = Math.max(0, target - runsNum)
      const ballsLeft = Math.max(0, FORMAT_META[match.format].overs * 6 - Math.round(oversPlayed * 6))
      return `Need ${needed} off ${ballsLeft} · Tgt ${target}`
    }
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
  }, [finished, match, flatBalls, editedCount, isTest, activeInn, runsNum, oversPlayed, curInnIdx, current])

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

  function jumpToInnings(idx: number) {
    const first = flatBalls.findIndex((b) => b.innIndex === idx)
    if (first >= 0) setCursor(first)
  }

  function handleQuickIntent(next: BattingIntent) {
    unlockStadiumAudio()
    playTap(next === 'ATTACK' ? 680 : next === 'DEFEND' ? 400 : 520)
    setLiveIntent(next)
    onTacticChange?.(next, liveBowlPlan, current?.over ?? 0)
    firePulse(
      next === 'ATTACK' ? 'ATTACK INTENT!' : next === 'DEFEND' ? 'ANCHOR DOWN' : 'BALANCED INTENT',
      next === 'ATTACK' ? 'hype' : 'calm',
    )
  }

  function handleQuickBowl(next: BowlingPlan) {
    unlockStadiumAudio()
    playTap(next === 'STRIKE' ? 620 : next === 'CONTAIN' ? 410 : 500)
    setLiveBowlPlan(next)
    onTacticChange?.(liveIntent, next, current?.over ?? 0)
    firePulse(
      next === 'STRIKE' ? 'HUNTING WICKETS' : next === 'CONTAIN' ? 'CHOKE THE RUNS' : 'BALANCED PLAN',
      next === 'STRIKE' ? 'tension' : 'calm',
    )
  }

  // Interactive Shot-Timing Bar pinned cleanly above the TV Scorebug!
  const interactiveOverlay =
    shotPromptOpen && !finished && current ? (
      <div className="pointer-events-auto absolute inset-x-2 bottom-[60px] sm:inset-x-4 sm:bottom-[58px] z-20 rounded-xl border-2 border-[#C82560] bg-[#1E1916]/94 p-2 sm:p-2.5 text-[#FAF6EE] shadow-2xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded bg-[#C82560] px-1.5 py-0.5 font-display text-[9px] font-black uppercase tracking-widest ci-heartbeat">
              <Gamepad2 className="h-3 w-3" /> YOUR SHOT
            </span>
            <span className="font-display text-[10px] sm:text-xs font-extrabold uppercase truncate">
              {shortPlayerName(current.batterName)} <span className="text-[#E5B24C]">vs</span> {shortPlayerName(current.bowlerName)}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {SHOT_OPTS.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => {
                  unlockStadiumAudio()
                  playTap(560)
                  setSelectedShot(s.value)
                }}
                className={`rounded border px-2 py-0.5 font-display text-[9px] sm:text-[10px] font-black uppercase transition-all ${
                  selectedShot === s.value
                    ? 'border-[#E5B24C] bg-[#C82560] text-[#FAF6EE] scale-105'
                    : 'border-[#FAF6EE]/20 bg-[#FAF6EE]/10 text-[#FAF6EE]/80 hover:text-[#FAF6EE]'
                }`}
                title={s.hint}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sweet-Spot Timing Bar + Big Thumb HIT! Button */}
        <div className="flex items-center gap-2">
          <div className="relative h-6 flex-1 overflow-hidden rounded-full border border-[#FAF6EE]/25 bg-[#FAF6EE]/10">
            {/* GOOD zone */}
            <div
              className="absolute inset-y-0 bg-[#E5B24C]/35"
              style={{ left: '27%', width: '46%' }}
            />
            {/* PERFECT sweet spot */}
            <div
              className="absolute inset-y-0 bg-[#C82560]/85 border-x border-[#E5B24C]"
              style={{ left: '40%', width: '20%' }}
            />
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[8px] font-black uppercase tracking-[0.2em] text-[#FAF6EE]/90">
              PERFECT
            </span>
            {/* Moving timing needle */}
            <div
              className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-[#FAF6EE] shadow-[0_0_10px_#FAF6EE]"
              style={{ left: `${timingPos}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => commitInteractiveShot()}
            className="ci-cta-glow shrink-0 rounded-lg bg-[#C82560] px-4 py-1.5 font-display text-xs sm:text-sm font-black uppercase tracking-wider text-[#FAF6EE] hover:bg-gold-bright active:scale-95"
          >
            HIT!
          </button>
          <button
            type="button"
            onClick={() => {
              setShotPromptOpen(false)
              setPaused(false)
              setCursor((c) => c + 1)
            }}
            className="shrink-0 rounded-lg border border-[#FAF6EE]/25 bg-[#FAF6EE]/10 px-2 py-1.5 font-display text-[9px] font-bold uppercase text-[#FAF6EE]/75 hover:text-[#FAF6EE]"
          >
            Auto
          </button>
        </div>
        <p className="mt-1 hidden sm:block text-[9px] text-[#FAF6EE]/55 text-center font-display uppercase tracking-wider">
          Tap HIT! or press Space when the white needle crosses the crimson PERFECT zone
        </p>
      </div>
    ) : null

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

  const batMoodMeta = MOOD_META[emotion.batterMood]
  const bowlMoodMeta = MOOD_META[emotion.bowlerMood]

  return (
    <div
      onPointerDown={unlockStadiumAudio}
      className={`relative war-panel chamfer overflow-hidden p-2 sm:p-2.5 ${shakeOn ? 'ci-shake' : ''}`}
    >
      <CelebrationBurst triggerKey={burstKey} intensity={burstSize} className="z-30" />

      {/* Horizontal Zero-Scroll Mobile Game Cockpit */}
      <div className="grid grid-cols-1 gap-2 landscape:grid-cols-[minmax(0,1fr)_258px] lg:grid-cols-[minmax(0,1fr)_306px] items-stretch">
        {/* LEFT (~70-74%): Full-height 2.5D Broadcast Arena with Scorebug + Emotion Pulse + Shot Timing Bar */}
        <div className="relative min-w-0">
          <MatchArena2D
            event={current}
            ballTick={safeIdx}
            speed={speed}
            paused={paused || checkpointOpen || shotPromptOpen}
            finished={finished}
            battingShort={current?.innShort ?? teamBShort}
            bowlingShort={current?.oppShort ?? teamAShort}
            marginText={statusLine}
            isTest={isTest}
            resetKey={`${match.id}-${curInnIdx}`}
            className="h-[300px] sm:h-[395px] landscape:h-[calc(100dvh-104px)] landscape:min-h-[250px] lg:h-[515px] lg:min-h-[430px]"
            crowdEnergy={emotion.crowdEnergy}
            pressure={emotion.pressure}
            batterMood={emotion.batterMood}
            bowlerMood={emotion.bowlerMood}
            emotionPulse={emotionPulse}
            liveIntent={liveIntent}
            overlayCenter={interactiveOverlay}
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

        {/* RIGHT (~26-30%): Interactive Game Cockpit & Live Emotion Rail */}
        <aside className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-war-border bg-[#FAF6EE]/95 p-2.5 landscape:max-h-[calc(100dvh-104px)] landscape:min-h-[250px] lg:max-h-[515px] overflow-hidden">
          {/* Header + Sound Toggle */}
          <div className="border-b border-war-border pb-1">
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-extrabold uppercase tracking-widest text-gold truncate">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${finished ? 'bg-text-primary' : 'bg-gold animate-pulse'}`} />
                {matchLabel ? `${matchLabel} · ` : ''}
                {isTest ? `Test · D${current?.day ?? 1}` : match.format}
              </span>
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute stadium sound' : 'Mute stadium sound'}
                title={muted ? 'Sound OFF' : 'Sound ON'}
                className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-display text-[9px] font-bold uppercase ${
                  muted ? 'border-war-border bg-white text-text-muted' : 'border-[#C82560] bg-[#FCE8EF] text-[#C82560]'
                }`}
              >
                {muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                <span className="hidden sm:inline">{muted ? 'Mute' : 'SFX'}</span>
              </button>
            </div>
            <p className="mt-0.5 font-display text-xs sm:text-[13px] font-extrabold uppercase text-text-primary leading-tight truncate">
              {statusLine}
            </p>
          </div>

          {/* LIVE EMOTION & PRESSURE METERS */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-war-border bg-white p-1.5">
            <div>
              <div className="flex items-center justify-between text-[8.5px] font-display font-bold uppercase">
                <span className="text-[#C82560]">Hype</span>
                <span className="tabular-nums text-text-primary">{emotion.crowdEnergy}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-war-elevated">
                <div
                  className="h-full bg-[#C82560] transition-all duration-300"
                  style={{ width: `${emotion.crowdEnergy}%` }}
                />
              </div>
              <span className={`mt-1 inline-block rounded border px-1 py-0 text-[8px] font-display font-black uppercase ${batMoodMeta.badgeClass}`}>
                BAT: {batMoodMeta.label}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between text-[8.5px] font-display font-bold uppercase">
                <span className={emotion.pressure >= 70 ? 'text-[#C82560]' : 'text-text-muted'}>Tension</span>
                <span className="tabular-nums text-text-primary">{emotion.pressure}%</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-war-elevated">
                <div
                  className="h-full bg-[#1E1916] transition-all duration-300"
                  style={{ width: `${emotion.pressure}%` }}
                />
              </div>
              <span className={`mt-1 inline-block rounded border px-1 py-0 text-[8px] font-display font-black uppercase ${bowlMoodMeta.badgeClass}`}>
                BWL: {bowlMoodMeta.label}
              </span>
            </div>
          </div>

          {/* INTERACTIVE PLAY MODE SELECTOR (Solo Only; Room/Dual = Scorecard Only!) */}
          {interactiveEnabled ? (
            <div className="flex items-center gap-1">
              <span className="font-display text-[9px] font-bold uppercase text-text-muted shrink-0 flex items-center gap-0.5">
                <Gamepad2 className="h-3 w-3 text-[#C82560]" /> Play
              </span>
              <div className="grid flex-1 grid-cols-3 gap-0.5">
                {([
                  { id: 'AUTO', label: 'Watch' },
                  { id: 'KEY', label: 'Key' },
                  { id: 'BALL', label: 'All' },
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      unlockStadiumAudio()
                      playTap(560)
                      setPlayMode(m.id)
                    }}
                    className={`rounded border py-0.5 font-display text-[9px] font-extrabold uppercase transition-colors ${
                      playMode === m.id
                        ? 'border-[#C82560] bg-[#C82560] text-[#FAF6EE]'
                        : 'border-war-border bg-white text-text-primary hover:border-gold'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded border border-war-border bg-white px-2 py-0.5 text-[9px] font-display font-bold uppercase text-text-muted">
              <span>Scorecard Mode</span>
              <span className="text-[#C82560]">Live Update</span>
            </div>
          )}

          {/* EMOTION REACTION DOCK (ROAR / APPEAL / FOCUS / CHARGE) */}
          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              disabled={reactionCooldown || finished}
              onClick={() => triggerEmotionReaction('ROAR')}
              className="ci-rc-btn flex flex-col items-center justify-center rounded border border-[#C82560]/40 bg-[#FCE8EF] py-1 text-[#C82560] disabled:opacity-45"
              title="Hype the crowd & boost batter confidence"
            >
              <Flame className="h-3 w-3" />
              <span className="font-display text-[8px] font-black uppercase leading-tight">Roar</span>
            </button>
            <button
              type="button"
              disabled={reactionCooldown || finished}
              onClick={() => triggerEmotionReaction('APPEAL')}
              className="ci-rc-btn flex flex-col items-center justify-center rounded border border-war-border bg-white py-1 text-text-primary disabled:opacity-45"
              title="Ramp up bowling pressure with a loud appeal"
            >
              <Megaphone className="h-3 w-3" />
              <span className="font-display text-[8px] font-black uppercase leading-tight">Appeal</span>
            </button>
            <button
              type="button"
              disabled={reactionCooldown || finished}
              onClick={() => triggerEmotionReaction('FOCUS')}
              className="ci-rc-btn flex flex-col items-center justify-center rounded border border-war-border bg-white py-1 text-text-primary disabled:opacity-45"
              title="Calm nerves and lower match pressure"
            >
              <Shield className="h-3 w-3" />
              <span className="font-display text-[8px] font-black uppercase leading-tight">Focus</span>
            </button>
            <button
              type="button"
              disabled={reactionCooldown || finished}
              onClick={() => triggerEmotionReaction('CHARGE')}
              className="ci-rc-btn flex flex-col items-center justify-center rounded border border-[#1E1916] bg-[#1E1916] py-1 text-[#FAF6EE] disabled:opacity-45"
              title="All-out attack intent!"
            >
              <Zap className="h-3 w-3 text-[#E5B24C]" />
              <span className="font-display text-[8px] font-black uppercase leading-tight">Charge</span>
            </button>
          </div>

          {/* Test 4-Innings Tabs */}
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
                    className={`rounded border px-1 py-0.5 font-display text-[9px] font-bold uppercase leading-none disabled:opacity-35 ${
                      active
                        ? 'border-[#C82560] bg-[#C82560] text-[#FAF6EE]'
                        : 'border-war-border bg-white text-text-primary hover:border-gold'
                    }`}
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

          {/* Speed & Playback */}
          <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1">
            {([4, 8, 16] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  unlockStadiumAudio()
                  setSpeed(s)
                }}
                className={`rounded border py-1 font-display text-[10px] font-extrabold uppercase transition-colors ${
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
              className="flex items-center justify-center rounded border border-war-border bg-war-elevated px-2.5 py-1 text-text-primary hover:border-gold"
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
                  setShotPromptOpen(false)
                  setCursor(flatBalls.length)
                  if (!showNextButton) finishMatchNow()
                }}
                className="flex flex-1 items-center justify-center gap-1 rounded bg-[#1E1916] px-2.5 py-1 font-display text-[10px] font-bold uppercase text-[#FAF6EE]"
              >
                <FastForward className="h-3.5 w-3.5" /> Skip
              </button>
            )}
            {(finished || showNextButton) && (
              <button
                type="button"
                onClick={finishMatchNow}
                className="flex flex-1 items-center justify-center gap-1 rounded bg-[#C82560] px-2.5 py-1 font-display text-[10px] font-bold uppercase text-[#FAF6EE]"
              >
                {nextLabel} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick Live Tactics */}
          <div className="grid grid-cols-2 gap-1.5 border-y border-war-border/70 py-1">
            <div>
              <p className="mb-0.5 font-display text-[8.5px] font-bold uppercase tracking-wider text-text-muted">Bat Intent</p>
              <div className="grid grid-cols-3 gap-0.5">
                {INTENT_OPTS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleQuickIntent(opt.value)}
                    className={`rounded border py-0.5 font-display text-[9px] font-extrabold uppercase transition-colors ${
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
              <p className="mb-0.5 font-display text-[8.5px] font-bold uppercase tracking-wider text-text-muted">Bowl Plan</p>
              <div className="grid grid-cols-3 gap-0.5">
                {BOWL_OPTS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleQuickBowl(opt.value)}
                    className={`rounded border py-0.5 font-display text-[9px] font-extrabold uppercase transition-colors ${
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

          {/* Commentary / Last Timing Pill */}
          {!showCard && (
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-war-border bg-white p-1.5">
              <div className="mb-0.5 flex items-center justify-between gap-1">
                <span className="font-display text-[8.5px] font-bold uppercase tracking-widest text-text-muted">
                  {lastTimingFeedback ? lastTimingFeedback.label : 'Commentary'}
                </span>
                {current && (
                  <span
                    key={`badge-${safeIdx}`}
                    className={`ci-stamp rounded px-1.5 py-0 font-display text-[8.5px] font-black uppercase ${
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
              <p className="text-[10.5px] leading-snug text-text-primary line-clamp-3">
                {finished
                  ? `RESULT: ${statusLine} · PoM: ${match.playerOfMatch}`
                  : current?.commentary ?? 'Players taking guard…'}
              </p>
            </div>
          )}

          {/* Collapsible Mini-Card */}
          <button
            type="button"
            onClick={() => setShowCard((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-war-border bg-war-elevated px-2 py-1 font-display text-[9.5px] font-extrabold uppercase tracking-wider text-text-primary hover:border-gold"
          >
            <span className="inline-flex items-center gap-1">
              <BarChart3 className="h-3 w-3 text-gold" />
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
