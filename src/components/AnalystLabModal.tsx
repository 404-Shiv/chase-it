import { useEffect, useState } from 'react'
import { X, Cpu, ArrowRight, CheckCircle2, AlertTriangle, TrendingUp } from 'lucide-react'
import type { AnalystReport, GameConfig, MatchSimulationResult, TeamSetup } from '../data/types'
import { ROLE_LABELS } from '../data/players'
import { evaluateSlotFit, formatPosShort, getPositionRangeForFormat } from '../engine/positions'
import { assessGradeWithGemini, getSavedGeminiKey, type GeminiAssessment } from '../engine/geminiAnalyst'

interface AnalystLabModalProps {
  open: boolean
  onClose: () => void
  userTeam: TeamSetup
  match: MatchSimulationResult
  config: GameConfig
  report: AnalystReport
}

/**
 * Dedicated Analyst Lab modal — silently uses the configured backend AI key
 * (ZERO API key inputs or model names exposed in the UI!) and shows:
 * - Grade & Verdict
 * - Where EVERY player SHOULD play & what role they fill
 * - Recommended lineup/tactical changes
 * - What-If Lab win-probability deltas
 */
export function AnalystLabModal({
  open,
  onClose,
  userTeam,
  match,
  config,
  report,
}: AnalystLabModalProps) {
  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState<GeminiAssessment | null>(null)

  useEffect(() => {
    if (!open) return
    const key = getSavedGeminiKey()
    if (!key || aiResult) return
    let cancelled = false
    setAiLoading(true)
    assessGradeWithGemini(key, userTeam, match, config, report)
      .then((res) => {
        if (!cancelled) setAiResult(res)
      })
      .catch(() => {
        // Silent graceful fallback to the rich local analyst engine
      })
      .finally(() => {
        if (!cancelled) setAiLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, userTeam, match, config, report, aiResult])

  if (!open) return null

  const xi = userTeam.xi.slice(0, 11)
  const roleChanges = xi
    .map((p, idx) => {
      const fit = evaluateSlotFit(p, idx + 1, config.format)
      const info = getPositionRangeForFormat(p, config.format)
      return {
        player: p,
        currentPos: idx + 1,
        fit,
        info,
      }
    })

  const outOfPos = roleChanges.filter((r) => r.fit.level === 'OUT_OF_POS')
  const bestWhatIf = [...report.whatIfs].sort((a, b) => b.deltaPct - a.deltaPct)[0]

  return (
    <div
      className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Analyst Lab"
    >
      <div className="absolute inset-0 bg-black/78 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-4xl max-h-[88dvh] sm:max-h-[90vh] overflow-y-auto thin-scroll war-panel rounded-t-2xl sm:rounded-2xl shadow-2xl">
        {/* Sticky Top Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2.5 sm:gap-4 bg-war/95 backdrop-blur-md border-b border-war-border p-3.5 sm:p-5">
          <div className="min-w-0">
            <p className="font-display text-[10px] sm:text-xs font-bold uppercase tracking-widest text-gold flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" /> Analyst Lab · {userTeam.meta.name}
            </p>
            <h2 className="font-display text-lg sm:text-3xl font-extrabold uppercase text-text-primary leading-tight">
              Roles, Positions &amp; Changes
            </h2>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="text-center bg-war-elevated border border-gold px-2.5 sm:px-4 py-1 sm:py-1.5 chamfer-sm">
              <p className="font-display text-xl sm:text-2xl font-extrabold text-gold leading-none">
                {aiResult?.grade ?? report.grade}
              </p>
              <p className="text-[8px] sm:text-[9px] uppercase text-text-muted tracking-wider">Grade</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Analyst Lab"
              className="flex h-9 w-9 items-center justify-center bg-war-elevated border border-war-border text-text-primary hover:border-gold chamfer-sm"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 space-y-4 sm:space-y-6 safe-pb">
          {/* Executive Verdict */}
          <div className="bg-war border border-gold/40 p-4 chamfer-sm space-y-2">
            <p className="text-sm text-text-primary leading-relaxed font-medium">
              {aiLoading ? 'Analyzing lineup matchups and What-If scenarios…' : (aiResult?.verdict ?? report.headline)}
            </p>
            <p className="text-xs text-text-muted">
              Position Fit: <strong className="text-gold">{report.positionFitScore}/100</strong> · Condition Fit:{' '}
              <strong className="text-gold">{report.conditionFitScore}/100</strong> · {config.condition.pitchName}
            </p>
          </div>

          {/* Where Every Player Should Play & Role Breakdown */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold uppercase text-gold">
              Player-by-Player Role & Ideal Slot Plan ({config.format})
            </h3>
            <div className="overflow-x-auto bg-war border border-war-border chamfer-sm">
              <table className="w-full text-xs sm:text-sm min-w-[540px]">
                <thead>
                  <tr className="border-b border-war-border text-text-muted font-display uppercase text-[11px]">
                    <th className="p-3 text-left">Current</th>
                    <th className="p-3 text-left">Player</th>
                    <th className="p-3 text-left">Role & Phase</th>
                    <th className="p-3 text-left">Should Play</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {roleChanges.map((item) => {
                    const needsMove = item.fit.level === 'OUT_OF_POS'
                    return (
                      <tr
                        key={item.player.id}
                        className={`border-b border-war-border/40 last:border-0 ${needsMove ? 'bg-gold/10' : ''}`}
                      >
                        <td className="p-3 font-display font-bold text-text-primary">#{item.currentPos}</td>
                        <td className="p-3 font-display font-bold uppercase text-text-primary">{item.player.name}</td>
                        <td className="p-3 text-xs text-text-muted">
                          <strong className="text-text-primary">{ROLE_LABELS[item.player.role]}</strong> · {item.player.bestPosition.bowlPhases[0]}
                        </td>
                        <td className="p-3 font-display font-bold text-gold">
                          {formatPosShort(item.info.range)} (Ideal #{item.info.ideal})
                        </td>
                        <td className="p-3 text-right">
                          {needsMove ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-gold text-war text-[10px] font-display font-bold uppercase chamfer-sm">
                              <AlertTriangle className="h-3 w-3" /> Move to #{item.info.ideal}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-war-elevated text-text-primary text-[10px] font-display font-bold uppercase chamfer-sm">
                              <CheckCircle2 className="h-3 w-3 text-gold" /> {item.fit.level}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Exact Changes Needed */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-war border border-war-border p-4 chamfer-sm space-y-2">
              <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
                Recommended Changes
              </p>
              <ul className="space-y-1.5 text-xs text-text-primary">
                {(aiResult?.fixes ?? report.leaks).map((fx, i) => (
                  <li key={i}>• {fx}</li>
                ))}
                {outOfPos.map((o) => (
                  <li key={o.player.id}>
                    • Shift <strong>{o.player.shortName}</strong> from #{o.currentPos} to <strong>{formatPosShort(o.info.range)}</strong> ({ROLE_LABELS[o.player.role]}).
                  </li>
                ))}
                {bestWhatIf && bestWhatIf.deltaPct > 0 && (
                  <li>
                    • Top tactical swing: <strong>{bestWhatIf.title}</strong> ({bestWhatIf.deltaPct > 0 ? `+${bestWhatIf.deltaPct}%` : `${bestWhatIf.deltaPct}%`} win odds).
                  </li>
                )}
              </ul>
            </div>

            <div className="bg-war border border-war-border p-4 chamfer-sm space-y-2">
              <p className="font-display text-xs font-bold uppercase tracking-widest text-text-primary flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-gold" /> Key Strengths
              </p>
              <ul className="space-y-1.5 text-xs text-text-muted">
                {(aiResult?.strengths ?? report.strengths).map((s, i) => (
                  <li key={i}>• {s}</li>
                ))}
              </ul>
              {aiResult?.whatIfTips && aiResult.whatIfTips.length > 0 && (
                <div className="pt-2 border-t border-war-border/60">
                  {aiResult.whatIfTips.map((tip, i) => (
                    <p key={i} className="text-xs text-gold mt-1">→ {tip}</p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* What-If Lab Scenarios */}
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold uppercase text-text-primary">
              What-If Lab (140 Simulations per Change)
            </h3>
            {aiResult?.whatIfSummary && (
              <p className="text-xs text-text-muted bg-war border border-war-border p-3 chamfer-sm leading-relaxed">
                {aiResult.whatIfSummary}
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {report.whatIfs.map((wi) => (
                <div key={wi.id} className="bg-war border border-war-border p-4 chamfer-sm space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-display text-sm font-bold uppercase text-text-primary">{wi.title}</p>
                    <span className={`px-2 py-0.5 text-xs font-display font-bold chamfer-sm shrink-0 ${wi.deltaPct >= 0 ? 'bg-gold text-war' : 'bg-war-elevated text-text-muted'}`}>
                      {wi.deltaPct > 0 ? `+${wi.deltaPct}%` : `${wi.deltaPct}%`}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted">{wi.description}</p>
                  <p className="text-xs font-display font-bold tabular-nums flex items-center gap-2 pt-1">
                    <span className="text-text-muted">{wi.baselineWinPct}%</span>
                    <ArrowRight className="h-3.5 w-3.5 text-gold" />
                    <span className="text-gold">{wi.tweakedWinPct}%</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
