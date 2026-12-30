import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Play, Shuffle, Users, ArrowUp, ArrowDown, FileBarChart2, Sparkles,
  Trophy, AlertTriangle, RotateCcw, ChevronRight, Cpu, X, GripVertical, KeyRound,
} from 'lucide-react'
import {
  ALL_IPL_TEAMS,
  buildConditionFromStadium,
  CLASSIC_IPL_TEAMS,
  DIFFICULTY_META,
  FORMAT_META,
  INDIA_STADIUMS,
  RANDOM_MODIFIERS,
  ROOM_TEAMS,
} from '../data/indiaConditions'
import { ROLE_LABELS } from '../data/players'
import { ERA_SQUADS } from '../data/eraSquads'
import { PLAYERS } from '../data/players'
import type {
  AnalystReport,
  BattingIntent,
  BowlingPlan,
  Difficulty,
  GameConfig,
  GameFormat,
  MascotMood,
  MatchSimulationResult,
  Player,
  RoomTeamMeta,
  RoomTournamentResult,
  ScoreBasis,
  TeamSetup,
} from '../data/types'
import {
  autoOrderPlayingXI,
  buildAiPlayingXI,
  generateCountryRandomPack,
  getAvailableCountries,
  getCreditsUsed,
  getXIWarnings,
  pickRandomCountry,
  TEAM_CREDIT_BUDGET,
} from '../engine/draftEngine'
import { computeTeamPositionFitAvg, evaluateConditionFit, evaluateSlotFit, formatPosShort, getActiveTraits, getPositionRangeForFormat } from '../engine/positions'
import { simulateMatch } from '../engine/simEngine'
import { runRoundRobinTournament } from '../engine/roomEngine'
import { buildAnalystReport } from '../engine/analystEngine'
import { Mascot3D } from '../components/Mascot3D'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import { WinProbChart } from '../components/WinProbChart'
import { CountryRoulette } from '../components/CountryRoulette'
import { LiveScoreboardSim } from '../components/LiveScoreboardSim'
import { MatchScorecard } from '../components/MatchScorecard'
import { StatsCorner } from '../components/StatsCorner'
import { computeStatsCorner } from '../engine/roomEngine'
import { assessGradeWithGemini, getSavedGeminiKey, saveGeminiKey, type GeminiAssessment } from '../engine/geminiAnalyst'

type Stage = 'SETUP' | 'DRAFT' | 'TACTICS' | 'SIMULATING' | 'RESULT' | 'SOLO_PLAYING' | 'SOLO_TOURNAMENT'

const FORMATS: GameFormat[] = ['T20', 'ODI', 'TEST', 'IPL']
const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD']

