import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Crosshair, Target, X } from 'lucide-react'
import type { MatchBallEvent } from '../data/types'

export interface WagonShot {
  angle: number // ground-plane radians (0 = +X leg/right, PI = -X off/left, -PI/2 = straight down ground toward bowler)
  dist: number // 0.15 .. 1.08 normalized to boundary
  runs: number
  isFour: boolean
  isSix: boolean
  isWicket: boolean
  pitchDepth: number // 0 (bowler) -> 1 (batter)
  pitchLine: number // -1 (off) -> +1 (leg)
  lengthLabel: 'SHORT' | 'GOOD' | 'FULL' | 'YORKER'
}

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
  /** Whether this is a 5-day Test match (subtle pitch wear & deeper clay hue) */
  isTest?: boolean
  /** Optional jersey color overrides */
  battingColor?: string
  bowlingColor?: string
  /** Optional reset key (e.g. match.id or innings index) to clear Wagon Wheel / Pitch Map */
  resetKey?: string
  /** Optional external className to control arena height/container sizing */
  className?: string
  /** Optional pinned bottom overlay (e.g. TV Broadcast Scorebug) */
  overlayBottom?: ReactNode
  /** Optional live crowd energy (0..100) driving wave/pulse feel */
  crowdEnergy?: number
  /** Optional live pressure (0..100) driving subtle crimson edge tension */
  pressure?: number
  /** Optional active batter & bowler emotional state tags */
  batterMood?: string
  bowlerMood?: string
  /** Optional instant emotion/reaction pulse from user buttons or milestones */
  emotionPulse?: { label: string; tone: 'hype' | 'tension' | 'wicket' | 'calm'; key: number } | null
  /** Optional active batting intent indicator */
  liveIntent?: string
  /** Optional interactive overlay (e.g., shot-timing bar) */
  overlayCenter?: ReactNode
}

type BallKind = 'DOT' | 'RUN' | 'FOUR' | 'SIX' | 'WICKET' | 'DECLARED'
type ShotType = 'COVER_DRIVE' | 'STRAIGHT_DRIVE' | 'PULL' | 'LOFTED_SIX' | 'BLOCK' | 'EDGE_MISS'
type LengthType = 'SHORT' | 'GOOD' | 'FULL' | 'YORKER'
type TimingLabel = 'EARLY' | 'GOOD' | 'PERFECT' | 'LATE'
type MapMode = 'OFF' | 'WAGON' | 'PITCH'

interface RibbonPoint {
  wx: number
  wy: number
  wz: number
  life: number
  color: string
}

interface DustPuff {
  wx: number
  wy: number
  wz: number
  vx: number
  vy: number
  vz: number
  r: number
  life: number
  maxLife: number
  color: string
}

interface SparkStreak {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
}

interface ActiveBallState {
  progress: number
  lastTick: number
  kind: BallKind
  shotType: ShotType
  lengthType: LengthType
  timing: TimingLabel
  speedKmh: number
  distanceM: number
  runs: number
  callout: string
  calloutSub: string
  isBowled: boolean
  isLbw: boolean
  shotAngle: number // radians in (wx, wz) plane from batter
  shotDist: number // world meters
  shotPeakY: number
  bounceWz: number
  bounceWx: number
  targetWx: number
  targetWz: number
  fielderIdx: number
  wkDiveDir: number // -1 left, 0 none, +1 right
  bannerAlpha: number
  crowdRipple: number
  shake: number
  hitstop: number
  hitstopTriggered: boolean
  contactSparkFired: boolean
  stumpDustFired: boolean
  camPanX: number
  camZoom: number
  ribbon: RibbonPoint[]
  dust: DustPuff[]
  sparks: SparkStreak[]
  battingLabel: string
  bowlingLabel: string
  battingColor: string
  bowlingColor: string
  pitchMarkers: Array<{ wx: number; wz: number; length: LengthType; alpha: number }>
  stumpSeed: number
}

// Strict zero-blue daylight palette
const LENGTH_COLORS: Record<LengthType, string> = {
  YORKER: '#C82560',
  FULL: '#E5B24C',
  GOOD: '#FAF6EE',
  SHORT: '#1E1916',
}

// Deterministic pseudo-random helper for repeatable per-ball physics
function seededRand(seed: number): () => number {
  let s = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) || 1
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function classifyShot(kind: BallKind, shotAngle: number, rng: () => number): ShotType {
  if (kind === 'WICKET') return 'EDGE_MISS'
  if (kind === 'SIX') return 'LOFTED_SIX'
  if (kind === 'DOT') return rng() < 0.62 ? 'BLOCK' : 'EDGE_MISS'
  // shotAngle: 0 = right (+X leg), PI = left (-X off), -PI/2 = straight toward bowler
  const cos = Math.cos(shotAngle)
  const sin = Math.sin(shotAngle)
  if (sin < -0.68 && Math.abs(cos) < 0.55) return 'STRAIGHT_DRIVE'
  if (cos < -0.25) return 'COVER_DRIVE'
  if (cos > 0.25) return 'PULL'
  return rng() < 0.5 ? 'COVER_DRIVE' : 'STRAIGHT_DRIVE'
}

// Pre-placed 7 ring/outfield fielders in world meters (batter at wz=21.2)
const FIELDER_BASE: Array<{ wx: number; wz: number }> = [
  { wx: -12, wz: 17 }, // cover
  { wx: -20, wz: 28 }, // backward point / third
  { wx: -9.5, wz: 4.5 }, // mid-off
  { wx: 9.5, wz: 4.5 }, // mid-on
  { wx: 15, wz: 18 }, // mid-wicket
  { wx: 22, wz: 31 }, // square leg / fine leg
  { wx: 0, wz: 44 }, // straight long boundary / deep
]

