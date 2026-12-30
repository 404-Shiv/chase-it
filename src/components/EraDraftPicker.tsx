import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, Plus, ShieldCheck, Shuffle, X } from 'lucide-react'
import { ERA_SQUADS } from '../data/eraSquads'
import { PLAYERS } from '../data/players'
import type { GameFormat, Player, PlayerRole, ScoreBasis } from '../data/types'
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
  teamName?: string
  managerName?: string
  stadiumName?: string
}

const COUNTRY_CODE: Record<string, string> = {
  India: 'IN',
  Australia: 'AU',
  'Sri Lanka': 'SL',
  England: 'EN',
  'South Africa': 'SA',
  'West Indies': 'WI',
  'New Zealand': 'NZ',
  Pakistan: 'PK',
  Bangladesh: 'BD',
  Afghanistan: 'AF',
}

const ROLE_SECTIONS: Array<{ role: PlayerRole; title: string; badge: string }> = [
  { role: 'BAT', title: 'Batters', badge: 'BAT' },
  { role: 'WK', title: 'Wicketkeepers', badge: 'WK' },
  { role: 'AR', title: 'All-rounders', badge: 'AR' },
  { role: 'BOWL', title: 'Bowlers', badge: 'BOWL' },
]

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
    <section id={id} className="space-y-3 scroll-mt-24">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-war-border/70">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-lg font-extrabold text-text-primary">{title}</h3>
          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-gold px-2 font-display text-xs font-bold text-white tabular-nums">
            {players.length}
          </span>
        </div>
        <span className="text-[11px] text-text-muted">Scroll down · Click player for full record</span>
      </div>

      {/* Vertical Scroll-Down Grid — Every Player Clearly Visible */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
              className={`group rounded-2xl border p-3.5 transition-all cursor-pointer select-none flex flex-col justify-between gap-2.5 ${
                alreadyPicked
                  ? 'border-gold bg-turf-soft shadow-sm'
                  : 'border-war-border bg-war hover:border-gold hover:shadow-md'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-base font-extrabold leading-tight text-text-primary group-hover:text-gold transition-colors">
                    {p.name}
                  </p>
                  <span className="shrink-0 rounded-full bg-text-primary px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wide text-war">
                    {badge}
                  </span>
                </div>

                <p className="text-[11px] text-text-muted">
                  {p.hand} · {p.bowlingType === 'NONE' ? 'Does not bowl' : p.bowlingType}
                  <span className="font-display font-bold text-gold ml-2">{p.credits.toFixed(1)} Cr</span>
                </p>

                {/* Real Format Numbers Summary (Zero Fake Ratings!) */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                    {rec.matches}m
                  </span>
                  {p.role === 'BOWL' ? (
                    <>
                      <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                        <strong className="text-gold">{rec.wickets}</strong> wkts
                      </span>
                      <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                        Econ {rec.econ > 0 ? rec.econ : '—'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                        <strong className="text-gold">{rec.runs.toLocaleString()}</strong> runs
                      </span>
                      <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                        Avg {rec.matches ? rec.avg : '—'}
                      </span>
                      <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                        SR {rec.matches ? rec.sr : '—'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-war-border/60">
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-semibold text-text-muted mr-0.5">Slot:</span>
                  {slots.map((s) => (
                    <span
                      key={s}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gold/15 border border-gold/45 font-display text-[11px] font-extrabold text-gold tabular-nums"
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
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-display text-[11px] font-bold uppercase tracking-wide transition-colors ${
                    alreadyPicked
                      ? 'bg-text-primary text-war cursor-default'
                      : disabled
                        ? 'bg-war-elevated text-text-muted cursor-not-allowed opacity-60'
                        : 'bg-gold text-white hover:bg-gold-bright cursor-pointer'
                  }`}
                >
                  {alreadyPicked ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Added
                    </>
                  ) : overCap ? (
                    'OS Full'
                  ) : overBudget ? (
                    'Budget'
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" /> Add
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
 * Era-Squad Player Picker — Vertical Scroll-Down layout for every player.
 * Strictly NO Swap button and NO fake ratings — shows real format stats & click-for-records popup.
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
  teamName = 'My Playing XI',
  managerName,
  stadiumName,
}: EraDraftPickerProps) {
  const [activeEraId, setActiveEraId] = useState<string>(initialEraId ?? ERA_SQUADS[0].id)
  const [countryFilter, setCountryFilter] = useState<string>('ALL')
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL')
  const [autoSwitchMsg, setAutoSwitchMsg] = useState<string | null>(null)
  const prevPickedLenRef = useRef<number>(pickedXI.length)
  const topRef = useRef<HTMLDivElement | null>(null)

  const overseasCount = pickedXI.filter((p) => p.isOverseas).length
  const overseasLocked = overseasCap !== null && overseasCount >= overseasCap

  // Automatically switch to a different random Country / Era Squad after EVERY pick!
  useEffect(() => {
    const prevLen = prevPickedLenRef.current
    prevPickedLenRef.current = pickedXI.length
    if (pickedXI.length <= prevLen || pickedXI.length >= squadSize) return

    const curEra = ERA_SQUADS.find((e) => e.id === activeEraId) ?? ERA_SQUADS[0]
    let candidates = ERA_SQUADS.filter((e) => {
      if (overseasLocked) return e.country === 'India' && e.id !== curEra.id
      return e.country !== curEra.country
    })
    if (candidates.length === 0) {
      candidates = ERA_SQUADS.filter((e) => e.id !== curEra.id)
    }
    if (candidates.length > 0) {
      const next = candidates[Math.floor(Math.random() * candidates.length)]
      setCountryFilter('ALL')
      setActiveEraId(next.id)
      setAutoSwitchMsg(
        overseasLocked
          ? `Overseas cap full -> switched to ${next.label} (India only)`
          : `Auto-switched -> ${next.label} (${next.country})`,
      )
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [pickedXI.length, squadSize, activeEraId, overseasLocked])
  const pickedIds = useMemo(() => new Set(pickedXI.map((p) => p.id)), [pickedXI])
  const creditsUsed = getCreditsUsed(pickedXI)
  const creditsLeft = Math.round((TEAM_CREDIT_BUDGET - creditsUsed) * 10) / 10

  const countries = useMemo(
    () => ['ALL', ...Array.from(new Set(ERA_SQUADS.map((e) => e.country)))],
    [],
  )

  const visibleEras = useMemo(
    () =>
      ERA_SQUADS.filter((e) => {
        if (overseasLocked && e.country !== 'India') return false
        if (countryFilter !== 'ALL' && e.country !== countryFilter) return false
        return true
      }),
    [countryFilter, overseasLocked],
  )

  const activeEra = useMemo(() => {
    const found = visibleEras.find((e) => e.id === activeEraId)
    return found ?? visibleEras[0] ?? ERA_SQUADS[0]
  }, [visibleEras, activeEraId])

  const eraPlayers = useMemo(() => {
    const map = new Map(PLAYERS.map((p) => [p.id, p]))
    return activeEra.playerIds
      .map((id) => map.get(id))
      .filter((p): p is Player => Boolean(p) && !(excludedIds?.has(p!.id) ?? false))
  }, [activeEra, excludedIds])

  const visibleSections = roleFilter === 'ALL' ? ROLE_SECTIONS : ROLE_SECTIONS.filter((s) => s.role === roleFilter)

  return (
    <div ref={topRef} className="space-y-5 scroll-mt-20">
      {/* Top Header: Country · Year + Vault Counter (NO Swap Button!) */}
      <div className="war-panel chamfer p-4 sm:p-5 space-y-4">
        {autoSwitchMsg && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-turf-soft border border-gold/50 px-3.5 py-2 text-xs font-display font-bold text-gold">
            <span className="inline-flex items-center gap-1.5">
              <Shuffle className="h-3.5 w-3.5" /> {autoSwitchMsg}
            </span>
            <button
              type="button"
              onClick={() => setAutoSwitchMsg(null)}
              className="text-text-muted hover:text-gold"
              aria-label="Dismiss message"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-gold bg-war font-display text-sm font-extrabold text-gold shadow-sm">
              {COUNTRY_CODE[activeEra.country] ?? activeEra.country.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-text-primary leading-none">
                {activeEra.country} <span className="text-gold">· {activeEra.year}</span>
              </h2>
              <p className="text-xs text-text-muted mt-1">{activeEra.summary}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold px-4 py-2 font-display text-xs font-extrabold uppercase tracking-wide text-white shadow-sm tabular-nums">
              <ShieldCheck className="h-4 w-4" />
              Vault {pickedXI.length}/{squadSize}
            </span>
            {enforceCreditCap && (
              <span className={`rounded-full border px-3 py-1.5 font-display text-xs font-bold tabular-nums ${creditsLeft < 10 ? 'border-gold bg-turf-soft text-gold' : 'border-war-border bg-war text-text-primary'}`}>
                {creditsLeft.toFixed(1)} Cr left
              </span>
            )}
            {overseasCap !== null && (
              <span className="rounded-full border border-war-border bg-war px-3 py-1.5 font-display text-xs font-bold text-text-primary tabular-nums">
                OS {overseasCount}/{overseasCap}{overseasLocked ? ' · IND Only' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Direct Era Selection Strip (NO Swap button, zero paywall!) */}
        <div className="space-y-2.5 pt-3 border-t border-war-border/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {countries.map((c) => {
              if (overseasLocked && c !== 'India' && c !== 'ALL') return null
              const active = countryFilter === c
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCountryFilter(c)}
                  className={`rounded-full px-3 py-1 font-display text-[11px] font-bold uppercase tracking-wide border transition-colors ${
                    active ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-muted border-war-border hover:border-gold hover:text-text-primary'
                  }`}
                >
                  {c === 'ALL' ? 'All Countries' : c}
                </button>
              )
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {visibleEras.map((es) => {
              const active = activeEra.id === es.id
              return (
                <button
                  key={es.id}
                  type="button"
                  onClick={() => setActiveEraId(es.id)}
                  className={`rounded-xl px-3 py-1.5 font-display text-xs font-bold uppercase border transition-all ${
                    active
                      ? 'bg-gold text-white border-gold shadow-sm scale-[1.02]'
                      : 'bg-war text-text-primary border-war-border hover:border-gold'
                  }`}
                >
                  {es.label} <span className={`ml-1 text-[10px] ${active ? 'text-white/85' : 'text-text-muted'}`}>({es.playerIds.length})</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Role filter + Quick actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-war-border/60">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'BAT', 'WK', 'AR', 'BOWL'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`rounded-full px-3 py-1 font-display text-[11px] font-bold uppercase border ${
                  roleFilter === r
                    ? 'bg-gold text-white border-gold'
                    : 'bg-war text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {r === 'ALL' ? `All (${eraPlayers.length})` : `${r} (${eraPlayers.filter((p) => p.role === r).length})`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-gold bg-war px-3 py-1.5 font-display text-[11px] font-bold uppercase text-gold hover:bg-turf-soft"
              >
                <Download className="h-3.5 w-3.5" /> Download PDF
              </button>
            )}
            {onAutoFill && pickedXI.length < squadSize && (
              <button
                type="button"
                onClick={onAutoFill}
                className="rounded-lg border border-war-border bg-war-elevated px-3 py-1.5 font-display text-[11px] font-bold uppercase text-text-primary hover:border-gold"
              >
                Auto-fill Remaining
              </button>
            )}
            {onProceed && pickedXI.length >= 11 && (
              <button
                type="button"
                onClick={onProceed}
                className="rounded-lg bg-gold px-4 py-1.5 font-display text-[11px] font-bold uppercase text-white hover:bg-gold-bright shadow-sm"
              >
                {proceedLabel}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Vertical Scroll-Down Player Lists (No sideways carousel!) */}
      <div className="war-panel chamfer p-4 sm:p-5 space-y-6">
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

      {/* Compact Vault Strip */}
      {pickedXI.length > 0 && (
        <div className="war-panel chamfer-sm p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-xs font-bold uppercase tracking-wider text-text-primary">
              Your Vault ({pickedXI.length}/{squadSize} picked · click × to remove)
            </p>
            {onProceed && pickedXI.length >= 11 && (
              <button
                type="button"
                onClick={onProceed}
                className="rounded-lg bg-gold px-3.5 py-1 font-display text-[11px] font-bold uppercase text-white"
              >
                {proceedLabel}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pickedXI.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-war-border bg-war px-2.5 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onOpenRecords(p)}
                  className="hover:text-gold transition-colors cursor-pointer"
                >
                  <strong className="text-gold mr-1">{p.role}</strong>
                  {p.shortName}
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePlayer(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="text-text-muted hover:text-gold cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
