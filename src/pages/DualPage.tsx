import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Copy, Check, Users, Play, Trophy, Cpu, RotateCcw, ArrowUp, ArrowDown, GripVertical, Link2, Download, Share2, Wifi,
} from 'lucide-react'
import {
  ALL_IPL_TEAMS,
  buildConditionFromStadium,
  DIFFICULTY_META,
  FORMAT_META,
  INDIA_STADIUMS,
} from '../data/indiaConditions'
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
  RoomGameSettings,
  RoomTeamMeta,
  ScoreBasis,
  TeamSetup,
} from '../data/types'
import {
  autoOrderPlayingXI,
  buildAiPlayingXI,
} from '../engine/draftEngine'
import { evaluateSlotFit, formatPosShort } from '../engine/positions'
import { generateRoomCode } from '../engine/rng'
import { simulateMatch } from '../engine/simEngine'
import { buildAnalystReport } from '../engine/analystEngine'
import { EraDraftPicker } from '../components/EraDraftPicker'
import { DEFAULT_ROOM_SETTINGS, RoomGameSettingsPanel } from '../components/RoomGameSettingsPanel'
import { LiveScoreboardSim } from '../components/LiveScoreboardSim'
import { MatchScorecard } from '../components/MatchScorecard'
import { WinProbChart } from '../components/WinProbChart'
import { Mascot3D } from '../components/Mascot3D'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import { AnalystLabModal } from '../components/AnalystLabModal'
import { downloadPlayingXIPdf } from '../utils/exportPlayingXIPdf'
import { CelebrationBurst } from '../components/CelebrationBurst'
import { copyTextSafe, createRoomSync, type RoomSyncHandle, type SyncStatus } from '../utils/roomSync'

type DualStage = 'LOBBY' | 'DRAFT_P1' | 'DRAFT_P2' | 'ORDER' | 'SIMULATING' | 'RESULT'

const FORMATS: GameFormat[] = ['T20', 'ODI', 'TEST', 'IPL']

