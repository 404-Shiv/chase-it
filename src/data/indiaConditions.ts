import type {
  Difficulty,
  GameFormat,
  IndiaCondition,
  RandomModifier,
  RoomTeamMeta,
} from './types'

/**
 * INDIA-ONLY CONDITIONS — Zero stadium names or stadium pickers.
 * Only authentic Indian pitch surfaces and overhead weather archetypes.
 */
export const INDIA_PITCHES: Array<Omit<IndiaCondition, 'id' | 'weatherName' | 'weatherType' | 'swingMult'> & { baseSwing: number }> = [
  {
    pitchName: 'Spinning Dustbowl',
    pitchType: 'TURNER',
    summary: 'Dry red-clay surface offering sharp turn and variable bounce from early overs.',
    paceMult: 0.9,
    spinMult: 1.28,
    batMult: 0.9,
    deathDifficulty: 1.15,
    wearPerDay: 0.14,
    baseSwing: 0.94,
    parByFormat: { T20: 158, ODI: 248, TEST: 275, IPL: 162 },
  },
  {
    pitchName: 'Flat Batting Track',
    pitchType: 'FLAT',
    summary: 'Hard, true bounce rewarding confident stroke-play and big death-over hitting.',
    paceMult: 0.92,
    spinMult: 0.88,
    batMult: 1.13,
    deathDifficulty: 0.86,
    wearPerDay: 0.04,
    baseSwing: 0.9,
    parByFormat: { T20: 194, ODI: 318, TEST: 410, IPL: 202 },
  },
  {
    pitchName: 'Morning Green Seamer',
    pitchType: 'SEAMER',
    summary: 'Live grass seamers exploit nip and carry early before easing under afternoon sun.',
    paceMult: 1.22,
    spinMult: 0.92,
    batMult: 0.93,
    deathDifficulty: 1.06,
    wearPerDay: 0.06,
    baseSwing: 1.2,
    parByFormat: { T20: 168, ODI: 266, TEST: 305, IPL: 174 },
  },
  {
    pitchName: 'Slow Two-Paced Surface',
    pitchType: 'SLOW',
    summary: 'Grippy black-soil deck where cutters, off-pace balls, and patience win games.',
    paceMult: 1.02,
    spinMult: 1.16,
    batMult: 0.91,
    deathDifficulty: 1.18,
    wearPerDay: 0.09,
    baseSwing: 0.98,
    parByFormat: { T20: 160, ODI: 254, TEST: 292, IPL: 165 },
  },
  {
    pitchName: 'Balanced Indian Track',
    pitchType: 'BALANCED',
    summary: 'Even contest between bat and ball — seam early, honest carry mid-innings, turn late.',
    paceMult: 1.04,
    spinMult: 1.05,
    batMult: 1.01,
    deathDifficulty: 1.0,
    wearPerDay: 0.08,
    baseSwing: 1.04,
    parByFormat: { T20: 178, ODI: 286, TEST: 350, IPL: 184 },
  },
  {
    pitchName: 'Cracked Day-4 Surface',
    pitchType: 'CRACKED',
    summary: 'Worn patches explode for wrist-spin and uneven bounce — brutal for chasing teams.',
    paceMult: 1.06,
    spinMult: 1.32,
    batMult: 0.86,
    deathDifficulty: 1.22,
    wearPerDay: 0.16,
    baseSwing: 0.96,
    parByFormat: { T20: 152, ODI: 236, TEST: 245, IPL: 156 },
  },
]

export const INDIA_WEATHERS: Array<{
  weatherName: string
  weatherType: IndiaCondition['weatherType']
  swingBonus: number
  spinMod: number
  batMod: number
  note: string
}> = [
  { weatherName: 'Clear Dry Heat', weatherType: 'HEAT', swingBonus: -0.05, spinMod: 0.08, batMod: 0.03, note: 'Dry air aids reverse swing & turn.' },
  { weatherName: 'Humid Dewy Evening', weatherType: 'DEW', swingBonus: 0.0, spinMod: -0.14, batMod: 0.06, note: 'Wet ball skids onto bat; harder for spinners.' },
  { weatherName: 'Monsoon Overcast', weatherType: 'OVERCAST', swingBonus: 0.18, spinMod: -0.03, batMod: -0.05, note: 'Heavy cloud cover maximizes new-ball swing.' },
  { weatherName: 'Crisp Winter Morning', weatherType: 'WINTER', swingBonus: 0.12, spinMod: 0.0, batMod: -0.02, note: 'Early zip and seam movement in India winters.' },
  { weatherName: 'Breezy Coastal', weatherType: 'BREEZY', swingBonus: 0.08, spinMod: 0.02, batMod: 0.01, note: 'Steady cross-breeze gives drift to both attacks.' },
]