/**
 * 2.5-D Behind-the-Bowler TV Broadcast Camera Cricket Engine
 * - Perspective stadium bowl, tiered stands, warm sunlit sightscreen, mowed turf strips & 22-yd clay pitch
 * - Articulated human cricketer rigs (helmet visor, torso jersey, articulated arms & legs with ground shadows)
 * - Bowler run-up -> gather jump -> windmill release -> follow-through
 * - Batter stance tap -> foot trigger -> distinct Cover Drive / Straight Drive / Pull / Lofted Six / Block / Edge
 * - Wicketkeeper crouch & dive, Umpire FOUR / SIX / OUT! signals, chasing fielders
 * - Pitch bounce marker, Hawkeye seam ribbon, hitstop + camera shake, dynamic pan/zoom, flying stumps & bails
 * - Interactive mini Wagon Wheel / Pitch Map toggle in top-right corner
 * - Strictly zero-blue daylight palette, 60fps DPR-aware canvas, respects prefers-reduced-motion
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
  battingColor = '#C82560',
  bowlingColor = '#1E1916',
  resetKey,
  className = 'h-[245px] sm:h-[310px]',
  overlayBottom,
  crowdEnergy = 46,
  pressure = 34,
  batterMood,
  bowlerMood,
  emotionPulse,
  liveIntent,
  overlayCenter,
}: MatchArena2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hasOverlayBottomRef = useRef(Boolean(overlayBottom))
  hasOverlayBottomRef.current = Boolean(overlayBottom)
  const [mapMode, setMapMode] = useState<MapMode>('OFF')
  const [shotsVersion, setShotsVersion] = useState(0)
  const wagonShotsRef = useRef<WagonShot[]>([])
  const prevResetKeyRef = useRef<string | undefined>(resetKey)
  const prevTickRef = useRef<number>(-1)

  const animRef = useRef<ActiveBallState>({
    progress: 1,
    lastTick: -1,
    kind: 'DOT',
    shotType: 'BLOCK',
    lengthType: 'GOOD',
    timing: 'GOOD',
    speedKmh: 136,
    distanceM: 0,
    runs: 0,
    callout: '',
    calloutSub: '',
    isBowled: false,
    isLbw: false,
    shotAngle: -Math.PI * 0.65,
    shotDist: 10,
    shotPeakY: 2.5,
    bounceWz: 16.5,
    bounceWx: -0.25,
    targetWx: -10,
    targetWz: 8,
    fielderIdx: 0,
    wkDiveDir: 0,
    bannerAlpha: 0,
    crowdRipple: 0,
    shake: 0,
    hitstop: 0,
    hitstopTriggered: false,
    contactSparkFired: false,
    stumpDustFired: false,
    camPanX: 0,
    camZoom: 1,
    ribbon: [],
    dust: [],
    sparks: [],
    battingLabel: battingShort,
    bowlingLabel: bowlingShort,
    battingColor,
    bowlingColor,
    pitchMarkers: [],
    stumpSeed: 1,
  })

  // Reset accumulated wagon wheel / pitch map when match or innings changes
  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey
      wagonShotsRef.current = []
      animRef.current.pitchMarkers = []
      setShotsVersion((v) => v + 1)
    }
  }, [resetKey])

  // Trigger crowd ripple & subtle stadium shake when user taps emotion reaction buttons!
  useEffect(() => {
    if (!emotionPulse || emotionPulse.key <= 0) return
    const st = animRef.current
    st.crowdRipple = Math.max(st.crowdRipple, emotionPulse.tone === 'calm' ? 0.45 : 1.0)
    if (emotionPulse.tone === 'hype' || emotionPulse.tone === 'wicket') {
      st.shake = Math.max(st.shake, 0.25)
    }
  }, [emotionPulse])

  // Sync new ball event into simulation engine
  useEffect(() => {
    const st = animRef.current
    st.battingLabel = battingShort
    st.bowlingLabel = bowlingShort
    st.battingColor = battingColor
    st.bowlingColor = bowlingColor

    if (ballTick < prevTickRef.current) {
      wagonShotsRef.current = []
      st.pitchMarkers = []
      setShotsVersion((v) => v + 1)
    }
    prevTickRef.current = ballTick

    if (!event || ballTick === st.lastTick) return
    st.lastTick = ballTick

    const rng = seededRand(ballTick * 37 + event.over * 13 + event.ball * 7 + (event.runs + 1) * 19)
    st.progress = 0
    st.runs = event.runs
    st.ribbon = []
    st.sparks = []
    st.dust = []
    st.hitstop = 0
    st.hitstopTriggered = false
    st.contactSparkFired = false
    st.stumpDustFired = false
    st.stumpSeed = rng()

    const wType = (event.wicketType ?? '').toUpperCase()
    st.isBowled = event.isWicket && wType.includes('BOWLED')
    st.isLbw = event.isWicket && wType.includes('LBW')

    if (event.declared) st.kind = 'DECLARED'
    else if (event.isWicket) st.kind = 'WICKET'
    else if (event.isSix) st.kind = 'SIX'
    else if (event.isBoundary) st.kind = 'FOUR'
    else if (event.runs > 0) st.kind = 'RUN'
    else st.kind = 'DOT'

    // Delivery length & speed (realistic cricket distribution)
    const lr = rng()
    if (st.isBowled) st.lengthType = rng() < 0.55 ? 'YORKER' : 'FULL'
    else if (st.isLbw) st.lengthType = rng() < 0.5 ? 'FULL' : 'GOOD'
    else if (event.isSix) st.lengthType = lr < 0.45 ? 'FULL' : lr < 0.78 ? 'GOOD' : 'SHORT'
    else if (lr < 0.14) st.lengthType = 'YORKER'
    else if (lr < 0.42) st.lengthType = 'FULL'
    else if (lr < 0.76) st.lengthType = 'GOOD'
    else st.lengthType = 'SHORT'

    st.speedKmh = Math.round(
      isTest ? 124 + rng() * 20 : 128 + rng() * 19,
    )

    // Bounce coordinates on 22-yard clay pitch (bowler z=3, batter z=22.2)
    const bounceMap: Record<LengthType, [number, number]> = {
      YORKER: [19.4, 21.0],
      FULL: [16.5, 19.2],
      GOOD: [13.0, 16.3],
      SHORT: [8.8, 12.6],
    }
    const [bMin, bMax] = bounceMap[st.lengthType]
    st.bounceWz = bMin + rng() * (bMax - bMin)
    st.bounceWx = st.isBowled || st.isLbw ? (rng() - 0.5) * 0.45 : (rng() - 0.52) * 1.4

    // Keep last 12 pitch bounce markers fading subtly on the canvas pitch strip
    st.pitchMarkers.push({
      wx: st.bounceWx,
      wz: st.bounceWz,
      length: st.lengthType,
      alpha: 1,
    })
    if (st.pitchMarkers.length > 10) st.pitchMarkers.shift()

    // Shot direction in ground plane (batter faces bowler at -Z, off-side is -X, leg-side is +X)
    const angleRoll = rng()
    if (st.kind === 'WICKET') {
      st.shotAngle = rng() < 0.5 ? -Math.PI * 0.15 : -Math.PI * 0.85
      st.shotDist = st.isBowled ? 4 : 18
      st.shotPeakY = 2.1
    } else if (st.kind === 'SIX') {
      st.shotAngle = angleRoll < 0.4 ? -Math.PI * (0.28 + rng() * 0.44) : -Math.PI * (0.1 + rng() * 0.8)
      st.shotDist = 42 + rng() * 10
      st.shotPeakY = 12.5 + rng() * 4.5
      st.distanceM = Math.round(78 + rng() * 26)
    } else if (st.kind === 'FOUR') {
      st.shotAngle = -Math.PI * (0.08 + rng() * 0.84)
      st.shotDist = 37 + rng() * 5
      st.shotPeakY = 2.6 + rng() * 2.2
      st.distanceM = Math.round(64 + rng() * 10)
    } else if (st.kind === 'RUN') {
      st.shotAngle = -Math.PI * (0.05 + rng() * 0.9)
      st.shotDist = 14 + rng() * 16
      st.shotPeakY = 1.6 + rng() * 1.8
      st.distanceM = Math.round(22 + rng() * 32)
    } else {
      st.shotAngle = -Math.PI * (0.25 + rng() * 0.5)
      st.shotDist = 5 + rng() * 6
      st.shotPeakY = 0.7 + rng() * 0.8
      st.distanceM = 0
    }

    st.targetWx = Math.cos(st.shotAngle) * st.shotDist
    st.targetWz = 20.6 + Math.sin(st.shotAngle) * st.shotDist * 0.72
    st.shotType = classifyShot(st.kind, st.shotAngle, rng)

    // Pick closest fielder to intercept shot
    let bestIdx = 0
    let bestD = Infinity
    FIELDER_BASE.forEach((f, idx) => {
      const d = Math.hypot(f.wx - st.targetWx, f.wz - st.targetWz)
      if (d < bestD) {
        bestD = d
        bestIdx = idx
      }
    })
    st.fielderIdx = bestIdx

    // Wicketkeeper dive direction on wickets / edges
    st.wkDiveDir =
      st.kind === 'WICKET' && !st.isBowled && !st.isLbw
        ? st.bounceWx < 0
          ? -1
          : 1
        : st.shotType === 'EDGE_MISS'
          ? st.bounceWx < 0
            ? -0.45
            : 0.45
          : 0

    // Simulated Shot Timing & Broadcast Callout
    if (st.kind === 'DECLARED') {
      st.timing = 'GOOD'
      st.callout = 'DECLARED'
      st.calloutSub = 'INNINGS CLOSED'
      st.bannerAlpha = 1.2
      st.crowdRipple = 0.8
    } else if (st.kind === 'WICKET') {
      st.timing = rng() < 0.55 ? 'LATE' : 'EARLY'
      st.callout = st.isBowled ? 'BOWLED' : st.isLbw ? 'LBW OUT' : 'WICKET'
      st.calloutSub = `${st.speedKmh} km/h`
      st.bannerAlpha = 1.4
      st.crowdRipple = 1.25
      st.shake = 1.0
    } else if (st.kind === 'SIX') {
      st.timing = 'PERFECT'
      st.callout = 'SIX'
      st.calloutSub = `${st.distanceM}m · ${st.speedKmh} km/h`
      st.bannerAlpha = 1.4
      st.crowdRipple = 1.35
      st.shake = 0.92
    } else if (st.kind === 'FOUR') {
      st.timing = rng() < 0.65 ? 'PERFECT' : 'GOOD'
      st.callout = 'FOUR'
      st.calloutSub = `${st.distanceM}m · ${st.speedKmh} km/h`
      st.bannerAlpha = 1.2
      st.crowdRipple = 1.0
      st.shake = 0.4
    } else if (st.kind === 'RUN') {
      st.timing = rng() < 0.55 ? 'GOOD' : 'EARLY'
      st.callout = event.runs === 1 ? '1 RUN' : `${event.runs} RUNS`
      st.calloutSub = `${st.speedKmh} km/h`
      st.bannerAlpha = 0.85
    } else {
      st.timing = rng() < 0.5 ? 'GOOD' : 'LATE'
      st.callout = st.shotType === 'EDGE_MISS' ? 'BEATEN' : 'DOT'
      st.calloutSub = `${st.speedKmh} km/h`
      st.bannerAlpha = 0.62
    }

    // Record into accumulated Wagon Wheel / Pitch Map
    const normDepth = Math.max(0, Math.min(1, (st.bounceWz - 8.2) / 13.2))
    const normLine = Math.max(-1, Math.min(1, st.bounceWx / 1.15))
    wagonShotsRef.current.push({
      angle: st.shotAngle,
      dist: st.kind === 'SIX' ? 1.04 : st.kind === 'FOUR' ? 0.94 : st.kind === 'RUN' ? 0.36 + (event.runs / 3) * 0.4 : 0.18,
      runs: event.runs,
      isFour: st.kind === 'FOUR',
      isSix: st.kind === 'SIX',
      isWicket: st.kind === 'WICKET',
      pitchDepth: normDepth,
      pitchLine: normLine,
      lengthLabel: st.lengthType,
    })
    if (wagonShotsRef.current.length > 60) wagonShotsRef.current.shift()
    setShotsVersion((v) => v + 1)
  }, [event, ballTick, battingShort, bowlingShort, battingColor, bowlingColor, isTest])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let rafId = 0
    let lastNow = performance.now()
    let ambient = 0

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

    const drawFrame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastNow) / 1000)
      lastNow = now
      ambient += rawDt

      const { w, h } = resize()
      const st = animRef.current

      // Hitstop freeze right on SIX contact or Bowled stump shatter!
      let dt = rawDt
      if (st.hitstop > 0 && !reducedMotion && !paused) {
        st.hitstop = Math.max(0, st.hitstop - rawDt)
        dt = 0
      }

      const speedMult = speed === 4 ? 0.92 : speed === 8 ? 1.55 : 2.55
      const runUpEnd = 0.24
      const releaseP = 0.28
      const contactP = 0.56

      if (!paused && !reducedMotion) {
        st.progress = Math.min(1, st.progress + dt * speedMult * 0.78)
        st.crowdRipple = Math.max(0, st.crowdRipple - rawDt * 1.15)
        st.shake = Math.max(0, st.shake - rawDt * 2.8)
        st.bannerAlpha = Math.max(0, st.bannerAlpha - rawDt * 0.72)

        for (let i = st.pitchMarkers.length - 1; i >= 0; i--) {
          if (i < st.pitchMarkers.length - 1) {
            st.pitchMarkers[i].alpha = Math.max(0.18, st.pitchMarkers[i].alpha - rawDt * 0.08)
          }
        }
      }

      const p = st.progress
      const shotU = p <= contactP ? 0 : Math.min(1, (p - contactP) / (1 - contactP))

      // Trigger brief crisp hitstop on BIG contact moments
      if (!reducedMotion && !st.hitstopTriggered && p >= contactP && (st.kind === 'SIX' || st.kind === 'WICKET')) {
        st.hitstopTriggered = true
        st.hitstop = st.kind === 'SIX' ? 0.065 : 0.08
      }

      // Compute Ball Position in 3D World Space (wx, wy, wz)
      let ballWx = 0.48
      let ballWy = 1.95
      let ballWz = 1.0
      let hasBounced = false

      if (p < runUpEnd) {
        // Ball in bowler's right hand during run-up
        const ru = p / runUpEnd
        const bWz = -2.2 + ru * 3.8
        ballWx = 0.56
        ballWy = 1.3 + Math.sin(ru * Math.PI * 5) * 0.14
        ballWz = bWz
      } else if (p < releaseP) {
        // Gather jump & windmill overhead arc
        const gu = (p - runUpEnd) / (releaseP - runUpEnd)
        ballWx = 0.62 - gu * 0.14
        ballWy = 1.5 + Math.sin(gu * Math.PI * 0.85) * 1.15
        ballWz = 1.6 + gu * 1.0
      } else if (p < contactP) {
        // Delivery flight with realistic pitch bounce!
        const du = (p - releaseP) / (contactP - releaseP)
        const bounceU = (st.bounceWz - 2.6) / (20.8 - 2.6)
        if (du <= bounceU) {
          const u1 = Math.max(0, du / Math.max(0.05, bounceU))
          ballWx = 0.48 + (st.bounceWx - 0.48) * u1
          ballWz = 2.6 + (st.bounceWz - 2.6) * u1
          ballWy = 2.25 * (1 - u1) * (1 - u1 * 0.15)
        } else {
          hasBounced = true
          const u2 = (du - bounceU) / Math.max(0.05, 1 - bounceU)
          const endWx = st.isBowled ? (st.stumpSeed - 0.5) * 0.25 : st.bounceWx * 0.72
          const endWz = st.isBowled ? 22.1 : 20.8
          const targetWy = st.isBowled ? 0.58 : st.lengthType === 'SHORT' ? 1.45 : st.lengthType === 'YORKER' ? 0.28 : 0.78
          ballWx = st.bounceWx + (endWx - st.bounceWx) * u2
          ballWz = st.bounceWz + (endWz - st.bounceWz) * u2
          ballWy = Math.sin(u2 * Math.PI * 0.62) * targetWy + u2 * targetWy * 0.22
        }
      } else if (st.kind === 'WICKET') {
        hasBounced = true
        ballWx = st.isBowled
          ? (st.stumpSeed - 0.5) * 0.35 + (st.stumpSeed - 0.5) * shotU * 3.8
          : st.bounceWx * 0.72 + st.wkDiveDir * shotU * 2.2
        ballWz = 22.2 + shotU * (st.isBowled ? 4.8 : 4.2)
        ballWy = Math.max(0.15, 0.72 * (1 - shotU * 0.85) + Math.sin(shotU * Math.PI) * 0.75)
      } else {
        hasBounced = true
        const ease = 1 - Math.pow(1 - shotU, 1.9)
        ballWx = st.targetWx * ease
        ballWz = 20.8 + (st.targetWz - 20.8) * ease
        if (st.kind === 'SIX') {
          ballWy = 0.8 + Math.sin(shotU * Math.PI) * st.shotPeakY
        } else if (st.kind === 'FOUR') {
          // Skimming one-bounce boundary drive
          const bWave = Math.abs(Math.sin(shotU * Math.PI * 2.1))
          ballWy = 0.14 + bWave * st.shotPeakY * (1 - shotU * 0.55)
        } else if (st.kind === 'RUN') {
          ballWy = 0.12 + Math.abs(Math.sin(shotU * Math.PI * 1.6)) * st.shotPeakY * (1 - shotU * 0.7)
        } else {
          ballWy = 0.1 + Math.max(0, Math.sin(shotU * Math.PI)) * 0.55 * (1 - shotU)
        }
      }

      // Dynamic Broadcast Camera Pan & Subtle Zoom
      const desiredPan =
        p > contactP && (st.kind === 'SIX' || st.kind === 'FOUR' || st.kind === 'RUN')
          ? Math.max(-5.8, Math.min(5.8, ballWx * 0.2))
          : 0
      const desiredZoom =
        p > contactP && st.kind === 'SIX'
          ? 1.11
          : p > contactP && st.kind === 'FOUR'
            ? 1.06
            : p > contactP && st.kind === 'WICKET'
              ? 1.12
              : p > releaseP && p <= contactP
                ? 1.03
                : 1.0

      if (!reducedMotion && !paused) {
        st.camPanX += (desiredPan - st.camPanX) * Math.min(1, rawDt * 4.5)
        st.camZoom += (desiredZoom - st.camZoom) * Math.min(1, rawDt * 3.8)
      }

      const horizonY = h * 0.225
      const camX = st.camPanX
      const camY = 10.6
      const camZ = -18.5
      const focal = h * 0.87 * st.camZoom

      const project = (wx: number, wy: number, wz: number) => {
        const dz = Math.max(2.2, wz - camZ)
        const scale = focal / dz
        return {
          x: w * 0.5 + (wx - camX) * scale,
          y: horizonY + (camY - wy) * scale,
          scale,
        }
      }

      // Append to Hawkeye glowing seam ribbon
      if (p >= releaseP && !paused && !reducedMotion) {
        st.ribbon.push({
          wx: ballWx,
          wy: ballWy,
          wz: ballWz,
          life: 1,
          color:
            p < contactP
              ? '#FAF6EE'
              : st.kind === 'SIX'
                ? '#C82560'
                : st.kind === 'FOUR'
                  ? '#E5B24C'
                  : st.kind === 'WICKET'
                    ? '#C82560'
                    : '#FAF6EE',
        })
        if (st.ribbon.length > 26) st.ribbon.shift()
      }
      if (!paused) {
        for (let i = st.ribbon.length - 1; i >= 0; i--) {
          st.ribbon[i].life -= rawDt * 2.2
          if (st.ribbon[i].life <= 0) st.ribbon.splice(i, 1)
        }
      }

      ctx.save()
      // Crisp Camera Shake on SIX / WICKET / FOUR
      if (st.shake > 0.02 && !reducedMotion) {
        const amp = st.shake * 7.5
        ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp * 0.7)
      }

      // ============================================================
      // 1. WARM DAYLIGHT SKY & TIERED STADIUM BOWL (ZERO BLUE!)
      // ============================================================
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 18)
      sky.addColorStop(0, '#F6ECD8')
      sky.addColorStop(0.55, '#EFE0C3')
      sky.addColorStop(1, '#DFC8A2')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, w, horizonY + 26)

      // Subtle warm sun haze behind far sightscreen
      const sun = ctx.createRadialGradient(w * 0.5, horizonY * 0.45, 8, w * 0.5, horizonY * 0.45, w * 0.42)
      sun.addColorStop(0, 'rgba(255, 250, 232, 0.72)')
      sun.addColorStop(1, 'rgba(255, 246, 224, 0)')
      ctx.fillStyle = sun
      ctx.fillRect(0, 0, w, horizonY + 20)

      // Distant floodlight towers (muted warm bronze-charcoal pylons)
      const drawTower = (tx: number, th: number, flip: number) => {
        ctx.save()
        ctx.strokeStyle = 'rgba(72, 60, 48, 0.58)'
        ctx.lineWidth = 2.2
        ctx.beginPath()
        ctx.moveTo(tx, horizonY - 2)
        ctx.lineTo(tx + flip * 5, horizonY - th)
        ctx.stroke()
        // Light bank head
        ctx.fillStyle = '#3C332B'
        ctx.fillRect(tx + flip * 5 - 11, horizonY - th - 9, 22, 9)
        ctx.fillStyle = '#FFF9E6'
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillRect(tx + flip * 5 - 9 + c * 5, horizonY - th - 7 + r * 3.5, 3, 2)
          }
        }
        ctx.restore()
      }
      drawTower(w * 0.14 - camX * 1.4, horizonY * 0.85, 1)
      drawTower(w * 0.86 - camX * 1.4, horizonY * 0.85, -1)

      // Tiered Grandstand Bowl (upper canopy fascia + seated crowd tiers)
      const bowlTop = horizonY * 0.42
      const bowlPath = () => {
        ctx.beginPath()
        ctx.moveTo(0, bowlTop + 14)
        ctx.quadraticCurveTo(w * 0.5, bowlTop - 6, w, bowlTop + 14)
        ctx.lineTo(w, horizonY + 20)
        ctx.lineTo(0, horizonY + 20)
        ctx.closePath()
      }
      ctx.save()
      bowlPath()
      ctx.clip()

      // Concrete upper deck & warm ivory canopy fascia
      const deckGrad = ctx.createLinearGradient(0, bowlTop, 0, horizonY + 18)
      deckGrad.addColorStop(0, '#5C5045')
      deckGrad.addColorStop(0.28, '#3B322B')
      deckGrad.addColorStop(0.65, '#2A231E')
      deckGrad.addColorStop(1, '#1E1916')
      ctx.fillStyle = deckGrad
      ctx.fillRect(0, bowlTop - 10, w, horizonY - bowlTop + 34)

      // Roof canopy trim (warm sunlit ivory edge)
      ctx.strokeStyle = '#FAF6EE'
      ctx.lineWidth = 3.2
      ctx.beginPath()
      ctx.moveTo(0, bowlTop + 16)
      ctx.quadraticCurveTo(w * 0.5, bowlTop - 4, w, bowlTop + 16)
      ctx.stroke()

      // Tier balcony divider line
      ctx.strokeStyle = 'rgba(250, 246, 238, 0.25)'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(0, horizonY * 0.72)
      ctx.quadraticCurveTo(w * 0.5, horizonY * 0.64, w, horizonY * 0.72)
      ctx.stroke()

      // Subtle crowd texture across two tiers (ripples on SIX/FOUR/WICKET)
      const crowdCols = Math.max(48, Math.round(w / 7))
      for (let i = 0; i < crowdCols; i++) {
        const u = i / crowdCols
        const cxCrowd = u * w
        const wave =
          st.crowdRipple > 0.04
            ? Math.sin(ambient * 18 + i * 0.7) * st.crowdRipple * 2.5
            : Math.sin(ambient * 1.6 + i * 1.1) * 0.4
        const palette =
          i % 7 === 0 ? '#C82560' : i % 5 === 0 ? '#E5B24C' : i % 3 === 0 ? '#FAF6EE' : '#7A6B5C'
        ctx.fillStyle = palette
        ctx.globalAlpha = i % 7 === 0 ? 0.85 : 0.48
        ctx.fillRect(cxCrowd, horizonY * 0.76 + wave - (i % 3) * 2.4, 3.2, 3.2)
        ctx.fillRect(cxCrowd + 2, horizonY * 0.56 + wave * 0.7 - (i % 2) * 3, 2.8, 2.6)
      }
      ctx.globalAlpha = 1

      // LED Sponsor Ribbon Board along the base of the bowl
      const boardY = horizonY * 0.96
      ctx.fillStyle = '#1E1916'
      ctx.fillRect(0, boardY, w, 12)
      const segW = 54
      const segOffset = Math.round((camX * 2) % segW)
      for (let sx = -segW; sx < w + segW; sx += segW) {
        const isAccent = Math.floor((sx + segW) / segW) % 3 === 0
        ctx.fillStyle = isAccent ? '#C82560' : '#E5B24C'
        ctx.fillRect(sx - segOffset + 6, boardY + 3.5, isAccent ? 28 : 14, 4.5)
        ctx.fillStyle = 'rgba(250, 246, 238, 0.72)'
        ctx.fillRect(sx - segOffset + (isAccent ? 38 : 24), boardY + 4.5, 10, 2.5)
      }
      ctx.restore()

      // ============================================================
      // 2. PERSPECTIVE OUTFIELD, MOWED STRIPS, BOUNDARY ROPE & 30-YD CIRCLE
      // ============================================================
      const grassGrad = ctx.createLinearGradient(0, horizonY + 8, 0, h)
      grassGrad.addColorStop(0, '#6F8942')
      grassGrad.addColorStop(0.24, '#83A04F')
      grassGrad.addColorStop(0.62, '#96B25E')
      grassGrad.addColorStop(1, '#799447')
      ctx.fillStyle = grassGrad
      ctx.fillRect(0, horizonY + 8, w, h - horizonY)

      // Alternating perspective mowed grass bands (along pitch direction)
      ctx.save()
      for (let i = -9; i <= 9; i += 2) {
        const x1 = i * 4.4
        const x2 = (i + 1) * 4.4
        const p1 = project(x1, 0, 74)
        const p2 = project(x2, 0, 74)
        const p3 = project(x2, 0, -4)
        const p4 = project(x1, 0, -4)
        ctx.fillStyle = 'rgba(250, 246, 230, 0.085)'
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y)
        ctx.lineTo(p2.x, p2.y)
        ctx.lineTo(p3.x, p3.y)
        ctx.lineTo(p4.x, p4.y)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()

      // Helper: draw perspective ellipse on ground plane (wx, wz)
      const drawGroundEllipse = (cxW: number, czW: number, rxW: number, rzW: number) => {
        ctx.beginPath()
        const steps = 64
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2
          const pt = project(cxW + Math.cos(a) * rxW, 0, czW + Math.sin(a) * rzW)
          if (i === 0) ctx.moveTo(pt.x, pt.y)
          else ctx.lineTo(pt.x, pt.y)
        }
        ctx.closePath()
      }

      // Outer turf fringe shadow around boundary
      ctx.save()
      drawGroundEllipse(0, 24, 46, 48)
      ctx.strokeStyle = 'rgba(30, 25, 22, 0.16)'
      ctx.lineWidth = 6
      ctx.stroke()

      // Boundary Rope (flashes crimson on FOUR/SIX!)
      drawGroundEllipse(0, 24, 44.5, 46.5)
      ctx.strokeStyle = st.crowdRipple > 0.25 && (st.kind === 'FOUR' || st.kind === 'SIX') ? '#FF6BA2' : '#FAF6EE'
      ctx.lineWidth = st.crowdRipple > 0.25 ? 4 : 2.6
      ctx.stroke()

      // 30-yard inner fielding dashed circle
      drawGroundEllipse(0, 19.5, 23, 25)
      ctx.strokeStyle = 'rgba(250, 246, 238, 0.58)'
      ctx.lineWidth = 1.6
      ctx.setLineDash([7, 6])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()

      // Crisp Warm Ivory Sightscreen directly behind batter's end
      const ssL = project(-8.2, 0, 56)
      const ssR = project(8.2, 0, 56)
      const ssTop = project(0, 8.8, 56)
      const ssW = ssR.x - ssL.x
      const ssH = ssL.y - ssTop.y
      ctx.save()
      ctx.fillStyle = '#1E1916'
      ctx.fillRect(ssL.x - 2, ssTop.y - 2, ssW + 4, ssH + 4)
      ctx.fillStyle = '#FAF6EE'
      ctx.fillRect(ssL.x, ssTop.y, ssW, ssH)
      ctx.strokeStyle = 'rgba(30, 25, 22, 0.12)'
      ctx.lineWidth = 1
      for (let i = 1; i < 6; i++) {
        const lx = ssL.x + (ssW * i) / 6
        ctx.beginPath()
        ctx.moveTo(lx, ssTop.y)
        ctx.lineTo(lx, ssL.y)
        ctx.stroke()
      }
      ctx.restore()

      // ============================================================
      // 3. 22-YARD CLAY PITCH STRIP (WIDENING TOWARD FOREGROUND) & CREASES
      // ============================================================
      const pitchHalfW = 2.05
      const pitchFarL = project(-pitchHalfW, 0, 24.4)
      const pitchFarR = project(pitchHalfW, 0, 24.4)
      const pitchNearR = project(pitchHalfW, 0, -0.5)
      const pitchNearL = project(-pitchHalfW, 0, -0.5)

      ctx.save()
      // Subtle pitch border shadow
      ctx.beginPath()
      ctx.moveTo(pitchFarL.x, pitchFarL.y)
      ctx.lineTo(pitchFarR.x, pitchFarR.y)
      ctx.lineTo(pitchNearR.x, pitchNearR.y)
      ctx.lineTo(pitchNearL.x, pitchNearL.y)
      ctx.closePath()
      const clay = ctx.createLinearGradient(0, pitchFarL.y, 0, pitchNearL.y)
      if (isTest) {
        clay.addColorStop(0, '#CAA36B')
        clay.addColorStop(0.55, '#D7B581')
        clay.addColorStop(1, '#C9A168')
      } else {
        clay.addColorStop(0, '#D4B788')
        clay.addColorStop(0.55, '#E4CA9E')
        clay.addColorStop(1, '#D5B582')
      }
      ctx.fillStyle = clay
      ctx.fill()
      ctx.strokeStyle = 'rgba(110, 88, 56, 0.28)'
      ctx.lineWidth = 1.2
      ctx.stroke()

      // Rough foothole patches on a Test pitch (authentic cricket detail!)
      if (isTest) {
        ctx.fillStyle = 'rgba(98, 76, 48, 0.22)'
        const r1 = project(-1.05, 0, 17.5)
        const r2 = project(1.1, 0, 18.2)
        ctx.beginPath()
        ctx.ellipse(r1.x, r1.y, r1.scale * 0.52, r1.scale * 0.16, 0, 0, Math.PI * 2)
        ctx.ellipse(r2.x, r2.y, r2.scale * 0.45, r2.scale * 0.14, 0, 0, Math.PI * 2)
        ctx.fill()
      }

      // Painted Popping, Bowling & Return Creases (both ends)
      const drawCreaseSet = (stumpZ: number, popZ: number) => {
        const pL = project(-pitchHalfW * 0.92, 0, popZ)
        const pR = project(pitchHalfW * 0.92, 0, popZ)
        const sL = project(-pitchHalfW * 0.72, 0, stumpZ)
        const sR = project(pitchHalfW * 0.72, 0, stumpZ)
        const rBL = project(-pitchHalfW * 0.72, 0, stumpZ + (stumpZ > 10 ? 1.5 : -1.5))
        const rBR = project(pitchHalfW * 0.72, 0, stumpZ + (stumpZ > 10 ? 1.5 : -1.5))

        ctx.strokeStyle = 'rgba(255, 253, 247, 0.92)'
        ctx.lineWidth = Math.max(1.4, pL.scale * 0.085)
        ctx.beginPath()
        // Popping crease
        ctx.moveTo(pL.x, pL.y)
        ctx.lineTo(pR.x, pR.y)
        // Bowling crease
        ctx.moveTo(sL.x, sL.y)
        ctx.lineTo(sR.x, sR.y)
        // Return creases
        ctx.moveTo(pL.x * 0.85 + sL.x * 0.15, pL.y)
        ctx.lineTo(rBL.x, rBL.y)
        ctx.moveTo(pR.x * 0.85 + sR.x * 0.15, pR.y)
        ctx.lineTo(rBR.x, rBR.y)
        ctx.stroke()
      }
      drawCreaseSet(22.2, 20.6) // batter end
      drawCreaseSet(2.8, 4.3) // bowler end
      ctx.restore()

      // Pitch Bounce Dot Markers (color-coded by length: SHORT / GOOD / FULL / YORKER)
      st.pitchMarkers.forEach((m, idx) => {
        const isLatest = idx === st.pitchMarkers.length - 1
        if (isLatest && p < releaseP + 0.05) return
        const pt = project(m.wx, 0.02, m.wz)
        const col = LENGTH_COLORS[m.length]
        ctx.save()
        ctx.globalAlpha = isLatest ? 0.92 : m.alpha * 0.48
        if (isLatest) {
          ctx.strokeStyle = col
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.ellipse(pt.x, pt.y, pt.scale * 0.62, pt.scale * 0.25, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.ellipse(pt.x, pt.y, pt.scale * (isLatest ? 0.34 : 0.22), pt.scale * (isLatest ? 0.14 : 0.09), 0, 0, Math.PI * 2)
        ctx.fill()
        if (m.length === 'GOOD') {
          ctx.strokeStyle = '#1E1916'
          ctx.lineWidth = 1
          ctx.stroke()
        }
        ctx.restore()
      })

      // ============================================================
      // 4. STUMPS & FLYING BAILS PHYSICS (WITH CLAY DUST ON BOWLED)
      // ============================================================
      const drawStumpSet = (wz: number, knocked: boolean, uKnock: number) => {
        const stumpOffsets = [-0.26, 0, 0.26]
        const baseColor = isTest ? '#F7F1E1' : '#FFFDF7'
        for (let i = 0; i < 3; i++) {
          const sx = stumpOffsets[i]
          const base = project(sx, 0, wz)
          const topH = 0.88 * base.scale * 1.4
          ctx.save()
          ctx.translate(base.x, base.y)
          if (knocked && uKnock > 0) {
            const kick = i === 1 ? -1 : i === 0 ? -0.6 : 0.85
            ctx.translate(kick * uKnock * base.scale * 1.4, -Math.sin(Math.min(1, uKnock * 1.6) * Math.PI) * base.scale * 0.9 + uKnock * base.scale * 0.5)
            ctx.rotate(kick * uKnock * 1.45 + (i - 1) * uKnock * 0.65)
          }
          ctx.fillStyle = 'rgba(30, 25, 22, 0.24)'
          ctx.fillRect(-1.5, -1, 3, 2)
          ctx.fillStyle = baseColor
          ctx.fillRect(-Math.max(1.2, base.scale * 0.055), -topH, Math.max(2.4, base.scale * 0.11), topH)
          ctx.strokeStyle = '#C8B28E'
          ctx.lineWidth = 0.6
          ctx.strokeRect(-Math.max(1.2, base.scale * 0.055), -topH, Math.max(2.4, base.scale * 0.11), topH)
          ctx.restore()
        }
        // Bails (normal or flying upward & tumbling!)
        const bTop = project(0, 0.88 * 1.4, wz)
        if (!knocked || uKnock <= 0) {
          ctx.fillStyle = '#C82560'
          ctx.fillRect(bTop.x - bTop.scale * 0.28, bTop.y - 1.5, bTop.scale * 0.56, Math.max(1.8, bTop.scale * 0.07))
        } else {
          for (let b = 0; b < 2; b++) {
            const dir = b === 0 ? -1 : 1
            const bx = bTop.x + dir * uKnock * bTop.scale * (1.8 + b * 0.5)
            const by = bTop.y - Math.sin(Math.min(1, uKnock * 1.3) * Math.PI) * bTop.scale * (2.6 + b * 0.55) + uKnock * bTop.scale * 0.7
            ctx.save()
            ctx.translate(bx, by)
            ctx.rotate(dir * uKnock * 7.5)
            ctx.fillStyle = '#C82560'
            ctx.fillRect(-bTop.scale * 0.2, -1.5, bTop.scale * 0.4, Math.max(2, bTop.scale * 0.08))
            ctx.restore()
          }
        }
      }

      const bowledHitU = st.isBowled && p >= contactP ? Math.min(1, (p - contactP) / 0.38) : 0
      drawStumpSet(22.2, st.isBowled && p >= contactP, bowledHitU)

      // Spawn warm clay dust puff once on Bowled!
      if (st.isBowled && p >= contactP && !st.stumpDustFired) {
        st.stumpDustFired = true
        for (let k = 0; k < 14; k++) {
          st.dust.push({
            wx: (Math.random() - 0.5) * 0.65,
            wy: 0.12 + Math.random() * 0.35,
            wz: 22.15 + Math.random() * 0.35,
            vx: (Math.random() - 0.5) * 2.2,
            vy: 0.9 + Math.random() * 1.8,
            vz: (Math.random() - 0.2) * 1.4,
            r: 0.22 + Math.random() * 0.36,
            life: 1,
            maxLife: 1,
            color: k % 2 === 0 ? '#DEC395' : '#FAF6EE',
          })
        }
      }

      // ============================================================
      // 5. ARTICULATED HUMAN CRICKETER RIG HELPER
      // ============================================================
      const drawArticulatedPlayer = (opts: {
        wx: number
        wz: number
        wy?: number
        jersey: string
        trouser?: string
        helmet?: string
        isHelmet?: boolean
        isPads?: boolean
        isUmpire?: boolean
        facingFront: boolean
        scaleBoost?: number
        pose?:
          | 'STANCE'
          | 'RUN'
          | 'GATHER'
          | 'RELEASE'
          | 'CROUCH'
          | 'DIVE'
          | 'COVER_DRIVE'
          | 'STRAIGHT_DRIVE'
          | 'PULL'
          | 'LOFTED_SIX'
          | 'BLOCK'
          | 'EDGE_MISS'
          | 'UMPIRE_OUT'
          | 'UMPIRE_SIX'
          | 'UMPIRE_FOUR'
        animT?: number
        diveDir?: number
        showBat?: boolean
        holdBall?: boolean
      }) => {
        const pt = project(opts.wx, opts.wy ?? 0, opts.wz)
        const s = pt.scale * (opts.scaleBoost ?? 2.05) * 0.12
        const t = opts.animT ?? 0
        const trouser = opts.trouser ?? (opts.isUmpire ? '#1E1916' : opts.isPads ? '#FAF6EE' : '#26211D')
        const skin = '#C68B59'

        ctx.save()
        ctx.translate(pt.x, pt.y)
        // Ground contact shadow
        ctx.fillStyle = 'rgba(30, 25, 22, 0.28)'
        ctx.beginPath()
        ctx.ellipse(0, 1, s * 4.4, s * 1.45, 0, 0, Math.PI * 2)
        ctx.fill()

        if (opts.pose === 'DIVE') {
          ctx.rotate((opts.diveDir ?? 1) * Math.min(1.15, t * 1.35))
          ctx.translate((opts.diveDir ?? 1) * s * 2.2 * t, -s * 1.6 * Math.sin(Math.min(1, t) * Math.PI))
        }

        const crouch = opts.pose === 'CROUCH' ? s * 2.4 : opts.pose === 'STANCE' ? s * 0.8 : opts.pose === 'LOFTED_SIX' ? s * 1.1 : 0
        const stride = opts.pose === 'RUN' ? Math.sin(t * 14) : 0
        const liftY = opts.pose === 'GATHER' ? -s * 2.2 : 0

        ctx.translate(0, liftY + crouch)

        // Hip & shoulder base coordinates (negative Y = up)
        const hipY = -s * 6.2 + crouch * 0.3
        const shY = -s * 12.2 + crouch * 0.45
        const torsoLean =
          opts.pose === 'COVER_DRIVE'
            ? -s * 1.4
            : opts.pose === 'PULL'
              ? s * 1.2
              : opts.pose === 'BLOCK'
                ? -s * 0.5
                : opts.pose === 'LOFTED_SIX'
                  ? s * 0.9
                  : 0

        // Legs (thigh + shin + boots/pads)
        const drawLeg = (hipX: number, kneeX: number, kneeY: number, footX: number, footY: number) => {
          ctx.strokeStyle = opts.isPads ? '#FAF6EE' : trouser
          ctx.lineCap = 'round'
          ctx.lineWidth = s * (opts.isPads ? 2.4 : 1.95)
          ctx.beginPath()
          ctx.moveTo(hipX, hipY)
          ctx.lineTo(kneeX, kneeY)
          ctx.lineTo(footX, footY)
          ctx.stroke()
          // Boot
          ctx.fillStyle = '#1E1916'
          ctx.beginPath()
          ctx.ellipse(footX, footY + s * 0.3, s * 1.35, s * 0.65, 0, 0, Math.PI * 2)
          ctx.fill()
        }

        if (opts.pose === 'CROUCH') {
          drawLeg(-s * 1.5, -s * 3.1, -s * 3.1, -s * 2.2, 0)
          drawLeg(s * 1.5, s * 3.1, -s * 3.1, s * 2.2, 0)
        } else if (opts.pose === 'COVER_DRIVE') {
          drawLeg(-s * 1.2, -s * 3.0, -s * 3.4, -s * 3.6, 0)
          drawLeg(s * 1.2, s * 1.6, -s * 3.2, s * 2.1, -s * 0.2)
        } else if (opts.pose === 'RUN') {
          drawLeg(-s * 1.1, -s * 1.3 + stride * s * 1.8, -s * 3.4, -s * 1.4 + stride * s * 2.4, Math.min(0, stride * s * 1.3))
          drawLeg(s * 1.1, s * 1.3 - stride * s * 1.8, -s * 3.4, s * 1.4 - stride * s * 2.4, Math.min(0, -stride * s * 1.3))
        } else if (opts.pose === 'GATHER') {
          drawLeg(-s * 1.1, -s * 2.2, -s * 3.2, -s * 1.0, -s * 0.8)
          drawLeg(s * 1.1, s * 2.0, -s * 2.4, s * 1.6, -s * 0.3)
        } else {
          drawLeg(-s * 1.35, -s * 1.65, -s * 3.3, -s * 1.9, 0)
          drawLeg(s * 1.35, s * 1.65, -s * 3.3, s * 1.9, 0)
        }

        // Athletic Torso Jersey (tapered chest + waist + accent stripe)
        ctx.save()
        ctx.fillStyle = opts.jersey
        ctx.beginPath()
        ctx.moveTo(-s * 2.9 + torsoLean, shY)
        ctx.lineTo(s * 2.9 + torsoLean, shY)
        ctx.lineTo(s * 2.1, hipY)
        ctx.lineTo(-s * 2.1, hipY)
        ctx.closePath()
        ctx.fill()
        // Subtle sunlit shoulder highlight & collar
        ctx.fillStyle = 'rgba(255, 250, 238, 0.25)'
        ctx.fillRect(-s * 2.6 + torsoLean, shY, s * 5.2, s * 1.2)
        if (!opts.isUmpire) {
          ctx.fillStyle = '#E5B24C'
          ctx.fillRect(-s * 0.4 + torsoLean * 0.5, shY + s * 1.5, s * 0.8, s * 3.2)
        }
        ctx.restore()

        // Articulated Arms (upper + forearm + hands/gloves)
        const drawArm = (sx: number, sy: number, ex: number, ey: number, hx: number, hy: number, glove = false) => {
          ctx.strokeStyle = opts.jersey
          ctx.lineWidth = s * 1.65
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(sx, sy)
          ctx.lineTo(ex, ey)
          ctx.stroke()

          ctx.strokeStyle = skin
          ctx.lineWidth = s * 1.25
          ctx.beginPath()
          ctx.moveTo(ex, ey)
          ctx.lineTo(hx, hy)
          ctx.stroke()

          ctx.fillStyle = glove ? '#FAF6EE' : skin
          ctx.beginPath()
          ctx.arc(hx, hy, s * (glove ? 0.95 : 0.7), 0, Math.PI * 2)
          ctx.fill()
        }

        const lShX = -s * 2.7 + torsoLean
        const rShX = s * 2.7 + torsoLean
        let batAngle = -0.35
        let batPivotX = s * 0.4 + torsoLean
        let batPivotY = shY + s * 4.4

        if (opts.pose === 'RELEASE') {
          // Windmill bowling arm arc overhead!
          const armA = -Math.PI * 0.5 + (t - 0.5) * Math.PI * 1.8
          drawArm(lShX, shY, lShX - s * 1.8, shY + s * 2.2, lShX - s * 1.1, shY + s * 4.0)
          drawArm(
            rShX,
            shY,
            rShX + Math.cos(armA) * s * 3.2,
            shY + Math.sin(armA) * s * 3.2,
            rShX + Math.cos(armA) * s * 6.0,
            shY + Math.sin(armA) * s * 6.0,
          )
        } else if (opts.pose === 'GATHER') {
          drawArm(lShX, shY, lShX - s * 1.4, shY - s * 2.2, lShX - s * 0.6, shY - s * 4.0)
          drawArm(rShX, shY, rShX + s * 1.8, shY + s * 1.2, rShX + s * 2.2, shY + s * 3.2)
          if (opts.holdBall) {
            ctx.fillStyle = '#C82560'
            ctx.beginPath()
            ctx.arc(rShX + s * 2.2, shY + s * 3.2, s * 0.78, 0, Math.PI * 2)
            ctx.fill()
          }
        } else if (opts.pose === 'RUN') {
          drawArm(lShX, shY, lShX - s * 1.0, shY + s * 2.2 - stride * s * 1.2, lShX - s * 0.6, shY + s * 4.2 - stride * s * 2.1)
          drawArm(rShX, shY, rShX + s * 1.0, shY + s * 2.2 + stride * s * 1.2, rShX + s * 0.6, shY + s * 4.2 + stride * s * 2.1)
          if (opts.holdBall) {
            ctx.fillStyle = '#C82560'
            ctx.beginPath()
            ctx.arc(rShX + s * 0.6, shY + s * 4.2 + stride * s * 2.1, s * 0.72, 0, Math.PI * 2)
            ctx.fill()
          }
        } else if (opts.pose === 'UMPIRE_OUT') {
          drawArm(lShX, shY, lShX - s * 0.8, shY + s * 2.6, lShX - s * 0.6, shY + s * 4.8)
          drawArm(rShX, shY, rShX + s * 1.1, shY - s * 3.0, rShX + s * 1.1, shY - s * 6.4)
          // Raised index finger!
          ctx.strokeStyle = skin
          ctx.lineWidth = Math.max(1.2, s * 0.65)
          ctx.beginPath()
          ctx.moveTo(rShX + s * 1.1, shY - s * 6.4)
          ctx.lineTo(rShX + s * 1.1, shY - s * 8.1)
          ctx.stroke()
        } else if (opts.pose === 'UMPIRE_SIX') {
          drawArm(lShX, shY, lShX - s * 1.2, shY - s * 3.1, lShX - s * 1.1, shY - s * 6.6)
          drawArm(rShX, shY, rShX + s * 1.2, shY - s * 3.1, rShX + s * 1.1, shY - s * 6.6)
        } else if (opts.pose === 'UMPIRE_FOUR') {
          const wave = Math.sin(ambient * 16) * s * 1.4
          drawArm(lShX, shY, lShX - s * 0.8, shY + s * 2.6, lShX - s * 0.6, shY + s * 4.8)
          drawArm(rShX, shY, rShX + s * 2.8, shY + s * 0.4, rShX + s * 5.2, shY + wave)
        } else if (opts.pose === 'CROUCH') {
          drawArm(lShX, shY, lShX - s * 1.5, shY + s * 2.6, -s * 1.5, shY + s * 4.8, true)
          drawArm(rShX, shY, rShX + s * 1.5, shY + s * 2.6, s * 1.5, shY + s * 4.8, true)
        } else if (opts.showBat) {
          // Batter shot swings
          const u = Math.min(1, t)
          if (opts.pose === 'COVER_DRIVE') {
            batAngle = -0.9 + u * 2.75
            batPivotX = -s * 1.6 + u * s * 0.8 + torsoLean
            batPivotY = shY + s * 4.0
          } else if (opts.pose === 'STRAIGHT_DRIVE') {
            batAngle = -0.25 + u * 1.65
            batPivotX = torsoLean
            batPivotY = shY + s * 4.2
          } else if (opts.pose === 'PULL') {
            batAngle = -2.4 + u * 4.2
            batPivotX = s * 1.4 + torsoLean
            batPivotY = shY + s * 2.2
          } else if (opts.pose === 'LOFTED_SIX') {
            batAngle = -0.8 + u * 3.7
            batPivotX = -s * 0.5 + torsoLean
            batPivotY = shY + s * 3.0 - u * s * 1.4
          } else if (opts.pose === 'BLOCK') {
            batAngle = -0.15 + u * 0.42
            batPivotX = -s * 0.2 + torsoLean
            batPivotY = shY + s * 4.5
          } else if (opts.pose === 'EDGE_MISS') {
            batAngle = -0.95 + u * 1.35
            batPivotX = -s * 1.4 + torsoLean
            batPivotY = shY + s * 3.8
          } else {
            // Subtle stance bat tap!
            batAngle = -0.28 + Math.sin(ambient * 5.2) * 0.08
            batPivotX = s * 0.9 + torsoLean
            batPivotY = shY + s * 4.6
          }

          drawArm(lShX, shY, lShX + s * 0.8, shY + s * 2.6, batPivotX - s * 0.4, batPivotY, true)
          drawArm(rShX, shY, rShX - s * 0.6, shY + s * 2.6, batPivotX + s * 0.4, batPivotY, true)

          // Cricket Bat (handle + willow blade)
          ctx.save()
          ctx.translate(batPivotX, batPivotY)
          ctx.rotate(batAngle)
          ctx.fillStyle = '#1E1916'
          ctx.fillRect(-s * 0.42, -s * 2.6, s * 0.84, s * 2.8)
          ctx.fillStyle = '#E3B97A'
          ctx.fillRect(-s * 0.82, 0, s * 1.64, s * 7.8)
          ctx.strokeStyle = '#9E733B'
          ctx.lineWidth = Math.max(0.6, s * 0.2)
          ctx.strokeRect(-s * 0.82, 0, s * 1.64, s * 7.8)
          ctx.restore()
        } else {
          drawArm(lShX, shY, lShX - s * 1.0, shY + s * 2.5, lShX - s * 0.7, shY + s * 4.8)
          drawArm(rShX, shY, rShX + s * 1.0, shY + s * 2.5, rShX + s * 0.7, shY + s * 4.8)
        }

        // Head / Helmet with Visor Grille / Umpire Sun Hat
        const headY = shY - s * 2.6
        const headX = torsoLean
        ctx.fillStyle = skin
        ctx.beginPath()
        ctx.arc(headX, headY, s * 2.15, 0, Math.PI * 2)
        ctx.fill()

        if (opts.isUmpire) {
          // Wide-brimmed ivory cricket sun hat
          ctx.fillStyle = '#FAF6EE'
          ctx.beginPath()
          ctx.ellipse(headX, headY - s * 1.15, s * 3.8, s * 1.05, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#FAF6EE'
          ctx.beginPath()
          ctx.arc(headX, headY - s * 1.4, s * 1.9, Math.PI, 0)
          ctx.fill()
          ctx.fillStyle = '#1E1916'
          ctx.fillRect(headX - s * 1.9, headY - s * 1.65, s * 3.8, s * 0.45)
        } else if (opts.isHelmet) {
          ctx.fillStyle = opts.helmet ?? opts.jersey
          ctx.beginPath()
          ctx.arc(headX, headY - s * 0.2, s * 2.38, Math.PI * 0.88, Math.PI * 2.12)
          ctx.fill()
          // Peak & metallic grille visor when facing camera
          if (opts.facingFront) {
            ctx.fillStyle = '#1E1916'
            ctx.fillRect(headX - s * 2.15, headY - s * 0.15, s * 4.3, s * 0.48)
            ctx.strokeStyle = 'rgba(250, 246, 238, 0.7)'
            ctx.lineWidth = Math.max(0.6, s * 0.22)
            ctx.beginPath()
            ctx.moveTo(headX - s * 1.45, headY + s * 0.4)
            ctx.lineTo(headX + s * 1.45, headY + s * 0.4)
            ctx.moveTo(headX - s * 1.25, headY + s * 0.95)
            ctx.lineTo(headX + s * 1.25, headY + s * 0.95)
            ctx.stroke()
          }
        } else {
          // Athletic team cap
          ctx.fillStyle = opts.helmet ?? opts.jersey
          ctx.beginPath()
          ctx.arc(headX, headY - s * 0.25, s * 2.22, Math.PI, 0)
          ctx.fill()
          if (opts.facingFront) {
            ctx.fillStyle = '#1E1916'
            ctx.fillRect(headX - s * 1.9, headY - s * 0.35, s * 3.8, s * 0.42)
          }
        }
        ctx.restore()
      }

      // ============================================================
      // 6. DEPTH-SORTED ACTORS (FIELDERS -> WK -> BATTER -> BOWLER/UMPIRE)
      // ============================================================
      // 6a. Fielders (closest chases the ball on RUN / FOUR!)
      FIELDER_BASE.forEach((f, idx) => {
        let fx = f.wx
        let fz = f.wz
        let isChasing = false
        if (idx === st.fielderIdx && p > contactP && (st.kind === 'RUN' || st.kind === 'FOUR')) {
          const chase = Math.min(1, shotU * 1.15)
          fx = f.wx + (ballWx - f.wx) * chase * 0.65
          fz = f.wz + (ballWz - f.wz) * chase * 0.65
          isChasing = chase > 0.05 && chase < 0.95
        }
        drawArticulatedPlayer({
          wx: fx,
          wz: fz,
          jersey: st.bowlingColor,
          trouser: '#FAF6EE',
          helmet: st.bowlingColor === '#1E1916' ? '#E5B24C' : '#FAF6EE',
          facingFront: fz > 14,
          scaleBoost: 1.95,
          pose: isChasing ? 'RUN' : 'STANCE',
          animT: shotU,
        })
      })

      // 6b. Wicketkeeper crouched behind batter stumps (dives on edges/wickets!)
      drawArticulatedPlayer({
        wx: st.wkDiveDir !== 0 && p > contactP ? st.wkDiveDir * Math.min(1.6, shotU * 2.1) : 0,
        wz: 26.8,
        jersey: st.bowlingColor,
        trouser: '#FAF6EE',
        helmet: st.bowlingColor,
        isHelmet: true,
        isPads: true,
        facingFront: true,
        scaleBoost: 2.15,
        pose: st.wkDiveDir !== 0 && p > contactP ? 'DIVE' : 'CROUCH',
        animT: shotU,
        diveDir: st.wkDiveDir,
      })

      // 6c. Non-striker (runs between wickets on 1/2/3 runs!)
      const swapFrac = st.kind === 'RUN' && p > contactP ? Math.min(1, shotU * 1.3) : 0
      const runDir = st.runs % 2 === 1 ? swapFrac : Math.sin(swapFrac * Math.PI) * 0.8
      const batWz = st.kind === 'RUN' && p > contactP ? 20.8 - runDir * 15.8 : 20.8
      const batWx =
        st.kind === 'RUN' && p > contactP
          ? -0.25 - runDir * 0.7
          : p > contactP - 0.1 && st.shotType === 'COVER_DRIVE'
            ? -0.62
            : p > contactP - 0.1 && st.shotType === 'PULL'
              ? 0.42
              : -0.2
      const nonStrikerWz = st.kind === 'RUN' && p > contactP ? 4.4 + runDir * 15.8 : 4.4

      // Striker animation pose
      let batterPose: Parameters<typeof drawArticulatedPlayer>[0]['pose'] = 'STANCE'
      let batterAnimT = 0
      if (st.kind === 'RUN' && p > contactP + 0.12) {
        batterPose = 'RUN'
        batterAnimT = shotU
      } else if (p > contactP - 0.14 && p <= contactP + 0.25) {
        batterPose = st.shotType
        batterAnimT = Math.min(1, Math.max(0, (p - (contactP - 0.14)) / 0.32))
      }

      drawArticulatedPlayer({
        wx: batWx,
        wz: batWz,
        jersey: st.battingColor,
        trouser: '#FAF6EE',
        helmet: st.battingColor,
        isHelmet: true,
        isPads: true,
        facingFront: true,
        scaleBoost: 2.32,
        pose: batterPose,
        animT: batterAnimT,
        showBat: true,
      })

      // 7. Hawkeye-Style Glowing Seam Ribbon Trail & Pink Leather Cricket Ball
      if (st.ribbon.length > 1) {
        ctx.save()
        ctx.lineCap = 'round'
        for (let i = 1; i < st.ribbon.length; i++) {
          const prev = project(st.ribbon[i - 1].wx, st.ribbon[i - 1].wy, st.ribbon[i - 1].wz)
          const curr = project(st.ribbon[i].wx, st.ribbon[i].wy, st.ribbon[i].wz)
          const frac = i / st.ribbon.length
          ctx.globalAlpha = frac * st.ribbon[i].life * (st.kind === 'SIX' ? 0.85 : 0.72)
          ctx.strokeStyle = st.ribbon[i].color
          ctx.lineWidth = Math.max(1.2, frac * (st.kind === 'SIX' ? 5.2 : 3.6))
          ctx.beginPath()
          ctx.moveTo(prev.x, prev.y)
          ctx.lineTo(curr.x, curr.y)
          ctx.stroke()
        }
        ctx.restore()
      }

      // Ball ground shadow + ball sphere (hidden in bowler hand only on windup overlay)
      const ballGround = project(ballWx, 0, ballWz)
      const ballScreen = project(ballWx, ballWy, ballWz)
      const ballRadius = Math.max(2.6, Math.min(7.5, ballScreen.scale * (0.14 + Math.min(0.08, ballWy * 0.008))))

      ctx.save()
      ctx.fillStyle = 'rgba(30, 25, 22, 0.25)'
      ctx.beginPath()
      ctx.ellipse(ballGround.x, ballGround.y, ballRadius * 0.95, ballRadius * 0.38, 0, 0, Math.PI * 2)
      ctx.fill()

      // Subtle glow ring on lofted SIX or wicket ball
      if (p > contactP && (st.kind === 'SIX' || st.kind === 'FOUR')) {
        ctx.fillStyle = st.kind === 'SIX' ? 'rgba(200, 37, 96, 0.28)' : 'rgba(229, 178, 76, 0.28)'
        ctx.beginPath()
        ctx.arc(ballScreen.x, ballScreen.y, ballRadius * 1.85, 0, Math.PI * 2)
        ctx.fill()
      }

      // Pink leather ball with stitched white seam
      ctx.fillStyle = '#C82560'
      ctx.beginPath()
      ctx.arc(ballScreen.x, ballScreen.y, ballRadius, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#FAF6EE'
      ctx.lineWidth = Math.max(0.8, ballRadius * 0.22)
      ctx.beginPath()
      ctx.arc(ballScreen.x, ballScreen.y, ballRadius * 0.65, -0.7, 0.9)
      ctx.stroke()
      ctx.restore()

      // Impact sparks right at bat contact on FOUR/SIX
      if (p >= contactP && p <= contactP + 0.08 && !st.contactSparkFired && (st.kind === 'FOUR' || st.kind === 'SIX')) {
        st.contactSparkFired = true
        for (let i = 0; i < (st.kind === 'SIX' ? 14 : 8); i++) {
          const a = Math.random() * Math.PI * 2
          const sp = 1.6 + Math.random() * 3.8
          st.sparks.push({ x: ballScreen.x, y: ballScreen.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color: st.kind === 'SIX' ? '#C82560' : '#E5B24C' })
        }
      }

      // Bowler end stumps (foreground, right behind umpire/bowler path)
      drawStumpSet(2.8, false, 0)

      // 6d. Non-striker near bowler crease
      drawArticulatedPlayer({
        wx: -1.15,
        wz: nonStrikerWz,
        jersey: st.battingColor,
        trouser: '#FAF6EE',
        helmet: st.battingColor,
        isHelmet: true,
        isPads: true,
        facingFront: false,
        scaleBoost: 2.05,
        pose: st.kind === 'RUN' && p > contactP + 0.12 ? 'RUN' : 'STANCE',
        animT: shotU,
        showBat: true,
      })

      // 6e. Bowler (rear 3/4 view): run-up -> gather jump -> windmill release -> follow-through
      let bowlerWz = 2.6
      let bowlerPose: Parameters<typeof drawArticulatedPlayer>[0]['pose'] = 'STANCE'
      let bowlerAnimT = 0
      if (p < runUpEnd) {
        const ru = p / runUpEnd
        bowlerWz = -2.2 + ru * 3.8
        bowlerPose = 'RUN'
        bowlerAnimT = ru
      } else if (p < releaseP) {
        const gu = (p - runUpEnd) / (releaseP - runUpEnd)
        bowlerWz = 1.6 + gu * 1.1
        bowlerPose = 'GATHER'
        bowlerAnimT = gu
      } else if (p < contactP) {
        const fu = (p - releaseP) / (contactP - releaseP)
        bowlerWz = 2.7 + fu * 2.1
        bowlerPose = fu < 0.4 ? 'RELEASE' : 'RUN'
        bowlerAnimT = Math.min(1, fu / 0.4)
      } else {
        bowlerWz = 4.8
        bowlerPose = 'STANCE'
      }

      drawArticulatedPlayer({
        wx: 0.72,
        wz: bowlerWz,
        jersey: st.bowlingColor,
        trouser: '#FAF6EE',
        helmet: st.bowlingColor === '#1E1916' ? '#E5B24C' : '#FAF6EE',
        facingFront: false,
        scaleBoost: 2.12,
        pose: bowlerPose,
        animT: bowlerAnimT,
        holdBall: p < releaseP,
      })

      // 6f. Umpire near bowler stumps signaling FOUR / SIX / OUT!
      let umpPose: Parameters<typeof drawArticulatedPlayer>[0]['pose'] = 'STANCE'
      if (p > contactP + 0.14) {
        if (st.kind === 'WICKET') umpPose = 'UMPIRE_OUT'
        else if (st.kind === 'SIX') umpPose = 'UMPIRE_SIX'
        else if (st.kind === 'FOUR') umpPose = 'UMPIRE_FOUR'
      }
      drawArticulatedPlayer({
        wx: 1.95,
        wz: 2.0,
        jersey: '#FAF6EE',
        trouser: '#1E1916',
        isUmpire: true,
        facingFront: false,
        scaleBoost: 2.05,
        pose: umpPose,
      })

      // Dust puffs on bowled stumps
      for (let i = st.dust.length - 1; i >= 0; i--) {
        const d = st.dust[i]
        if (!paused) {
          d.wx += d.vx * rawDt
          d.wy += d.vy * rawDt
          d.wz += d.vz * rawDt
          d.vy -= 2.4 * rawDt
          d.life -= rawDt * 1.35
        }
        if (d.life <= 0) {
          st.dust.splice(i, 1)
          continue
        }
        const dp = project(d.wx, Math.max(0.05, d.wy), d.wz)
        ctx.save()
        ctx.globalAlpha = d.life * 0.65
        ctx.fillStyle = d.color
        ctx.beginPath()
        ctx.arc(dp.x, dp.y, dp.scale * d.r * (1.8 - d.life * 0.8), 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }

      // Impact sparks
      for (let i = st.sparks.length - 1; i >= 0; i--) {
        const sp = st.sparks[i]
        if (!paused) {
          sp.x += sp.vx
          sp.y += sp.vy
          sp.life -= rawDt * 2.8
        }
        if (sp.life <= 0) {
          st.sparks.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.globalAlpha = sp.life
        ctx.strokeStyle = sp.color
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(sp.x, sp.y)
        ctx.lineTo(sp.x - sp.vx * 2.8, sp.y - sp.vy * 2.8)
        ctx.stroke()
        ctx.restore()
      }

      // Soft bottom readability vignette for pinned TV Scorebug
      if (hasOverlayBottomRef.current) {
        const vig = ctx.createLinearGradient(0, h - 76, 0, h)
        vig.addColorStop(0, 'rgba(30, 25, 22, 0)')
        vig.addColorStop(1, 'rgba(30, 25, 22, 0.42)')
        ctx.fillStyle = vig
        ctx.fillRect(0, h - 76, w, 76)
      }

      // ============================================================
      // 8. BROADCAST ON-SCREEN CALLOUTS (TIMING + DISTANCE/SPEED)
      // ============================================================
      if (finished && marginText) {
        ctx.save()
        const boxW = Math.min(w - 28, 300)
        ctx.fillStyle = 'rgba(30, 25, 22, 0.88)'
        ctx.beginPath()
        ctx.roundRect(w * 0.5 - boxW / 2, h * 0.42 - 24, boxW, 48, 8)
        ctx.fill()
        ctx.strokeStyle = '#C82560'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = '#FAF6EE'
        ctx.textAlign = 'center'
        ctx.font = '900 14px "Barlow Condensed", sans-serif'
        ctx.fillText(marginText.slice(0, 38).toUpperCase(), w * 0.5, h * 0.42 + 5)
        ctx.restore()
      } else if (st.bannerAlpha > 0.08 && st.callout && p >= contactP - 0.04) {
        const isBig = st.kind === 'FOUR' || st.kind === 'SIX' || st.kind === 'WICKET' || st.kind === 'DECLARED'
        ctx.save()
        ctx.globalAlpha = Math.min(1, st.bannerAlpha)
        const bx = w * 0.5
        const by = Math.max(46, h * 0.28)
        const pillW = isBig ? 174 : 136
        const pillH = isBig ? 42 : 30

        ctx.translate(bx, by)
        const sc = isBig ? 0.96 + Math.min(0.12, Math.max(0, st.bannerAlpha - 0.9) * 0.25) : 1
        ctx.scale(sc, sc)

        // Charcoal broadcast slab + crimson left bar
        ctx.fillStyle = 'rgba(30, 25, 22, 0.9)'
        ctx.beginPath()
        ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 6)
        ctx.fill()
        ctx.fillStyle = st.kind === 'SIX' || st.kind === 'WICKET' ? '#C82560' : st.kind === 'FOUR' ? '#E5B24C' : '#FAF6EE'
        ctx.fillRect(-pillW / 2, -pillH / 2, 5, pillH)
        ctx.strokeStyle = 'rgba(250, 246, 238, 0.28)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 6)
        ctx.stroke()

        // Timing badge + headline
        ctx.textAlign = 'center'
        ctx.fillStyle = '#E5B24C'
        ctx.font = '800 9px "Barlow Condensed", sans-serif'
        const timingText = isBig || st.kind === 'RUN' ? `${st.timing} · ${st.calloutSub}` : st.calloutSub
        ctx.fillText(timingText.toUpperCase(), 3, isBig ? -6 : -3)
        ctx.fillStyle = '#FAF6EE'
        ctx.font = isBig ? '900 20px "Barlow Condensed", sans-serif' : '800 13px "Barlow Condensed", sans-serif'
        ctx.fillText(hasBounced ? st.callout : st.callout, 3, isBig ? 14 : 10)
        ctx.restore()
      }

      ctx.restore()
      rafId = window.requestAnimationFrame(drawFrame)
    }

    rafId = window.requestAnimationFrame(drawFrame)
    return () => window.cancelAnimationFrame(rafId)
  }, [speed, paused, finished, marginText, isTest])

  const shots = wagonShotsRef.current
  // Suppress unused variable lint while re-rendering mini maps on new ball
  void shotsVersion

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-war-border bg-[#DFC8A2] shadow-md ${className}`}>
      <canvas
        ref={canvasRef}
        aria-label="Live 2.5D TV broadcast cricket arena"
        className="block h-full w-full"
      />

      {/* Subtle Live Pressure Tension Vignette (mounts intensity as game gets clutch!) */}
      {!finished && pressure >= 62 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            opacity: Math.min(0.65, ((pressure - 60) / 40) * 0.58),
            boxShadow: 'inset 0 0 65px 14px rgba(200, 37, 96, 0.65)',
          }}
        />
      )}

      {/* Top-Left Broadcast Matchup Tag + Live Intent + Emotion Pulse */}
      <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 flex flex-col items-start gap-1">
        <div className="flex items-center gap-1.5 rounded bg-[#1E1916]/85 px-2.5 py-1 text-[#FAF6EE] backdrop-blur-sm border border-[#FAF6EE]/15">
          <span className={`h-1.5 w-1.5 rounded-full ${finished ? 'bg-[#E5B24C]' : 'bg-[#C82560] animate-pulse'}`} />
          <span className="font-display text-[10px] font-bold uppercase tracking-widest">
            {finished ? 'FINAL' : isTest ? 'TEST' : 'LIVE'}
          </span>
          <span className="text-[#FAF6EE]/35">|</span>
          <span className="font-display text-[10px] font-extrabold uppercase tracking-wider">
            {battingShort} <span className="text-[#FAF6EE]/50 font-semibold">v</span> {bowlingShort}
          </span>
          {liveIntent && !finished && (
            <>
              <span className="text-[#FAF6EE]/35">|</span>
              <span className={`rounded px-1 py-0 text-[8.5px] font-display font-black uppercase ${
                liveIntent === 'ATTACK' ? 'bg-[#C82560] text-[#FAF6EE]' : liveIntent === 'DEFEND' ? 'bg-[#E5B24C] text-[#1E1916]' : 'bg-[#FAF6EE]/20 text-[#FAF6EE]'
              }`}>
                {liveIntent === 'ATTACK' ? 'ATK' : liveIntent === 'DEFEND' ? 'DEF' : 'BAL'}
              </span>
            </>
          )}
        </div>

        {/* Crisp Batter / Bowler Live Emotion Badges */}
        {!finished && (batterMood || bowlerMood) && (
          <div className="flex flex-wrap items-center gap-1">
            {batterMood && batterMood !== 'CALM' && (
              <span className={`rounded px-1.5 py-0.5 font-display text-[8.5px] font-black uppercase tracking-wider shadow border ${
                batterMood === 'ON_FIRE' || batterMood === 'HERO'
                  ? 'bg-[#C82560] text-[#FAF6EE] border-[#E5B24C] ci-fire-pulse'
                  : batterMood === 'SHAKEN'
                    ? 'bg-[#1E1916] text-[#FF93BF] border-[#C82560] ci-heartbeat'
                    : 'bg-[#FAF6EE]/90 text-[#1E1916] border-[#1E1916]/20'
              }`}>
                BAT: {batterMood.replace('_', ' ')}
              </span>
            )}
            {bowlerMood && bowlerMood !== 'CALM' && (
              <span className={`rounded px-1.5 py-0.5 font-display text-[8.5px] font-black uppercase tracking-wider shadow border ${
                bowlerMood === 'DEADLY'
                  ? 'bg-[#C82560] text-[#FAF6EE] border-[#FAF6EE]/60 ci-fire-pulse'
                  : bowlerMood === 'LOCKED_IN'
                    ? 'bg-[#1E1916] text-[#E5B24C] border-[#E5B24C]/70'
                    : 'bg-[#FCE8EF]/95 text-[#C82560] border-[#C82560]'
              }`}>
                BWL: {bowlerMood.replace('_', ' ')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Live Crowd Hype Ribbon Pulse Banner */}
      {emotionPulse && emotionPulse.key > 0 && !finished && (
        <div
          key={emotionPulse.key}
          className="pointer-events-none absolute left-1/2 top-11 z-20 -translate-x-1/2"
        >
          <div className={`ci-stamp rounded-full px-3.5 py-1 font-display text-[11px] font-black uppercase tracking-[0.14em] shadow-xl border ${
            emotionPulse.tone === 'hype'
              ? 'bg-[#C82560] text-[#FAF6EE] border-[#E5B24C]'
              : emotionPulse.tone === 'wicket'
                ? 'bg-[#1E1916] text-[#FAF6EE] border-[#C82560]'
                : emotionPulse.tone === 'tension'
                  ? 'bg-[#1E1916] text-[#E5B24C] border-[#E5B24C]'
                  : 'bg-[#FAF6EE]/95 text-[#1E1916] border-[#1E1916]/30'
          }`}>
            {emotionPulse.label}
          </div>
        </div>
      )}

      {/* Subtle Crowd Energy Meter Pill (shows stadium atmosphere right inside the frame!) */}
      {!finished && crowdEnergy >= 65 && (
        <div className="pointer-events-none absolute right-2.5 bottom-[74px] sm:bottom-[64px] z-10 hidden sm:flex items-center gap-1 rounded-full border border-[#FAF6EE]/25 bg-[#1E1916]/80 px-2 py-0.5 text-[9px] font-display font-bold uppercase text-[#E5B24C] backdrop-blur-sm">
          <span>CROWD</span>
          <span className="tabular-nums text-[#FAF6EE]">{crowdEnergy}%</span>
        </div>
      )}

      {/* Optional Interactive Center/Bottom-Above-Scorebug Control Overlay (Shot Timing!) */}
      {overlayCenter}

      {/* Top-Right Compact Wagon Wheel / Pitch Map Toggle */}
      <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-end gap-1.5">
        <div className="flex items-center overflow-hidden rounded border border-[#FAF6EE]/20 bg-[#1E1916]/85 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setMapMode((m) => (m === 'WAGON' ? 'OFF' : 'WAGON'))}
            className={`inline-flex items-center gap-1 px-2 py-1 font-display text-[10px] font-bold uppercase tracking-wider transition-colors ${
              mapMode === 'WAGON' ? 'bg-[#C82560] text-[#FAF6EE]' : 'text-[#FAF6EE]/80 hover:text-[#FAF6EE]'
            }`}
            aria-label="Toggle Wagon Wheel"
            title="Wagon Wheel"
          >
            <Target className="h-3 w-3" />
            <span className="hidden sm:inline">Wagon</span>
          </button>
          <span className="h-3.5 w-px bg-[#FAF6EE]/20" />
          <button
            type="button"
            onClick={() => setMapMode((m) => (m === 'PITCH' ? 'OFF' : 'PITCH'))}
            className={`inline-flex items-center gap-1 px-2 py-1 font-display text-[10px] font-bold uppercase tracking-wider transition-colors ${
              mapMode === 'PITCH' ? 'bg-[#C82560] text-[#FAF6EE]' : 'text-[#FAF6EE]/80 hover:text-[#FAF6EE]'
            }`}
            aria-label="Toggle Pitch Map"
            title="Pitch Map"
          >
            <Crosshair className="h-3 w-3" />
            <span className="hidden sm:inline">Pitch</span>
          </button>
          {mapMode !== 'OFF' && (
            <>
              <span className="h-3.5 w-px bg-[#FAF6EE]/20" />
              <button
                type="button"
                onClick={() => setMapMode('OFF')}
                className="px-1.5 py-1 text-[#FAF6EE]/70 hover:text-[#FAF6EE]"
                aria-label="Close overlay map"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          )}
        </div>

        {/* Floating Mini Wagon Wheel */}
        {mapMode === 'WAGON' && (
          <div className="w-[122px] rounded-lg border border-[#FAF6EE]/25 bg-[#1E1916]/90 p-2 text-[#FAF6EE] shadow-lg backdrop-blur-md">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-display text-[9px] font-bold uppercase tracking-widest text-[#E5B24C]">
                Wagon Wheel
              </span>
              <span className="font-display text-[9px] tabular-nums text-[#FAF6EE]/60">
                {shots.length}b
              </span>
            </div>
            <svg viewBox="0 0 100 100" className="block w-full h-auto">
              <circle cx="50" cy="50" r="44" fill="#3B4B24" stroke="#FAF6EE" strokeOpacity="0.6" strokeWidth="1.2" />
              <circle cx="50" cy="50" r="24" fill="none" stroke="#FAF6EE" strokeOpacity="0.35" strokeDasharray="3 3" strokeWidth="0.9" />
              <rect x="47" y="42" width="6" height="16" rx="1" fill="#DEC395" />
              {shots.map((s, idx) => {
                if (s.runs === 0 && !s.isWicket) return null
                const r = Math.min(44, s.dist * 43)
                const tx = 50 + Math.cos(s.angle) * r
                const ty = 50 + Math.sin(s.angle) * r
                const stroke = s.isSix ? '#C82560' : s.isFour ? '#FAF6EE' : s.isWicket ? '#FF6BA2' : '#E5B24C'
                return (
                  <line
                    key={idx}
                    x1="50"
                    y1="50"
                    x2={tx}
                    y2={ty}
                    stroke={stroke}
                    strokeWidth={s.isSix ? 2 : s.isFour ? 1.5 : 1}
                    strokeOpacity={0.9}
                    strokeLinecap="round"
                  />
                )
              })}
              <circle cx="50" cy="50" r="2" fill="#C82560" />
            </svg>
            <div className="mt-1 flex items-center justify-center gap-2 font-display text-[8px] uppercase text-[#FAF6EE]/75">
              <span className="flex items-center gap-0.5"><i className="h-1.5 w-1.5 rounded-full bg-[#C82560]" />6</span>
              <span className="flex items-center gap-0.5"><i className="h-1.5 w-1.5 rounded-full bg-[#FAF6EE]" />4</span>
              <span className="flex items-center gap-0.5"><i className="h-1.5 w-1.5 rounded-full bg-[#E5B24C]" />1-3</span>
            </div>
          </div>
        )}

        {/* Floating Mini Pitch Bounce Map */}
        {mapMode === 'PITCH' && (
          <div className="w-[116px] rounded-lg border border-[#FAF6EE]/25 bg-[#1E1916]/90 p-2 text-[#FAF6EE] shadow-lg backdrop-blur-md">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-display text-[9px] font-bold uppercase tracking-widest text-[#E5B24C]">
                Pitch Map
              </span>
              <span className="font-display text-[9px] tabular-nums text-[#FAF6EE]/60">
                {shots.length}b
              </span>
            </div>
            <svg viewBox="0 0 80 100" className="block w-full h-auto">
              <rect x="8" y="6" width="64" height="88" rx="3" fill="#DEC395" stroke="#FAF6EE" strokeOpacity="0.4" strokeWidth="1" />
              {/* Length zone lines */}
              <line x1="8" y1="30" x2="72" y2="30" stroke="#1E1916" strokeOpacity="0.25" strokeDasharray="2 2" strokeWidth="0.9" />
              <line x1="8" y1="54" x2="72" y2="54" stroke="#1E1916" strokeOpacity="0.25" strokeDasharray="2 2" strokeWidth="0.9" />
              <line x1="8" y1="74" x2="72" y2="74" stroke="#1E1916" strokeOpacity="0.25" strokeDasharray="2 2" strokeWidth="0.9" />
              {/* Crease & stumps at bottom (batter end) */}
              <line x1="12" y1="84" x2="68" y2="84" stroke="#FAF6EE" strokeWidth="1.2" />
              <line x1="34" y1="89" x2="46" y2="89" stroke="#1E1916" strokeWidth="2.2" />
              {/* Length labels */}
              <text x="11" y="25" fontSize="6" fill="#1E1916" fillOpacity="0.65" fontWeight="700">SHRT</text>
              <text x="11" y="49" fontSize="6" fill="#1E1916" fillOpacity="0.65" fontWeight="700">GOOD</text>
              <text x="11" y="69" fontSize="6" fill="#1E1916" fillOpacity="0.65" fontWeight="700">FULL</text>
              <text x="11" y="81" fontSize="5.5" fill="#C82560" fontWeight="800">YORK</text>
              {shots.slice(-28).map((s, idx) => {
                const cx = 40 + s.pitchLine * 22
                const cy = 14 + s.pitchDepth * 70
                const col = LENGTH_COLORS[s.lengthLabel]
                return (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r={s.isWicket ? 3.5 : 2.5}
                    fill={col}
                    stroke="#1E1916"
                    strokeWidth={s.lengthLabel === 'GOOD' || s.isWicket ? 0.9 : 0.35}
                    fillOpacity={0.9}
                  />
                )
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Optional Pinned Bottom TV Broadcast Scorebug */}
      {overlayBottom && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-1.5 pb-1.5 sm:px-2.5 sm:pb-2">
          <div className="pointer-events-auto">{overlayBottom}</div>
        </div>
      )}
    </div>
  )
}
