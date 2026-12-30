interface WinProbChartProps {
  series: Array<{ label: string; probB: number; wicket?: boolean }>
  teamBName: string
}

export function WinProbChart({ series, teamBName }: WinProbChartProps) {
  if (series.length < 2) return null

  const w = 640
  const h = 150
  const padX = 28
  const padY = 16
  const innerW = w - padX * 2
  const innerH = h - padY * 2

  const pts = series.map((s, i) => {
    const x = padX + (i / (series.length - 1)) * innerW
    const y = padY + ((100 - s.probB) / 100) * innerH
    return { ...s, x, y }
  })

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
  const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${padY + innerH} L ${pts[0].x.toFixed(1)} ${padY + innerH} Z`
  const lastProb = series[series.length - 1].probB

  return (
    <div className="bg-war border border-war-border p-4 chamfer-sm">
      <div className="flex items-center justify-between mb-2">
        <span className="font-display text-[11px] font-bold uppercase tracking-widest text-text-muted">
          Win Probability Worm ({teamBName})
        </span>
        <span className="font-display text-xs font-bold text-turf-bright tabular-nums">
          Final: {lastProb}%
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36" role="img" aria-label={`Win probability chart ending at ${lastProb}%`}>
        <defs>
          <linearGradient id="wpGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#19C37D" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#19C37D" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* 50% midpoint line */}
        <line
          x1={padX}
          y1={padY + innerH / 2}
          x2={padX + innerW}
          y2={padY + innerH / 2}
          stroke="#233847"
          strokeDasharray="4 4"
        />
        <text x="4" y={padY + 4} fill="#93a7b8" fontSize="9" fontFamily="Chakra Petch">100</text>
        <text x="8" y={padY + innerH / 2 + 3} fill="#93a7b8" fontSize="9" fontFamily="Chakra Petch">50</text>
        <text x="12" y={padY + innerH + 3} fill="#93a7b8" fontSize="9" fontFamily="Chakra Petch">0</text>

        <path d={areaD} fill="url(#wpGrad)" />
        <path d={lineD} fill="none" stroke="#19C37D" strokeWidth="2.5" strokeLinejoin="round" />

        {pts.filter((p) => p.wicket).map((p, idx) => (
          <circle key={idx} cx={p.x} cy={p.y} r="4.2" fill="#E0483E" stroke="#091117" strokeWidth="1.5" />
        ))}
      </svg>
    </div>
  )
}
