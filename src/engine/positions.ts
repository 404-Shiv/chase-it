import type { GameFormat, IndiaCondition, Player, ScoreBasis, TraitRatings } from '../data/types'

export type SlotFitLevel = 'IDEAL' | 'FLEX' | 'OUT_OF_POS'

export function getActiveTraits(player: Player, basis: ScoreBasis): TraitRatings {
  if (basis === 'CURRENT_FORM' && player.currentForm) return player.currentForm.traits
  return player.allTime.traits
}

export function getPositionRangeForFormat(
  player: Player,
  format: GameFormat,
): { ideal: number; range: [number, number]; label: string } {
  const override = player.bestPosition.byFormat?.[format]
  if (override) {
    return {
      ideal: override.ideal,
      range: override.range,
      label: `#${override.range[0]}–${override.range[1]} (${override.note})`,
    }
  }
  return {
    ideal: player.bestPosition.idealPos,
    range: player.bestPosition.flexRange,
    label: player.bestPosition.label,
  }
}

/**
 * Evaluates how well a 1-indexed batting position (1-11) fits this player.
 * Directly feeds bonus/penalty multipliers into the ball-by-ball simulation engine!
 */
export function evaluateSlotFit(
  player: Player,
  batPos: number,
  format: GameFormat,
): { level: SlotFitLevel; bonus: number; ideal: number; range: [number, number] } {
  const posInfo = getPositionRangeForFormat(player, format)
  if (batPos === posInfo.ideal) {
    return { level: 'IDEAL', bonus: 4, ideal: posInfo.ideal, range: posInfo.range }
  }
  if (batPos >= posInfo.range[0] && batPos <= posInfo.range[1]) {
    return { level: 'FLEX', bonus: 1, ideal: posInfo.ideal, range: posInfo.range }
  }
  const dist = Math.min(Math.abs(batPos - posInfo.range[0]), Math.abs(batPos - posInfo.range[1]))
  const penalty = -Math.min(12, dist * 3.5)
  return { level: 'OUT_OF_POS', bonus: penalty, ideal: posInfo.ideal, range: posInfo.range }
}

/** 0-100 score of how well a player matches the active India pitch & weather conditions */
export function evaluateConditionFit(
  player: Player,
  condition: IndiaCondition,
  basis: ScoreBasis,
): number {
  const tr = getActiveTraits(player, basis)
  let score = 70

  if (condition.spinMult >= 1.15) {
    if (player.bowlingType === 'SPIN') score += (tr.spinBowling - 72) * 0.8 + 14
    else if (player.role !== 'BOWL') score += (tr.batVsSpin - 75) * 0.7
    else score -= 6
  }
  if (condition.swingMult >= 1.12 || condition.paceMult >= 1.14) {
    if (player.bowlingType === 'SWING' || player.bowlingType === 'FAST') {
      score += (Math.max(tr.swingBowling, tr.paceBowling) - 72) * 0.8 + 12
    } else if (player.role !== 'BOWL') {
      score += (tr.batVsPace - 75) * 0.7
    }
  }
  if (condition.batMult >= 1.08) {
    if (player.role !== 'BOWL') score += (tr.powerHitting - 72) * 0.6 + 8
    else if (player.bowlingType === 'SPIN') score -= 4
  }
  return Math.max(35, Math.min(99, Math.round(score)))
}

export function computeTeamPositionFitAvg(xi: Player[], format: GameFormat): number {
  if (xi.length === 0) return 0
  const sum = xi.reduce((acc, p, idx) => {
    const f = evaluateSlotFit(p, idx + 1, format)
    return acc + (f.level === 'IDEAL' ? 100 : f.level === 'FLEX' ? 84 : Math.max(35, 70 + f.bonus * 2.5))
  }, 0)
  return Math.round(sum / xi.length)
}

export function formatPosShort(range: [number, number]): string {
  return range[0] === range[1] ? `#${range[0]}` : `#${range[0]}–${range[1]}`
}
