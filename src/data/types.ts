export type GameFormat = 'T20' | 'ODI' | 'TEST' | 'IPL'
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD'
export type ScoreBasis = 'CURRENT_FORM' | 'ALL_TIME'
export type GameMode = 'SOLO' | 'ROOM' | 'RANDOM'
export type PlayerRole = 'BAT' | 'WK' | 'AR' | 'BOWL'
export type BowlingType = 'FAST' | 'SWING' | 'SPIN' | 'NONE'
export type BattingIntent = 'DEFEND' | 'BALANCED' | 'ATTACK'
export type BowlingPlan = 'CONTAIN' | 'BALANCED' | 'STRIKE'
export type MascotMood = 'IDLE' | 'DANCE' | 'CRY' | 'DRAW'
export type WinEmote =
  | 'KUTHU_JUMP'
  | 'FLAG_MARCH'
  | 'BAT_SALUTE'
  | 'FIST_PUMP'
  | 'ROAR_STOMP'
  | 'DISCO_SWAY'
  | 'TROPHY_LIFT'
  | 'DOUBLE_HOP'
  | 'SPIN_HERO'
  | 'WINDMILL_ARM'
export type LoseEmote =
  | 'KNEEL_HEAD_HIT'
  | 'POUND_PITCH'
  | 'FACEPALM_SLUMP'
  | 'DROP_BAT_KNEEL'
  | 'COLLAPSE_BACK'
  | 'COVER_EYES_ROCK'
  | 'HEAD_SHAKE_SOB'
  | 'DRAMATIC_FAINT'
export type MascotArchetype =
  | 'LION'
  | 'SHARK'
  | 'BULL'
  | 'KNIGHT'
  | 'PHOENIX'
  | 'TITAN'
  | 'ROYAL'
  | 'TIGER'
  | 'EAGLE'
  | 'FALCON'

export interface TraitRatings {
  batVsPace: number
  batVsSpin: number
  powerHitting: number
  patience: number
  paceBowling: number
  swingBowling: number
  spinBowling: number
  fitness: number
  clutch: number
}

export interface FormatRecord {
  matches: number
  runs: number
  avg: number
  sr: number
  highScore: string
  fifties: number
  hundreds: number
  fours: number
  sixes: number
  wickets: number
  bowlAvg: number | null
  econ: number
  bestBowl: string
  fourW: number
  fiveW: number
}

export interface PositionRecommendation {
  /** Primary optimal slot (1-11) */
  idealPos: number
  /** Flexible range (inclusive, e.g. [3, 5] => #3–5) */
  flexRange: [number, number]
  /** Human label like "Top/Middle (#3–5)" */
  label: string
  /** Optional format-specific slot override */
  byFormat?: Partial<Record<GameFormat, { ideal: number; range: [number, number]; note: string }>>
  /** Recommended bowling phases */
  bowlPhases: string[]
}

export interface PlayerProfileStats {
  traits: TraitRatings
  formNote: string
  recentHighlight: string
}

export interface Player {
  id: string
  name: string
  shortName: string
  country: string
  isOverseas: boolean
  role: PlayerRole
  hand: 'RHB' | 'LHB'
  bowlingType: BowlingType
  /** Active career window within 2006–present */
  eraSpan: string
  activeInCurrentForm: boolean
  isUncapped?: boolean
  /** Credit cost for squad builder (5.5 - 12.5) */
  credits: number
  /** 2006–present career peak rating profile */
  allTime: PlayerProfileStats
  /** Recent 2023–present form profile (null if retired before 2023) */
  currentForm: PlayerProfileStats | null
  /** Full 4-format career records (2006–present) for the instant popup */
  records: Record<GameFormat, FormatRecord>
  /** Career milestones & notable records ("and more") */
  milestones: string[]
  /** Best position & bowling phase guidance */
  bestPosition: PositionRecommendation
  /** India-only condition affinities */
  conditionFit: {
    excels: string[]
    watchOut: string[]
  }
}

export interface IndiaCondition {
  id: string
  pitchName: string
  pitchType: 'TURNER' | 'FLAT' | 'SEAMER' | 'SLOW' | 'BALANCED' | 'CRACKED'
  weatherName: string
  weatherType: 'HEAT' | 'DEW' | 'OVERCAST' | 'WINTER' | 'BREEZY'
  summary: string
  paceMult: number
  swingMult: number
  spinMult: number
  batMult: number
  deathDifficulty: number // >1 harder to hit death runs
  wearPerDay: number // Test match day-by-day spin/crack progression
  parByFormat: Record<GameFormat, number>
}

export interface RandomModifier {
  id: string
  title: string
  description: string
  targetDelta: number
  startWicketsLost: number
  startRuns: number
  spinBoost: number
  swingBoost: number
  wicketRiskMult: number
}

export interface RoomTeamMeta {
  id: string
  name: string
  shortCode: string
  managerName: string
  isHuman: boolean
  primaryColor: string
  secondaryColor: string
  accentColor: string
  mascotType: MascotArchetype
  mascotName: string
  winEmote: WinEmote
  loseEmote: LoseEmote
}

export type IntentFrequency = 'ONCE' | 'EVERY_5' | 'EVERY_10'