export function DualPage() {
  const [params, setParams] = useSearchParams()
  const isJoining = params.get('join') === '1'
  const [roomCode] = useState(() => (params.get('code') || generateRoomCode()).toUpperCase())
  const [copied, setCopied] = useState(false)
  const [passAndPlay, setPassAndPlay] = useState(true)

  // Strictly 2 players only!
  const [p1Name, setP1Name] = useState(params.get('host') || 'Player 1')
  const [p2Name, setP2Name] = useState(isJoining ? 'Player 2' : '')
  const [partnerConnected, setPartnerConnected] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting')
  const [resultBurst, setResultBurst] = useState(0)
  const syncRef = useRef<RoomSyncHandle | null>(null)
  const [p1TeamId, setP1TeamId] = useState('csk')
  const [p2TeamId, setP2TeamId] = useState('mi')

  // Pre-match settings (Full Match ONLY!)
  const [format, setFormat] = useState<GameFormat>(
    FORMATS.includes((params.get('format') as GameFormat) ?? 'IPL') ? ((params.get('format') as GameFormat) || 'IPL') : 'IPL',
  )
  const [scoreBasis, setScoreBasis] = useState<ScoreBasis>(
    params.get('basis') === 'ALL_TIME' ? 'ALL_TIME' : 'CURRENT_FORM',
  )
  const [difficulty] = useState<Difficulty>('MEDIUM')
  const [stadiumId, setStadiumId] = useState(INDIA_STADIUMS[0].id)
  const [settings, setSettings] = useState<RoomGameSettings>({
    ...DEFAULT_ROOM_SETTINGS,
    draftStyle: 'ERA_SQUAD',
    intentFrequency: 'EVERY_5',
  })

  const [stage, setStage] = useState<DualStage>('LOBBY')
  const [p1XI, setP1XI] = useState<Player[]>([])
  const [p2XI, setP2XI] = useState<Player[]>([])
  const [p1Intent, setP1Intent] = useState<BattingIntent>('BALANCED')
  const [p1BowlPlan, setP1BowlPlan] = useState<BowlingPlan>('BALANCED')
  const [p2Intent, setP2Intent] = useState<BattingIntent>('BALANCED')
  const [p2BowlPlan, setP2BowlPlan] = useState<BowlingPlan>('BALANCED')
  const [orderTab, setOrderTab] = useState<1 | 2>(1)
  const [dragIdx, setDragIdx] = useState<number | null>(null)

  const [matchResult, setMatchResult] = useState<MatchSimulationResult | null>(null)
  const [report, setReport] = useState<AnalystReport | null>(null)
  const [analystOpen, setAnalystOpen] = useState(false)
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)
  const [popupPickTarget, setPopupPickTarget] = useState<1 | 2 | null>(null)
  const [tacticLog, setTacticLog] = useState<string[]>([])

  const condition = useMemo(() => buildConditionFromStadium(stadiumId), [stadiumId])
  const squadSize = FORMAT_META[format].squadSize
  const overseasCap = FORMAT_META[format].overseasCap

  const p1Base = useMemo(() => ALL_IPL_TEAMS.find((t) => t.id === p1TeamId) ?? ALL_IPL_TEAMS[0], [p1TeamId])
  const p2Base = useMemo(() => ALL_IPL_TEAMS.find((t) => t.id === p2TeamId) ?? ALL_IPL_TEAMS[1], [p2TeamId])

  const p1Meta: RoomTeamMeta = useMemo(
    () => ({
      ...p1Base,
      id: 'dual-p1',
      name: format === 'IPL' ? p1Base.name : `${p1Name.trim() || 'Player 1'} XI`,
      shortCode: format === 'IPL' ? p1Base.shortCode : (p1Name.trim() || 'P1').slice(0, 3).toUpperCase(),
      managerName: p1Name.trim() || 'Player 1',
      isHuman: true,
    }),
    [p1Base, p1Name, format],
  )

  const p2Meta: RoomTeamMeta = useMemo(
    () => ({
      ...p2Base,
      id: 'dual-p2',
      name: format === 'IPL' ? p2Base.name : `${p2Name.trim() || 'Player 2'} XI`,
      shortCode: format === 'IPL' ? p2Base.shortCode : (p2Name.trim() || 'P2').slice(0, 3).toUpperCase(),
      managerName: p2Name.trim() || 'Player 2',
      isHuman: true,
    }),
    [p2Base, p2Name, format],
  )

  const dualRef = useRef({ p1Name, p2Name, p1TeamId, p2TeamId, format, scoreBasis, stadiumId, settings })
  dualRef.current = { p1Name, p2Name, p1TeamId, p2TeamId, format, scoreBasis, stadiumId, settings }

  // Cross-device WebRTC (PeerJS) + BroadcastChannel sync (strictly 1 partner allowed!)
  useEffect(() => {
    const handle = createRoomSync({
      namespace: 'dual',
      roomCode,
      isHost: !isJoining,
      onStatus: setSyncStatus,
      onMessage: (msg) => {
        const cur = dualRef.current
        if (msg.type === '__SYNC_READY__') {
          if (isJoining) {
            handle.send({ type: 'PARTNER_JOIN', name: cur.p2Name.trim() || 'Partner' })
          }
          return
        }
        if (msg.type === 'PARTNER_JOIN' && !isJoining) {
          setPartnerConnected(true)
          const gName = String(msg.name || 'Partner')
          setP2Name((existing) => existing || gName)
          setPassAndPlay(false)
          handle.send({
            type: 'HOST_ACK',
            hostName: cur.p1Name,
            p1TeamId: cur.p1TeamId,
            p2TeamId: cur.p2TeamId,
            format: cur.format,
            scoreBasis: cur.scoreBasis,
            stadiumId: cur.stadiumId,
            settings: cur.settings,
          })
        } else if (msg.type === 'HOST_ACK' && isJoining) {
          setPartnerConnected(true)
          if (typeof msg.hostName === 'string') setP1Name(msg.hostName || 'Host')
          if (typeof msg.p1TeamId === 'string') setP1TeamId(msg.p1TeamId)
          if (typeof msg.p2TeamId === 'string') setP2TeamId(msg.p2TeamId)
          if (typeof msg.format === 'string') setFormat(msg.format as GameFormat)
          if (typeof msg.scoreBasis === 'string') setScoreBasis(msg.scoreBasis as ScoreBasis)
          if (typeof msg.stadiumId === 'string') setStadiumId(msg.stadiumId)
          if (msg.settings && typeof msg.settings === 'object') setSettings(msg.settings as RoomGameSettings)
        } else if (msg.type === 'SETTINGS_SYNC' && isJoining) {
          if (typeof msg.format === 'string') setFormat(msg.format as GameFormat)
          if (typeof msg.scoreBasis === 'string') setScoreBasis(msg.scoreBasis as ScoreBasis)
          if (typeof msg.stadiumId === 'string') setStadiumId(msg.stadiumId)
          if (typeof msg.p1TeamId === 'string') setP1TeamId(msg.p1TeamId)
          if (typeof msg.p2TeamId === 'string') setP2TeamId(msg.p2TeamId)
          if (msg.settings && typeof msg.settings === 'object') setSettings(msg.settings as RoomGameSettings)
        }
      },
    })
    syncRef.current = handle
    return () => {
      handle.destroy()
      syncRef.current = null
    }
  }, [roomCode, isJoining])

  // Broadcast updated settings from Host to Partner
  useEffect(() => {
    if (isJoining) return
    syncRef.current?.send({
      type: 'SETTINGS_SYNC',
      format,
      scoreBasis,
      stadiumId,
      p1TeamId,
      p2TeamId,
      settings,
    })
  }, [isJoining, format, scoreBasis, stadiumId, p1TeamId, p2TeamId, settings])

  useEffect(() => {
    if (stage === 'RESULT') setResultBurst((k) => k + 1)
  }, [stage])

  const inviteUrl = useMemo(() => {
    const base = `${window.location.origin}/dual`
    return `${base}?code=${roomCode}&join=1&format=${format}&basis=${scoreBasis}&host=${encodeURIComponent(p1Name.trim() || 'Player 1')}`
  }, [roomCode, format, scoreBasis, p1Name])

  async function copyInviteLink() {
    await copyTextSafe(inviteUrl)
    setCopied(true)
    setParams({ code: roomCode, format, basis: scoreBasis }, { replace: true })
    window.setTimeout(() => setCopied(false), 1800)
  }

  async function shareInviteLink() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Chase It 1v1 Dual (${roomCode})`,
          text: `Challenge me in a ${format} Full Match on Chase It!`,
          url: inviteUrl,
        })
        return
      } catch {
        // Fallback to copy
      }
    }
    await copyInviteLink()
  }

  const p1Ids = useMemo(() => new Set(p1XI.map((p) => p.id)), [p1XI])
  const p2Ids = useMemo(() => new Set(p2XI.map((p) => p.id)), [p2XI])
  const activePlayerNum: 1 | 2 = stage === 'DRAFT_P2' ? 2 : 1
  const activeXI = activePlayerNum === 1 ? p1XI : p2XI
  const activeExcluded = activePlayerNum === 2 ? p1Ids : undefined

  function pickFor(playerNum: 1 | 2, p: Player) {
    if (playerNum === 1) {
      if (p1XI.length >= squadSize || p1Ids.has(p.id)) return
      setP1XI((prev) => [...prev, p])
    } else {
      if (p2XI.length >= squadSize || p2Ids.has(p.id) || p1Ids.has(p.id)) return
      setP2XI((prev) => [...prev, p])
    }
  }

  function removeFor(playerNum: 1 | 2, id: string) {
    if (playerNum === 1) setP1XI((prev) => prev.filter((p) => p.id !== id))
    else setP2XI((prev) => prev.filter((p) => p.id !== id))
  }

  function autoFillFor(playerNum: 1 | 2) {
    const exclude = playerNum === 2 ? p1Ids : undefined
    const ai = buildAiPlayingXI(scoreBasis, format, difficulty, condition, `${roomCode}-af-${playerNum}`, exclude)
    const setter = playerNum === 1 ? setP1XI : setP2XI
    setter((prev) => {
      const next = [...prev]
      for (const pl of ai) {
        if (next.length >= squadSize) break
        if (next.some((x) => x.id === pl.id)) continue
        if (exclude?.has(pl.id)) continue
        if (overseasCap !== null && pl.isOverseas && next.filter((x) => x.isOverseas).length >= overseasCap) continue
        next.push(pl)
      }
      return next
    })
  }

  function swapOrder(playerNum: 1 | 2, from: number, to: number) {
    const setter = playerNum === 1 ? setP1XI : setP2XI
    setter((prev) => {
      if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev
      const copy = [...prev]
      ;[copy[from], copy[to]] = [copy[to], copy[from]]
      return copy
    })
  }

  function startFullMatch() {
    const cfg: GameConfig = {
      mode: 'ROOM',
      format,
      difficulty,
      scoreBasis,
      condition,
      roomCode,
      settings,
    }
    const teamA: TeamSetup = { meta: p1Meta, xi: p1XI.slice(0, 11), intent: p1Intent, bowlPlan: p1BowlPlan }
    const teamB: TeamSetup = { meta: p2Meta, xi: p2XI.slice(0, 11), intent: p2Intent, bowlPlan: p2BowlPlan }
    // FULL MATCH ONLY — fixedTarget is strictly undefined!
    const sim = simulateMatch(teamA, teamB, cfg, `${roomCode}-dual-${Date.now().toString(36)}`, true)
    setMatchResult(sim)
    setReport(buildAnalystReport(teamB, teamA, sim, cfg))
    setTacticLog([])
    setStage('SIMULATING')
  }

  const activeConfig: GameConfig = {
    mode: 'ROOM',
    format,
    difficulty,
    scoreBasis,
    condition,
    roomCode,
    settings,
  }

  const p1Won = matchResult?.winnerId === p1Meta.id
  const isDraw = matchResult?.winnerId === 'DRAW' || matchResult?.winnerId === 'TIE'
  const p1Mood: MascotMood = !matchResult ? 'IDLE' : isDraw ? 'DRAW' : p1Won ? 'DANCE' : 'CRY'
  const p2Mood: MascotMood = !matchResult ? 'IDLE' : isDraw ? 'DRAW' : p1Won ? 'CRY' : 'DANCE'

  const isMatchView = stage === 'SIMULATING'
  return (
    <main
      id="main"
      className={
        isMatchView
          ? 'min-h-dvh bg-transparent py-1 lg:py-3 px-1.5 sm:px-3 lg:px-4'
          : 'min-h-dvh bg-transparent py-2 lg:py-6 px-2 sm:px-4 lg:px-6'
      }
    >
      <div className={`mx-auto max-w-7xl ${isMatchView ? 'space-y-1.5 lg:space-y-3' : 'space-y-2.5 lg:space-y-5'}`}>
        {/* === LOBBY (STRICTLY 2 PLAYERS · INVITE LINK · FULL MATCH ONLY) === */}
        {stage === 'LOBBY' && (
          <div className="space-y-2 lg:space-y-3.5">
            <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2 lg:gap-3">
              <div className="min-w-0">
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Dual Mode · 2 Players · Full Match
                </p>
                <h1 className="font-display text-lg sm:text-xl lg:text-3xl font-extrabold uppercase text-text-primary leading-tight">
                  Head-to-Head Invite Room
                </h1>
                <p className="hidden lg:block text-xs text-text-muted mt-0.5">
                  Share the invite link with 1 partner (or toggle Pass &amp; Play on the same device). Batting-only is disabled in Dual Mode.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-display text-[9px] lg:text-[10px] font-bold uppercase border ${syncStatus === 'connected' ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                  <Wifi className="h-3 w-3" /> {syncStatus === 'connected' ? 'Live' : syncStatus === 'connecting' ? 'Connecting…' : 'Local'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-war border border-gold font-display text-[10px] lg:text-xs font-bold uppercase text-gold">
                  {roomCode}
                </span>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="ci-cta-glow inline-flex items-center gap-1 px-2.5 py-1.5 lg:px-3.5 lg:py-2 rounded-lg bg-gold text-white font-display text-[10px] lg:text-xs font-bold uppercase hover:bg-gold-bright"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                  {copied ? 'Copied!' : 'Copy Link'}
                </button>
                <button
                  type="button"
                  onClick={shareInviteLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 lg:px-3 lg:py-2 rounded-lg bg-war-elevated border border-gold text-gold font-display text-[10px] lg:text-xs font-bold uppercase"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
              </div>
            </div>

            {/* Slim Invite URL & Partner Status */}
            <div className="war-panel chamfer-sm py-1.5 px-2.5 lg:p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1 min-w-[180px] flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5 text-gold shrink-0" />
                <input
                  readOnly
                  value={inviteUrl}
                  aria-label="Partner invite link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-war border border-war-border px-2.5 py-1 text-[10px] lg:text-xs text-text-primary font-mono rounded"
                />
                <button
                  type="button"
                  onClick={copyInviteLink}
                  aria-label="Copy link"
                  className="p-1.5 bg-war-elevated border border-war-border rounded hover:border-gold shrink-0"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className={`px-2.5 py-1 rounded-full font-display text-[10px] font-bold uppercase border ${partnerConnected || passAndPlay ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                  {partnerConnected ? '2/2 Live' : passAndPlay ? '2/2 Pass & Play' : '1/2 Waiting'}
                </span>
                <button
                  type="button"
                  onClick={() => setPassAndPlay((v) => !v)}
                  className="px-2.5 py-1 rounded-full bg-war-elevated border border-war-border font-display text-[10px] font-bold uppercase hover:border-gold"
                >
                  {passAndPlay ? 'Same Device ON' : 'Pass & Play'}
                </button>
              </div>
            </div>

            {/* Compact Horizontal 2-Column Player Seats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:gap-3.5">
              {([
                { num: 1, title: 'Player 1 (Host)', name: p1Name, setName: setP1Name, teamId: p1TeamId, setTeamId: setP1TeamId },
                { num: 2, title: 'Player 2 (Partner)', name: p2Name, setName: setP2Name, teamId: p2TeamId, setTeamId: setP2TeamId },
              ] as const).map((seat) => (
                <div key={seat.num} className="war-panel chamfer p-2.5 lg:p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold shrink-0">
                      {seat.title}
                    </p>
                    <input
                      type="text"
                      value={seat.name}
                      onChange={(e) => seat.setName(e.target.value)}
                      placeholder={seat.num === 1 ? 'Host name…' : 'Partner name…'}
                      className="flex-1 min-w-0 bg-war border border-war-border px-2.5 py-1 lg:py-2 text-xs lg:text-sm text-text-primary rounded-md"
                    />
                  </div>
                  {format === 'IPL' && (
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap">
                      {ALL_IPL_TEAMS.slice(0, 10).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => seat.setTeamId(t.id)}
                          className={`shrink-0 px-2 py-0.5 lg:py-1 rounded text-[9px] lg:text-[10px] font-display font-bold uppercase text-white border ${
                            seat.teamId === t.id ? 'ring-2 ring-gold scale-105 border-gold' : 'opacity-75 hover:opacity-100 border-transparent'
                          }`}
                          style={{ backgroundColor: t.primaryColor }}
                        >
                          {t.shortCode}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Compact Settings Row (Format, Score Basis, Stadium) */}
            <div className="war-panel chamfer p-2.5 lg:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2 lg:gap-3.5 items-end">
              <div className="space-y-1">
                <p className="font-display text-[10px] font-bold uppercase text-gold">Format</p>
                <div className="grid grid-cols-4 gap-1">
                  {FORMATS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border ${
                        format === f ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <p className="font-display text-[10px] font-bold uppercase text-gold">Score Basis</p>
                <div className="grid grid-cols-2 gap-1">
                  {(['CURRENT_FORM', 'ALL_TIME'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setScoreBasis(b)}
                      className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border ${
                        scoreBasis === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border'
                      }`}
                    >
                      {b === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <p className="font-display text-[10px] font-bold uppercase text-gold">Stadium (Full Match)</p>
                <select
                  value={stadiumId}
                  onChange={(e) => setStadiumId(e.target.value)}
                  className="w-full bg-war border border-war-border px-2.5 py-1.5 text-xs lg:text-sm text-text-primary chamfer-sm"
                >
                  {INDIA_STADIUMS.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.city})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Game Settings Panel */}
            <RoomGameSettingsPanel
              settings={settings}
              format={format}
              disabled={isJoining}
              onChange={setSettings}
            />

            <div className="flex flex-wrap justify-between items-center gap-2">
              <p className="text-[11px] lg:text-xs text-text-muted">
                {DIFFICULTY_META[difficulty].description} · Unique squads (no duplicates).
              </p>
              <button
                type="button"
                onClick={() => {
                  setP1XI([])
                  setP2XI([])
                  setStage('DRAFT_P1')
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-5 py-2.5 lg:px-7 lg:py-3 font-display text-xs lg:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg hover:bg-gold-bright"
              >
                <Play className="h-3.5 w-3.5 lg:h-4 lg:w-4 fill-current" /> Start Dual Draft
              </button>
            </div>
          </div>
        )}

        {/* === DRAFT STAGES (P1 -> P2) USING EraDraftPicker === */}
        {(stage === 'DRAFT_P1' || stage === 'DRAFT_P2') && (
          <div className="space-y-2 lg:space-y-3">
            <div className="war-panel chamfer-sm py-1.5 px-2.5 lg:p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                  Dual Draft · {stage === 'DRAFT_P1' ? `${p1Meta.managerName} Picking` : `${p2Meta.managerName} Picking`}
                </p>
                <p className="text-[10px] lg:text-xs text-text-muted">
                  {format} · Full Match · {scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'} · Intent: {settings.intentFrequency.replace('_', ' ')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {stage === 'DRAFT_P1' && p1XI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStage('DRAFT_P2')
                    }}
                    className="rounded-md bg-gold px-3 py-1 font-display text-[10px] lg:text-xs font-bold uppercase text-white"
                  >
                    Hand Over to {p2Meta.managerName} →
                  </button>
                )}
                {stage === 'DRAFT_P2' && p2XI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => setStage('ORDER')}
                    className="rounded-md bg-gold px-3 py-1 font-display text-[10px] lg:text-xs font-bold uppercase text-white"
                  >
                    Arrange Both XIs →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStage('LOBBY')}
                  className="rounded-md border border-war-border bg-war px-2.5 py-1 font-display text-[10px] lg:text-xs font-bold uppercase text-text-muted"
                >
                  Lobby
                </button>
              </div>
            </div>

            <EraDraftPicker
              format={format}
              scoreBasis={scoreBasis}
              squadSize={squadSize}
              overseasCap={overseasCap}
              pickedXI={activeXI}
              enforceCreditCap={settings.enforceCreditCap}
              excludedIds={activeExcluded}
              onPickPlayer={(p) => pickFor(activePlayerNum, p)}
              onRemovePlayer={(id) => removeFor(activePlayerNum, id)}
              onOpenRecords={(p) => {
                setPopupPlayer(p)
                setPopupPickTarget(activePlayerNum)
              }}
              onAutoFill={() => autoFillFor(activePlayerNum)}
              onProceed={() => {
                if (stage === 'DRAFT_P1') setStage('DRAFT_P2')
                else setStage('ORDER')
              }}
              proceedLabel={stage === 'DRAFT_P1' ? `Next: ${p2Meta.managerName} →` : 'Arrange Both XIs →'}
              initialEraId={stage === 'DRAFT_P1' ? 'ind-2025' : 'aus-2023'}
              teamName={activePlayerNum === 1 ? p1Meta.name : p2Meta.name}
              managerName={activePlayerNum === 1 ? p1Meta.managerName : p2Meta.managerName}
              stadiumName={condition.pitchName}
            />
          </div>
        )}

        {/* === COMPACT SIDE-BY-SIDE ORDER STAGE === */}
        {stage === 'ORDER' && (
          <div className="space-y-2 lg:space-y-3.5">
            <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">Final Lineup Check</p>
                <h2 className="font-display text-lg sm:text-xl lg:text-2xl font-extrabold uppercase text-text-primary leading-tight">
                  Order Both XIs &amp; Start Full Match
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayingXIPdf({
                      teamName: orderTab === 1 ? p1Meta.name : p2Meta.name,
                      managerName: orderTab === 1 ? p1Meta.managerName : p2Meta.managerName,
                      format,
                      stadiumName: condition.pitchName,
                      squad: orderTab === 1 ? p1XI : p2XI,
                      intent: orderTab === 1 ? p1Intent : p2Intent,
                      bowlPlan: orderTab === 1 ? p1BowlPlan : p2BowlPlan,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-gold bg-war px-2.5 py-1.5 lg:px-3.5 lg:py-2 font-display text-[10px] lg:text-xs font-bold uppercase text-gold hover:bg-turf-soft"
                >
                  <Download className="h-3.5 w-3.5" /> {orderTab === 1 ? p1Meta.shortCode : p2Meta.shortCode} PDF
                </button>
                <button
                  type="button"
                  onClick={startFullMatch}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-4 py-1.5 lg:px-5 lg:py-2 font-display text-[11px] lg:text-sm font-extrabold uppercase text-white shadow-lg hover:bg-gold-bright"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Start Full Match
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {([1, 2] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setOrderTab(n)}
                  className={`px-3 py-1 rounded-md font-display text-[10px] lg:text-xs font-bold uppercase border ${
                    orderTab === n ? 'bg-text-primary text-war border-text-primary' : 'bg-war border-war-border text-text-primary'
                  }`}
                >
                  {n === 1 ? p1Meta.name : p2Meta.name} ({n === 1 ? p1XI.length : p2XI.length})
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (orderTab === 1) setP1XI((prev) => autoOrderPlayingXI(prev, format))
                  else setP2XI((prev) => autoOrderPlayingXI(prev, format))
                }}
                className="ml-auto px-3 py-1 rounded-md border border-gold text-gold font-display text-[10px] lg:text-xs font-bold uppercase hover:bg-turf-soft"
              >
                Auto-slot Best
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 lg:gap-4 items-start">
              <div className="sm:col-span-8 space-y-1">
                {(orderTab === 1 ? p1XI : p2XI).map((p, idx) => {
                  const fit = evaluateSlotFit(p, Math.min(11, idx + 1), format)
                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null) swapOrder(orderTab, dragIdx, idx)
                        setDragIdx(null)
                      }}
                      className="war-panel chamfer-sm px-2 lg:px-3 py-1.5 lg:py-2 flex items-center justify-between gap-1.5 cursor-grab"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="hidden lg:block h-3.5 w-3.5 text-text-muted shrink-0" />
                        <span className="font-display text-[10px] lg:text-xs font-bold text-gold w-6 shrink-0">#{idx + 1}</span>
                        <div className="min-w-0">
                          <p className="font-display text-xs lg:text-sm font-bold uppercase text-text-primary truncate leading-tight">{p.name}</p>
                          <p className="text-[9px] lg:text-[10px] text-text-muted truncate leading-tight">{p.country} · {p.role} · Best {formatPosShort(fit.range)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => swapOrder(orderTab, idx, idx - 1)} disabled={idx === 0} aria-label={`Move ${p.name} up`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 rounded"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => swapOrder(orderTab, idx, idx + 1)} disabled={idx >= (orderTab === 1 ? p1XI : p2XI).length - 1} aria-label={`Move ${p.name} down`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 rounded"><ArrowDown className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="sm:col-span-4 war-panel chamfer p-2.5 lg:p-4 space-y-2.5 lg:space-y-3.5">
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase text-gold">
                  Tactics ({orderTab === 1 ? p1Meta.managerName : p2Meta.managerName})
                </p>
                <div className="space-y-1">
                  <p className="text-[9px] lg:text-[10px] font-display uppercase text-text-muted">Batting Intent</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => {
                      const cur = orderTab === 1 ? p1Intent : p2Intent
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => (orderTab === 1 ? setP1Intent(i) : setP2Intent(i))}
                          className={`py-1.5 text-[9px] lg:text-[10px] font-display font-bold uppercase rounded border ${cur === i ? 'bg-gold text-white border-gold' : 'bg-war border-war-border'}`}
                        >
                          {i}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] lg:text-[10px] font-display uppercase text-text-muted">Bowling Plan</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => {
                      const cur = orderTab === 1 ? p1BowlPlan : p2BowlPlan
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => (orderTab === 1 ? setP1BowlPlan(b) : setP2BowlPlan(b))}
                          className={`py-1.5 text-[9px] lg:text-[10px] font-display font-bold uppercase rounded border ${cur === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war border-war-border'}`}
                        >
                          {b}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p className="text-[10px] text-text-muted leading-snug">
                  Checkpoints: <strong className="text-text-primary">{settings.intentFrequency === 'ONCE' ? 'Once' : settings.intentFrequency === 'EVERY_5' ? 'Every 5 ov' : 'Every 10 ov'}</strong>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* === LIVE FULL MATCH SIMULATION (MINIMAL PADDING FOR RC COCKPIT) === */}
        {stage === 'SIMULATING' && matchResult && (
          <div className="space-y-1.5 lg:space-y-2.5">
            <LiveScoreboardSim
              match={matchResult}
              teamAShort={p1Meta.shortCode}
              teamBShort={p2Meta.shortCode}
              defaultSpeed={settings.defaultSpeed}
              canSkip={settings.allowSkipOwnMatch}
              showNextButton={true}
              interactiveEnabled={false}
              autoAdvance={settings.autoAdvance}
              nextLabel="View Dual Result & Mascots"
              matchLabel={`Dual · ${p1Meta.shortCode} vs ${p2Meta.shortCode}`}
              intentFrequency={settings.intentFrequency}
              initialIntent={p2Intent}
              initialBowlPlan={p1BowlPlan}
              onTacticChange={(ni, nb, ov) => {
                setTacticLog((prev) => [...prev, `Ov ${ov}: Intent → ${ni}, Bowling → ${nb}`])
              }}
              onComplete={(finalMatch) => {
                if (finalMatch) setMatchResult(finalMatch)
                setStage('RESULT')
              }}
            />
            {tacticLog.length > 0 && (
              <div className="war-panel chamfer-sm px-2.5 py-1.5 text-[10px] lg:text-xs flex flex-wrap gap-1.5">
                <span className="font-display font-bold uppercase text-gold">Tactics:</span>
                {tacticLog.map((t) => (
                  <span key={t} className="px-1.5 py-0.5 bg-war border border-war-border rounded">{t}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === RESULT + 3D MASCOTS + SCORECARD + ANALYST LAB === */}
        {stage === 'RESULT' && matchResult && report && (
          <div className="space-y-3 lg:space-y-5">
            <div className="relative war-panel chamfer p-3 lg:p-6 text-center space-y-1.5 overflow-hidden">
              <CelebrationBurst triggerKey={resultBurst} intensity="big" className="z-10" />
              <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-0.5 font-display text-[10px] lg:text-xs font-bold uppercase text-white">
                <Trophy className="h-3.5 w-3.5" /> Dual Mode Result
              </span>
              <h1 className="font-display text-xl sm:text-3xl lg:text-5xl font-extrabold uppercase text-text-primary leading-tight">
                {matchResult.marginText}
              </h1>
              <p className="text-[11px] lg:text-xs text-text-muted">PoM: <strong className="text-gold">{matchResult.playerOfMatch}</strong></p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={startFullMatch} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gold text-white font-display text-[11px] font-bold uppercase">
                  <RotateCcw className="h-3.5 w-3.5" /> Rematch
                </button>
                <button type="button" onClick={() => setAnalystOpen(true)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-text-primary text-war font-display text-[11px] font-bold uppercase">
                  <Cpu className="h-3.5 w-3.5" /> Analyst Lab
                </button>
                <button type="button" onClick={() => setStage('LOBBY')} className="px-3 py-1.5 rounded-lg border border-war-border bg-war font-display text-[11px] font-bold uppercase">
                  New Dual
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:gap-5">
              <Mascot3D
                name={p1Meta.mascotName}
                teamName={`${p1Meta.name} (${p1Meta.managerName})`}
                archetype={p1Meta.mascotType}
                primaryColor={p1Meta.primaryColor}
                secondaryColor={p1Meta.secondaryColor}
                accentColor={p1Meta.accentColor}
                winEmote={p1Meta.winEmote}
                loseEmote={p1Meta.loseEmote}
                mood={p1Mood}
                height={200}
                mobileHeight={140}
              />
              <Mascot3D
                name={p2Meta.mascotName}
                teamName={`${p2Meta.name} (${p2Meta.managerName})`}
                archetype={p2Meta.mascotType}
                primaryColor={p2Meta.primaryColor}
                secondaryColor={p2Meta.secondaryColor}
                accentColor={p2Meta.accentColor}
                winEmote={p2Meta.winEmote}
                loseEmote={p2Meta.loseEmote}
                mood={p2Mood}
                height={200}
                mobileHeight={140}
              />
            </div>

            <WinProbChart series={matchResult.winProbSeries} teamBName={p2Meta.name} />
            <MatchScorecard match={matchResult} />

            <AnalystLabModal
              open={analystOpen}
              onClose={() => setAnalystOpen(false)}
              userTeam={{ meta: p2Meta, xi: p2XI.slice(0, 11), intent: p2Intent, bowlPlan: p2BowlPlan }}
              match={matchResult}
              config={activeConfig}
              report={report}
            />
          </div>
        )}
      </div>

      <PlayerRecordsPopup
        player={popupPlayer}
        activeFormat={format}
        activeBasis={scoreBasis}
        onClose={() => {
          setPopupPlayer(null)
          setPopupPickTarget(null)
        }}
        onPick={popupPickTarget ? (pl) => pickFor(popupPickTarget, pl) : undefined}
      />
    </main>
  )
}
