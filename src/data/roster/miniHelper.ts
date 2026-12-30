import type { BowlingType, FormatRecord, Player, PlayerRole, TraitRatings } from '../types'

export type MiniSpec = [
  id: string,
  name: string,
  shortName: string,
  country: string,
  role: PlayerRole,
  hand: 'RHB' | 'LHB',
  bowl: BowlingType,
  eraSpan: string,
  activeCF: boolean,
  /** [batVsPace, batVsSpin, power, patience, pace, swing, spin, fitness, clutch] */
  traits: [number, number, number, number, number, number, number, number, number],
  /** [m, runs, avg, sr, wkts, econ] */
  t20: [number, number, number, number, number, number],
  odi: [number, number, number, number, number, number],
  test: [number, number, number, number, number, number],
  ipl: [number, number, number, number, number, number],
  idealPos: number,
  range: [number, number],
  posLabel: string,
  milestone: string,
]

function mkRec(arr: [number, number, number, number, number, number]): FormatRecord {
  const [matches, runs, avg, sr, wickets, econ] = arr
  return {
    matches,
    runs,
    avg,
    sr,
    highScore: runs > 0 ? String(Math.max(12, Math.round(avg * 2.35))) : '—',
    fifties: Math.round(runs / 430),
    hundreds: Math.round(runs / 1850),
    fours: Math.round(runs * 0.085),
    sixes: Math.round(runs * 0.03),
    wickets,
    bowlAvg: wickets > 0 ? Math.round(((matches * econ * 3.1) / wickets) * 10) / 10 : null,
    econ,
    bestBowl: wickets > 0 ? `${Math.min(6, Math.max(2, Math.round(wickets / 30) + 2))}/${Math.max(12, Math.round(econ * 3.2))}` : '—',
    fourW: Math.round(wickets / 32),
    fiveW: Math.round(wickets / 65),
  }
}

function mkTraits(t: [number, number, number, number, number, number, number, number, number]): TraitRatings {
  const [batVsPace, batVsSpin, powerHitting, patience, paceBowling, swingBowling, spinBowling, fitness, clutch] = t
  return { batVsPace, batVsSpin, powerHitting, patience, paceBowling, swingBowling, spinBowling, fitness, clutch }
}

export function buildMiniPlayers(specs: MiniSpec[]): Player[] {
  return specs.map((m) => {
    const [id, name, shortName, country, role, hand, bowlingType, eraSpan, activeCF, tArr, t20, odi, test, ipl, idealPos, flexRange, posLabel, milestone] = m
    const traits = mkTraits(tArr)
    const batPeak = (tArr[0] + tArr[1] + Math.max(tArr[2], tArr[3])) / 3
    const bowlPeak = Math.max(tArr[4], tArr[5], tArr[6])
    const peak =
      role === 'BOWL'
        ? bowlPeak * 0.8 + tArr[8] * 0.2
        : role === 'AR'
          ? Math.max(batPeak, bowlPeak) * 0.55 + Math.min(batPeak, bowlPeak) * 0.3 + tArr[8] * 0.15
          : batPeak * 0.82 + tArr[8] * 0.18
    const credits = Math.max(6.0, Math.min(11.5, Math.round((6 + ((peak - 68) / 30) * 5.2) * 2) / 2))

    return {
      id,
      name,
      shortName,
      country,
      isOverseas: country !== 'India',
      role,
      hand,
      bowlingType,
      eraSpan,
      activeInCurrentForm: activeCF,
      credits,
      allTime: { traits, formNote: milestone, recentHighlight: milestone },
      currentForm: activeCF
        ? {
            traits: mkTraits([
              Math.max(12, tArr[0] - 1),
              Math.max(12, tArr[1] - 1),
              tArr[2],
              tArr[3],
              tArr[4],
              tArr[5],
              tArr[6],
              tArr[7],
              tArr[8],
            ]),
            formNote: milestone,
            recentHighlight: milestone,
          }
        : null,
      records: { T20: mkRec(t20), ODI: mkRec(odi), TEST: mkRec(test), IPL: mkRec(ipl) },
      milestones: [milestone, `Key ${country} international`],
      bestPosition: {
        idealPos,
        flexRange,
        label: posLabel,
        bowlPhases:
          bowlingType === 'NONE'
            ? ['Non-bowler']
            : bowlingType === 'SPIN'
              ? ['Middle Spin Choke']
              : bowlingType === 'SWING'
                ? ['New Ball (PP)']
                : ['Middle & Death'],
      },
      conditionFit: {
        excels:
          bowlingType === 'SPIN'
            ? ['Spinning Dustbowl', 'Slow Two-Paced Surface']
            : bowlingType === 'SWING'
              ? ['Morning Green Seamer', 'Monsoon Overcast']
              : ['Flat Batting Track', 'Balanced Indian Track'],
        watchOut: bowlingType === 'SPIN' ? ['Humid Dewy Evening'] : ['Extreme Cracked Day-4 Surface'],
      },
    }
  })
}
