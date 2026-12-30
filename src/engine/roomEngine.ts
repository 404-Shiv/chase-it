import type {
  GameConfig,
  MatchSimulationResult,
  RoomTournamentResult,
  RoundRobinStanding,
  TeamSetup,
} from '../data/types'
import { computeTeamPositionFitAvg } from './positions'
import { simulateMatch } from './simEngine'

export interface StatsCornerRow {
  name: string
  teamName: string
  value: number
  secondary: string
}

export interface TournamentStatsCorner {
  topRuns: StatsCornerRow[]
  topWickets: StatsCornerRow[]
  topSixes: StatsCornerRow[]
  topMvp: StatsCornerRow[]
}

/**
 * Computes live cumulative Top 10 Stats Corner across any subset of matches (from Match #1 onward!).
 */
export function computeStatsCorner(matches: MatchSimulationResult[]): TournamentStatsCorner {
  const batAgg = new Map<string, { name: string; teamName: string; runs: number; outs: number; sixes: number; fours: number }>()
  const bowlAgg = new Map<string, { name: string; teamName: string; wickets: number; runs: number; balls: number }>()

  for (const m of matches) {
    for (const inn of m.innings) {
      const oppName = inn.teamId === m.teamAId ? m.teamBName : m.teamAName
      for (const b of inn.battingCard) {
        const key = `${inn.teamId}:${b.playerId}`
        const prev = batAgg.get(key) ?? { name: b.name, teamName: inn.teamName, runs: 0, outs: 0, sixes: 0, fours: 0 }
        prev.runs += b.runs
        prev.outs += b.out ? 1 : 0
        prev.sixes += b.sixes
        prev.fours += b.fours
        batAgg.set(key, prev)
      }
      for (const w of inn.bowlingCard) {
        const key = `${oppName}:${w.playerId}`
        const prev = bowlAgg.get(key) ?? { name: w.name, teamName: oppName, wickets: 0, runs: 0, balls: 0 }
        prev.wickets += w.wickets
        prev.runs += w.runs
        prev.balls += w.balls
        bowlAgg.set(key, prev)
      }
    }
  }

  const bats = Array.from(batAgg.values())
  const bowls = Array.from(bowlAgg.values())

  const mvpMap = new Map<string, { name: string; teamName: string; pts: number }>()
  for (const b of bats) {
    const k = `${b.teamName}:${b.name}`
    mvpMap.set(k, { name: b.name, teamName: b.teamName, pts: b.runs + b.sixes * 2.5 + b.fours * 1.2 })
  }
  for (const w of bowls) {
    const k = `${w.teamName}:${w.name}`
    const prev = mvpMap.get(k) ?? { name: w.name, teamName: w.teamName, pts: 0 }
    prev.pts += w.wickets * 24
    mvpMap.set(k, prev)
  }

  return {
    topRuns: [...bats]
      .sort((a, b) => b.runs - a.runs)
      .slice(0, 10)
      .map((b) => ({
        name: b.name,
        teamName: b.teamName,
        value: b.runs,
        secondary: `Avg ${(b.runs / Math.max(1, b.outs)).toFixed(1)}`,
      })),
    topWickets: [...bowls]
      .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)
      .slice(0, 10)
      .map((w) => ({
        name: w.name,
        teamName: w.teamName,
        value: w.wickets,
        secondary: `Econ ${((w.runs * 6) / Math.max(1, w.balls)).toFixed(1)}`,
      })),
    topSixes: [...bats]
      .sort((a, b) => b.sixes - a.sixes)
      .slice(0, 10)
      .map((b) => ({
        name: b.name,
        teamName: b.teamName,
        value: b.sixes,
        secondary: `${b.runs} runs`,
      })),
    topMvp: Array.from(mvpMap.values())
      .sort((a, b) => b.pts - a.pts)
      .slice(0, 10)
      .map((m) => ({
        name: m.name,
        teamName: m.teamName,
        value: Math.round(m.pts),
        secondary: 'MVP pts',
      })),
  }
}

/**
 * Pure 10-Team IPL-Format Tournament (NO POOLS!).
 * EXACTLY 14 MATCHES PER TEAM = 70 league matches total!
 * Standings rank #1..#10 strictly by Points -> NRR (or Test Quotient) -> Runs Scored.
 */
