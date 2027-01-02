import type { BattingIntent, BowlingPlan, GameFormat, MatchBallEvent } from '../data/types'

export type PlayerMood = 'CALM' | 'FOCUSED' | 'ON_FIRE' | 'SHAKEN' | 'HERO'
export type BowlerMood = 'CALM' | 'LOCKED_IN' | 'DEADLY' | 'UNDER_FIRE'
export type InteractiveShot = 'DEFEND' | 'ROTATE' | 'DRIVE' | 'LOFT'
export type TimingGrade = 'PERFECT' | 'GOOD' | 'EARLY' | 'LATE'

export interface EmotionSnapshot {
  batterMood: PlayerMood
  bowlerMood: BowlerMood
  crowdEnergy: number // 0..100
  pressure: number // 0..100
  batterStreak: number // + boundaries/runs, - dots
  bowlerStreak: number // + dots/wickets, - hit
  bannerLabel: string | null
  bannerTone: 'hype' | 'tension' | 'wicket' | 'calm'
  isClutch: boolean
}

export interface InteractiveDecision {
  shot: InteractiveShot
  timing: TimingGrade
  intent: BattingIntent
  bowlPlan: BowlingPlan
}

const BAT_COMMENTARY = {
  LOFT_PERFECT: [
    'CLEAN AS A WHISTLE! Launches deep into the roaring stands — pure intent!',
    'SMOKED! High, handsome, and straight out of the park!',
    'MASSIVE! You timed that off the meat of the bat — crowd goes berserk!',
  ],
  DRIVE_PERFECT: [
    'CRACKING shot! Pierces the gap like a bullet — textbook timing!',
    'PURE CLASS! Timed to perfection, races across the turf for FOUR!',
    'GLORIOUS! Splits cover and mid-off with effortless power!',
  ],
  ROTATE_PERFECT: [
    'Sharp call! Tucked into the gap and sprints hard for two!',
    'Clever rotation! Keeps the scoreboard ticking under pressure!',
  ],
  DEFEND_GOOD: [
    'Solid forward defense — kills the danger and keeps nerves calm.',
    'Respectful block right under the eyes. Smart cricket.',
  ],
  EDGE_WICKET: [
    'GONE! Mistimed under pressure — straight into the hands!',
    'TIMBER! Chased the big shot too early and paid the price!',
    'HEARTBREAK! Caught in the deep trying to force the pace!',
  ],
  DOT_PRESSURE: [
    'Swing and a miss! Crowd holds its breath — pressure mounting!',
    'Beaten on the outside edge! Dot ball adds huge tension.',
  ],
}

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(Math.floor(seed)) % arr.length]
}

export function initialEmotion(): EmotionSnapshot {
  return {
    batterMood: 'FOCUSED',
    bowlerMood: 'CALM',
    crowdEnergy: 46,
    pressure: 34,
    batterStreak: 0,
    bowlerStreak: 0,
    bannerLabel: null,
    bannerTone: 'calm',
    isClutch: false,
  }
}

