import { PLAYERS } from '../data/players'
import { DIFFICULTY_META, FORMAT_META } from '../data/indiaConditions'
import type {
  Difficulty,
  GameFormat,
  IndiaCondition,
  Player,
  PlayerRole,
  ScoreBasis,
} from '../data/types'
import { createRng } from './rng'
import { evaluateConditionFit, evaluateSlotFit, getActiveTraits, getPositionRangeForFormat } from './positions'

/** Credit budget per team (realistic tension for 12-man IPL or 15-man T20/ODI/TEST squads) */
export const TEAM_CREDIT_BUDGET = 120

export function getFormatEligiblePool(basis: ScoreBasis, format: GameFormat): Player[] {
  return PLAYERS.filter((p) => {
    if (basis === 'CURRENT_FORM' && !p.activeInCurrentForm) return false
    // ONLY show players who actually played this format!
    return p.records[format].matches > 0
  })
}

export function getEligiblePool(basis: ScoreBasis): Player[] {
  return basis === 'CURRENT_FORM'
    ? PLAYERS.filter((p) => p.activeInCurrentForm)
    : PLAYERS
}

/**
 * Unique countries shown in the scrolling roulette strip.
 * NOTE: Even when IPL overseas slots are full (4/4), ALL countries are returned so the
 * reel still scrolls visibly through countries — `pickRandomCountry()` guarantees it
 * lands on `'India'` at the final stop!
 */
export function getAvailableCountries(
  alreadyPickedIds: Set<string>,
  basis: ScoreBasis,
  format: GameFormat = 'T20',
  _overseasAlreadyPicked = 0,
): string[] {
  const pool = getFormatEligiblePool(basis, format).filter((p) => !alreadyPickedIds.has(p.id))
  const list = Array.from(new Set(pool.map((p) => p.country))).sort()
  if (!list.includes('India')) list.unshift('India')
  return list
}

/** Picks a random country respecting active format eligibility & strict IPL 4-overseas cap */
export function pickRandomCountry(
  alreadyPickedIds: Set<string>,
  basis: ScoreBasis,
  seed: string,
  roundIndex: number,
  spinNonce = 0,
  format: GameFormat = 'T20',
  overseasAlreadyPicked = 0,
): string {
  const cap = FORMAT_META[format].overseasCap
  if (cap !== null && overseasAlreadyPicked >= cap) return 'India'

  const rng = createRng(`${seed}-country-${roundIndex}-${spinNonce}`)
  const pool = getFormatEligiblePool(basis, format).filter((p) => !alreadyPickedIds.has(p.id))
  if (pool.length === 0) return 'India'

  const counts = new Map<string, number>()
  for (const p of pool) counts.set(p.country, (counts.get(p.country) ?? 0) + 1)

  const entries = Array.from(counts.entries())
  const total = entries.reduce((sum, [, c]) => sum + Math.sqrt(c), 0)
  let r = rng() * total
  for (const [country, c] of entries) {
    r -= Math.sqrt(c)
    if (r <= 0) return country
  }
  return entries[0][0]
}

/**
 * Returns 10 to 15 eligible players from `country` when spinning.
 * Shows the TOP 2–3 highest-rated players from that country first,
 * and fills the remaining slots RANDOMLY (mostly random overall!).
 */
