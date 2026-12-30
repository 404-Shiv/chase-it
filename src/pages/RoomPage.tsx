import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Trophy, Users, Copy, Check, Play, FileBarChart2, Cpu, RotateCcw, Award, X, Lock, Unlock, UserX,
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
import { ROLE_LABELS } from '../data/players'
import type {
  AnalystReport,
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
  generateCountryRandomPack,
  getAvailableCountries,
  getCreditsUsed,
  pickRandomCountry,
  TEAM_CREDIT_BUDGET,
} from '../engine/draftEngine'
import { formatPosShort, getPositionRangeForFormat } from '../engine/positions'
import { generateRoomCode } from '../engine/rng'
import { runRoundRobinTournament } from '../engine/roomEngine'
import { buildAnalystReport } from '../engine/analystEngine'
import { Mascot3D } from '../components/Mascot3D'
import { PlayerRecordsPopup } from '../components/PlayerRecordsPopup'
import { WinProbChart } from '../components/WinProbChart'
import { CountryRoulette } from '../components/CountryRoulette'
import { LiveScoreboardSim } from '../components/LiveScoreboardSim'
import { MatchScorecard } from '../components/MatchScorecard'
import { StatsCorner } from '../components/StatsCorner'
import { AnalystLabModal } from '../components/AnalystLabModal'

type RoomStage = 'LOBBY' | 'DRAFT' | 'PLAYING' | 'RESULTS'