export function advanceEmotion(
  prev: EmotionSnapshot,
  ev: MatchBallEvent,
  context: {
    format: GameFormat
    isTest: boolean
    target?: number | null
    runsNow: number
    wktsNow: number
    ballsLeft: number
    batterRunsNow: number
    prevBatterRuns: number
    manualBoost?: number
  },
): EmotionSnapshot {
  let crowd = prev.crowdEnergy * 0.94 + 3.2 + (context.manualBoost ?? 0)
  let pressure = prev.pressure * 0.95 + 1.5
  let bStreak = prev.batterStreak
  let wStreak = prev.bowlerStreak
  let bannerLabel: string | null = null
  let bannerTone: EmotionSnapshot['bannerTone'] = 'calm'

  if (ev.isSix) {
    crowd += 24
    pressure -= 8
    bStreak = Math.max(1, bStreak + 2)
    wStreak = Math.min(-1, wStreak - 2)
    bannerLabel = bStreak >= 4 ? 'ON FIRE!!' : 'STADIUM ERUPTS'
    bannerTone = 'hype'
  } else if (ev.isBoundary) {
    crowd += 14
    pressure -= 5
    bStreak = Math.max(1, bStreak + 1)
    wStreak = Math.min(-1, wStreak - 1)
    bannerLabel = bStreak >= 3 ? 'PURE INTENT' : 'CRACKING FOUR'
    bannerTone = 'hype'
  } else if (ev.isWicket) {
    crowd += 20
    pressure += 22
    bStreak = -3
    wStreak = Math.max(2, wStreak + 3)
    bannerLabel = (ev.wicketType ?? '').toUpperCase().includes('BOWLED') ? 'TIMBER!' : 'BIG BREAKTHROUGH'
    bannerTone = 'wicket'
  } else if (ev.runs === 0) {
    crowd -= 2
    pressure += 6
    bStreak = Math.min(0, bStreak - 1)
    wStreak = Math.max(1, wStreak + 1)
    if (wStreak >= 4) {
      bannerLabel = 'PRESSURE BUILDING'
      bannerTone = 'tension'
    }
  } else {
    crowd += 3
    pressure -= 1
    bStreak = Math.max(0, bStreak)
  }

  // Milestone emotional peaks!
  if (context.prevBatterRuns < 100 && context.batterRunsNow >= 100) {
    crowd = Math.max(crowd, 96)
    bannerLabel = 'CENTURY!!'
    bannerTone = 'hype'
  } else if (context.prevBatterRuns < 50 && context.batterRunsNow >= 50) {
    crowd = Math.max(crowd, 84)
    bannerLabel = 'FIFTY UP!'
    bannerTone = 'hype'
  }

  // Close-chase & death-over tension!
  let isClutch = false
  if (!context.isTest && context.target && context.ballsLeft > 0 && context.ballsLeft <= 30) {
    const need = Math.max(0, context.target - context.runsNow)
    const rrr = (need * 6) / Math.max(1, context.ballsLeft)
    if (need > 0 && (context.ballsLeft <= 12 || (rrr >= 9 && rrr <= 22))) {
      isClutch = true
      pressure = Math.max(pressure, 76 + (context.ballsLeft <= 6 ? 16 : 6))
      crowd = Math.max(crowd, 78)
      if (!bannerLabel && context.ballsLeft === 6) {
        bannerLabel = 'LAST OVER!'
        bannerTone = 'tension'
      }
    }
  }
  if (context.wktsNow >= 8 && !context.isTest) {
    pressure = Math.max(pressure, 72)
    isClutch = true
  }

  crowd = Math.max(15, Math.min(100, Math.round(crowd)))
  pressure = Math.max(10, Math.min(100, Math.round(pressure)))

  const batterMood: PlayerMood =
    context.batterRunsNow >= 85
      ? 'HERO'
      : bStreak >= 3
        ? 'ON_FIRE'
        : bStreak <= -3 || pressure >= 82
          ? 'SHAKEN'
          : bStreak >= 1
            ? 'FOCUSED'
            : 'CALM'

  const bowlerMood: BowlerMood =
    wStreak >= 4
      ? 'DEADLY'
      : wStreak >= 2
        ? 'LOCKED_IN'
        : wStreak <= -2
          ? 'UNDER_FIRE'
          : 'CALM'

  return {
    batterMood,
    bowlerMood,
    crowdEnergy: crowd,
    pressure,
    batterStreak: Math.max(-5, Math.min(6, bStreak)),
    bowlerStreak: Math.max(-5, Math.min(6, wStreak)),
    bannerLabel,
    bannerTone,
    isClutch,
  }
}

export function isKeyMomentBall(
  ev: MatchBallEvent,
  context: {
    isTest: boolean
    format: GameFormat
    ballsLeft: number
    target?: number | null
    runsNow: number
    batterRunsNow: number
    lastBallWasWicket: boolean
  },
): boolean {
  if (ev.declared) return false
  // Every innings start opener statement
  if (ev.over === 0 && ev.ball === 1) return true
  // Right after a wicket — tense new batter arrival
  if (context.lastBallWasWicket) return true
  // Batter approaching 50 or 100
  if ((context.batterRunsNow >= 46 && context.batterRunsNow <= 49) || (context.batterRunsNow >= 95 && context.batterRunsNow <= 99)) {
    return true
  }
  // Dramatic climax of a white-ball chase or final over
  if (!context.isTest) {
    if (context.ballsLeft > 0 && context.ballsLeft <= 12) return true
    if (context.target && context.ballsLeft > 0 && context.ballsLeft <= 24) {
      const need = context.target - context.runsNow
      if (need > 0 && need <= 42 && ev.ball === 1) return true
    }
    // Over climax on 3rd/final ball of powerplay/death
    if ((ev.over === 5 || ev.over === 14 || ev.over === 17 || ev.over === 18 || ev.over === 19) && ev.ball === 6) return true
  }
  // Natural big-event delivery about to unfold (gives player a chance to seize or rescue it!)
  if (ev.isSix || ev.isWicket) return true
  return false
}

