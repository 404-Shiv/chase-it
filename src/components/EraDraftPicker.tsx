import { useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Check, Plus, ShieldCheck, X } from 'lucide-react'
import { ERA_SQUADS } from '../data/eraSquads'
import { PLAYERS } from '../data/players'
import type { GameFormat, Player, PlayerRole, ScoreBasis } from '../data/types'
import { getActiveTraits, getPositionRangeForFormat } from '../engine/positions'
import { getCreditsUsed, TEAM_CREDIT_BUDGET } from '../engine/draftEngine'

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
  /** Optional lock to a specific era squad initially */
  initialEraId?: string
}

const COUNTRY_EMOJI: Record<string, string> = {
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

function RoleCarousel({
  title,
  badge,
  players,
  format,
  scoreBasis,
  pickedIds,
  creditsUsed,
  enforceCreditCap,
  overseasCount,
  overseasCap,
  squadFull,
  onPick,
  onOpenRecords,
}: {
  title: string
  badge: string
  players: Player[]
  format: GameFormat
  scoreBasis: ScoreBasis
  pickedIds: Set<string>
  creditsUsed: number
  enforceCreditCap: boolean
  overseasCount: number
  overseasCap: number | null
  squadFull: boolean
  onPick: (p: Player) => void
  onOpenRecords: (p: Player) => void
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  if (players.length === 0) return null

  const scrollBy = (dx: number) => {
    scrollerRef.current?.scrollBy({ left: dx, behavior: 'smooth' })
  }

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-lg font-extrabold text-text-primary">{title}</h3>
          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-gold px-2 font-display text-xs font-bold text-white tabular-nums">
            {players.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollBy(-300)}
            aria-label={`Scroll ${title} left`}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-war-border bg-war text-text-primary hover:border-gold transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(300)}
            aria-label={`Scroll ${title} right`}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-war-border bg-war text-text-primary hover:border-gold transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:thin]"
      >
        {players.map((p) => {
          const tr = getActiveTraits(p, scoreBasis)
          const pos = getPositionRangeForFormat(p, format)
          const slots: number[] = []
          for (let s = pos.range[0]; s <= Math.min(pos.range[1], pos.range[0] + 2); s++) {
            slots.push(s)
          }
          const alreadyPicked = pickedIds.has(p.id)
          const overBudget = enforceCreditCap && creditsUsed + p.credits > TEAM_CREDIT_BUDGET
          const overCap = overseasCap !== null && p.isOverseas && overseasCount >= overseasCap
          const disabled = alreadyPicked || squadFull || overBudget || overCap
          const bowlVal = Math.max(tr.paceBowling, tr.swingBowling, tr.spinBowling)

          return (
            <article
              key={p.id}
              onClick={() => onOpenRecords(p)}
              className={`group relative w-[258px] sm:w-[272px] shrink-0 snap-start rounded-2xl border p-3.5 transition-all cursor-pointer select-none ${
                alreadyPicked
                  ? 'border-gold bg-turf-soft shadow-sm'
                  : 'border-war-border bg-war hover:border-gold hover:shadow-md'
              }`}
            >
              {/* Top Row: Name + Role Pill */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display text-base font-extrabold leading-tight text-text-primary group-hover:text-gold transition-colors">
                    {p.name}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-text-primary px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wide text-war">
                  {badge}
                </span>
              </div>

              {/* Compact Trait Pills (Matches Reference Card — Click card for Records!) */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                  vs Pace <strong className="text-gold">{tr.batVsPace}</strong>
                </span>
                <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                  vs Spin <strong className="text-gold">{tr.batVsSpin}</strong>
                </span>
                <span className="rounded-md bg-war-elevated px-1.5 py-0.5 font-bold text-text-primary tabular-nums">
                  Power <strong className="text-gold">{tr.powerHitting}</strong>
                </span>
              </div>

              <p className="mt-1.5 text-[11px] italic text-text-muted">
                {p.bowlingType === 'NONE'
                  ? 'Does not bowl'
                  : `${p.bowlingType === 'SPIN' ? 'Spin' : p.bowlingType === 'SWING' ? 'Swing' : 'Fast'} · Skill ${bowlVal}`}
                <span className="not-italic font-display font-bold text-gold ml-2">{p.credits.toFixed(1)} Cr</span>
              </p>

              {/* Bottom Row: Circular Slot Badges + Direct Add Button (NO Swap!) */}
              <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-war-border/60">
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
 * Era-Squad Player Picker inspired by compact role-grouped carousels.
 * Strictly NO Swap button — direct era selection & click-card-for-records only.
 */
export function EraDraftPicker({
  format,
  scoreBasis,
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
}: EraDraftPickerProps) {
  const [activeEraId, setActiveEraId] = useState<string>(initialEraId ?? ERA_SQUADS[0].id)
  const [countryFilter, setCountryFilter] = useState<string>('ALL')

  const overseasCount = pickedXI.filter((p) => p.isOverseas).length
  const overseasLocked = overseasCap !== null && overseasCount >= overseasCap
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

  return (
    <div className="space-y-5">
      {/* Top Header: Country · Year + Vault Counter (NO Swap Button!) */}
      <div className="war-panel chamfer p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border-2 border-gold bg-war font-display text-sm font-extrabold text-gold shadow-sm">
              {COUNTRY_EMOJI[activeEra.country] ?? activeEra.country.slice(0, 2).toUpperCase()}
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted">
          <span>Click any player card to open full 4-format Records Popup · Pick directly from any Era Squad.</span>
          <div className="flex flex-wrap gap-2">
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

      {/* Role-Grouped Horizontal Carousels */}
      <div className="war-panel chamfer p-4 sm:p-5 space-y-6">
        {ROLE_SECTIONS.map((sec) => (
          <RoleCarousel
            key={sec.role}
            title={sec.title}
            badge={sec.badge}
            players={eraPlayers.filter((p) => p.role === sec.role)}
            format={format}
            scoreBasis={scoreBasis}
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
