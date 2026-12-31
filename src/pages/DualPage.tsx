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

  return (
    <main id="main" className="min-h-dvh bg-transparent py-3 sm:py-8 px-2.5 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-4 sm:space-y-6">
        {/* === LOBBY (STRICTLY 2 PLAYERS · INVITE LINK · FULL MATCH ONLY) === */}
        {stage === 'LOBBY' && (
          <div className="space-y-3.5 sm:space-y-5">
            <div className="war-panel chamfer p-3.5 sm:p-6 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
              <div>
                <p className="font-display text-[11px] sm:text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> Dual Mode · 2 Players · Full Match
                </p>
                <h1 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-text-primary mt-0.5 leading-tight">
                  Head-to-Head Invite Room
                </h1>
                <p className="text-xs text-text-muted mt-1">
                  Share the invite link with 1 partner (or toggle Pass &amp; Play on the same device). Batting-only is disabled in Dual Mode.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-display text-[10px] font-bold uppercase border ${syncStatus === 'connected' ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                  <Wifi className="h-3 w-3" /> {syncStatus === 'connected' ? 'Live' : syncStatus === 'connecting' ? 'Connecting…' : 'Local'}
                </span>
                <span className="px-3 py-1.5 rounded-full bg-war border border-gold font-display text-xs font-bold uppercase text-gold">
                  Code: {roomCode}
                </span>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="ci-cta-glow inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gold text-white font-display text-xs font-bold uppercase hover:bg-gold-bright"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                  {copied ? 'Link Copied!' : 'Copy Partner Link'}
                </button>
                <button
                  type="button"
                  onClick={shareInviteLink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-war-elevated border border-gold text-gold font-display text-xs font-bold uppercase"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
              </div>
            </div>

            {/* Invite URL & Partner Status */}
            <div className="war-panel chamfer-sm p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[220px]">
                <p className="text-[10px] font-display font-bold uppercase text-text-muted mb-1">Partner Invite Link (Max 2 Players)</p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={inviteUrl}
                    className="flex-1 bg-war border border-war-border px-3 py-2 text-xs text-text-primary font-mono rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={copyInviteLink}
                    aria-label="Copy link"
                    className="p-2 bg-war-elevated border border-war-border rounded-lg hover:border-gold"
                  >
                    {copied ? <Check className="h-4 w-4 text-gold" /> : <Copy className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1.5 rounded-full font-display text-[11px] font-bold uppercase border ${partnerConnected || passAndPlay ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                  {partnerConnected ? '2/2 Connected' : passAndPlay ? '2/2 Pass & Play' : '1/2 Waiting…'}
                </span>
                <button
                  type="button"
                  onClick={() => setPassAndPlay((v) => !v)}
                  className="px-3 py-1.5 rounded-full bg-war-elevated border border-war-border font-display text-[11px] font-bold uppercase hover:border-gold"
                >
                  {passAndPlay ? 'Same Device ON' : 'Use Pass & Play'}
                </button>
              </div>
            </div>

            {/* 2 Player Seats */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {([
                { num: 1, title: 'Player 1 (Host)', name: p1Name, setName: setP1Name, teamId: p1TeamId, setTeamId: setP1TeamId },
                { num: 2, title: 'Player 2 (Partner)', name: p2Name, setName: setP2Name, teamId: p2TeamId, setTeamId: setP2TeamId },
              ] as const).map((seat) => (
                <div key={seat.num} className="war-panel chamfer p-5 space-y-3">
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">{seat.title}</p>
                  <input
                    type="text"
                    value={seat.name}
                    onChange={(e) => seat.setName(e.target.value)}
                    placeholder={seat.num === 1 ? 'Host name…' : 'Partner name…'}
                    className="w-full bg-war border border-war-border px-3.5 py-2.5 text-sm text-text-primary rounded-lg"
                  />
                  {format === 'IPL' && (
                    <div className="flex flex-wrap gap-1.5">
                      {ALL_IPL_TEAMS.slice(0, 10).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => seat.setTeamId(t.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-display font-bold uppercase text-white border ${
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

            {/* Format, Score Basis, Stadium (Full Match Locked!) */}
            <div className="war-panel chamfer p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <p className="font-display text-[11px] font-bold uppercase text-gold">Format (Any Format Allowed)</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {FORMATS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`py-2 font-display text-xs font-bold uppercase chamfer-sm border ${
                        format === f ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-[11px] font-bold uppercase text-gold">Score Basis</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['CURRENT_FORM', 'ALL_TIME'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setScoreBasis(b)}
                      className={`py-2 font-display text-xs font-bold uppercase chamfer-sm border ${
                        scoreBasis === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border'
                      }`}
                    >
                      {b === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="font-display text-[11px] font-bold uppercase text-gold">Stadium (Full Match Only)</p>
                <select
                  value={stadiumId}
                  onChange={(e) => setStadiumId(e.target.value)}
                  className="w-full bg-war border border-war-border px-3 py-2 text-sm text-text-primary chamfer-sm"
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

            <div className="flex flex-wrap justify-between items-center gap-3">
              <p className="text-xs text-text-muted">
                {DIFFICULTY_META[difficulty].description} · Both players draft unique squads (no duplicates across teams).
              </p>
              <button
                type="button"
                onClick={() => {
                  setP1XI([])
                  setP2XI([])
                  setStage('DRAFT_P1')
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-gold px-7 py-3.5 font-display text-sm font-extrabold uppercase tracking-wider text-white shadow-lg hover:bg-gold-bright"
              >
                <Play className="h-4 w-4 fill-current" /> Start Dual Draft
              </button>
            </div>
          </div>
        )}

        {/* === DRAFT STAGES (P1 -> P2) USING EraDraftPicker (NO SWAP!) OR COUNTRY SCROLL === */}
        {(stage === 'DRAFT_P1' || stage === 'DRAFT_P2') && (
          <div className="space-y-5">
            <div className="war-panel chamfer-sm p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
                  Dual Draft · {stage === 'DRAFT_P1' ? `${p1Meta.managerName} Picking` : `${p2Meta.managerName} Picking`}
                </p>
                <p className="text-xs text-text-muted">
                  {format} · Full Match · {scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'} · Intent: {settings.intentFrequency.replace('_', ' ')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {stage === 'DRAFT_P1' && p1XI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => {
                      setStage('DRAFT_P2')
                    }}
                    className="rounded-lg bg-gold px-4 py-2 font-display text-xs font-bold uppercase text-white"
                  >
                    Hand Over to {p2Meta.managerName} →
                  </button>
                )}
                {stage === 'DRAFT_P2' && p2XI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => setStage('ORDER')}
                    className="rounded-lg bg-gold px-4 py-2 font-display text-xs font-bold uppercase text-white"
                  >
                    Arrange Both XIs →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStage('LOBBY')}
                  className="rounded-lg border border-war-border bg-war px-3 py-2 font-display text-xs font-bold uppercase text-text-muted"
                >
                  Back to Lobby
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

        {/* === DRAG-ORDER BOTH XIs & SET INITIAL INTENT === */}
        {stage === 'ORDER' && (
          <div className="space-y-5">
            <div className="war-panel chamfer p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">Final Lineup Check</p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-text-primary">
                  Order Both Playing XIs &amp; Start Full Match
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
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
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gold bg-war px-4 py-3 font-display text-xs font-bold uppercase text-gold hover:bg-turf-soft"
                >
                  <Download className="h-4 w-4" /> Download {orderTab === 1 ? p1Meta.shortCode : p2Meta.shortCode} PDF
                </button>
                <button
                  type="button"
                  onClick={startFullMatch}
                  className="inline-flex items-center gap-2 rounded-xl bg-gold px-6 py-3 font-display text-sm font-extrabold uppercase text-white shadow-lg hover:bg-gold-bright"
                >
                  <Play className="h-4 w-4 fill-current" /> Start Full Match
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              {([1, 2] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setOrderTab(n)}
                  className={`px-4 py-2 rounded-lg font-display text-xs font-bold uppercase border ${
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
                className="ml-auto px-4 py-2 rounded-lg border border-gold text-gold font-display text-xs font-bold uppercase hover:bg-turf-soft"
              >
                Auto-slot Best Order
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 space-y-2">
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
                      className="war-panel chamfer-sm px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 cursor-grab"
                    >
                      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                        <GripVertical className="hidden sm:block h-4 w-4 text-text-muted shrink-0" />
                        <span className="font-display text-xs font-bold text-gold w-7 sm:w-8 shrink-0">#{idx + 1}</span>
                        <div className="min-w-0">
                          <p className="font-display text-xs sm:text-sm font-bold uppercase text-text-primary truncate">{p.name}</p>
                          <p className="text-[10px] sm:text-[11px] text-text-muted truncate">{p.country} · {p.role} · Best {formatPosShort(fit.range)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => swapOrder(orderTab, idx, idx - 1)} disabled={idx === 0} aria-label={`Move ${p.name} up`} className="p-2 bg-war border border-war-border disabled:opacity-30 rounded"><ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" /></button>
                        <button type="button" onClick={() => swapOrder(orderTab, idx, idx + 1)} disabled={idx >= (orderTab === 1 ? p1XI : p2XI).length - 1} aria-label={`Move ${p.name} down`} className="p-2 bg-war border border-war-border disabled:opacity-30 rounded"><ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="lg:col-span-4 war-panel chamfer p-5 space-y-4">
                <p className="font-display text-xs font-bold uppercase text-gold">
                  Opening Tactics ({orderTab === 1 ? p1Meta.managerName : p2Meta.managerName})
                </p>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-display uppercase text-text-muted">Batting Intent</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => {
                      const cur = orderTab === 1 ? p1Intent : p2Intent
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => (orderTab === 1 ? setP1Intent(i) : setP2Intent(i))}
                          className={`py-2 text-[10px] font-display font-bold uppercase rounded border ${cur === i ? 'bg-gold text-white border-gold' : 'bg-war border-war-border'}`}
                        >
                          {i}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-[10px] font-display uppercase text-text-muted">Bowling Plan</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => {
                      const cur = orderTab === 1 ? p1BowlPlan : p2BowlPlan
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => (orderTab === 1 ? setP1BowlPlan(b) : setP2BowlPlan(b))}
                          className={`py-2 text-[10px] font-display font-bold uppercase rounded border ${cur === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war border-war-border'}`}
                        >
                          {b}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <p className="text-[11px] text-text-muted">
                  Tactical checkpoints will trigger live: <strong className="text-text-primary">{settings.intentFrequency === 'ONCE' ? 'Once (pre-match)' : settings.intentFrequency === 'EVERY_5' ? 'Every 5 overs' : 'Every 10 overs'}</strong>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* === LIVE FULL MATCH SIMULATION WITH INTENT CHECKPOINTS === */}
        {stage === 'SIMULATING' && matchResult && (
          <div className="space-y-4">
            <LiveScoreboardSim
              match={matchResult}
              teamAShort={p1Meta.shortCode}
              teamBShort={p2Meta.shortCode}
              defaultSpeed={settings.defaultSpeed}
              canSkip={settings.allowSkipOwnMatch}
              showNextButton={true}
              autoAdvance={settings.autoAdvance}
              nextLabel="View Dual Result & Mascots"
              matchLabel={`Dual · ${p1Meta.shortCode} vs ${p2Meta.shortCode}`}
              intentFrequency={settings.intentFrequency}
              initialIntent={p2Intent}
              initialBowlPlan={p1BowlPlan}
              onTacticChange={(ni, nb, ov) => {
                setTacticLog((prev) => [...prev, `Ov ${ov}: Intent → ${ni}, Bowling → ${nb}`])
              }}
              onComplete={() => setStage('RESULT')}
            />
            {tacticLog.length > 0 && (
              <div className="war-panel chamfer-sm px-4 py-2.5 text-xs flex flex-wrap gap-2">
                <span className="font-display font-bold uppercase text-gold">Tactical Adjustments:</span>
                {tacticLog.map((t) => (
                  <span key={t} className="px-2 py-0.5 bg-war border border-war-border rounded">{t}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* === RESULT + 3D MASCOTS + SCORECARD + ANALYST LAB === */}
        {stage === 'RESULT' && matchResult && report && (
          <div className="space-y-6">
            <div className="relative war-panel chamfer p-6 text-center space-y-2 overflow-hidden">
              <CelebrationBurst triggerKey={resultBurst} intensity="big" className="z-10" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-4 py-1 font-display text-xs font-bold uppercase text-white">
                <Trophy className="h-4 w-4" /> Dual Mode Result
              </span>
              <h1 className="font-display text-2xl sm:text-5xl font-extrabold uppercase text-text-primary leading-tight">
                {matchResult.marginText}
              </h1>
              <p className="text-xs text-text-muted">PoM: <strong className="text-gold">{matchResult.playerOfMatch}</strong></p>
              <div className="pt-3 flex flex-wrap justify-center gap-2.5">
                <button type="button" onClick={startFullMatch} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gold text-white font-display text-xs font-bold uppercase">
                  <RotateCcw className="h-3.5 w-3.5" /> Rematch
                </button>
                <button type="button" onClick={() => setAnalystOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-text-primary text-war font-display text-xs font-bold uppercase">
                  <Cpu className="h-3.5 w-3.5" /> Analyst Lab
                </button>
                <button type="button" onClick={() => setStage('LOBBY')} className="px-4 py-2 rounded-lg border border-war-border bg-war font-display text-xs font-bold uppercase">
                  New Dual
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                height={265}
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
                height={265}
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