export function HomePage() {
  const navigate = useNavigate()

  // Mandatory Pre-Game Selectors
  const [playerName, setPlayerName] = useState('')
  const [customTeamName, setCustomTeamName] = useState('')
  const [selectedTeamId, setSelectedTeamId] = useState<string>('csk')
  const [scoreBasis, setScoreBasis] = useState<ScoreBasis>('CURRENT_FORM')
  const [format, setFormat] = useState<GameFormat>('IPL')
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM')
  const [stadiumId, setStadiumId] = useState<string>(INDIA_STADIUMS[0].id)
  const [playType, setPlayType] = useState<'FULL_MATCH' | 'BATTING_ONLY'>('FULL_MATCH')
  const [previewMood, setPreviewMood] = useState<MascotMood>('DANCE')

  // Active game state
  const [stage, setStage] = useState<Stage>('SETUP')
  const [seed, setSeed] = useState('chase-2026')
  const [activeConfig, setActiveConfig] = useState<GameConfig | null>(null)
  const [pickedXI, setPickedXI] = useState<Player[]>([])
  const [intent, setIntent] = useState<BattingIntent>('BALANCED')
  const [bowlPlan, setBowlPlan] = useState<BowlingPlan>('BALANCED')
  const [matchResult, setMatchResult] = useState<MatchSimulationResult | null>(null)
  const [report, setReport] = useState<AnalystReport | null>(null)
  const [opponentTeam, setOpponentTeam] = useState<TeamSetup | null>(null)
  const [soloTournament, setSoloTournament] = useState<RoomTournamentResult | null>(null)
  const [soloLiveIdx, setSoloLiveIdx] = useState<number>(0)
  const [wantTournament, setWantTournament] = useState(false)

  // Country scroll roulette state (automatic scroll — NO spin button!)
  const [spinNonce, setSpinNonce] = useState(0)
  const [isSpinning, setIsSpinning] = useState(false)
  const [manualCountry, setManualCountry] = useState<string | null>(null)

  // Drag-and-drop batting order state
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)

  // Gemini API Grade Assessor state
  const [geminiKey, setGeminiKey] = useState<string>(() => getSavedGeminiKey())
  const [geminiLoading, setGeminiLoading] = useState(false)
  const [geminiError, setGeminiError] = useState<string | null>(null)
  const [geminiResult, setGeminiResult] = useState<GeminiAssessment | null>(null)

  // Instant Player Records Popup
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)
  const [popupCanPick, setPopupCanPick] = useState(false)

  const selectedTeamBase = useMemo(
    () => ALL_IPL_TEAMS.find((t) => t.id === selectedTeamId) ?? ROOM_TEAMS[0],
    [selectedTeamId],
  )
  const activeFormatNow = activeConfig?.format ?? format
  const userTeamMeta: RoomTeamMeta = useMemo(() => {
    const mgr = playerName.trim() || 'Player'
    if (activeFormatNow === 'IPL') {
      return { ...selectedTeamBase, managerName: mgr, isHuman: true }
    }
    const label = customTeamName.trim() || `${mgr} XI`
    const code = label.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'YOU'
    return {
      ...selectedTeamBase,
      id: 'custom-human',
      name: label,
      shortCode: code,
      managerName: mgr,
      isHuman: true,
    }
  }, [selectedTeamBase, playerName, customTeamName, activeFormatNow])

  const previewCondition = useMemo(
    () => buildConditionFromStadium(stadiumId),
    [stadiumId],
  )

  const currentRound = pickedXI.length
  const pickedIds = useMemo(() => new Set(pickedXI.map((p) => p.id)), [pickedXI])
  const overseasCount = pickedXI.filter((p) => p.isOverseas).length

  const squadSize = activeConfig ? FORMAT_META[activeConfig.format].squadSize : FORMAT_META[format].squadSize
  const overseasCap = activeConfig ? FORMAT_META[activeConfig.format].overseasCap : FORMAT_META[format].overseasCap
  const iplOverseasLocked = overseasCap !== null && overseasCount >= overseasCap

  const availableCountries = useMemo(() => {
    if (!activeConfig) return []
    return getAvailableCountries(pickedIds, activeConfig.scoreBasis, activeConfig.format, overseasCount)
  }, [pickedIds, activeConfig, overseasCount])

  const landedCountry = useMemo(() => {
    if (stage !== 'DRAFT' || !activeConfig || currentRound >= squadSize) return 'India'
    if (iplOverseasLocked) return 'India'
    if (manualCountry && availableCountries.includes(manualCountry)) return manualCountry
    return pickRandomCountry(pickedIds, activeConfig.scoreBasis, seed, currentRound, spinNonce, activeConfig.format, overseasCount)
  }, [stage, activeConfig, currentRound, squadSize, pickedIds, seed, spinNonce, overseasCount, iplOverseasLocked, manualCountry, availableCountries])

  const currentPack = useMemo(() => {
    if (stage !== 'DRAFT' || !activeConfig || currentRound >= squadSize) return []
    return generateCountryRandomPack(
      landedCountry,
      pickedIds,
      activeConfig.scoreBasis,
      seed,
      currentRound,
      spinNonce,
      activeConfig.format,
      overseasCount,
    )
  }, [stage, activeConfig, currentRound, squadSize, pickedIds, landedCountry, seed, spinNonce, overseasCount])

  function startRun(runMode: 'SOLO' | 'RANDOM', asTournament = false) {
    const freshSeed = `run-${Date.now().toString(36)}`
    let chosenStadium = stadiumId
    let chosenFmt = format
    let chosenDiff = difficulty
    let mod = null

    if (runMode === 'RANDOM') {
      chosenStadium = INDIA_STADIUMS[Math.floor(Math.random() * INDIA_STADIUMS.length)].id
      chosenFmt = FORMATS[Math.floor(Math.random() * FORMATS.length)]
      chosenDiff = DIFFICULTIES[Math.floor(Math.random() * DIFFICULTIES.length)]
      mod = RANDOM_MODIFIERS[Math.floor(Math.random() * RANDOM_MODIFIERS.length)]
    }

    const cond = buildConditionFromStadium(chosenStadium)
    const basePar = cond.parByFormat[chosenFmt]
    const targetScore = Math.round(basePar * DIFFICULTY_META[chosenDiff].targetFactor) + (mod?.targetDelta ?? 0)

    const cfg: GameConfig = {
      mode: runMode,
      format: chosenFmt,
      difficulty: chosenDiff,
      scoreBasis,
      condition: cond,
      randomModifier: mod,
      targetScore,
    }
    setWantTournament(asTournament)
    setSoloTournament(null)
    setSeed(freshSeed)
    setActiveConfig(cfg)
    setPickedXI([])
    setManualCountry(null)
    setMatchResult(null)
    setReport(null)
    setSpinNonce(1)
    setIsSpinning(true)
    setStage('DRAFT')
  }

  const creditsUsed = getCreditsUsed(pickedXI)
  const creditsLeft = Math.round((TEAM_CREDIT_BUDGET - creditsUsed) * 10) / 10

  function pickPlayer(p: Player) {
    if (pickedXI.length >= squadSize || pickedIds.has(p.id)) return
    if (creditsUsed + p.credits > TEAM_CREDIT_BUDGET) return
    if (overseasCap !== null && p.isOverseas && overseasCount >= overseasCap) return
    const next = [...pickedXI, p]
    setPickedXI(next)
    // Automatically scroll to the next random country & its 15 players!
    if (next.length < squadSize) {
      setManualCountry(null)
      setSpinNonce((n) => n + 1)
      setIsSpinning(true)
    }
  }

  function removePlayer(playerId: string) {
    setPickedXI((prev) => prev.filter((p) => p.id !== playerId))
  }

  function loadEraSquad(eraId: string) {
    const es = ERA_SQUADS.find((e) => e.id === eraId)
    if (!es) return
    const list = es.playerIds
      .map((id) => PLAYERS.find((p) => p.id === id))
      .filter((p): p is Player => Boolean(p))
      .slice(0, squadSize)
    setPickedXI(list)
  }

  function autoFillRemaining() {
    if (!activeConfig) return
    const ai = buildAiPlayingXI(
      activeConfig.scoreBasis,
      activeConfig.format,
      activeConfig.difficulty,
      activeConfig.condition,
      `${seed}-fill`,
    )
    const merged = [...pickedXI]
    let osNow = merged.filter((x) => x.isOverseas).length
    let credNow = getCreditsUsed(merged)
    for (const p of ai) {
      if (merged.length >= squadSize) break
      if (merged.some((x) => x.id === p.id)) continue
      if (overseasCap !== null && p.isOverseas && osNow >= overseasCap) continue
      if (credNow + p.credits > TEAM_CREDIT_BUDGET) continue
      merged.push(p)
      credNow += p.credits
      if (p.isOverseas) osNow++
    }
    setPickedXI(merged)
    if (merged.length >= 11) setStage('TACTICS')
  }

  function swapSlots(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= pickedXI.length || to >= pickedXI.length) return
    const copy = [...pickedXI]
    ;[copy[from], copy[to]] = [copy[to], copy[from]]
    setPickedXI(copy)
  }

  function moveSlot(index: number, dir: -1 | 1) {
    swapSlots(index, index + dir)
  }

  async function runGeminiAssessment(
    targetCfg = activeConfig,
    targetMatch = matchResult,
    targetReport = report,
    targetOpp = opponentTeam,
    overrideKey = geminiKey,
  ) {
    if (!targetCfg || !targetMatch || !targetReport || !overrideKey.trim()) return
    saveGeminiKey(overrideKey)
    setGeminiLoading(true)
    setGeminiError(null)
    try {
      const userTeam: TeamSetup = { meta: userTeamMeta, xi: pickedXI.slice(0, 11), intent, bowlPlan }
      void targetOpp
      const assessed = await assessGradeWithGemini(overrideKey, userTeam, targetMatch, targetCfg, targetReport)
      setGeminiResult(assessed)
    } catch (err) {
      setGeminiError(err instanceof Error ? err.message : 'Failed to call Gemini API')
    } finally {
      setGeminiLoading(false)
    }
  }

  function runChaseSimulation() {
    if (!activeConfig) return
    const userTeam: TeamSetup = {
      meta: userTeamMeta,
      xi: pickedXI.slice(0, 11),
      intent,
      bowlPlan,
    }
    if (wantTournament) {
      const others = ALL_IPL_TEAMS.filter((t) => t.id !== userTeamMeta.id).slice(0, 9)
      // STRICT EXCLUSION: Your chosen players NEVER appear in ANY AI team!
      const humanIds = new Set(userTeam.xi.map((p) => p.id))
      const aiTeams: TeamSetup[] = others.map((m, idx) => {
        const aiXI = buildAiPlayingXI(
          activeConfig.scoreBasis,
          activeConfig.format,
          activeConfig.difficulty,
          activeConfig.condition,
          `${seed}-st-${idx}`,
          humanIds,
        )
        return {
          meta: {
            ...m,
            name: activeConfig.format === 'IPL' ? m.name : `AI Team ${idx + 1}`,
            shortCode: activeConfig.format === 'IPL' ? m.shortCode : `AI${idx + 1}`,
            managerName: 'AI',
            isHuman: false,
          },
          xi: aiXI,
          intent: 'BALANCED' as BattingIntent,
          bowlPlan: 'BALANCED' as BowlingPlan,
        }
      })
      const teams: TeamSetup[] = [userTeam, ...aiTeams]
      const res = runRoundRobinTournament(teams, activeConfig, `${seed}-st`)
      setSoloTournament(res)
      setSoloLiveIdx(0)
      setStage('SOLO_PLAYING')
      return
    }
    const aiChoices = ALL_IPL_TEAMS.filter((t) => t.id !== userTeamMeta.id)
    const oppMeta: RoomTeamMeta = {
      ...aiChoices[Math.floor(Math.random() * aiChoices.length)],
      managerName: 'AI',
      isHuman: false,
    }
    const humanIds = new Set(userTeam.xi.map((p) => p.id))
    const oppXI = buildAiPlayingXI(
      activeConfig.scoreBasis,
      activeConfig.format,
      activeConfig.difficulty,
      activeConfig.condition,
      `${seed}-opp`,
      humanIds,
    )
    const oppTeam: TeamSetup = {
      meta: oppMeta,
      xi: oppXI,
      intent: 'BALANCED',
      bowlPlan: 'BALANCED',
    }
    setOpponentTeam(oppTeam)
    const sim = simulateMatch(
      oppTeam,
      userTeam,
      activeConfig,
      `${seed}-match`,
      true,
      playType === 'BATTING_ONLY' && activeConfig.format !== 'TEST' ? activeConfig.targetScore : undefined,
    )
    setMatchResult(sim)
    setReport(buildAnalystReport(userTeam, oppTeam, sim, activeConfig))
    setGeminiResult(null)
    setGeminiError(null)
    setStage('SIMULATING')
  }

  const userWon = matchResult?.winnerId === userTeamMeta.id
  const isDrawOrTie = matchResult?.winnerId === 'DRAW' || matchResult?.winnerId === 'TIE'
  const userMood: MascotMood = !matchResult ? 'IDLE' : isDrawOrTie ? 'DRAW' : userWon ? 'DANCE' : 'CRY'
  const oppMood: MascotMood = !matchResult ? 'IDLE' : isDrawOrTie ? 'DRAW' : userWon ? 'CRY' : 'DANCE'

  return (
    <main id="main" className="min-h-screen bg-transparent py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* === STAGE 1: PRE-GAME SETUP === */}
        {stage === 'SETUP' && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-turf-soft border border-turf/50 text-turf-bright font-display text-xs font-bold uppercase tracking-widest">
                  <span className="h-2 w-2 rounded-full bg-cherry animate-pulse" />
                  <Sparkles className="h-3.5 w-3.5 text-gold" />
                  Indian Stadium Broadcast · 2006–Present
                </span>
                <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold uppercase tracking-tight leading-[0.94] text-text-primary">
                  CHASE <span className="text-turf">IT</span>.<br />
                  Build Your <span className="text-gold">XI</span>.<br />
                  Lift the Cup.
                </h1>
                <p className="max-w-2xl text-sm sm:text-base text-text-muted leading-relaxed">
                  Enter your name, pick any current or classic IPL franchise, scroll the country reel to draft players (drag & drop your batting order later!), watch live ball-by-ball scoreboards, and see your <strong>3D jersey mascot celebrate wins & react to losses</strong>.
                </p>

                <div className="cricket-rope-bar max-w-md opacity-85" />

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 sm:gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => startRun('SOLO', false)}
                    className="inline-flex items-center justify-center gap-2 bg-turf hover:bg-turf-bright text-war font-display font-bold text-sm uppercase tracking-wider px-4 sm:px-5 py-3.5 rounded-xl shadow-[0_6px_20px_rgba(34,197,94,0.3)] transition-transform hover:-translate-y-0.5"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Play vs AI
                  </button>
                  <button
                    type="button"
                    onClick={() => startRun('SOLO', true)}
                    className="inline-flex items-center justify-center gap-2 bg-cyan hover:opacity-90 text-war font-display font-bold text-sm uppercase tracking-wider px-4 sm:px-5 py-3.5 rounded-xl shadow-[0_6px_20px_rgba(56,189,248,0.28)] transition-transform hover:-translate-y-0.5"
                  >
                    <Trophy className="h-4 w-4" />
                    Tournament
                  </button>
                  <button
                    type="button"
                    onClick={() => startRun('RANDOM', false)}
                    className="inline-flex items-center justify-center gap-2 bg-gold hover:bg-gold-bright text-war font-display font-bold text-sm uppercase tracking-wider px-4 sm:px-5 py-3.5 rounded-xl shadow-[0_6px_20px_rgba(245,185,53,0.28)] transition-transform hover:-translate-y-0.5"
                  >
                    <Shuffle className="h-4 w-4" />
                    Random Mode
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/room?format=${format}&difficulty=${difficulty}&basis=${scoreBasis}&name=${encodeURIComponent(playerName.trim() || 'Player')}`)
                    }
                    className="inline-flex items-center justify-center gap-2 bg-war-card hover:border-gold border border-war-border text-text-primary font-display font-bold text-sm uppercase tracking-wider px-4 sm:px-5 py-3.5 rounded-xl transition-colors"
                  >
                    <Users className="h-4 w-4 text-cyan" />
                    10-Team Room
                  </button>
                </div>

                {/* Live Broadcast Quick Stats Strip */}
                <div className="grid grid-cols-3 gap-2 max-w-md pt-1">
                  <div className="bg-war-card/85 border border-war-border rounded-lg px-3 py-2 text-center">
                    <p className="font-display text-lg font-extrabold text-gold leading-none tabular-nums">138</p>
                    <p className="text-[9px] font-display uppercase tracking-widest text-text-muted mt-0.5">Players</p>
                  </div>
                  <div className="bg-war-card/85 border border-war-border rounded-lg px-3 py-2 text-center">
                    <p className="font-display text-lg font-extrabold text-turf-bright leading-none tabular-nums">10</p>
                    <p className="text-[9px] font-display uppercase tracking-widest text-text-muted mt-0.5">Stadiums</p>
                  </div>
                  <div className="bg-war-card/85 border border-war-border rounded-lg px-3 py-2 text-center">
                    <p className="font-display text-lg font-extrabold text-cyan leading-none tabular-nums">70</p>
                    <p className="text-[9px] font-display uppercase tracking-widest text-text-muted mt-0.5">Matches/Cup</p>
                  </div>
                </div>
              </div>

              {/* Interactive 3D TN Kuthu Mascot Preview */}
              <div className="lg:col-span-5 space-y-2.5">
                <Mascot3D
                  name={userTeamMeta.mascotName}
                  teamName={`${userTeamMeta.name} · Drag to rotate`}
                  archetype={userTeamMeta.mascotType}
                  primaryColor={userTeamMeta.primaryColor}
                  secondaryColor={userTeamMeta.secondaryColor}
                  accentColor={userTeamMeta.accentColor}
                  winEmote={userTeamMeta.winEmote}
                  loseEmote={userTeamMeta.loseEmote}
                  mood={previewMood}
                  height={265}
                />
                <div className="flex items-center justify-center gap-2">
                  {([
                    { m: 'DANCE', label: 'Victory!' },
                    { m: 'CRY', label: 'Defeated' },
                    { m: 'IDLE', label: 'Ready' },
                  ] as const).map((item) => (
                    <button
                      key={item.m}
                      type="button"
                      onClick={() => setPreviewMood(item.m)}
                      className={`px-3 py-1.5 text-[11px] font-display font-bold uppercase tracking-wider cursor-pointer chamfer-sm border ${
                        previewMood === item.m
                          ? item.m === 'CRY'
                            ? 'bg-cyan text-war border-cyan'
                            : 'bg-turf text-war border-turf'
                          : 'bg-war-card text-text-muted border-war-border hover:text-text-primary'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Pre-Game Configuration Panel */}
            <div className="war-panel chamfer p-5 sm:p-6 space-y-6">
              {/* Name + IPL Team Picker (Current 10 + Classic 6) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pb-5 border-b border-war-border">
                <div className="md:col-span-4">
                  <label htmlFor="player-name-input" className="block font-display text-xs font-bold uppercase tracking-widest text-turf-bright mb-2">
                    Your Name (Opponents show as AI)
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter your name…"
                    className="w-full bg-war border border-war-border px-3.5 py-2.5 text-sm text-text-primary focus:border-turf chamfer-sm"
                  />
                </div>
                <div className="md:col-span-8">
                  {format === 'IPL' ? (
                    <>
                      <label className="block font-display text-xs font-bold uppercase tracking-widest text-gold mb-2">
                        Pick Your IPL Team (10 Active + 5 Classic/Removed)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ROOM_TEAMS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTeamId(t.id)}
                            className={`px-2.5 py-1.5 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border transition-all ${
                              selectedTeamId === t.id
                                ? 'ring-2 ring-gold scale-105 text-war border-gold'
                                : 'opacity-80 hover:opacity-100 border-war-border text-war'
                            }`}
                            style={{ backgroundColor: t.primaryColor }}
                            title={t.name}
                          >
                            {t.shortCode}
                          </button>
                        ))}
                        {CLASSIC_IPL_TEAMS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTeamId(t.id)}
                            className={`px-2.5 py-1.5 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border transition-all ${
                              selectedTeamId === t.id
                                ? 'ring-2 ring-gold scale-105 text-white border-gold'
                                : 'opacity-80 hover:opacity-100 border-dashed border-gold/60 text-white'
                            }`}
                            style={{ backgroundColor: t.primaryColor }}
                            title={`${t.name} (Classic)`}
                          >
                            {t.shortCode}*
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-text-muted mt-1.5">
                        Selected: <strong className="text-text-primary">{selectedTeamBase.name}</strong> (* = Classic / Removed IPL Franchise)
                      </p>
                    </>
                  ) : (
                    <>
                      <label htmlFor="custom-team-name" className="block font-display text-xs font-bold uppercase tracking-widest text-gold mb-2">
                        Your Team Name ({format} Mode — Custom Name Only, No IPL Teams)
                      </label>
                      <input
                        id="custom-team-name"
                        type="text"
                        value={customTeamName}
                        onChange={(e) => setCustomTeamName(e.target.value)}
                        placeholder={playerName.trim() ? `${playerName.trim()} XI` : 'Enter your team name (e.g. Team Shiv)…'}
                        className="w-full bg-war border border-war-border px-3.5 py-2.5 text-sm text-text-primary focus:border-gold chamfer-sm"
                      />
                      <p className="text-[11px] text-text-muted mt-1.5">
                        Playing as: <strong className="text-turf-bright">{userTeamMeta.name}</strong> · Opponent labelled strictly as <strong>AI</strong>.
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block font-display text-xs font-bold uppercase tracking-widest text-gold mb-2">
                    Score Basis (Locked Pre-Game)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setScoreBasis('CURRENT_FORM')}
                      className={`p-2.5 text-left border cursor-pointer chamfer-sm ${
                        scoreBasis === 'CURRENT_FORM' ? 'bg-turf-soft border-turf text-text-primary' : 'bg-war border-war-border text-text-muted'
                      }`}
                    >
                      <p className="font-display text-xs font-bold uppercase">Current Form</p>
                      <p className="text-[10px] text-text-muted">2023–present</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScoreBasis('ALL_TIME')}
                      className={`p-2.5 text-left border cursor-pointer chamfer-sm ${
                        scoreBasis === 'ALL_TIME' ? 'bg-gold/15 border-gold text-text-primary' : 'bg-war border-war-border text-text-muted'
                      }`}
                    >
                      <p className="font-display text-xs font-bold uppercase">All-Time</p>
                      <p className="text-[10px] text-text-muted">2006–present</p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-display text-xs font-bold uppercase tracking-widest text-turf-bright mb-2">
                    Format
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {FORMATS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFormat(f)}
                        className={`py-2.5 font-display text-xs font-bold uppercase cursor-pointer chamfer-sm border ${
                          format === f ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-text-muted">{FORMAT_META[format].description}</p>
                </div>

                <div>
                  <label className="block font-display text-xs font-bold uppercase tracking-widest text-cyan mb-2">
                    Difficulty
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`py-2.5 font-display text-xs font-bold uppercase cursor-pointer chamfer-sm border ${
                          difficulty === d
                            ? d === 'HARD'
                              ? 'bg-cherry text-white border-cherry'
                              : d === 'MEDIUM'
                                ? 'bg-gold text-war border-gold'
                                : 'bg-turf text-war border-turf'
                            : 'bg-war text-text-muted border-war-border'
                        }`}
                      >
                        {DIFFICULTY_META[d].label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-text-muted">{DIFFICULTY_META[difficulty].description}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-war-border grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5">
                  <label htmlFor="stadium-select" className="block font-display text-[11px] font-bold uppercase tracking-widest text-gold mb-1">
                    Choose Indian Cricket Stadium
                  </label>
                  <select
                    id="stadium-select"
                    value={stadiumId}
                    onChange={(e) => setStadiumId(e.target.value)}
                    className="w-full bg-war border border-war-border px-3 py-2 text-sm text-text-primary chamfer-sm"
                  >
                    {INDIA_STADIUMS.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.city})</option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block font-display text-[11px] font-bold uppercase tracking-widest text-cyan mb-1">
                    Match Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'FULL_MATCH', label: 'Full Match' },
                      { id: 'BATTING_ONLY', label: 'Batting Only' },
                    ] as const).map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPlayType(pm.id)}
                        className={`py-2 text-[11px] font-display font-bold uppercase chamfer-sm border ${
                          playType === pm.id ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="md:col-span-4 bg-war border border-war-border p-3 chamfer-sm text-xs">
                  <p className="font-display font-bold uppercase text-turf-bright">
                    Par {format}: {Math.round(previewCondition.parByFormat[format] * DIFFICULTY_META[difficulty].targetFactor)} runs
                  </p>
                  <p className="text-text-muted mt-0.5 line-clamp-2">{previewCondition.summary}</p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* === STAGE 2: RANDOM COUNTRY SCROLL DRAFT (NO POSITION LOCK) === */}
        {stage === 'DRAFT' && activeConfig && (
          <div className="space-y-5">
            <div className="war-panel chamfer p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-turf-bright">
                  {userTeamMeta.managerName} ({userTeamMeta.shortCode}) · Pick {currentRound + 1}/{squadSize} · {activeConfig.format} · {activeConfig.difficulty} · {activeConfig.scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
                </p>
                <h1 className="font-display text-2xl font-bold uppercase text-text-primary mt-0.5">
                  {activeConfig.condition.pitchName} · <span className="text-cyan">{activeConfig.condition.weatherName}</span>
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-3 py-1.5 font-display text-xs font-bold uppercase chamfer-sm border ${creditsLeft < 10 ? 'bg-cherry-soft text-cherry border-cherry' : 'bg-war text-turf-bright border-turf/50'}`}>
                  Credits Left: {creditsLeft.toFixed(1)} / {TEAM_CREDIT_BUDGET}
                </span>
                {activeConfig.format === 'IPL' ? (
                  <span className={`px-3 py-1.5 font-display text-xs font-bold uppercase chamfer-sm border ${iplOverseasLocked ? 'bg-gold/20 text-gold border-gold' : 'bg-war text-gold border-war-border'}`}>
                    IPL OS: {overseasCount}/4 {iplOverseasLocked ? '· India Only!' : ''}
                  </span>
                ) : (
                  <span className="px-3 py-1.5 font-display text-xs font-bold uppercase chamfer-sm border bg-war text-cyan border-war-border">
                    No Overseas Cap
                  </span>
                )}
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) loadEraSquad(e.target.value)
                    e.target.value = ''
                  }}
                  className="bg-war-elevated border border-gold/50 px-2.5 py-1.5 text-xs font-display font-bold uppercase text-gold chamfer-sm"
                  aria-label="Load an Era Squad preset"
                >
                  <option value="">Load Era Squad…</option>
                  {ERA_SQUADS.map((es) => (
                    <option key={es.id} value={es.id}>{es.label} ({es.country})</option>
                  ))}
                </select>
                {pickedXI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => setStage('TACTICS')}
                    className="px-4 py-2 bg-turf hover:bg-turf-bright text-war text-xs font-display font-bold uppercase cursor-pointer chamfer-sm"
                  >
                    Arrange {pickedXI.length} & Simulate →
                  </button>
                )}
                <button
                  type="button"
                  onClick={autoFillRemaining}
                  className="px-3.5 py-2 bg-war-elevated hover:border-gold border border-war-border text-xs font-display font-bold uppercase text-text-primary cursor-pointer chamfer-sm"
                >
                  Auto-fill
                </button>
                <button
                  type="button"
                  onClick={() => setStage('SETUP')}
                  className="px-3 py-2 bg-war border border-war-border text-xs font-display uppercase text-text-muted cursor-pointer chamfer-sm"
                >
                  Cancel
                </button>
              </div>
            </div>

            {/* Automatic Scrolling Country Reel (NO Spin Country button) */}
            <CountryRoulette
              countries={availableCountries}
              targetCountry={landedCountry}
              spinningKey={`${seed}-${currentRound}-${spinNonce}-${manualCountry ?? 'auto'}`}
              isSpinning={isSpinning}
              onLanded={() => setIsSpinning(false)}
            />
            {availableCountries.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-display uppercase text-text-muted mr-1">Browse Country:</span>
                {availableCountries.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setManualCountry(c)
                      setSpinNonce((n) => n + 1)
                      setIsSpinning(true)
                    }}
                    className={`px-2.5 py-1 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                      landedCountry === c ? 'bg-turf text-war border-turf' : 'bg-war-card text-text-muted border-war-border hover:text-text-primary'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {/* Random Players from THAT SAME Country (No position restriction!) */}
            {!isSpinning && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentPack.map((p) => {
                  const tr = getActiveTraits(p, activeConfig.scoreBasis)
                  const cFit = evaluateConditionFit(p, activeConfig.condition, activeConfig.scoreBasis)
                  const posInfo = getPositionRangeForFormat(p, activeConfig.format)
                  const rec = p.records[activeConfig.format]

                  return (
                    <article
                      key={p.id}
                      className="war-panel chamfer p-4 flex flex-col justify-between gap-4 hover:border-turf transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="px-2 py-0.5 bg-war-elevated border border-war-border font-display text-[10px] font-bold uppercase text-gold chamfer-sm">
                            {ROLE_LABELS[p.role]} · {p.country}
                            {p.isUncapped && <span className="ml-1 text-cyan">· UNCAPPED</span>}
                          </span>
                          <span className="px-2 py-0.5 bg-gold/15 border border-gold/40 font-display text-[10px] font-bold text-gold chamfer-sm shrink-0">
                            {p.credits.toFixed(1)} Cr
                          </span>
                        </div>
                        <p className="text-[10px] text-turf-bright mt-1">Condition Fit: {cFit}%</p>
                        <h2 className="mt-2.5 font-display text-xl font-bold uppercase text-text-primary">{p.name}</h2>
                        <p className="text-[11px] text-turf-bright font-display font-bold mt-1">
                          Arrange later — Best: {formatPosShort(posInfo.range)} (Ideal #{posInfo.ideal})
                        </p>

                        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center bg-war p-2 chamfer-sm border border-war-border/70">
                          <div>
                            <p className="font-display text-xs font-bold text-gold tabular-nums">{rec.matches}</p>
                            <p className="text-[9px] uppercase text-text-muted">Mat</p>
                          </div>
                          {p.role === 'BOWL' ? (
                            <>
                              <div>
                                <p className="font-display text-xs font-bold text-cyan tabular-nums">{rec.wickets}</p>
                                <p className="text-[9px] uppercase text-text-muted">Wkts</p>
                              </div>
                              <div>
                                <p className="font-display text-xs font-bold text-text-primary tabular-nums">{rec.econ || '—'}</p>
                                <p className="text-[9px] uppercase text-text-muted">Econ</p>
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <p className="font-display text-xs font-bold text-text-primary tabular-nums">{rec.runs.toLocaleString()}</p>
                                <p className="text-[9px] uppercase text-text-muted">Runs</p>
                              </div>
                              <div>
                                <p className="font-display text-xs font-bold text-turf-bright tabular-nums">{rec.sr || '—'}</p>
                                <p className="text-[9px] uppercase text-text-muted">SR</p>
                              </div>
                            </>
                          )}
                        </div>

                        <div className="mt-3 space-y-1 text-[10px]">
                          {[
                            { l: 'vs Pace', v: tr.batVsPace },
                            { l: 'vs Spin', v: tr.batVsSpin },
                          ].map((row) => (
                            <div key={row.l} className="flex items-center gap-2">
                              <span className="w-16 text-text-muted">{row.l}</span>
                              <div className="flex-1 h-1.5 bg-war rounded-full overflow-hidden">
                                <div className="h-full bg-turf" style={{ width: `${row.v}%` }} />
                              </div>
                              <span className="w-6 text-right font-display font-bold tabular-nums">{row.v}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPopupPlayer(p)
                            setPopupCanPick(true)
                          }}
                          className="inline-flex items-center justify-center gap-1 py-2.5 bg-war-elevated hover:border-gold border border-war-border text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm"
                        >
                          <FileBarChart2 className="h-3.5 w-3.5 text-gold" /> Records
                        </button>
                        <button
                          type="button"
                          onClick={() => pickPlayer(p)}
                          disabled={pickedXI.length >= squadSize || creditsUsed + p.credits > TEAM_CREDIT_BUDGET}
                          className="py-2.5 bg-turf hover:bg-turf-bright text-war text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {creditsUsed + p.credits > TEAM_CREDIT_BUDGET ? 'Over Budget' : `Add (${p.credits.toFixed(1)})`}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}

            {pickedXI.length > 0 && (
              <div className="war-panel chamfer p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-text-muted">
                    Picked Squad ({pickedXI.length}/{squadSize} · Used {creditsUsed.toFixed(1)} Cr · Click × to Remove & Refund!)
                  </p>
                  {pickedXI.length >= 11 && (
                    <button
                      type="button"
                      onClick={() => setStage('TACTICS')}
                      className="px-3 py-1 bg-turf text-war font-display text-[11px] font-bold uppercase cursor-pointer chamfer-sm"
                    >
                      Proceed to Arrange →
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {pickedXI.map((p) => (
                    <div
                      key={p.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-war border border-war-border text-xs chamfer-sm"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPopupPlayer(p)
                          setPopupCanPick(false)
                        }}
                        className="hover:text-turf-bright cursor-pointer"
                      >
                        <strong className="text-turf-bright mr-1">{p.role}</strong>
                        {p.shortName} <span className="text-[10px] text-gold">({p.credits.toFixed(1)}Cr)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removePlayer(p.id)}
                        aria-label={`Remove ${p.name}`}
                        className="text-cherry hover:bg-cherry-soft p-0.5 rounded cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* === STAGE 3: ARRANGE YOUR PLAYING XI === */}
        {stage === 'TACTICS' && activeConfig && (
          <div className="space-y-6">
            <div className="war-panel chamfer p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
                  Arrange Order · {userTeamMeta.managerName} ({userTeamMeta.shortCode})
                </p>
                <h1 className="font-display text-3xl font-bold uppercase text-text-primary mt-0.5">
                  Arrange Your Random-Drafted Playing XI
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPickedXI(autoOrderPlayingXI(pickedXI, activeConfig.format))}
                  className="px-4 py-2.5 bg-war-elevated border border-war-border hover:border-turf text-xs font-display font-bold uppercase cursor-pointer chamfer-sm"
                >
                  Auto-slot Best Positions
                </button>
                <button
                  type="button"
                  onClick={runChaseSimulation}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-turf hover:bg-turf-bright text-war font-display text-sm font-bold uppercase cursor-pointer chamfer shadow-lg"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Simulate Match
                </button>
              </div>
            </div>

            {getXIWarnings(pickedXI, activeConfig.format).length > 0 && (
              <div className="bg-cherry-soft/80 border border-cherry/60 p-4 chamfer-sm space-y-1">
                {getXIWarnings(pickedXI, activeConfig.format).map((w) => (
                  <p key={w} className="text-xs flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-cherry shrink-0" />
                    {w}
                  </p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 space-y-2">
                <p className="text-[11px] font-display uppercase tracking-wider text-gold mb-1">
                  Drag & Drop players to swap positions (#1–11 play · {activeConfig.format === 'IPL' ? '#12 is Impact Player' : '#12–15 are Substitutes'})
                </p>
                {pickedXI.map((p, idx) => {
                  const isBench = idx >= 11
                  const fit = evaluateSlotFit(p, Math.min(11, idx + 1), activeConfig.format)
                  const isOver = dragOverIdx === idx
                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => {
                        e.preventDefault()
                        if (dragOverIdx !== idx) setDragOverIdx(idx)
                      }}
                      onDragLeave={() => setDragOverIdx(null)}
                      onDrop={(e) => {
                        e.preventDefault()
                        if (dragIdx !== null) swapSlots(dragIdx, idx)
                        setDragIdx(null)
                        setDragOverIdx(null)
                      }}
                      onDragEnd={() => {
                        setDragIdx(null)
                        setDragOverIdx(null)
                      }}
                      className={`war-panel chamfer-sm px-4 py-3 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing transition-all ${
                        isBench ? 'opacity-80 border-dashed border-cyan/50' : ''
                      } ${isOver ? 'ring-2 ring-gold bg-turf-soft/40 scale-[1.01]' : ''} ${dragIdx === idx ? 'opacity-45' : ''}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <GripVertical className="h-4 w-4 text-text-muted shrink-0" aria-hidden="true" />
                        <span className={`px-1.5 h-7 min-w-7 flex items-center justify-center bg-war border font-display text-[10px] font-bold shrink-0 ${isBench ? 'border-cyan/60 text-cyan' : 'border-war-border text-gold'}`}>
                          {isBench ? (activeConfig.format === 'IPL' && idx === 11 ? 'IMP' : 'SUB') : `#${idx + 1}`}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setPopupPlayer(p)
                              setPopupCanPick(false)
                            }}
                            className="font-display text-sm font-bold uppercase text-text-primary hover:text-turf-bright truncate block cursor-pointer"
                          >
                            {p.name}
                          </button>
                          <p className="text-[11px] text-text-muted">
                            {p.country} · {ROLE_LABELS[p.role]} · Best: {formatPosShort(fit.range)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2 py-0.5 text-[10px] font-display font-bold uppercase chamfer-sm ${fit.level === 'IDEAL' ? 'bg-turf text-war' : fit.level === 'FLEX' ? 'bg-gold/25 text-gold' : 'bg-cherry text-white'}`}>
                          {fit.level === 'OUT_OF_POS' ? 'Out of Pos' : fit.level}
                        </span>
                        <button type="button" onClick={() => moveSlot(idx, -1)} disabled={idx === 0} className="p-1.5 bg-war border border-war-border disabled:opacity-30 cursor-pointer chamfer-sm"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => moveSlot(idx, 1)} disabled={idx === pickedXI.length - 1} className="p-1.5 bg-war border border-war-border disabled:opacity-30 cursor-pointer chamfer-sm"><ArrowDown className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="war-panel chamfer p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xs uppercase text-text-muted">Position Fit</span>
                    <span className="font-display text-2xl font-bold text-turf-bright tabular-nums">
                      {computeTeamPositionFitAvg(pickedXI, activeConfig.format)}/100
                    </span>
                  </div>
                  <div>
                    <label className="block font-display text-xs font-bold uppercase text-text-muted mb-2">Batting Intent</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => (
                        <button key={i} type="button" onClick={() => setIntent(i)} className={`py-2 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${intent === i ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'}`}>{i}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block font-display text-xs font-bold uppercase text-text-muted mb-2">Bowling Plan</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => (
                        <button key={b} type="button" onClick={() => setBowlPlan(b)} className={`py-2 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${bowlPlan === b ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'}`}>{b}</button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === STAGE 3.5: FAST-PACED LIVE SCOREBOARD SIMULATION (2x/4x/8x/16x) === */}
        {stage === 'SIMULATING' && matchResult && opponentTeam && (
          <LiveScoreboardSim
            match={matchResult}
            teamAShort={opponentTeam.meta.shortCode}
            teamBShort={userTeamMeta.shortCode}
            defaultSpeed={16}
            canSkip={true}
            showNextButton={true}
            nextLabel="View Result & 3D Mascots"
            matchLabel="Solo Match"
            onComplete={() => {
              setStage('RESULT')
              if (geminiKey.trim()) {
                void runGeminiAssessment(activeConfig, matchResult, report, opponentTeam, geminiKey)
              }
            }}
          />
        )}

        {/* === STAGE 3.55: SOLO TOURNAMENT LIVE MATCH SIMULATION (ALL 70 MATCHES!) === */}
        {stage === 'SOLO_PLAYING' && soloTournament && (() => {
          const curMatch = soloTournament.matches[soloLiveIdx]
          const prevMatch = soloLiveIdx > 0 ? soloTournament.matches[soloLiveIdx - 1] : null
          const tA = curMatch ? soloTournament.standings.find((s) => s.teamId === curMatch.teamAId) : undefined
          const tB = curMatch ? soloTournament.standings.find((s) => s.teamId === curMatch.teamBId) : undefined
          const completedSoFar = soloTournament.matches.slice(0, soloLiveIdx)
          return (
            <div className="space-y-6">
              <div className="war-panel chamfer p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
                    Solo Tournament Live · Match {soloLiveIdx + 1} / {soloTournament.matches.length}
                  </p>
                  <p className="text-xs text-text-muted">
                    Watch every match live at 4X / 8X / 16X, skip anytime in Solo, or click Next Match!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('SOLO_TOURNAMENT')}
                  className="px-3.5 py-2 bg-gold text-war font-display text-xs font-bold uppercase chamfer-sm"
                >
                  Skip to Final Trophy →
                </button>
              </div>

              {curMatch && tA && tB && (
                <LiveScoreboardSim
                  key={curMatch.id}
                  match={curMatch}
                  teamAShort={tA.shortCode}
                  teamBShort={tB.shortCode}
                  defaultSpeed={16}
                  canSkip={true}
                  showNextButton={true}
                  nextLabel={soloLiveIdx + 1 >= soloTournament.matches.length ? 'Final Trophy' : 'Next Match'}
                  matchLabel={`Match ${soloLiveIdx + 1}/${soloTournament.matches.length}`}
                  onComplete={() => {
                    if (soloLiveIdx + 1 >= soloTournament.matches.length) {
                      setStage('SOLO_TOURNAMENT')
                    } else {
                      setSoloLiveIdx((i) => i + 1)
                    }
                  }}
                />
              )}

              {prevMatch && <MatchScorecard match={prevMatch} compact />}

              <StatsCorner
                stats={computeStatsCorner(completedSoFar)}
                matchesCompleted={completedSoFar.length}
                totalMatches={soloTournament.matches.length}
              />
            </div>
          )
        })()}

        {/* === STAGE 3.6: SOLO 10-TEAM ROUND-ROBIN TOURNAMENT RESULTS === */}
        {stage === 'SOLO_TOURNAMENT' && soloTournament && (
          <div className="space-y-6">
            <div className="war-panel chamfer p-6 sm:p-8 border-gold/60 text-center space-y-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 bg-gold text-war font-display text-xs font-bold uppercase tracking-widest chamfer-sm">
                <Trophy className="h-4 w-4" /> Solo Tournament Trophy · 10-Team Round-Robin (45 Matches)
              </span>
              <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase mt-2">
                {soloTournament.champion.teamName}
              </h1>
              <p className="text-sm text-turf-bright font-display uppercase">
                14 Matches/Team (70 League Matches) · Champion: {soloTournament.champion.managerName} · {soloTournament.champion.points} pts ({soloTournament.champion.won}W – {soloTournament.champion.lost}L)
              </p>
              <div className="pt-3 flex justify-center gap-3">
                <button type="button" onClick={runChaseSimulation} className="px-5 py-2.5 bg-turf text-war font-display text-xs font-bold uppercase chamfer-sm">
                  Re-Run Tournament
                </button>
                <button type="button" onClick={() => setStage('SETUP')} className="px-5 py-2.5 bg-war-elevated border border-war-border text-xs font-display font-bold uppercase chamfer-sm">
                  New Game
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Mascot3D
                name={soloTournament.champion.mascotName}
                teamName={`#1 Champion · ${soloTournament.champion.teamName}`}
                archetype={soloTournament.champion.mascotType}
                primaryColor={soloTournament.champion.primaryColor}
                secondaryColor="#101c25"
                accentColor="#f0b429"
                winEmote={soloTournament.champion.winEmote}
                loseEmote={soloTournament.champion.loseEmote}
                mood="DANCE"
                height={265}
              />
              {(() => {
                const last = soloTournament.standings[soloTournament.standings.length - 1]
                return (
                  <Mascot3D
                    name={last.mascotName}
                    teamName={`#10 · ${last.teamName}`}
                    archetype={last.mascotType}
                    primaryColor={last.primaryColor}
                    secondaryColor="#101c25"
                    accentColor="#38bdf8"
                    winEmote={last.winEmote}
                    loseEmote={last.loseEmote}
                    mood="CRY"
                    height={265}
                  />
                )
              })()}
            </div>

            <div className="war-panel chamfer p-5 overflow-x-auto">
              <h2 className="font-display text-xl font-bold uppercase mb-3">Solo Round-Robin Standings</h2>
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-war-border text-text-muted font-display uppercase text-[11px]">
                    <th className="py-2 pr-3 text-left">Pos</th>
                    <th className="py-2 pr-4 text-left">Team</th>
                    <th className="py-2 px-2 text-center">P</th>
                    <th className="py-2 px-2 text-center">W</th>
                    <th className="py-2 px-2 text-center">L</th>
                    <th className="py-2 px-2 text-center">Pts</th>
                    <th className="py-2 pl-2 text-right">{soloTournament.config.format === 'TEST' ? 'Quotient' : 'NRR'}</th>
                  </tr>
                </thead>
                <tbody>
                  {soloTournament.standings.map((r, i) => (
                    <tr key={r.teamId} className={`border-b border-war-border/60 last:border-0 ${i === 0 ? 'bg-gold/10' : r.isHuman ? 'bg-turf-soft/60' : ''}`}>
                      <td className="py-2.5 pr-3 font-display font-bold">{i === 0 ? '🏆 1' : i + 1}</td>
                      <td className="py-2.5 pr-4 font-display font-bold">{r.teamName} <span className="text-[10px] text-text-muted font-normal">({r.isHuman ? r.managerName : 'AI'})</span></td>
                      <td className="py-2.5 px-2 text-center tabular-nums">{r.played}</td>
                      <td className="py-2.5 px-2 text-center tabular-nums text-turf-bright">{r.won}</td>
                      <td className="py-2.5 px-2 text-center tabular-nums text-cherry">{r.lost}</td>
                      <td className="py-2.5 px-2 text-center font-display font-bold text-gold tabular-nums">{r.points}</td>
                      <td className="py-2.5 pl-2 text-right font-display font-bold tabular-nums">{r.nrrOrQuotient.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <StatsCorner
              stats={computeStatsCorner(soloTournament.matches)}
              matchesCompleted={soloTournament.matches.length}
              totalMatches={soloTournament.matches.length}
            />
          </div>
        )}

        {/* === STAGE 4: RESULT + MASCOTS + ANALYST & WHAT-IF LAB === */}
        {stage === 'RESULT' && matchResult && report && activeConfig && opponentTeam && (
          <div className="space-y-8">
            <div className="war-panel chamfer p-6 text-center space-y-2">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 font-display text-xs font-bold uppercase tracking-widest chamfer-sm ${userWon ? 'bg-turf text-war' : isDrawOrTie ? 'bg-gold text-war' : 'bg-cherry text-white'}`}>
                <Trophy className="h-3.5 w-3.5" />
                {userWon ? `${userTeamMeta.managerName} Wins!` : isDrawOrTie ? 'Draw / Tie' : 'AI Wins'}
              </span>
              <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase">{matchResult.marginText}</h1>
              <p className="text-sm text-text-muted">
                PoM: <strong className="text-gold">{matchResult.playerOfMatch}</strong> · {activeConfig.condition.pitchName} ({activeConfig.condition.weatherName})
              </p>
              <div className="pt-3 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={runChaseSimulation} className="inline-flex items-center gap-1.5 px-4 py-2 bg-turf text-war font-display text-xs font-bold uppercase cursor-pointer chamfer-sm">
                  <RotateCcw className="h-3.5 w-3.5" /> Replay
                </button>
                <button type="button" onClick={() => setStage('TACTICS')} className="px-4 py-2 bg-war-elevated border border-war-border text-xs font-display font-bold uppercase cursor-pointer chamfer-sm">
                  Rearrange Order
                </button>
                <button type="button" onClick={() => setStage('SETUP')} className="px-4 py-2 bg-war border border-war-border text-xs font-display font-bold uppercase text-text-muted cursor-pointer chamfer-sm">
                  New Game
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Mascot3D
                name={userTeamMeta.mascotName}
                teamName={`${userTeamMeta.name} (${userTeamMeta.managerName})`}
                archetype={userTeamMeta.mascotType}
                primaryColor={userTeamMeta.primaryColor}
                secondaryColor={userTeamMeta.secondaryColor}
                accentColor={userTeamMeta.accentColor}
                winEmote={userTeamMeta.winEmote}
                loseEmote={userTeamMeta.loseEmote}
                mood={userMood}
                height={275}
              />
              <Mascot3D
                name={opponentTeam.meta.mascotName}
                teamName={`${opponentTeam.meta.name} (AI)`}
                archetype={opponentTeam.meta.mascotType}
                primaryColor={opponentTeam.meta.primaryColor}
                secondaryColor={opponentTeam.meta.secondaryColor}
                accentColor={opponentTeam.meta.accentColor}
                winEmote={opponentTeam.meta.winEmote}
                loseEmote={opponentTeam.meta.loseEmote}
                mood={oppMood}
                height={275}
              />
            </div>

            <WinProbChart series={matchResult.winProbSeries} teamBName={userTeamMeta.name} />
            <MatchScorecard match={matchResult} />

            <section className="war-panel chamfer p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-war-border">
                <div>
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-turf-bright flex items-center gap-1.5">
                    <Cpu className="h-4 w-4" /> AI Analyst
                  </p>
                  <h2 className="font-display text-2xl font-bold uppercase mt-0.5">{report.headline}</h2>
                </div>
                <div className="text-center bg-war border border-gold/50 px-5 py-3 chamfer-sm">
                  <p className="font-display text-3xl font-bold text-gold">{geminiResult?.grade ?? report.grade}</p>
                  <p className="text-[10px] uppercase text-text-muted">{geminiResult ? 'Gemini Grade' : 'Local Grade'}</p>
                </div>
              </div>

              {/* Optional Gemini API Grader Panel */}
              <div className="bg-war border border-war-border p-4 chamfer-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-xs font-bold uppercase tracking-wider text-cyan flex items-center gap-1.5">
                    <KeyRound className="h-3.5 w-3.5" />
                    Gemini API Grade Assessor (Stored only in your browser)
                  </p>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-display text-gold hover:underline"
                  >
                    Get free key at Google AI Studio →
                  </a>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    placeholder="Paste your Gemini API key (AIza…)"
                    className="flex-1 bg-war-card border border-war-border px-3 py-2 text-xs text-text-primary chamfer-sm"
                  />
                  <button
                    type="button"
                    onClick={() => void runGeminiAssessment()}
                    disabled={!geminiKey.trim() || geminiLoading}
                    className="px-4 py-2 bg-cyan text-war font-display text-xs font-bold uppercase chamfer-sm disabled:opacity-40"
                  >
                    {geminiLoading ? 'Assessing…' : 'Assess Grade with Gemini'}
                  </button>
                </div>
                {geminiError && <p className="text-xs text-cherry">{geminiError}</p>}
                {geminiResult && (
                  <div className="bg-turf-soft/50 border border-turf/40 p-3 chamfer-sm text-xs space-y-1.5">
                    <p className="font-semibold text-turf-bright">Gemini Verdict ({geminiResult.grade}): {geminiResult.verdict}</p>
                    <p className="text-text-primary/90"><strong>Strengths:</strong> {geminiResult.strengths.join(' · ')}</p>
                    <p className="text-text-primary/90"><strong>Fixes:</strong> {geminiResult.fixes.join(' · ')}</p>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-war border border-war-border p-4 chamfer-sm">
                  <p className="font-display font-bold uppercase text-turf-bright mb-2">Strengths</p>
                  <ul className="space-y-1.5">{report.strengths.map((s) => <li key={s}>• {s}</li>)}</ul>
                </div>
                <div className="bg-war border border-war-border p-4 chamfer-sm">
                  <p className="font-display font-bold uppercase text-cherry mb-2">Leaks</p>
                  <ul className="space-y-1.5">{report.leaks.map((l) => <li key={l}>• {l}</li>)}</ul>
                </div>
                <div className="bg-war border border-war-border p-4 chamfer-sm">
                  <p className="font-display font-bold uppercase text-gold mb-2">Turning Points</p>
                  <ul className="space-y-1.5">
                    {report.turningPoints.map((tp, i) => (
                      <li key={i}><strong className={tp.swing >= 0 ? 'text-turf-bright' : 'text-cherry'}>{tp.label} ({tp.swing >= 0 ? `+${tp.swing}` : tp.swing}%)</strong> — {tp.detail}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold uppercase">What-If Lab (140 Monte Carlo Runs)</h2>
                {geminiLoading && (
                  <span className="text-xs font-display uppercase text-cyan animate-pulse">
                    Gemini analyzing What-If Lab…
                  </span>
                )}
              </div>
              {geminiResult && (
                <div className="war-panel chamfer p-5 border-cyan/50 space-y-2">
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-cyan flex items-center gap-1.5">
                    <Cpu className="h-4 w-4" /> Gemini AI What-If Verdict
                  </p>
                  <p className="text-sm text-text-primary leading-relaxed">{geminiResult.whatIfSummary}</p>
                  {geminiResult.whatIfTips.length > 0 && (
                    <ul className="pt-1 space-y-1 text-xs text-turf-bright">
                      {geminiResult.whatIfTips.map((tip, i) => (
                        <li key={i}>• {tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.whatIfs.map((wi) => (
                  <div key={wi.id} className="war-panel chamfer p-5 space-y-2">
                    <div className="flex justify-between gap-2">
                      <h3 className="font-display text-base font-bold uppercase">{wi.title}</h3>
                      <span className={`px-2 py-0.5 font-display text-xs font-bold chamfer-sm ${wi.deltaPct > 0 ? 'bg-turf text-war' : 'bg-cherry text-white'}`}>
                        {wi.deltaPct > 0 ? `+${wi.deltaPct}%` : `${wi.deltaPct}%`}
                      </span>
                    </div>
                    <p className="text-xs text-text-muted">{wi.description}</p>
                    <p className="text-xs font-display font-bold tabular-nums flex items-center gap-2">
                      <span className="text-text-muted">{wi.baselineWinPct}%</span>
                      <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
                      <span className="text-turf-bright">{wi.tweakedWinPct}%</span>
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      <PlayerRecordsPopup
        player={popupPlayer}
        activeFormat={activeConfig?.format ?? format}
        activeBasis={activeConfig?.scoreBasis ?? scoreBasis}
        onClose={() => setPopupPlayer(null)}
        onPick={popupCanPick ? pickPlayer : undefined}
      />
    </main>
  )
}
