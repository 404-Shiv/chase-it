import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, Plus, ShieldCheck, Shuffle, X } from 'lucide-react'
import { ERA_SQUADS } from '../data/eraSquads'
import { PLAYERS } from '../data/players'
import type { EraSquad, GameFormat, Player, PlayerRole, ScoreBasis } from '../data/types'
import { getPositionRangeForFormat } from '../engine/positions'
import { getCreditsUsed, TEAM_CREDIT_BUDGET } from '../engine/draftEngine'
import { downloadPlayingXIPdf } from '../utils/exportPlayingXIPdf'

interface EraDraftPickerProps {
  format: GameFormat
  scoreBasis: ScoreBasis
  squadSize: number
  overseasCap: number | null
  pickedXI: Player[]
  enforceCreditCap?: boolean
  excludedIds?: Set<string>
  onPickPlayer: (player: Player) => void
  onRemovePlayer: (playerId: string) => void
  onOpenRecords: (player: Player) => void
  onAutoFill?: () => void
  onProceed?: () => void
  proceedLabel?: string
  initialEraId?: string
  eraSequence?: string[]
  teamName?: string
  managerName?: string
  stadiumName?: string
}

const COUNTRY_BADGE: Record<string, { code: string; color: string }> = {
  India: { code: 'IND', color: '#C82560' },
  Australia: { code: 'AUS', color: '#D49A2A' },
  England: { code: 'ENG', color: '#9E3228' },
  'South Africa': { code: 'RSA', color: '#4E7A38' },
  'West Indies': { code: 'WI', color: '#7D2036' },
  'New Zealand': { code: 'NZ', color: '#1E1916' },
  'Sri Lanka': { code: 'SL', color: '#A65B2B' },
  Afghanistan: { code: 'AFG', color: '#B04A6E' },
  Pakistan: { code: 'PAK', color: '#3F6A34' },
  Bangladesh: { code: 'BAN', color: '#2F6F4E' },
}

const ROLE_SECTIONS: Array<{ role: PlayerRole; title: string; badge: string }> = [
  { role: 'BAT', title: 'Batters', badge: 'BAT' },
  { role: 'WK', title: 'Wicketkeepers', badge: 'WK' },
  { role: 'AR', title: 'All-rounders', badge: 'AR' },
  { role: 'BOWL', title: 'Bowlers', badge: 'BOWL' },
]

function pickNextEra(currentEra: EraSquad | null, overseasLocked: boolean): EraSquad {
  let pool = ERA_SQUADS.filter((e) => {
    if (overseasLocked) return e.country === 'India' && e.id !== currentEra?.id
    if (!currentEra) return true
    return e.country !== currentEra.country
  })
  if (pool.length === 0) pool = ERA_SQUADS.filter((e) => e.id !== currentEra?.id)
  if (pool.length === 0) pool = ERA_SQUADS
  return pool[Math.floor(Math.random() * pool.length)]
}

