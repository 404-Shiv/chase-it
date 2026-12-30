import { useEffect, useRef } from 'react'

type DeliveryOutcome = 'DOT' | 'SINGLE' | 'FOUR' | 'SIX' | 'WICKET'

interface Fielder {
  baseAngle: number
  baseDist: number // 0..1 relative to oval radius
  x: number
  y: number
}

interface Ripple {
  x: number
  y: number
  r: number
  maxR: number
  color: string
  alpha: number
}

interface BailParticle {
  x: number
  y: number
  vx: number
  vy: number
  angle: number
  vAngle: number
  life: number
}

/**
 * Ambient 2D Simulated Cricket Match running smoothly on an HTML5 <canvas>
 * directly behind the UI: mowed oval stadium, 22-yard pitch, 11 fielders,
 * bowler run-up, live batter swings, running between wickets, FOUR/SIX trails,
 * and flying bails on wickets.
 */
export function CricketFieldBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    let w = (canvas.width = window.innerWidth)
    let h = (canvas.height = window.innerHeight)
    const onResize = () => {
      w = canvas.width = window.innerWidth
      h = canvas.height = window.innerHeight
    }
    window.addEventListener('resize', onResize)

    // 11 authentic fielding positions around the ground
    const fielders: Fielder[] = [
      { baseAngle: -Math.PI / 2, baseDist: 0.28, x: 0, y: 0 }, // wicketkeeper
      { baseAngle: -Math.PI / 2 + 0.28, baseDist: 0.34, x: 0, y: 0 }, // slip
      { baseAngle: -0.35, baseDist: 0.44, x: 0, y: 0 }, // point
      { baseAngle: 0.25, baseDist: 0.48, x: 0, y: 0 }, // cover
      { baseAngle: 0.9, baseDist: 0.56, x: 0, y: 0 }, // mid-off
      { baseAngle: 2.15, baseDist: 0.58, x: 0, y: 0 }, // mid-on
      { baseAngle: 2.85, baseDist: 0.48, x: 0, y: 0 }, // mid-wicket
      { baseAngle: -2.4, baseDist: 0.82, x: 0, y: 0 }, // fine leg
      { baseAngle: -0.8, baseDist: 0.84, x: 0, y: 0 }, // third man
      { baseAngle: 0.55, baseDist: 0.86, x: 0, y: 0 }, // long-off
      { baseAngle: 2.55, baseDist: 0.86, x: 0, y: 0 }, // deep mid-wicket
    ]

    const ripples: Ripple[] = []
    const bails: BailParticle[] = []
    const trail: Array<{ x: number; y: number; six: boolean }> = []

    // Ball-by-ball state machine
    let phase: 'RUNUP' | 'BOWL' | 'HIT' | 'RESET' = 'RUNUP'
    let phaseT = 0
    let outcome: DeliveryOutcome = 'FOUR'
    let shotAngle = 0.6
    let lastLabel = ''
    let labelAlpha = 0
    let labelColor = '#fbbf24'
    let battersCross = 0 // 0 = normal, 1 = crossed
    let ballX = 0
    let ballY = 0
    let ballZ = 0 // height for SIX arc

    const pickOutcome = (): DeliveryOutcome => {
      const r = Math.random()
      if (r < 0.28) return 'SINGLE'
      if (r < 0.5) return 'FOUR'
      if (r < 0.66) return 'SIX'
      if (r < 0.8) return 'WICKET'
      return 'DOT'
    }

    const resetDelivery = () => {
      phase = 'RUNUP'
      phaseT = 0
      outcome = pickOutcome()
      shotAngle = Math.random() * Math.PI * 2
      // Bias shots away from straight behind keeper
      if (Math.sin(shotAngle) < -0.7 && Math.random() < 0.6) shotAngle += Math.PI
      trail.length = 0
    }
    resetDelivery()

    let raf = 0
    let lastTime = performance.now()

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000)
      lastTime = now

      const cx = w * 0.5
      const cy = h * 0.52
      const rx = Math.max(240, Math.min(w * 0.54, h * 0.72))
      const ry = Math.max(190, Math.min(h * 0.48, rx * 0.78))
      const pitchLen = Math.max(66, ry * 0.34)
      const pitchW = Math.max(18, pitchLen * 0.23)

      // 1. Deep Midnight Stadium Navy Outer Bowls
      ctx.fillStyle = '#071224'
      ctx.fillRect(0, 0, w, h)

      // Soft stadium floodlight halos
      for (const [fx, fy] of [
        [w * 0.14, h * 0.12],
        [w * 0.86, h * 0.12],
        [w * 0.14, h * 0.9],
        [w * 0.86, h * 0.9],
      ]) {
        const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, Math.max(w, h) * 0.42)
        fg.addColorStop(0, 'rgba(56, 189, 248, 0.10)')
        fg.addColorStop(0.45, 'rgba(251, 191, 36, 0.04)')
        fg.addColorStop(1, 'rgba(7, 18, 36, 0)')
        ctx.fillStyle = fg
        ctx.fillRect(0, 0, w, h)
      }

      // 2. Bleacher / Stadium Stand Ring
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx * 1.13, ry * 1.13, 0, 0, Math.PI * 2)
      ctx.fillStyle = '#0e2038'
      ctx.fill()
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.18)'
      ctx.lineWidth = 2
      ctx.stroke()

      // Outfield Grass Oval
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.clip()

      const turfGrad = ctx.createRadialGradient(cx, cy, ry * 0.08, cx, cy, rx * 1.05)
      turfGrad.addColorStop(0, '#14523a')
      turfGrad.addColorStop(0.65, '#0d3d2c')
      turfGrad.addColorStop(1, '#08291e')
      ctx.fillStyle = turfGrad
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2)

      // Alternating mowed turf stripes
      const stripeW = 32
      ctx.fillStyle = 'rgba(45, 212, 191, 0.045)'
      for (let x = cx - rx; x < cx + rx; x += stripeW * 2) {
        ctx.fillRect(x, cy - ry, stripeW, ry * 2)
      }

      // Concentric light grass rings
      for (const ratio of [0.85, 0.65, 0.45]) {
        ctx.beginPath()
        ctx.ellipse(cx, cy, rx * ratio, ry * ratio, 0, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(255,255,255,0.045)'
        ctx.lineWidth = 10
        ctx.stroke()
      }
      ctx.restore()

      // 3. White Boundary Rope
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)'
      ctx.lineWidth = 3
      ctx.stroke()

      // 30-yard Dashed Inner Circle
      ctx.save()
      ctx.setLineDash([7, 7])
      ctx.beginPath()
      ctx.ellipse(cx, cy, rx * 0.52, ry * 0.54, 0, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.28)'
      ctx.lineWidth = 1.6
      ctx.stroke()
      ctx.restore()

      // 4. Center 22-yard Clay Pitch
      ctx.fillStyle = '#c8a978'
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(cx - pitchW / 2, cy - pitchLen / 2, pitchW, pitchLen, 3)
      ctx.fill()
      ctx.stroke()

      // Crease lines & stumps
      const topStumpY = cy - pitchLen * 0.42
      const botStumpY = cy + pitchLen * 0.42
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'
      ctx.lineWidth = 1.5
      for (const cyLine of [topStumpY + 7, botStumpY - 7]) {
        ctx.beginPath()
        ctx.moveTo(cx - pitchW * 0.9, cyLine)
        ctx.lineTo(cx + pitchW * 0.9, cyLine)
        ctx.stroke()
      }
      for (const sy of [topStumpY, botStumpY]) {
        for (const sx of [-4, 0, 4]) {
          ctx.fillStyle = '#fef3c7'
          ctx.fillRect(cx + sx - 1, sy - 1.5, 2, 3)
        }
      }

      // 5. Advance Simulation State
      if (!reducedMotion) {
        phaseT += dt
        if (phase === 'RUNUP') {
          const prog = Math.min(1, phaseT / 0.85)
          ballX = cx + 4
          ballY = botStumpY + (1 - prog) * 38
          ballZ = 0
          if (prog >= 1) {
            phase = 'BOWL'
            phaseT = 0
          }
        } else if (phase === 'BOWL') {
          const prog = Math.min(1, phaseT / 0.55)
          ballX = cx + Math.sin(prog * Math.PI) * 3
          ballY = botStumpY - prog * (botStumpY - topStumpY)
          ballZ = Math.sin(prog * Math.PI) * 3
          if (prog >= 1) {
            phase = 'HIT'
            phaseT = 0
            if (outcome === 'WICKET') {
              lastLabel = 'WICKET!'
              labelColor = '#ef4444'
              labelAlpha = 1
              for (let i = 0; i < 4; i++) {
                bails.push({
                  x: cx,
                  y: topStumpY,
                  vx: (Math.random() - 0.5) * 90,
                  vy: -30 - Math.random() * 55,
                  angle: Math.random() * Math.PI,
                  vAngle: (Math.random() - 0.5) * 14,
                  life: 1,
                })
              }
              ripples.push({ x: cx, y: topStumpY, r: 4, maxR: 60, color: '#ef4444', alpha: 0.85 })
            } else if (outcome === 'FOUR') {
              lastLabel = 'FOUR!'
              labelColor = '#2dd4bf'
              labelAlpha = 1
            } else if (outcome === 'SIX') {
              lastLabel = 'SIX!'
              labelColor = '#fbbf24'
              labelAlpha = 1
            } else if (outcome === 'SINGLE') {
              lastLabel = '1 RUN'
              labelColor = '#38bdf8'
              labelAlpha = 0.85
            } else {
              lastLabel = '• DOT'
              labelColor = '#cbd5e1'
              labelAlpha = 0.65
            }
          }
        } else if (phase === 'HIT') {
          const dur = outcome === 'SIX' ? 1.55 : outcome === 'FOUR' ? 1.25 : 0.95
          const prog = Math.min(1, phaseT / dur)
          if (outcome === 'FOUR' || outcome === 'SIX') {
            const distScale = outcome === 'SIX' ? 1.07 : 0.99
            const tx = cx + Math.cos(shotAngle) * rx * distScale
            const ty = cy + Math.sin(shotAngle) * ry * distScale
            ballX = cx + (tx - cx) * prog
            ballY = topStumpY + (ty - topStumpY) * prog
            ballZ = outcome === 'SIX' ? Math.sin(prog * Math.PI) * 26 : 0
            trail.push({ x: ballX, y: ballY - ballZ, six: outcome === 'SIX' })
            if (trail.length > 26) trail.shift()
            if (prog >= 1 && ripples.length < 4) {
              ripples.push({
                x: ballX,
                y: ballY,
                r: 6,
                maxR: outcome === 'SIX' ? 92 : 68,
                color: outcome === 'SIX' ? '#fbbf24' : '#2dd4bf',
                alpha: 0.9,
              })
            }
          } else if (outcome === 'SINGLE') {
            const tx = cx + Math.cos(shotAngle) * rx * 0.42
            const ty = cy + Math.sin(shotAngle) * ry * 0.42
            ballX = cx + (tx - cx) * Math.min(1, prog * 1.4)
            ballY = topStumpY + (ty - topStumpY) * Math.min(1, prog * 1.4)
            ballZ = 0
            trail.push({ x: ballX, y: ballY, six: false })
            if (trail.length > 12) trail.shift()
            battersCross = prog
          } else {
            ballX = cx + Math.cos(shotAngle) * 14 * prog
            ballY = topStumpY + Math.sin(shotAngle) * 14 * prog
            ballZ = 0
          }
          if (prog >= 1) {
            phase = 'RESET'
            phaseT = 0
          }
        } else {
          if (phaseT > 0.75) {
            battersCross = 0
            resetDelivery()
          }
        }
        labelAlpha = Math.max(0, labelAlpha - dt * 0.55)
      }

      // 6. Shot Trail
      if (trail.length > 1) {
        for (let i = 1; i < trail.length; i++) {
          const tAlpha = (i / trail.length) * 0.7
          ctx.beginPath()
          ctx.moveTo(trail[i - 1].x, trail[i - 1].y)
          ctx.lineTo(trail[i].x, trail[i].y)
          ctx.strokeStyle = trail[i].six ? `rgba(251, 191, 36, ${tAlpha})` : `rgba(45, 212, 191, ${tAlpha})`
          ctx.lineWidth = trail[i].six ? 3.2 : 2.1
          ctx.stroke()
        }
      }

      // 7. Boundary / Wicket Ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]
        rp.r += dt * 95
        rp.alpha -= dt * 0.9
        if (rp.alpha <= 0) {
          ripples.splice(i, 1)
          continue
        }
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2)
        ctx.strokeStyle = rp.color
        ctx.globalAlpha = Math.max(0, rp.alpha)
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.globalAlpha = 1
      }

      // 8. 11 Fielders (gentle drift + slight chase toward hit ball)
      const drift = now * 0.0005
      fielders.forEach((f, idx) => {
        const ang = f.baseAngle + Math.sin(drift + idx * 1.1) * 0.05
        let fx = cx + Math.cos(ang) * rx * f.baseDist
        let fy = cy + Math.sin(ang) * ry * f.baseDist
        if (phase === 'HIT' && (outcome === 'FOUR' || outcome === 'SINGLE')) {
          const pull = Math.max(0, 1 - Math.hypot(fx - ballX, fy - ballY) / (rx * 0.65)) * 0.28
          fx += (ballX - fx) * pull
          fy += (ballY - fy) * pull
        }
        f.x = fx
        f.y = fy
        // Soft ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)'
        ctx.beginPath()
        ctx.arc(fx + 1.5, fy + 2.5, 4.6, 0, Math.PI * 2)
        ctx.fill()
        // Royal blue jersey dot with crisp white rim
        ctx.fillStyle = '#38bdf8'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(fx, fy, 4.4, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      })

      // 9. Two Batters (running between wickets on SINGLE!)
      const b1Y = topStumpY + 8 + battersCross * (botStumpY - topStumpY - 16)
      const b2Y = botStumpY - 8 - battersCross * (botStumpY - topStumpY - 16)
      for (const [bx, by] of [
        [cx - 4, b1Y],
        [cx + 6, b2Y],
      ]) {
        ctx.fillStyle = '#fbbf24'
        ctx.strokeStyle = '#0a1628'
        ctx.lineWidth = 1.3
        ctx.beginPath()
        ctx.arc(bx, by, 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // Bowler running in
      if (phase === 'RUNUP' || phase === 'BOWL') {
        ctx.fillStyle = '#ef4444'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.arc(ballX, ballY + 5, 4.6, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // 10. Flying Bails on Wicket
      for (let i = bails.length - 1; i >= 0; i--) {
        const b = bails[i]
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.angle += b.vAngle * dt
        b.life -= dt * 1.1
        if (b.life <= 0) {
          bails.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.translate(b.x, b.y)
        ctx.rotate(b.angle)
        ctx.globalAlpha = Math.max(0, b.life)
        ctx.fillStyle = '#fde68a'
        ctx.fillRect(-5, -1.5, 10, 3)
        ctx.restore()
      }

      // 11. Active Match Ball
      if (phase !== 'RESET') {
        ctx.fillStyle = 'rgba(0,0,0,0.35)'
        ctx.beginPath()
        ctx.arc(ballX, ballY + 2, 3.2, 0, Math.PI * 2)
        ctx.fill()

        ctx.fillStyle = '#ff3b30'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(ballX, ballY - ballZ, 3.6 + ballZ * 0.1, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }

      // 12. Subtle Callout Stamp near pitch
      if (labelAlpha > 0.04 && lastLabel) {
        ctx.save()
        ctx.globalAlpha = labelAlpha * 0.85
        ctx.font = '800 18px "Barlow Condensed", sans-serif'
        ctx.textAlign = 'center'
        ctx.fillStyle = labelColor
        ctx.fillText(lastLabel, cx, cy - ry * 0.28)
        ctx.restore()
      }

      raf = requestAnimationFrame(render)
    }

    raf = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  return (
    <div className="fixed inset-0 -z-20 pointer-events-none overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
      {/* Dark Royal Navy Broadcast Scrim so foreground UI stays 100% crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 60% at 50% 45%, rgba(10, 22, 40, 0.38) 0%, rgba(10, 22, 40, 0.72) 72%, rgba(7, 16, 30, 0.88) 100%)',
        }}
      />
    </div>
  )
}
