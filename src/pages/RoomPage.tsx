import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Trophy, Users, Copy, Check, Play, Cpu, RotateCcw, Award, Lock, Unlock, UserX,
  ArrowUp, ArrowDown, GripVertical, Download, CheckCircle2, Clock, Link2, Share2, Wifi,
} from 'lucide-react'
import {
  ALL_IPL_TEAMS,
  buildConditionFromStadium,
  CLASSIC_IPL_TEAMS,
  DIFFICULTY_META,
  FORMAT_META,
  INDIA_STADIUMS,
  ROOM_TEAMS,
} from '../data/indiaConditions'
import { generateRandomEraSequence } from '../data/eraSquads'
import type {
  AnalystReport,
  BattingIntent,
  BowlingPlan,
  Difficulty,
  GameConfig,
  GameFormat,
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
import { ROLE_LABELS } from '../data/players'
import { downloadPlayingXIPdf } from '../utils/exportPlayingXIPdf'
import { generateRoomCode } from '../engine/rng'
import { runRoundRobinTournament } from '../engine/roomEngine'
import { buildAnalystReport } from '../engine/analystEngine'
import { Mascot3D } from '../components/Mascot3D'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import { WinProbChart } from '../components/WinProbChart'
import { MatchScorecard } from '../components/MatchScorecard'
import { StatsCorner } from '../components/StatsCorner'
import { AnalystLabModal } from '../components/AnalystLabModal'
import { EraDraftPicker } from '../components/EraDraftPicker'
import { DEFAULT_ROOM_SETTINGS, RoomGameSettingsPanel } from '../components/RoomGameSettingsPanel'
import type { RoomGameSettings } from '../data/types'
import { LiveScoreboardSim } from '../components/LiveScoreboardSim'
import { CelebrationBurst } from '../components/CelebrationBurst'
import { copyTextSafe, createRoomSync, type RoomSyncHandle, type SyncStatus } from '../utils/roomSync'

type RoomStage = 'LOBBY' | 'DRAFT' | 'ARRANGE' | 'PLAYING' | 'RESULTS'

interface RoomSeat {
  teamId: string
  playerName: string | null
  isHost?: boolean
  clientId?: string
  ready?: boolean
}

export function RoomPage() {
  const [params, setParams] = useSearchParams()
  const [roomCode, setRoomCode] = useState(params.get('room')?.toUpperCase() || generateRoomCode())
  const [copied, setCopied] = useState(false)
  const [humanName, setHumanName] = useState(params.get('name') || '')
  const [customTeamName, setCustomTeamName] = useState('')

  // Editable Room Capacity (2–10) & No-AI toggle!
  const [roomCapacity, setRoomCapacity] = useState<number>(() => {
    const raw = Number(params.get('cap'))
    return Number.isFinite(raw) && raw >= 2 && raw <= 10 ? raw : 6
  })
  const [fillWithAi, setFillWithAi] = useState<boolean>(() => params.get('ai') === '1')

  // Free-Pick Team Seats with Ready status: Host can edit capacity, kick players, and start ONLY once ALL are Ready!
  const [isHost] = useState<boolean>(() => params.get('join') !== '1')
  const [hasJoined, setHasJoined] = useState<boolean>(() => params.get('join') !== '1')
  const [joinNameInput, setJoinNameInput] = useState<string>(params.get('name') || '')
  const [joinError, setJoinError] = useState<string>('')
  const [hostDisplayName, setHostDisplayName] = useState<string>(params.get('host') || 'Host')
  const [eraSequence, setEraSequence] = useState<string[]>([])
  const [submittedXIs, setSubmittedXIs] = useState<Record<string, { xi: Player[]; intent: BattingIntent; bowlPlan: BowlingPlan; teamName?: string }>>({})
  const [xiSubmitted, setXiSubmitted] = useState<boolean>(false)
  const [clientId] = useState<string>(() => {
    if (params.get('join') !== '1') return 'host'
    const key = `chaseit-cid-${(params.get('room') || '').toUpperCase()}`
    try {
      const saved = window.sessionStorage.getItem(key)
      if (saved) return saved
      const fresh = `p-${Math.random().toString(36).slice(2, 9)}`
      window.sessionStorage.setItem(key, fresh)
      return fresh
    } catch {
      return `p-${Math.random().toString(36).slice(2, 9)}`
    }
  })
  const [seats, setSeats] = useState<RoomSeat[]>(() =>
    ROOM_TEAMS.map((t, i) => ({
      teamId: t.id,
      playerName: i === 0 ? (params.get('name') || 'Host') : null,
      isHost: i === 0,
      clientId: i === 0 ? 'host' : undefined,
      ready: false,
    })),
  )
  const [teamsConfirmed, setTeamsConfirmed] = useState(false)
  const [myTeamId, setMyTeamId] = useState<string>(ROOM_TEAMS[0].id)
  const [kickedNotice, setKickedNotice] = useState(false)
  const [roomFullNotice, setRoomFullNotice] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting')
  const [onlinePeers, setOnlinePeers] = useState<number>(0)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [trophyBurst, setTrophyBurst] = useState(0)
  const syncRef = useRef<RoomSyncHandle | null>(null)

  // Mandatory Pre-Room Settings
  const [scoreBasis, setScoreBasis] = useState<ScoreBasis>(
    (params.get('basis') as ScoreBasis) === 'ALL_TIME' ? 'ALL_TIME' : 'CURRENT_FORM',
  )
  const [format, setFormat] = useState<GameFormat>(
    (['T20', 'ODI', 'TEST', 'IPL'].includes(params.get('format') ?? '') ? params.get('format') : 'IPL') as GameFormat,
  )
  const [difficulty, setDifficulty] = useState<Difficulty>(
    (['EASY', 'MEDIUM', 'HARD'].includes(params.get('difficulty') ?? '') ? params.get('difficulty') : 'MEDIUM') as Difficulty,
  )
  const [stadiumId, setStadiumId] = useState<string>(() => {
    const p = params.get('stadium')
    return INDIA_STADIUMS.some((s) => s.id === p) && p ? p : INDIA_STADIUMS[0].id
  })
  const [settings, setSettings] = useState<RoomGameSettings>(DEFAULT_ROOM_SETTINGS)

  const [stage, setStage] = useState<RoomStage>('LOBBY')
  const [pickedXI, setPickedXI] = useState<Player[]>([])
  const [intent, setIntent] = useState<BattingIntent>('BALANCED')
  const [bowlPlan, setBowlPlan] = useState<BowlingPlan>('BALANCED')
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  const [tournament, setTournament] = useState<RoomTournamentResult | null>(null)
  const [liveMatchIdx, setLiveMatchIdx] = useState<number>(0)
  const [leagueSimIdx, setLeagueSimIdx] = useState<number>(0)
  const [leagueSimPct, setLeagueSimPct] = useState<number>(0)
  const [leagueSimLocked, setLeagueSimLocked] = useState<boolean>(false)
  const [showQualifiers, setShowQualifiers] = useState<boolean>(false)
  const [leagueFilter, setLeagueFilter] = useState<'ALL' | 'MINE'>('ALL')
  const [expandedLeagueId, setExpandedLeagueId] = useState<string | null>(null)
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0)
  const [roomAnalyst, setRoomAnalyst] = useState<AnalystReport | null>(null)
  const [analystOpen, setAnalystOpen] = useState(false)
  const [roomKeyMatch, setRoomKeyMatch] = useState<RoomTournamentResult['matches'][0] | null>(null)
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)
  const [syncedMembers, setSyncedMembers] = useState<number>(1)

  const condition = useMemo(() => buildConditionFromStadium(stadiumId), [stadiumId])

  // Visible seats strictly respect Room Capacity (2–10)!
  const activeSeats = useMemo(() => seats.slice(0, roomCapacity), [seats, roomCapacity])
  const joinedHumanSeats = useMemo(() => activeSeats.filter((s) => Boolean(s.playerName)), [activeSeats])
  const unreadyCount = useMemo(() => joinedHumanSeats.filter((s) => !s.ready).length, [joinedHumanSeats])
  const mySeat = useMemo(() => activeSeats.find((s) => s.clientId === clientId), [activeSeats, clientId])
  const expectedTeamsCount = fillWithAi ? roomCapacity : joinedHumanSeats.length
  const allReadyToStart = joinedHumanSeats.length > 0 && unreadyCount === 0 && expectedTeamsCount >= 2

  // Active participating teams (when fillWithAi is OFF => ZERO AI teams!)
  // Every seat gets a guaranteed UNIQUE `id` so no two teams can ever merge or overwrite!
  const roomRoster: RoomTeamMeta[] = useMemo(() => {
    const chosenSeats = fillWithAi ? activeSeats : joinedHumanSeats
    return chosenSeats.map((seat, i) => {
      const base = ALL_IPL_TEAMS.find((t) => t.id === seat.teamId) ?? ROOM_TEAMS[i % ROOM_TEAMS.length]
      const uniqueId = `${base.id}-s${i}`
      const isMe = seat.clientId === clientId
      const displayMgr = isMe && humanName.trim() ? humanName.trim() : seat.playerName
      if (displayMgr) {
        if (format === 'IPL') return { ...base, id: uniqueId, managerName: displayMgr, isHuman: true }
        const label = isMe ? (customTeamName.trim() || `${displayMgr} XI`) : `${displayMgr} XI`
        const code = label.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || base.shortCode
        return { ...base, id: uniqueId, name: label, shortCode: code, managerName: displayMgr, isHuman: true }
      }
      if (format === 'IPL') return { ...base, id: uniqueId, managerName: 'AI', isHuman: false }
      return { ...base, id: uniqueId, name: `AI Team ${i + 1}`, shortCode: `AI${i + 1}`, managerName: 'AI', isHuman: false }
    })
  }, [activeSeats, joinedHumanSeats, fillWithAi, clientId, humanName, customTeamName, format])

  // Always keep a fresh ref of room state so WebRTC/BroadcastChannel listeners never close/reopen!
  const latestRef = useRef({
    seats,
    teamsConfirmed,
    roomCapacity,
    fillWithAi,
    humanName,
    myTeamId,
    format,
    difficulty,
    scoreBasis,
    stadiumId,
    settings,
    stage,
    hasJoined,
    eraSequence,
    submittedXIs,
    customTeamName,
  })
  latestRef.current = {
    seats,
    teamsConfirmed,
    roomCapacity,
    fillWithAi,
    humanName,
    myTeamId,
    format,
    difficulty,
    scoreBasis,
    stadiumId,
    settings,
    stage,
    hasJoined,
    eraSequence,
    submittedXIs,
    customTeamName,
  }

  function sendSnapshot(overrides?: Partial<typeof latestRef.current>) {
    const st = { ...latestRef.current, ...overrides }
    syncRef.current?.send({
      type: 'STATE_SNAPSHOT',
      seats: st.seats,
      confirmed: st.teamsConfirmed,
      capacity: st.roomCapacity,
      fillWithAi: st.fillWithAi,
      format: st.format,
      difficulty: st.difficulty,
      scoreBasis: st.scoreBasis,
      stadiumId: st.stadiumId,
      settings: st.settings,
      stage: st.stage,
      hostName: st.humanName.trim() || 'Host',
      eraSequence: st.eraSequence,
    })
    setSyncedMembers(st.seats.slice(0, st.roomCapacity).filter((s) => Boolean(s.playerName)).length)
  }

  // Stable Cross-Device WebRTC (PeerJS) + Same-Device BroadcastChannel Sync
  useEffect(() => {
    const handle = createRoomSync({
      namespace: 'room',
      roomCode,
      isHost,
      onStatus: setSyncStatus,
      onPeerCount: setOnlinePeers,
      onMessage: (msg) => {
        const cur = latestRef.current
        if (msg.type === '__SYNC_READY__') {
          if (isHost) {
            sendSnapshot()
          } else if (!kickedNotice && cur.hasJoined && cur.humanName.trim()) {
            handle.send({
              type: 'JOIN',
              clientId,
              name: cur.humanName.trim(),
              teamId: cur.myTeamId,
            })
          }
          return
        }

        if (msg.type === 'STATE_SNAPSHOT' && !isHost) {
          if (typeof msg.hostName === 'string' && msg.hostName.trim()) setHostDisplayName(msg.hostName.trim())
          if (Array.isArray(msg.eraSequence) && msg.eraSequence.length > 0) {
            setEraSequence(msg.eraSequence as string[])
          }
          if (Array.isArray(msg.seats)) {
            const incomingSeats = msg.seats as RoomSeat[]
            setSeats(incomingSeats)
            const mine = incomingSeats.find((s) => s.clientId === clientId)
            if (mine) setMyTeamId(mine.teamId)
            const cap = typeof msg.capacity === 'number' ? msg.capacity : cur.roomCapacity
            setSyncedMembers(incomingSeats.slice(0, cap).filter((s) => Boolean(s.playerName)).length)
          }
          setTeamsConfirmed(Boolean(msg.confirmed))
          if (typeof msg.capacity === 'number') setRoomCapacity(msg.capacity)
          if (typeof msg.fillWithAi === 'boolean') setFillWithAi(msg.fillWithAi)
          if (typeof msg.format === 'string') setFormat(msg.format as GameFormat)
          if (typeof msg.difficulty === 'string') setDifficulty(msg.difficulty as Difficulty)
          if (typeof msg.scoreBasis === 'string') setScoreBasis(msg.scoreBasis as ScoreBasis)
          if (typeof msg.stadiumId === 'string') setStadiumId(msg.stadiumId)
          if (msg.settings && typeof msg.settings === 'object') setSettings(msg.settings as RoomGameSettings)
          if (cur.hasJoined && msg.stage === 'DRAFT' && cur.stage === 'LOBBY') {
            setPickedXI([])
            setXiSubmitted(false)
            setTournament(null)
            setStage('DRAFT')
          }
        } else if (msg.type === 'KICK' && msg.clientId === clientId && !isHost) {
          setKickedNotice(true)
        } else if (msg.type === 'ROOM_FULL' && msg.clientId === clientId && !isHost) {
          setRoomFullNotice(true)
        } else if (msg.type === 'START_DRAFT' && !isHost) {
          if (Array.isArray(msg.eraSequence) && msg.eraSequence.length > 0) {
            setEraSequence(msg.eraSequence as string[])
          }
          if (!cur.hasJoined) return
          setCountdown(3)
          window.setTimeout(() => setCountdown(2), 750)
          window.setTimeout(() => setCountdown(1), 1500)
          window.setTimeout(() => {
            setCountdown(null)
            setPickedXI([])
            setXiSubmitted(false)
            setTournament(null)
            setStage('DRAFT')
          }, 2250)
        } else if (msg.type === 'PLAYER_XI_SUBMIT' && isHost) {
          const gId = String(msg.clientId || '')
          if (!gId || !Array.isArray(msg.xi)) return
          setSubmittedXIs((prev) => ({
            ...prev,
            [gId]: {
              xi: msg.xi as Player[],
              intent: (typeof msg.intent === 'string' ? msg.intent : 'BALANCED') as BattingIntent,
              bowlPlan: (typeof msg.bowlPlan === 'string' ? msg.bowlPlan : 'BALANCED') as BowlingPlan,
              teamName: typeof msg.teamName === 'string' ? msg.teamName : undefined,
            },
          }))
        } else if (msg.type === 'TOURNAMENT_RESULT' && !isHost) {
          if (msg.tournament) {
            setTournament(msg.tournament as RoomTournamentResult)
            if (msg.roomAnalyst) setRoomAnalyst(msg.roomAnalyst as AnalystReport)
            if (msg.roomKeyMatch) setRoomKeyMatch(msg.roomKeyMatch as RoomTournamentResult['matches'][0])
            setLiveMatchIdx(0)
            setLeagueSimIdx(0)
            setLeagueSimPct(0)
            setLeagueSimLocked(false)
            setShowQualifiers(false)
            setExpandedLeagueId(null)
            setActiveMatchIdx(0)
            setStage('PLAYING')
          }
        } else if (msg.type === 'JOIN' && isHost) {
          const guestId = String(msg.clientId || '')
          const guestName = String(msg.name || 'Player').slice(0, 24)
          const reqTeam = String(msg.teamId || '')
          if (!guestId) return
          setSeats((prev) => {
            const exists = prev.findIndex((s) => s.clientId === guestId)
            if (exists >= 0) {
              const next = prev.map((s, k) => (k === exists ? { ...s, playerName: guestName } : s))
              window.setTimeout(() => sendSnapshot({ seats: next }), 0)
              return next
            }
            const cap = cur.roomCapacity
            const freePref = prev.slice(0, cap).findIndex((s) => !s.playerName && s.teamId === reqTeam)
            const freeAny = freePref >= 0 ? freePref : prev.slice(0, cap).findIndex((s) => !s.playerName)
            if (freeAny < 0) {
              handle.send({ type: 'ROOM_FULL', clientId: guestId })
              return prev
            }
            const next = prev.map((s, k) => (k === freeAny ? { ...s, playerName: guestName, clientId: guestId, ready: false } : s))
            window.setTimeout(() => sendSnapshot({ seats: next }), 0)
            return next
          })
        } else if (msg.type === 'UPDATE_NAME' && isHost) {
          const gId = String(msg.clientId || '')
          const gName = String(msg.name || 'Player').slice(0, 24)
          setSeats((prev) => {
            const next = prev.map((s) => (s.clientId === gId ? { ...s, playerName: gName } : s))
            window.setTimeout(() => sendSnapshot({ seats: next }), 0)
            return next
          })
        } else if (msg.type === 'SWITCH_TEAM' && isHost) {
          const gId = String(msg.clientId || '')
          const newTeamId = String(msg.newTeamId || '')
          setSeats((prev) => {
            const myIdx = prev.findIndex((s) => s.clientId === gId)
            if (myIdx < 0) return prev
            const oldTeamId = prev[myIdx].teamId
            const otherIdx = prev.findIndex((s, i) => i !== myIdx && s.teamId === newTeamId)
            if (otherIdx >= 0 && prev[otherIdx].playerName) return prev
            const next = prev.map((s, i) => {
              if (i === myIdx) return { ...s, teamId: newTeamId, ready: false }
              if (i === otherIdx) return { ...s, teamId: oldTeamId }
              return s
            })
            window.setTimeout(() => sendSnapshot({ seats: next }), 0)
            return next
          })
        } else if (msg.type === 'READY_TOGGLE' && isHost) {
          const gId = String(msg.clientId || '')
          setSeats((prev) => {
            const next = prev.map((s) => (s.clientId === gId ? { ...s, ready: Boolean(msg.ready) } : s))
            window.setTimeout(() => sendSnapshot({ seats: next }), 0)
            return next
          })
        }
      },
    })
    syncRef.current = handle
    return () => {
      handle.destroy()
      syncRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, isHost, clientId])

  // Host broadcasts lobby setting changes live to all joined guests
  useEffect(() => {
    if (!isHost || stage !== 'LOBBY') return
    sendSnapshot()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, stage, format, difficulty, scoreBasis, stadiumId, settings, roomCapacity, fillWithAi, teamsConfirmed])

  // Sync name updates smoothly (debounced) for both Host & Guest
  useEffect(() => {
    const trimmed = humanName.trim()
    if (!trimmed || (!isHost && !hasJoined)) return
    const timer = window.setTimeout(() => {
      if (isHost) {
        setSeats((prev) => {
          const next = prev.map((s, i) => (i === 0 ? { ...s, playerName: trimmed } : s))
          sendSnapshot({ seats: next })
          return next
        })
      } else {
        syncRef.current?.send({ type: 'UPDATE_NAME', clientId, name: trimmed })
      }
    }, 350)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [humanName, isHost, hasJoined, clientId])

  function submitJoinRoom(e?: React.FormEvent) {
    e?.preventDefault()
    const clean = joinNameInput.trim().slice(0, 24)
    if (!clean) {
      setJoinError('Please enter your name to join the room.')
      return
    }
    setJoinError('')
    setHumanName(clean)
    setHasJoined(true)
    syncRef.current?.send({
      type: 'JOIN',
      clientId,
      name: clean,
      teamId: myTeamId,
    })
  }

  // Trigger big celebration confetti when landing on final trophy results!
  useEffect(() => {
    if (stage === 'RESULTS') setTrophyBurst((k) => k + 1)
  }, [stage])

  function broadcastSeats(nextSeats: RoomSeat[], confirmed = teamsConfirmed, cap = roomCapacity, ai = fillWithAi) {
    sendSnapshot({ seats: nextSeats, teamsConfirmed: confirmed, roomCapacity: cap, fillWithAi: ai })
  }

  function handleCapacityChange(nextCap: number) {
    if (!isHost || teamsConfirmed) return
    const clamped = Math.max(2, Math.min(10, nextCap))
    setRoomCapacity(clamped)
    broadcastSeats(seats, teamsConfirmed, clamped, fillWithAi)
  }

  function handleToggleFillAi() {
    if (!isHost || teamsConfirmed) return
    const nextAi = !fillWithAi
    setFillWithAi(nextAi)
    broadcastSeats(seats, teamsConfirmed, roomCapacity, nextAi)
  }

  function handleToggleReady(seatIdx?: number) {
    if (seatIdx !== undefined) {
      if (!isHost && seats[seatIdx]?.clientId !== clientId) return
      const target = seats[seatIdx]
      if (!isHost && target?.clientId === clientId) {
        syncRef.current?.send({ type: 'READY_TOGGLE', clientId, ready: !target.ready })
        return
      }
      setSeats((prev) => {
        const next = prev.map((s, i) => (i === seatIdx ? { ...s, ready: !s.ready } : s))
        broadcastSeats(next)
        return next
      })
      return
    }
    const nextVal = !(mySeat?.ready)
    if (isHost) {
      setSeats((prev) => {
        const next = prev.map((s) => (s.clientId === clientId ? { ...s, ready: nextVal } : s))
        broadcastSeats(next)
        return next
      })
    } else {
      syncRef.current?.send({ type: 'READY_TOGGLE', clientId, ready: nextVal })
    }
  }

  function handleSwitchMyTeam(newTeamId: string) {
    if (teamsConfirmed) return
    const takenByOther = activeSeats.some((s) => s.teamId === newTeamId && s.playerName && s.clientId !== clientId)
    if (takenByOther) return
    setMyTeamId(newTeamId)
    if (isHost) {
      setSeats((prev) => {
        const myIdx = prev.findIndex((s) => s.clientId === clientId)
        if (myIdx < 0) return prev
        const oldTeamId = prev[myIdx].teamId
        const otherIdx = prev.findIndex((s, i) => i !== myIdx && s.teamId === newTeamId)
        if (otherIdx >= 0 && prev[otherIdx].playerName) return prev
        const next = prev.map((s, i) => {
          if (i === myIdx) return { ...s, teamId: newTeamId }
          // Cleanly swap old team into the empty/AI seat so zero duplicate teamIds exist!
          if (i === otherIdx) return { ...s, teamId: oldTeamId }
          return s
        })
        broadcastSeats(next)
        return next
      })
    } else {
      syncRef.current?.send({ type: 'SWITCH_TEAM', clientId, newTeamId })
    }
  }

  function handleHostKick(seatIndex: number) {
    if (!isHost || seatIndex === 0) return
    const kickedClient = seats[seatIndex]?.clientId
    if (kickedClient) {
      syncRef.current?.send({ type: 'KICK', clientId: kickedClient })
    }
    setSeats((prev) => {
      const next = prev.map((s, i) => (i === seatIndex ? { ...s, playerName: null, clientId: undefined, ready: false } : s))
      broadcastSeats(next)
      return next
    })
  }

  function handleAddLocalFriend() {
    if (teamsConfirmed) return
    const freeIdx = seats.slice(0, roomCapacity).findIndex((s) => !s.playerName)
    if (freeIdx < 0) return
    const friendName = window.prompt(`Enter player name joining this room (${joinedHumanSeats.length}/${roomCapacity}):`)?.trim()
    if (!friendName) return
    setSeats((prev) => {
      const next = prev.map((s, i) =>
        i === freeIdx ? { ...s, playerName: friendName, clientId: `local-${Date.now()}`, ready: false } : s,
      )
      broadcastSeats(next)
      return next
    })
  }

  function handleSeatTeamChange(seatIndex: number, newTeamId: string) {
    if (teamsConfirmed) return
    setSeats((prev) => {
      const usedElsewhere = prev.slice(0, roomCapacity).some((s, i) => i !== seatIndex && s.teamId === newTeamId)
      if (usedElsewhere) return prev
      const next = prev.map((s, i) => (i === seatIndex ? { ...s, teamId: newTeamId } : s))
      broadcastSeats(next)
      return next
    })
  }

  function toggleConfirmTeams() {
    if (!isHost) return
    if (!allReadyToStart && !teamsConfirmed) return
    const nextVal = !teamsConfirmed
    setTeamsConfirmed(nextVal)
    broadcastSeats(seats, nextVal)
  }

  const pickedIds = useMemo(() => new Set(pickedXI.map((p) => p.id)), [pickedXI])
  const overseasCount = pickedXI.filter((p) => p.isOverseas).length
  const squadSize = FORMAT_META[format].squadSize
  const overseasCap = FORMAT_META[format].overseasCap
  const creditsUsed = getCreditsUsed(pickedXI)

  // Free-pick handled via handleSwitchMyTeam / handleSeatTeamChange above!

  function swapSlots(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= pickedXI.length || to >= pickedXI.length) return
    const copy = [...pickedXI]
    ;[copy[from], copy[to]] = [copy[to], copy[from]]
    setPickedXI(copy)
  }

  function startRoomDraft() {
    if (!allReadyToStart) return
    const freshSeq = generateRandomEraSequence(Math.max(squadSize + 8, 20))
    setEraSequence(freshSeq)
    setSubmittedXIs({})
    setXiSubmitted(false)
    setSeats((prev) => prev.map((s, i) => (i === 0 ? { ...s, playerName: humanName.trim() || 'Player' } : s)))
    setParams({ room: roomCode, format, difficulty, basis: scoreBasis, stadium: stadiumId, cap: String(roomCapacity), ai: fillWithAi ? '1' : '0', host: humanName.trim() || 'Host' })
    syncRef.current?.send({ type: 'START_DRAFT', eraSequence: freshSeq })
    setCountdown(3)
    window.setTimeout(() => setCountdown(2), 750)
    window.setTimeout(() => setCountdown(1), 1500)
    window.setTimeout(() => {
      setCountdown(null)
      setPickedXI([])
      setTournament(null)
      setStage('DRAFT')
      sendSnapshot({ stage: 'DRAFT', eraSequence: freshSeq })
    }, 2250)
  }

  function simulateAll10RoundRobin(userXI: Player[]) {
    if (roomRoster.length < 2) return
    if (!isHost) {
      // Guests submit their real drafted XI to the Host so every player plays with their actual squad!
      syncRef.current?.send({
        type: 'PLAYER_XI_SUBMIT',
        clientId,
        xi: userXI.slice(0, squadSize),
        intent,
        bowlPlan,
        teamName: customTeamName.trim() || undefined,
      })
      setXiSubmitted(true)
      return
    }
    const config: GameConfig = {
      mode: 'ROOM',
      format,
      difficulty,
      scoreBasis,
      condition,
      roomCode,
      settings,
    }
    const orderedUser = userXI.slice(0, 11)
    const takenIds = new Set(orderedUser.map((p) => p.id))
    const chosenSeats = fillWithAi ? activeSeats : joinedHumanSeats
    // Pre-reserve all submitted guest players so AI teams never duplicate human picks
    for (const seat of chosenSeats) {
      const sub = seat.clientId ? submittedXIs[seat.clientId] : undefined
      if (sub) {
        for (const pl of sub.xi.slice(0, 11)) takenIds.add(pl.id)
      }
    }
    const teams: TeamSetup[] = roomRoster.map((meta, idx) => {
      if (idx === 0) {
        return { meta, xi: orderedUser, intent, bowlPlan }
      }
      const seat = chosenSeats[idx]
      const submitted = seat?.clientId ? submittedXIs[seat.clientId] : undefined
      if (submitted && submitted.xi.length >= 11) {
        return {
          meta: submitted.teamName && format !== 'IPL' ? { ...meta, name: submitted.teamName } : meta,
          xi: submitted.xi.slice(0, 11),
          intent: submitted.intent,
          bowlPlan: submitted.bowlPlan,
        }
      }
      const aiXI = buildAiPlayingXI(scoreBasis, format, difficulty, condition, `${roomCode}-t-${idx}`, takenIds)
      for (const pl of aiXI) takenIds.add(pl.id)
      return { meta, xi: aiXI, intent: 'BALANCED', bowlPlan: 'BALANCED' }
    })

    // Balanced Round-Robin Tournament for ANY team count (2–10, NO AI if toggled off!)
    const result = runRoundRobinTournament(teams, config, `${roomCode}-${Date.now().toString(36).slice(-4)}`)
    setTournament(result)
    setLiveMatchIdx(0)
    setLeagueSimIdx(0)
    setLeagueSimPct(0)
    setLeagueSimLocked(false)
    setShowQualifiers(false)
    setExpandedLeagueId(null)
    setActiveMatchIdx(0)

    const userTeam = teams[0]
    const oppId = result.champion.teamId === userTeam.meta.id ? result.runnerUp.teamId : result.champion.teamId
    const oppTeam = teams.find((t) => t.meta.id === oppId) ?? teams[1]
    const keyMatch =
      result.matches.find(
        (m) =>
          (m.teamAId === userTeam.meta.id && m.teamBId === oppTeam.meta.id) ||
          (m.teamBId === userTeam.meta.id && m.teamAId === oppTeam.meta.id),
      ) ?? result.matches[0]
    const builtAnalyst = buildAnalystReport(userTeam, oppTeam, keyMatch, config)
    setRoomKeyMatch(keyMatch)
    setRoomAnalyst(builtAnalyst)
    setStage('PLAYING')
    // Broadcast exact same tournament to all joined devices!
    syncRef.current?.send({
      type: 'TOURNAMENT_RESULT',
      tournament: result,
      roomKeyMatch: keyMatch,
      roomAnalyst: builtAnalyst,
    })
  }

  function pickPlayer(p: Player) {
    if (pickedXI.length >= squadSize || pickedIds.has(p.id)) return
    if (creditsUsed + p.credits > TEAM_CREDIT_BUDGET) return
    if (overseasCap !== null && p.isOverseas && overseasCount >= overseasCap) return
    setPickedXI([...pickedXI, p])
  }

  function removePlayer(id: string) {
    setPickedXI((prev) => prev.filter((p) => p.id !== id))
  }

  function quickAutoDraftAndSimulate() {
    const xi = buildAiPlayingXI(scoreBasis, format, difficulty, condition, `${roomCode}-quick-user`)
    setPickedXI(xi)
    setStage('ARRANGE')
  }

  const inviteUrl = useMemo(() => {
    const q = new URLSearchParams({
      room: roomCode,
      join: '1',
      format,
      difficulty,
      basis: scoreBasis,
      stadium: stadiumId,
      cap: String(roomCapacity),
      ai: fillWithAi ? '1' : '0',
      host: humanName.trim() || 'Host',
    })
    return `${window.location.origin}/room?${q.toString()}`
  }, [roomCode, format, difficulty, scoreBasis, stadiumId, roomCapacity, fillWithAi, humanName])

  async function copyLink() {
    await copyTextSafe(inviteUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  async function shareLink() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join my Chase It Room (${roomCode})`,
          text: `Join my ${format} cricket room on Chase It! Room Code: ${roomCode}`,
          url: inviteUrl,
        })
        return
      } catch {
        // User cancelled or unsupported — fall back to copy
      }
    }
    await copyLink()
  }

  const leagueAllDone = Boolean(tournament && leagueSimIdx >= tournament.matches.length)

  // Fast 1-second per-match animated league simulation (strictly local to each player!)
  useEffect(() => {
    if (stage !== 'PLAYING' || showQualifiers || !tournament || leagueAllDone) return

    const DURATION_MS = 900
    const HOLD_WON_MS = 100
    const TICK_MS = 50
    const start = Date.now()
    setLeagueSimPct(0)
    setLeagueSimLocked(false)

    let holdTimer = 0
    const iv = window.setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, Math.round((elapsed / DURATION_MS) * 100))
      setLeagueSimPct(pct)
      if (elapsed >= DURATION_MS) {
        window.clearInterval(iv)
        setLeagueSimLocked(true)
        holdTimer = window.setTimeout(() => {
          setLeagueSimIdx((idx) => idx + 1)
        }, HOLD_WON_MS)
      }
    }, TICK_MS)

    return () => {
      window.clearInterval(iv)
      window.clearTimeout(holdTimer)
    }
  }, [stage, showQualifiers, tournament, leagueSimIdx, leagueAllDone])

  const inspectedMatch = tournament?.matches[activeMatchIdx]
  const inspectedTeamA = inspectedMatch ? tournament?.standings.find((s) => s.teamId === inspectedMatch.teamAId) : undefined
  const inspectedTeamB = inspectedMatch ? tournament?.standings.find((s) => s.teamId === inspectedMatch.teamBId) : undefined

  const isCockpitStage = stage === 'PLAYING' || stage === 'DRAFT'

  // === CLEAN NAME-ENTRY JOIN GATE FOR SHARED ROOM LINKS ===
  if (!isHost && !hasJoined) {
    return (
      <main id="main" className="min-h-dvh bg-transparent py-8 px-4 flex items-center justify-center">
        <form onSubmit={submitJoinRoom} className="war-panel chamfer p-5 sm:p-7 max-w-md w-full space-y-4">
          <div className="text-center space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-gold px-3 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider text-white">
              <Users className="h-3.5 w-3.5" /> Room Invite · {roomCode}
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-text-primary">
              Join {hostDisplayName}&apos;s Room
            </h1>
            <p className="text-xs text-text-muted">
              {format} · {scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'} · Up to {roomCapacity} players · Same random country reel for all
            </p>
          </div>

          <div className="flex justify-center">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-display text-[10px] font-bold uppercase border ${syncStatus === 'connected' ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
              <Wifi className="h-3 w-3" /> {syncStatus === 'connected' ? 'Connected to Room' : syncStatus === 'connecting' ? 'Connecting to Room…' : 'Local / Retrying'}
            </span>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="room-join-name" className="block font-display text-[11px] font-bold uppercase tracking-widest text-gold">
              Enter Your Name
            </label>
            <input
              id="room-join-name"
              type="text"
              autoFocus
              maxLength={24}
              value={joinNameInput}
              onChange={(e) => {
                setJoinNameInput(e.target.value)
                if (joinError) setJoinError('')
              }}
              placeholder="e.g. Virat"
              className="w-full bg-war border border-war-border focus:border-gold outline-none px-3.5 py-2.5 text-sm text-text-primary rounded-md"
            />
            {joinError && <p className="text-[11px] font-semibold text-gold">{joinError}</p>}
          </div>

          <button
            type="submit"
            className="w-full ci-cta-glow inline-flex items-center justify-center gap-1.5 rounded-lg bg-gold py-2.5 font-display text-sm font-extrabold uppercase tracking-wider text-white hover:bg-gold-bright cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" /> Join Room
          </button>
        </form>
      </main>
    )
  }

  return (
    <main
      id="main"
      className={
        isCockpitStage
          ? 'min-h-dvh bg-transparent py-1 lg:py-3 px-1.5 sm:px-3 lg:px-4'
          : 'min-h-dvh bg-transparent py-2 lg:py-6 px-2 sm:px-4 lg:px-6'
      }
    >
      <div className={`mx-auto max-w-7xl ${isCockpitStage ? 'space-y-1.5 lg:space-y-3' : 'space-y-2 lg:space-y-4'}`}>
        {/* Dramatic 3 -> 2 -> 1 -> PLAY! Start Countdown Overlay */}
        {countdown !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-text-primary/55 backdrop-blur-sm pointer-events-none">
            <div key={countdown} className="ci-countdown text-center">
              <p className="font-display text-8xl sm:text-[10rem] font-black text-white hero-title-shadow leading-none">
                {countdown}
              </p>
              <p className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-[0.25em] text-[#FF93BF]">
                Get Ready to Draft!
              </p>
            </div>
          </div>
        )}

        {/* === COMPACT HORIZONTAL LOBBY === */}
        {stage === 'LOBBY' && (
          <div className="space-y-2 lg:space-y-3.5">
            {kickedNotice && (
              <div className="war-panel chamfer-sm p-2.5 border-gold bg-turf-soft text-center text-xs font-display font-bold uppercase text-gold">
                You were removed from this room by the Host.
              </div>
            )}
            {roomFullNotice && (
              <div className="war-panel chamfer-sm p-2.5 border-gold bg-turf-soft text-center text-xs font-display font-bold uppercase text-gold">
                This room is currently full ({roomCapacity}/{roomCapacity}). Ask the Host to raise capacity.
              </div>
            )}
            <div className="ci-rise war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold flex flex-wrap items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  Lobby · {joinedHumanSeats.length}/{roomCapacity} · {fillWithAi ? 'AI ON' : 'No AI'}
                  <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[9px] border ${syncStatus === 'connected' ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}>
                    <Wifi className="h-2.5 w-2.5" />
                    {syncStatus === 'connected'
                      ? isHost
                        ? `Live${onlinePeers > 0 ? ` (${onlinePeers})` : ''}`
                        : 'Connected'
                      : syncStatus === 'connecting'
                        ? 'Connecting…'
                        : 'Local Sync'}
                  </span>
                </p>
                <h1 className="font-display text-lg sm:text-xl lg:text-3xl font-bold uppercase leading-tight">
                  Pick Team, Ready Up &amp; Play
                </h1>
                <p className="text-[10px] lg:text-xs text-text-muted">
                  Code: <strong className="text-gold tracking-[0.15em]">{roomCode}</strong> · {syncedMembers} synced · {unreadyCount === 0 ? 'All Ready!' : `${unreadyCount} waiting`}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {isHost && (
                  <button type="button" onClick={() => setRoomCode(generateRoomCode())} className="px-2.5 py-1.5 bg-war-elevated border border-war-border text-[10px] lg:text-xs font-display font-bold uppercase cursor-pointer chamfer-sm">
                    New Code
                  </button>
                )}
                {isHost && (
                  <button
                    type="button"
                    onClick={handleAddLocalFriend}
                    disabled={teamsConfirmed || joinedHumanSeats.length >= roomCapacity}
                    className="px-2.5 py-1.5 bg-text-primary text-war text-[10px] lg:text-xs font-display font-bold uppercase chamfer-sm disabled:opacity-40"
                  >
                    + Player ({joinedHumanSeats.length}/{roomCapacity})
                  </button>
                )}
                <button type="button" onClick={copyLink} className="ci-cta-glow inline-flex items-center gap-1 px-2.5 py-1.5 bg-gold text-white text-[10px] lg:text-xs font-display font-bold uppercase chamfer-sm">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied!' : 'Copy Link'}
                </button>
                <button type="button" onClick={shareLink} className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-war-elevated border border-gold text-gold text-[10px] lg:text-xs font-display font-bold uppercase chamfer-sm">
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
              </div>
            </div>

            {/* Slim Copyable Invite URL Box */}
            <div className="war-panel chamfer-sm py-1.5 px-2.5 lg:p-3 flex flex-wrap items-center gap-2">
              <Link2 className="h-3.5 w-3.5 text-gold shrink-0" />
              <input
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Room invite link"
                className="flex-1 min-w-[160px] bg-war border border-war-border px-2.5 py-1 text-[10px] lg:text-xs font-mono text-text-primary chamfer-sm"
              />
              <button
                type="button"
                onClick={copyLink}
                className="px-2.5 py-1 bg-text-primary text-war font-display text-[10px] font-bold uppercase chamfer-sm shrink-0"
              >
                {copied ? 'Copied ✓' : 'Copy URL'}
              </button>
            </div>

            {/* Compact Capacity (2–10), No-AI Mode & Personal Ready Control */}
            <div className="war-panel chamfer p-2.5 lg:p-4 grid grid-cols-1 sm:grid-cols-12 gap-2 lg:gap-3 items-center">
              <div className="sm:col-span-5 space-y-1">
                <p className="font-display text-[10px] font-bold uppercase tracking-widest text-gold">
                  Capacity (2–10)
                </p>
                <div className="flex flex-wrap gap-1">
                  {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      disabled={!isHost || teamsConfirmed}
                      onClick={() => handleCapacityChange(cap)}
                      className={`h-7 w-7 font-display text-[11px] font-bold chamfer-sm border disabled:opacity-50 ${
                        roomCapacity === cap ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border hover:border-gold'
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-4 space-y-1">
                <p className="font-display text-[10px] font-bold uppercase tracking-widest text-text-muted">Empty Seats</p>
                <button
                  type="button"
                  disabled={!isHost || teamsConfirmed}
                  onClick={handleToggleFillAi}
                  className={`w-full py-1.5 px-2.5 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                    !fillWithAi ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border hover:border-gold'
                  }`}
                >
                  {fillWithAi ? 'Fill with AI (ON)' : 'No AI — Humans Only'}
                </button>
              </div>

              <div className="sm:col-span-3 space-y-1">
                <p className="font-display text-[10px] font-bold uppercase tracking-widest text-text-muted">Your Status</p>
                <button
                  type="button"
                  onClick={() => handleToggleReady()}
                  className={`w-full inline-flex items-center justify-center gap-1 py-1.5 px-2.5 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border ${
                    mySeat?.ready ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-gold hover:bg-turf-soft'
                  }`}
                >
                  {mySeat?.ready ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                  {mySeat?.ready ? 'Ready!' : 'Click Ready'}
                </button>
              </div>
            </div>

            {/* Human name + 15 IPL teams selector */}
            <div className="war-panel chamfer p-2.5 lg:p-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 lg:gap-3 items-center">
                <div className="sm:col-span-4">
                  <label htmlFor="room-human-name" className="block font-display text-[10px] font-bold uppercase tracking-widest text-turf-bright mb-1">
                    Your Name
                  </label>
                  <input
                    id="room-human-name"
                    type="text"
                    value={humanName}
                    onChange={(e) => setHumanName(e.target.value)}
                    placeholder="Enter your name…"
                    className="w-full bg-war border border-war-border px-2.5 py-1.5 text-xs lg:text-sm chamfer-sm"
                  />
                </div>
                <div className="sm:col-span-8">
                  {format === 'IPL' ? (
                    <>
                      <p className="font-display text-[10px] font-bold uppercase tracking-widest text-gold mb-1">
                        Pick Team (15 IPL Teams)
                      </p>
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5">
                        {ALL_IPL_TEAMS.map((t) => {
                          const ownerSeat = seats.find((s) => s.teamId === t.id && s.playerName)
                          const isMine = ownerSeat?.clientId === clientId
                          const takenByOther = Boolean(ownerSeat && !isMine)
                          const isClassic = CLASSIC_IPL_TEAMS.some((c) => c.id === t.id)
                          return (
                            <button
                              key={t.id}
                              type="button"
                              disabled={takenByOther || teamsConfirmed}
                              onClick={() => handleSwitchMyTeam(t.id)}
                              className={`shrink-0 px-2 py-1 text-[10px] font-display font-bold uppercase chamfer-sm border transition-all disabled:opacity-35 disabled:cursor-not-allowed ${
                                isMine ? 'ring-2 ring-turf scale-105 border-turf' : 'border-war-border hover:border-gold'
                              } ${isClassic ? 'text-white border-dashed' : 'text-war'}`}
                              style={{ backgroundColor: t.primaryColor }}
                              title={takenByOther ? `Taken by ${ownerSeat?.playerName}` : `${t.name}${isClassic ? ' (Classic)' : ''}`}
                            >
                              {isMine ? '★ ' : ''}{t.shortCode}{isClassic ? '*' : ''}
                            </button>
                          )
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <label htmlFor="room-custom-team" className="block font-display text-[10px] font-bold uppercase tracking-widest text-gold mb-1">
                        Your Team Name ({format})
                      </label>
                      <input
                        id="room-custom-team"
                        type="text"
                        value={customTeamName}
                        onChange={(e) => setCustomTeamName(e.target.value)}
                        placeholder={humanName.trim() ? `${humanName.trim()} XI` : 'Enter your team name…'}
                        className="w-full bg-war border border-war-border px-2.5 py-1.5 text-xs lg:text-sm chamfer-sm"
                      />
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Compact Pre-Room Settings */}
            <div className="war-panel chamfer p-2.5 lg:p-4 grid grid-cols-1 sm:grid-cols-3 gap-2 lg:gap-3.5">
              <div>
                <label className="block font-display text-[10px] font-bold uppercase tracking-widest text-gold mb-1">Score Basis</label>
                <div className="grid grid-cols-2 gap-1">
                  {(['CURRENT_FORM', 'ALL_TIME'] as const).map((b) => (
                    <button key={b} type="button" onClick={() => setScoreBasis(b)} className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer chamfer-sm border ${scoreBasis === b ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'}`}>
                      {b === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-display text-[10px] font-bold uppercase tracking-widest text-turf-bright mb-1">Format</label>
                <div className="grid grid-cols-4 gap-1">
                  {(['T20', 'ODI', 'TEST', 'IPL'] as const).map((f) => (
                    <button key={f} type="button" onClick={() => setFormat(f)} className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer chamfer-sm border ${format === f ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'}`}>
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-display text-[10px] font-bold uppercase tracking-widest text-cyan mb-1">Difficulty</label>
                <div className="grid grid-cols-3 gap-1">
                  {(['EASY', 'MEDIUM', 'HARD'] as const).map((d) => (
                    <button key={d} type="button" onClick={() => setDifficulty(d)} className={`py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase cursor-pointer chamfer-sm border ${difficulty === d ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'}`}>
                      {DIFFICULTY_META[d].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-display text-[10px] font-bold uppercase text-gold mb-1">Stadium</label>
                <select value={stadiumId} onChange={(e) => setStadiumId(e.target.value)} className="w-full bg-war border border-war-border px-2.5 py-1.5 text-xs lg:text-sm chamfer-sm">
                  {INDIA_STADIUMS.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.city})</option>)}
                </select>
              </div>
              <div className="flex items-end gap-1.5">
                <button
                  type="button"
                  onClick={toggleConfirmTeams}
                  disabled={!isHost || (!allReadyToStart && !teamsConfirmed)}
                  className={`flex-1 inline-flex items-center justify-center gap-1 py-2 font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm border disabled:opacity-40 disabled:cursor-not-allowed ${
                    teamsConfirmed
                      ? 'bg-war-elevated text-gold border-gold'
                      : 'bg-text-primary text-war border-text-primary'
                  }`}
                >
                  {teamsConfirmed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {teamsConfirmed ? 'Locked' : 'Lock'}
                </button>
                <button
                  type="button"
                  onClick={startRoomDraft}
                  disabled={!isHost || !allReadyToStart}
                  title={!allReadyToStart ? 'Wait until all joined players click Ready (and min 2 teams)' : 'Start room draft'}
                  className="flex-1 inline-flex items-center justify-center gap-1 py-2 bg-gold hover:bg-gold-bright text-white font-display text-[10px] lg:text-xs font-bold uppercase chamfer-sm disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Start
                </button>
              </div>
              {!allReadyToStart && (
                <p className="sm:col-span-3 text-[10px] font-display font-bold uppercase text-gold text-right">
                  {expectedTeamsCount < 2
                    ? 'Need at least 2 players (or turn AI Fill ON) to start.'
                    : `Waiting for ${unreadyCount} player(s) to click Ready.`}
                </p>
              )}
            </div>

            {/* Room Game Settings (Draft Style, Intent Frequency Every 5/10 Overs, Test f/o & Declare) */}
            <RoomGameSettingsPanel
              settings={settings}
              format={format}
              disabled={!isHost || teamsConfirmed}
              onChange={setSettings}
            />

            {/* Compact Seats Grid (2 cols narrow, 5 cols landscape/desktop!) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 lg:gap-2.5">
              {activeSeats.map((seat, idx) => {
                const base = ALL_IPL_TEAMS.find((t) => t.id === seat.teamId) ?? ROOM_TEAMS[idx % ROOM_TEAMS.length]
                const hasHuman = Boolean(seat.playerName)
                const label = hasHuman
                  ? format === 'IPL'
                    ? base.name
                    : seat.clientId === clientId
                      ? customTeamName.trim() || `${seat.playerName} XI`
                      : `${seat.playerName} XI`
                  : fillWithAi
                    ? format === 'IPL'
                      ? base.name
                      : `AI Team ${idx + 1}`
                    : 'Open Seat'

                return (
                  <div
                    key={`${seat.teamId}-${idx}`}
                    className={`war-panel chamfer-sm p-2 lg:p-3 space-y-1 lg:space-y-1.5 ${
                      seat.ready ? 'border-gold ring-1 ring-gold/40' : seat.isHost ? 'border-text-primary' : hasHuman ? 'border-war-border' : 'opacity-65 border-dashed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-1.5 py-0 text-[9px] font-display font-bold text-white chamfer-sm leading-4" style={{ backgroundColor: hasHuman || fillWithAi ? base.primaryColor : '#6B615A' }}>
                        {hasHuman || fillWithAi ? base.shortCode : `#${idx + 1}`}
                      </span>
                      <div className="flex items-center gap-0.5 min-w-0">
                        <span className="text-[9px] font-display uppercase text-text-muted truncate max-w-[60px]">
                          {seat.isHost ? `${humanName.trim() || 'Host'} ★` : seat.playerName ?? (fillWithAi ? 'AI' : 'Empty')}
                        </span>
                        {isHost && hasHuman && !seat.isHost && (
                          <button
                            type="button"
                            onClick={() => handleHostKick(idx)}
                            title={`Kick ${seat.playerName}`}
                            className="p-0.5 text-gold hover:bg-turf-soft rounded cursor-pointer"
                          >
                            <UserX className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="font-display text-[10px] lg:text-xs font-bold uppercase text-text-primary truncate leading-tight">{label}</p>

                    {hasHuman && (
                      <button
                        type="button"
                        onClick={() => handleToggleReady(idx)}
                        disabled={!isHost && seat.clientId !== clientId}
                        className={`w-full py-0.5 px-1.5 text-[9px] font-display font-bold uppercase chamfer-sm border inline-flex items-center justify-center gap-1 disabled:cursor-default ${
                          seat.ready ? 'bg-gold text-white border-gold' : 'bg-war text-text-muted border-war-border hover:border-gold'
                        }`}
                      >
                        {seat.ready ? <CheckCircle2 className="h-2.5 w-2.5" /> : <Clock className="h-2.5 w-2.5" />}
                        {seat.ready ? 'Ready' : 'Wait'}
                      </button>
                    )}

                    {!teamsConfirmed && format === 'IPL' && (hasHuman || fillWithAi) && (
                      <select
                        value={seat.teamId}
                        onChange={(e) => handleSeatTeamChange(idx, e.target.value)}
                        aria-label={`Switch team for seat ${idx + 1}`}
                        className="w-full bg-war border border-war-border px-1 py-0.5 text-[9px] font-display uppercase text-text-primary chamfer-sm"
                      >
                        {ALL_IPL_TEAMS.map((opt) => (
                          <option
                            key={opt.id}
                            value={opt.id}
                            disabled={activeSeats.some((s, k) => k !== idx && s.teamId === opt.id)}
                          >
                            {opt.shortCode} · {opt.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* === ROOM DRAFT === */}
        {stage === 'DRAFT' && (
          <div className="space-y-2 lg:space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                Room {roomCode} · {humanName.trim() || roomRoster[0]?.managerName || 'Player'} · {format} · Same random country reel for all · Intent: {settings.intentFrequency.replace('_', ' ')}
              </p>
              <button type="button" onClick={quickAutoDraftAndSimulate} className="px-2.5 py-1 bg-gold text-white font-display text-[10px] font-bold uppercase chamfer-sm">
                Auto-Finish &amp; Arrange →
              </button>
            </div>
            <EraDraftPicker
              format={format}
              scoreBasis={scoreBasis}
              squadSize={squadSize}
              overseasCap={overseasCap}
              pickedXI={pickedXI}
              enforceCreditCap={settings.enforceCreditCap}
              eraSequence={eraSequence}
              onPickPlayer={pickPlayer}
              onRemovePlayer={removePlayer}
              onOpenRecords={(p) => setPopupPlayer(p)}
              onAutoFill={quickAutoDraftAndSimulate}
              onProceed={() => setStage('ARRANGE')}
              proceedLabel={`Arrange Playing XI (${pickedXI.length}) →`}
              teamName={roomRoster[0]?.name ?? 'My Team'}
              managerName={roomRoster[0]?.managerName ?? 'Player'}
              stadiumName={condition.pitchName}
            />
          </div>
        )}

        {/* === COMPACT ARRANGE / REARRANGE PLAYING XI STAGE === */}
        {stage === 'ARRANGE' && (
          <div className="space-y-2.5 lg:space-y-4">
            <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                  Arrange XI · {roomRoster[0]?.name} ({roomRoster.length} Teams{fillWithAi ? '' : ' · No AI'})
                </p>
                <h1 className="font-display text-lg sm:text-xl lg:text-2xl font-extrabold uppercase text-text-primary leading-tight">
                  Arrange / Rearrange Your Order
                </h1>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setPickedXI(autoOrderPlayingXI(pickedXI, format))}
                  className="px-2.5 py-1.5 lg:px-3.5 lg:py-2 bg-war-elevated border border-war-border hover:border-gold text-[10px] lg:text-xs font-display font-bold uppercase chamfer-sm"
                >
                  Auto-slot Best
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadPlayingXIPdf({
                      teamName: roomRoster[0]?.name ?? 'My Team',
                      managerName: roomRoster[0]?.managerName,
                      format,
                      stadiumName: condition.pitchName,
                      squad: pickedXI,
                      intent,
                      bowlPlan,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 lg:px-3.5 lg:py-2 bg-war border border-gold text-gold hover:bg-turf-soft text-[10px] lg:text-xs font-display font-bold uppercase chamfer-sm"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </button>
                <button
                  type="button"
                  disabled={!isHost && xiSubmitted}
                  onClick={() => simulateAll10RoundRobin(pickedXI)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 lg:px-5 lg:py-2 bg-gold hover:bg-gold-bright text-white font-display text-[11px] lg:text-xs font-bold uppercase chamfer-sm shadow-lg disabled:opacity-60 cursor-pointer"
                >
                  {isHost ? (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" /> Start Tournament
                    </>
                  ) : xiSubmitted ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> XI Sent · Waiting for Host…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Lock XI &amp; Submit
                    </>
                  )}
                </button>
              </div>
            </div>

            {isHost && joinedHumanSeats.some((s) => !s.isHost && s.clientId && !s.clientId.startsWith('local-')) && (
              <div className="war-panel chamfer-sm px-3 py-2 flex flex-wrap items-center gap-2 text-[11px]">
                <span className="font-display font-bold uppercase text-gold">Remote Players XIs:</span>
                {joinedHumanSeats
                  .filter((s) => !s.isHost && s.clientId && !s.clientId.startsWith('local-'))
                  .map((s) => {
                    const ready = Boolean(s.clientId && submittedXIs[s.clientId])
                    return (
                      <span
                        key={s.clientId}
                        className={`px-2 py-0.5 rounded-full font-display text-[10px] font-bold uppercase border ${ready ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'}`}
                      >
                        {s.playerName}: {ready ? '✓ XI Ready' : 'Drafting…'}
                      </span>
                    )
                  })}
              </div>
            )}

            {getXIWarnings(pickedXI, format).length > 0 && (
              <div className="bg-turf-soft border border-gold/60 p-2.5 chamfer-sm space-y-0.5 text-[11px]">
                {getXIWarnings(pickedXI, format).map((w) => (
                  <p key={w}>• {w}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 lg:gap-4 items-start">
              <div className="sm:col-span-8 space-y-1">
                <p className="text-[10px] font-display uppercase tracking-wider text-gold">
                  Drag or arrows (#1–11 play · {format === 'IPL' ? '#12 Impact' : '#12–15 Subs'})
                </p>
                {pickedXI.map((p, idx) => {
                  const isBench = idx >= 11
                  const fit = evaluateSlotFit(p, Math.min(11, idx + 1), format)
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
                        isBench ? 'opacity-80 border-dashed border-gold/60' : ''
                      } ${isOver ? 'ring-2 ring-gold bg-turf-soft scale-[1.01]' : ''} ${dragIdx === idx ? 'opacity-45' : ''}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <GripVertical className="hidden lg:block h-3.5 w-3.5 text-text-muted shrink-0" />
                        <span className="px-1 h-6 min-w-6 flex items-center justify-center bg-war border border-war-border font-display text-[10px] font-bold text-gold shrink-0">
                          {isBench ? (format === 'IPL' && idx === 11 ? 'IMP' : 'SUB') : `#${idx + 1}`}
                        </span>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setPopupPlayer(p)}
                            className="font-display text-xs lg:text-sm font-bold uppercase text-text-primary hover:text-gold truncate block cursor-pointer leading-tight"
                          >
                            {p.name}
                          </button>
                          <p className="text-[9px] lg:text-[10px] text-text-muted truncate leading-tight">
                            {p.country} · {ROLE_LABELS[p.role]} · Best {formatPosShort(fit.range)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`px-1.5 py-0.5 text-[9px] font-display font-bold uppercase chamfer-sm ${fit.level === 'IDEAL' ? 'bg-gold text-white' : fit.level === 'FLEX' ? 'bg-turf-soft text-gold' : 'bg-text-primary text-war'}`}>
                          {fit.level === 'OUT_OF_POS' ? 'Out' : fit.level}
                        </span>
                        <button type="button" onClick={() => swapSlots(idx, idx - 1)} disabled={idx === 0} aria-label={`Move ${p.name} up`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 cursor-pointer chamfer-sm"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" onClick={() => swapSlots(idx, idx + 1)} disabled={idx === pickedXI.length - 1} aria-label={`Move ${p.name} down`} className="p-1.5 bg-war border border-war-border disabled:opacity-30 cursor-pointer chamfer-sm"><ArrowDown className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="sm:col-span-4 space-y-2.5">
                <div className="war-panel chamfer p-2.5 lg:p-4 space-y-2.5 lg:space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-[10px] lg:text-xs uppercase text-text-muted">Position Fit</span>
                    <span className="font-display text-lg lg:text-2xl font-bold text-gold tabular-nums">
                      {computeTeamPositionFitAvg(pickedXI, format)}/100
                    </span>
                  </div>
                  <div>
                    <p className="font-display text-[10px] lg:text-xs font-bold uppercase text-text-muted mb-1">Batting Intent</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['DEFEND', 'BALANCED', 'ATTACK'] as const).map((i) => (
                        <button key={i} type="button" onClick={() => setIntent(i)} className={`py-1.5 text-[9px] lg:text-[10px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${intent === i ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'}`}>{i}</button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="font-display text-[10px] lg:text-xs font-bold uppercase text-text-muted mb-1">Bowling Plan</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['CONTAIN', 'BALANCED', 'STRIKE'] as const).map((b) => (
                        <button key={b} type="button" onClick={() => setBowlPlan(b)} className={`py-1.5 text-[9px] lg:text-[10px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${bowlPlan === b ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border'}`}>{b}</button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStage('DRAFT')}
                    className="w-full py-1.5 bg-war border border-war-border text-[10px] font-display font-bold uppercase text-text-muted hover:border-gold chamfer-sm"
                  >
                    ← Edit Squad
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === LEAGUE PHASE (FINAL SCORES ONLY) -> LIVE QUALIFIERS ONLY === */}
        {stage === 'PLAYING' && tournament && (() => {
          const playoffs = tournament.playoffMatches ?? []
          const myTeamId = roomRoster[0]?.id
          const stageLabelText = (lbl?: string) =>
            lbl === 'QUALIFIER_1' ? 'Qualifier 1 (#1 vs #2)' : lbl === 'ELIMINATOR' ? 'Eliminator (#3 vs #4)' : lbl === 'QUALIFIER_2' ? 'Qualifier 2' : lbl === 'FINAL' ? 'Grand Final' : 'League Match'
          const teamScoreStr = (m: RoomTournamentResult['matches'][0], tId: string) => {
            const inns = m.innings.filter((inn) => inn.teamId === tId)
            if (inns.length === 0) return '—'
            return inns.map((inn) => `${inn.runs}/${inn.wickets}${inn.declared ? 'd' : ''} (${inn.oversText})`).join(' & ')
          }

          if (!showQualifiers) {
            const completedLeague = tournament.matches.slice(0, leagueSimIdx)
            const curLeagueMatch = !leagueAllDone ? tournament.matches[leagueSimIdx] : null
            const visibleLeague = (leagueFilter === 'MINE'
              ? completedLeague.filter((m) => m.teamAId === myTeamId || m.teamBId === myTeamId)
              : completedLeague
            ).slice().reverse()

            // Live equal-play standings built strictly from matches completed so far
            const isTestFmt = format === 'TEST'
            const liveRows = tournament.standings.map((base) => {
              let p = 0, w = 0, l = 0, pts = 0, rf = 0, bf = 0, ra = 0, ba = 0, wl = 0, wt = 0
              for (const m of completedLeague) {
                if (m.teamAId !== base.teamId && m.teamBId !== base.teamId) continue
                p += 1
                if (m.winnerId === base.teamId) { w += 1; pts += isTestFmt ? 12 : 2 }
                else if (m.winnerId === 'DRAW' || m.winnerId === 'TIE') { pts += isTestFmt ? 4 : 1 }
                else { l += 1 }
                for (const inn of m.innings) {
                  const ballsUsed = inn.wickets >= 10 && !isTestFmt ? (format === 'ODI' ? 300 : 120) : Math.max(1, inn.balls)
                  if (inn.teamId === base.teamId) { rf += inn.runs; bf += ballsUsed; wl += inn.wickets }
                  else { ra += inn.runs; ba += ballsUsed; wt += inn.wickets }
                }
              }
              const metric = isTestFmt
                ? (rf / Math.max(1, wl)) / Math.max(0.1, ra / Math.max(1, wt))
                : (rf * 6) / Math.max(1, bf) - (ra * 6) / Math.max(1, ba)
              return { ...base, played: p, won: w, lost: l, points: pts, nrrOrQuotient: Math.round(metric * 1000) / 1000 }
            }).sort((a, b) => b.points - a.points || b.nrrOrQuotient - a.nrrOrQuotient)

            const minPlayed = liveRows.length ? Math.min(...liveRows.map((r) => r.played)) : 0
            const maxPlayed = liveRows.length ? Math.max(...liveRows.map((r) => r.played)) : 0
            const totalPerTeam = tournament.standings[0]?.played ?? 0

            const wonByTag = (m: RoomTournamentResult['matches'][0]) => {
              const up = m.marginText.toUpperCase()
              const idx = up.indexOf('WON BY ')
              if (idx >= 0) return m.marginText.slice(idx).toUpperCase()
              return m.winnerId === 'DRAW' ? 'MATCH DRAWN' : m.winnerId === 'TIE' ? 'MATCH TIED' : up
            }

            const tickScore = (m: RoomTournamentResult['matches'][0], tId: string, pct: number) => {
              const inns = m.innings.filter((inn) => inn.teamId === tId)
              if (inns.length === 0) return '—'
              if (pct >= 100) return teamScoreStr(m, tId)
              const f = pct / 100
              return inns.map((inn) => {
                const r = Math.round(inn.runs * f)
                const wk = Math.min(inn.wickets, Math.round(inn.wickets * f))
                const bl = Math.round(inn.balls * f)
                return `${r}/${wk} (${Math.floor(bl / 6)}.${bl % 6})`
              }).join(' & ')
            }

            return (
              <div className="space-y-2 lg:space-y-4">
                <div className="war-panel chamfer p-2.5 lg:p-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                      League Sim · {completedLeague.length}/{tournament.matches.length} · Equal Play: {minPlayed === maxPlayed ? `${minPlayed}/${totalPerTeam}` : `${minPlayed}–${maxPlayed}/${totalPerTeam}`}
                    </p>
                    <h2 className="font-display text-lg sm:text-xl lg:text-2xl font-extrabold uppercase text-text-primary leading-tight">
                      {leagueAllDone ? 'League Complete · Qualifiers Ready' : 'Simulating League (~1s/Match)'}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {!leagueAllDone && (
                      <button
                        type="button"
                        onClick={() => {
                          setLeagueSimIdx(tournament.matches.length)
                          setLeagueSimPct(100)
                          setLeagueSimLocked(true)
                        }}
                        className="rounded-lg border border-gold bg-war px-2.5 py-1.5 font-display text-[10px] lg:text-xs font-bold uppercase text-gold hover:bg-turf-soft"
                      >
                        Local Skip All
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={!leagueAllDone}
                      onClick={() => {
                        setLiveMatchIdx(0)
                        setShowQualifiers(true)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-4 py-1.5 font-display text-[11px] lg:text-xs font-extrabold uppercase text-white shadow-lg hover:bg-gold-bright disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Watch Qualifiers ({playoffs.length}) →
                    </button>
                  </div>
                </div>

                {/* Side-by-side 1s Clash Card + Live Table in Landscape */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 lg:gap-3.5 items-start">
                  {curLeagueMatch && (
                    <div className="sm:col-span-5 war-panel chamfer p-2.5 lg:p-4 space-y-2 border-2 border-gold/70 shadow-md">
                      <div className="flex items-center justify-between gap-2 text-[10px] lg:text-xs font-display font-bold uppercase">
                        <span className="text-gold">
                          M{leagueSimIdx + 1}/{tournament.matches.length} · Rd {Math.floor(leagueSimIdx / Math.max(1, Math.floor(tournament.standings.length / 2))) + 1}
                        </span>
                        <span className="text-text-muted tabular-nums">{leagueSimPct}%</span>
                      </div>

                      <div className="space-y-1.5">
                        <div className="bg-war border border-war-border p-2 lg:p-2.5 chamfer-sm flex items-center justify-between gap-2">
                          <span className={`font-display text-xs lg:text-sm font-extrabold uppercase truncate ${leagueSimLocked && curLeagueMatch.winnerId === curLeagueMatch.teamAId ? 'text-gold' : 'text-text-primary'}`}>
                            {curLeagueMatch.teamAName}
                          </span>
                          <span className="font-display text-xs lg:text-sm font-extrabold tabular-nums text-text-primary shrink-0">
                            {tickScore(curLeagueMatch, curLeagueMatch.teamAId, leagueSimPct)}
                          </span>
                        </div>
                        <div className="bg-war border border-war-border p-2 lg:p-2.5 chamfer-sm flex items-center justify-between gap-2">
                          <span className={`font-display text-xs lg:text-sm font-extrabold uppercase truncate ${leagueSimLocked && curLeagueMatch.winnerId === curLeagueMatch.teamBId ? 'text-gold' : 'text-text-primary'}`}>
                            {curLeagueMatch.teamBName}
                          </span>
                          <span className="font-display text-xs lg:text-sm font-extrabold tabular-nums text-text-primary shrink-0">
                            {tickScore(curLeagueMatch, curLeagueMatch.teamBId, leagueSimPct)}
                          </span>
                        </div>
                      </div>

                      <div className="relative h-3 bg-war rounded-full overflow-hidden border border-war-border/60">
                        <div
                          className="ci-clash-shine h-full transition-all duration-75"
                          style={{ width: `${leagueSimPct}%` }}
                        />
                        {!leagueSimLocked && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full bg-white border-2 border-text-primary shadow"
                            style={{ left: `${Math.max(4, Math.min(96, leagueSimPct))}%` }}
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-center min-h-[26px]">
                        {leagueSimLocked ? (
                          <span
                            key={`won-${leagueSimIdx}`}
                            className="ci-stamp inline-flex items-center gap-1 rounded-full bg-gold px-3 py-0.5 font-display text-[10px] lg:text-xs font-extrabold uppercase tracking-wider text-white shadow"
                          >
                            {curLeagueMatch.winnerName} · {wonByTag(curLeagueMatch)}
                          </span>
                        ) : (
                          <span className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-text-muted animate-pulse">
                            Simulating…
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Live Equal-Play League Table */}
                  <div className={`${curLeagueMatch ? 'sm:col-span-7' : 'sm:col-span-12'} war-panel chamfer p-2.5 lg:p-3.5 overflow-x-auto`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-text-primary">
                        Live Standings
                      </p>
                      <span className="px-2 py-0.5 rounded-full bg-turf-soft border border-gold/50 text-[9px] font-display font-bold uppercase text-gold">
                        Equal: {totalPerTeam} Each
                      </span>
                    </div>
                    <table className="w-full text-[10px] lg:text-xs">
                      <thead>
                        <tr className="border-b border-war-border text-text-muted font-display uppercase text-[9px] lg:text-[10px]">
                          <th className="py-1 pr-2 text-left">Pos</th>
                          <th className="py-1 pr-2 text-left">Team</th>
                          <th className="py-1 px-1 text-center">P</th>
                          <th className="py-1 px-1 text-center">W</th>
                          <th className="py-1 px-1 text-center">L</th>
                          <th className="py-1 px-1 text-center">Pts</th>
                          <th className="py-1 pl-1 text-right">{format === 'TEST' ? 'Quot' : 'NRR'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {liveRows.map((r, i) => (
                          <tr key={r.teamId} className={`border-b border-war-border/60 last:border-0 ${i < (liveRows.length >= 4 ? 4 : 2) ? 'bg-turf-soft/60' : ''}`}>
                            <td className="py-1 pr-2 font-display font-bold">
                              {i + 1}
                              {i < (liveRows.length >= 4 ? 4 : 2) && <span className="ml-0.5 text-[9px] text-gold">Q</span>}
                            </td>
                            <td className="py-1 pr-2 font-display font-bold truncate max-w-[140px]">
                              {r.teamName} <span className="hidden lg:inline text-[9px] text-text-muted font-normal">({r.isHuman ? r.managerName : 'AI'})</span>
                            </td>
                            <td className="py-1 px-1 text-center tabular-nums font-semibold">{r.played}</td>
                            <td className="py-1 px-1 text-center tabular-nums">{r.won}</td>
                            <td className="py-1 px-1 text-center tabular-nums">{r.lost}</td>
                            <td className="py-1 px-1 text-center font-display font-bold text-gold tabular-nums">{r.points}</td>
                            <td className="py-1 pl-1 text-right font-display font-bold tabular-nums">{r.played > 0 ? r.nrrOrQuotient.toFixed(3) : '0.000'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Filter + Completed League Match Cards */}
                {completedLeague.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-sm lg:text-base font-extrabold uppercase text-text-primary">
                        Completed ({visibleLeague.length})
                      </h3>
                      <div className="flex gap-1">
                        {(['ALL', 'MINE'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setLeagueFilter(f)}
                            className={`px-2.5 py-0.5 font-display text-[10px] font-bold uppercase chamfer-sm border ${
                              leagueFilter === f ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                            }`}
                          >
                            {f === 'ALL' ? 'All' : 'Mine'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-1.5 lg:gap-2.5">
                      {visibleLeague.map((m) => {
                        const isMine = m.teamAId === myTeamId || m.teamBId === myTeamId
                        const expanded = expandedLeagueId === m.id
                        return (
                          <div
                            key={m.id}
                            className={`war-panel chamfer-sm p-2 lg:p-3 space-y-1 ${isMine ? 'border-gold' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[9px] font-display font-bold uppercase">
                              <span className="px-1.5 py-0.5 rounded-full bg-gold text-white truncate">
                                {wonByTag(m)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setExpandedLeagueId(expanded ? null : m.id)}
                                className="text-text-muted hover:text-gold cursor-pointer shrink-0"
                              >
                                {expanded ? 'Hide' : 'Card'}
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[10px] lg:text-xs font-display font-bold">
                              <span className={`truncate ${m.winnerId === m.teamAId ? 'text-gold' : 'text-text-primary'}`}>{m.teamAName}</span>
                              <span className="tabular-nums text-text-primary shrink-0">{teamScoreStr(m, m.teamAId)}</span>
                            </div>
                            <div className="flex items-center justify-between gap-1 text-[10px] lg:text-xs font-display font-bold">
                              <span className={`truncate ${m.winnerId === m.teamBId ? 'text-gold' : 'text-text-primary'}`}>{m.teamBName}</span>
                              <span className="tabular-nums text-text-primary shrink-0">{teamScoreStr(m, m.teamBId)}</span>
                            </div>
                            <p className="text-[9px] lg:text-[10px] font-semibold text-text-muted border-t border-war-border/60 pt-1 truncate">
                              PoM: {m.playerOfMatch}
                            </p>
                            {expanded && <MatchScorecard match={m} compact />}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {completedLeague.length > 0 && (
                  <StatsCorner
                    matches={completedLeague}
                    totalMatches={tournament.matches.length}
                    highlightTeamNames={roomRoster.filter((t) => t.isHuman).map((t) => t.name)}
                    allTeamNames={tournament.standings.map((s) => s.teamName)}
                  />
                )}
              </div>
            )
          }

          // === LIVE QUALIFIER / PLAYOFF MATCHES ONLY ===
          const curMatch = playoffs[liveMatchIdx]
          const completedPlayoffs = playoffs.slice(0, liveMatchIdx)
          const tA = curMatch ? tournament.standings.find((s) => s.teamId === curMatch.teamAId) : undefined
          const tB = curMatch ? tournament.standings.find((s) => s.teamId === curMatch.teamBId) : undefined

          return (
            <div className="space-y-2 lg:space-y-3">
              <div className="war-panel chamfer py-1.5 px-2.5 lg:p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest text-gold">
                    Live Playoff · {stageLabelText(curMatch?.stageLabel)} ({liveMatchIdx + 1}/{playoffs.length})
                  </p>
                  <p className="hidden lg:block text-xs text-text-muted">
                    Skip affects <strong>only your screen</strong> (never skips other players in the room).
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-turf-soft border border-gold text-[9px] font-display font-bold uppercase text-gold">
                  Local Skip Only
                </span>
              </div>

              {curMatch && tA && tB && (
                <LiveScoreboardSim
                  key={curMatch.id}
                  match={curMatch}
                  teamAShort={tA.shortCode}
                  teamBShort={tB.shortCode}
                  defaultSpeed={settings.defaultSpeed}
                  canSkip={true}
                  autoAdvance={false}
                  showNextButton={true}
                  interactiveEnabled={false}
                  intentFrequency={settings.intentFrequency}
                  nextLabel={liveMatchIdx + 1 >= playoffs.length ? 'Final Trophy' : `Next: ${stageLabelText(playoffs[liveMatchIdx + 1]?.stageLabel)}`}
                  matchLabel={stageLabelText(curMatch.stageLabel)}
                  onComplete={() => {
                    // Strictly local player progression — NEVER broadcasts skip to other players!
                    if (liveMatchIdx + 1 >= playoffs.length) {
                      setStage('RESULTS')
                    } else {
                      setLiveMatchIdx((i) => i + 1)
                    }
                  }}
                />
              )}

              {completedPlayoffs.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {completedPlayoffs.map((pm) => (
                    <div key={pm.id} className="war-panel chamfer-sm p-3.5 space-y-1.5 border-gold/50">
                      <p className="text-[10px] font-display font-bold uppercase text-gold">{stageLabelText(pm.stageLabel)} · Final</p>
                      <div className="flex justify-between text-xs font-display font-bold">
                        <span>{pm.teamAName}</span>
                        <span className="tabular-nums">{teamScoreStr(pm, pm.teamAId)}</span>
                      </div>
                      <div className="flex justify-between text-xs font-display font-bold">
                        <span>{pm.teamBName}</span>
                        <span className="tabular-nums">{teamScoreStr(pm, pm.teamBId)}</span>
                      </div>
                      <p className="text-[11px] text-gold font-semibold">{pm.marginText}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {/* === FINAL ROUND-ROBIN TROPHY RESULTS === */}
        {stage === 'RESULTS' && tournament && (
          <div className="space-y-3 lg:space-y-5">
            <div className="relative war-panel chamfer p-3 lg:p-6 border-gold/60 text-center space-y-1.5 overflow-hidden">
              <CelebrationBurst triggerKey={trophyBurst} intensity="big" className="z-10" />
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-gold text-war font-display text-[10px] lg:text-xs font-bold uppercase tracking-widest chamfer-sm">
                <Trophy className="h-3.5 w-3.5" />
                Final Trophy · Round-Robin Complete
              </span>
              <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold uppercase leading-tight">
                {tournament.champion.teamName}
              </h1>
              <p className="text-[11px] lg:text-sm text-turf-bright font-display uppercase tracking-wider">
                Champion: {tournament.champion.managerName} · {tournament.champion.points} pts ({tournament.champion.won}W – {tournament.champion.lost}L)
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => setStage('ARRANGE')} className="inline-flex items-center gap-1 px-3 py-1.5 bg-gold text-white font-display text-[11px] font-bold uppercase chamfer-sm">
                  Rearrange Order
                </button>
                <button type="button" onClick={() => simulateAll10RoundRobin(pickedXI)} className="inline-flex items-center gap-1 px-3 py-1.5 bg-text-primary text-war font-display text-[11px] font-bold uppercase chamfer-sm">
                  <RotateCcw className="h-3.5 w-3.5" /> Re-Play {tournament.matches.length} Matches
                </button>
                <button type="button" onClick={() => setStage('LOBBY')} className="px-3 py-1.5 bg-war-elevated border border-war-border text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm">
                  New Room
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:gap-5">
              <Mascot3D
                name={tournament.champion.mascotName}
                teamName={`🏆 #1 Champion · ${tournament.champion.teamName} (${tournament.champion.managerName})`}
                archetype={tournament.champion.mascotType}
                primaryColor={tournament.champion.primaryColor}
                secondaryColor="#1E1916"
                accentColor="#C82560"
                winEmote={tournament.champion.winEmote}
                loseEmote={tournament.champion.loseEmote}
                mood="DANCE"
                height={200}
                mobileHeight={145}
              />
              {(() => {
                const last = tournament.standings[tournament.standings.length - 1]
                return (
                  <Mascot3D
                    name={last.mascotName}
                    teamName={`#10 · ${last.teamName} (${last.managerName})`}
                    archetype={last.mascotType}
                    primaryColor={last.primaryColor}
                    secondaryColor="#1E1916"
                    accentColor="#C82560"
                    winEmote={last.winEmote}
                    loseEmote={last.loseEmote}
                    mood="CRY"
                    height={200}
                    mobileHeight={145}
                  />
                )
              })()}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: 'Best Batter', name: tournament.bestBatter.name, meta: `${tournament.bestBatter.runs}r · Avg ${tournament.bestBatter.avg} (${tournament.bestBatter.teamName})` },
                { label: 'Best Bowler', name: tournament.bestBowler.name, meta: `${tournament.bestBowler.wickets}w · E ${tournament.bestBowler.econ} (${tournament.bestBowler.teamName})` },
                { label: 'MVP', name: tournament.mvp.name, meta: `${tournament.mvp.points} pts (${tournament.mvp.teamName})` },
                { label: 'Best Tactician', name: tournament.bestTactician.teamName, meta: `Fit ${tournament.bestTactician.fitScore}/100 (${tournament.bestTactician.managerName})` },
              ].map((a) => (
                <div key={a.label} className="war-panel chamfer-sm p-2.5 lg:p-3.5">
                  <p className="text-[9px] lg:text-[10px] font-display uppercase tracking-widest text-gold flex items-center gap-1">
                    <Award className="h-3 w-3" /> {a.label}
                  </p>
                  <p className="mt-0.5 font-display text-xs lg:text-sm font-bold truncate">{a.name}</p>
                  <p className="text-[9px] lg:text-[10px] text-text-muted truncate">{a.meta}</p>
                </div>
              ))}
            </div>

            {/* Qualifier & Final Summary */}
            {(tournament.playoffMatches?.length ?? 0) > 0 && (
              <div className="war-panel chamfer p-2.5 lg:p-4 space-y-2">
                <h2 className="font-display text-sm lg:text-base font-extrabold uppercase text-gold">
                  Qualifier &amp; Final Results
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                  {tournament.playoffMatches?.map((pm) => {
                    const lbl = pm.stageLabel === 'QUALIFIER_1' ? 'Qualifier 1' : pm.stageLabel === 'ELIMINATOR' ? 'Eliminator' : pm.stageLabel === 'QUALIFIER_2' ? 'Qualifier 2' : 'Grand Final'
                    const sc = (tId: string) =>
                      pm.innings
                        .filter((inn) => inn.teamId === tId)
                        .map((inn) => `${inn.runs}/${inn.wickets}${inn.declared ? 'd' : ''} (${inn.oversText})`)
                        .join(' & ') || '—'
                    return (
                      <div key={pm.id} className={`bg-war border p-2 lg:p-3 chamfer-sm space-y-1 ${pm.stageLabel === 'FINAL' ? 'border-gold ring-1 ring-gold/40' : 'border-war-border'}`}>
                        <p className="text-[9px] font-display font-bold uppercase text-gold">{lbl}</p>
                        <div className="flex justify-between gap-1 text-[10px] lg:text-xs font-display font-bold">
                          <span className={`truncate ${pm.winnerId === pm.teamAId ? 'text-gold' : ''}`}>{pm.teamAName}</span>
                          <span className="tabular-nums shrink-0">{sc(pm.teamAId)}</span>
                        </div>
                        <div className="flex justify-between gap-1 text-[10px] lg:text-xs font-display font-bold">
                          <span className={`truncate ${pm.winnerId === pm.teamBId ? 'text-gold' : ''}`}>{pm.teamBName}</span>
                          <span className="tabular-nums shrink-0">{sc(pm.teamBId)}</span>
                        </div>
                        <p className="text-[9px] lg:text-[10px] text-gold font-semibold truncate">{pm.marginText}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="war-panel chamfer p-2.5 lg:p-4 overflow-x-auto">
              <h2 className="font-display text-sm lg:text-lg font-bold uppercase mb-2">
                League Table ({tournament.standings.length} Teams{fillWithAi ? '' : ' · No AI'})
              </h2>
              <table className="w-full text-[11px] lg:text-xs">
                <thead>
                  <tr className="border-b border-war-border text-text-muted font-display uppercase text-[9px] lg:text-[10px]">
                    <th className="py-1.5 pr-2 text-left">Pos</th>
                    <th className="py-1.5 pr-3 text-left">Team &amp; Manager</th>
                    <th className="py-1.5 px-1.5 text-center">P</th>
                    <th className="py-1.5 px-1.5 text-center">W</th>
                    <th className="py-1.5 px-1.5 text-center">L</th>
                    <th className="py-1.5 px-1.5 text-center">{format === 'TEST' ? 'D' : 'NR'}</th>
                    <th className="py-1.5 px-1.5 text-center">Pts</th>
                    <th className="py-1.5 px-1.5 text-right">{format === 'TEST' ? 'Quot' : 'NRR'}</th>
                    <th className="py-1.5 pl-2 text-right">Fit</th>
                  </tr>
                </thead>
                <tbody>
                  {tournament.standings.map((r, i) => (
                    <tr key={r.teamId} className={`border-b border-war-border/60 last:border-0 ${r.isHuman ? 'bg-gold/22 ring-1 ring-inset ring-gold' : i === 0 ? 'bg-war-elevated/70' : ''}`}>
                      <td className="py-1.5 pr-2 font-display font-bold">
                        {i === 0 ? '🏆 1' : i + 1}
                        {i < 4 && <span className="ml-0.5 text-[9px] text-gold">Q</span>}
                      </td>
                      <td className="py-1.5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0 text-[9px] font-display font-bold text-war chamfer-sm shrink-0" style={{ backgroundColor: r.primaryColor }}>
                            {r.shortCode}
                          </span>
                          <div>
                            <p className="font-display font-bold leading-tight flex items-center gap-1">
                              {r.teamName}
                              {r.isHuman && <span className="px-1 py-0 bg-gold text-war text-[8px] uppercase rounded">You</span>}
                            </p>
                            <p className="text-[9px] text-text-muted">{r.isHuman ? r.managerName : 'AI'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums">{r.played}</td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums text-turf-bright font-semibold">{r.won}</td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums text-cherry">{r.lost}</td>
                      <td className="py-1.5 px-1.5 text-center tabular-nums">{r.tiedOrDrawn}</td>
                      <td className="py-1.5 px-1.5 text-center font-display font-bold text-gold tabular-nums">{r.points}</td>
                      <td className={`py-1.5 px-1.5 text-right font-display font-bold tabular-nums ${r.nrrOrQuotient >= 0 ? 'text-gold' : 'text-text-muted'}`}>
                        {r.nrrOrQuotient >= 0 && format !== 'TEST' ? `+${r.nrrOrQuotient.toFixed(3)}` : r.nrrOrQuotient.toFixed(3)}
                      </td>
                      <td className="py-1.5 pl-2 text-right tabular-nums text-text-muted">{r.positionFitAvg}/100</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <StatsCorner
              matches={tournament.matches}
              totalMatches={tournament.matches.length}
              highlightTeamNames={roomRoster.filter((t) => t.isHuman).map((t) => t.name)}
              allTeamNames={tournament.standings.map((s) => s.teamName)}
            />

            {inspectedMatch && inspectedTeamA && inspectedTeamB && (
              <div className="war-panel chamfer p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold uppercase">Inspect Any of the 70 Match Scorecards</h2>
                  <select value={activeMatchIdx} onChange={(e) => setActiveMatchIdx(Number(e.target.value))} className="bg-war border border-war-border px-3 py-2 text-xs font-display chamfer-sm">
                    {tournament.matches.map((m, idx) => (
                      <option key={m.id} value={idx}>M{idx + 1}: {m.teamAName} vs {m.teamBName} — {m.marginText}</option>
                    ))}
                  </select>
                </div>
                <MatchScorecard match={inspectedMatch} compact />
                <p className="text-sm text-turf-bright font-semibold">{inspectedMatch.marginText}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Mascot3D
                    name={inspectedTeamA.mascotName}
                    teamName={`${inspectedTeamA.teamName} (${inspectedTeamA.isHuman ? inspectedTeamA.managerName : 'AI'})`}
                    archetype={inspectedTeamA.mascotType}
                    primaryColor={inspectedTeamA.primaryColor}
                    secondaryColor="#1E1916"
                    accentColor="#C82560"
                    winEmote={inspectedTeamA.winEmote}
                    loseEmote={inspectedTeamA.loseEmote}
                    mood={inspectedMatch.winnerId === inspectedTeamA.teamId ? 'DANCE' : inspectedMatch.winnerId === 'DRAW' ? 'DRAW' : 'CRY'}
                    height={210}
                    compact
                  />
                  <Mascot3D
                    name={inspectedTeamB.mascotName}
                    teamName={`${inspectedTeamB.teamName} (${inspectedTeamB.isHuman ? inspectedTeamB.managerName : 'AI'})`}
                    archetype={inspectedTeamB.mascotType}
                    primaryColor={inspectedTeamB.primaryColor}
                    secondaryColor="#1E1916"
                    accentColor="#C82560"
                    winEmote={inspectedTeamB.winEmote}
                    loseEmote={inspectedTeamB.loseEmote}
                    mood={inspectedMatch.winnerId === inspectedTeamB.teamId ? 'DANCE' : inspectedMatch.winnerId === 'DRAW' ? 'DRAW' : 'CRY'}
                    height={210}
                    compact
                  />
                </div>
                <WinProbChart series={inspectedMatch.winProbSeries} teamBName={inspectedTeamB.teamName} />
              </div>
            )}

            {roomAnalyst && roomKeyMatch && (
              <>
                <div className="war-panel chamfer p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
                      <Cpu className="h-4 w-4" /> Team Grade: {roomAnalyst.grade}
                    </p>
                    <p className="text-sm text-text-muted mt-0.5">
                      See where every player should play, their role, and What-If changes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnalystOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-gold hover:bg-gold-bright text-war font-display text-sm font-bold uppercase chamfer-sm"
                  >
                    <Cpu className="h-4 w-4" /> Analyst Lab
                  </button>
                </div>
                <AnalystLabModal
                  open={analystOpen}
                  onClose={() => setAnalystOpen(false)}
                  userTeam={{ meta: roomRoster[0], xi: autoOrderPlayingXI(pickedXI, format).slice(0, 11), intent: 'BALANCED', bowlPlan: 'BALANCED' }}
                  match={roomKeyMatch}
                  config={tournament.config}
                  report={roomAnalyst}
                />
              </>
            )}
          </div>
        )}
      </div>

      <PlayerRecordsPopup
        player={popupPlayer}
        activeFormat={format}
        activeBasis={scoreBasis}
        onClose={() => setPopupPlayer(null)}
        onPick={stage === 'DRAFT' ? pickPlayer : undefined}
      />
    </main>
  )
}
