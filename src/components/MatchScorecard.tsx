import type { InningsSummary, MatchSimulationResult } from '../data/types'

interface MatchScorecardProps {
  match: MatchSimulationResult
  compact?: boolean
}

function InningsCard({ inn }: { inn: InningsSummary }) {
  return (
    <div className="bg-war border border-war-border p-3.5 chamfer-sm space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-war-border">
        <span className="font-display text-sm font-bold uppercase text-text-primary truncate">
          {inn.teamName}
        </span>
        <span className="font-display text-sm font-bold text-gold tabular-nums shrink-0">
          {inn.runs}/{inn.wickets} ({inn.oversText})
        </span>
      </div>

      {/* Phase Split */}
      <p className="text-[10px] font-display uppercase tracking-wider text-text-muted">
        PP: <strong className="text-text-primary">{inn.phaseRuns.powerplay}</strong> · Mid:{' '}
        <strong className="text-text-primary">{inn.phaseRuns.middle}</strong> · Death:{' '}
        <strong className="text-text-primary">{inn.phaseRuns.death}</strong> · 4s:{inn.fours} / 6s:{inn.sixes}
      </p>

      {/* Batting Card */}
      {inn.battingCard.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/70">
                <th className="py-1 text-left">Batter</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">B</th>
                <th className="py-1 text-right">4s/6s</th>
                <th className="py-1 text-right">SR</th>
              </tr>
            </thead>
            <tbody>
              {inn.battingCard.slice(0, 7).map((b) => (
                <tr key={b.playerId} className="border-b border-war-border/40 last:border-0">
                  <td className="py-1 pr-2">
                    <span className="font-medium text-text-primary">{b.name}</span>
                    <span className="ml-1.5 text-[10px] text-text-muted">{b.out ? b.dismissal : 'not out'}</span>
                  </td>
                  <td className="py-1 text-right font-display font-bold text-gold tabular-nums">{b.runs}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{b.balls}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{b.fours}/{b.sixes}</td>
                  <td className="py-1 text-right text-turf-bright tabular-nums">
                    {b.balls > 0 ? ((b.runs * 100) / b.balls).toFixed(0) : '0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[11px] text-text-muted italic">Target set directly (Batting Only mode).</p>
      )}

      {/* Bowling Card */}
      {inn.bowlingCard.length > 0 && (
        <div className="pt-2 border-t border-war-border/70 overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/60">
                <th className="py-1 text-left">Bowler</th>
                <th className="py-1 text-right">O</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">W</th>
                <th className="py-1 text-right">Econ</th>
              </tr>
            </thead>
            <tbody>
              {inn.bowlingCard.slice(0, 6).map((w) => (
                <tr key={w.playerId} className="border-b border-war-border/40 last:border-0">
                  <td className="py-1 pr-2 font-medium text-text-primary">{w.name}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{Math.floor(w.balls / 6)}.{w.balls % 6}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{w.runs}</td>
                  <td className="py-1 text-right font-display font-bold text-cyan tabular-nums">{w.wickets}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">
                    {w.balls > 0 ? ((w.runs * 6) / w.balls).toFixed(1) : '0.0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function MatchScorecard({ match, compact = false }: MatchScorecardProps) {
  return (
    <div className={`war-panel chamfer p-4 space-y-3 ${compact ? '' : 'p-5'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-widest text-gold">
            Full Match Scorecard · {match.format}
          </p>
          <p className="text-xs text-turf-bright font-semibold mt-0.5">{match.marginText}</p>
        </div>
        <span className="px-2.5 py-1 bg-war border border-war-border text-[11px] font-display text-text-primary chamfer-sm">
          PoM: <strong className="text-gold">{match.playerOfMatch}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {match.innings.map((inn, i) => (
          <InningsCard key={`${inn.teamId}-${i}`} inn={inn} />
        ))}
      </div>
    </div>
  )
}
