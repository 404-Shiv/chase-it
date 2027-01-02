import type { InningsSummary, MatchSimulationResult } from '../data/types'

interface MatchScorecardProps {
  match: MatchSimulationResult
  compact?: boolean
}

const ORDINAL = ['1st', '2nd', '3rd', '4th']

function deriveFallOfWickets(inn: InningsSummary): Array<{ wicket: number; score: number; batterName: string; overText: string }> {
  if (inn.fallOfWickets && inn.fallOfWickets.length > 0) return inn.fallOfWickets
  const fow: Array<{ wicket: number; score: number; batterName: string; overText: string }> = []
  let wCount = 0
  for (const b of inn.ballLog) {
    if (!b.isWicket) continue
    wCount += 1
    const [rRaw] = (b.scoreText ?? '0/0').split('/')
    const score = Number(rRaw.replace('d', '')) || 0
    fow.push({
      wicket: wCount,
      score,
      batterName: b.batterName,
      overText: `${b.over}.${b.ball}`,
    })
  }
  return fow
}

function InningsCard({ inn, index, isTest }: { inn: InningsSummary; index: number; isTest: boolean }) {
  const scoreLabel = `${inn.runs}/${inn.wickets}${inn.declared ? 'd' : ''}`
  const dayText =
    isTest && inn.dayStart
      ? inn.dayEnd && inn.dayEnd > inn.dayStart
        ? `Day ${inn.dayStart}–${inn.dayEnd}`
        : `Day ${inn.dayStart}`
      : null

  const batterSum = inn.battingCard.reduce((acc, b) => acc + b.runs, 0)
  const extras = typeof inn.extras === 'number' ? inn.extras : Math.max(0, inn.runs - batterSum)
  const runRate = inn.balls > 0 ? ((inn.runs * 6) / inn.balls).toFixed(2) : '0.00'
  const fowList = deriveFallOfWickets(inn)
  const didNotBat = inn.didNotBat ?? []

  return (
    <div className={`bg-war border p-3.5 chamfer-sm space-y-3 ${inn.isFollowOn ? 'border-gold ring-1 ring-gold/40' : 'border-war-border'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-war-border">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {isTest && (
              <span className="px-1.5 py-0.5 bg-war-elevated border border-war-border text-[9px] font-display font-bold uppercase text-text-muted rounded">
                {ORDINAL[index] ?? `#${index + 1}`} Inn
              </span>
            )}
            {inn.isFollowOn && (
              <span className="px-1.5 py-0.5 bg-gold text-white text-[9px] font-display font-bold uppercase rounded">
                f/o
              </span>
            )}
            {inn.declared && (
              <span className="px-1.5 py-0.5 bg-text-primary text-war text-[9px] font-display font-bold uppercase rounded">
                Declared
              </span>
            )}
            {dayText && (
              <span className="text-[10px] font-display uppercase text-text-muted">
                {dayText}
              </span>
            )}
          </div>
          <p className="font-display text-sm font-bold uppercase text-text-primary truncate mt-0.5">
            {inn.teamName}
          </p>
        </div>
        <span className="font-display text-base font-extrabold text-gold tabular-nums shrink-0">
          {scoreLabel} <span className="text-xs font-semibold text-text-muted">({inn.oversText} ov)</span>
        </span>
      </div>

      {!isTest && (
        <p className="text-[10px] font-display uppercase tracking-wider text-text-muted">
          PP: <strong className="text-text-primary">{inn.phaseRuns.powerplay}</strong> · Mid:{' '}
          <strong className="text-text-primary">{inn.phaseRuns.middle}</strong> · Death:{' '}
          <strong className="text-text-primary">{inn.phaseRuns.death}</strong> · 4s:{inn.fours} / 6s:{inn.sixes} · RR:{' '}
          <strong className="text-gold">{runRate}</strong>
        </p>
      )}
      {isTest && (
        <p className="text-[10px] font-display uppercase tracking-wider text-text-muted">
          Boundaries: <strong className="text-text-primary">{inn.fours} fours</strong> ·{' '}
          <strong className="text-text-primary">{inn.sixes} sixes</strong> · Run Rate:{' '}
          <strong className="text-gold">{runRate}</strong>
        </p>
      )}

      {/* Full Batting Card — ALL batters who batted (up to 11), never truncated! */}
      {inn.battingCard.length > 0 ? (
        <div className="space-y-1.5">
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
                {inn.battingCard.map((b) => (
                  <tr key={b.playerId} className="border-b border-war-border/40 last:border-0">
                    <td className="py-1 pr-2">
                      <span className="font-medium text-text-primary">{b.name}</span>
                      <span className="ml-1.5 text-[10px] text-text-muted">{b.out ? b.dismissal : 'not out'}</span>
                    </td>
                    <td className="py-1 text-right font-display font-bold text-gold tabular-nums">{b.runs}</td>
                    <td className="py-1 text-right text-text-muted tabular-nums">{b.balls}</td>
                    <td className="py-1 text-right text-text-muted tabular-nums">{b.fours}/{b.sixes}</td>
                    <td className="py-1 text-right text-text-primary tabular-nums">
                      {b.balls > 0 ? ((b.runs * 100) / b.balls).toFixed(0) : '0'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-war-border/70 text-[10px] text-text-muted">
                  <td className="py-1 font-display uppercase">Extras</td>
                  <td className="py-1 text-right font-semibold tabular-nums text-text-primary">{extras}</td>
                  <td colSpan={3} />
                </tr>
                <tr className="border-t border-war-border bg-war-elevated/60 text-[11px] font-display font-bold">
                  <td className="py-1.5 pl-1 uppercase text-text-primary">
                    Total ({inn.wickets} wkts, {inn.oversText} ov{inn.declared ? ' dec' : ''})
                  </td>
                  <td className="py-1.5 text-right text-gold tabular-nums">{inn.runs}</td>
                  <td colSpan={3} className="py-1.5 pr-1 text-right text-[10px] font-semibold text-text-muted">
                    RR {runRate}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {didNotBat.length > 0 && (
            <p className="text-[10px] text-text-muted pt-0.5 leading-snug">
              <strong className="font-display uppercase text-text-primary mr-1">Did not bat:</strong>
              {didNotBat.join(', ')}
            </p>
          )}

          {fowList.length > 0 && (
            <div className="pt-1 border-t border-war-border/50">
              <p className="text-[10px] text-text-muted leading-snug">
                <strong className="font-display uppercase text-text-primary mr-1">Fall of wickets:</strong>
                {fowList
                  .map((f) => `${f.wicket}-${f.score} (${f.batterName}, ${f.overText} ov)`)
                  .join(', ')}
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11px] text-text-muted italic">Target set directly (Batting Only mode).</p>
      )}

      {/* Full Bowling Card — ALL bowlers who bowled */}
      {inn.bowlingCard.length > 0 && (
        <div className="pt-2 border-t border-war-border/70 overflow-x-auto">
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-text-muted font-display uppercase border-b border-war-border/60">
                <th className="py-1 text-left">Bowler</th>
                <th className="py-1 text-right">O</th>
                <th className="py-1 text-right">R</th>
                <th className="py-1 text-right">W</th>
                <th className="py-1 text-right">Dots</th>
                <th className="py-1 text-right">Econ</th>
              </tr>
            </thead>
            <tbody>
              {inn.bowlingCard.map((w) => (
                <tr key={w.playerId} className="border-b border-war-border/40 last:border-0">
                  <td className="py-1 pr-2 font-medium text-text-primary">{w.name}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{Math.floor(w.balls / 6)}.{w.balls % 6}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{w.runs}</td>
                  <td className="py-1 text-right font-display font-bold text-gold tabular-nums">{w.wickets}</td>
                  <td className="py-1 text-right text-text-muted tabular-nums">{w.dots}</td>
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
  const isTest = match.format === 'TEST'
  return (
    <div className={`war-panel chamfer space-y-3 sm:space-y-4 ${compact ? 'p-3 sm:p-4' : 'p-3.5 sm:p-5'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-widest text-gold flex flex-wrap items-center gap-2">
            <span>
              {isTest
                ? `5-Day Test Scorecard · ${match.innings.length} Innings${match.daysPlayed ? ` · ${match.daysPlayed} Day(s)` : ''}`
                : `Full Match Scorecard · ${match.format}`}
            </span>
            {match.followOnEnforced && (
              <span className="px-2 py-0.5 bg-gold text-white text-[10px] rounded">
                Follow-On (f/o) Enforced
              </span>
            )}
          </p>
          <p className="text-sm text-text-primary font-semibold mt-0.5">{match.marginText}</p>
        </div>
        <span className="px-2.5 py-1 bg-war border border-war-border text-[11px] font-display text-text-primary chamfer-sm">
          PoM: <strong className="text-gold">{match.playerOfMatch}</strong>
        </span>
      </div>

      {/* Quick Innings Strip Summary */}
      {isTest && match.innings.length >= 2 && (
        <div className="flex flex-wrap gap-2">
          {match.innings.map((inn, i) => (
            <div key={i} className={`px-3 py-1.5 bg-war border text-xs chamfer-sm ${inn.isFollowOn ? 'border-gold' : 'border-war-border'}`}>
              <span className="font-display font-bold uppercase text-text-muted mr-1.5">
                {ORDINAL[i] ?? i + 1}{inn.isFollowOn ? ' (f/o)' : ''}:
              </span>
              <strong className="font-display text-text-primary">{inn.teamName}</strong>{' '}
              <span className="font-display font-extrabold text-gold tabular-nums">
                {inn.runs}/{inn.wickets}{inn.declared ? 'd' : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {match.innings.map((inn, i) => (
          <InningsCard key={`${inn.teamId}-${i}`} inn={inn} index={i} isTest={isTest} />
        ))}
      </div>
    </div>
  )
}