export function resolveInteractiveBall(
  base: MatchBallEvent,
  decision: InteractiveDecision,
  emotion: EmotionSnapshot,
  runningDeltaSoFar: number,
  runningWktsDelta: number,
  seed: number,
): MatchBallEvent {
  const rng = Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1
  const confidenceBonus = emotion.batterMood === 'ON_FIRE' || emotion.batterMood === 'HERO' ? 0.14 : emotion.batterMood === 'SHAKEN' ? -0.1 : 0
  const intentMod = decision.intent === 'ATTACK' ? 0.12 : decision.intent === 'DEFEND' ? -0.12 : 0
  const bowlPressure = decision.bowlPlan === 'STRIKE' ? 0.1 : decision.bowlPlan === 'CONTAIN' ? -0.04 : 0

  let runs = base.runs
  let isBoundary = base.isBoundary
  let isSix = base.isSix
  let isWicket = base.isWicket
  let wicketType = base.wicketType
  let commentary = base.commentary

  const timing = decision.timing
  const shot = decision.shot

  if (timing === 'PERFECT') {
    isWicket = false
    wicketType = undefined
    if (shot === 'LOFT') {
      const sixProb = 0.72 + confidenceBonus + intentMod - bowlPressure * 0.4
      if (rng < sixProb) {
        runs = 6
        isSix = true
        isBoundary = true
        commentary = pick(BAT_COMMENTARY.LOFT_PERFECT, seed)
      } else {
        runs = 4
        isSix = false
        isBoundary = true
        commentary = pick(BAT_COMMENTARY.DRIVE_PERFECT, seed)
      }
    } else if (shot === 'DRIVE') {
      runs = rng < 0.25 + confidenceBonus ? 6 : 4
      isSix = runs === 6
      isBoundary = true
      commentary = runs === 6 ? pick(BAT_COMMENTARY.LOFT_PERFECT, seed) : pick(BAT_COMMENTARY.DRIVE_PERFECT, seed)
    } else if (shot === 'ROTATE') {
      runs = rng < 0.55 ? 2 : rng < 0.8 ? 3 : 4
      isBoundary = runs === 4
      isSix = false
      commentary = pick(BAT_COMMENTARY.ROTATE_PERFECT, seed)
    } else {
      runs = 1
      isBoundary = false
      isSix = false
      commentary = pick(BAT_COMMENTARY.DEFEND_GOOD, seed)
    }
  } else if (timing === 'GOOD') {
    if (shot === 'LOFT') {
      if (rng < 0.16 + bowlPressure) {
        runs = 0
        isBoundary = false
        isSix = false
        isWicket = true
        wicketType = 'CAUGHT'
        commentary = pick(BAT_COMMENTARY.EDGE_WICKET, seed)
      } else if (rng < 0.48 + confidenceBonus) {
        runs = 6
        isSix = true
        isBoundary = true
        commentary = pick(BAT_COMMENTARY.LOFT_PERFECT, seed)
      } else if (rng < 0.78) {
        runs = 4
        isSix = false
        isBoundary = true
        commentary = pick(BAT_COMMENTARY.DRIVE_PERFECT, seed)
      } else {
        runs = 2
        isBoundary = false
        isSix = false
        commentary = pick(BAT_COMMENTARY.ROTATE_PERFECT, seed)
      }
    } else if (shot === 'DRIVE') {
      isWicket = rng < 0.06 + bowlPressure * 0.5
      if (isWicket) {
        runs = 0
        isBoundary = false
        isSix = false
        wicketType = 'CAUGHT'
        commentary = pick(BAT_COMMENTARY.EDGE_WICKET, seed)
      } else if (rng < 0.52 + confidenceBonus) {
        runs = 4
        isBoundary = true
        isSix = false
        commentary = pick(BAT_COMMENTARY.DRIVE_PERFECT, seed)
      } else {
        runs = rng < 0.65 ? 2 : 1
        isBoundary = false
        isSix = false
        commentary = pick(BAT_COMMENTARY.ROTATE_PERFECT, seed)
      }
    } else if (shot === 'ROTATE') {
      isWicket = false
      wicketType = undefined
      runs = rng < 0.7 ? 1 : 2
      isBoundary = false
      isSix = false
      commentary = pick(BAT_COMMENTARY.ROTATE_PERFECT, seed)
    } else {
      isWicket = false
      wicketType = undefined
      runs = 0
      isBoundary = false
      isSix = false
      commentary = pick(BAT_COMMENTARY.DEFEND_GOOD, seed)
    }
  } else {
    // EARLY or LATE mistime — real risk creates real drama!
    const risk = shot === 'LOFT' ? 0.46 : shot === 'DRIVE' ? 0.28 : shot === 'ROTATE' ? 0.14 : 0.05
    if (rng < risk + bowlPressure) {
      runs = 0
      isBoundary = false
      isSix = false
      isWicket = true
      wicketType = timing === 'EARLY' ? 'CAUGHT' : 'BOWLED'
      commentary = pick(BAT_COMMENTARY.EDGE_WICKET, seed)
    } else if (shot === 'DEFEND') {
      runs = 0
      isBoundary = false
      isSix = false
      isWicket = false
      wicketType = undefined
      commentary = pick(BAT_COMMENTARY.DEFEND_GOOD, seed)
    } else {
      runs = rng < 0.26 ? 1 : 0
      isBoundary = false
      isSix = false
      isWicket = false
      wicketType = undefined
      commentary = pick(BAT_COMMENTARY.DOT_PRESSURE, seed)
    }
  }

  // Re-compute score text incorporating cumulative delta
  const [rRaw, wRaw] = base.scoreText.split('/')
  const nextRuns = Math.max(0, (Number(rRaw.replace('d', '')) || 0) + runningDeltaSoFar + (runs - base.runs))
  const nextWkts = Math.min(10, Math.max(0, (Number(wRaw) || 0) + runningWktsDelta + ((isWicket ? 1 : 0) - (base.isWicket ? 1 : 0))))
  const probSwing = isWicket ? -12 : isSix ? 10 : isBoundary ? 6 : runs === 0 ? -3 : 1
  const winProbAfter = Math.max(3, Math.min(97, Math.round(base.winProbAfter + probSwing)))

  return {
    ...base,
    runs,
    isBoundary,
    isSix,
    isWicket,
    wicketType,
    commentary,
    scoreText: `${nextRuns}/${nextWkts}`,
    winProbAfter,
  }
}