function EraSquadReel({
  targetEra,
  spinNonce,
  isSpinning,
  overseasLocked,
  onLanded,
}: {
  targetEra: EraSquad
  spinNonce: number
  isSpinning: boolean
  overseasLocked: boolean
  onLanded: () => void
}) {
  const [displayIdx, setDisplayIdx] = useState(0)

  useEffect(() => {
    if (!isSpinning) {
      const idx = ERA_SQUADS.findIndex((e) => e.id === targetEra.id)
      if (idx >= 0) setDisplayIdx(idx)
      return
    }

    let tick = 0
    const totalTicks = 15
    let cancelled = false
    let timer = 0

    const step = () => {
      if (cancelled) return
      tick += 1
      if (tick >= totalTicks) {
        const idx = ERA_SQUADS.findIndex((e) => e.id === targetEra.id)
        if (idx >= 0) setDisplayIdx(idx)
        onLanded()
        return
      }
      setDisplayIdx((prev) => (prev + 1 + Math.floor(Math.random() * 2)) % ERA_SQUADS.length)
      const delay = 40 + Math.pow(tick, 1.8) * 5.8
      timer = window.setTimeout(step, delay)
    }

    timer = window.setTimeout(step, 30)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinNonce, isSpinning, targetEra.id])

  const windowItems = [-2, -1, 0, 1, 2].map((offset) => {
    const idx = (displayIdx + offset + ERA_SQUADS.length * 4) % ERA_SQUADS.length
    return { era: ERA_SQUADS[idx], isCenter: offset === 0 }
  })

  return (
    <div className="war-panel chamfer p-2 lg:p-4 space-y-1.5 lg:space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <p className="font-display text-[10px] sm:text-[11px] lg:text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
          <Shuffle className={`h-3 w-3 lg:h-3.5 lg:w-3.5 ${isSpinning ? 'animate-spin' : ''}`} />
          {isSpinning
            ? overseasLocked
              ? 'OS Full · Scrolling India…'
              : 'Scrolling Era Squad…'
            : `${targetEra.label} (${targetEra.country})`}
        </p>
        <span className="text-[9px] lg:text-[10px] font-display uppercase tracking-wider text-text-muted">
          Auto Random
        </span>
      </div>

      {/* Slim Horizontal Era Squad Strip (3 focused items on narrow phones, 5 on sm+) */}
      <div className="relative overflow-hidden bg-war border border-war-border py-1 lg:py-2 px-1 lg:px-2 chamfer-sm">
        <div className={`grid grid-cols-3 sm:grid-cols-5 gap-1 lg:gap-2 items-center transition-all duration-100 ${isSpinning ? 'ci-reel-blur' : ''}`}>
          {windowItems.map((item, i) => {
            const b = COUNTRY_BADGE[item.era.country] ?? { code: item.era.country.slice(0, 3).toUpperCase(), color: '#C82560' }
            const outerEdge = i === 0 || i === 4
            return (
              <div
                key={`${item.era.id}-${i}`}
                className={`${outerEdge ? 'hidden sm:block' : ''} text-center py-1 px-1 lg:py-1.5 lg:px-2 transition-all chamfer-sm border ${
                  item.isCenter
                    ? isSpinning
                      ? 'bg-gold/15 border-gold scale-[1.02] lg:scale-105 text-text-primary shadow-sm'
                      : 'ci-pop bg-turf-soft border-gold scale-[1.02] lg:scale-105 text-text-primary shadow-sm ring-1 ring-gold/30'
                    : 'bg-war-card/50 border-war-border/40 text-text-muted opacity-50 scale-95'
                }`}
              >
                <span
                  className="inline-block px-1 py-0 text-[8px] lg:text-[9px] font-display font-bold text-white rounded-sm mb-0.5 leading-tight"
                  style={{ backgroundColor: item.isCenter ? b.color : '#6B615A' }}
                >
                  {b.code}
                </span>
                <p className="font-display text-[10px] lg:text-xs font-extrabold uppercase truncate leading-tight">
                  {item.era.label}
                </p>
              </div>
            )
          })}
        </div>
      </div>

      {!isSpinning && (
        <p className="text-center text-[10px] lg:text-[11px] text-text-muted leading-tight line-clamp-1 lg:line-clamp-none">
          <strong className="text-text-primary">{targetEra.country} · {targetEra.year}</strong> — {targetEra.summary}
        </p>
      )}
    </div>
  )
}