export interface RoomGameSettings {
  draftStyle: 'ERA_SQUAD' | 'COUNTRY_POOL'
  intentFrequency: IntentFrequency
  defaultSpeed: 4 | 8 | 16
  autoAdvance: boolean
  allowSkipOwnMatch: boolean
  recordsClickOnly: boolean
  enforceCreditCap: boolean
  followOnThreshold: number | null // 200 standard, 150 aggressive, null off
  autoDeclareTest: boolean
}

export interface GameConfig {
  mode: GameMode
  format: GameFormat
  difficulty: Difficulty
  scoreBasis: ScoreBasis
  condition: IndiaCondition
  roomCode?: string
  randomModifier?: RandomModifier | null
  targetScore?: number
  settings?: Partial<RoomGameSettings>
}

export interface TeamSetup {
  meta: RoomTeamMeta
  /** 11 players in exact batting order (index 0 = #1 opener, ..., index 10 = #11) */
  xi: Player[]
  /** Optional explicit bowling phase tags */
  intent: BattingIntent
  bowlPlan: BowlingPlan
}

export interface MatchBallEvent {
  innings: number
  day?: number
  session?: 'Morning' | 'Afternoon' | 'Evening'
  over: number
  ball: number
  batterId: string
  batterName: string
  bowlerId: string
  bowlerName: string
  runs: number
  isWicket: boolean
  wicketType?: string
  isBoundary: boolean
  isSix: boolean
  scoreText: string
  commentary: string
  winProbAfter: number // 0-100 for Team B (chaser) or Team 1
  declared?: boolean
  followOn?: boolean
}

export interface BatterLine {
  playerId: string
  name: string
  runs: number
  balls: number
  fours: number
  sixes: number
  out: boolean
  dismissal: string
  batPos: number
}

export interface BowlerLine {
  playerId: string
  name: string
  balls: number
  runs: number
  wickets: number
  dots: number
}

export interface InningsSummary {
  teamId: string
  teamName: string
  inningsNumber?: number
  runs: number
  wickets: number
  balls: number
  oversText: string
  fours: number
  sixes: number
  declared?: boolean
  isFollowOn?: boolean
  dayStart?: number
  dayEnd?: number
  phaseRuns: { powerplay: number; middle: number; death: number }
  extras?: number
  didNotBat?: string[]
  fallOfWickets?: Array<{ wicket: number; score: number; batterName: string; overText: string }>
  battingCard: BatterLine[]
  bowlingCard: BowlerLine[]
  ballLog: MatchBallEvent[]
}

export type MatchStageLabel = 'LEAGUE' | 'QUALIFIER_1' | 'ELIMINATOR' | 'QUALIFIER_2' | 'FINAL'

export interface MatchSimulationResult {
  id: string
  format: GameFormat
  stageLabel?: MatchStageLabel
  teamAId: string
  teamAName: string
  teamBId: string
  teamBName: string
  target?: number
  innings: InningsSummary[]
  winnerId: string | 'DRAW' | 'TIE'
  winnerName: string
  marginText: string
  winProbSeries: Array<{ label: string; probB: number; wicket?: boolean }>
  turningPoints: Array<{ label: string; detail: string; swing: number }>
  playerOfMatch: string
  isTestDraw?: boolean
  followOnEnforced?: boolean
  daysPlayed?: number
}

export interface RoundRobinStanding {
  teamId: string
  teamName: string
  shortCode: string
  managerName: string
  isHuman: boolean
  primaryColor: string
  mascotType: MascotArchetype
  mascotName: string
  winEmote: WinEmote
  loseEmote: LoseEmote
  played: number
  won: number
  lost: number
  tiedOrDrawn: number
  points: number
  runsFor: number
  ballsFor: number
  runsAgainst: number
  ballsAgainst: number
  wicketsLost: number
  wicketsTaken: number
  nrrOrQuotient: number
  positionFitAvg: number
  xi: Player[]
}

export interface RoomTournamentResult {
  config: GameConfig
  matches: MatchSimulationResult[]
  playoffMatches?: MatchSimulationResult[]
  standings: RoundRobinStanding[]
  champion: RoundRobinStanding
  runnerUp: RoundRobinStanding
  bestBatter: { name: string; teamName: string; runs: number; avg: number }
  bestBowler: { name: string; teamName: string; wickets: number; econ: number }
  mvp: { name: string; teamName: string; points: number }
  bestTactician: { teamName: string; managerName: string; fitScore: number }
}

export interface WhatIfScenario {
  id: string
  title: string
  description: string
  baselineWinPct: number
  tweakedWinPct: number
  deltaPct: number
  runsSimulated: number
  category: 'ORDER' | 'BOWLING' | 'INTENT' | 'BASIS' | 'PERSONNEL'
}

export interface AnalystReport {
  grade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D'
  headline: string
  summary: string
  strengths: string[]
  leaks: string[]
  positionWarnings: Array<{ playerName: string; playedAt: number; idealLabel: string; severity: 'HIGH' | 'MED' }>
  conditionFitScore: number
  positionFitScore: number
  turningPoints: Array<{ label: string; detail: string; swing: number }>
  whatIfs: WhatIfScenario[]
}

export interface EraSquad {
  id: string
  label: string
  country: string
  year: number
  format: GameFormat
  summary: string
  playerIds: string[]
}
