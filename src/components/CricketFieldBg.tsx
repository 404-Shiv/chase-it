import { useEffect, useRef } from 'react'

/**
 * Full-screen DAYLIGHT animated low-poly cricket stadium backdrop (ZERO BLUE!).
 * Inspired by joyful 3D low-poly stadium art:
 * - Warm sunlit cream, pale peach & golden daylight sky (NO blue/navy!)
 * - Soft drifting ivory clouds + soaring birds
 * - Floating stitched pink-crimson cricket-ball hot-air balloon swaying gently
 * - Tall floodlight towers & charming brick-and-cream pavilion with live clock tower
 * - Multi-tiered packed stadium stands filled with colorful cheering audience spectators
 *   (doing stadium waves on boundaries!)
 * - Sunlit golden-green grass outfield, sandy 22-yard cricket pitch, white stumps
 * - Live ongoing cricket match (bowler run-up, batter swinging, running between wickets,
 *   shot trails for FOUR/SIX, flying bails on wicket!)
 */
export function CricketFieldBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let rafId = 0
    let w = window.innerWidth
    let h = window.innerHeight
    let dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      w = window.innerWidth
      h = window.innerHeight
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    // Pre-generate diverse spectator colors (warm reds, pinks, yellows, oranges, greens, creams — NO blue!)
    const crowdColors = ['#C82560', '#E8833A', '#E2B442', '#5C8A3A', '#F4EDE0', '#9E3228', '#705848', '#D95E7A', '#C89B3C', '#4D7336']
    const spectators: Array<{ tier: number; xFrac: number; color: string; phase: number; size: number }> = []
    for (let tier = 0; tier < 4; tier++) {
      const count = 48
      for (let i = 0; i < count; i++) {
        spectators.push({
          tier,
          xFrac: (i + (tier % 2) * 0.45) / count,
          color: crowdColors[(i * 7 + tier * 13) % crowdColors.length],
          phase: i * 0.45 + tier * 1.1,
          size: 1 + ((i * 3) % 3) * 0.14,
        })
      }
    }

    // Live match loop state
    let t = 0
    let cycleStart = 0
    let crowdWaveBoost = 0
    let outcome: 'FOUR' | 'SIX' | 'RUN' | 'WICKET' = 'FOUR'
    let shotAngle = -0.35
    let bannerText = ''
    let bannerAlpha = 0

    const nextBall = (now: number) => {
      cycleStart = now
      const r = Math.random()
      outcome = r < 0.32 ? 'SIX' : r < 0.62 ? 'FOUR' : r < 0.85 ? 'RUN' : 'WICKET'
      shotAngle = -0.55 + Math.random() * 1.1
    }
    nextBall(0)

    const drawCloud = (cx: number, cy: number, s: number) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(s, s)
      ctx.fillStyle = '#FFFDF7'
      ctx.beginPath()
      ctx.moveTo(-64, 14)
      ctx.lineTo(-44, -12)
      ctx.lineTo(-14, -22)
      ctx.lineTo(18, -16)
      ctx.lineTo(42, -4)
      ctx.lineTo(66, 14)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#F2E7D2'
      ctx.beginPath()
      ctx.moveTo(-64, 14)
      ctx.lineTo(66, 14)
      ctx.lineTo(54, 22)
      ctx.lineTo(-52, 22)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const drawFloodlight = (x: number, groundY: number, scale: number) => {
      ctx.save()
      ctx.translate(x, groundY)
      ctx.scale(scale, scale)
      // Pole
      ctx.strokeStyle = '#6E6358'
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(-6, 0)
      ctx.lineTo(-2, -165)
      ctx.lineTo(2, -165)
      ctx.lineTo(6, 0)
      ctx.stroke()
      // Light Head
      ctx.fillStyle = '#3B332D'
      ctx.fillRect(-26, -198, 52, 34)
      ctx.fillStyle = '#FFF4C8'
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          ctx.beginPath()
          ctx.arc(-18 + col * 9, -191 + row * 10, 2.7, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    }

    const drawBalloon = (x: number, y: number, r: number, sway: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(sway)
      // Basket ropes
      ctx.strokeStyle = '#5C4A3B'
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(-r * 0.25, r * 0.92)
      ctx.lineTo(-r * 0.14, r * 1.35)
      ctx.moveTo(r * 0.25, r * 0.92)
      ctx.lineTo(r * 0.14, r * 1.35)
      ctx.stroke()
      // Wicker basket
      ctx.fillStyle = '#A66F3B'
      ctx.fillRect(-r * 0.18, r * 1.35, r * 0.36, r * 0.24)
      ctx.fillStyle = '#7A4F28'
      ctx.fillRect(-r * 0.18, r * 1.48, r * 0.36, r * 0.11)
      // Pink Cricket Ball Envelope
      const g = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.1, 0, 0, r * 1.05)
      g.addColorStop(0, '#FF93BF')
      g.addColorStop(0.55, '#DC3476')
      g.addColorStop(1, '#8D1546')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(0, 0, r, r * 1.04, 0, 0, Math.PI * 2)
      ctx.fill()
      // Raised white cricket seam stitch on balloon
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(0, 0, r, r * 1.04, 0, 0, Math.PI * 2)
      ctx.clip()
      ctx.strokeStyle = 'rgba(255,255,255,0.86)'
      ctx.lineWidth = Math.max(1.4, r * 0.05)
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(-r * 0.22, -r * 1.1)
      ctx.quadraticCurveTo(-r * 0.02, 0, -r * 0.22, r * 1.1)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-r * 0.06, -r * 1.1)
      ctx.quadraticCurveTo(r * 0.14, 0, -r * 0.06, r * 1.1)
      ctx.stroke()
      ctx.restore()
      ctx.restore()
    }

    const drawPavilion = (x: number, groundY: number, s: number) => {
      ctx.save()
      ctx.translate(x, groundY)
      ctx.scale(s, s)
      // Main brick/cream pavilion body
      ctx.fillStyle = '#D99471'
      ctx.fillRect(-110, -88, 220, 88)
      // Cream veranda columns
      ctx.fillStyle = '#FAF2E1'
      ctx.fillRect(-102, -46, 204, 46)
      // Roof
      ctx.fillStyle = '#8F3E32'
      ctx.beginPath()
      ctx.moveTo(-124, -86)
      ctx.lineTo(0, -124)
      ctx.lineTo(124, -86)
      ctx.closePath()
      ctx.fill()
      // Windows
      ctx.fillStyle = '#4A3A30'
      for (let i = -3; i <= 3; i++) {
        ctx.fillRect(i * 28 - 8, -74, 16, 20)
      }
      // Clock tower
      ctx.fillStyle = '#E8B899'
      ctx.fillRect(-26, -182, 52, 92)
      ctx.fillStyle = '#6A8E4E'
      ctx.beginPath()
      ctx.moveTo(-34, -180)
      ctx.lineTo(0, -214)
      ctx.lineTo(34, -180)
      ctx.closePath()
      ctx.fill()
      // Clock dial
      ctx.fillStyle = '#FFFDF7'
      ctx.beginPath()
      ctx.arc(0, -148, 17, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#3B332D'
      ctx.lineWidth = 2
      ctx.stroke()
      const now = new Date()
      const hr = ((now.getHours() % 12) / 12) * Math.PI * 2 - Math.PI / 2
      const mn = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2
      ctx.beginPath()
      ctx.moveTo(0, -148)
      ctx.lineTo(Math.cos(hr) * 8, -148 + Math.sin(hr) * 8)
      ctx.moveTo(0, -148)
      ctx.lineTo(Math.cos(mn) * 12, -148 + Math.sin(mn) * 12)
      ctx.stroke()
      ctx.restore()
    }

    const drawTree = (x: number, y: number, s: number) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(s, s)
      ctx.fillStyle = '#73533A'
      ctx.fillRect(-5, -34, 10, 34)
      ctx.fillStyle = '#6A913F'
      ctx.beginPath()
      ctx.moveTo(0, -86)
      ctx.lineTo(28, -56)
      ctx.lineTo(22, -26)
      ctx.lineTo(-22, -26)
      ctx.lineTo(-28, -56)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#89B056'
      ctx.beginPath()
      ctx.moveTo(0, -86)
      ctx.lineTo(28, -56)
      ctx.lineTo(0, -40)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    const drawPlayer = (x: number, y: number, s: number, jersey: string, helmet: string, swing: number, isBatter: boolean) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(s, s)
      // Shadow
      ctx.fillStyle = 'rgba(30,25,22,0.18)'
      ctx.beginPath()
      ctx.ellipse(0, 2, 16, 4.5, 0, 0, Math.PI * 2)
      ctx.fill()
      // Legs / pads
      ctx.fillStyle = '#FAF7F0'
      ctx.fillRect(-9, -24, 7, 24)
      ctx.fillRect(2, -24, 7, 24)
      // Torso Jersey
      ctx.fillStyle = jersey
      ctx.beginPath()
      ctx.moveTo(-12, -52)
      ctx.lineTo(12, -52)
      ctx.lineTo(10, -24)
      ctx.lineTo(-10, -24)
      ctx.closePath()
      ctx.fill()
      // Head
      ctx.fillStyle = '#E0A97E'
      ctx.beginPath()
      ctx.arc(0, -64, 10, 0, Math.PI * 2)
      ctx.fill()
      // Helmet / Cap
      ctx.fillStyle = helmet
      ctx.beginPath()
      ctx.arc(0, -66, 11, Math.PI, 0)
      ctx.fill()
      ctx.fillRect(-11, -66, 24, 3)
      // Bat / Bowling Arm
      if (isBatter) {
        ctx.save()
        ctx.translate(10, -40)
        ctx.rotate(swing)
        ctx.fillStyle = '#C88E51'
        ctx.fillRect(-2.5, -2, 6, 32)
        ctx.fillStyle = '#C82560'
        ctx.fillRect(-2.5, -10, 5, 10)
        ctx.restore()
      } else {
        ctx.save()
        ctx.translate(-10, -46)
        ctx.rotate(swing)
        ctx.fillStyle = jersey
        ctx.fillRect(-3.5, -24, 7, 26)
        ctx.fillStyle = '#C82560'
        ctx.beginPath()
        ctx.arc(0, -26, 4.2, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      ctx.restore()
    }

    const draw = (now: number) => {
      t = now * 0.001
      const cycle = (now - cycleStart) / 4800 // 4.8s per live ball
      if (cycle >= 1) nextBall(now)
      crowdWaveBoost = Math.max(0, crowdWaveBoost - 0.015)

      // 1. WARM SUNLIT DAYLIGHT SKY (ZERO BLUE — cream, pale gold, soft apricot!)
      const horizonY = h * 0.52
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY)
      skyGrad.addColorStop(0, '#E9DFC9')
      skyGrad.addColorStop(0.55, '#F7EEDB')
      skyGrad.addColorStop(1, '#FBE6C9')
      ctx.fillStyle = skyGrad
      ctx.fillRect(0, 0, w, horizonY + 12)

      // Soft warm sun glow behind clouds
      const sunGrad = ctx.createRadialGradient(w * 0.72, h * 0.16, 10, w * 0.72, h * 0.16, Math.max(w, h) * 0.35)
      sunGrad.addColorStop(0, 'rgba(255, 248, 220, 0.92)')
      sunGrad.addColorStop(0.4, 'rgba(255, 232, 185, 0.35)')
      sunGrad.addColorStop(1, 'rgba(255, 232, 185, 0)')
      ctx.fillStyle = sunGrad
      ctx.fillRect(0, 0, w, horizonY)

      // Drifting low-poly clouds
      drawCloud(((w * 0.18 + t * 8) % (w + 220)) - 110, h * 0.14, 1.05)
      drawCloud(((w * 0.58 + t * 5) % (w + 220)) - 110, h * 0.22, 0.85)
      drawCloud(((w * 0.85 + t * 6.5) % (w + 220)) - 110, h * 0.11, 1.15)

      // Soaring birds
      ctx.strokeStyle = '#6E5F50'
      ctx.lineWidth = 1.6
      for (let i = 0; i < 4; i++) {
        const bx = ((w * (0.2 + i * 0.19) + t * 22) % (w + 80)) - 40
        const by = h * (0.14 + (i % 2) * 0.05) + Math.sin(t * 2 + i) * 5
        const flap = Math.sin(t * 7 + i * 1.6) * 4
        ctx.beginPath()
        ctx.moveTo(bx - 7, by + flap)
        ctx.quadraticCurveTo(bx - 3, by - 3, bx, by)
        ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by + flap)
        ctx.stroke()
      }

      // Giant Pink Cricket-Ball Hot-Air Balloon (matching uploaded screenshot!)
      drawBalloon(
        w * 0.21 + Math.sin(t * 0.35) * 14,
        h * 0.22 + Math.cos(t * 0.5) * 8,
        Math.min(54, Math.max(30, w * 0.038)),
        Math.sin(t * 0.45) * 0.06,
      )

      // Soft warm distant skyline silhouettes
      ctx.fillStyle = '#E0D1B8'
      for (let i = 0; i < 10; i++) {
        const bw = w * 0.065
        const bh = 55 + ((i * 37) % 65)
        ctx.fillRect(w * 0.22 + i * bw * 0.92, horizonY - bh, bw * 0.78, bh)
      }

      // Tall Floodlights left & right
      const flScale = Math.min(1.05, Math.max(0.62, w / 1280))
      drawFloodlight(w * 0.14, horizonY + 18, flScale)
      drawFloodlight(w * 0.79, horizonY + 18, flScale)

      // Pavilion + Clock Tower on right (like uploaded screenshot!)
      drawPavilion(w * 0.89, horizonY + 34, flScale * 0.88)

      // 2. MULTI-TIERED PACKED STADIUM STANDS & AUDIENCE
      const standTop = horizonY - 22
      const standH = h * 0.14
      const standGrad = ctx.createLinearGradient(0, standTop, 0, standTop + standH)
      standGrad.addColorStop(0, '#BFA98B')
      standGrad.addColorStop(1, '#8C785E')
      ctx.fillStyle = standGrad
      ctx.fillRect(0, standTop, w, standH)

      // Stand roof trim (warm terracotta)
      ctx.fillStyle = '#A84237'
      ctx.fillRect(0, standTop - 8, w * 0.34, 8)
      ctx.fillRect(w * 0.54, standTop - 8, w * 0.28, 8)

      // Bleacher horizontal rows
      ctx.strokeStyle = 'rgba(255,250,240,0.35)'
      ctx.lineWidth = 1.5
      for (let r = 0; r < 4; r++) {
        const ry = standTop + 14 + r * (standH / 4.2)
        ctx.beginPath()
        ctx.moveTo(0, ry)
        ctx.lineTo(w, ry)
        ctx.stroke()
      }

      // Animated cheering audience spectators (multiple tiers!)
      const cheerWave = crowdWaveBoost > 0.1 ? crowdWaveBoost * 5.5 : 0
      for (const sp of spectators) {
        const sx = sp.xFrac * w
        const baseY = standTop + 18 + sp.tier * (standH / 4.1)
        const bob = Math.abs(Math.sin(t * 2.8 + sp.phase)) * (1.8 + cheerWave)
        const sy = baseY - bob
        ctx.fillStyle = sp.color
        // Body
        ctx.fillRect(sx - 3.2 * sp.size, sy - 6 * sp.size, 6.4 * sp.size, 9 * sp.size)
        // Head
        ctx.fillStyle = '#E6B892'
        ctx.beginPath()
        ctx.arc(sx, sy - 8.8 * sp.size, 3.1 * sp.size, 0, Math.PI * 2)
        ctx.fill()
      }

      // Sunlit stadium trees framing outfield
      drawTree(w * 0.05, standTop + standH + 8, flScale * 0.85)
      drawTree(w * 0.32, standTop + standH + 6, flScale * 0.72)
      drawTree(w * 0.67, standTop + standH + 8, flScale * 0.78)

      // Boundary Rope
      const fieldTop = standTop + standH - 2
      ctx.fillStyle = '#FAF4E8'
      ctx.fillRect(0, fieldTop, w, 5)
      ctx.fillStyle = '#C82560'
      for (let bx = 0; bx < w; bx += 42) {
        ctx.fillRect(bx, fieldTop, 20, 5)
      }

      // 3. SUNLIT GOLDEN-GREEN OUTFIELD (warm olive/meadow green — ZERO blue!)
      const turfGrad = ctx.createLinearGradient(0, fieldTop + 5, 0, h)
      turfGrad.addColorStop(0, '#A5BC72')
      turfGrad.addColorStop(0.45, '#8FA95B')
      turfGrad.addColorStop(1, '#C5A978')
      ctx.fillStyle = turfGrad
      ctx.fillRect(0, fieldTop + 5, w, h - fieldTop)

      // Soft sunlit diagonal mowing stripes
      ctx.fillStyle = 'rgba(255, 248, 224, 0.14)'
      for (let i = 0; i < 8; i += 2) {
        ctx.fillRect((w / 8) * i, fieldTop + 5, w / 8, h - fieldTop)
      }

      // 4. SANDY 22-YARD CRICKET PITCH (perspective trapezoid!)
      const pitchTopY = fieldTop + 26
      const pitchBotY = h + 10
      const pGrad = ctx.createLinearGradient(0, pitchTopY, 0, pitchBotY)
      pGrad.addColorStop(0, '#D9BC8C')
      pGrad.addColorStop(1, '#C49E68')
      ctx.fillStyle = pGrad
      ctx.beginPath()
      ctx.moveTo(w * 0.44, pitchTopY)
      ctx.lineTo(w * 0.56, pitchTopY)
      ctx.lineTo(w * 0.72, pitchBotY)
      ctx.lineTo(w * 0.28, pitchBotY)
      ctx.closePath()
      ctx.fill()

      // White Crease Lines & Stumps
      ctx.strokeStyle = 'rgba(255,253,248,0.85)'
      ctx.lineWidth = 2.5
      const creaseTop = pitchTopY + 18
      const creaseBot = h * 0.86
      ctx.beginPath()
      ctx.moveTo(w * 0.445, creaseTop)
      ctx.lineTo(w * 0.555, creaseTop)
      ctx.moveTo(w * 0.34, creaseBot)
      ctx.lineTo(w * 0.66, creaseBot)
      ctx.stroke()

      // Far Stumps
      ctx.fillStyle = '#FFFDF7'
      for (let s = -1; s <= 1; s++) {
        ctx.fillRect(w * 0.5 + s * 5, pitchTopY - 12, 2.5, 16)
      }
      // Near Stumps (wobble on wicket!)
      const stumpTilt = outcome === 'WICKET' && cycle > 0.36 && cycle < 0.75 ? (cycle - 0.36) * 2.2 : 0
      for (let s = -1; s <= 1; s++) {
        ctx.save()
        ctx.translate(w * 0.5 + s * 10, creaseBot + 14)
        ctx.rotate(s === 1 ? stumpTilt : -stumpTilt * 0.5)
        ctx.fillStyle = '#FFFDF7'
        ctx.fillRect(-2, -32, 4, 32)
        ctx.restore()
      }

      // 5. LIVE ONGOING MATCH ANIMATION (Bowler -> Delivery -> Bat Swing -> Ball Flight -> Crowd Wave!)
      const pScale = Math.min(1.15, Math.max(0.7, w / 1180))
      const bowlerY = pitchTopY + 16 + Math.min(1, cycle / 0.28) * 14
      const bowlerSwing = cycle < 0.3 ? -Math.PI * 0.6 + cycle * 9.5 : 0.4
      const batterSwing = cycle > 0.28 && cycle < 0.48 ? -0.9 + (cycle - 0.28) * 8.2 : -0.35

      // Fielders around outfield
      drawPlayer(w * 0.22, fieldTop + 42, pScale * 0.62, '#E2B442', '#C82560', 0, false)
      drawPlayer(w * 0.74, fieldTop + 46, pScale * 0.62, '#E2B442', '#C82560', 0, false)
      // Umpire standing calmly near bowler's end
      drawPlayer(w * 0.43, pitchTopY + 26, pScale * 0.7, '#FFFDF7', '#1E1916', 0, false)
      // Active Bowler (far crease)
      drawPlayer(w * 0.52, bowlerY, pScale * 0.74, '#E2B442', '#C82560', bowlerSwing, false)
      // Active Batter (foreground left crease)
      drawPlayer(w * 0.17, h * 0.90, pScale * 1.48, '#C82560', '#1E1916', batterSwing, true)
      // Non-striker near right edge
      drawPlayer(w * 0.37, h * 0.76, pScale * 0.85, '#C82560', '#E2B442', 0, true)

      // Flying Pink Leather Match Ball & Arc Trail
      if (cycle < 0.34) {
        const u = cycle / 0.34
        const bx = w * (0.52 - u * 0.02)
        const by = bowlerY + (creaseBot - bowlerY) * u - Math.sin(u * Math.PI) * 16
        ctx.fillStyle = '#E84384'
        ctx.beginPath()
        ctx.arc(bx, by, 3.8 + u * 3.5, 0, Math.PI * 2)
        ctx.fill()
      } else if (outcome !== 'WICKET' && cycle < 0.86) {
        const u = (cycle - 0.34) / 0.52
        const dist = outcome === 'SIX' ? h * 0.46 : outcome === 'FOUR' ? h * 0.32 : h * 0.16
        const bx = w * 0.5 + Math.sin(shotAngle) * dist * 1.4 * u
        const by = creaseBot - dist * u - Math.sin(u * Math.PI) * (outcome === 'SIX' ? 95 : 28)
        ctx.strokeStyle = outcome === 'SIX' ? 'rgba(200,37,96,0.5)' : 'rgba(255,253,245,0.65)'
        ctx.lineWidth = outcome === 'SIX' ? 3 : 2
        ctx.beginPath()
        ctx.moveTo(w * 0.5, creaseBot)
        ctx.quadraticCurveTo(w * 0.5 + Math.sin(shotAngle) * dist * 0.65, creaseBot - dist * 0.5 - 60, bx, by)
        ctx.stroke()
        ctx.fillStyle = '#E84384'
        ctx.beginPath()
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2)
        ctx.fill()
        if (u > 0.15 && u < 0.35 && (outcome === 'FOUR' || outcome === 'SIX')) {
          crowdWaveBoost = 1
          bannerText = outcome === 'SIX' ? 'SIX!' : 'FOUR!'
          bannerAlpha = 0.85
        }
      } else if (outcome === 'WICKET' && cycle < 0.65) {
        crowdWaveBoost = 1
        bannerText = 'WICKET!'
        bannerAlpha = 0.85
      }

      // Subtle floating match callout
      if (bannerAlpha > 0.02) {
        ctx.save()
        ctx.globalAlpha = bannerAlpha
        ctx.font = '800 18px "Barlow Condensed", sans-serif'
        ctx.fillStyle = '#1E1916'
        ctx.fillText(bannerText, w * 0.5 + 24, fieldTop + 42)
        ctx.restore()
        bannerAlpha *= 0.96
      }

      // Very soft daylight ivory veil so foreground UI text always stays super crisp
      ctx.fillStyle = 'rgba(250, 246, 238, 0.18)'
      ctx.fillRect(0, 0, w, h)

      rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => {
      window.removeEventListener('resize', resize)
      window.cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 -z-10 h-full w-full pointer-events-none"
    />
  )
}