export function runRoundRobinTournament(
  teams: TeamSetup[],
  config: GameConfig,
  seed: string,
): RoomTournamentResult {
  const isTest = config.format === 'TEST'
  const matches: MatchSimulationResult[] = []

  const table = new Map<string, RoundRobinStanding>()
  for (const t of teams) {
    table.set(t.meta.id, {
      teamId: t.meta.id,
      teamName: t.meta.name,
      shortCode: t.meta.shortCode,
      managerName: t.meta.managerName,
      isHuman: t.meta.isHuman,
      primaryColor: t.meta.primaryColor,
      mascotType: t.meta.mascotType,
      mascotName: t.meta.mascotName,
      winEmote: t.meta.winEmote,
      loseEmote: t.meta.loseEmote,
      played: 0,
      won: 0,
      lost: 0,
      tiedOrDrawn: 0,
      points: 0,
      runsFor: 0,
      ballsFor: 0,
      runsAgainst: 0,
      ballsAgainst: 0,
      wicketsLost: 0,
      wicketsTaken: 0,
      nrrOrQuotient: 0,
      positionFitAvg: computeTeamPositionFitAvg(t.xi, config.format),
      xi: t.xi,
    })
  }

  // Build balanced round-robin fixtures for ANY team count N (2–10, NO hardcoded 10-team crash!):
  // - 10 teams => EXACTLY 14 matches/team (70 league matches total)
  // - 2–9 teams (e.g. 6 humans with No AI) => Double round-robin N*(N-1) matches (6 teams => 30 matches, 10 each!)
  const fixtures: Array<[number, number]> = []
  for (let i = 0; i < teams.length; i++) {
    for (let j = i + 1; j < teams.length; j++) {
      fixtures.push([i, j])
    }
  }
  if (teams.length === 10) {
    // 2. Add 25 balanced return fixtures (5 extra per team => 14 matches each!)
    for (let i = 0; i < teams.length; i++) {
      fixtures.push([(i + 1) % teams.length, i])
      fixtures.push([(i + 2) % teams.length, i])
    }
    for (let i = 0; i < 5; i++) {
      fixtures.push([i + 5, i])
    }
  } else {
    // Return leg for every pair => perfectly balanced home-and-away double round-robin!
    for (let i = 0; i < teams.length; i++) {
      for (let j = i + 1; j < teams.length; j++) {
        fixtures.push([j, i])
      }
    }
  }

  let matchIdx = 0
  for (const [idxA, idxB] of fixtures) {
    matchIdx++
    const teamA = teams[idxA]
    const teamB = teams[idxB]
    const res = simulateMatch(
      teamA,
      teamB,
      config,
      `${seed}-m${matchIdx}-${teamA.meta.shortCode}-${teamB.meta.shortCode}`,
      true,
    )
    matches.push(res)

    const sA = table.get(teamA.meta.id)!
    const sB = table.get(teamB.meta.id)!
    sA.played++
    sB.played++

    for (const inn of res.innings) {
      if (inn.teamId === teamA.meta.id) {
        sA.runsFor += inn.runs
        sA.ballsFor += inn.wickets >= 10 && !isTest ? (config.format === 'ODI' ? 300 : 120) : Math.max(1, inn.balls)
        sA.wicketsLost += inn.wickets
        sB.runsAgainst += inn.runs
        sB.ballsAgainst += inn.wickets >= 10 && !isTest ? (config.format === 'ODI' ? 300 : 120) : Math.max(1, inn.balls)
        sB.wicketsTaken += inn.wickets
      } else {
        sB.runsFor += inn.runs
        sB.ballsFor += inn.wickets >= 10 && !isTest ? (config.format === 'ODI' ? 300 : 120) : Math.max(1, inn.balls)
        sB.wicketsLost += inn.wickets
        sA.runsAgainst += inn.runs
        sA.ballsAgainst += inn.wickets >= 10 && !isTest ? (config.format === 'ODI' ? 300 : 120) : Math.max(1, inn.balls)
        sA.wicketsTaken += inn.wickets
      }
    }

    if (res.winnerId === teamA.meta.id) {
      sA.won++
      sA.points += isTest ? 12 : 2
      sB.lost++
    } else if (res.winnerId === teamB.meta.id) {
      sB.won++
      sB.points += isTest ? 12 : 2
      sA.lost++
    } else {
      sA.tiedOrDrawn++
      sB.tiedOrDrawn++
      sA.points += isTest ? 4 : 1
      sB.points += isTest ? 4 : 1
    }
  }

  const standings = Array.from(table.values()).map((r) => {
    if (isTest) {
      const batAvg = r.runsFor / Math.max(1, r.wicketsLost)
      const bowlAvg = r.runsAgainst / Math.max(1, r.wicketsTaken)
      return { ...r, nrrOrQuotient: Math.round((batAvg / Math.max(0.1, bowlAvg)) * 1000) / 1000 }
    }
    const forRR = (r.runsFor * 6) / Math.max(1, r.ballsFor)
    const agRR = (r.runsAgainst * 6) / Math.max(1, r.ballsAgainst)
    return { ...r, nrrOrQuotient: Math.round((forRR - agRR) * 1000) / 1000 }
  })

  standings.sort((a, b) => b.points - a.points || b.nrrOrQuotient - a.nrrOrQuotient || b.runsFor - a.runsFor)

  const corner = computeStatsCorner(matches)
  const tactician = [...standings].sort((a, b) => b.positionFitAvg - a.positionFitAvg)[0]

  return {
    config,
    matches,
    standings,
    champion: standings[0],
    runnerUp: standings[1],
    bestBatter: {
      name: corner.topRuns[0]?.name ?? '—',
      teamName: corner.topRuns[0]?.teamName ?? '—',
      runs: corner.topRuns[0]?.value ?? 0,
      avg: Number((corner.topRuns[0]?.secondary ?? '0').replace(/[^0-9.]/g, '')) || 0,
    },
    bestBowler: {
      name: corner.topWickets[0]?.name ?? '—',
      teamName: corner.topWickets[0]?.teamName ?? '—',
      wickets: corner.topWickets[0]?.value ?? 0,
      econ: Number((corner.topWickets[0]?.secondary ?? '0').replace(/[^0-9.]/g, '')) || 0,
    },
    mvp: {
      name: corner.topMvp[0]?.name ?? '—',
      teamName: corner.topMvp[0]?.teamName ?? '—',
      points: corner.topMvp[0]?.value ?? 0,
    },
    bestTactician: {
      teamName: tactician.teamName,
      managerName: tactician.managerName,
      fitScore: tactician.positionFitAvg,
    },
  }
}