export function buildIndiaCondition(pitchIndex: number, weatherIndex: number): IndiaCondition {
  const pitch = INDIA_PITCHES[pitchIndex % INDIA_PITCHES.length]
  const w = INDIA_WEATHERS[weatherIndex % INDIA_WEATHERS.length]
  return {
    id: `${pitch.pitchType}-${w.weatherType}`,
    pitchName: pitch.pitchName,
    pitchType: pitch.pitchType,
    weatherName: w.weatherName,
    weatherType: w.weatherType,
    summary: `${pitch.summary} ${w.note}`,
    paceMult: Math.round((pitch.paceMult + (w.weatherType === 'WINTER' ? 0.06 : 0)) * 100) / 100,
    swingMult: Math.round((pitch.baseSwing + w.swingBonus) * 100) / 100,
    spinMult: Math.round((pitch.spinMult + w.spinMod) * 100) / 100,
    batMult: Math.round((pitch.batMult + w.batMod) * 100) / 100,
    deathDifficulty: pitch.deathDifficulty,
    wearPerDay: pitch.wearPerDay,
    parByFormat: pitch.parByFormat,
  }
}

export interface IndiaStadium {
  id: string
  name: string
  city: string
  pitchIndex: number
  weatherIndex: number
  note: string
}

export const INDIA_STADIUMS: IndiaStadium[] = [
  { id: 'wankhede', name: 'Wankhede Stadium', city: 'Mumbai', pitchIndex: 1, weatherIndex: 1, note: 'Red-soil bounce, sea breeze & evening dew — paradise for chasing.' },
  { id: 'chepauk', name: 'M. A. Chidambaram Stadium', city: 'Chennai', pitchIndex: 0, weatherIndex: 0, note: 'Iconic turning track where spinners dictate the middle overs.' },
  { id: 'eden', name: 'Eden Gardens', city: 'Kolkata', pitchIndex: 4, weatherIndex: 4, note: 'Electric carry early, true batting bounce & evening drift.' },
  { id: 'chinnaswamy', name: 'M. Chinnaswamy Stadium', city: 'Bengaluru', pitchIndex: 1, weatherIndex: 1, note: 'High-scoring belter with short boundaries — expect 200+ fireworks.' },
  { id: 'modi', name: 'Narendra Modi Stadium', city: 'Ahmedabad', pitchIndex: 4, weatherIndex: 0, note: 'World’s biggest bowl — crisp pace bounce under blazing heat.' },
  { id: 'uppal', name: 'Rajiv Gandhi Intl. Stadium', city: 'Hyderabad', pitchIndex: 1, weatherIndex: 0, note: 'True flat deck that rewards aggressive powerplay openers.' },
  { id: 'sms', name: 'Sawai Mansingh Stadium', city: 'Jaipur', pitchIndex: 3, weatherIndex: 0, note: 'Big square boundaries favouring cutters & smart running.' },
  { id: 'kotla', name: 'Arun Jaitley Stadium', city: 'New Delhi', pitchIndex: 3, weatherIndex: 3, note: 'Two-paced deck slowing down late — crisp winter mornings.' },
  { id: 'ekana', name: 'Ekana Cricket Stadium', city: 'Lucknow', pitchIndex: 5, weatherIndex: 2, note: 'Grippy black-soil surface testing patience & spin reading.' },
  { id: 'mullanpur', name: 'Mullanpur Stadium', city: 'Mohali', pitchIndex: 2, weatherIndex: 3, note: 'Lively seam movement & steep bounce for new-ball quicks.' },
]

export function buildConditionFromStadium(stadiumId: string): IndiaCondition {
  const s = INDIA_STADIUMS.find((x) => x.id === stadiumId) ?? INDIA_STADIUMS[0]
  const base = buildIndiaCondition(s.pitchIndex, s.weatherIndex)
  return {
    ...base,
    id: `${s.id}-${base.id}`,
    pitchName: `${s.name}, ${s.city}`,
    summary: s.note,
  }
}

export const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; description: string; targetFactor: number; aiSkillBonus: number; opponentTier: number }
> = {
  EASY: {
    label: 'Easy',
    description: 'Forgiving targets (-10%), softer opponent bowling & relaxed draft pressure.',
    targetFactor: 0.9,
    aiSkillBonus: -5,
    opponentTier: -4,
  },
  MEDIUM: {
    label: 'Medium',
    description: 'True Indian par targets, smart condition-aware AI managers & realistic chases.',
    targetFactor: 1.0,
    aiSkillBonus: 0,
    opponentTier: 0,
  },
  HARD: {
    label: 'Hard',
    description: 'Steep chases (+10% par), ruthless matchup-targeting AI XIs & tight pressure.',
    targetFactor: 1.1,
    aiSkillBonus: 5,
    opponentTier: 5,
  },
}

