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

function oversStr(balls: number): string {
  return `${Math.floor(balls / 6)}.${balls % 6}`
}

function selectBowlers(team: TeamSetup, config: GameConfig): Player[] {
  const ranked = [...team.xi].sort((a, b) => {
    const ta = getActiveTraits(a, config.scoreBasis)
    const tb = getActiveTraits(b, config.scoreBasis)
    const sa =
      (a.role === 'BOWL' ? 36 : a.role === 'AR' ? 22 : 0) +
      Math.max(ta.paceBowling, ta.swingBowling, ta.spinBowling)
    const sb =
      (b.role === 'BOWL' ? 36 : b.role === 'AR' ? 22 : 0) +
      Math.max(tb.paceBowling, tb.swingBowling, tb.spinBowling)
    return sb - sa
  })
  const count = config.format === 'TEST' ? 5 : 6
  return ranked.slice(0, Math.min(count, ranked.length))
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
  const parRrr = format === 'TEST' ? 3.6 : format === 'ODI' ? 5.9 : 8.8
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
  dayStart?: number
  startRuns?: number
  startWickets?: number
  captureLog: boolean
  maxBallsOverride?: number
}

function simulateInnings(opts: SimInningsOpts): InningsSummary {
  const { rng, batting, bowling, config, inningsNumber, target, captureLog } = opts
  const fmt = FORMAT_META[config.format]
  const isTest = config.format === 'TEST'
  const diff = DIFFICULTY_META[config.difficulty]
  const mod = config.randomModifier
  const cond = config.condition

  const maxBalls = opts.maxBallsOverride ?? fmt.overs * 6
  const maxBowlerOvers = fmt.maxBowlerOvers
  const bowlers = selectBowlers(bowling, config)

  let runs = opts.startRuns ?? 0
  let wickets = Math.min(9, opts.startWickets ?? 0)
  let legalBalls = 0
  let fours = 0
  let sixes = 0
  const phaseRuns = { powerplay: 0, middle: 0, death: 0 }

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
  const ballLog: MatchBallEvent[] = []
  const dismissals = ['caught', 'bowled', 'lbw', 'caught slip', 'c & b']

  // Intent modifiers
  const intentAttack = batting.intent === 'ATTACK' ? 1.14 : batting.intent === 'DEFEND' ? 0.87 : 1.0
  const intentRisk = batting.intent === 'ATTACK' ? 1.18 : batting.intent === 'DEFEND' ? 0.76 : 1.0
  const bowlStrike = bowling.bowlPlan === 'STRIKE' ? 1.14 : bowling.bowlPlan === 'CONTAIN' ? 0.86 : 1.0
  const bowlLeak = bowling.bowlPlan === 'STRIKE' ? 1.1 : bowling.bowlPlan === 'CONTAIN' ? 0.9 : 1.0

  // Hard/Easy tuning for human batting side
  const diffBatShift = batting.meta.isHuman ? -diff.aiSkillBonus * 0.45 : diff.aiSkillBonus * 0.45

  // Step size: 1 ball for white-ball log; fast 3-ball chunks for Test when not capturing log
  const stepBalls = isTest && !captureLog ? 3 : 1

  while (legalBalls < maxBalls && wickets < 10) {
    if (target !== null && runs >= target) break

    const over = Math.floor(legalBalls / 6)
    const ballInOver = (legalBalls % 6) + 1
    const day = isTest ? Math.min(5, (opts.dayStart ?? 1) + Math.floor(legalBalls / 540)) : undefined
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
        if (isTest && day! >= 3 && b.bowlingType === 'SPIN') w *= 1.9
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

    // Real Best-Position Fit bonus/penalty baked directly into the engine!
    const posFit = evaluateSlotFit(batter, strikerIdx + 1, config.format)

    const isSpin = bowler.bowlingType === 'SPIN'
    const effBat =
      (isSpin ? batTraits.batVsSpin * 0.62 : batTraits.batVsPace * 0.62) +
      (isTest ? batTraits.patience * 0.32 + batTraits.powerHitting * 0.06 : phase === 'death' ? batTraits.powerHitting * 0.34 + batTraits.patience * 0.04 : batTraits.powerHitting * 0.24 + batTraits.patience * 0.14) +
      posFit.bonus +
      diffBatShift

    const effBowl = isSpin
      ? bowlTraits.spinBowling * cond.spinMult * dayWear * (mod?.spinBoost ?? 1)
      : (bowlTraits.paceBowling * 0.55 * cond.paceMult + bowlTraits.swingBowling * 0.45 * cond.swingMult * (mod?.swingBoost ?? 1)) *
        (phase === 'powerplay' ? 1.06 : 1.0)

    const delta = (effBat - effBowl) / 38

    // Format & phase baselines
    let wBase = isTest ? 0.023 : config.format === 'ODI' ? 0.027 : phase === 'death' ? 0.068 : 0.043
    let fourBase = isTest ? 0.064 : config.format === 'ODI' ? 0.088 : phase === 'powerplay' ? 0.145 : phase === 'death' ? 0.132 : 0.096
    let sixBase = isTest ? 0.008 : config.format === 'ODI' ? 0.022 : phase === 'death' ? 0.102 : 0.048
    let dotBase = isTest ? 0.72 : config.format === 'ODI' ? 0.48 : phase === 'powerplay' ? 0.38 : 0.27

    // Chase pressure feedback loop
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
      wBase * (1.06 - delta * 0.32) * bowlStrike * intentRisk * chaseRisk * (mod?.wicketRiskMult ?? 1) * (isTest ? dayWear : 1) / Math.pow(cond.batMult, 0.45),
      0.01,
      0.16,
    )
    const fourProb = clamp(fourBase * (1 + delta * 0.42) * cond.batMult * intentAttack * bowlLeak * chaseBoost / Math.pow(deathDiff, 0.3), 0.025, 0.32)
    const sixProb = clamp(sixBase * (1 + delta * 0.55) * cond.batMult * intentAttack * bowlLeak * chaseBoost / Math.pow(deathDiff, 0.45), 0.003, 0.24)
    const dotProb = clamp(dotBase * (1 - delta * 0.26) / Math.pow(cond.batMult, 0.3), 0.14, 0.82)
    const twoProb = isTest ? 0.045 : 0.085
    const oneProb = isTest ? 0.16 : 0.36

    const out = pickWeighted<string>(rng, [
      { item: 'W', weight: wProb },
      { item: '6', weight: sixProb },
      { item: '4', weight: fourProb },
      { item: '2', weight: twoProb },
      { item: '1', weight: oneProb },
      { item: '0', weight: dotProb },
    ])

    const deltaBalls = Math.min(stepBalls, maxBalls - legalBalls)
    legalBalls += deltaBalls
    bLine.balls += deltaBalls
    wLine.balls += deltaBalls

    let bRuns = 0
    let isWicket = false
    let wType: string | undefined
    let isBoundary = false
    let isSix = false
    let commentary = ''

    if (out === 'W') {
      isWicket = true
      wickets += 1
      wLine.wickets += 1
      wLine.dots += deltaBalls
      bLine.out = true
      wType = dismissals[Math.floor(rng() * dismissals.length)]
      bLine.dismissal = `${wType} b ${bowler.shortName}`
      commentary = `WICKET! ${bowler.shortName} dismisses ${batter.shortName} (${wType}).`
      strikerIdx = Math.min(10, nextIdx)
      nextIdx += 1
    } else {
      const unitRuns = Number(out)
      bRuns = deltaBalls === 1 ? unitRuns : Math.max(0, unitRuns + (rng() < 0.3 ? 1 : 0))
      runs += bRuns
      bLine.runs += bRuns
      wLine.runs += bRuns
      phaseRuns[phase] += bRuns
      if (unitRuns === 0) {
        wLine.dots += deltaBalls
        commentary = `${bowler.shortName} builds dot-ball pressure on ${batter.shortName}.`
      } else if (unitRuns === 4) {
        fours += 1
        bLine.fours += 1
        isBoundary = true
        commentary = `FOUR! ${batter.shortName} pierces the field off ${bowler.shortName}.`
      } else if (unitRuns === 6) {
        sixes += 1
        bLine.sixes += 1
        isBoundary = true
        isSix = true
        commentary = `SIX! Massive strike over the ropes by ${batter.shortName}!`
      } else {
        commentary = `${batter.shortName} works ${bRuns} to keep the scoreboard moving.`
      }
      if (bRuns % 2 === 1) {
        ;[strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx]
      }
    }

    if (legalBalls % 6 === 0) {
      ;[strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx]
    }

    if (captureLog && (ballLog.length < 260 || isWicket || isSix || legalBalls >= maxBalls - 18)) {
      const winProbAfter = target !== null
        ? estimateWinProb(target - runs, maxBalls - legalBalls, 10 - wickets, config.format)
        : clamp(Math.round(50 + ((runs * 6) / Math.max(1, legalBalls) - (isTest ? 3.3 : config.format === 'ODI' ? 5.6 : 8.6)) * 8 - wickets * 4), 10, 90)

      ballLog.push({
        innings: inningsNumber,
        day,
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
        scoreText: `${runs}/${wickets}`,
        commentary,
        winProbAfter,
      })
    }
  }

  return {
    teamId: batting.meta.id,
    teamName: batting.meta.name,
    runs,
    wickets,
    balls: legalBalls,
    oversText: oversStr(legalBalls),
    fours,
    sixes,
    phaseRuns,
    battingCard: Array.from(batMap.values()).filter((b) => b.balls > 0 || b.out),
    bowlingCard: Array.from(bowlMap.values()).filter((w) => w.balls > 0),
    ballLog,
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
    if (Math.abs(swing) >= 6 || log[i].isWicket || log[i].isSix) {
      points.push({
        label: `Ov ${log[i].over}.${log[i].ball}`,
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
      out.push({ label: `${b.over}.${b.ball}`, probB: b.winProbAfter, wicket: b.isWicket })
    }
  }
  return out
}

/**
 * Simulates a Solo/Random chase (fixed target built from India par + Difficulty + Modifier)
 * OR a Head-to-Head match between two Playing XIs (used in the 10-Member Round-Robin Room!).
 */
export function simulateMatch(
  teamA: TeamSetup, // bats first (or opponent defending target in Solo chase)
  teamB: TeamSetup, // chases (human in Solo chase)
  config: GameConfig,
  seed: string,
  captureLog = true,
  fixedTarget?: number,
): MatchSimulationResult {
  const rng = createRng(seed)
  const isTest = config.format === 'TEST'

  if (isTest && !fixedTarget) {
    // Crisp 4-innings Test Match across Day 1 to Day 5 with pitch deterioration!
    const inn1 = simulateInnings({ rng, batting: teamA, bowling: teamB, config, inningsNumber: 1, target: null, dayStart: 1, captureLog: false, maxBallsOverride: 480 })
    const inn2 = simulateInnings({ rng, batting: teamB, bowling: teamA, config, inningsNumber: 2, target: null, dayStart: 2, captureLog: false, maxBallsOverride: 480 })
    const inn3 = simulateInnings({ rng, batting: teamA, bowling: teamB, config, inningsNumber: 3, target: null, dayStart: 4, captureLog: false, maxBallsOverride: 390 })
    const target4 = inn1.runs + inn3.runs - inn2.runs + 1
    const inn4 = simulateInnings({ rng, batting: teamB, bowling: teamA, config, inningsNumber: 4, target: target4 > 0 ? target4 : 1, dayStart: 5, captureLog, maxBallsOverride: 420 })

    const totalA = inn1.runs + inn3.runs
    const totalB = inn2.runs + inn4.runs

    let winnerId: string | 'DRAW' = 'DRAW'
    let winnerName = 'Match Drawn'
    let marginText = 'Time ran out on Day 5 — honours even'
    if (totalB > totalA && inn4.wickets < 10) {
      winnerId = teamB.meta.id
      winnerName = teamB.meta.name
      marginText = `${teamB.meta.name} won by ${10 - inn4.wickets} wickets`
    } else if (inn4.wickets >= 10 && totalA > totalB) {
      winnerId = teamA.meta.id
      winnerName = teamA.meta.name
      marginText = `${teamA.meta.name} won by ${totalA - totalB} runs`
    }

    return {
      id: seed,
      format: 'TEST',
      teamAId: teamA.meta.id,
      teamAName: teamA.meta.name,
      teamBId: teamB.meta.id,
      teamBName: teamB.meta.name,
      target: target4 > 0 ? target4 : 1,
      innings: [inn1, inn2, inn3, inn4],
      winnerId,
      winnerName,
      marginText,
      winProbSeries: sampleWinSeries(inn4.ballLog),
      turningPoints: extractTurningPoints(inn4.ballLog),
      playerOfMatch: findPlayerOfMatch([inn1, inn2, inn3, inn4]),
      isTestDraw: winnerId === 'DRAW',
    }
  }

  // White-ball (T20 / ODI / IPL) OR 4th-innings Test Solo chase
  let inn1: InningsSummary
  let target: number
  if (fixedTarget) {
    target = fixedTarget
    inn1 = {
      teamId: teamA.meta.id,
      teamName: teamA.meta.name,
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
    inningsNumber: 2,
    target,
    startRuns: config.randomModifier?.startRuns ?? 0,
    startWickets: config.randomModifier?.startWicketsLost ?? 0,
    captureLog,
    dayStart: isTest ? 5 : undefined,
    maxBallsOverride: isTest ? 480 : undefined,
  })

  let winnerId: string | 'TIE' = 'TIE'
  let winnerName = 'Match Tied'
  let marginText = 'Scores level'

  if (inn2.runs >= target) {
    winnerId = teamB.meta.id
    winnerName = teamB.meta.name
    const ballsLeft = Math.max(0, (isTest ? 480 : FORMAT_META[config.format].overs * 6) - inn2.balls)
    marginText = `${teamB.meta.name} won by ${Math.max(1, 10 - inn2.wickets)} wkts (${ballsLeft}b left)`
  } else if (inn2.runs < target - 1) {
    winnerId = teamA.meta.id
    winnerName = teamA.meta.name
    marginText = `${teamA.meta.name} won by ${target - 1 - inn2.runs} runs`
  } else {
    // Super Over tiebreak for white-ball
    const winB = rng() < 0.5
    winnerId = winB ? teamB.meta.id : teamA.meta.id
    winnerName = winB ? teamB.meta.name : teamA.meta.name
    marginText = `${winnerName} won via Super Over!`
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
  }
}
