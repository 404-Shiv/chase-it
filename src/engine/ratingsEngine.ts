import type { GameFormat, Player, ScoreBasis } from '../data/types'
import { getActiveTraits } from './positions'

export interface RealTimeRatingResult {
  /** Authentic ICC-style 0–1000 Real-Time Rating Index */
  index: number
  /** Compact real-world stat summary string */
  realValue: string
  /** Primary numeric display value */
  primaryStat: string
  /** Secondary efficiency display value */
  secondaryStat: string
  /** Short format label explaining key value driver */
  tier: 'ELITE' | 'STAR' | 'SOLID' | 'DEPTH'
}

/**
 * Computes an authentic ICC-style 0–1000 Real-Time Rating Index grounded strictly
 * in REAL format numbers (Avg, SR, Economy, Wickets/Match, Runs/Match) + trait balance.
 * Zero career-volume inflation in Current Form (so Rohit Sharma sits accurately mid-pack
 * in IPL at ~29.7 avg while remaining elite in ODI!).
 */
export function computeRealTimeIndex(
  player: Player,
  format: GameFormat,
  basis: ScoreBasis,
  category: 'BAT' | 'BOWL' | 'AR',
  aiDelta = 0,
): RealTimeRatingResult {
  const r = player.records[format]
  const tr = getActiveTraits(player, basis)
  if (r.matches === 0) {
    return { index: 0, realValue: '—', primaryStat: '—', secondaryStat: 'No matches', tier: 'DEPTH' }
  }

  const isShort = format === 'IPL' || format === 'T20'
  const isCurrent = basis === 'CURRENT_FORM'
  const sampleFactor = Math.min(1, 0.78 + r.matches / (isShort ? 90 : format === 'ODI' ? 120 : 80))

  let raw = 0
  let primaryStat = ''
  let secondaryStat = ''
  let realValue = ''

  if (category === 'BAT') {
    const batTech =
      tr.batVsPace * 0.35 +
      tr.batVsSpin * 0.31 +
      (format === 'TEST' ? tr.patience * 0.3 + tr.powerHitting * 0.04 : tr.powerHitting * 0.28 + tr.patience * 0.06)

    if (isShort) {
      // IPL / T20 real value = Batting Avg + Strike Rate efficiency
      const avgVal = (r.avg - 24) * 11.2
      const srVal = (r.sr - 122) * 4.4
      const legacy = isCurrent ? 0 : Math.min(48, r.runs / 190)
      raw = (batTech * 4.6 + 150 + avgVal + srVal + legacy) * sampleFactor
      realValue = `Avg ${r.avg} · SR ${r.sr}`
    } else if (format === 'ODI') {
      const avgVal = (r.avg - 30) * 10.6
      const srVal = (r.sr - 78) * 3.1
      const legacy = isCurrent ? 0 : Math.min(55, r.runs / 320)
      raw = (batTech * 4.7 + 165 + avgVal + srVal + legacy) * sampleFactor
      realValue = `Avg ${r.avg} · SR ${r.sr}`
    } else {
      // Test real value = Batting Avg + red-ball patience + centuries impact
      const avgVal = (r.avg - 32) * 12.2
      const tonVal = Math.min(42, (r.hundreds / Math.max(1, r.matches)) * 210)
      const legacy = isCurrent ? 0 : Math.min(45, r.runs / 300)
      raw = (batTech * 4.8 + 160 + avgVal + tonVal + legacy) * sampleFactor
      realValue = `Avg ${r.avg} · ${r.hundreds} 100s`
    }
    primaryStat = `${r.runs.toLocaleString()} runs`
    secondaryStat = `${r.matches}m · HS ${r.highScore}`
  } else if (category === 'BOWL') {
    const bowlPeak = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)
    const wpm = r.wickets / Math.max(1, r.matches)

    if (isShort) {
      const econVal = r.econ > 0 ? (8.8 - r.econ) * 58 : -90
      const wpmVal = (wpm - 0.85) * 155
      raw = (bowlPeak * 5.2 + 125 + econVal + wpmVal) * sampleFactor
      realValue = `Econ ${r.econ || '—'} · ${wpm.toFixed(2)} w/m`
    } else if (format === 'ODI') {
      const econVal = r.econ > 0 ? (5.7 - r.econ) * 68 : -90
      const wpmVal = (wpm - 1.05) * 145
      raw = (bowlPeak * 5.3 + 120 + econVal + wpmVal) * sampleFactor
      realValue = `Econ ${r.econ || '—'} · ${wpm.toFixed(2)} w/m`
    } else {
      const avgVal = r.bowlAvg !== null && r.bowlAvg > 0 ? (34 - r.bowlAvg) * 11.5 : -60
      const wpmVal = (wpm - 2.6) * 56
      raw = (bowlPeak * 5.4 + 135 + avgVal + wpmVal) * sampleFactor
      realValue = `Avg ${r.bowlAvg ?? '—'} · ${r.fiveW} 5W`
    }
    if (player.role !== 'BOWL' && player.role !== 'AR') raw -= 320
    primaryStat = `${r.wickets} wkts`
    secondaryStat = `${r.matches}m · Best ${r.bestBowl}`
  } else {
    // True geometric All-Rounder Index (requires both disciplines!)
    const batIdx = computeRealTimeIndex(player, format, basis, 'BAT').index
    const bowlIdx = player.records[format].wickets > 0
      ? Math.max(120, computeRealTimeIndex(player, format, basis, 'BOWL').index + (player.role === 'AR' ? 85 : 0))
      : 100
    raw = Math.sqrt(Math.max(1, batIdx) * Math.max(1, bowlIdx)) * (player.role === 'AR' ? 1.08 : 0.86)
    primaryStat = `${r.runs.toLocaleString()}r / ${r.wickets}w`
    realValue = `SR ${r.sr || '—'} · Econ ${r.econ || '—'}`
    secondaryStat = `${r.matches} matches`
  }

  const index = Math.max(150, Math.min(999, Math.round(raw + aiDelta * 10)))
  const tier: RealTimeRatingResult['tier'] =
    index >= 850 ? 'ELITE' : index >= 740 ? 'STAR' : index >= 620 ? 'SOLID' : 'DEPTH'

  return { index, realValue, primaryStat, secondaryStat, tier }
}
