import { useState } from 'react'
import { X, Award, MapPin, Check, AlertTriangle, TrendingUp } from 'lucide-react'
import { ROLE_LABELS } from '../data/players'
import type { GameFormat, Player, ScoreBasis } from '../data/types'
import { getActiveTraits, getPositionRangeForFormat } from '../engine/positions'

interface PlayerRecordsPopupProps {
  player: Player | null
  activeFormat: GameFormat
  activeBasis: ScoreBasis
  onClose: () => void
  onPick?: (player: Player) => void
  pickLabel?: string
}

const FORMATS: GameFormat[] = ['T20', 'ODI', 'TEST', 'IPL']

export function PlayerRecordsPopup({
  player,
  activeFormat,
  activeBasis,
  onClose,
  onPick,
  pickLabel = 'Pick into Playing XI',
}: PlayerRecordsPopupProps) {
  const [selectedFmt, setSelectedFmt] = useState<'ALL' | GameFormat>(activeFormat)
  const [traitBasis, setTraitBasis] = useState<ScoreBasis>(
    activeBasis === 'CURRENT_FORM' && player?.currentForm ? 'CURRENT_FORM' : 'ALL_TIME',
  )

  if (!player) return null

  const effectiveBasis: ScoreBasis =
    traitBasis === 'CURRENT_FORM' && player.currentForm ? 'CURRENT_FORM' : 'ALL_TIME'
  const traits = getActiveTraits(player, effectiveBasis)
  const posInfo = getPositionRangeForFormat(player, activeFormat)
  const profile = effectiveBasis === 'CURRENT_FORM' && player.currentForm ? player.currentForm : player.allTime

  const traitRows = [
    { label: 'vs Pace', val: traits.batVsPace },
    { label: 'vs Spin', val: traits.batVsSpin },
    { label: 'Power Hitting', val: traits.powerHitting },
    { label: 'Patience (Test/ODI)', val: traits.patience },
    { label: 'Pace Bowling', val: traits.paceBowling },
    { label: 'Swing Bowling', val: traits.swingBowling },
    { label: 'Spin Bowling', val: traits.spinBowling },
    { label: 'Fitness', val: traits.fitness },
    { label: 'Clutch Factor', val: traits.clutch },
  ]

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.name} career records`}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} />

      {/* Instant Popup Panel — Bottom-sheet on mobile, centered modal on desktop */}
      <div className="relative z-10 w-full max-w-4xl max-h-[88dvh] sm:max-h-[92vh] overflow-y-auto thin-scroll war-panel rounded-t-2xl sm:rounded-2xl shadow-2xl">
        {/* Top Header */}
        <div className="sticky top-0 z-20 flex items-start justify-between gap-2.5 sm:gap-4 bg-war/95 backdrop-blur-md border-b border-war-border p-3.5 sm:p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 bg-turf text-war font-display text-[11px] font-bold uppercase tracking-wider chamfer-sm">
                {ROLE_LABELS[player.role]}
              </span>
              <span className="px-2 py-0.5 bg-war-elevated border border-war-border text-text-primary font-display text-[11px] font-semibold uppercase tracking-wider chamfer-sm">
                {player.country} {player.isOverseas ? '· OS' : '· IND'}
              </span>
              <span className="px-2 py-0.5 bg-gold/20 border border-gold/50 text-gold font-display text-[11px] font-bold uppercase tracking-wider chamfer-sm">
                {player.credits.toFixed(1)} Cr · {player.eraSpan}
              </span>
              {player.isUncapped && (
                <span className="px-2 py-0.5 bg-cyan-soft border border-cyan/50 text-cyan font-display text-[11px] font-bold uppercase tracking-wider chamfer-sm">
                  Uncapped Indian
                </span>
              )}
              {!player.activeInCurrentForm && (
                <span className="px-2 py-0.5 bg-cherry-soft text-cherry font-display text-[11px] font-bold uppercase tracking-wider chamfer-sm">
                  All-Time Pool Only
                </span>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-3xl font-bold uppercase tracking-tight text-text-primary leading-tight">
              {player.name}
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              {player.hand} · Bowling: {player.bowlingType} · {profile.formNote}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close records popup"
            className="flex h-9 w-9 items-center justify-center bg-war-elevated border border-war-border text-text-muted hover:text-gold hover:border-gold cursor-pointer chamfer-sm shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-5 space-y-4 sm:space-y-6 safe-pb">
          {/* Best Position Highlight Banner */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-turf-soft/70 border border-turf/40 p-4 chamfer-sm">
              <p className="font-display text-[11px] font-bold uppercase tracking-widest text-turf-bright flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                Best Position to Place ({activeFormat})
              </p>
              <p className="mt-1.5 font-display text-xl font-bold text-text-primary">
                Ideal: #{posInfo.ideal} · Range: #{posInfo.range[0]}–{posInfo.range[1]}
              </p>
              <p className="text-xs text-text-muted mt-1">{posInfo.label}</p>
              <p className="text-[11px] text-turf-bright/90 mt-2">
                Bowling phase: <strong>{player.bestPosition.bowlPhases.join(' · ')}</strong>
              </p>
              {player.bestPosition.byFormat && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {Object.entries(player.bestPosition.byFormat).map(([fmt, info]) => (
                    <span
                      key={fmt}
                      className="px-2 py-0.5 bg-war/70 border border-war-border text-[10px] font-display uppercase text-text-primary"
                    >
                      {fmt}: #{info?.range[0]}–{info?.range[1]} ({info?.note})
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-war-elevated/80 border border-war-border p-4 chamfer-sm">
              <p className="font-display text-[11px] font-bold uppercase tracking-widest text-cyan mb-2">
                Stadium & Pitch Affinity
              </p>
              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-turf-bright font-semibold inline-flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> Excels:
                  </span>
                  {player.conditionFit.excels.map((c) => (
                    <span key={c} className="px-2 py-0.5 bg-turf-soft text-turf-bright font-medium chamfer-sm">
                      {c}
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-cherry font-semibold inline-flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" /> Watch:
                  </span>
                  {player.conditionFit.watchOut.map((c) => (
                    <span key={c} className="px-2 py-0.5 bg-cherry-soft text-cherry font-medium chamfer-sm">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 4-Format Career Records */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-gold">
                Career Records — T20 · ODI · Test · IPL
              </h3>
              <div className="flex gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar">
                {(['ALL', ...FORMATS] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSelectedFmt(tab)}
                    className={`px-2.5 py-1 text-[11px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                      selectedFmt === tab
                        ? 'bg-gold text-war border-gold'
                        : 'bg-war-elevated text-text-muted border-war-border hover:text-text-primary'
                    }`}
                  >
                    {tab === 'ALL' ? 'Compare All' : tab}
                  </button>
                ))}
              </div>
            </div>

            {selectedFmt === 'ALL' ? (
              <div className="overflow-x-auto bg-war border border-war-border chamfer-sm">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-war-border text-text-muted font-display uppercase tracking-wider">
                      <th className="p-2.5 text-left">Format</th>
                      <th className="p-2.5 text-right">Mat</th>
                      <th className="p-2.5 text-right">Runs</th>
                      <th className="p-2.5 text-right">Avg</th>
                      <th className="p-2.5 text-right">SR</th>
                      <th className="p-2.5 text-right">HS</th>
                      <th className="p-2.5 text-right">50/100</th>
                      <th className="p-2.5 text-right">Wkts</th>
                      <th className="p-2.5 text-right">Econ</th>
                      <th className="p-2.5 text-right">Best</th>
                    </tr>
                  </thead>
                  <tbody>
                    {FORMATS.map((fmt) => {
                      const r = player.records[fmt]
                      const isCur = fmt === activeFormat
                      return (
                        <tr
                          key={fmt}
                          className={`border-b border-war-border/60 last:border-0 ${isCur ? 'bg-turf-soft/45' : ''}`}
                        >
                          <td className="p-2.5 font-display font-bold text-text-primary">
                            {fmt}
                            {isCur && <span className="ml-1.5 text-[9px] text-turf-bright uppercase">Active</span>}
                          </td>
                          <td className="p-2.5 text-right tabular-nums">{r.matches}</td>
                          <td className="p-2.5 text-right tabular-nums font-semibold text-gold">{r.runs.toLocaleString()}</td>
                          <td className="p-2.5 text-right tabular-nums">{r.matches ? r.avg : '—'}</td>
                          <td className="p-2.5 text-right tabular-nums">{r.matches ? r.sr : '—'}</td>
                          <td className="p-2.5 text-right tabular-nums">{r.highScore}</td>
                          <td className="p-2.5 text-right tabular-nums">{r.fifties}/{r.hundreds}</td>
                          <td className="p-2.5 text-right tabular-nums font-semibold text-cyan">{r.wickets}</td>
                          <td className="p-2.5 text-right tabular-nums">{r.econ > 0 ? r.econ : '—'}</td>
                          <td className="p-2.5 text-right tabular-nums">{r.bestBowl}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              (() => {
                const r = player.records[selectedFmt]
                return (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-war border border-war-border p-4 chamfer-sm">
                    {[
                      { label: 'Matches', val: r.matches },
                      { label: 'Runs', val: r.runs.toLocaleString(), hi: 'text-gold' },
                      { label: 'Batting Avg', val: r.matches ? r.avg : '—' },
                      { label: 'Strike Rate', val: r.matches ? r.sr : '—' },
                      { label: 'High Score', val: r.highScore },
                      { label: '50s / 100s', val: `${r.fifties} / ${r.hundreds}` },
                      { label: '4s / 6s', val: `${r.fours} / ${r.sixes}` },
                      { label: 'Wickets', val: r.wickets, hi: 'text-cyan' },
                      { label: 'Economy', val: r.econ > 0 ? r.econ : '—' },
                      { label: 'Best / 4W / 5W', val: `${r.bestBowl} (${r.fourW}/${r.fiveW})` },
                    ].map((cell) => (
                      <div key={cell.label} className="bg-war-card border border-war-border/70 p-2.5 chamfer-sm">
                        <p className={`font-display text-lg font-bold tabular-nums ${cell.hi ?? 'text-text-primary'}`}>
                          {cell.val}
                        </p>
                        <p className="text-[10px] font-display uppercase tracking-wider text-text-muted">
                          {cell.label}
                        </p>
                      </div>
                    ))}
                  </div>
                )
              })()
            )}
          </div>

          {/* Milestones + Dual Score-Basis Trait Bars */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-5 bg-war-elevated/60 border border-war-border p-4 chamfer-sm">
              <h3 className="font-display text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5 mb-3">
                <Award className="h-4 w-4" /> Notable Records & More
              </h3>
              <ul className="space-y-2 text-xs text-text-primary/90 leading-relaxed">
                {player.milestones.map((m) => (
                  <li key={m} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-turf shrink-0" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 pt-3 border-t border-war-border text-[11px] text-text-muted flex items-start gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-turf shrink-0 mt-0.5" />
                <span>{profile.recentHighlight}</span>
              </div>
            </div>

            <div className="md:col-span-7 bg-war-elevated/60 border border-war-border p-4 chamfer-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="font-display text-xs font-bold uppercase tracking-widest text-turf-bright">
                  Score-Basis Trait Profile
                </h3>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={!player.currentForm}
                    onClick={() => setTraitBasis('CURRENT_FORM')}
                    className={`px-2 py-1 text-[10px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                      effectiveBasis === 'CURRENT_FORM'
                        ? 'bg-turf text-war border-turf'
                        : 'bg-war text-text-muted border-war-border disabled:opacity-40 disabled:cursor-not-allowed'
                    }`}
                  >
                    Current Form
                  </button>
                  <button
                    type="button"
                    onClick={() => setTraitBasis('ALL_TIME')}
                    className={`px-2 py-1 text-[10px] font-display font-bold uppercase cursor-pointer chamfer-sm border ${
                      effectiveBasis === 'ALL_TIME'
                        ? 'bg-gold text-war border-gold'
                        : 'bg-war text-text-muted border-war-border'
                    }`}
                  >
                    All-Time
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {traitRows.map((row) => (
                  <div key={row.label}>
                    <div className="flex justify-between text-[11px] font-medium mb-0.5">
                      <span className="text-text-muted">{row.label}</span>
                      <span className="font-display font-bold tabular-nums text-text-primary">{row.val}</span>
                    </div>
                    <div className="h-2 bg-war overflow-hidden rounded-full">
                      <div
                        className={`h-full transition-all ${
                          row.val >= 88 ? 'bg-turf' : row.val >= 72 ? 'bg-gold' : 'bg-cyan/70'
                        }`}
                        style={{ width: `${row.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {onPick && (
            <div className="pt-2 flex justify-end gap-3 border-t border-war-border">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-war-elevated border border-war-border text-text-primary font-display text-xs font-bold uppercase tracking-wider cursor-pointer chamfer-sm"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  onPick(player)
                  onClose()
                }}
                className="px-6 py-2.5 bg-turf hover:bg-turf-bright text-war font-display text-xs font-bold uppercase tracking-wider cursor-pointer chamfer-sm"
              >
                {pickLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