export function generateAllCountryFormatPlayers(
  country: string,
  alreadyPickedIds: Set<string>,
  basis: ScoreBasis,
  format: GameFormat,
  overseasAlreadyPicked = 0,
  seed = 'spin',
  spinNonce = 0,
): Player[] {
  const cap = FORMAT_META[format].overseasCap
  const lockIndiaOnly = cap !== null && overseasAlreadyPicked >= cap
  const effectiveCountry = lockIndiaOnly ? 'India' : country

  const rng = createRng(`${seed}-c15-${effectiveCountry}-${spinNonce}`)
  const formatMatched = getFormatEligiblePool(basis, format).filter(
    (p) =>
      p.country === effectiveCountry &&
      !alreadyPickedIds.has(p.id) &&
      (!lockIndiaOnly || !p.isOverseas),
  )

  const combined = [...formatMatched]
  if (combined.length < 10) {
    const extras = PLAYERS.filter(
      (p) =>
        p.country === effectiveCountry &&
        !alreadyPickedIds.has(p.id) &&
        !combined.some((c) => c.id === p.id) &&
        (!lockIndiaOnly || !p.isOverseas),
    )
    combined.push(...extras)
  }

  // Rank players by format effectiveness so we pin the Top 2–3 stars at the top
  const rate = (p: Player): number => {
    const tr = getActiveTraits(p, basis)
    const r = p.records[format]
    if (p.role === 'BOWL') {
      return Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling) + (r.econ > 0 ? (8.5 - r.econ) * 2.5 : 0)
    }
    const bat = (tr.batVsPace + tr.batVsSpin + (format === 'TEST' ? tr.patience : tr.powerHitting)) / 3
    const eff = format === 'IPL' || format === 'T20' ? (r.avg - 28) * 0.45 + (r.sr - 130) * 0.16 : (r.avg - 36) * 0.4
    return bat + eff + tr.clutch * 0.1
  }

  const byRank = [...combined].sort((a, b) => rate(b) - rate(a))
  const topCount = Math.min(3, Math.max(2, Math.floor(byRank.length * 0.2)))
  const topStars = byRank.slice(0, Math.min(topCount, byRank.length))
  const topIds = new Set(topStars.map((p) => p.id))

  // Shuffle the REST completely randomly (mostly random!)
  const rest = combined.filter((p) => !topIds.has(p.id))
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j], rest[i]]
  }

  return [...topStars, ...rest].slice(0, 15)
}

/** Legacy alias returning up to 15 random country players for the active format */
export function generateCountryRandomPack(
  country: string,
  alreadyPickedIds: Set<string>,
  basis: ScoreBasis,
  seed: string,
  roundIndex: number,
  spinNonce = 0,
  format: GameFormat = 'T20',
  overseasAlreadyPicked = 0,
): Player[] {
  return generateAllCountryFormatPlayers(country, alreadyPickedIds, basis, format, overseasAlreadyPicked, `${seed}-${roundIndex}`, spinNonce)
}

export function getCreditsUsed(squad: Player[]): number {
  return Math.round(squad.reduce((sum, p) => sum + p.credits, 0) * 10) / 10
}

/** Automatically orders top 11 from a 12-man (IPL) or 15-man (T20/ODI/Test) squad */
export function autoOrderPlayingXI(squad: Player[], format: GameFormat): Player[] {
  const remaining = [...squad]
  const ordered: Array<Player | null> = Array(11).fill(null)

  remaining.sort((a, b) => {
    const pa = getPositionRangeForFormat(a, format)
    const pb = getPositionRangeForFormat(b, format)
    const spanA = pa.range[1] - pa.range[0]
    const spanB = pb.range[1] - pb.range[0]
    return spanA - spanB || pa.ideal - pb.ideal
  })

  const overflow: Player[] = []
  for (const p of remaining) {
    const info = getPositionRangeForFormat(p, format)
    const idealIdx = Math.max(0, Math.min(10, info.ideal - 1))
    if (!ordered[idealIdx]) {
      ordered[idealIdx] = p
      continue
    }
    let bestSlot = -1
    let bestDist = 99
    for (let i = 0; i < 11; i++) {
      if (ordered[i]) continue
      const pos = i + 1
      const inRange = pos >= info.range[0] && pos <= info.range[1]
      const dist = Math.abs(pos - info.ideal) - (inRange ? 2 : 0)
      if (dist < bestDist) {
        bestDist = dist
        bestSlot = i
      }
    }
    if (bestSlot >= 0) ordered[bestSlot] = p
    else overflow.push(p)
  }

  return [...ordered.filter((p): p is Player => p !== null), ...overflow]
}

