import type {
  AnalystReport,
  GameConfig,
  MatchSimulationResult,
  TeamSetup,
  WhatIfScenario,
} from '../data/types'
import { autoOrderPlayingXI } from './draftEngine'
import { computeTeamPositionFitAvg, evaluateConditionFit, evaluateSlotFit, getPositionRangeForFormat } from './positions'
import { simulateMatch } from './simEngine'

function monteCarloWinPct(
  opponent: TeamSetup,
  userTeam: TeamSetup,
  config: GameConfig,
  seedPrefix: string,
  runs: number,
  fixedTarget?: number,
): number {
  let wins = 0
  for (let i = 0; i < runs; i++) {
    const m = simulateMatch(opponent, userTeam, config, `${seedPrefix}-${i}`, false, fixedTarget)
    if (m.winnerId === userTeam.meta.id) wins++
    else if (m.winnerId === 'DRAW') wins += 0.35
  }
  return Math.round((wins / runs) * 100)
}

export function buildAnalystReport(
  userTeam: TeamSetup,
  opponentTeam: TeamSetup,
  match: MatchSimulationResult,
  config: GameConfig,
): AnalystReport {
  const RUNS = 140 // crisp, instant in-browser Monte Carlo per scenario
  const posFitScore = computeTeamPositionFitAvg(userTeam.xi, config.format)
  const condFits = userTeam.xi.map((p) => evaluateConditionFit(p, config.condition, config.scoreBasis))
  const conditionFitScore = Math.round(condFits.reduce((a, b) => a + b, 0) / Math.max(1, condFits.length))

  const positionWarnings: AnalystReport['positionWarnings'] = []
  userTeam.xi.forEach((p, idx) => {
    const fit = evaluateSlotFit(p, idx + 1, config.format)
    if (fit.level === 'OUT_OF_POS') {
      const info = getPositionRangeForFormat(p, config.format)
      positionWarnings.push({
        playerName: p.name,
        playedAt: idx + 1,
        idealLabel: info.label,
        severity: Math.abs(fit.bonus) >= 6 ? 'HIGH' : 'MED',
      })
    }
  })

  const strengths: string[] = []
  const leaks: string[] = []

  const spinners = userTeam.xi.filter((p) => p.bowlingType === 'SPIN').length
  const pacers = userTeam.xi.filter((p) => p.bowlingType === 'FAST' || p.bowlingType === 'SWING').length

  if (conditionFitScore >= 80) strengths.push(`Strong India condition match (${conditionFitScore}%) for ${config.condition.pitchName}.`)
  if (posFitScore >= 88) strengths.push(`Clean batting order architecture (${posFitScore}/100 position fit).`)
  if (config.condition.spinMult >= 1.15 && spinners < 2) {
    leaks.push(`Only ${spinners} specialist spinner on a turning Indian track (${config.condition.pitchName}).`)
  }
  if (config.condition.swingMult >= 1.12 && pacers < 2) {
    leaks.push(`Under-strength pace attack (${pacers}) under ${config.condition.weatherName} swing conditions.`)
  }
  if (positionWarnings.length > 0) {
    leaks.push(`${positionWarnings.length} player(s) batted out of their natural slot range.`)
  }
  if (strengths.length === 0) strengths.push('Balanced core capable of absorbing pressure across phases.')
  if (leaks.length === 0) leaks.push('Minor execution variance decided key overs — check What-If deltas below.')

  const userWon = match.winnerId === userTeam.meta.id
  const composite = (conditionFitScore * 0.45 + posFitScore * 0.55) + (userWon ? 10 : -4)
  const grade: AnalystReport['grade'] =
    composite >= 94 ? 'A+' : composite >= 86 ? 'A' : composite >= 78 ? 'B+' : composite >= 70 ? 'B' : composite >= 60 ? 'C' : 'D'

  // === MONTE CARLO WHAT-IF LAB ===
  const baseline = monteCarloWinPct(opponentTeam, userTeam, config, `wi-base-${match.id}`, RUNS, match.target)
  const whatIfs: WhatIfScenario[] = []

  // 1. Optimal auto-ordered Playing XI by Best Position
  const autoXI = autoOrderPlayingXI(userTeam.xi, config.format)
  const orderChanged = autoXI.some((p, i) => p.id !== userTeam.xi[i].id)
  if (orderChanged) {
    const tweakedPct = monteCarloWinPct(opponentTeam, { ...userTeam, xi: autoXI }, config, `wi-ord-${match.id}`, RUNS, match.target)
    whatIfs.push({
      id: 'wi-order',
      title: 'Optimize batting order by Best Position',
      description: 'Slots every batter into their ideal range (#1–2, #3–5, #6–7) to eliminate out-of-position penalties.',
      baselineWinPct: baseline,
      tweakedWinPct: tweakedPct,
      deltaPct: tweakedPct - baseline,
      runsSimulated: RUNS,
      category: 'ORDER',
    })
  } else {
    // Compare promoting #5 finisher to #3
    const swapped = [...userTeam.xi]
    if (swapped[2] && swapped[4]) {
      ;[swapped[2], swapped[4]] = [swapped[4], swapped[2]]
      const tweakedPct = monteCarloWinPct(opponentTeam, { ...userTeam, xi: swapped }, config, `wi-swap-${match.id}`, RUNS, match.target)
      whatIfs.push({
        id: 'wi-order-swap',
        title: `Swap ${userTeam.xi[4].shortName} (#5) with ${userTeam.xi[2].shortName} (#3)`,
        description: 'Tests whether promoting an aggressor higher breaks open the middle overs.',
        baselineWinPct: baseline,
        tweakedWinPct: tweakedPct,
        deltaPct: tweakedPct - baseline,
        runsSimulated: RUNS,
        category: 'ORDER',
      })
    }
  }

  // 2. Switch Batting Intent
  const altIntent = userTeam.intent === 'ATTACK' ? 'BALANCED' : 'ATTACK'
  const intentPct = monteCarloWinPct(opponentTeam, { ...userTeam, intent: altIntent }, config, `wi-int-${match.id}`, RUNS, match.target)
  whatIfs.push({
    id: 'wi-intent',
    title: `Switch batting intent: ${userTeam.intent} → ${altIntent}`,
    description: 'Re-runs the chase testing a more calculated vs. aggressive risk profile against these Indian conditions.',
    baselineWinPct: baseline,
    tweakedWinPct: intentPct,
    deltaPct: intentPct - baseline,
    runsSimulated: RUNS,
    category: 'INTENT',
  })

  // 3. Switch Bowling Plan
  const altBowl = userTeam.bowlPlan === 'STRIKE' ? 'CONTAIN' : 'STRIKE'
  const bowlPct = monteCarloWinPct(opponentTeam, { ...userTeam, bowlPlan: altBowl }, config, `wi-bwl-${match.id}`, RUNS, match.target)
  whatIfs.push({
    id: 'wi-bowl',
    title: `Switch bowling plan: ${userTeam.bowlPlan} → ${altBowl}`,
    description: 'Evaluates attacking wicket hunts versus choking boundaries across the match.',
    baselineWinPct: baseline,
    tweakedWinPct: bowlPct,
    deltaPct: bowlPct - baseline,
    runsSimulated: RUNS,
    category: 'BOWLING',
  })

  // 4. Cross-Basis Comparison: Current Form vs All-Time!
  const otherBasis = config.scoreBasis === 'CURRENT_FORM' ? 'ALL_TIME' : 'CURRENT_FORM'
  const basisPct = monteCarloWinPct(
    opponentTeam,
    userTeam,
    { ...config, scoreBasis: otherBasis },
    `wi-basis-${match.id}`,
    RUNS,
    match.target,
  )
  whatIfs.push({
    id: 'wi-basis',
    title: `Score Basis Test: ${otherBasis === 'ALL_TIME' ? 'All-Time (2006–present)' : 'Current Form'}`,
    description: 'Simulates this exact XI under the opposite rating basis to see how peak vs. current form changes odds.',
    baselineWinPct: baseline,
    tweakedWinPct: basisPct,
    deltaPct: basisPct - baseline,
    runsSimulated: RUNS,
    category: 'BASIS',
  })

  return {
    grade,
    headline: userWon
      ? `${userTeam.meta.name} out-executed the conditions to take the win`
      : `${userTeam.meta.name} fell short — here is what swung the chase`,
    summary: `Scored on ${config.scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time (2006–present)'} ratings in ${config.format} (${config.difficulty}) on a ${config.condition.pitchName} with ${config.condition.weatherName}.`,
    strengths,
    leaks,
    positionWarnings,
    conditionFitScore,
    positionFitScore: posFitScore,
    turningPoints: match.turningPoints,
    whatIfs,
  }
}
