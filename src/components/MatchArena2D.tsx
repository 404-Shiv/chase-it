import { useEffect, useRef } from 'react'
import type { MatchBallEvent } from '../data/types'

interface MatchArena2DProps {
  /** Current ball event synced with LiveScoreboardSim */
  event: MatchBallEvent | undefined
  /** Unique index/cursor so identical consecutive dot balls still animate */
  ballTick: number
  /** Current simulation speed (4 | 8 | 16) */
  speed: 4 | 8 | 16
  paused: boolean
  finished: boolean
  battingShort: string
  bowlingShort: string
  marginText?: string
  /** Optional milestone text to stamp in the arena */
  isTest?: boolean
}

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
  r: number
}

/**
 * Interactive 2-D Broadcast Cricket Arena:
 * - Plays every ball from LiveScoreboardSim in real time:
 *   bowler run-up -> delivery flight -> batter swing -> shot arc / flying stumps / field chase!
 * - Batters run between wickets on 1s, 2s & 3s.
 * - Dynamic crowd ripple ring at the boundary rope on FOUR / SIX / WICKET.
 * - Screen shake & crisp animated callout stamp.
 * - Strictly zero-blue daylight cricket palette matching Chase It!
 */
export function MatchArena2D({
  event,
  ballTick,
  speed,
  paused,
  finished,
  battingShort,
  bowlingShort,
  marginText,
  isTest = false,
}: MatchArena2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animStateRef = useRef({
    progress: 1,
    shotAngle: -0.45,
    kind: 'DOT' as 'DOT' | 'RUN' | 'FOUR' | 'SIX' | 'WICKET' | 'DECLARED',
    runs: 0,
    label: '',
    bannerAlpha: 0,
    crowdRipple: 0,
    shake: 0,
    lastTick: -1,
    sparks: [] as Spark[],
    fielderIdx: 0,
    battingLabel: battingShort,
    bowlingLabel: bowlingShort,
  })

  // Update action whenever a new ball ticks
  useEffect(() => {
    const st = animStateRef.current
    st.battingLabel = battingShort
    st.bowlingLabel = bowlingShort
    if (!event || ballTick === st.lastTick) return
    st.lastTick = ballTick
    st.progress = 0
    st.shotAngle = -1.15 + Math.random() * 2.3
    st.fielderIdx = Math.floor(Math.random() * 6)
    st.runs = event.runs

    if (event.declared) {
      st.kind = 'DECLARED'
      st.label = 'DECLARED!'
      st.bannerAlpha = 1
      st.crowdRipple = 0.8
    } else if (event.isWicket) {
      st.kind = 'WICKET'
      st.label = event.wicketType?.toUpperCase().includes('BOWLED')
        ? 'BOWLED!'
        : event.wicketType?.toUpperCase().includes('LBW')
          ? 'OUT! LBW'
          : 'WICKET!'
      st.bannerAlpha = 1.25
      st.crowdRipple = 1.2
      st.shake = 1
    } else if (event.isSix) {
      st.kind = 'SIX'
      st.label = 'SIX!'
      st.bannerAlpha = 1.3
      st.crowdRipple = 1.3
      st.shake = 0.9
    } else if (event.isBoundary) {
      st.kind = 'FOUR'
      st.label = 'FOUR!'
      st.bannerAlpha = 1.15
      st.crowdRipple = 1.0
      st.shake = 0.45
    } else if (event.runs > 0) {
      st.kind = 'RUN'
      st.label = event.runs === 1 ? '1' : `${event.runs} RUNS`
      st.bannerAlpha = 0.6
    } else {
      st.kind = 'DOT'
      st.label = '•'
      st.bannerAlpha = 0
    }
  }, [event, ballTick, battingShort, bowlingShort])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let rafId = 0
    let lastNow = performance.now()
    let ambient = 0

    // Pre-placed 6 ring fielders (normalized oval coords around center)
    const fielderBase = [
      { ang: -2.4, rad: 0.62 },
      { ang: -1.6, rad: 0.68 },
      { ang: -0.7, rad: 0.64 },
      { ang: 0.55, rad: 0.68 },
      { ang: 1.55, rad: 0.65 },
      { ang: 2.35, rad: 0.6 },
    ]

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.round(rect.width))
      const h = Math.max(1, Math.round(rect.height))
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr
        canvas.height = h * dpr
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      return { w, h }
    }

    const drawHuman = (
      x: number,
      y: number,
      jersey: string,
      cap: string,
      scale = 1,
      batAngle?: number,
    ) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      // Shadow
      ctx.fillStyle = 'rgba(30,25,22,0.22)'
      ctx.beginPath()
      ctx.ellipse(0, 3, 7, 3.2, 0, 0, Math.PI * 2)
      ctx.fill()
      // Shoulders / Jersey
      ctx.fillStyle = jersey
      ctx.beginPath()
      ctx.roundRect(-6.5, -5.5, 13, 9, 4)
      ctx.fill()
      // Bat
      if (batAngle !== undefined) {
        ctx.save()
        ctx.translate(5, -1)
        ctx.rotate(batAngle)
        ctx.fillStyle = '#D5A060'
        ctx.fillRect(-1.6, -13, 3.2, 13)
        ctx.fillStyle = '#1E1916'
        ctx.fillRect(-1.3, -17, 2.6, 4.5)
        ctx.restore()
      }
      // Head / Helmet
      ctx.fillStyle = cap
      ctx.beginPath()
      ctx.arc(0, -1, 4.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.4)'
      ctx.beginPath()
      ctx.arc(-1.4, -2.4, 1.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000)
      lastNow = now
      ambient += dt

      const { w, h } = resize()
      const st = animStateRef.current
      const speedMult = speed === 4 ? 1.1 : speed === 8 ? 2.0 : 3.2
      if (!paused && !reducedMotion) {
        st.progress = Math.min(1, st.progress + dt * speedMult * 0.95)
        st.crowdRipple = Math.max(0, st.crowdRipple - dt * 1.4)
        st.shake = Math.max(0, st.shake - dt * 2.8)
        st.bannerAlpha = Math.max(0, st.bannerAlpha - dt * 0.85)
      }

      const cx = w * 0.5
      const cy = h * 0.52
      const rx = w * 0.45
      const ry = h * 0.43

      ctx.save()
      if (st.shake > 0.02 && !reducedMotion) {
        const amp = st.shake * 5
        ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp)
      }

      // 1. Warm Daylight Stadium Surround (ZERO blue!)
      const bg = ctx.createLinearGradient(0, 0, 0, h)
      bg.addColorStop(0, '#E9DFC9')
      bg.addColorStop(1, '#D7C4A3')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, w, h)

      // Subtle cheering crowd dots around outer rim
      const crowdCount = 46
      for (let i = 0; i < crowdCount; i++) {
        const a = (i / crowdCount) * Math.PI * 2
        const wave = st.crowdRipple > 0.05 ? Math.sin(ambient * 16 + i * 0.8) * st.crowdRipple * 3 : Math.sin(ambient * 2 + i) * 0.6
        const px = cx + Math.cos(a) * (rx + 11 + wave)
        const py = cy + Math.sin(a) * (ry + 9 + wave)
        ctx.fillStyle = i % 3 === 0 ? '#C82560' : i % 3 === 1 ? '#1E1916' : '#E5B24C'
        ctx.beginPath()
        ctx.arc(px, py, 2.6, 0, Math.PI * 2)
        ctx.fill()
      }

      // 2. Lush Sunlit Outfield Oval with mowing stripes
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.clip()

      const grass = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx * 1.05)
      grass.addColorStop(0, '#AEC576')
      grass.addColorStop(0.6, '#8FA95B')
      grass.addColorStop(1, '#718A43')
      ctx.fillStyle = grass
      ctx.fillRect(0, 0, w, h)

      ctx.fillStyle = 'rgba(255,250,235,0.12)'
      for (let i = -5; i <= 5; i += 2) {
        ctx.fillRect(cx + i * (rx / 5.5), 0, rx / 5.5, h)
      }

      // 30-yard dashed circle
      ctx.strokeStyle = 'rgba(255,252,245,0.52)'
      ctx.lineWidth = 1.4
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx * 0.52, ry * 0.52, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()

      // Boundary Rope (flashes pink-crimson on FOUR/SIX!)
      ctx.strokeStyle = st.crowdRipple > 0.25 && (st.kind === 'FOUR' || st.kind === 'SIX') ? '#FF6BA2' : '#FAF6EE'
      ctx.lineWidth = st.crowdRipple > 0.25 ? 4 : 2.8
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.stroke()

      if (st.crowdRipple > 0.05) {
        ctx.save()
        ctx.globalAlpha = Math.min(0.45, st.crowdRipple * 0.35)
        ctx.strokeStyle = st.kind === 'WICKET' ? '#1E1916' : '#C82560'
        ctx.lineWidth = 3.5
        const grow = (1.3 - st.crowdRipple) * 18
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx + grow, ry + grow * 0.7, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // 3. 22-Yard Pitch Strip (horizontal broadcast angle for spacious shot arcs!)
      const pitchW = Math.min(138, w * 0.28)
      const pitchH = Math.min(28, h * 0.16)
      ctx.fillStyle = isTest ? '#D5B27E' : '#DEC395'
      ctx.beginPath()
      ctx.roundRect(cx - pitchW / 2, cy - pitchH / 2, pitchW, pitchH, 4)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,252,245,0.85)'
      ctx.lineWidth = 1.6
      const creaseL = cx - pitchW * 0.38
      const creaseR = cx + pitchW * 0.38
      ctx.beginPath()
      ctx.moveTo(creaseL, cy - pitchH * 0.44)
      ctx.lineTo(creaseL, cy + pitchH * 0.44)
      ctx.moveTo(creaseR, cy - pitchH * 0.44)
      ctx.lineTo(creaseR, cy + pitchH * 0.44)
      ctx.stroke()

      // Stumps (left = batting striker end, right = bowler end)
      const drawStumps = (sx: number, sy: number, knocked: boolean) => {
        for (let s = -1; s <= 1; s++) {
          ctx.save()
          ctx.translate(sx, sy + s * 4.5)
          if (knocked) {
            ctx.rotate(s * 0.7 + st.progress * 2.2)
            ctx.translate(s * 3 - st.progress * 10, st.progress * 6)
          }
          ctx.fillStyle = '#FFFDF7'
          ctx.fillRect(-1.5, -2.5, 3, 5)
          ctx.restore()
        }
        if (knocked && st.progress > 0.38) {
          ctx.fillStyle = '#C82560'
          const fly = (st.progress - 0.38) * 38
          ctx.fillRect(sx - fly * 0.9, sy - fly * 0.6, 5, 2)
          ctx.fillRect(sx - fly * 0.7, sy + fly * 0.35, 5, 2)
        }
      }
      const stumpsKnocked = st.kind === 'WICKET' && st.progress > 0.38
      drawStumps(creaseL - 6, cy, stumpsKnocked)
      drawStumps(creaseR + 6, cy, false)

      // 4. Ball Phase Timings
      const p = st.progress
      const deliveryEnd = 0.36
      const shotU = p <= deliveryEnd ? 0 : Math.min(1, (p - deliveryEnd) / (1 - deliveryEnd))

      // Active Ball Position (for fielders to chase!)
      let ballX = creaseR - 2
      let ballY = cy
      let ballR = 4.2
      let hitTargetX = cx
      let hitTargetY = cy

      if (p < deliveryEnd) {
        const u = p / deliveryEnd
        ballX = creaseR - (creaseR - creaseL) * u
        ballY = cy + Math.sin(u * Math.PI) * (st.kind === 'WICKET' ? -4 : -7)
        ballR = 4 + Math.sin(u * Math.PI) * 1.4
      } else if (st.kind === 'WICKET') {
        const u = shotU
        ballX = creaseL - 8 - u * 22
        ballY = cy + Math.sin(u * Math.PI) * -10
      } else if (st.kind === 'FOUR' || st.kind === 'SIX' || st.kind === 'RUN' || st.kind === 'DOT') {
        const distFrac =
          st.kind === 'SIX' ? 1.09 : st.kind === 'FOUR' ? 0.98 : st.kind === 'RUN' ? 0.66 : 0.25
        hitTargetX = cx + Math.cos(st.shotAngle) * rx * distFrac
        hitTargetY = cy + Math.sin(st.shotAngle) * ry * distFrac
        const ease = 1 - Math.pow(1 - shotU, 2.2)
        ballX = creaseL + (hitTargetX - creaseL) * ease
        const arcHeight = st.kind === 'SIX' ? 38 : st.kind === 'FOUR' ? 10 : st.kind === 'RUN' ? 8 : 3
        ballY = cy + (hitTargetY - cy) * ease - Math.sin(shotU * Math.PI) * arcHeight
        ballR = 4.2 + (st.kind === 'SIX' ? Math.sin(shotU * Math.PI) * 3.4 : 0)

        // Emit crisp boundary sparks once right at contact!
        if (shotU > 0.02 && shotU < 0.09 && st.sparks.length < 18 && (st.kind === 'FOUR' || st.kind === 'SIX')) {
          for (let k = 0; k < 6; k++) {
            const ang = Math.random() * Math.PI * 2
            st.sparks.push({
              x: creaseL,
              y: cy,
              vx: Math.cos(ang) * (1.2 + Math.random() * 2.5),
              vy: Math.sin(ang) * (1.2 + Math.random() * 2.5),
              life: 1,
              color: st.kind === 'SIX' ? '#FF6BA2' : '#FFFDF7',
              r: 2 + Math.random() * 2,
            })
          }
        }
      }

      // 5. Render 6 Fielders (closest chases the ball on RUN / FOUR!)
      fielderBase.forEach((f, idx) => {
        let fx = cx + Math.cos(f.ang) * rx * f.rad
        let fy = cy + Math.sin(f.ang) * ry * f.rad
        if (idx === st.fielderIdx && p > deliveryEnd && (st.kind === 'RUN' || st.kind === 'FOUR')) {
          const chase = Math.min(1, shotU * 1.1)
          fx += (ballX - fx) * chase * 0.52
          fy += (ballY - fy) * chase * 0.52
        }
        drawHuman(fx, fy, '#1E1916', '#E5B24C', 0.85)
      })

      // Wicketkeeper behind striker stumps
      drawHuman(creaseL - 22, cy + 2, '#1E1916', '#C82560', 0.88)

      // Bowler runs up & delivers
      const runUp = p < deliveryEnd ? p / deliveryEnd : 1
      const bowlerX = creaseR + 24 - Math.min(1, runUp * 1.2) * 24
      drawHuman(bowlerX, cy - 3, '#1E1916', '#FAF6EE', 0.96)

      // Batters (run between wickets on 1/2/3 runs!)
      let bat1X = creaseL + 2
      let bat2X = creaseR - 2
      if (st.kind === 'RUN' && p > deliveryEnd) {
        const swapFrac = Math.min(1, shotU * 1.25)
        const dir = st.runs % 2 === 1 ? swapFrac : Math.sin(swapFrac * Math.PI) * 0.8
        bat1X = creaseL + (creaseR - creaseL) * dir
        bat2X = creaseR - (creaseR - creaseL) * dir
      }
      const swing =
        p > deliveryEnd - 0.12 && p < deliveryEnd + 0.18
          ? -1.4 + ((p - (deliveryEnd - 0.12)) / 0.3) * 3.1
          : -0.6
      drawHuman(bat1X, cy + 4, '#C82560', '#1E1916', 1.05, swing)
      drawHuman(bat2X, cy + 5, '#C82560', '#FAF6EE', 0.95, -0.45)

      // 6. Ball Shot Trail + Pink Leather Cricket Ball
      if (p > deliveryEnd && st.kind !== 'WICKET' && st.kind !== 'DECLARED') {
        ctx.save()
        ctx.strokeStyle =
          st.kind === 'SIX'
            ? 'rgba(200, 37, 96, 0.82)'
            : st.kind === 'FOUR'
              ? 'rgba(255, 252, 245, 0.88)'
              : 'rgba(255, 252, 245, 0.45)'
        ctx.lineWidth = st.kind === 'SIX' ? 3.2 : st.kind === 'FOUR' ? 2.4 : 1.5
        if (st.kind === 'SIX') ctx.setLineDash([6, 4])
        ctx.beginPath()
        ctx.moveTo(creaseL, cy)
        ctx.quadraticCurveTo(
          (creaseL + ballX) * 0.5,
          (cy + ballY) * 0.5 - (st.kind === 'SIX' ? 34 : 6),
          ballX,
          ballY,
        )
        ctx.stroke()
        ctx.restore()
      } else if (p <= deliveryEnd) {
        ctx.strokeStyle = 'rgba(255,252,245,0.65)'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(creaseR, cy)
        ctx.lineTo(ballX, ballY)
        ctx.stroke()
      }

      // Ball body with white seam
      ctx.fillStyle = '#C82560'
      ctx.beginPath()
      ctx.arc(ballX, ballY, ballR, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#FFFFFF'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.arc(ballX, ballY, ballR * 0.68, -0.6, 0.9)
      ctx.stroke()

      // Sparks
      for (let i = st.sparks.length - 1; i >= 0; i--) {
        const sp = st.sparks[i]
        sp.x += sp.vx
        sp.y += sp.vy
        sp.life -= dt * 2.5
        if (sp.life <= 0) {
          st.sparks.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.globalAlpha = sp.life
        ctx.fillStyle = sp.color
        ctx.beginPath()
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // 7. Broadcast Corner Chips (Team Matchup)
      ctx.fillStyle = 'rgba(30,25,22,0.78)'
      ctx.beginPath()
      ctx.roundRect(8, 8, 128, 22, 6)
      ctx.fill()
      ctx.fillStyle = '#FAF6EE'
      ctx.font = '800 10px "Barlow Condensed", sans-serif'
      ctx.fillText(`BAT: ${st.battingLabel}  ·  BOWL: ${st.bowlingLabel}`, 16, 22.5)

      // 8. Dramatic Animated Action Stamp (FOUR! / SIX! / WICKET! / MATCH OVER)
      if (finished && marginText) {
        ctx.save()
        ctx.fillStyle = 'rgba(30,25,22,0.72)'
        ctx.beginPath()
        ctx.roundRect(cx - 125, cy - 22, 250, 44, 10)
        ctx.fill()
        ctx.strokeStyle = '#C82560'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = '#FAF6EE'
        ctx.textAlign = 'center'
        ctx.font = '900 14px "Barlow Condensed", sans-serif'
        ctx.fillText(marginText.slice(0, 34).toUpperCase(), cx, cy + 5)
        ctx.restore()
      } else if (st.bannerAlpha > 0.08 && st.label && st.label !== '•') {
        const isBig = st.kind === 'FOUR' || st.kind === 'SIX' || st.kind === 'WICKET' || st.kind === 'DECLARED'
        ctx.save()
        ctx.globalAlpha = Math.min(1, st.bannerAlpha)
        const scale = isBig ? 0.9 + Math.min(0.28, (1.2 - st.bannerAlpha) * 0.6) : 0.95
        ctx.translate(cx, Math.max(36, cy - ry * 0.56))
        ctx.scale(scale, scale)
        const pillW = isBig ? 120 : 66
        ctx.fillStyle = st.kind === 'WICKET' || st.kind === 'DECLARED' ? '#1E1916' : isBig ? '#C82560' : 'rgba(30,25,22,0.7)'
        ctx.beginPath()
        ctx.roundRect(-pillW / 2, -16, pillW, 32, 999)
        ctx.fill()
        ctx.strokeStyle = '#FAF6EE'
        ctx.lineWidth = isBig ? 2 : 1
        ctx.stroke()
        ctx.fillStyle = '#FAF6EE'
        ctx.textAlign = 'center'
        ctx.font = isBig ? '900 18px "Barlow Condensed", sans-serif' : '800 12px "Barlow Condensed", sans-serif'
        ctx.fillText(st.label, 0, isBig ? 6 : 4)
        ctx.restore()
      }

      ctx.restore()
      rafId = window.requestAnimationFrame(drawFrame)
    }

    rafId = window.requestAnimationFrame(drawFrame)
    return () => window.cancelAnimationFrame(rafId)
  }, [speed, paused, finished, marginText, isTest])

  return (
    <div className="relative w-full h-[185px] sm:h-[245px] rounded-xl overflow-hidden border border-war-border shadow-inner bg-[#E9DFC9]">
      <canvas
        ref={canvasRef}
        aria-label="Live 2D animated cricket pitch"
        className="w-full h-full block"
      />
    </div>
  )
}