export const FORMAT_META: Record<
  GameFormat,
  { label: string; short: string; overs: number; maxBowlerOvers: number; overseasCap: number | null; squadSize: number; description: string }
> = {
  T20: {
    label: 'T20 International',
    short: 'T20',
    overs: 20,
    maxBowlerOvers: 4,
    overseasCap: null,
    squadSize: 15,
    description: 'Explosive 20-over chase. Squad of 15 (no overseas cap).',
  },
  ODI: {
    label: 'One-Day International',
    short: 'ODI',
    overs: 50,
    maxBowlerOvers: 10,
    overseasCap: null,
    squadSize: 15,
    description: '50-over endurance. Squad of 15 (no overseas cap).',
  },
  TEST: {
    label: 'Test Match (5 Days)',
    short: 'TEST',
    overs: 90,
    maxBowlerOvers: 32,
    overseasCap: null,
    squadSize: 15,
    description: 'Red-ball 4-innings battle. Squad of 15 (no overseas cap).',
  },
  IPL: {
    label: 'IPL Franchise T20',
    short: 'IPL',
    overs: 20,
    maxBowlerOvers: 4,
    overseasCap: 4,
    squadSize: 12,
    description: 'Squad of 12 (XI + Impact Sub). Strict max 4 overseas — then India only!',
  },
}

export const RANDOM_MODIFIERS: RandomModifier[] = [
  {
    id: 'early-collapse',
    title: 'Shock Top-Order Collapse',
    description: 'Chase begins at 14/2 — rebuild from the wreckage!',
    targetDelta: 0,
    startWicketsLost: 2,
    startRuns: 14,
    spinBoost: 1.0,
    swingBoost: 1.1,
    wicketRiskMult: 1.05,
  },
  {
    id: 'monsoon-drift',
    title: 'Monsoon Swing Storm',
    description: 'Overhead gloom pushes swing movement ×1.28 across early overs.',
    targetDelta: -8,
    startWicketsLost: 0,
    startRuns: 0,
    spinBoost: 0.94,
    swingBoost: 1.28,
    wicketRiskMult: 1.12,
  },
  {
    id: 'rank-turner',
    title: 'Square-Turning Rager',
    description: 'Ball grips violently — spin lethality ×1.30 on Indian dust.',
    targetDelta: -12,
    startWicketsLost: 0,
    startRuns: 0,
    spinBoost: 1.3,
    swingBoost: 0.95,
    wicketRiskMult: 1.14,
  },
  {
    id: 'par-plus',
    title: 'High-Altitude Shootout',
    description: 'Target inflated by +18 runs — zero room for slow starts.',
    targetDelta: 18,
    startWicketsLost: 0,
    startRuns: 0,
    spinBoost: 0.9,
    swingBoost: 0.92,
    wicketRiskMult: 1.02,
  },
  {
    id: 'golden-cushion',
    title: 'Aggressive Powerplay Bonus',
    description: 'Fast start locked in at 24/0, but target jumps by +20 runs.',
    targetDelta: 20,
    startWicketsLost: 0,
    startRuns: 24,
    spinBoost: 1.0,
    swingBoost: 1.0,
    wicketRiskMult: 1.04,
  },
]

