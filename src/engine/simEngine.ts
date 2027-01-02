import { DIFFICULTY_META, FORMAT_META } from '../data/indiaConditions'
import type {
  BatterLine,
  BowlerLine,
  GameConfig,
  InningsSummary,
  MatchBallEvent,
  MatchSimulationResult,
  Player,
  TeamSetup,
} from '../data/types'
import { clamp, createRng, pickWeighted } from './rng'
import { evaluateSlotFit, getActiveTraits } from './positions'

const TEST_DAY_BALLS = 90 * 6 // 90 overs/day = 540 legal balls
const TEST_MAX_BALLS = TEST_DAY_BALLS * 5 // 5 full days = 450 overs = 2,700 legal balls

function oversStr(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`
}

function getSessionForBall(matchBallIndex: number): 'Morning' | 'Afternoon' | 'Evening' {
  const ballOfDay = matchBallIndex % TEST_DAY_BALLS
  if (ballOfDay < 180) return 'Morning'
  if (ballOfDay < 360) return 'Afternoon'
  return 'Evening'
}

function selectBowlers(team: TeamSetup, config: GameConfig): Player[] {
  const fmt = config.format
  const ranked = [...team.xi].sort((a, b) => {
    const ta = getActiveTraits(a, config.scoreBasis)
    const tb = getActiveTraits(b, config.scoreBasis)
    const ra = a.records[fmt]
    const rb = b.records[fmt]
    // Weight real format bowling stats (wickets/match + economy control) alongside role & skill
    const statA =
      ra.matches > 0 && ra.wickets > 0
        ? (ra.wickets / ra.matches) * 18 + Math.max(0, (fmt === 'TEST' ? 4.2 : fmt === 'ODI' ? 6.2 : 9.8) - ra.econ) * 3.5
        : 0
    const statB =
      rb.matches > 0 && rb.wickets > 0
        ? (rb.wickets / rb.matches) * 18 + Math.max(0, (fmt === 'TEST' ? 4.2 : fmt === 'ODI' ? 6.2 : 9.8) - rb.econ) * 3.5
        : 0
    const sa =
      (a.role === 'BOWL' ? 36 : a.role === 'AR' ? 22 : 0) +
      Math.max(ta.paceBowling, ta.swingBowling, ta.spinBowling) * 0.55 +
      statA
    const sb =
      (b.role === 'BOWL' ? 36 : b.role === 'AR' ? 22 : 0) +
      Math.max(tb.paceBowling, tb.swingBowling, tb.spinBowling) * 0.55 +
      statB
    return sb - sa
  })
  const count = fmt === 'TEST' ? 5 : 6
  return ranked.slice(0, Math.min(count, ranked.length))
}

/**
 * Computes direct format-stat modifiers from EACH player's ACTUAL career numbers
 * (`avg`, `sr`, `econ`, `bowlAvg`, `wickets/match`, `matches`).
 * Returns multipliers so real stats directly govern runs, boundaries, dots & wickets!
 */
function computeStatMods(batter: Player, bowler: Player, format: GameConfig['format']) {
  const bRec = batter.records[format]
  const wRec = bowler.records[format]
  const isTest = format === 'TEST'
  const isOdi = format === 'ODI'

  // Format baseline real-world averages
  const refBatAvg = isTest ? 36 : isOdi ? 35 : 27
  const refBatSr = isTest ? 52 : isOdi ? 88 : 132
  const refEcon = isTest ? 3.2 : isOdi ? 5.3 : 8.1
  const refWpm = isTest ? 2.6 : isOdi ? 1.1 : 0.9

  // Dampen tiny sample sizes gently (0 matches falls back to 1.0 neutral)
  const bSample = bRec.matches >= 10 ? 1 : bRec.matches > 0 ? 0.5 + bRec.matches * 0.05 : 0
  const wSample = wRec.matches >= 10 && wRec.wickets > 0 ? 1 : wRec.wickets > 0 ? 0.5 + wRec.matches * 0.05 : 0

  // Batter real-stat multipliers: higher real Avg => lower dismissal risk; higher real SR => more 4s/6s
  const batAvgDiff = bSample > 0 ? clamp((bRec.avg - refBatAvg) / 28, -0.55, 0.65) * bSample : 0
  const batSrDiff = bSample > 0 ? clamp((bRec.sr - refBatSr) / (isTest ? 30 : isOdi ? 32 : 42), -0.45, 0.6) * bSample : 0

  // Bowler real-stat multipliers: lower real Econ => tighter scoring; higher wkts/match => higher wicket threat
  const econDiff = wSample > 0 && wRec.econ > 0 ? clamp((refEcon - wRec.econ) / (isTest ? 1.4 : isOdi ? 1.6 : 2.4), -0.5, 0.55) * wSample : 0
  const wpm = wRec.matches > 0 ? wRec.wickets / wRec.matches : 0
  const wpmDiff = wSample > 0 ? clamp((wpm - refWpm) / (isTest ? 2.2 : 0.9), -0.4, 0.6) * wSample : 0
  const bowlAvgDiff =
    isTest && wSample > 0 && wRec.bowlAvg !== null && wRec.bowlAvg > 0
      ? clamp((32 - wRec.bowlAvg) / 20, -0.4, 0.5) * wSample
      : 0

  return {
    /** Applied to wicket probability (<1 safer batter, >1 more lethal bowler) */
    wicketMult: clamp(1 - batAvgDiff * 0.34 + wpmDiff * 0.32 + bowlAvgDiff * 0.28, 0.52, 1.75),
    /** Applied to boundary (4s & 6s) probability */
    boundaryMult: clamp(1 + batSrDiff * 0.38 + batAvgDiff * 0.14 - econDiff * 0.28, 0.55, 1.75),
    /** Applied to dot ball probability */
    dotMult: clamp(1 - batSrDiff * 0.24 - batAvgDiff * 0.1 + econDiff * 0.28, 0.65, 1.45),
    /** Additive skill bonus directly reflected in effBat / effBowl */
    batStatShift: (batAvgDiff * 14 + batSrDiff * 12),
    bowlStatShift: (econDiff * 12 + wpmDiff * 14 + bowlAvgDiff * 10),
  }
}

function estimateWinProb(
  runsNeeded: number,
  ballsLeft: number,
  wicketsLeft: number,
  format: GameConfig['format'],
): number {
  if (runsNeeded <= 0) return 99
  if (wicketsLeft <= 0 || ballsLeft <= 0) return 1
  const rrr = (runsNeeded * 6) / Math.max(1, ballsLeft)
  const parRrr = format === 'TEST' ? 3.5 : format === 'ODI' ? 5.9 : 8.8
  const wFactor = (wicketsLeft - 5) * 6.5
  const rFactor = (parRrr - rrr) * (format === 'TEST' ? 14 : 9.2)
  return clamp(Math.round(50 + wFactor + rFactor), 2, 98)
}

interface SimInningsOpts {
  rng: () => number
  batting: TeamSetup
  bowling: TeamSetup
  config: GameConfig
  inningsNumber: number
  target: number | null
  matchBallsBefore?: number
  startRuns?: number
  startWickets?: number
  captureLog: boolean
  maxBallsOverride?: number
  isFollowOn?: boolean
  /** Test declaration callback: returns true if captain declares right now */
  shouldDeclare?: (state: { runs: number; wickets: number; inningsBalls: number; matchBalls: number; remainingMatchBalls: number }) => boolean
}

function simulateInnings(opts: SimInningsOpts): InningsSummary & { matchBallsAfter: number } {
  const { rng, batting, bowling, config, inningsNumber, target, captureLog } = opts
  const fmt = FORMAT_META[config.format]
  const isTest = config.format === 'TEST'
  const diff = DIFFICULTY_META[config.difficulty]
  const mod = config.randomModifier
  const cond = config.condition

  const matchStartBall = opts.matchBallsBefore ?? 0
  const maxBalls = opts.maxBallsOverride ?? fmt.overs * 6
  const maxBowlerOvers = isTest ? 99 : fmt.maxBowlerOvers
  const bowlers = selectBowlers(bowling, config)

  let runs = opts.startRuns ?? 0
  let wickets = Math.min(9, opts.startWickets ?? 0)
  let legalBalls = 0
  let fours = 0
  let sixes = 0
  let declared = false
  const phaseRuns = { powerplay: 0, middle: 0, death: 0 }
  const fallOfWickets: Array<{ wicket: number; score: number; batterName: string; overText: string }> = []

  const batMap = new Map<string, BatterLine>()
  batting.xi.forEach((p, idx) => {
    batMap.set(p.id, {
      playerId: p.id,
      name: p.shortName,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
      dismissal: 'not out',
      batPos: idx + 1,
    })
  })
  const bowlMap = new Map<string, BowlerLine>()
  bowlers.forEach((p) => {
    bowlMap.set(p.id, {
      playerId: p.id,
      name: p.shortName,
      balls: 0,
      runs: 0,
      wickets: 0,
      dots: 0,
    })
  })

  let strikerIdx = Math.min(9, wickets)
  let nonStrikerIdx = Math.min(10, wickets + 1)
  let nextIdx = Math.min(11, nonStrikerIdx + 1)
  const oversUsed = new Map<string, number>()
  let lastBowlerId = ''
  const rawLog: MatchBallEvent[] = []
  const dismissals = isTest
    ? ['caught', 'bowled', 'lbw', 'c slip', 'c wk', 'c & b']
    : ['caught', 'bowled', 'lbw', 'caught slip', 'c & b']

  const intentAttack = batting.intent === 'ATTACK' ? 1.14 : batting.intent === 'DEFEND' ? 0.87 : 1.0
  const intentRisk = batting.intent === 'ATTACK' ? 1.18 : batting.intent === 'DEFEND' ? 0.76 : 1.0
  const bowlStrike = bowling.bowlPlan === 'STRIKE' ? 1.14 : bowling.bowlPlan === 'CONTAIN' ? 0.86 : 1.0
  const bowlLeak = bowling.bowlPlan === 'STRIKE' ? 1.1 : bowling.bowlPlan === 'CONTAIN' ? 0.9 : 1.0
  const diffBatShift = batting.meta.isHuman ? -diff.aiSkillBonus * 0.45 : diff.aiSkillBonus * 0.45

  // Step size: ball-by-ball in white-ball; 1-over (or 3-ball) smooth steps in Test
  const stepBalls = isTest && !captureLog ? 6 : isTest ? 3 : 1
  const dayStart = isTest ? Math.min(5, Math.floor(matchStartBall / TEST_DAY_BALLS) + 1) : undefined

  while (legalBalls < maxBalls && wickets < 10) {
    if (target !== null && runs >= target) break

    const curMatchBall = matchStartBall + legalBalls
    if (isTest && curMatchBall >= TEST_MAX_BALLS) break

    const over = Math.floor(legalBalls / 6)
    const ballInOver = (legalBalls % 6) + 1
    const day = isTest ? Math.min(5, Math.floor(curMatchBall / TEST_DAY_BALLS) + 1) : undefined
    const session = isTest ? getSessionForBall(curMatchBall) : undefined
    // Authentic Day 1 -> Day 5 pitch wear (spinners feast on cracked Day 4-5 pitches!)
    const dayWear = isTest ? 1 + (day! - 1) * cond.wearPerDay : 1

    const phase: 'powerplay' | 'middle' | 'death' = isTest
      ? 'middle'
      : config.format === 'ODI'
        ? over < 10
          ? 'powerplay'
          : over < 40
            ? 'middle'
            : 'death'
        : over < 6
          ? 'powerplay'
          : over < 15
            ? 'middle'
            : 'death'

    // Select bowler at over start
    let bowler = bowlers[0]
    if (ballInOver === 1 || !lastBowlerId) {
      const eligible = bowlers.filter(
        (b) => (oversUsed.get(b.id) ?? 0) < maxBowlerOvers && b.id !== lastBowlerId,
      )
      const pool = eligible.length > 0 ? eligible : bowlers
      const weighted = pool.map((b) => {
        const tb = getActiveTraits(b, config.scoreBasis)
        let w = 10 + Math.max(tb.paceBowling, tb.swingBowling, tb.spinBowling) * 0.2
        if (phase === 'powerplay' && b.bowlingType === 'SWING') w *= 1.65
        if (phase === 'powerplay' && b.bowlingType === 'FAST') w *= 1.35
        if (phase === 'middle' && b.bowlingType === 'SPIN') w *= 1.6 * cond.spinMult
        if (phase === 'death' && b.bowlingType === 'FAST') w *= 1.55
        if (isTest && day! >= 3 && b.bowlingType === 'SPIN') w *= 2.05
        if (isTest && day === 1 && session === 'Morning' && b.bowlingType === 'SWING') w *= 1.75
        return { item: b, weight: w }
      })
      bowler = pickWeighted(rng, weighted)
      lastBowlerId = bowler.id
      oversUsed.set(bowler.id, (oversUsed.get(bowler.id) ?? 0) + 1)
    } else {
      bowler = bowlers.find((b) => b.id === lastBowlerId) ?? bowlers[0]
    }

    const batter = batting.xi[strikerIdx] ?? batting.xi[Math.min(10, wickets)]
    const bLine = batMap.get(batter.id)!
    const wLine = bowlMap.get(bowler.id)!
    const batTraits = getActiveTraits(batter, config.scoreBasis)
    const bowlTraits = getActiveTraits(bowler, config.scoreBasis)
    const posFit = evaluateSlotFit(batter, strikerIdx + 1, config.format)

    const isSpin = bowler.bowlingType === 'SPIN'
    // Direct player career stats (Avg, SR, Economy, Wickets/Match, Test Bowl Avg) drive every ball!
    const statMods = computeStatMods(batter, bowler, config.format)

    const effBat =
      (isSpin ? batTraits.batVsSpin * 0.62 : batTraits.batVsPace * 0.62) +
      (isTest ? batTraits.patience * 0.34 + batTraits.powerHitting * 0.04 : phase === 'death' ? batTraits.powerHitting * 0.34 + batTraits.patience * 0.04 : batTraits.powerHitting * 0.24 + batTraits.patience * 0.14) +
      posFit.bonus +
      diffBatShift +
      statMods.batStatShift

    const effBowl = (isSpin
      ? bowlTraits.spinBowling * cond.spinMult * dayWear * (mod?.spinBoost ?? 1)
      : (bowlTraits.paceBowling * 0.55 * cond.paceMult + bowlTraits.swingBowling * 0.45 * cond.swingMult * (mod?.swingBoost ?? 1)) *
        (phase === 'powerplay' || (isTest && day === 1 && session === 'Morning') ? 1.07 : 1.0)) +
      statMods.bowlStatShift

    const delta = (effBat - effBowl) / 38

    // Authentic Test scoring rate (~3.1-3.7 RPO) vs white-ball
    const wBase = isTest ? 0.017 : config.format === 'ODI' ? 0.027 : phase === 'death' ? 0.068 : 0.043
    const fourBase = isTest ? 0.068 : config.format === 'ODI' ? 0.088 : phase === 'powerplay' ? 0.145 : phase === 'death' ? 0.132 : 0.096
    const sixBase = isTest ? 0.007 : config.format === 'ODI' ? 0.022 : phase === 'death' ? 0.102 : 0.048
    const dotBase = isTest ? 0.72 : config.format === 'ODI' ? 0.48 : phase === 'powerplay' ? 0.38 : 0.27

    let chaseBoost = 1
    let chaseRisk = 1
    if (target !== null && !isTest) {
      const left = Math.max(1, maxBalls - legalBalls)
      const rrr = ((target - runs) * 6) / left
      const ref = config.format === 'ODI' ? 6.2 : 9.6
      if (rrr > ref + 2.4) {
        chaseBoost = 1.24
        chaseRisk = 1.36
      } else if (rrr > ref + 0.8) {
        chaseBoost = 1.09
        chaseRisk = 1.12
      } else if (rrr < ref - 2.6) {
        chaseBoost = 0.88
        chaseRisk = 0.76
      }
    }

    const deathDiff = phase === 'death' ? cond.deathDifficulty : 1
    const wProb = clamp(
      wBase * (1.06 - delta * 0.32) * statMods.wicketMult * bowlStrike * intentRisk * chaseRisk * (mod?.wicketRiskMult ?? 1) * (isTest ? Math.pow(dayWear, 0.85) : 1) / Math.pow(cond.batMult, 0.45),
      0.008,
      0.16,
    )
    const fourProb = clamp(fourBase * (1 + delta * 0.42) * statMods.boundaryMult * cond.batMult * intentAttack * bowlLeak * chaseBoost / Math.pow(deathDiff, 0.3), 0.025, 0.34)
    const sixProb = clamp(sixBase * (1 + delta * 0.55) * statMods.boundaryMult * cond.batMult * intentAttack * bowlLeak * chaseBoost / Math.pow(deathDiff, 0.45), 0.003, 0.26)
    const dotProb = clamp(dotBase * (1 - delta * 0.26) * statMods.dotMult / Math.pow(cond.batMult, 0.3), 0.14, 0.82)
    const twoProb = isTest ? 0.048 : 0.085
    const oneProb = isTest ? 0.155 : 0.36

    const deltaBalls = Math.min(stepBalls, maxBalls - legalBalls, isTest ? TEST_MAX_BALLS - curMatchBall : maxBalls)
    if (deltaBalls <= 0) break

    let bRuns = 0
    let isWicket = false
    let wType: string | undefined
    let isBoundary = false
    let isSix = false
    let commentary = ''

    const outcome = pickWeighted<string>(rng, [
      { item: 'W', weight: wProb * (isTest ? Math.min(2.6, 1 + (deltaBalls - 1) * 0.42) : 1) },
      { item: '6', weight: sixProb },
      { item: '4', weight: fourProb },
      { item: '2', weight: twoProb },
      { item: '1', weight: oneProb },
      { item: '0', weight: dotProb },
    ])

    legalBalls += deltaBalls
    bLine.balls += deltaBalls
    wLine.balls += deltaBalls

    if (outcome === 'W') {
      isWicket = true
      wickets += 1
      wLine.wickets += 1
      wLine.dots += deltaBalls
      bLine.out = true
      wType = dismissals[Math.floor(rng() * dismissals.length)]
      bLine.dismissal = `${wType} b ${bowler.shortName}`
      fallOfWickets.push({
        wicket: wickets,
        score: runs,
        batterName: batter.shortName,
        overText: oversStr(legalBalls),
      })
      commentary = `WICKET! ${bowler.shortName} removes ${batter.shortName} (${wType})!`
      strikerIdx = Math.min(10, nextIdx)
      nextIdx += 1
    } else {
      const unitRuns = Number(outcome)
      // Realistic multi-ball scoring when simulating 3-ball / 6-ball Test chunks
      bRuns = deltaBalls === 1 ? unitRuns : unitRuns + (rng() < 0.42 ? 1 : 0) + (deltaBalls >= 6 && rng() < 0.45 ? 1 : 0)
      runs += bRuns
      bLine.runs += bRuns
      wLine.runs += bRuns
      phaseRuns[phase] += bRuns
      if (unitRuns === 0 && bRuns === 0) {
        wLine.dots += deltaBalls
        commentary = `${bowler.shortName} keeps ${batter.shortName} pinned down (${isTest ? `${session}` : 'tight'}).`
      } else if (unitRuns === 4) {
        fours += 1
        bLine.fours += 1
        isBoundary = true
        commentary = `FOUR! Crisp drive by ${batter.shortName} off ${bowler.shortName}.`
      } else if (unitRuns === 6) {
        sixes += 1
        bLine.sixes += 1
        isBoundary = true
        isSix = true
        commentary = `SIX! ${batter.shortName} launches ${bowler.shortName} into the crowd!`
      } else {
        commentary = `${batter.shortName} nudges ${bRuns} to rotate strike.`
      }
      if (bRuns % 2 === 1) {
        ;[strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx]
      }
    }

    if (legalBalls % 6 === 0) {
      ;[strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx]
    }

    // Check tactical Test Declaration right after each over chunk
    const declaredNow =
      isTest &&
      opts.shouldDeclare &&
      wickets < 10 &&
      opts.shouldDeclare({
        runs,
        wickets,
        inningsBalls: legalBalls,
        matchBalls: matchStartBall + legalBalls,
        remainingMatchBalls: Math.max(0, TEST_MAX_BALLS - (matchStartBall + legalBalls)),
      })

    if (captureLog) {
      const winProbAfter = target !== null
        ? estimateWinProb(target - runs, maxBalls - legalBalls, 10 - wickets, config.format)
        : clamp(Math.round(50 + ((runs * 6) / Math.max(1, legalBalls) - (isTest ? 3.3 : config.format === 'ODI' ? 5.6 : 8.6)) * 8 - wickets * 4), 10, 90)

      rawLog.push({
        innings: inningsNumber,
        day,
        session,
        over,
        ball: ballInOver,
        batterId: batter.id,
        batterName: batter.shortName,
        bowlerId: bowler.id,
        bowlerName: bowler.shortName,
        runs: bRuns,
        isWicket,
        wicketType: wType,
        isBoundary,
        isSix,
        scoreText: `${runs}/${wickets}${declaredNow ? 'd' : ''}`,
        commentary: declaredNow
          ? `DECLARATION! ${batting.meta.name} declare at ${runs}/${wickets}d!`
          : commentary,
        winProbAfter,
        declared: declaredNow || undefined,
        followOn: opts.isFollowOn || undefined,
      })
    }

    if (declaredNow) {
      declared = true
      break
    }
  }

  // Keep live Test playback punchy (~70–90 key events per innings) while preserving wickets, sixes & final event
  let ballLog = rawLog
  if (isTest && rawLog.length > 90) {
    const stride = Math.ceil(rawLog.length / 72)
    ballLog = rawLog.filter((ev, i) => i === 0 || i === rawLog.length - 1 || ev.isWicket || ev.isSix || ev.declared || i % stride === 0)
  }

  const matchBallsAfter = matchStartBall + legalBalls
  const dayEnd = isTest ? Math.min(5, Math.floor(Math.max(0, matchBallsAfter - 1) / TEST_DAY_BALLS) + 1) : undefined

  const allBatLines = Array.from(batMap.values())
  const battingCard = allBatLines.filter((b) => b.balls > 0 || b.out)
  const didNotBat = allBatLines.filter((b) => b.balls === 0 && !b.out).map((b) => b.name)

  return {
    teamId: batting.meta.id,
    teamName: batting.meta.name,
    inningsNumber,
    runs,
    wickets,
    balls: legalBalls,
    oversText: oversStr(legalBalls),
    fours,
    sixes,
    declared,
    isFollowOn: opts.isFollowOn,
    dayStart,
    dayEnd,
    phaseRuns,
    extras: 0,
    didNotBat,
    fallOfWickets,
    battingCard,
    bowlingCard: Array.from(bowlMap.values()).filter((w) => w.balls > 0),
    ballLog,
    matchBallsAfter,
  }
}

function findPlayerOfMatch(innings: InningsSummary[]): string {
  const scores = new Map<string, number>()
  for (const inn of innings) {
    for (const b of inn.battingCard) {
      scores.set(b.name, (scores.get(b.name) ?? 0) + b.runs + b.sixes * 3 + b.fours * 1.2)
    }
    for (const w of inn.bowlingCard) {
      const econ = w.balls > 0 ? (w.runs * 6) / w.balls : 6
      scores.set(w.name, (scores.get(w.name) ?? 0) + w.wickets * 24 + Math.max(0, (8 - econ) * 2.5))
    }
  }
  let best = '—'
  let max = -1
  for (const [n, s] of scores.entries()) {
    if (s > max) {
      max = s
      best = n
    }
  }
  return best
}

function extractTurningPoints(log: MatchBallEvent[]): MatchSimulationResult['turningPoints'] {
  const points: Array<{ label: string; detail: string; swing: number }> = []
  for (let i = 1; i < log.length; i++) {
    const prev = log[i - 1].winProbAfter
    const cur = log[i].winProbAfter
    const swing = cur - prev
    if (Math.abs(swing) >= 6 || log[i].isWicket || log[i].isSix || log[i].declared) {
      points.push({
        label: log[i].day ? `D${log[i].day} Ov ${log[i].over}` : `Ov ${log[i].over}.${log[i].ball}`,
        detail: log[i].commentary,
        swing,
      })
    }
  }
  points.sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing))
  return points.slice(0, 3)
}

function sampleWinSeries(log: MatchBallEvent[]): MatchSimulationResult['winProbSeries'] {
  if (log.length === 0) return [{ label: 'Start', probB: 50 }]
  const out: MatchSimulationResult['winProbSeries'] = [{ label: '0.0', probB: 50 }]
  const stride = Math.max(1, Math.floor(log.length / 24))
  for (let i = 0; i < log.length; i++) {
    const b = log[i]
    if (i % stride === 0 || b.isWicket || i === log.length - 1) {
      out.push({ label: b.day ? `D${b.day}` : `${b.over}.${b.ball}`, probB: b.winProbAfter, wicket: b.isWicket })
    }
  }
  return out
}

/**
 * Simulates:
 * - Authentic 5-Day, 4-Innings Test Match (90 overs/day = 450 overs, Morning/Afternoon/Evening sessions,
 *   pitch wear, smart Declarations `d`, MCC Law 14 Follow-On `f/o` at 200+ lead, Innings Victory, Draw on Day 5!)
 * - White-ball (T20 / ODI / IPL) chases & head-to-head room matches
 */
export function simulateMatch(
  teamA: TeamSetup, // bats first (or defends target in Batting-Only)
  teamB: TeamSetup, // bats second (human in Solo)
  config: GameConfig,
  seed: string,
  captureLog = true,
  fixedTarget?: number,
): MatchSimulationResult {
  const rng = createRng(seed)
  const isTest = config.format === 'TEST'

  const followOnThreshold = config.settings?.followOnThreshold === undefined ? 200 : config.settings.followOnThreshold
  const autoDeclare = config.settings?.autoDeclareTest ?? true

  if (isTest && !fixedTarget) {
    // === AUTHENTIC 5-DAY, 4-INNINGS TEST MATCH ===
    let matchClock = 0

    // 1ST INNINGS (Team A) — may declare at 440–520+ or when past 130 overs
    const inn1 = simulateInnings({
      rng,
      batting: teamA,
      bowling: teamB,
      config,
      inningsNumber: 1,
      target: null,
      matchBallsBefore: matchClock,
      captureLog,
      maxBallsOverride: 155 * 6,
      shouldDeclare: autoDeclare
        ? ({ runs, wickets, inningsBalls }) =>
            (runs >= 480 && wickets >= 6) || (runs >= 540) || (inningsBalls >= 138 * 6 && runs >= 410)
        : undefined,
    })
    matchClock = inn1.matchBallsAfter

    // 2ND INNINGS (Team B)
    const remainingAfter1 = Math.max(0, TEST_MAX_BALLS - matchClock)
    const inn2 = simulateInnings({
      rng,
      batting: teamB,
      bowling: teamA,
      config,
      inningsNumber: 2,
      target: null,
      matchBallsBefore: matchClock,
      captureLog,
      maxBallsOverride: Math.min(remainingAfter1, 155 * 6),
      shouldDeclare: autoDeclare
        ? ({ runs, wickets, inningsBalls }) =>
            (runs >= inn1.runs + 180 && wickets >= 6) || (runs >= 520) || (inningsBalls >= 135 * 6 && runs >= inn1.runs + 60)
        : undefined,
    })
    matchClock = inn2.matchBallsAfter

    const leadAfter2 = inn1.runs - inn2.runs
    const remainingAfter2 = Math.max(0, TEST_MAX_BALLS - matchClock)

    // MCC Law 14 Follow-On (f/o): configurable threshold (default 200; null disables follow-on)
    const followOnEnforced =
      followOnThreshold !== null &&
      leadAfter2 >= followOnThreshold &&
      remainingAfter2 >= 100 * 6 &&
      inn2.wickets === 10

    const inningsList: InningsSummary[] = [inn1, inn2]
    let winnerId: string | 'DRAW' | 'TIE' = 'DRAW'
    let winnerName = 'Match Drawn'
    let marginText = 'Day 5 Stumps — Match Drawn'
    let target4: number | undefined

    if (remainingAfter2 <= 0) {
      // Ran out of 5 days already
      winnerId = 'DRAW'
      winnerName = 'Match Drawn'
      marginText = 'Match Drawn (Day 5 Stumps reached)'
    } else if (followOnEnforced) {
      // === 3RD INNINGS: TEAM B FOLLOWS ON (f/o)! ===
      const inn3 = simulateInnings({
        rng,
        batting: teamB,
        bowling: teamA,
        config,
        inningsNumber: 3,
        target: null,
        matchBallsBefore: matchClock,
        captureLog,
        isFollowOn: true,
        maxBallsOverride: remainingAfter2,
      })
      matchClock = inn3.matchBallsAfter
      inningsList.push(inn3)

      const combinedB = inn2.runs + inn3.runs
      const remainingAfter3 = Math.max(0, TEST_MAX_BALLS - matchClock)

      if (inn3.wickets >= 10 && combinedB < inn1.runs) {
        // INNINGS VICTORY!
        const byRuns = inn1.runs - combinedB
        winnerId = teamA.meta.id
        winnerName = teamA.meta.name
        marginText = `${teamA.meta.name} won by an innings and ${byRuns} runs (f/o)`
      } else if (inn3.wickets >= 10 && combinedB === inn1.runs) {
        winnerId = 'TIE'
        winnerName = 'Match Tied'
        marginText = 'Match Tied after Follow-On!'
      } else if (remainingAfter3 <= 0) {
        winnerId = 'DRAW'
        winnerName = 'Match Drawn'
        marginText = `${teamB.meta.name} saved the Test on Day 5 after Follow-On (f/o)!`
      } else {
        // 4TH INNINGS: Team A chases the small target after f/o!
        target4 = combinedB - inn1.runs + 1
        const inn4 = simulateInnings({
          rng,
          batting: teamA,
          bowling: teamB,
          config,
          inningsNumber: 4,
          target: target4,
          matchBallsBefore: matchClock,
          captureLog,
          maxBallsOverride: remainingAfter3,
        })
        matchClock = inn4.matchBallsAfter
        inningsList.push(inn4)

        const totalA = inn1.runs + inn4.runs
        if (totalA > combinedB) {
          winnerId = teamA.meta.id
          winnerName = teamA.meta.name
          marginText = `${teamA.meta.name} won by ${Math.max(1, 10 - inn4.wickets)} wickets (after f/o)`
        } else if (inn4.wickets >= 10 && totalA < combinedB) {
          winnerId = teamB.meta.id
          winnerName = teamB.meta.name
          marginText = `${teamB.meta.name} won by ${combinedB - totalA} runs (historic f/o win!)`
        } else if (inn4.wickets >= 10 && totalA === combinedB) {
          winnerId = 'TIE'
          winnerName = 'Match Tied'
          marginText = 'Incredible Tied Test after Follow-On!'
        } else {
          winnerId = 'DRAW'
          winnerName = 'Match Drawn'
          marginText = 'Match Drawn (Day 5 Stumps)'
        }
      }
    } else {
      // === STANDARD TEST 3RD INNINGS (Team A bats again & may declare!) ===
      const inn3 = simulateInnings({
        rng,
        batting: teamA,
        bowling: teamB,
        config,
        inningsNumber: 3,
        target: null,
        matchBallsBefore: matchClock,
        captureLog,
        maxBallsOverride: Math.min(remainingAfter2, 125 * 6),
        shouldDeclare: autoDeclare
          ? ({ runs, remainingMatchBalls }) => {
              const lead = inn1.runs + runs - inn2.runs
              // Classic Test declaration leaving ~70-115 overs on Day 4/5!
              if (remainingMatchBalls <= 115 * 6 && lead >= 310) return true
              if (remainingMatchBalls <= 82 * 6 && lead >= 240) return true
              if (lead >= 430) return true
              return false
            }
          : undefined,
      })
      matchClock = inn3.matchBallsAfter
      inningsList.push(inn3)

      const totalA = inn1.runs + inn3.runs
      const remainingAfter3 = Math.max(0, TEST_MAX_BALLS - matchClock)
      target4 = totalA - inn2.runs + 1

      if (remainingAfter3 <= 0 || target4 <= 0) {
        winnerId = 'DRAW'
        winnerName = 'Match Drawn'
        marginText = 'Match Drawn (Day 5 Stumps reached)'
      } else {
        // === 4TH INNINGS CHASE (Team B on Day 4/5 worn surface!) ===
        const inn4 = simulateInnings({
          rng,
          batting: teamB,
          bowling: teamA,
          config,
          inningsNumber: 4,
          target: target4,
          matchBallsBefore: matchClock,
          captureLog,
          maxBallsOverride: remainingAfter3,
        })
        matchClock = inn4.matchBallsAfter
        inningsList.push(inn4)

        const totalB = inn2.runs + inn4.runs
        if (totalB > totalA) {
          winnerId = teamB.meta.id
          winnerName = teamB.meta.name
          marginText = `${teamB.meta.name} won by ${Math.max(1, 10 - inn4.wickets)} wickets`
        } else if (inn4.wickets >= 10 && totalA > totalB) {
          winnerId = teamA.meta.id
          winnerName = teamA.meta.name
          marginText = `${teamA.meta.name} won by ${totalA - totalB} runs`
        } else if (inn4.wickets >= 10 && totalA === totalB) {
          winnerId = 'TIE'
          winnerName = 'Match Tied'
          marginText = 'Match Tied — scores level on the final day!'
        } else {
          winnerId = 'DRAW'
          winnerName = 'Match Drawn'
          marginText = `Match Drawn (Day 5 Stumps · ${teamB.meta.name} ${inn4.runs}/${inn4.wickets})`
        }
      }
    }

    const lastInn = inningsList[inningsList.length - 1]
    const daysPlayed = Math.min(5, Math.max(1, Math.ceil(matchClock / TEST_DAY_BALLS)))

    return {
      id: seed,
      format: 'TEST',
      teamAId: teamA.meta.id,
      teamAName: teamA.meta.name,
      teamBId: teamB.meta.id,
      teamBName: teamB.meta.name,
      target: target4 && target4 > 0 ? target4 : undefined,
      innings: inningsList,
      winnerId,
      winnerName,
      marginText,
      winProbSeries: sampleWinSeries(lastInn.ballLog),
      turningPoints: extractTurningPoints(lastInn.ballLog),
      playerOfMatch: findPlayerOfMatch(inningsList),
      isTestDraw: winnerId === 'DRAW',
      followOnEnforced,
      daysPlayed,
    }
  }

  // White-ball (T20 / ODI / IPL) OR Batting-Only 4th-Innings Test Chase
  let inn1: InningsSummary
  let target: number
  if (fixedTarget) {
    target = fixedTarget
    inn1 = {
      teamId: teamA.meta.id,
      teamName: teamA.meta.name,
      inningsNumber: 1,
      runs: target - 1,
      wickets: 6,
      balls: FORMAT_META[config.format].overs * 6,
      oversText: `${FORMAT_META[config.format].overs}.0`,
      fours: Math.round((target - 1) * 0.08),
      sixes: Math.round((target - 1) * 0.03),
      phaseRuns: {
        powerplay: Math.round((target - 1) * 0.3),
        middle: Math.round((target - 1) * 0.42),
        death: Math.round((target - 1) * 0.28),
      },
      battingCard: [],
      bowlingCard: [],
      ballLog: [],
    }
  } else {
    inn1 = simulateInnings({ rng, batting: teamA, bowling: teamB, config, inningsNumber: 1, target: null, captureLog: false })
    target = inn1.runs + 1
  }

  const inn2 = simulateInnings({
    rng,
    batting: teamB,
    bowling: teamA,
    config,
    inningsNumber: isTest ? 4 : 2,
    target,
    matchBallsBefore: isTest ? TEST_DAY_BALLS * 3 + 180 : 0, // Day 4 afternoon -> Day 5 chase!
    startRuns: config.randomModifier?.startRuns ?? 0,
    startWickets: config.randomModifier?.startWicketsLost ?? 0,
    captureLog,
    maxBallsOverride: isTest ? 720 : undefined,
  })

  let winnerId: string | 'TIE' | 'DRAW' = 'TIE'
  let winnerName = 'Match Tied'
  let marginText = 'Scores level'

  if (inn2.runs >= target) {
    winnerId = teamB.meta.id
    winnerName = teamB.meta.name
    const ballsLeft = Math.max(0, (isTest ? 720 : FORMAT_META[config.format].overs * 6) - inn2.balls)
    marginText = `${teamB.meta.name} won by ${Math.max(1, 10 - inn2.wickets)} wkts (${ballsLeft}b left)`
  } else if (inn2.runs < target - 1) {
    if (isTest && inn2.wickets < 10) {
      winnerId = 'DRAW'
      winnerName = 'Match Drawn'
      marginText = `Match Drawn (Day 5 Stumps · ${inn2.runs}/${inn2.wickets})`
    } else {
      winnerId = teamA.meta.id
      winnerName = teamA.meta.name
      marginText = `${teamA.meta.name} won by ${target - 1 - inn2.runs} runs`
    }
  } else {
    if (isTest) {
      winnerId = 'DRAW'
      winnerName = 'Match Drawn'
      marginText = 'Historic Tied/Drawn Day 5 Finish!'
    } else {
      const winB = rng() < 0.5
      winnerId = winB ? teamB.meta.id : teamA.meta.id
      winnerName = winB ? teamB.meta.name : teamA.meta.name
      marginText = `${winnerName} won via Super Over!`
    }
  }

  return {
    id: seed,
    format: config.format,
    teamAId: teamA.meta.id,
    teamAName: teamA.meta.name,
    teamBId: teamB.meta.id,
    teamBName: teamB.meta.name,
    target,
    innings: [inn1, inn2],
    winnerId,
    winnerName,
    marginText,
    winProbSeries: sampleWinSeries(inn2.ballLog),
    turningPoints: extractTurningPoints(inn2.ballLog),
    playerOfMatch: findPlayerOfMatch([inn1, inn2]),
    isTestDraw: winnerId === 'DRAW',
  }
}
