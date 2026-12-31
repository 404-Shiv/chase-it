import { useEffect, useRef } from 'react'

interface CelebrationBurstProps {
  /** Change this number to trigger a fresh burst of confetti / cricket sparks */
  triggerKey: number
  intensity?: 'small' | 'big'
  className?: string
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  rot: number
  vr: number
  life: number
  maxLife: number
  shape: 'rect' | 'ball' | 'star'
}

// Strict palette + warm gold celebration accents (ZERO blue!)
const BURST_COLORS = ['#C82560', '#FF6BA2', '#1E1916', '#E5B24C', '#FAF6EE', '#E8833A']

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

    const count = intensity === 'big' ? 68 : 26
    const particles: Particle[] = []
    for (let i = 0; i < count; i++) {
      const originX = intensity === 'big' ? w * (0.2 + Math.random() * 0.6) : w * 0.5
      const originY = intensity === 'big' ? h * 0.36 : h * 0.55
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9
      const speed = (intensity === 'big' ? 3.2 : 2.2) + Math.random() * (intensity === 'big' ? 6.2 : 4.2)
      const r = Math.random()
      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (intensity === 'big' ? 1.8 : 0.8),
        size: (intensity === 'big' ? 5 : 4) + Math.random() * 5,
        color: BURST_COLORS[i % BURST_COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        life: 0,
        maxLife: (intensity === 'big' ? 68 : 42) + Math.random() * 24,
        shape: r < 0.22 ? 'ball' : r < 0.4 ? 'star' : 'rect',
      })
    }

    let rafId = 0
    const tick = () => {
      ctx.clearRect(0, 0, w, h)
      let alive = 0
      for (const p of particles) {
        p.life += 1
        if (p.life >= p.maxLife) continue
        alive += 1
        p.x += p.vx
        p.y += p.vy
        p.vy += 0.14
        p.vx *= 0.99
        p.rot += p.vr
        const alpha = Math.max(0, 1 - p.life / p.maxLife)

        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        if (p.shape === 'ball') {
          ctx.beginPath()
          ctx.arc(0, 0, p.size * 0.52, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#FFFFFF'
          ctx.lineWidth = 0.8
          ctx.beginPath()
          ctx.moveTo(-p.size * 0.35, 0)
          ctx.lineTo(p.size * 0.35, 0)
          ctx.stroke()
        } else if (p.shape === 'star') {
          ctx.fillRect(-p.size * 0.4, -p.size * 0.4, p.size * 0.8, p.size * 0.8)
        } else {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.28, p.size * 1.3, p.size * 0.56)
        }
        ctx.restore()
      }
      if (alive > 0) rafId = window.requestAnimationFrame(tick)
      else ctx.clearRect(0, 0, w, h)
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