export const ROOM_TEAMS: RoomTeamMeta[] = [
  // === 10 CURRENT IPL FRANCHISES (each has unique win & lose 3D emote!) ===
  { id: 'csk', name: 'Chennai Super Kings', shortCode: 'CSK', managerName: 'AI', isHuman: false, primaryColor: '#F5C400', secondaryColor: '#132B52', accentColor: '#134A9E', mascotType: 'LION', mascotName: 'Whistle Lion', winEmote: 'KUTHU_JUMP', loseEmote: 'KNEEL_HEAD_HIT' },
  { id: 'mi', name: 'Mumbai Indians', shortCode: 'MI', managerName: 'AI', isHuman: false, primaryColor: '#004BA0', secondaryColor: '#0A1E3D', accentColor: '#D1AB3E', mascotType: 'SHARK', mascotName: 'Blue Shark', winEmote: 'FLAG_MARCH', loseEmote: 'POUND_PITCH' },
  { id: 'rcb', name: 'Royal Challengers Bengaluru', shortCode: 'RCB', managerName: 'AI', isHuman: false, primaryColor: '#C81D25', secondaryColor: '#181010', accentColor: '#F0B429', mascotType: 'BULL', mascotName: 'Bold Bull', winEmote: 'ROAR_STOMP', loseEmote: 'DROP_BAT_KNEEL' },
  { id: 'kkr', name: 'Kolkata Knight Riders', shortCode: 'KKR', managerName: 'AI', isHuman: false, primaryColor: '#5B3391', secondaryColor: '#1C1130', accentColor: '#F5C400', mascotType: 'KNIGHT', mascotName: 'Purple Knight', winEmote: 'BAT_SALUTE', loseEmote: 'FACEPALM_SLUMP' },
  { id: 'srh', name: 'Sunrisers Hyderabad', shortCode: 'SRH', managerName: 'AI', isHuman: false, primaryColor: '#F26522', secondaryColor: '#2A1408', accentColor: '#FFE082', mascotType: 'PHOENIX', mascotName: 'Orange Phoenix', winEmote: 'WINDMILL_ARM', loseEmote: 'COLLAPSE_BACK' },
  { id: 'gt', name: 'Gujarat Titans', shortCode: 'GT', managerName: 'AI', isHuman: false, primaryColor: '#1E3A5F', secondaryColor: '#0C1726', accentColor: '#C5A664', mascotType: 'TITAN', mascotName: 'Titan King', winEmote: 'FIST_PUMP', loseEmote: 'HEAD_SHAKE_SOB' },
  { id: 'rr', name: 'Rajasthan Royals', shortCode: 'RR', managerName: 'AI', isHuman: false, primaryColor: '#EA1A85', secondaryColor: '#2B0C24', accentColor: '#FDE047', mascotType: 'ROYAL', mascotName: 'Pink Royal', winEmote: 'DISCO_SWAY', loseEmote: 'COVER_EYES_ROCK' },
  { id: 'dc', name: 'Delhi Capitals', shortCode: 'DC', managerName: 'AI', isHuman: false, primaryColor: '#0057A8', secondaryColor: '#0D213B', accentColor: '#E0483E', mascotType: 'TIGER', mascotName: 'Capital Tiger', winEmote: 'SPIN_HERO', loseEmote: 'DRAMATIC_FAINT' },
  { id: 'pbks', name: 'Punjab Kings', shortCode: 'PBKS', managerName: 'AI', isHuman: false, primaryColor: '#D71920', secondaryColor: '#2C0A0C', accentColor: '#E2E8F0', mascotType: 'EAGLE', mascotName: 'Sher Eagle', winEmote: 'DOUBLE_HOP', loseEmote: 'KNEEL_HEAD_HIT' },
  { id: 'lsg', name: 'Lucknow Super Giants', shortCode: 'LSG', managerName: 'AI', isHuman: false, primaryColor: '#00A8A5', secondaryColor: '#092B28', accentColor: '#F26522', mascotType: 'FALCON', mascotName: 'Super Falcon', winEmote: 'TROPHY_LIFT', loseEmote: 'POUND_PITCH' },
]

/** Old & Removed Classic IPL Franchises — selectable in 10-Member Room & Solo! */
export const CLASSIC_IPL_TEAMS: RoomTeamMeta[] = [
  { id: 'dch', name: 'Deccan Chargers', shortCode: 'DCH', managerName: 'AI', isHuman: false, primaryColor: '#3B5998', secondaryColor: '#131F36', accentColor: '#F0B429', mascotType: 'BULL', mascotName: 'Charger Bull', winEmote: 'ROAR_STOMP', loseEmote: 'DROP_BAT_KNEEL' },
  { id: 'ktk', name: 'Kochi Tuskers Kerala', shortCode: 'KTK', managerName: 'AI', isHuman: false, primaryColor: '#F97316', secondaryColor: '#2B1130', accentColor: '#A855F7', mascotType: 'TITAN', mascotName: 'Malabar Tusker', winEmote: 'KUTHU_JUMP', loseEmote: 'COLLAPSE_BACK' },
  { id: 'pwi', name: 'Pune Warriors India', shortCode: 'PWI', managerName: 'AI', isHuman: false, primaryColor: '#14B8A6', secondaryColor: '#08262B', accentColor: '#F0B429', mascotType: 'KNIGHT', mascotName: 'Pune Warrior', winEmote: 'FLAG_MARCH', loseEmote: 'DRAMATIC_FAINT' },
  { id: 'rps', name: 'Rising Pune Supergiant', shortCode: 'RPS', managerName: 'AI', isHuman: false, primaryColor: '#A21CAF', secondaryColor: '#280A2E', accentColor: '#F59E0B', mascotType: 'PHOENIX', mascotName: 'Super Giant', winEmote: 'SPIN_HERO', loseEmote: 'HEAD_SHAKE_SOB' },
  { id: 'gl', name: 'Gujarat Lions', shortCode: 'GL', managerName: 'AI', isHuman: false, primaryColor: '#EA580C', secondaryColor: '#261408', accentColor: '#2563EB', mascotType: 'LION', mascotName: 'Gir Lion', winEmote: 'DOUBLE_HOP', loseEmote: 'COVER_EYES_ROCK' },
]

export const ALL_IPL_TEAMS: RoomTeamMeta[] = [...ROOM_TEAMS, ...CLASSIC_IPL_TEAMS]
