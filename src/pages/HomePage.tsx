import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Play, Shuffle, Users, ArrowUp, ArrowDown,
  Trophy, AlertTriangle, RotateCcw, Cpu, GripVertical, Download,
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
  getCreditsUsed,
  getXIWarnings,
  TEAM_CREDIT_BUDGET,
} from '../engine/draftEngine'
import { computeTeamPositionFitAvg, evaluateSlotFit, formatPosShort } from '../engine/positions'
import { simulateMatch } from '../engine/simEngine'
import { runRoundRobinTournament } from '../engine/roomEngine'
import { buildAnalystReport } from '../engine/analystEngine'
import { Mascot3D } from '../components/Mascot3D'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import { WinProbChart } from '../components/WinProbChart'
import { LiveScoreboardSim } from '../components/LiveScoreboardSim'
import { MatchScorecard } from '../components/MatchScorecard'
import { StatsCorner } from '../components/StatsCorner'
import { AnalystLabModal } from '../components/AnalystLabModal'
import { EraDraftPicker } from '../components/EraDraftPicker'
import { DEFAULT_ROOM_SETTINGS } from '../components/RoomGameSettingsPanel'
import { downloadPlayingXIPdf } from '../utils/exportPlayingXIPdf'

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

  // Drag-and-drop batting order state
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)

  // Analyst Lab modal toggle (uses backend AI silently — NO API key UI exposed!)
  const [analystOpen, setAnalystOpen] = useState(false)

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

  const pickedIds = useMemo(() => new Set(pickedXI.map((p) => p.id)), [pickedXI])
  const overseasCount = pickedXI.filter((p) => p.isOverseas).length

  const squadSize = activeConfig ? FORMAT_META[activeConfig.format].squadSize : FORMAT_META[format].squadSize
  const overseasCap = activeConfig ? FORMAT_META[activeConfig.format].overseasCap : FORMAT_META[format].overseasCap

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
    setMatchResult(null)
    setReport(null)
    setStage('DRAFT')
  }

  const creditsUsed = getCreditsUsed(pickedXI)

  function pickPlayer(p: Player) {
    if (pickedXI.length >= squadSize || pickedIds.has(p.id)) return
    if (creditsUsed + p.credits > TEAM_CREDIT_BUDGET) return
    if (overseasCap !== null && p.isOverseas && overseasCount >= overseasCap) return
    setPickedXI([...pickedXI, p])
  }

  function removePlayer(playerId: string) {
    setPickedXI((prev) => prev.filter((p) => p.id !== playerId))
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
    setAnalystOpen(false)
    setStage('SIMULATING')
  }

  const userWon = matchResult?.winnerId === userTeamMeta.id
  const isDrawOrTie = matchResult?.winnerId === 'DRAW' || matchResult?.winnerId === 'TIE'
  const userMood: MascotMood = !matchResult ? 'IDLE' : isDrawOrTie ? 'DRAW' : userWon ? 'DANCE' : 'CRY'
  const oppMood: MascotMood = !matchResult ? 'IDLE' : isDrawOrTie ? 'DRAW' : userWon ? 'CRY' : 'DANCE'

  const isCockpitStage = stage === 'SIMULATING' || stage === 'SOLO_PLAYING'
  return (
    <main
      id="main"
      className={
        isCockpitStage
          ? 'min-h-dvh bg-transparent py-1 lg:py-3 px-1.5 sm:px-3 lg:px-4'
          : 'min-h-dvh bg-transparent py-2 lg:py-6 px-2 sm:px-4 lg:px-6'
      }
    >
      <div className={`mx-auto max-w-7xl ${isCockpitStage ? 'space-y-1.5 lg:space-y-3' : 'space-y-2.5 lg:space-y-5'}`}>
        {/* === STAGE 1: COMPACT HORIZONTAL /play SETUP === */}
        {stage === 'SETUP' && (
          <>
            <div id="setup-panel" className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 lg:gap-5 items-stretch">
              <div className="sm:col-span-7 lg:col-span-8 war-panel chamfer p-2.5 sm:p-3.5 lg:p-5 flex flex-col justify-between gap-2 lg:gap-3.5">
                <div>
                  <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                    Play · Match Setup
                  </p>
                  <h1 className="font-display text-lg sm:text-2xl lg:text-3xl font-extrabold uppercase text-text-primary leading-tight">
                    Pick Mode, Format &amp; Stadium
                  </h1>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-wrap gap-1.5 lg:gap-2">
                  <button
                    type="button"
                    onClick={() => startRun('SOLO', false)}
                    className="inline-flex items-center justify-center gap-1.5 bg-gold hover:bg-gold-bright text-white font-display font-bold text-[11px] lg:text-xs uppercase tracking-wider px-2.5 py-2 lg:px-4 lg:py-2.5 chamfer-sm shadow-md transition-transform hover:-translate-y-0.5"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play vs AI
                  </button>
                  <button
                    type="button"
                    onClick={() => startRun('SOLO', true)}
                    className="inline-flex items-center justify-center gap-1.5 bg-text-primary hover:bg-gold text-white font-display font-bold text-[11px] lg:text-xs uppercase tracking-wider px-2.5 py-2 lg:px-4 lg:py-2.5 chamfer-sm shadow-md transition-transform hover:-translate-y-0.5"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    Tournament
                  </button>
                  <button
                    type="button"
                    onClick={() => startRun('RANDOM', false)}
                    className="inline-flex items-center justify-center gap-1.5 bg-war-elevated hover:border-gold border border-war-border text-text-primary font-display font-bold text-[11px] lg:text-xs uppercase tracking-wider px-2.5 py-2 lg:px-4 lg:py-2.5 chamfer-sm transition-colors"
                  >
                    <Shuffle className="h-3.5 w-3.5 text-gold" />
                    Random
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/dual')}
                    className="inline-flex items-center justify-center gap-1.5 bg-war-elevated hover:border-gold border border-gold/50 text-gold font-display font-bold text-[11px] lg:text-xs uppercase tracking-wider px-2.5 py-2 lg:px-4 lg:py-2.5 chamfer-sm transition-colors"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Dual (1v1)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/room?format=${format}&difficulty=${difficulty}&basis=${scoreBasis}&name=${encodeURIComponent(playerName.trim() || 'Player')}`)
                    }
                    className="col-span-2 sm:col-span-2 lg:col-span-1 inline-flex items-center justify-center gap-1.5 bg-war-card hover:border-gold border border-war-border text-text-primary font-display font-bold text-[11px] lg:text-xs uppercase tracking-wider px-2.5 py-2 lg:px-4 lg:py-2.5 chamfer-sm transition-colors"
                  >
                    <Users className="h-3.5 w-3.5 text-gold" />
                    10-Team Room
                  </button>
                </div>
              </div>

              {/* Compact Interactive 3D Mascot Preview */}
              <div className="sm:col-span-5 lg:col-span-4 space-y-1.5">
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
                  height={185}
                  mobileHeight={130}
                />
                <div className="flex items-center justify-center gap-1.5">
                  {([
                    { m: 'DANCE', label: 'Victory!' },
                    { m: 'CRY', label: 'Defeated' },
                    { m: 'IDLE', label: 'Ready' },
                  ] as const).map((item) => (
                    <button
                      key={item.m}
                      type="button"
                      onClick={() => setPreviewMood(item.m)}
                      className={`px-2 py-1 text-[10px] font-display font-bold uppercase tracking-wider cursor-pointer chamfer-sm border ${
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

            {/* Compact Pre-Game Configuration Panel */}
            <div className="war-panel chamfer p-2.5 sm:p-3.5 lg:p-5 space-y-2.5 lg:space-y-4">
              {/* Name + IPL Team Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 lg:gap-4 pb-2.5 lg:pb-4 border-b border-war-border items-center">
                <div className="sm:col-span-4">
                  <label htmlFor="player-name-input" className="block font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-turf-bright mb-1">
                    Your Name (Opponents show as AI)
                  </label>
                  <input
                    id="player-name-input"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter your name…"
                    className="w-full bg-war border border-war-border px-2.5 py-1.5 lg:px-3.5 lg:py-2 text-xs lg:text-sm text-text-primary focus:border-turf chamfer-sm"
                  />
                </div>
                <div className="sm:col-span-8">
                  {format === 'IPL' ? (
                    <>
                      <label className="block font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold mb-1">
                        IPL Team ({selectedTeamBase.name})
                      </label>
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5">
                        {ROOM_TEAMS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTeamId(t.id)}
                            className={`shrink-0 px-2 py-1 text-[10px] lg:text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border transition-all ${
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
                            className={`shrink-0 px-2 py-1 text-[10px] lg:text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border transition-all ${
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
                    </>
                  ) : (
                    <>
                      <label htmlFor="custom-team-name" className="block font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold mb-1">
                        Your Team Name ({format} Mode)
                      </label>
                      <input
                        id="custom-team-name"
                        type="text"
                        value={customTeamName}
                        onChange={(e) => setCustomTeamName(e.target.value)}
                        placeholder={playerName.trim() ? `${playerName.trim()} XI` : 'Enter your team name…'}
                        className="w-full bg-war border border-war-border px-2.5 py-1.5 lg:px-3.5 lg:py-2 text-xs lg:text-sm text-text-primary focus:border-gold chamfer-sm"
                      />
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:gap-4">
                <div>
                  <label className="block font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold mb-1">
                    Score Basis
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setScoreBasis('CURRENT_FORM')}
                      className={`py-1.5 px-2 text-left border cursor-pointer chamfer-sm ${
                        scoreBasis === 'CURRENT_FORM' ? 'bg-turf-soft border-turf text-text-primary' : 'bg-war border-war-border text-text-muted'
                      }`}
                    >
                      <p className="font-display text-[10px] lg:text-xs font-bold uppercase leading-tight">Current Form</p>
                      <p className="hidden lg:block text-[10px] text-text-muted">Recent seasons</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScoreBasis('ALL_TIME')}
                      className={`py-1.5 px-2 text-left border cursor-pointer chamfer-sm ${
                        scoreBasis === 'ALL_TIME' ? 'bg-gold/15 border-gold text-text-primary' : 'bg-war border-war-border text-text-muted'
                      }`}
                    >
                      <p className="font-display text-[10px] lg:text-xs font-bold uppercase leading-tight">All-Time</p>
                      <p className="hidden lg:block text-[10px] text-text-muted">Career peak</p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-turf-bright mb-1">
                    Format
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {FORMATS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFormat(f)}
                        className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer chamfer-sm border ${
                          format === f ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <p className="hidden lg:block mt-1 text-[11px] text-text-muted">{FORMAT_META[format].description}</p>
                </div>

                <div>
                  <label className="block font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-cyan mb-1">
                    Difficulty
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer chamfer-sm border ${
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
                  <p className="hidden lg:block mt-1 text-[11px] text-text-muted">{DIFFICULTY_META[difficulty].description}</p>
                </div>
              </div>

              <div className="pt-2.5 lg:pt-3.5 border-t border-war-border grid grid-cols-1 sm:grid-cols-12 gap-2 lg:gap-3 items-center">
                <div className="sm:col-span-5">
                  <label htmlFor="stadium-select" className="block font-display text-[10px] font-bold uppercase tracking-widest text-gold mb-1">
                    Indian Cricket Stadium
                  </label>
                  <select
                    id="stadium-select"
                    value={stadiumId}
                    onChange={(e) => setStadiumId(e.target.value)}
                    className="w-full bg-war border border-war-border px-2.5 py-1.5 text-xs lg:text-sm text-text-primary chamfer-sm"
                  >
                    {INDIA_STADIUMS.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.city})</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-display text-[10px] font-bold uppercase tracking-widest text-cyan mb-1">
                    Match Mode
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {([
                      { id: 'FULL_MATCH', label: 'Full Match' },
                      { id: 'BATTING_ONLY', label: 'Batting Only' },
                    ] as const).map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPlayType(pm.id)}
                        className={`py-1.5 text-[10px] font-display font-bold uppercase chamfer-sm border ${
                          playType === pm.id ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-4 bg-war border border-war-border px-2.5 py-1.5 lg:p-2.5 chamfer-sm text-[10px] lg:text-xs">
                  <p className="font-display font-bold uppercase text-turf-bright">
                    Par {format}: {Math.round(previewCondition.parByFormat[format] * DIFFICULTY_META[difficulty].targetFactor)} runs
                  </p>
                  <p className="text-text-muted line-clamp-1">{previewCondition.summary}</p>
                </div>
              </div>
            </div>
          </>
        )}

        {/* === STAGE 2: ERA SQUAD SCROLLING REEL DRAFT === */}
        {stage === 'DRAFT' && activeConfig && (
          <div className="space-y-2 lg:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                {userTeamMeta.managerName} ({userTeamMeta.shortCode}) · {activeConfig.format} · {activeConfig.difficulty} · {activeConfig.scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
              </p>
              <button
                type="button"
                onClick={() => setStage('SETUP')}
                className="px-2.5 py-1 bg-war border border-war-border text-[10px] font-display uppercase text-text-muted chamfer-sm hover:border-gold"
              >
                Cancel
              </button>
            </div>
            <EraDraftPicker
              format={activeConfig.format}
              scoreBasis={activeConfig.scoreBasis}
              squadSize={squadSize}
              overseasCap={overseasCap}
              pickedXI={pickedXI}
              enforceCreditCap={DEFAULT_ROOM_SETTINGS.enforceCreditCap}
              onPickPlayer={pickPlayer}
              onRemovePlayer={removePlayer}
              onOpenRecords={(p) => {
                setPopupPlayer(p)
                setPopupCanPick(true)
              }}
              onAutoFill={autoFillRemaining}
              onProceed={() => setStage('TACTICS')}
              proceedLabel={`Arrange ${pickedXI.length} & Simulate →`}
              teamName={userTeamMeta.name}
              managerName={userTeamMeta.managerName}
              stadiumName={activeConfig.condition.pitchName}
            />
          </div>
        )}

        {/* === STAGE 3: COMPACT ARRANGE YOUR PLAYING XI === */}
        {stage === 'TACTICS' && activeConfig && (
          <div className="space-y-2.5 lg:space-y-4">
            <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                  Arrange Order · {userTeamMeta.managerName} ({userTeamMeta.shortCode})
                </p>
                <h1 className="font-display text-lg sm:text-xl lg:text-2xl font-bold uppercase text-text-primary leading-tight">
                  Arrange Your Playing XI
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPickedXI(autoOrderPlayingXI(pickedXI, activeConfig.format))}
                  className="px-2.5 py-1.5 lg:px-3.5 lg:py-2 bg-war-elevated border border-war-border hover:border-turf text-[10px] lg:text-xs font-display font-bold uppercase cursor-pointer chamfer-sm"
                >
                  Auto-slot Best
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayingXIPdf({
                      teamName: userTeamMeta.name,
                      managerName: userTeamMeta.managerName,
                      format: activeConfig.format,
                      stadiumName: activeConfig.condition.pitchName,
                      squad: pickedXI,
                      intent,
                      bowlPlan,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 lg:px-3.5 lg:py-2 bg-war border border-gold text-gold hover:bg-turf-soft text-[10px] lg:text-xs font-display font-bold uppercase cursor-pointer chamfer-sm"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={runChaseSimulation}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 lg:px-5 lg:py-2 bg-turf hover:bg-turf-bright text-war font-display text-[11px] lg:text-xs font-bold uppercase cursor-pointer chamfer shadow-lg"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Simulate Match
                </button>
              </div>
            </div>

            {getXIWarnings(pickedXI, activeConfig.format).length > 0 && (
              <div className="bg-cherry-soft/80 border border-cherry/60 p-2.5 chamfer-sm space-y-0.5">
                {getXIWarnings(pickedXI, activeConfig.format).map((w) => (
                  <p key={w} className="text-[11px] flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-cherry shrink-0" />
                    {w}
                  </p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 lg:gap-4 items-start">
              <div className="sm:col-span-8 space-y-1">
                <p className="text-[10px] font-display uppercase tracking-wider text-gold">
                  Drag or arrows (#1–11 play · {activeConfig.format === 'IPL' ? '#12 Impact' : '#12–15 Subs'})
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
                      className={`war-panel chamfer-sm px-2 lg:px-3 py-1.5 lg:py-2 flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing transition-all ${
                        isBench ? 'opacity-80 border-dashed border-cyan/50' : ''
                      } ${isOver ? 'ring-2 ring-gold bg-turf-soft/40 scale-[1.01]' : ''} ${dragIdx === idx ? 'opacity-45' : ''}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="hidden lg:block h-3.5 w-3.5 text-text-muted shrink-0" aria-hidden="true" />
                        <span className={`px-1 h-6 min-w-6 flex items-center justify-center bg-war border font-display text-[10px] font-bold shrink-0 ${isBench ? 'border-cyan/60 text-cyan' : 'border-war-border text-gold'}`}>
                          {isBench ? (activeConfig.format === 'IPL' && idx === 11 ? 'IMP' : 'SUB') : `#${idx + 1}`}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setPopupPlayer(p)
                              setPopupCanPick(false)
                            }}
                            className="font-display text-xs lg:text-sm font-bold uppercase text-text-primary hover:text-turf-bright truncate block cursor-pointer leading-tight"
                          >
                            {p.name}
                          </button>
                          <p className="text-[9px] lg:text-[10px] text-text-muted truncate leading-tight">
                            {p.country} · {ROLE_LABELS[p.role]} · Best {formatPosShort(fit.range)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`px-1.5 py-0.5 text-[9px] font-display font-bold uppercase chamfer-sm ${fit.level === 'IDEAL' ? 'bg-turf text-war' : fit.level === 'FLEX' ? 'bg-gold/25 text-gold' : 'bg-cherry text-white'}`}>
                          {fit.level === 'OUT_OF_POS' ? 'Out' : fit.level}
                        </span>
                        <button type="button" onClick={() => moveSlot(idx, -1)} disabled={idx === 0} aria-label={`Move ${p.name} up`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 cursor-pointer chamfer-sm"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => moveSlot(idx, 1)} disabled={idx === pickedXI.length - 1} aria-label={`Move ${p.name} down`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 cursor-pointer chamfer-sm"><ArrowDown className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="sm:col-span-4 space-y-2.5">
                <div className="war-panel chamfer p-2.5 lg:p-4 space-y-2.5 lg:space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[10px] lg:text-xs uppercase text-text-muted">Position Fit</span>
                    <span className="font-display text-lg lg:text-2xl font-bold text-turf-bright tabular-nums">
                      {computeTeamPositionFitAvg(pickedXI, activeConfig.format)}/100
                    </span>
                  </div>
                  <div>
                    <label className="block font-display text-[10px] lg:text-xs font-bold uppercase text-text-muted mb-1">Batting Intent</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => (
                        <button key={i} type="button" onClick={() => setIntent(i)} className={`py-1.5 text-[9px] lg:text-[10px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${intent === i ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'}`}>{i}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block font-display text-[10px] lg:text-xs font-bold uppercase text-text-muted mb-1">Bowling Plan</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => (
                        <button key={b} type="button" onClick={() => setBowlPlan(b)} className={`py-1.5 text-[9px] lg:text-[10px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${bowlPlan === b ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'}`}>{b}</button>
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
            interactiveEnabled={true}
            nextLabel="View Result & 3D Mascots"
            matchLabel="Solo Match"
            onComplete={(finalMatch) => {
              if (finalMatch) setMatchResult(finalMatch)
              setStage('RESULT')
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
            <div className="space-y-2 lg:space-y-4">
              <div className="war-panel chamfer py-1.5 px-2.5 lg:p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                    Solo Tournament · Match {soloLiveIdx + 1} / {soloTournament.matches.length}
                  </p>
                  <p className="hidden lg:block text-xs text-text-muted">
                    Watch every match live at 4X / 8X / 16X, skip anytime in Solo, or click Next Match!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('SOLO_TOURNAMENT')}
                  className="px-2.5 py-1 lg:px-3.5 lg:py-1.5 bg-gold text-war font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm"
                >
                  Skip to Trophy →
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
                  interactiveEnabled={false}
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
                matches={completedSoFar}
                totalMatches={soloTournament.matches.length}
                highlightTeamNames={[userTeamMeta.name]}
                allTeamNames={soloTournament.standings.map((s) => s.teamName)}
              />
            </div>
          )
        })()}

        {/* === STAGE 3.6: SOLO 10-TEAM ROUND-ROBIN TOURNAMENT RESULTS === */}
        {stage === 'SOLO_TOURNAMENT' && soloTournament && (
          <div className="space-y-3 lg:space-y-5">
            <div className="war-panel chamfer p-3 lg:p-6 border-gold/60 text-center space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-gold text-war font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest chamfer-sm">
                <Trophy className="h-3.5 w-3.5" /> Solo Tournament · 10-Team Round-Robin (70 Matches)
              </span>
              <h1 className="font-display text-xl sm:text-3xl lg:text-5xl font-bold uppercase leading-tight">
                {soloTournament.champion.teamName}
              </h1>
              <p className="text-[11px] lg:text-sm text-turf-bright font-display uppercase">
                Champion: {soloTournament.champion.managerName} · {soloTournament.champion.points} pts ({soloTournament.champion.won}W – {soloTournament.champion.lost}L)
              </p>
              <div className="pt-2 flex justify-center gap-2">
                <button type="button" onClick={runChaseSimulation} className="px-3.5 py-1.5 bg-turf text-war font-display text-[11px] font-bold uppercase chamfer-sm">
                  Re-Run Tournament
                </button>
                <button type="button" onClick={() => setStage('SETUP')} className="px-3.5 py-1.5 bg-war-elevated border border-war-border text-[11px] font-display font-bold uppercase chamfer-sm">
                  New Game
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:gap-5">
              <Mascot3D
                name={soloTournament.champion.mascotName}
                teamName={`#1 Champion · ${soloTournament.champion.teamName}`}
                archetype={soloTournament.champion.mascotType}
                primaryColor={soloTournament.champion.primaryColor}
                secondaryColor="#1E1916"
                accentColor="#C82560"
                winEmote={soloTournament.champion.winEmote}
                loseEmote={soloTournament.champion.loseEmote}
                mood="DANCE"
                height={195}
                mobileHeight={140}
              />
              {(() => {
                const last = soloTournament.standings[soloTournament.standings.length - 1]
                return (
                  <Mascot3D
                    name={last.mascotName}
                    teamName={`#10 · ${last.teamName}`}
                    archetype={last.mascotType}
                    primaryColor={last.primaryColor}
                    secondaryColor="#1E1916"
                    accentColor="#C82560"
                    winEmote={last.winEmote}
                    loseEmote={last.loseEmote}
                    mood="CRY"
                    height={195}
                    mobileHeight={140}
                  />
                )
              })()}
            </div>

            <div className="war-panel chamfer p-2.5 lg:p-4 overflow-x-auto">
              <h2 className="font-display text-sm lg:text-lg font-bold uppercase mb-2">Solo Round-Robin Standings</h2>
              <table className="w-full text-[11px] lg:text-xs">
                <thead>
                  <tr className="border-b border-war-border text-text-muted font-display uppercase text-[10px]">
                    <th className="py-1.5 pr-2 text-left">Pos</th>
                    <th className="py-1.5 pr-3 text-left">Team</th>
                    <th className="py-1.5 px-1.5 text-center">P</th>
                    <th className="py-1.5 px-1.5 text-center">W</th>
                    <th className="py-1.5 px-1.5 text-center">L</th>
                    <th className="py-1.5 px-1.5 text-center">Pts</th>
                    <th className="py-1.5 pl-1.5 text-right">{soloTournament.config.format === 'TEST' ? 'Quotient' : 'NRR'}</th>
                  </tr>
                </thead>
                <tbody>
                  {soloTournament.standings.map((r, i) => (
                    <tr key={r.teamId} className={`border-b border-war-border/60 last:border-0 ${r.isHuman ? 'bg-gold/22 ring-1 ring-inset ring-gold' : i === 0 ? 'bg-war-elevated/80' : ''}`}>
                      <td className="py-1.5 pr-2 font-display font-bold">{i === 0 ? '🏆 1' : i + 1}</td>
                      <td className="py-1.5 pr-3 font-display font-bold">
                        {r.teamName}{' '}
                        {r.isHuman && <span className="ml-1 px-1 py-0.5 bg-gold text-war text-[8px] uppercase rounded">You</span>}
                        <span className="ml-1 text-[9px] text-text-muted font-normal">({r.isHuman ? r.managerName : 'AI'})</span>
                      </td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums">{r.played}</td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums text-turf-bright">{r.won}</td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums text-cherry">{r.lost}</td>
                      <td className="py-1.5 px-1.5 text-center font-display font-bold text-gold tabular-nums">{r.points}</td>
                      <td className="py-1.5 pl-1.5 text-right font-display font-bold tabular-nums">{r.nrrOrQuotient.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <StatsCorner
              matches={soloTournament.matches}
              totalMatches={soloTournament.matches.length}
              highlightTeamNames={[userTeamMeta.name]}
              allTeamNames={soloTournament.standings.map((s) => s.teamName)}
            />
          </div>
        )}

        {/* === STAGE 4: RESULT + MASCOTS + ANALYST & WHAT-IF LAB === */}
        {stage === 'RESULT' && matchResult && report && activeConfig && opponentTeam && (
          <div className="space-y-3 lg:space-y-5">
            <div className="war-panel chamfer p-3 lg:p-6 text-center space-y-1.5">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest chamfer-sm ${userWon ? 'bg-turf text-war' : isDrawOrTie ? 'bg-gold text-war' : 'bg-cherry text-white'}`}>
                <Trophy className="h-3.5 w-3.5" />
                {userWon ? `${userTeamMeta.managerName} Wins!` : isDrawOrTie ? 'Draw / Tie' : 'AI Wins'}
              </span>
              <h1 className="font-display text-xl sm:text-3xl lg:text-5xl font-bold uppercase leading-tight">{matchResult.marginText}</h1>
              <p className="text-[11px] lg:text-xs text-text-muted">
                PoM: <strong className="text-gold">{matchResult.playerOfMatch}</strong> · {activeConfig.condition.pitchName} ({activeConfig.condition.weatherName})
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={runChaseSimulation} className="inline-flex items-center gap-1 px-3 py-1.5 bg-turf text-war font-display text-[11px] font-bold uppercase cursor-pointer chamfer-sm">
                  <RotateCcw className="h-3.5 w-3.5" /> Replay
                </button>
                <button type="button" onClick={() => setStage('TACTICS')} className="px-3 py-1.5 bg-war-elevated border border-war-border text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm">
                  Rearrange Order
                </button>
                <button type="button" onClick={() => setStage('SETUP')} className="px-3 py-1.5 bg-war border border-war-border text-[11px] font-display font-bold uppercase text-text-muted cursor-pointer chamfer-sm">
                  New Game
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:gap-5">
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
                height={200}
                mobileHeight={140}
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
                height={200}
                mobileHeight={140}
              />
            </div>

            <WinProbChart series={matchResult.winProbSeries} teamBName={userTeamMeta.name} />
            <MatchScorecard match={matchResult} />

            <section className="war-panel chamfer p-3 lg:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-war-border">
                <div>
                  <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5" /> Match Grade &amp; Lineup Insights
                  </p>
                  <h2 className="font-display text-base lg:text-xl font-bold uppercase mt-0.5">{report.headline}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-center bg-war border border-gold px-3.5 py-1.5 chamfer-sm">
                    <p className="font-display text-xl lg:text-2xl font-bold text-gold leading-none">{report.grade}</p>
                    <p className="text-[9px] uppercase text-text-muted">Grade</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnalystOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 lg:px-4 lg:py-2.5 bg-gold hover:bg-gold-bright text-war font-display text-xs font-bold uppercase tracking-wider chamfer-sm shadow-lg"
                  >
                    <Cpu className="h-3.5 w-3.5" /> Analyst Lab
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 lg:gap-4 text-[11px] lg:text-xs">
                <div className="bg-war border border-war-border p-2.5 lg:p-3.5 chamfer-sm">
                  <p className="font-display font-bold uppercase text-gold mb-1">Strengths</p>
                  <ul className="space-y-1">{report.strengths.map((s) => <li key={s}>• {s}</li>)}</ul>
                </div>
                <div className="bg-war border border-war-border p-2.5 lg:p-3.5 chamfer-sm">
                  <p className="font-display font-bold uppercase text-text-primary mb-1">Changes Needed</p>
                  <ul className="space-y-1">{report.leaks.map((l) => <li key={l}>• {l}</li>)}</ul>
                </div>
                <div className="bg-war border border-war-border p-2.5 lg:p-3.5 chamfer-sm">
                  <p className="font-display font-bold uppercase text-gold mb-1">Turning Points</p>
                  <ul className="space-y-1">
                    {report.turningPoints.map((tp, i) => (
                      <li key={i}><strong className="text-gold">{tp.label} ({tp.swing >= 0 ? `+${tp.swing}` : tp.swing}%)</strong> — {tp.detail}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <AnalystLabModal
              open={analystOpen}
              onClose={() => setAnalystOpen(false)}
              userTeam={{ meta: userTeamMeta, xi: pickedXI.slice(0, 11), intent, bowlPlan }}
              match={matchResult}
              config={activeConfig}
              report={report}
            />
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