export function applyScoreDelta(
  ev: MatchBallEvent,
  runDelta: number,
  wktDelta: number,
): MatchBallEvent {
  if (runDelta === 0 && wktDelta === 0) return ev
  const [rRaw, wRaw] = ev.scoreText.split('/')
  const nextRuns = Math.max(0, (Number(rRaw.replace('d', '')) || 0) + runDelta)
  const nextWkts = Math.min(10, Math.max(0, (Number(wRaw) || 0) + wktDelta))
  return {
    ...ev,
    scoreText: `${nextRuns}/${nextWkts}`,
  }
}

export const MOOD_META: Record<PlayerMood | BowlerMood, { label: string; badgeClass: string }> = {
  CALM: { label: 'CALM', badgeClass: 'bg-war-elevated text-text-muted border-war-border' },
  FOCUSED: { label: 'FOCUSED', badgeClass: 'bg-white text-text-primary border-war-border' },
  ON_FIRE: { label: 'ON FIRE', badgeClass: 'bg-[#C82560] text-[#FAF6EE] border-[#C82560] ci-fire-pulse' },
  HERO: { label: 'UNSTOPPABLE', badgeClass: 'bg-[#E5B24C] text-[#1E1916] border-[#E5B24C] ci-fire-pulse' },
  SHAKEN: { label: 'UNDER HEAT', badgeClass: 'bg-[#1E1916] text-[#FF93BF] border-[#C82560] ci-heartbeat' },
  LOCKED_IN: { label: 'LOCKED IN', badgeClass: 'bg-[#1E1916] text-[#FAF6EE] border-[#1E1916]' },
  DEADLY: { label: 'DEADLY', badgeClass: 'bg-[#C82560] text-[#FAF6EE] border-[#C82560] ci-fire-pulse' },
  UNDER_FIRE: { label: 'RATTLED', badgeClass: 'bg-[#FCE8EF] text-[#C82560] border-[#C82560]' },
}