/** AI manager builds a valid squad respecting format pool, credits, IPL 4-OS cap & excluded taken IDs */
export function buildAiPlayingXI(
  basis: ScoreBasis,
  format: GameFormat,
  difficulty: Difficulty,
  condition: IndiaCondition,
  seed: string,
  excludeIds?: Set<string>,
): Player[] {
  const rng = createRng(`${seed}-ai-xi`)
  const pool = getFormatEligiblePool(basis, format)
  const fallbackPool = getEligiblePool(basis)
  const availableMain = pool.filter((p) => !excludeIds?.has(p.id))
  const availableFallback = fallbackPool.filter((p) => !excludeIds?.has(p.id))
  const activePool =
    availableMain.length >= 11
      ? availableMain
      : availableFallback.length >= 11
        ? availableFallback
        : pool.length >= 11
          ? pool
          : fallbackPool
  const overseasCap = FORMAT_META[format].overseasCap
  const squadSize = FORMAT_META[format].squadSize
  const diff = DIFFICULTY_META[difficulty]

  const picked: Player[] = []
  const pickedIds = new Set<string>()
  let overseasCount = 0
  let creditsUsed = 0

  const targets: PlayerRole[] = [
    'BAT', 'BAT', 'BAT', 'BAT', 'WK', 'AR', 'AR', 'BOWL', 'BOWL', 'BOWL', 'BOWL',
    'BAT', 'AR', 'BOWL', 'WK',
  ]
  for (let i = 0; i < squadSize; i++) {
    const role = targets[i] ?? 'AR'
    const candidates = activePool.filter((p) => {
      if (pickedIds.has(p.id)) return false
      if (excludeIds?.has(p.id)) return false
      if (overseasCap !== null && p.isOverseas && overseasCount >= overseasCap) return false
      if (creditsUsed + p.credits > TEAM_CREDIT_BUDGET && picked.length >= 11) return false
      return true
    })
    // If unique pool genuinely exhausted (e.g., tiny Current Form Test pool across 10 teams),
    // gracefully fill only non-human players so every team can still field 11.
    const finalCandidates =
      candidates.length > 0
        ? candidates
        : activePool.filter((p) => !pickedIds.has(p.id) && (overseasCap === null || !p.isOverseas || overseasCount < overseasCap))
    if (finalCandidates.length === 0) break

    const scored = finalCandidates.map((p) => {
      const tr = getActiveTraits(p, basis)
      const cFit = evaluateConditionFit(p, condition, basis)
      const avgBat = (tr.batVsPace + tr.batVsSpin + (format === 'TEST' ? tr.patience : tr.powerHitting)) / 3
      const avgBowl = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)
      const quality =
        role === 'BOWL'
          ? avgBowl * 0.75 + cFit * 0.25
          : role === 'AR'
            ? (avgBat + avgBowl) * 0.42 + cFit * 0.16
            : avgBat * 0.75 + cFit * 0.25
      const roleBonus = p.role === role ? 22 : role === 'BAT' && p.role === 'WK' ? 8 : 0
      const noiseRange = difficulty === 'EASY' ? 28 : difficulty === 'MEDIUM' ? 16 : 8
      return { p, score: quality + roleBonus + diff.aiSkillBonus * 0.4 + rng() * noiseRange }
    })

    scored.sort((a, b) => b.score - a.score)
    const choice = scored[0]?.p
    if (choice) {
      picked.push(choice)
      pickedIds.add(choice.id)
      creditsUsed += choice.credits
      if (choice.isOverseas) overseasCount++
    }
  }

  return autoOrderPlayingXI(picked, format).slice(0, 11)
}

export function getXIWarnings(xi: Player[], format: GameFormat): string[] {
  const warnings: string[] = []
  const top11 = xi.slice(0, 11)
  const overseas = top11.filter((p) => p.isOverseas).length
  const cap = FORMAT_META[format].overseasCap
  if (cap !== null && overseas > cap) {
    warnings.push(`IPL rule violation: ${overseas} overseas players in Playing XI (max ${cap}).`)
  }
  const bowlers = top11.filter((p) => p.role === 'BOWL' || p.role === 'AR').length
  if (bowlers < 5) warnings.push(`Light bowling attack: only ${bowlers} genuine bowling options in XI.`)
  const keepers = top11.filter((p) => p.role === 'WK').length
  if (keepers === 0) warnings.push('No specialist wicketkeeper in your Playing XI.')
  const oop = top11.filter((p, idx) => evaluateSlotFit(p, idx + 1, format).level === 'OUT_OF_POS').length
  if (oop >= 2) warnings.push(`${oop} players in the XI are out of their best batting range.`)
  return warnings
}
