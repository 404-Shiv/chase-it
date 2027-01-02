import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Copy, Check, Users, Play, Trophy, Cpu, RotateCcw, ArrowUp, ArrowDown, GripVertical,
  Link2, Download, Share2, Wifi, CheckCircle2, Clock, Smartphone, Globe,
} from 'lucide-react'
import {
  ALL_IPL_TEAMS,
  buildConditionFromStadium,
  DIFFICULTY_META,
  FORMAT_META,
  INDIA_STADIUMS,
} from '../data/indiaConditions'
import { generateRandomEraSequence } from '../data/eraSquads'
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

  // Mode: Same Device (Pass & Play) vs Online (2 Devices via Invite Link)
  const [passAndPlay, setPassAndPlay] = useState(!isJoining)
  const [hasJoined, setHasJoined] = useState(!isJoining)
  const [joinNameInput, setJoinNameInput] = useState(params.get('name') || '')
  const [joinError, setJoinError] = useState('')

  // Strictly 2 players only!
  const [p1Name, setP1Name] = useState(params.get('host') || 'Player 1')
  const [p2Name, setP2Name] = useState(isJoining ? (params.get('name') || '') : '')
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
  const [stadiumId, setStadiumId] = useState(() => {
    const s = params.get('stadium')
    return INDIA_STADIUMS.some((x) => x.id === s) && s ? s : INDIA_STADIUMS[0].id
  })
  const [settings, setSettings] = useState<RoomGameSettings>({
    ...DEFAULT_ROOM_SETTINGS,
    draftStyle: 'ERA_SQUAD',
    intentFrequency: 'EVERY_5',
  })

  // Shared random era sequence so BOTH players get the exact same random country/era reel!
  const [eraSequence, setEraSequence] = useState<string[]>([])

  const [stage, setStage] = useState<DualStage>('LOBBY')
  const [p1XI, setP1XI] = useState<Player[]>([])
  const [p2XI, setP2XI] = useState<Player[]>([])
  const [p1Intent, setP1Intent] = useState<BattingIntent>('BALANCED')
  const [p1BowlPlan, setP1BowlPlan] = useState<BowlingPlan>('BALANCED')
  const [p2Intent, setP2Intent] = useState<BattingIntent>('BALANCED')
  const [p2BowlPlan, setP2BowlPlan] = useState<BowlingPlan>('BALANCED')
  const [p1OrderReady, setP1OrderReady] = useState(false)
  const [p2OrderReady, setP2OrderReady] = useState(false)
  const [orderTab, setOrderTab] = useState<1 | 2>(isJoining ? 2 : 1)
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

  // True when playing live across 2 separate devices (or guest joined by link)
  const isOnlineDual = isJoining || (!passAndPlay && partnerConnected)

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

  const dualRef = useRef({
    p1Name, p2Name, p1TeamId, p2TeamId, format, scoreBasis, stadiumId, settings,
    hasJoined, stage, eraSequence, p1XI, p2XI, p1Intent, p1BowlPlan, p2Intent, p2BowlPlan,
    p1OrderReady, p2OrderReady, partnerConnected, passAndPlay,
  })
  dualRef.current = {
    p1Name, p2Name, p1TeamId, p2TeamId, format, scoreBasis, stadiumId, settings,
    hasJoined, stage, eraSequence, p1XI, p2XI, p1Intent, p1BowlPlan, p2Intent, p2BowlPlan,
    p1OrderReady, p2OrderReady, partnerConnected, passAndPlay,
  }

  function launchMatchWith(
    curP1XI: Player[],
    curP2XI: Player[],
    curP1Intent: BattingIntent,
    curP1Bowl: BowlingPlan,
    curP2Intent: BattingIntent,
    curP2Bowl: BowlingPlan,
    broadcastResult: boolean,
  ) {
    const cfg: GameConfig = {
      mode: 'ROOM',
      format,
      difficulty,
      scoreBasis,
      condition,
      roomCode,
      settings,
    }
    const teamA: TeamSetup = { meta: p1Meta, xi: curP1XI.slice(0, 11), intent: curP1Intent, bowlPlan: curP1Bowl }
    const teamB: TeamSetup = { meta: p2Meta, xi: curP2XI.slice(0, 11), intent: curP2Intent, bowlPlan: curP2Bowl }
    const sim = simulateMatch(teamA, teamB, cfg, `${roomCode}-dual-${Date.now().toString(36)}`, true)
    const builtReport = buildAnalystReport(teamB, teamA, sim, cfg)
    setMatchResult(sim)
    setReport(builtReport)
    setTacticLog([])
    setStage('SIMULATING')
    if (broadcastResult) {
      syncRef.current?.send({
        type: 'DUAL_MATCH_RESULT',
        matchResult: sim,
        report: builtReport,
        p1XI: curP1XI,
        p2XI: curP2XI,
        p1Intent: curP1Intent,
        p1BowlPlan: curP1Bowl,
        p2Intent: curP2Intent,
        p2BowlPlan: curP2Bowl,
      })
    }
  }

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
          if (isJoining && cur.hasJoined && cur.p2Name.trim()) {
            handle.send({ type: 'PARTNER_JOIN', name: cur.p2Name.trim() })
          }
          return
        }
        if (msg.type === 'PARTNER_JOIN' && !isJoining) {
          const gName = String(msg.name || '').trim().slice(0, 24)
          if (!gName) return
          setPartnerConnected(true)
          setP2Name(gName)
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
            stage: cur.stage,
            eraSequence: cur.eraSequence,
          })
        } else if (msg.type === 'PARTNER_NAME_UPDATE' && !isJoining) {
          const gName = String(msg.name || '').trim().slice(0, 24)
          if (gName) setP2Name(gName)
        } else if (msg.type === 'PARTNER_TEAM_UPDATE' && !isJoining) {
          if (typeof msg.teamId === 'string') setP2TeamId(msg.teamId)
        } else if (msg.type === 'HOST_ACK' && isJoining) {
          setPartnerConnected(true)
          if (typeof msg.hostName === 'string') setP1Name(msg.hostName || 'Host')
          if (typeof msg.p1TeamId === 'string') setP1TeamId(msg.p1TeamId)
          if (typeof msg.p2TeamId === 'string') setP2TeamId(msg.p2TeamId)
          if (typeof msg.format === 'string') setFormat(msg.format as GameFormat)
          if (typeof msg.scoreBasis === 'string') setScoreBasis(msg.scoreBasis as ScoreBasis)
          if (typeof msg.stadiumId === 'string') setStadiumId(msg.stadiumId)
          if (msg.settings && typeof msg.settings === 'object') setSettings(msg.settings as RoomGameSettings)
          if (Array.isArray(msg.eraSequence) && msg.eraSequence.length > 0) {
            setEraSequence(msg.eraSequence as string[])
          }
          if (cur.hasJoined && (msg.stage === 'DRAFT_P1' || msg.stage === 'DRAFT_P2') && cur.stage === 'LOBBY') {
            setStage('DRAFT_P2')
          }
        } else if (msg.type === 'SETTINGS_SYNC' && isJoining) {
          setPartnerConnected(true)
          if (typeof msg.hostName === 'string') setP1Name(msg.hostName || 'Player 1')
          if (typeof msg.format === 'string') setFormat(msg.format as GameFormat)
          if (typeof msg.scoreBasis === 'string') setScoreBasis(msg.scoreBasis as ScoreBasis)
          if (typeof msg.stadiumId === 'string') setStadiumId(msg.stadiumId)
          if (typeof msg.p1TeamId === 'string') setP1TeamId(msg.p1TeamId)
          if (typeof msg.p2TeamId === 'string' && !msg.fromPartner) setP2TeamId(msg.p2TeamId)
          if (msg.settings && typeof msg.settings === 'object') setSettings(msg.settings as RoomGameSettings)
        } else if (msg.type === 'DUAL_START_DRAFT' && isJoining) {
          if (Array.isArray(msg.eraSequence)) setEraSequence(msg.eraSequence as string[])
          if (typeof msg.format === 'string') setFormat(msg.format as GameFormat)
          if (typeof msg.scoreBasis === 'string') setScoreBasis(msg.scoreBasis as ScoreBasis)
          if (typeof msg.stadiumId === 'string') setStadiumId(msg.stadiumId)
          if (msg.settings && typeof msg.settings === 'object') setSettings(msg.settings as RoomGameSettings)
          setP1XI([])
          setP2XI([])
          setP1OrderReady(false)
          setP2OrderReady(false)
          setMatchResult(null)
          setReport(null)
          setOrderTab(2)
          setStage('DRAFT_P2')
        } else if (msg.type === 'DUAL_XI_SYNC') {
          const who = msg.playerNum
          if (who === 1 && isJoining) {
            if (Array.isArray(msg.xi)) setP1XI(msg.xi as Player[])
            if (typeof msg.intent === 'string') setP1Intent(msg.intent as BattingIntent)
            if (typeof msg.bowlPlan === 'string') setP1BowlPlan(msg.bowlPlan as BowlingPlan)
            if (typeof msg.ready === 'boolean') setP1OrderReady(msg.ready)
          } else if (who === 2 && !isJoining) {
            if (Array.isArray(msg.xi)) setP2XI(msg.xi as Player[])
            if (typeof msg.intent === 'string') setP2Intent(msg.intent as BattingIntent)
            if (typeof msg.bowlPlan === 'string') setP2BowlPlan(msg.bowlPlan as BowlingPlan)
            if (typeof msg.ready === 'boolean') {
              const readyVal = msg.ready
              setP2OrderReady(readyVal)
              if (readyVal && cur.p1OrderReady && Array.isArray(msg.xi) && msg.xi.length >= 11 && cur.p1XI.length >= 11) {
                const nextP2XI = msg.xi as Player[]
                const nextP2Intent = (typeof msg.intent === 'string' ? msg.intent : cur.p2Intent) as BattingIntent
                const nextP2Bowl = (typeof msg.bowlPlan === 'string' ? msg.bowlPlan : cur.p2BowlPlan) as BowlingPlan
                window.setTimeout(() => {
                  launchMatchWith(cur.p1XI, nextP2XI, cur.p1Intent, cur.p1BowlPlan, nextP2Intent, nextP2Bowl, true)
                }, 0)
              }
            }
          }
        } else if (msg.type === 'DUAL_MATCH_RESULT' && isJoining) {
          if (msg.matchResult) setMatchResult(msg.matchResult as MatchSimulationResult)
          if (msg.report) setReport(msg.report as AnalystReport)
          if (Array.isArray(msg.p1XI)) setP1XI(msg.p1XI as Player[])
          if (Array.isArray(msg.p2XI)) setP2XI(msg.p2XI as Player[])
          if (typeof msg.p1Intent === 'string') setP1Intent(msg.p1Intent as BattingIntent)
          if (typeof msg.p1BowlPlan === 'string') setP1BowlPlan(msg.p1BowlPlan as BowlingPlan)
          if (typeof msg.p2Intent === 'string') setP2Intent(msg.p2Intent as BattingIntent)
          if (typeof msg.p2BowlPlan === 'string') setP2BowlPlan(msg.p2BowlPlan as BowlingPlan)
          setTacticLog([])
          setStage('SIMULATING')
        } else if (msg.type === 'DUAL_BACK_LOBBY' && isJoining) {
          setP1OrderReady(false)
          setP2OrderReady(false)
          setMatchResult(null)
          setReport(null)
          setStage('LOBBY')
        }
      },
    })
    syncRef.current = handle
    return () => {
      handle.destroy()
      syncRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, isJoining])

  // Broadcast updated settings from Host to Partner
  useEffect(() => {
    if (isJoining) return
    syncRef.current?.send({
      type: 'SETTINGS_SYNC',
      hostName: p1Name,
      format,
      scoreBasis,
      stadiumId,
      p1TeamId,
      p2TeamId,
      settings,
    })
  }, [isJoining, p1Name, format, scoreBasis, stadiumId, p1TeamId, p2TeamId, settings])

  // Sync Partner name edits in Lobby live to Host
  useEffect(() => {
    if (!isJoining || !hasJoined) return
    const trimmed = p2Name.trim()
    if (!trimmed) return
    const t = window.setTimeout(() => {
      syncRef.current?.send({ type: 'PARTNER_NAME_UPDATE', name: trimmed })
    }, 300)
    return () => window.clearTimeout(t)
  }, [isJoining, hasJoined, p2Name])

  // Sync own XI/tactics updates live in Online Dual mode
  useEffect(() => {
    if (!isOnlineDual || stage === 'LOBBY') return
    if (isJoining) {
      syncRef.current?.send({
        type: 'DUAL_XI_SYNC',
        playerNum: 2,
        xi: p2XI,
        intent: p2Intent,
        bowlPlan: p2BowlPlan,
        ready: p2OrderReady,
      })
    } else {
      syncRef.current?.send({
        type: 'DUAL_XI_SYNC',
        playerNum: 1,
        xi: p1XI,
        intent: p1Intent,
        bowlPlan: p1BowlPlan,
        ready: p1OrderReady,
      })
    }
  }, [isOnlineDual, isJoining, stage, p1XI, p2XI, p1Intent, p2Intent, p1BowlPlan, p2BowlPlan, p1OrderReady, p2OrderReady])

  useEffect(() => {
    if (stage === 'RESULT') setResultBurst((k) => k + 1)
  }, [stage])

  const inviteUrl = useMemo(() => {
    const q = new URLSearchParams({
      code: roomCode,
      join: '1',
      format,
      basis: scoreBasis,
      stadium: stadiumId,
      host: p1Name.trim() || 'Player 1',
    })
    return `${window.location.origin}/dual?${q.toString()}`
  }, [roomCode, format, scoreBasis, stadiumId, p1Name])

  async function copyInviteLink() {
    await copyTextSafe(inviteUrl)
    setCopied(true)
    setPassAndPlay(false)
    setParams({ code: roomCode, format, basis: scoreBasis, stadium: stadiumId }, { replace: true })
    window.setTimeout(() => setCopied(false), 1800)
  }

  async function shareInviteLink() {
    setPassAndPlay(false)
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

  function submitJoinDual(e?: React.FormEvent) {
    e?.preventDefault()
    const clean = joinNameInput.trim().slice(0, 24)
    if (!clean) {
      setJoinError('Please enter your name to join the match.')
      return
    }
    setJoinError('')
    setP2Name(clean)
    setHasJoined(true)
    syncRef.current?.send({ type: 'PARTNER_JOIN', name: clean })
  }

  const p1Ids = useMemo(() => new Set(p1XI.map((p) => p.id)), [p1XI])
  const p2Ids = useMemo(() => new Set(p2XI.map((p) => p.id)), [p2XI])
  const myPlayerNum: 1 | 2 = isJoining ? 2 : 1
  const activePlayerNum: 1 | 2 = isOnlineDual ? myPlayerNum : stage === 'DRAFT_P2' ? 2 : 1
  const activeXI = activePlayerNum === 1 ? p1XI : p2XI
  // Opponent's picks are excluded so squads stay unique (both still spin the exact same random country/era reel!)
  const activeExcluded = activePlayerNum === 2 ? p1Ids : isOnlineDual ? p2Ids : undefined

  function pickFor(playerNum: 1 | 2, p: Player) {
    if (playerNum === 1) {
      if (p1XI.length >= squadSize || p1Ids.has(p.id) || (isOnlineDual && p2Ids.has(p.id))) return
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
    const exclude = playerNum === 2 ? p1Ids : isOnlineDual ? p2Ids : undefined
    const ai = buildAiPlayingXI(scoreBasis, format, difficulty, condition, `${roomCode}-af-${playerNum}-${Date.now()}`, exclude)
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

  function handleStartDualDraft() {
    if (isJoining) return
    // Generate a FRESH random country/era sequence shared identically by BOTH players!
    const freshSeq = generateRandomEraSequence(Math.max(squadSize + 8, 20))
    setEraSequence(freshSeq)
    setP1XI([])
    setP2XI([])
    setP1OrderReady(false)
    setP2OrderReady(false)
    setMatchResult(null)
    setReport(null)
    setOrderTab(1)
    setStage('DRAFT_P1')
    if (partnerConnected) {
      syncRef.current?.send({
        type: 'DUAL_START_DRAFT',
        eraSequence: freshSeq,
        format,
        scoreBasis,
        stadiumId,
        settings,
      })
    }
  }

  function startFullMatch() {
    if (isOnlineDual) {
      if (isJoining) {
        if (p2XI.length < 11) return
        setP2OrderReady(true)
        syncRef.current?.send({
          type: 'DUAL_XI_SYNC',
          playerNum: 2,
          xi: p2XI,
          intent: p2Intent,
          bowlPlan: p2BowlPlan,
          ready: true,
        })
        return
      }
      if (p1XI.length < 11) return
      setP1OrderReady(true)
      if (p2OrderReady && p2XI.length >= 11) {
        launchMatchWith(p1XI, p2XI, p1Intent, p1BowlPlan, p2Intent, p2BowlPlan, true)
      }
      return
    }
    launchMatchWith(p1XI, p2XI, p1Intent, p1BowlPlan, p2Intent, p2BowlPlan, false)
  }

  function handleBackToLobby() {
    setP1OrderReady(false)
    setP2OrderReady(false)
    setStage('LOBBY')
    if (partnerConnected && !isJoining) {
      syncRef.current?.send({ type: 'DUAL_BACK_LOBBY' })
    }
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
  const visibleOrderTab: 1 | 2 = isOnlineDual ? myPlayerNum : orderTab

  // === CLEAN NAME-ENTRY JOIN GATE FOR SHARED DUAL LINKS ===
  if (isJoining && !hasJoined) {
    return (
      <main id="main" className="min-h-dvh bg-transparent py-8 px-4 flex items-center justify-center">
        <form onSubmit={submitJoinDual} className="war-panel chamfer p-5 sm:p-7 max-w-md w-full space-y-4">
          <div className="text-center space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-white">
              <Users className="h-3.5 w-3.5" /> 1v1 Dual Invite · {roomCode}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-text-primary">
              Join {p1Name}&apos;s Match
            </h1>
            <p className="text-xs text-text-muted">
              {format} Full Match · {scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'} · Same random country reel for both players
            </p>
          </div>

          <div className="flex justify-center">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-display text-[10px] font-bold uppercase border ${syncStatus === 'connected' ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
              <Wifi className="h-3 w-3" /> {syncStatus === 'connected' ? 'Connected to Host' : syncStatus === 'connecting' ? 'Connecting to Host…' : 'Local / Retrying'}
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="dual-join-name" className="block font-display text-[11px] font-bold uppercase tracking-widest text-gold">
              Enter Your Name
            </label>
            <input
              id="dual-join-name"
              type="text"
              autoFocus
              maxLength={24}
              value={joinNameInput}
              onChange={(e) => {
                setJoinNameInput(e.target.value)
                if (joinError) setJoinError('')
              }}
              placeholder="e.g. Rahul"
              className="w-full bg-war border border-war-border focus:border-gold outline-none px-3.5 py-2.5 text-sm text-text-primary rounded-md"
            />
            {joinError && <p className="text-[11px] font-semibold text-gold">{joinError}</p>}
          </div>

          <button
            type="submit"
            className="w-full ci-cta-glow inline-flex items-center justify-center gap-1.5 rounded-lg bg-gold py-2.5 font-display text-sm font-extrabold uppercase tracking-wider text-white hover:bg-gold-bright cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" /> Join Dual Match
          </button>
        </form>
      </main>
    )
  }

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
        {/* === LOBBY (STRICTLY 2 PLAYERS · SAME DEVICE OR ONLINE SHARE LINK) === */}
        {stage === 'LOBBY' && (
          <div className="space-y-2 lg:space-y-3.5">
            <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2 lg:gap-3">
              <div className="min-w-0">
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Dual Mode · 2 Players · Full Match
                </p>
                <h1 className="font-display text-lg sm:text-xl lg:text-3xl font-extrabold uppercase text-text-primary leading-tight">
                  {isJoining ? `Joined ${p1Name}'s Dual Room` : 'Head-to-Head 1v1 Dual'}
                </h1>
                <p className="hidden lg:block text-xs text-text-muted mt-0.5">
                  Play on the same device (Pass &amp; Play) or share the link so Player 2 joins on their own phone. Both players get the exact same random country/era reel.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-display text-[9px] lg:text-[10px] font-bold uppercase border ${syncStatus === 'connected' ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                  <Wifi className="h-3 w-3" /> {syncStatus === 'connected' ? (partnerConnected ? '2/2 Live' : 'Ready') : syncStatus === 'connecting' ? 'Connecting…' : 'Local'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-war border border-gold font-display text-[10px] lg:text-xs font-bold uppercase text-gold">
                  {roomCode}
                </span>
                {!isJoining && (
                  <>
                    <button
                      type="button"
                      onClick={copyInviteLink}
                      className="ci-cta-glow inline-flex items-center gap-1 px-2.5 py-1.5 lg:px-3.5 lg:py-2 rounded-lg bg-gold text-white font-display text-[10px] lg:text-xs font-bold uppercase hover:bg-gold-bright cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                      {copied ? 'Copied!' : 'Copy Link'}
                    </button>
                    <button
                      type="button"
                      onClick={shareInviteLink}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 lg:px-3 lg:py-2 rounded-lg bg-war-elevated border border-gold text-gold font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Share
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Play Mode Switcher (Host) + Invite Link */}
            {!isJoining && (
              <div className="war-panel chamfer-sm py-2 px-2.5 lg:p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-md border border-war-border overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setPassAndPlay(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer ${
                        passAndPlay ? 'bg-gold text-white' : 'bg-war text-text-primary'
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" /> Same Device (2P)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassAndPlay(false)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer ${
                        !passAndPlay ? 'bg-gold text-white' : 'bg-war text-text-primary'
                      }`}
                    >
                      <Globe className="h-3.5 w-3.5" /> Online (Share Link)
                    </button>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full font-display text-[10px] font-bold uppercase border ${partnerConnected || passAndPlay ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                    {partnerConnected ? `2/2 Live (${p2Name || 'Partner'})` : passAndPlay ? '2/2 Same Device' : '1/2 Waiting for Partner'}
                  </span>
                </div>

                {!passAndPlay && (
                  <div className="flex items-center gap-1.5">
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
                      className="p-1.5 bg-war-elevated border border-war-border rounded hover:border-gold shrink-0 cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-gold" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Compact Horizontal 2-Column Player Seats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 lg:gap-3.5">
              {([
                {
                  num: 1,
                  title: 'Player 1 (Host)',
                  name: p1Name,
                  setName: setP1Name,
                  teamId: p1TeamId,
                  setTeamId: setP1TeamId,
                  readOnly: isJoining,
                },
                {
                  num: 2,
                  title: isJoining ? 'Player 2 (You)' : 'Player 2 (Partner)',
                  name: p2Name,
                  setName: setP2Name,
                  teamId: p2TeamId,
                  setTeamId: (tid: string) => {
                    setP2TeamId(tid)
                    if (isJoining) syncRef.current?.send({ type: 'PARTNER_TEAM_UPDATE', teamId: tid })
                  },
                  readOnly: !isJoining && partnerConnected,
                },
              ] as const).map((seat) => (
                <div key={seat.num} className="war-panel chamfer p-2.5 lg:p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold shrink-0">
                      {seat.title}
                    </p>
                    <input
                      type="text"
                      value={seat.name}
                      readOnly={seat.readOnly}
                      onChange={(e) => seat.setName(e.target.value)}
                      placeholder={seat.num === 1 ? 'Host name…' : partnerConnected || passAndPlay ? 'Partner name…' : 'Waiting to join…'}
                      className="flex-1 min-w-0 bg-war border border-war-border px-2.5 py-1 lg:py-2 text-xs lg:text-sm text-text-primary rounded-md read-only:opacity-80"
                    />
                  </div>
                  {format === 'IPL' && (
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap">
                      {ALL_IPL_TEAMS.slice(0, 10).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          disabled={seat.readOnly}
                          onClick={() => seat.setTeamId(t.id)}
                          className={`shrink-0 px-2 py-0.5 lg:py-1 rounded text-[9px] lg:text-[10px] font-display font-bold uppercase text-white border disabled:opacity-60 ${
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
                      disabled={isJoining}
                      onClick={() => setFormat(f)}
                      className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border disabled:opacity-60 ${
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
                      disabled={isJoining}
                      onClick={() => setScoreBasis(b)}
                      className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border disabled:opacity-60 ${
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
                  disabled={isJoining}
                  onChange={(e) => setStadiumId(e.target.value)}
                  className="w-full bg-war border border-war-border px-2.5 py-1.5 text-xs lg:text-sm text-text-primary chamfer-sm disabled:opacity-60"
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
                {DIFFICULTY_META[difficulty].description} · Shared random country reel · Unique squads.
              </p>
              {isJoining ? (
                <div className="inline-flex items-center gap-2 rounded-lg border border-gold bg-turf-soft px-4 py-2 font-display text-xs font-bold uppercase text-gold">
                  <Clock className="h-3.5 w-3.5" /> Waiting for {p1Name} to start draft…
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!passAndPlay && !partnerConnected}
                  onClick={handleStartDualDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-5 py-2.5 lg:px-7 lg:py-3 font-display text-xs lg:text-sm font-extrabold uppercase tracking-wider text-white shadow-lg hover:bg-gold-bright disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 lg:h-4 lg:w-4 fill-current" />
                  {!passAndPlay && !partnerConnected ? 'Waiting for Partner…' : 'Start Dual Draft'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* === DRAFT STAGES (Pass & Play: P1 -> P2 | Online: Simultaneous on Own Device) === */}
        {(stage === 'DRAFT_P1' || stage === 'DRAFT_P2') && (
          <div className="space-y-2 lg:space-y-3">
            <div className="war-panel chamfer-sm py-1.5 px-2.5 lg:p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                  Dual Draft · {activePlayerNum === 1 ? `${p1Meta.managerName} Picking` : `${p2Meta.managerName} Picking`}
                  {isOnlineDual && (
                    <span className="ml-2 text-text-muted font-normal">
                      (Opponent: {myPlayerNum === 1 ? p2XI.length : p1XI.length}/{squadSize})
                    </span>
                  )}
                </p>
                <p className="text-[10px] lg:text-xs text-text-muted">
                  {format} · Full Match · {scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'} · Same random country reel for both
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {!isOnlineDual && stage === 'DRAFT_P1' && p1XI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => setStage('DRAFT_P2')}
                    className="rounded-md bg-gold px-3 py-1 font-display text-[10px] lg:text-xs font-bold uppercase text-white cursor-pointer"
                  >
                    Hand Over to {p2Meta.managerName} →
                  </button>
                )}
                {((!isOnlineDual && stage === 'DRAFT_P2' && p2XI.length >= 11) || (isOnlineDual && activeXI.length >= 11)) && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrderTab(isOnlineDual ? myPlayerNum : 1)
                      setStage('ORDER')
                    }}
                    className="rounded-md bg-gold px-3 py-1 font-display text-[10px] lg:text-xs font-bold uppercase text-white cursor-pointer"
                  >
                    {isOnlineDual ? 'Arrange My XI →' : 'Arrange Both XIs →'}
                  </button>
                )}
                {!isJoining && (
                  <button
                    type="button"
                    onClick={handleBackToLobby}
                    className="rounded-md border border-war-border bg-war px-2.5 py-1 font-display text-[10px] lg:text-xs font-bold uppercase text-text-muted cursor-pointer"
                  >
                    Lobby
                  </button>
                )}
              </div>
            </div>

            <EraDraftPicker
              key={isOnlineDual ? `online-${myPlayerNum}` : stage}
              format={format}
              scoreBasis={scoreBasis}
              squadSize={squadSize}
              overseasCap={overseasCap}
              pickedXI={activeXI}
              enforceCreditCap={settings.enforceCreditCap}
              excludedIds={activeExcluded}
              eraSequence={eraSequence}
              onPickPlayer={(p) => pickFor(activePlayerNum, p)}
              onRemovePlayer={(id) => removeFor(activePlayerNum, id)}
              onOpenRecords={(p) => {
                setPopupPlayer(p)
                setPopupPickTarget(activePlayerNum)
              }}
              onAutoFill={() => autoFillFor(activePlayerNum)}
              onProceed={() => {
                if (isOnlineDual) {
                  setOrderTab(myPlayerNum)
                  setStage('ORDER')
                } else if (stage === 'DRAFT_P1') {
                  setStage('DRAFT_P2')
                } else {
                  setOrderTab(1)
                  setStage('ORDER')
                }
              }}
              proceedLabel={
                isOnlineDual
                  ? 'Arrange My XI →'
                  : stage === 'DRAFT_P1'
                    ? `Next: ${p2Meta.managerName} →`
                    : 'Arrange Both XIs →'
              }
              teamName={activePlayerNum === 1 ? p1Meta.name : p2Meta.name}
              managerName={activePlayerNum === 1 ? p1Meta.managerName : p2Meta.managerName}
              stadiumName={condition.pitchName}
            />
          </div>
        )}

        {/* === COMPACT ORDER STAGE === */}
        {stage === 'ORDER' && (
          <div className="space-y-2 lg:space-y-3.5">
            <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">Final Lineup Check</p>
                <h2 className="font-display text-lg sm:text-xl lg:text-2xl font-extrabold uppercase text-text-primary leading-tight">
                  {isOnlineDual ? `Order Your XI (${myPlayerNum === 1 ? p1Meta.name : p2Meta.name})` : 'Order Both XIs & Start Full Match'}
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayingXIPdf({
                      teamName: visibleOrderTab === 1 ? p1Meta.name : p2Meta.name,
                      managerName: visibleOrderTab === 1 ? p1Meta.managerName : p2Meta.managerName,
                      format,
                      stadiumName: condition.pitchName,
                      squad: visibleOrderTab === 1 ? p1XI : p2XI,
                      intent: visibleOrderTab === 1 ? p1Intent : p2Intent,
                      bowlPlan: visibleOrderTab === 1 ? p1BowlPlan : p2BowlPlan,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-gold bg-war px-2.5 py-1.5 lg:px-3.5 lg:py-2 font-display text-[10px] lg:text-xs font-bold uppercase text-gold hover:bg-turf-soft cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> {visibleOrderTab === 1 ? p1Meta.shortCode : p2Meta.shortCode} PDF
                </button>
                <button
                  type="button"
                  disabled={isOnlineDual && (myPlayerNum === 1 ? p1OrderReady : p2OrderReady)}
                  onClick={startFullMatch}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-4 py-1.5 lg:px-5 lg:py-2 font-display text-[11px] lg:text-sm font-extrabold uppercase text-white shadow-lg hover:bg-gold-bright disabled:opacity-60 cursor-pointer"
                >
                  {isOnlineDual ? (
                    (myPlayerNum === 1 ? p1OrderReady : p2OrderReady) ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Ready · Waiting for Opponent…
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Lock XI &amp; Ready
                      </>
                    )
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" /> Start Full Match
                    </>
                  )}
                </button>
              </div>
            </div>

            {isOnlineDual && (
              <div className="war-panel chamfer-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={p1OrderReady ? 'text-gold font-bold' : 'text-text-muted'}>
                  {p1Meta.managerName}: {p1OrderReady ? '✓ Ready' : `${p1XI.length}/${squadSize} drafting…`}
                </span>
                <span className={p2OrderReady ? 'text-gold font-bold' : 'text-text-muted'}>
                  {p2Meta.managerName}: {p2OrderReady ? '✓ Ready' : `${p2XI.length}/${squadSize} drafting…`}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {!isOnlineDual && ([1, 2] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setOrderTab(n)}
                  className={`px-3 py-1 rounded-md font-display text-[10px] lg:text-xs font-bold uppercase border cursor-pointer ${
                    orderTab === n ? 'bg-text-primary text-war border-text-primary' : 'bg-war border-war-border text-text-primary'
                  }`}
                >
                  {n === 1 ? p1Meta.name : p2Meta.name} ({n === 1 ? p1XI.length : p2XI.length})
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (visibleOrderTab === 1) setP1XI((prev) => autoOrderPlayingXI(prev, format))
                  else setP2XI((prev) => autoOrderPlayingXI(prev, format))
                }}
                className="ml-auto px-3 py-1 rounded-md border border-gold text-gold font-display text-[10px] lg:text-xs font-bold uppercase hover:bg-turf-soft cursor-pointer"
              >
                Auto-slot Best
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 lg:gap-4 items-start">
              <div className="sm:col-span-8 space-y-1">
                {(visibleOrderTab === 1 ? p1XI : p2XI).map((p, idx) => {
                  const fit = evaluateSlotFit(p, Math.min(11, idx + 1), format)
                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null) swapOrder(visibleOrderTab, dragIdx, idx)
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
                        <button type="button" onClick={() => swapOrder(visibleOrderTab, idx, idx - 1)} disabled={idx === 0} aria-label={`Move ${p.name} up`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 rounded"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => swapOrder(visibleOrderTab, idx, idx + 1)} disabled={idx >= (visibleOrderTab === 1 ? p1XI : p2XI).length - 1} aria-label={`Move ${p.name} down`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 rounded"><ArrowDown className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="sm:col-span-4 war-panel chamfer p-2.5 lg:p-4 space-y-2.5 lg:space-y-3.5">
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase text-gold">
                  Tactics ({visibleOrderTab === 1 ? p1Meta.managerName : p2Meta.managerName})
                </p>
                <div className="space-y-1">
                  <p className="text-[9px] lg:text-[10px] font-display uppercase text-text-muted">Batting Intent</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => {
                      const cur = visibleOrderTab === 1 ? p1Intent : p2Intent
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => (visibleOrderTab === 1 ? setP1Intent(i) : setP2Intent(i))}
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
                      const cur = visibleOrderTab === 1 ? p1BowlPlan : p2BowlPlan
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => (visibleOrderTab === 1 ? setP1BowlPlan(b) : setP2BowlPlan(b))}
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
                {!isJoining && (
                  <button
                    type="button"
                    onClick={() => launchMatchWith(p1XI, p2XI, p1Intent, p1BowlPlan, p2Intent, p2BowlPlan, isOnlineDual)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gold text-white font-display text-[11px] font-bold uppercase cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Rematch
                  </button>
                )}
                <button type="button" onClick={() => setAnalystOpen(true)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-text-primary text-war font-display text-[11px] font-bold uppercase cursor-pointer">
                  <Cpu className="h-3.5 w-3.5" /> Analyst Lab
                </button>
                {!isJoining && (
                  <button type="button" onClick={handleBackToLobby} className="px-3 py-1.5 rounded-lg border border-war-border bg-war font-display text-[11px] font-bold uppercase cursor-pointer">
                    New Dual
                  </button>
                )}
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