export function RoomPage() {
  const [params, setParams] = useSearchParams()
  const [roomCode, setRoomCode] = useState(params.get('room')?.toUpperCase() || generateRoomCode())
  const [copied, setCopied] = useState(false)
  const [humanName, setHumanName] = useState(params.get('name') || '')
  const [customTeamName, setCustomTeamName] = useState('')

  // Free-Pick Team Seats (NO FIFO!): each human picks/switches freely; Host can kick; must Confirm before drafting!
  const [seats, setSeats] = useState<Array<{ teamId: string; playerName: string | null; isHost?: boolean; clientId?: string }>>(() =>
    ROOM_TEAMS.map((t, i) => ({
      teamId: t.id,
      playerName: i === 0 ? (params.get('name') || 'Host') : null,
      isHost: i === 0,
      clientId: i === 0 ? 'host' : undefined,
    })),
  )
  const [teamsConfirmed, setTeamsConfirmed] = useState(false)
  const [myTeamId, setMyTeamId] = useState<string>(ROOM_TEAMS[0].id)
  const [isHost] = useState<boolean>(() => params.get('join') !== '1')
  const [clientId] = useState<string>(() => (params.get('join') === '1' ? `p-${Math.random().toString(36).slice(2, 7)}` : 'host'))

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
  const [stadiumId, setStadiumId] = useState<string>(INDIA_STADIUMS[0].id)

  const [stage, setStage] = useState<RoomStage>('LOBBY')
  const [pickedXI, setPickedXI] = useState<Player[]>([])
  const [spinNonce, setSpinNonce] = useState(0)
  const [isSpinning, setIsSpinning] = useState(false)
  const [manualCountry, setManualCountry] = useState<string | null>(null)
  const [tournament, setTournament] = useState<RoomTournamentResult | null>(null)
  const [liveMatchIdx, setLiveMatchIdx] = useState<number>(0)
  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0)
  const [roomAnalyst, setRoomAnalyst] = useState<AnalystReport | null>(null)
  const [analystOpen, setAnalystOpen] = useState(false)
  const [roomKeyMatch, setRoomKeyMatch] = useState<RoomTournamentResult['matches'][0] | null>(null)
  const [popupPlayer, setPopupPlayer] = useState<Player | null>(null)
  const [syncedMembers, setSyncedMembers] = useState<number>(1)

  const condition = useMemo(() => buildConditionFromStadium(stadiumId), [stadiumId])

  const roomRoster: RoomTeamMeta[] = useMemo(() => {
    return seats.map((seat, i) => {
      const base = ALL_IPL_TEAMS.find((t) => t.id === seat.teamId) ?? ROOM_TEAMS[i]
      const isMe = seat.clientId === clientId
      if (seat.playerName) {
        if (format === 'IPL') return { ...base, managerName: seat.playerName, isHuman: isMe || Boolean(seat.isHost) }
        const label = isMe ? (customTeamName.trim() || `${seat.playerName} XI`) : `${seat.playerName} XI`
        const code = label.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || base.shortCode
        return { ...base, name: label, shortCode: code, managerName: seat.playerName, isHuman: isMe || Boolean(seat.isHost) }
      }
      if (format === 'IPL') return { ...base, managerName: 'AI', isHuman: false }
      return { ...base, name: `AI Team ${i}`, shortCode: `AI${i}`, managerName: 'AI', isHuman: false }
    })
  }, [seats, clientId, humanName, customTeamName, format])

  // Real-time BroadcastChannel sync for free-pick team switching, host kick, and Confirm Teams lock!
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const ch = new BroadcastChannel(`chaseit-10room-${roomCode}`)
    if (!isHost) {
      ch.postMessage({ type: 'JOIN', clientId, name: humanName.trim() || 'Player', teamId: myTeamId })
    }
    ch.onmessage = (ev) => {
      const msg = ev.data
      if (!msg) return
      if (msg.type === 'SEATS_SYNC' && Array.isArray(msg.seats)) {
        setSeats(msg.seats)
        setTeamsConfirmed(Boolean(msg.confirmed))
        setSyncedMembers(msg.seats.filter((s: { playerName: string | null }) => Boolean(s.playerName)).length)
      } else if (msg.type === 'JOIN' && isHost) {
        setSeats((prev) => {
          const already = prev.some((s) => s.clientId === msg.clientId)
          if (already) return prev
          const freeIdx = prev.findIndex((s) => !s.playerName && s.teamId === msg.teamId)
          const idx = freeIdx >= 0 ? freeIdx : prev.findIndex((s) => !s.playerName)
          if (idx < 0) return prev
          const next = prev.map((s, k) => (k === idx ? { ...s, playerName: msg.name, clientId: msg.clientId } : s))
          ch.postMessage({ type: 'SEATS_SYNC', seats: next, confirmed: teamsConfirmed })
          setSyncedMembers(next.filter((s) => Boolean(s.playerName)).length)
          return next
        })
      } else if (msg.type === 'SWITCH_TEAM' && isHost) {
        setSeats((prev) => {
          const alreadyUsed = prev.some((s) => s.teamId === msg.newTeamId && s.playerName && s.clientId !== msg.clientId)
          if (alreadyUsed) return prev
          const next = prev.map((s) => (s.clientId === msg.clientId ? { ...s, teamId: msg.newTeamId } : s))
          ch.postMessage({ type: 'SEATS_SYNC', seats: next, confirmed: teamsConfirmed })
          return next
        })
      }
    }
    return () => ch.close()
  }, [roomCode, isHost, clientId, humanName, myTeamId, teamsConfirmed])

  function broadcastSeats(nextSeats: typeof seats, confirmed = teamsConfirmed) {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(`chaseit-10room-${roomCode}`)
      ch.postMessage({ type: 'SEATS_SYNC', seats: nextSeats, confirmed })
      ch.close()
    }
    setSyncedMembers(nextSeats.filter((s) => Boolean(s.playerName)).length)
  }

  function handleSwitchMyTeam(newTeamId: string) {
    if (teamsConfirmed) return
    const takenByOther = seats.some((s) => s.teamId === newTeamId && s.playerName && s.clientId !== clientId)
    if (takenByOther) return
    setMyTeamId(newTeamId)
    if (isHost) {
      setSeats((prev) => {
        const next = prev.map((s) => (s.clientId === clientId ? { ...s, teamId: newTeamId } : s))
        broadcastSeats(next)
        return next
      })
    } else if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(`chaseit-10room-${roomCode}`)
      ch.postMessage({ type: 'SWITCH_TEAM', clientId, newTeamId })
      ch.close()
    }
  }

  function handleHostKick(seatIndex: number) {
    if (!isHost || seatIndex === 0) return
    setSeats((prev) => {
      const next = prev.map((s, i) => (i === seatIndex ? { ...s, playerName: null, clientId: undefined } : s))
      broadcastSeats(next)
      return next
    })
  }

  function handleAddLocalFriend() {
    if (teamsConfirmed) return
    const freeIdx = seats.findIndex((s) => !s.playerName)
    if (freeIdx < 0) return
    const friendName = window.prompt('Enter player name joining this room:')?.trim()
    if (!friendName) return
    setSeats((prev) => {
      const next = prev.map((s, i) =>
        i === freeIdx ? { ...s, playerName: friendName, clientId: `local-${Date.now()}` } : s,
      )
      broadcastSeats(next)
      return next
    })
  }

  function handleSeatTeamChange(seatIndex: number, newTeamId: string) {
    if (teamsConfirmed) return
    setSeats((prev) => {
      const usedElsewhere = prev.some((s, i) => i !== seatIndex && s.teamId === newTeamId)
      if (usedElsewhere) return prev
      const next = prev.map((s, i) => (i === seatIndex ? { ...s, teamId: newTeamId } : s))
      broadcastSeats(next)
      return next
    })
  }

  function toggleConfirmTeams() {
    const nextVal = !teamsConfirmed
    setTeamsConfirmed(nextVal)
    broadcastSeats(seats, nextVal)
  }

  const pickedIds = useMemo(() => new Set(pickedXI.map((p) => p.id)), [pickedXI])
  const overseasCount = pickedXI.filter((p) => p.isOverseas).length
  const squadSize = FORMAT_META[format].squadSize
  const overseasCap = FORMAT_META[format].overseasCap
  const iplOverseasLocked = overseasCap !== null && overseasCount >= overseasCap

  const availableCountries = useMemo(
    () => getAvailableCountries(pickedIds, scoreBasis, format, overseasCount),
    [pickedIds, scoreBasis, format, overseasCount],
  )
  const landedCountry = useMemo(() => {
    if (stage !== 'DRAFT' || pickedXI.length >= squadSize) return 'India'
    if (iplOverseasLocked) return 'India'
    if (manualCountry && availableCountries.includes(manualCountry)) return manualCountry
    return pickRandomCountry(pickedIds, scoreBasis, roomCode, pickedXI.length, spinNonce, format, overseasCount)
  }, [stage, pickedIds, scoreBasis, roomCode, pickedXI.length, squadSize, spinNonce, format, overseasCount, iplOverseasLocked, manualCountry, availableCountries])

  const creditsUsed = getCreditsUsed(pickedXI)
  const creditsLeft = Math.round((TEAM_CREDIT_BUDGET - creditsUsed) * 10) / 10

  const currentPack = useMemo(() => {
    if (stage !== 'DRAFT' || pickedXI.length >= squadSize) return []
    return generateCountryRandomPack(landedCountry, pickedIds, scoreBasis, roomCode, pickedXI.length, spinNonce, format, overseasCount)
  }, [stage, landedCountry, pickedIds, scoreBasis, roomCode, pickedXI.length, squadSize, spinNonce, format, overseasCount])

  // Free-pick handled via handleSwitchMyTeam / handleSeatTeamChange above!

  function startRoomDraft() {
    if (!teamsConfirmed) return
    setSeats((prev) => prev.map((s, i) => (i === 0 ? { ...s, playerName: humanName.trim() || 'Player' } : s)))
    setParams({ room: roomCode, format, difficulty, basis: scoreBasis, name: humanName.trim() || 'Player' })
    setPickedXI([])
    setTournament(null)
    setSpinNonce(1)
    setIsSpinning(true)
    setStage('DRAFT')
  }

  function simulateAll10RoundRobin(userXI: Player[]) {
    const config: GameConfig = {
      mode: 'ROOM',
      format,
      difficulty,
      scoreBasis,
      condition,
      roomCode,
    }
    const orderedUser = autoOrderPlayingXI(userXI, format)
    const humanIds = new Set(orderedUser.map((p) => p.id))
    const teams: TeamSetup[] = roomRoster.map((meta, idx) => ({
      meta,
      xi: idx === 0 ? orderedUser : buildAiPlayingXI(scoreBasis, format, difficulty, condition, `${roomCode}-t-${idx}`, humanIds),
      intent: 'BALANCED',
      bowlPlan: 'BALANCED',
    }))

    // Pure 10-Team IPL-Format Tournament (14 matches per team = 70 league matches, NO pools!)
    const result = runRoundRobinTournament(teams, config, `${roomCode}-${Date.now().toString(36).slice(-4)}`)
    setTournament(result)
    setLiveMatchIdx(0)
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
    setRoomKeyMatch(keyMatch)
    setRoomAnalyst(buildAnalystReport(userTeam, oppTeam, keyMatch, config))
    setStage('PLAYING')
  }

  function pickPlayer(p: Player) {
    if (pickedXI.length >= squadSize || pickedIds.has(p.id)) return
    if (creditsUsed + p.credits > TEAM_CREDIT_BUDGET) return
    if (overseasCap !== null && p.isOverseas && overseasCount >= overseasCap) return
    const next = [...pickedXI, p]
    setPickedXI(next)
    if (next.length < squadSize) {
      setManualCountry(null)
      setSpinNonce((n) => n + 1)
      setIsSpinning(true)
    }
  }

  function removePlayer(id: string) {
    setPickedXI((prev) => prev.filter((p) => p.id !== id))
  }

  function quickAutoDraftAndSimulate() {
    const xi = buildAiPlayingXI(scoreBasis, format, difficulty, condition, `${roomCode}-quick-user`)
    setPickedXI(xi)
    simulateAll10RoundRobin(xi)
  }

  function copyLink() {
    const url = `${window.location.origin}/room?room=${roomCode}&format=${format}&difficulty=${difficulty}&basis=${scoreBasis}`
    navigator.clipboard?.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const inspectedMatch = tournament?.matches[activeMatchIdx]
  const inspectedTeamA = inspectedMatch ? tournament?.standings.find((s) => s.teamId === inspectedMatch.teamAId) : undefined
  const inspectedTeamB = inspectedMatch ? tournament?.standings.find((s) => s.teamId === inspectedMatch.teamBId) : undefined

  return (
    <main id="main" className="min-h-screen bg-transparent py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* === LOBBY === */}
        {stage === 'LOBBY' && (
          <div className="space-y-6">
            <div className="war-panel chamfer p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-xs font-bold uppercase tracking-widest text-cyan flex items-center gap-1.5">
                  <Users className="h-4 w-4" />
                  Room Tournament · Always 10 Teams · 14 Matches/Team (70 League Matches · No Pools)
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase mt-1">
                  Who Has the Best Playing XI?
                </h1>
                <p className="text-xs text-text-muted mt-1">
                  Code: <strong className="text-gold tracking-[0.2em]">{roomCode}</strong> · {syncedMembers} human tab(s) synced · AI seats labelled simply as <strong>AI</strong>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setRoomCode(generateRoomCode())} className="px-3.5 py-2.5 bg-war-elevated border border-war-border text-xs font-display font-bold uppercase cursor-pointer chamfer-sm">
                  New Code
                </button>
                  <button type="button" onClick={handleAddLocalFriend} disabled={teamsConfirmed} className="px-3 py-2.5 bg-cyan text-war text-xs font-display font-bold uppercase chamfer-sm disabled:opacity-40">
                    + Add Player
                  </button>
                  <button type="button" onClick={copyLink} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gold text-war text-xs font-display font-bold uppercase chamfer-sm">
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied!' : 'Copy Invite Link'}
                  </button>
              </div>
            </div>

            {/* Human name + 16 IPL teams selector */}
            <div className="war-panel chamfer p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-4">
                  <label htmlFor="room-human-name" className="block font-display text-xs font-bold uppercase tracking-widest text-turf-bright mb-1.5">
                    Your Name (Shown on Leaderboard)
                  </label>
                  <input
                    id="room-human-name"
                    type="text"
                    value={humanName}
                    onChange={(e) => setHumanName(e.target.value)}
                    placeholder="Enter your name…"
                    className="w-full bg-war border border-war-border px-3.5 py-2.5 text-sm chamfer-sm"
                  />
                </div>
                <div className="md:col-span-8">
                  {format === 'IPL' ? (
                    <>
                      <p className="font-display text-xs font-bold uppercase tracking-widest text-gold mb-2">
                        Pick Your Team Freely (Any of 15 IPL Teams — No FIFO!)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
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
                              className={`px-2.5 py-1.5 text-[11px] font-display font-bold uppercase chamfer-sm border transition-all disabled:opacity-35 disabled:cursor-not-allowed ${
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
                      <label htmlFor="room-custom-team" className="block font-display text-xs font-bold uppercase tracking-widest text-gold mb-1.5">
                        Your Team Name ({format} — Custom Name Only, No IPL Teams)
                      </label>
                      <input
                        id="room-custom-team"
                        type="text"
                        value={customTeamName}
                        onChange={(e) => setCustomTeamName(e.target.value)}
                        placeholder={humanName.trim() ? `${humanName.trim()} XI` : 'Enter your team name…'}
                        className="w-full bg-war border border-war-border px-3.5 py-2.5 text-sm chamfer-sm"
                      />
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Mandatory Pre-Room Settings */}
            <div className="war-panel chamfer p-6 grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block font-display text-xs font-bold uppercase tracking-widest text-gold mb-2">Score Basis (Locked Pre-Room)</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['CURRENT_FORM', 'ALL_TIME'] as const).map((b) => (
                    <button key={b} type="button" onClick={() => setScoreBasis(b)} className={`py-2.5 font-display text-xs font-bold uppercase cursor-pointer chamfer-sm border ${scoreBasis === b ? 'bg-gold text-war border-gold' : 'bg-war text-text-muted border-war-border'}`}>
                      {b === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-display text-xs font-bold uppercase tracking-widest text-turf-bright mb-2">Format</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['T20', 'ODI', 'TEST', 'IPL'] as const).map((f) => (
                    <button key={f} type="button" onClick={() => setFormat(f)} className={`py-2.5 font-display text-xs font-bold uppercase cursor-pointer chamfer-sm border ${format === f ? 'bg-turf text-war border-turf' : 'bg-war text-text-muted border-war-border'}`}>
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-display text-xs font-bold uppercase tracking-widest text-cyan mb-2">Difficulty</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['EASY', 'MEDIUM', 'HARD'] as const).map((d) => (
                    <button key={d} type="button" onClick={() => setDifficulty(d)} className={`py-2.5 font-display text-xs font-bold uppercase cursor-pointer chamfer-sm border ${difficulty === d ? 'bg-cyan text-war border-cyan' : 'bg-war text-text-muted border-war-border'}`}>
                      {DIFFICULTY_META[d].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block font-display text-[11px] font-bold uppercase text-gold mb-1">Choose Stadium</label>
                <select value={stadiumId} onChange={(e) => setStadiumId(e.target.value)} className="w-full bg-war border border-war-border px-3 py-2.5 text-sm chamfer-sm">
                  {INDIA_STADIUMS.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.city})</option>)}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={toggleConfirmTeams}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-3 font-display text-xs font-bold uppercase chamfer-sm border ${
                    teamsConfirmed
                      ? 'bg-war-elevated text-gold border-gold'
                      : 'bg-gold text-war border-gold'
                  }`}
                >
                  {teamsConfirmed ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  {teamsConfirmed ? 'Teams Confirmed' : 'Confirm Teams'}
                </button>
                <button
                  type="button"
                  onClick={startRoomDraft}
                  disabled={!teamsConfirmed}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 bg-turf hover:bg-turf-bright text-war font-display text-xs font-bold uppercase chamfer-sm disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Play className="h-4 w-4 fill-current" /> Draft Players
                </button>
              </div>
            </div>

            {/* 10 Active Room Seats — Switch Own Team & Host Kick! */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {roomRoster.map((t, idx) => {
                const seat = seats[idx]
                const hasHuman = Boolean(seat.playerName)
                return (
                  <div key={`${t.id}-${idx}`} className={`war-panel chamfer-sm p-3.5 space-y-2 ${seat.isHost ? 'border-turf' : hasHuman ? 'border-cyan' : ''}`}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-2 py-0.5 text-[10px] font-display font-bold text-war chamfer-sm" style={{ backgroundColor: t.primaryColor }}>
                        {t.shortCode}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] font-display uppercase text-text-muted truncate max-w-[70px]">
                          {seat.isHost ? `${humanName.trim() || 'Host'} ★` : seat.playerName ?? 'AI'}
                        </span>
                        {isHost && hasHuman && !seat.isHost && (
                          <button
                            type="button"
                            onClick={() => handleHostKick(idx)}
                            title={`Kick ${seat.playerName}`}
                            className="p-0.5 text-cherry hover:bg-cherry-soft rounded"
                          >
                            <UserX className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="font-display text-xs font-bold uppercase text-text-primary truncate">{t.name}</p>
                    {!teamsConfirmed && format === 'IPL' && (
                      <select
                        value={seat.teamId}
                        onChange={(e) => handleSeatTeamChange(idx, e.target.value)}
                        aria-label={`Switch team for seat ${idx + 1}`}
                        className="w-full bg-war border border-war-border px-1.5 py-1 text-[10px] font-display uppercase text-text-primary chamfer-sm"
                      >
                        {ALL_IPL_TEAMS.map((opt) => (
                          <option
                            key={opt.id}
                            value={opt.id}
                            disabled={seats.some((s, k) => k !== idx && s.teamId === opt.id)}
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

        {/* === ROOM DRAFT (Country Scroll Roulette — NO position lock) === */}
        {stage === 'DRAFT' && (
          <div className="space-y-5">
            <div className="war-panel chamfer p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-xs uppercase tracking-widest text-turf-bright">
                  {roomRoster[0].managerName} ({roomRoster[0].shortCode}) · Pick {pickedXI.length + 1}/{squadSize} · {format} · {scoreBasis === 'CURRENT_FORM' ? 'Current Form' : 'All-Time'}
                  {format === 'IPL' ? ` · OS ${overseasCount}/4${iplOverseasLocked ? ' (India Only!)' : ''}` : ' · No OS Cap'}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold uppercase">
                  Room {roomCode} — Pick Random Players by Country
                </h1>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <span className={`px-3 py-1.5 font-display text-xs font-bold uppercase chamfer-sm border ${creditsLeft < 10 ? 'bg-cherry-soft text-cherry border-cherry' : 'bg-war text-turf-bright border-turf/50'}`}>
                  Credits: {creditsLeft.toFixed(1)}/{TEAM_CREDIT_BUDGET}
                </span>
                {pickedXI.length >= 11 && (
                  <button
                    type="button"
                    onClick={() => simulateAll10RoundRobin(pickedXI.slice(0, 11))}
                    className="px-4 py-2.5 bg-turf text-war font-display text-xs font-bold uppercase chamfer-sm"
                  >
                    Start 70-Match Tournament →
                  </button>
                )}
                <button type="button" onClick={quickAutoDraftAndSimulate} className="px-4 py-2.5 bg-gold text-war font-display text-xs font-bold uppercase chamfer-sm">
                  Auto-Finish & Play 70 Matches →
                </button>
              </div>
            </div>

            <CountryRoulette
              countries={availableCountries}
              targetCountry={landedCountry}
              spinningKey={`${roomCode}-${pickedXI.length}-${spinNonce}`}
              isSpinning={isSpinning}
              onLanded={() => setIsSpinning(false)}
            />
            {availableCountries.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-display uppercase text-text-muted mr-1">Country:</span>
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
                      landedCountry === c ? 'bg-turf text-war border-turf' : 'bg-war-card text-text-muted border-war-border'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {!isSpinning && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentPack.map((p) => {
                  const posInfo = getPositionRangeForFormat(p, format)
                  const rec = p.records[format]
                  return (
                    <div key={p.id} className="war-panel chamfer p-4 flex flex-col justify-between gap-3">
                      <div>
                        <span className="text-[10px] font-display font-bold uppercase text-gold">
                          {ROLE_LABELS[p.role]} · {p.country}
                          {p.isUncapped && <span className="ml-1 text-cyan">· UNCAPPED</span>}
                        </span>
                        <h2 className="mt-1 font-display text-lg font-bold uppercase">{p.name}</h2>
                        <p className="text-[11px] text-turf-bright font-display font-bold mt-1">
                          Best: {formatPosShort(posInfo.range)} (Ideal #{posInfo.ideal})
                        </p>
                        <p className="mt-2 text-xs text-text-muted tabular-nums">
                          {p.role === 'BOWL' ? `${rec.wickets} wkts · Econ ${rec.econ || '—'}` : `${rec.runs.toLocaleString()} runs · SR ${rec.sr || '—'}`}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setPopupPlayer(p)} className="py-2 bg-war-elevated border border-war-border text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm inline-flex items-center justify-center gap-1">
                          <FileBarChart2 className="h-3.5 w-3.5 text-gold" /> Records
                        </button>
                        <button type="button" onClick={() => pickPlayer(p)} disabled={pickedXI.length >= squadSize || creditsUsed + p.credits > TEAM_CREDIT_BUDGET} className="py-2 bg-turf text-war text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm disabled:opacity-40">
                          Add ({p.credits.toFixed(1)})
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {pickedXI.length > 0 && (
              <div className="war-panel chamfer p-4">
                <p className="font-display text-xs font-bold uppercase tracking-widest text-text-muted mb-2">
                  Picked Squad ({pickedXI.length}/{squadSize} · Used {creditsUsed.toFixed(1)} Cr · Click × to Remove)
                </p>
                <div className="flex flex-wrap gap-2">
                  {pickedXI.map((p) => (
                    <span key={p.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-war border border-war-border text-xs chamfer-sm">
                      <strong className="text-turf-bright">{p.role}</strong> {p.shortName}
                      <span className="text-[10px] text-gold">({p.credits.toFixed(1)})</span>
                      <button type="button" onClick={() => removePlayer(p.id)} aria-label={`Remove ${p.name}`} className="text-cherry cursor-pointer">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* === LIVE 70-MATCH TOURNAMENT BROADCAST (20x Default · Skip ONLY when YOU play!) === */}
        {stage === 'PLAYING' && tournament && (() => {
          const curMatch = tournament.matches[liveMatchIdx]
          const prevMatch = liveMatchIdx > 0 ? tournament.matches[liveMatchIdx - 1] : null
          const humanId = roomRoster[0].id
          const isHumanPlaying = Boolean(curMatch && (curMatch.teamAId === humanId || curMatch.teamBId === humanId))
          const tA = curMatch ? tournament.standings.find((s) => s.teamId === curMatch.teamAId) : undefined
          const tB = curMatch ? tournament.standings.find((s) => s.teamId === curMatch.teamBId) : undefined
          const completedSoFar = tournament.matches.slice(0, liveMatchIdx)
          return (
            <div className="space-y-6">
              <div className="war-panel chamfer p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
                    Live Tournament Broadcast · Match {liveMatchIdx + 1} / {tournament.matches.length} (14 Matches Each)
                  </p>
                  <p className="text-xs text-text-muted">
                    {isHumanPlaying ? 'Your team is playing — Skip Match unlocked!' : 'AI vs AI Match — auto-playing at 20x (no skip)'}
                  </p>
                </div>
                <div className="w-40 h-2 bg-war rounded-full overflow-hidden">
                  <div
                    className="h-full bg-turf transition-all"
                    style={{ width: `${((liveMatchIdx + 1) / tournament.matches.length) * 100}%` }}
                  />
                </div>
              </div>

              {curMatch && tA && tB && (
                <LiveScoreboardSim
                  key={curMatch.id}
                  match={curMatch}
                  teamAShort={tA.shortCode}
                  teamBShort={tB.shortCode}
                  defaultSpeed={16}
                  canSkip={isHumanPlaying}
                  showNextButton={true}
                  nextLabel={liveMatchIdx + 1 >= tournament.matches.length ? 'Final Trophy' : 'Next Match'}
                  matchLabel={`Match ${liveMatchIdx + 1}/${tournament.matches.length}`}
                  onComplete={() => {
                    if (liveMatchIdx + 1 >= tournament.matches.length) {
                      setStage('RESULTS')
                    } else {
                      setLiveMatchIdx((i) => i + 1)
                    }
                  }}
                />
              )}

              {prevMatch && <MatchScorecard match={prevMatch} compact />}

              <StatsCorner
                matches={completedSoFar}
                totalMatches={tournament.matches.length}
                highlightTeamNames={roomRoster.filter((t) => t.isHuman).map((t) => t.name)}
                allTeamNames={tournament.standings.map((s) => s.teamName)}
              />
            </div>
          )
        })()}

        {/* === FINAL ROUND-ROBIN TROPHY RESULTS === */}
        {stage === 'RESULTS' && tournament && (
          <div className="space-y-8">
            <div className="war-panel chamfer p-6 sm:p-8 border-gold/60 text-center space-y-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 bg-gold text-war font-display text-xs font-bold uppercase tracking-widest chamfer-sm">
                <Trophy className="h-4 w-4" />
                Final Trophy · 10-Team Round-Robin Complete (14 Matches/Team · 70 Total)
              </span>
              <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase mt-2">
                {tournament.champion.teamName}
              </h1>
              <p className="text-sm sm:text-base text-turf-bright font-display uppercase tracking-wider">
                Champion: {tournament.champion.managerName} · {tournament.champion.points} pts ({tournament.champion.won}W – {tournament.champion.lost}L)
              </p>
              <div className="pt-3 flex flex-wrap justify-center gap-3">
                <button type="button" onClick={() => simulateAll10RoundRobin(pickedXI)} className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-turf text-war font-display text-xs font-bold uppercase chamfer-sm">
                  <RotateCcw className="h-3.5 w-3.5" /> Re-Play 70 Matches
                </button>
                <button type="button" onClick={() => setStage('LOBBY')} className="px-5 py-2.5 bg-war-elevated border border-war-border text-xs font-display font-bold uppercase cursor-pointer chamfer-sm">
                  New Room
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Mascot3D
                name={tournament.champion.mascotName}
                teamName={`🏆 #1 Champion · ${tournament.champion.teamName} (${tournament.champion.managerName})`}
                archetype={tournament.champion.mascotType}
                primaryColor={tournament.champion.primaryColor}
                secondaryColor="#101c25"
                accentColor="#f0b429"
                winEmote={tournament.champion.winEmote}
                loseEmote={tournament.champion.loseEmote}
                mood="DANCE"
                height={275}
              />
              {(() => {
                const last = tournament.standings[tournament.standings.length - 1]
                return (
                  <Mascot3D
                    name={last.mascotName}
                    teamName={`#10 · ${last.teamName} (${last.managerName})`}
                    archetype={last.mascotType}
                    primaryColor={last.primaryColor}
                    secondaryColor="#101c25"
                    accentColor="#38bdf8"
                    winEmote={last.winEmote}
                    loseEmote={last.loseEmote}
                    mood="CRY"
                    height={275}
                  />
                )
              })()}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              {[
                { label: 'Best Batter', name: tournament.bestBatter.name, meta: `${tournament.bestBatter.runs} runs · Avg ${tournament.bestBatter.avg} (${tournament.bestBatter.teamName})` },
                { label: 'Best Bowler', name: tournament.bestBowler.name, meta: `${tournament.bestBowler.wickets} wkts · Econ ${tournament.bestBowler.econ} (${tournament.bestBowler.teamName})` },
                { label: 'MVP', name: tournament.mvp.name, meta: `${tournament.mvp.points} pts (${tournament.mvp.teamName})` },
                { label: 'Best Tactician', name: tournament.bestTactician.teamName, meta: `Fit: ${tournament.bestTactician.fitScore}/100 (${tournament.bestTactician.managerName})` },
              ].map((a) => (
                <div key={a.label} className="war-panel chamfer-sm p-4">
                  <p className="text-[10px] font-display uppercase tracking-widest text-gold flex items-center gap-1">
                    <Award className="h-3.5 w-3.5" /> {a.label}
                  </p>
                  <p className="mt-1 font-display text-base font-bold truncate">{a.name}</p>
                  <p className="text-[11px] text-text-muted mt-0.5 truncate">{a.meta}</p>
                </div>
              ))}
            </div>

            <div className="war-panel chamfer p-5 overflow-x-auto">
              <h2 className="font-display text-xl font-bold uppercase mb-4">
                IPL-Format Round-Robin Table (No Pools · AI Labelled Strictly as “AI”)
              </h2>
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-war-border text-text-muted font-display uppercase text-[11px]">
                    <th className="py-2.5 pr-3 text-left">Pos</th>
                    <th className="py-2.5 pr-4 text-left">IPL Franchise & Manager</th>
                    <th className="py-2.5 px-2 text-center">P</th>
                    <th className="py-2.5 px-2 text-center">W</th>
                    <th className="py-2.5 px-2 text-center">L</th>
                    <th className="py-2.5 px-2 text-center">{format === 'TEST' ? 'D' : 'NR'}</th>
                    <th className="py-2.5 px-2 text-center">Pts</th>
                    <th className="py-2.5 px-2 text-right">{format === 'TEST' ? 'Quotient' : 'NRR'}</th>
                    <th className="py-2.5 pl-3 text-right">Fit</th>
                  </tr>
                </thead>
                <tbody>
                  {tournament.standings.map((r, i) => (
                    <tr key={r.teamId} className={`border-b border-war-border/60 last:border-0 ${r.isHuman ? 'bg-gold/22 ring-1 ring-inset ring-gold' : i === 0 ? 'bg-war-elevated/70' : ''}`}>
                      <td className="py-3 pr-3 font-display font-bold">
                        {i === 0 ? '🏆 1' : i + 1}
                        {i < 4 && <span className="ml-1 text-[10px] text-gold">Q</span>}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 text-[10px] font-display font-bold text-war chamfer-sm shrink-0" style={{ backgroundColor: r.primaryColor }}>
                            {r.shortCode}
                          </span>
                          <div>
                            <p className="font-display font-bold leading-tight flex items-center gap-1.5">
                              {r.teamName}
                              {r.isHuman && <span className="px-1.5 py-0.5 bg-gold text-war text-[9px] uppercase rounded">Your Team</span>}
                            </p>
                            <p className="text-[10px] text-text-muted">{r.isHuman ? r.managerName : 'AI'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums">{r.played}</td>
                      <td className="py-3 px-2 text-center tabular-nums text-turf-bright font-semibold">{r.won}</td>
                      <td className="py-3 px-2 text-center tabular-nums text-cherry">{r.lost}</td>
                      <td className="py-3 px-2 text-center tabular-nums">{r.tiedOrDrawn}</td>
                      <td className="py-3 px-2 text-center font-display font-bold text-gold tabular-nums">{r.points}</td>
                      <td className={`py-3 px-2 text-right font-display font-bold tabular-nums ${r.nrrOrQuotient >= 0 ? 'text-gold' : 'text-text-muted'}`}>
                        {r.nrrOrQuotient >= 0 && format !== 'TEST' ? `+${r.nrrOrQuotient.toFixed(3)}` : r.nrrOrQuotient.toFixed(3)}
                      </td>
                      <td className="py-3 pl-3 text-right tabular-nums text-text-muted">{r.positionFitAvg}/100</td>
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
                    secondaryColor="#101c25"
                    accentColor="#f0b429"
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
                    secondaryColor="#101c25"
                    accentColor="#38bdf8"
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