function RoleVerticalList({
  id,
  title,
  badge,
  players,
  format,
  pickedIds,
  creditsUsed,
  enforceCreditCap,
  overseasCount,
  overseasCap,
  squadFull,
  onPick,
  onOpenRecords,
}: {
  id: string
  title: string
  badge: string
  players: Player[]
  format: GameFormat
  pickedIds: Set<string>
  creditsUsed: number
  enforceCreditCap: boolean
  overseasCount: number
  overseasCap: number | null
  squadFull: boolean
  onPick: (p: Player) => void
  onOpenRecords: (p: Player) => void
}) {
  if (players.length === 0) return null

  return (
    <section id={id} className="space-y-1.5 lg:space-y-2.5 scroll-mt-14">
      <div className="flex items-center justify-between gap-2 pb-1 border-b border-war-border/70">
        <div className="flex items-center gap-1.5">
          <h3 className="font-display text-sm lg:text-base font-extrabold uppercase text-text-primary">{title}</h3>
          <span className="inline-flex h-4 min-w-4 lg:h-5 lg:min-w-5 items-center justify-center rounded-full bg-gold px-1.5 font-display text-[10px] font-bold text-white tabular-nums">
            {players.length}
          </span>
        </div>
        <span className="hidden lg:inline text-[10px] text-text-muted">Tap card for 4-format record</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-1.5 sm:gap-2 lg:gap-2.5">
        {players.map((p) => {
          const rec = p.records[format]
          const pos = getPositionRangeForFormat(p, format)
          const slots: number[] = []
          for (let s = pos.range[0]; s <= Math.min(pos.range[1], pos.range[0] + 2); s++) {
            slots.push(s)
          }
          const alreadyPicked = pickedIds.has(p.id)
          const overBudget = enforceCreditCap && creditsUsed + p.credits > TEAM_CREDIT_BUDGET
          const overCap = overseasCap !== null && p.isOverseas && overseasCount >= overseasCap
          const disabled = alreadyPicked || squadFull || overBudget || overCap

          return (
            <article
              key={p.id}
              onClick={() => onOpenRecords(p)}
              className={`group rounded-lg lg:rounded-xl border p-2 sm:p-2.5 lg:p-3 transition-all cursor-pointer select-none flex flex-col justify-between gap-1.5 hover:-translate-y-0.5 active:scale-[0.98] ${
                alreadyPicked
                  ? 'ci-pop border-gold bg-turf-soft shadow-sm'
                  : 'border-war-border bg-war hover:border-gold hover:shadow-md'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-start justify-between gap-1.5">
                  <p className="font-display text-xs sm:text-sm font-extrabold leading-tight text-text-primary group-hover:text-gold transition-colors truncate">
                    {p.name}
                  </p>
                  <span className="shrink-0 rounded-full bg-text-primary px-1.5 py-0 font-display text-[8px] sm:text-[9px] font-bold uppercase tracking-wide text-war leading-4">
                    {badge}
                  </span>
                </div>

                <p className="text-[9px] sm:text-[10px] text-text-muted truncate">
                  {p.hand} · {p.bowlingType === 'NONE' ? 'No bowl' : p.bowlingType}
                  <span className="font-display font-bold text-gold ml-1.5">{p.credits.toFixed(1)} Cr</span>
                </p>

                <div className="flex flex-wrap items-center gap-1 text-[9px] sm:text-[10px]">
                  <span className="rounded bg-war-elevated px-1 py-0.5 font-bold text-text-primary tabular-nums">
                    {rec.matches}m
                  </span>
                  {p.role === 'BOWL' ? (
                    <>
                      <span className="rounded bg-war-elevated px-1 py-0.5 font-bold text-text-primary tabular-nums">
                        <strong className="text-gold">{rec.wickets}</strong>w
                      </span>
                      <span className="rounded bg-war-elevated px-1 py-0.5 font-bold text-text-primary tabular-nums">
                        E {rec.econ > 0 ? rec.econ : '—'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="rounded bg-war-elevated px-1 py-0.5 font-bold text-text-primary tabular-nums">
                        <strong className="text-gold">{rec.runs.toLocaleString()}</strong>r
                      </span>
                      <span className="rounded bg-war-elevated px-1 py-0.5 font-bold text-text-primary tabular-nums">
                        A {rec.matches ? rec.avg : '—'}
                      </span>
                      <span className="rounded bg-war-elevated px-1 py-0.5 font-bold text-text-primary tabular-nums">
                        SR {rec.matches ? rec.sr : '—'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-war-border/60">
                <div className="flex items-center gap-0.5">
                  {slots.map((s) => (
                    <span
                      key={s}
                      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-gold/15 border border-gold/45 font-display text-[9px] font-extrabold text-gold tabular-nums"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={(e) => {
                    e.stopPropagation()
                    onPick(p)
                  }}
                  className={`inline-flex items-center gap-0.5 rounded-full px-2 py-1 font-display text-[9px] sm:text-[10px] font-bold uppercase tracking-wide transition-colors ${
                    alreadyPicked
                      ? 'bg-text-primary text-war cursor-default'
                      : disabled
                        ? 'bg-war-elevated text-text-muted cursor-not-allowed opacity-60'
                        : 'bg-gold text-white hover:bg-gold-bright cursor-pointer'
                  }`}
                >
                  {alreadyPicked ? (
                    <>
                      <Check className="h-3 w-3" /> In
                    </>
                  ) : overCap ? (
                    'OS'
                  ) : overBudget ? (
                    'Cr'
                  ) : (
                    <>
                      <Plus className="h-3 w-3" /> Add
                    </>
                  )}
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

/**
 * Era-Squad Random Scrolling Draft Picker:
 * - Animated scrolling reel randomly picks an Era Squad on start AND after every pick!
 * - Zero static stacked country/era button layers!
 * - Zero Swap button, zero fake ratings, vertical scroll-down player cards!
 * - Click any player card for full 4-format Records Popup.
 */
export function EraDraftPicker({
  format,
  squadSize,
  overseasCap,
  pickedXI,
  enforceCreditCap = true,
  excludedIds,
  onPickPlayer,
  onRemovePlayer,
  onOpenRecords,
  onAutoFill,
  onProceed,
  proceedLabel = 'Arrange & Play →',
  initialEraId,
  eraSequence,
  teamName = 'My Playing XI',
  managerName,
  stadiumName,
}: EraDraftPickerProps) {
  const [turnIndex, setTurnIndex] = useState(0)
  const [targetEra, setTargetEra] = useState<EraSquad>(() => {
    const seqId = eraSequence?.[0]
    if (seqId) {
      const seqEra = ERA_SQUADS.find((e) => e.id === seqId)
      if (seqEra) return seqEra
    }
    const preset = initialEraId ? ERA_SQUADS.find((e) => e.id === initialEraId) : undefined
    return preset ?? pickNextEra(null, false)
  })
  const [spinNonce, setSpinNonce] = useState(1)
  const [isSpinning, setIsSpinning] = useState(true)
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL')
  const prevPickedLenRef = useRef<number>(pickedXI.length)
  const topRef = useRef<HTMLDivElement | null>(null)
  const seqKeyRef = useRef<string>(eraSequence?.join(',') ?? '')

  // Re-sync starting era if a shared random era sequence arrives from the host
  useEffect(() => {
    const nextKey = eraSequence?.join(',') ?? ''
    if (!nextKey || nextKey === seqKeyRef.current) return
    seqKeyRef.current = nextKey
    const first = ERA_SQUADS.find((e) => e.id === eraSequence![0])
    if (first && pickedXI.length === 0) {
      setTurnIndex(0)
      setTargetEra(first)
      setSpinNonce((n) => n + 1)
      setIsSpinning(true)
    }
  }, [eraSequence, pickedXI.length])

  const overseasCount = pickedXI.filter((p) => p.isOverseas).length
  const overseasLocked = overseasCap !== null && overseasCount >= overseasCap

  // After EVERY pick, automatically trigger the Era Squad scrolling reel!
  // If a shared `eraSequence` is provided (Dual / Room), both players land on the exact same random countries.
  useEffect(() => {
    const prevLen = prevPickedLenRef.current
    prevPickedLenRef.current = pickedXI.length
    if (pickedXI.length <= prevLen || pickedXI.length >= squadSize) return

    const nextIdx = turnIndex + 1
    setTurnIndex(nextIdx)
    let next: EraSquad | undefined
    if (!overseasLocked && eraSequence && eraSequence.length > 0) {
      const seqId = eraSequence[nextIdx % eraSequence.length]
      next = ERA_SQUADS.find((e) => e.id === seqId)
    }
    if (!next) {
      next = pickNextEra(targetEra, overseasLocked)
    }
    setTargetEra(next)
    setRoleFilter('ALL')
    setSpinNonce((n) => n + 1)
    setIsSpinning(true)
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [pickedXI.length, squadSize, targetEra, overseasLocked, eraSequence, turnIndex])

  const pickedIds = useMemo(() => new Set(pickedXI.map((p) => p.id)), [pickedXI])
  const creditsUsed = getCreditsUsed(pickedXI)
  const creditsLeft = Math.round((TEAM_CREDIT_BUDGET - creditsUsed) * 10) / 10

  const eraPlayers = useMemo(() => {
    const map = new Map(PLAYERS.map((p) => [p.id, p]))
    return targetEra.playerIds
      .map((id) => map.get(id))
      .filter((p): p is Player => Boolean(p) && !(excludedIds?.has(p!.id) ?? false))
  }, [targetEra, excludedIds])

  const visibleSections = roleFilter === 'ALL' ? ROLE_SECTIONS : ROLE_SECTIONS.filter((s) => s.role === roleFilter)

  return (
    <div ref={topRef} className="space-y-2 lg:space-y-3.5 scroll-mt-12">
      {/* Compact Vault & Status Strip */}
      <div className="war-panel chamfer py-2 px-3 lg:p-3.5 flex flex-wrap items-center justify-between gap-1.5 lg:gap-2.5 sticky top-[40px] lg:static z-30">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 lg:px-3.5 lg:py-1 font-display text-[10px] lg:text-xs font-extrabold uppercase tracking-wide text-white shadow-sm tabular-nums">
            <ShieldCheck className="h-3 w-3 lg:h-3.5 lg:w-3.5" />
            {pickedXI.length}/{squadSize}
          </span>
          {enforceCreditCap && (
            <span className={`rounded-full border px-2 py-0.5 lg:px-2.5 lg:py-1 font-display text-[10px] lg:text-xs font-bold tabular-nums ${creditsLeft < 10 ? 'border-gold bg-turf-soft text-gold' : 'border-war-border bg-war text-text-primary'}`}>
              {creditsLeft.toFixed(1)} Cr
            </span>
          )}
          {overseasCap !== null && (
            <span className="rounded-full border border-war-border bg-war px-2 py-0.5 lg:px-2.5 lg:py-1 font-display text-[10px] lg:text-xs font-bold text-text-primary tabular-nums">
              OS {overseasCount}/{overseasCap}{overseasLocked ? ' · IND' : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {pickedXI.length >= 11 && (
            <button
              type="button"
              onClick={() =>
                downloadPlayingXIPdf({
                  teamName,
                  managerName,
                  format,
                  stadiumName,
                  squad: pickedXI,
                })
              }
              className="inline-flex items-center gap-1 rounded-md border border-gold bg-war px-2 py-1 font-display text-[10px] font-bold uppercase text-gold hover:bg-turf-soft"
            >
              <Download className="h-3 w-3" /> PDF
            </button>
          )}
          {onAutoFill && pickedXI.length < squadSize && (
            <button
              type="button"
              onClick={onAutoFill}
              className="rounded-md border border-war-border bg-war-elevated px-2.5 py-1 font-display text-[10px] font-bold uppercase text-text-primary hover:border-gold"
            >
              Auto-fill
            </button>
          )}
          {onProceed && pickedXI.length >= 11 && (
            <button
              type="button"
              onClick={onProceed}
              className="rounded-md bg-gold px-2.5 py-1 lg:px-3.5 font-display text-[10px] lg:text-[11px] font-bold uppercase text-white hover:bg-gold-bright shadow-sm"
            >
              {proceedLabel}
            </button>
          )}
        </div>
      </div>

      {/* Animated Scrolling Era Squad Reel */}
      <EraSquadReel
        targetEra={targetEra}
        spinNonce={spinNonce}
        isSpinning={isSpinning}
        overseasLocked={overseasLocked}
        onLanded={() => setIsSpinning(false)}
      />

      {/* Landed Era Squad Players — Horizontal 3/4-Col Compact Grid */}
      {!isSpinning && (
        <div key={targetEra.id} className="ci-rise war-panel chamfer p-2 sm:p-3 lg:p-4 space-y-2.5 lg:space-y-4">
          <div className="flex items-center gap-1.5 pb-1.5 border-b border-war-border/60 overflow-x-auto no-scrollbar flex-nowrap">
            {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`shrink-0 rounded-full px-2.5 py-0.5 lg:py-1 font-display text-[10px] lg:text-[11px] font-bold uppercase border ${
                  roleFilter === r
                    ? 'bg-gold text-white border-gold'
                    : 'bg-war text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {r === 'ALL' ? `All (${eraPlayers.length})` : `${r} (${eraPlayers.filter((p) => p.role === r).length})`}
              </button>
            ))}
          </div>

          {visibleSections.map((sec) => (
            <RoleVerticalList
              key={sec.role}
              id={`era-role-${sec.role}`}
              title={sec.title}
              badge={sec.badge}
              players={eraPlayers.filter((p) => p.role === sec.role)}
              format={format}
              pickedIds={pickedIds}
              creditsUsed={creditsUsed}
              enforceCreditCap={enforceCreditCap}
              overseasCount={overseasCount}
              overseasCap={overseasCap}
              squadFull={pickedXI.length >= squadSize}
              onPick={onPickPlayer}
              onOpenRecords={onOpenRecords}
            />
          ))}
        </div>
      )}

      {/* Compact Horizontal Vault Strip */}
      {pickedXI.length > 0 && (
        <div className="war-panel chamfer-sm py-2 px-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[10px] lg:text-xs font-bold uppercase tracking-wider text-text-primary">
              Vault ({pickedXI.length}/{squadSize} · tap × to drop)
            </p>
            {onProceed && pickedXI.length >= 11 && (
              <button
                type="button"
                onClick={onProceed}
                className="rounded-md bg-gold px-2.5 py-0.5 font-display text-[10px] font-bold uppercase text-white"
              >
                {proceedLabel}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap">
            {pickedXI.map((p) => (
              <div
                key={p.id}
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-war-border bg-war px-2 py-0.5 text-[10px] lg:text-xs"
              >
                <button
                  type="button"
                  onClick={() => onOpenRecords(p)}
                  className="hover:text-gold transition-colors cursor-pointer"
                >
                  <strong className="text-gold mr-0.5">{p.role}</strong>
                  {p.shortName}
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePlayer(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="text-text-muted hover:text-gold cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
