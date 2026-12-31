import { useEffect, useRef } from 'react'

interface CelebrationBurstProps {
  /** Change this number to trigger a fresh stadium broadcast impact burst */
  triggerKey: number
  intensity?: 'small' | 'big'
  className?: string
}

interface SparkStreak {
  x: number
  y: number
  vx: number
  vy: number
  len: number
  width: number
  color: string
  life: number
  maxLife: number
  drag: number
}

interface MotionLine {
  angle: number
  dist: number
  speed: number
  len: number
  width: number
  color: string
  life: number
  maxLife: number
}

// Strict zero-blue daylight broadcast VFX palette (crimson, gold, ivory, charcoal)
const SPARK_COLORS = ['#C82560', '#E5B24C', '#FAF6EE', '#FF6BA2', '#D9A13B']

/**
 * Serious stadium broadcast impact VFX:
 * - Sleek expanding radial shockwave rings
 * - Fast kinetic radial motion lines
 * - Crisp crimson/gold/ivory spark streaks (zero cartoon confetti or goofy shapes)
 */
export function CelebrationBurst({
  triggerKey,
  intensity = 'small',
  className = '',
}: CelebrationBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (triggerKey <= 0) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const w = Math.max(1, rect.width)
    const h = Math.max(1, rect.height)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const cx = w * 0.5
    const cy = intensity === 'big' ? h * 0.44 : h * 0.48
    const minDim = Math.min(w, h)

    const isBig = intensity === 'big'
    const sparkCount = isBig ? 48 : 22
    const lineCount = isBig ? 24 : 12
    const maxRingRadius = minDim * (isBig ? 0.68 : 0.42)
    const maxFrames = isBig ? 52 : 34

    const sparks: SparkStreak[] = []
    for (let i = 0; i < sparkCount; i++) {
      const ang = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.28
      const spd = (isBig ? 4.8 : 3.2) + Math.random() * (isBig ? 8.5 : 5.2)
      sparks.push({
        x: cx + Math.cos(ang) * (isBig ? 14 : 8),
        y: cy + Math.sin(ang) * (isBig ? 14 : 8),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        len: (isBig ? 14 : 10) + Math.random() * (isBig ? 18 : 10),
        width: isBig ? 1.8 + Math.random() * 1.4 : 1.4 + Math.random() * 0.9,
        color: SPARK_COLORS[i % SPARK_COLORS.length],
        life: 0,
        maxLife: (isBig ? 28 : 20) + Math.random() * (isBig ? 20 : 12),
        drag: 0.935 + Math.random() * 0.025,
      })
    }

    const lines: MotionLine[] = []
    for (let i = 0; i < lineCount; i++) {
      const ang = (Math.PI * 2 * i) / lineCount + (Math.random() - 0.5) * 0.14
      lines.push({
        angle: ang,
        dist: minDim * (0.06 + Math.random() * 0.08),
        speed: (isBig ? 7.2 : 5.0) + Math.random() * 4.5,
        len: (isBig ? 28 : 18) + Math.random() * (isBig ? 42 : 24),
        width: isBig ? 1.2 + Math.random() * 1.1 : 1.0 + Math.random() * 0.6,
        color: i % 3 === 0 ? '#C82560' : i % 3 === 1 ? '#E5B24C' : '#FAF6EE',
        life: 0,
        maxLife: (isBig ? 22 : 16) + Math.random() * 10,
      })
    }

    let frame = 0
    let rafId = 0

    const tick = () => {
      frame += 1
      ctx.clearRect(0, 0, w, h)

      // 1. Momentary broadcast exposure flash (very crisp, short)
      if (frame <= 8) {
        const flashAlpha = (1 - frame / 8) * (isBig ? 0.2 : 0.12)
        const flash = ctx.createRadialGradient(cx, cy, 4, cx, cy, maxRingRadius * 0.85)
        flash.addColorStop(0, `rgba(250, 246, 238, ${flashAlpha})`)
        flash.addColorStop(0.45, `rgba(200, 37, 96, ${flashAlpha * 0.55})`)
        flash.addColorStop(1, 'rgba(30, 25, 22, 0)')
        ctx.fillStyle = flash
        ctx.fillRect(0, 0, w, h)
      }

      // 2. Primary & secondary radial shockwave rings
      const tRing = Math.min(1, frame / (isBig ? 34 : 24))
      if (tRing < 1) {
        const easeOut = 1 - Math.pow(1 - tRing, 3)
        const r1 = 12 + easeOut * maxRingRadius
        const alpha1 = (1 - tRing) * (isBig ? 0.78 : 0.62)

        ctx.save()
        ctx.strokeStyle = '#C82560'
        ctx.globalAlpha = alpha1
        ctx.lineWidth = (isBig ? 5 : 3.2) * (1 - tRing * 0.7)
        ctx.beginPath()
        ctx.arc(cx, cy, r1, 0, Math.PI * 2)
        ctx.stroke()

        // Inner crisp gold hairline ring
        ctx.strokeStyle = '#E5B24C'
        ctx.globalAlpha = alpha1 * 0.75
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.arc(cx, cy, r1 * 0.86, 0, Math.PI * 2)
        ctx.stroke()

        // Outer ivory shock front
        if (isBig && frame > 3) {
          const t2 = Math.min(1, (frame - 3) / 36)
          const e2 = 1 - Math.pow(1 - t2, 2.8)
          ctx.strokeStyle = '#FAF6EE'
          ctx.globalAlpha = (1 - t2) * 0.48
          ctx.lineWidth = 2.0 * (1 - t2 * 0.5)
          ctx.beginPath()
          ctx.arc(cx, cy, 20 + e2 * maxRingRadius * 1.18, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }

      // 3. Fast radial kinetic motion lines
      let alive = tRing < 1
      ctx.save()
      ctx.lineCap = 'round'
      for (const ml of lines) {
        ml.life += 1
        if (ml.life >= ml.maxLife) continue
        alive = true
        ml.dist += ml.speed
        ml.speed *= 0.94
        const progress = ml.life / ml.maxLife
        const alpha = (1 - progress) * (isBig ? 0.68 : 0.5)
        const cos = Math.cos(ml.angle)
        const sin = Math.sin(ml.angle)
        const x1 = cx + cos * ml.dist
        const y1 = cy + sin * ml.dist
        const x2 = cx + cos * (ml.dist + ml.len * (1 - progress * 0.45))
        const y2 = cy + sin * (ml.dist + ml.len * (1 - progress * 0.45))

        ctx.globalAlpha = alpha
        ctx.strokeStyle = ml.color
        ctx.lineWidth = ml.width * (1 - progress * 0.5)
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
      }

      // 4. Tapered velocity spark streaks
      for (const sp of sparks) {
        sp.life += 1
        if (sp.life >= sp.maxLife) continue
        alive = true
        const prevX = sp.x
        const prevY = sp.y
        sp.x += sp.vx
        sp.y += sp.vy
        sp.vx *= sp.drag
        sp.vy *= sp.drag
        sp.vy += 0.06 // subtle stadium gravity arc

        const progress = sp.life / sp.maxLife
        const alpha = Math.max(0, 1 - progress * progress)
        const speedMag = Math.hypot(sp.vx, sp.vy) || 1
        const tailX = prevX - (sp.vx / speedMag) * sp.len * (1 - progress * 0.5)
        const tailY = prevY - (sp.vy / speedMag) * sp.len * (1 - progress * 0.5)

        const grad = ctx.createLinearGradient(tailX, tailY, sp.x, sp.y)
        grad.addColorStop(0, 'rgba(250, 246, 238, 0)')
        grad.addColorStop(1, sp.color)

        ctx.globalAlpha = alpha
        ctx.strokeStyle = grad
        ctx.lineWidth = sp.width * (1 - progress * 0.4)
        ctx.beginPath()
        ctx.moveTo(tailX, tailY)
        ctx.lineTo(sp.x, sp.y)
        ctx.stroke()

        // Crisp hot tip
        ctx.fillStyle = '#FAF6EE'
        ctx.globalAlpha = alpha * 0.85
        ctx.beginPath()
        ctx.arc(sp.x, sp.y, Math.max(0.7, sp.width * 0.42), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()

      if (alive && frame < maxFrames + 12) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, w, h)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [triggerKey, intensity])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  )
}
