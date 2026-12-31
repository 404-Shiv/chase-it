import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { LoseEmote, MascotArchetype, MascotMood, WinEmote } from '../data/types'

interface Mascot3DProps {
  name: string
  teamName: string
  archetype: MascotArchetype
  primaryColor: string
  secondaryColor: string
  accentColor: string
  mood: MascotMood
  winEmote?: WinEmote
  loseEmote?: LoseEmote
  height?: number
  mobileHeight?: number
  compact?: boolean
}

/** Creates a crisp cartoon stitched red cricket ball texture */
function createBallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 0, 0, 128)
  grad.addColorStop(0, '#ef4444')
  grad.addColorStop(0.5, '#cc1f1f')
  grad.addColorStop(1, '#8c1111')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 128)

  // Stitched white equator seam
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, 64)
  ctx.lineTo(256, 64)
  ctx.stroke()

  ctx.setLineDash([7, 5])
  ctx.lineWidth = 3
  for (const sy of [54, 74]) {
    ctx.beginPath()
    ctx.moveTo(0, sy)
    ctx.lineTo(256, sy)
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Creates the vibrant bat-and-ball jersey chest emblem matching the mascot reference */
function createJerseyFrontTexture(primary: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = primary
  ctx.fillRect(0, 0, 256, 256)

  // Subtle side accent stripes
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, 28, 256)
  ctx.fillRect(228, 0, 28, 256)

  // Speed swooshes
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(128, 122, 52, Math.PI * 0.9, Math.PI * 1.45)
  ctx.stroke()

  // Center Bat emblem
  ctx.save()
  ctx.translate(126, 126)
  ctx.rotate(0.65)
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(-5, -52, 10, 26)
  ctx.fillStyle = '#f6c88a'
  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(-12, -26, 24, 62, 4)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // Red cricket ball emblem beside bat
  ctx.fillStyle = '#dc2626'
  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = 3.5
  ctx.beginPath()
  ctx.arc(150, 146, 16, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(138, 140)
  ctx.lineTo(162, 152)
  ctx.stroke()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Creates the colorful chevron bat sticker from the reference cricketer */
function createBatStickerTexture(accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f1c789'
  ctx.fillRect(0, 0, 128, 256)
  // Soft wood grain shading
  ctx.fillStyle = 'rgba(138,85,30,0.16)'
  ctx.fillRect(62, 0, 4, 256)
  ctx.fillRect(20, 0, 2, 256)
  ctx.fillRect(102, 0, 2, 256)

  // Bottom chevron rainbow/team sticker
  const stripes = ['#dc2626', accent, '#0ea5e9', '#1e3a5f']
  stripes.forEach((col, i) => {
    const y = 166 + i * 20
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.moveTo(6, y + 18)
    ctx.lineTo(64, y - 16)
    ctx.lineTo(122, y + 18)
    ctx.lineTo(122, y + 34)
    ctx.lineTo(64, y)
    ctx.lineTo(6, y + 34)
    ctx.closePath()
    ctx.fill()
  })

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Subtle inverted-hull cartoon ink outline helper */
function addOutline(mesh: THREE.Mesh, thickness = 1.07, color = 0x0b1220) {
  const outlineMat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
  const outline = new THREE.Mesh(mesh.geometry, outlineMat)
  outline.scale.setScalar(thickness)
  mesh.add(outline)
}

export function Mascot3D({
  name,
  teamName,
  archetype,
  primaryColor,
  secondaryColor,
  accentColor,
  mood,
  winEmote = 'KUTHU_JUMP',
  loseEmote = 'KNEEL_HEAD_HIT',
  height = 280,
  mobileHeight,
  compact = false,
}: Mascot3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const moodRef = useRef<MascotMood>(mood)
  const winEmoteRef = useRef<WinEmote>(winEmote)
  const loseEmoteRef = useRef<LoseEmote>(loseEmote)
  const [webglError, setWebglError] = useState(false)
  const [effHeight, setEffHeight] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) return mobileHeight ?? Math.min(height, 200)
    return height
  })

  useEffect(() => {
    const syncH = () => {
      setEffHeight(window.innerWidth < 640 ? (mobileHeight ?? Math.min(height, 200)) : height)
    }
    syncH()
    window.addEventListener('resize', syncH)
    return () => window.removeEventListener('resize', syncH)
  }, [height, mobileHeight])

  useEffect(() => {
    moodRef.current = mood
    winEmoteRef.current = winEmote
    loseEmoteRef.current = loseEmote
  }, [mood, winEmote, loseEmote])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      setWebglError(true)
      return
    }

    const width = container.clientWidth || 320
    renderer.setSize(width, effHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(34, width / effHeight, 0.1, 50)
    camera.position.set(0, 1.85, 6.25)
    camera.lookAt(0, 1.38, 0)

    // Bright punchy cartoon broadcast lighting
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1e3a5f, 1.45))
    const key = new THREE.DirectionalLight(0xfffbeb, 1.85)
    key.position.set(3.4, 6.0, 5.2)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xbae6fd, 0.9)
    fill.position.set(-4.0, 2.5, 3.0)
    scene.add(fill)
    const moodSpot = new THREE.PointLight(0xfbbf24, 0, 12)
    moodSpot.position.set(0, 4.8, 2.2)
    scene.add(moodSpot)

    // Textures
    const ballTex = createBallTexture()
    const jerseyTex = createJerseyFrontTexture(primaryColor, accentColor)
    const batTex = createBatStickerTexture(accentColor)

    // Vibrant cartoon materials
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4b684, roughness: 0.45, metalness: 0.0 })
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0x1e3352, roughness: 0.28, metalness: 0.18 })
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.25, metalness: 0.72 })
    const jerseyMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.42 })
    const jerseyFrontMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.42 })
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.35 })
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 })
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25 })
    const ballMat = new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.22, metalness: 0.08 })
    const batBladeMat = new THREE.MeshStandardMaterial({ map: batTex, roughness: 0.4 })
    const willowMat = new THREE.MeshStandardMaterial({ color: 0xebc284, roughness: 0.42 })
    const turfMat = new THREE.MeshStandardMaterial({ color: 0x0f5138, roughness: 0.85 })
    const pitchMat = new THREE.MeshStandardMaterial({ color: 0xd8b882, roughness: 0.9 })
    const tearMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 })

    // === MINI STADIUM CREASE STAGE ===
    const stage = new THREE.Group()
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.92, 0.22, 32), helmetMat)
    base.position.y = -0.15
    const turf = new THREE.Mesh(new THREE.CylinderGeometry(1.66, 1.66, 0.08, 32), turfMat)
    turf.position.y = -0.02
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.085, 2.2), pitchMat)
    pitch.position.set(0, -0.015, -0.08)
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.69, 0.055, 10, 48), accentMat)
    glowRing.rotation.x = Math.PI / 2
    glowRing.position.y = 0.02

    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.95, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }),
    )
    puddle.rotation.x = -Math.PI / 2
    puddle.position.y = 0.04

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 24),
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.35 }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.032

    stage.add(base, turf, pitch, glowRing, puddle, shadow)
    scene.add(stage)

    // === CHIBI CARTOON CRICKETER ROOT (Matches uploaded mascot!) ===
    const root = new THREE.Group()
    scene.add(root)

    // Wide athletic stance legs with white trousers + BIG chunky ribbed batting pads + sporty cleats
    const makeLeg = (side: -1 | 1) => {
      const p = new THREE.Group()
      p.position.set(side * 0.29, 0.94, 0)
      p.rotation.z = side * 0.14 // classic confident wide stance

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.22, 6, 12), whiteMat)
      thigh.position.y = -0.18
      addOutline(thigh, 1.07)

      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.18), jerseyMat)
      sideStripe.position.set(side * 0.15, -0.18, 0)

      // Chunky white batting pad with 3 vertical cane rolls & knee roll
      const padBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.2), whiteMat)
      padBase.position.set(0, -0.54, 0.08)
      addOutline(padBase, 1.06)
      for (const rx of [-0.095, 0, 0.095]) {
        const rib = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.34, 4, 8), whiteMat)
        rib.position.set(rx, -0.62, 0.185)
        p.add(rib)
      }
      const kneeRoll = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.11, 0.23), whiteMat)
      kneeRoll.position.set(0, -0.34, 0.095)
      addOutline(kneeRoll, 1.05)

      // Dark buckle straps behind pad
      for (const sy of [-0.46, -0.64]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.21), darkMat)
        strap.position.set(0, sy, 0.04)
        p.add(strap)
      }

      // Sporty white + team-accent spiked cricket cleat
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.42), whiteMat)
      shoe.position.set(0, -0.87, 0.1)
      addOutline(shoe, 1.06)
      const shoeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.055, 0.28), accentMat)
      shoeStripe.position.set(0, -0.86, 0.12)
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.04, 0.43), darkMat)
      sole.position.set(0, -0.94, 0.1)

      p.add(thigh, sideStripe, padBase, kneeRoll, shoe, shoeStripe, sole)
      return p
    }
    const leftLeg = makeLeg(-1)
    const rightLeg = makeLeg(1)
    root.add(leftLeg, rightLeg)

    // Pelvis (white cricket trousers waist)
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.24, 18), whiteMat)
    pelvis.position.set(0, 0.98, 0)
    addOutline(pelvis, 1.06)
    root.add(pelvis)

    // Compact athletic jersey torso with bat-and-ball chest crest & bright polo collar!
    const torsoGroup = new THREE.Group()
    torsoGroup.position.set(0, 1.08, 0)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.66, 20), jerseyFrontMat)
    torso.position.y = 0.33
    torso.rotation.y = -Math.PI / 2 // face chest emblem straight forward!
    addOutline(torso, 1.06)

    // Bright gold/accent folded polo collar
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.16), accentMat)
    collarL.position.set(-0.14, 0.64, 0.18)
    collarL.rotation.z = -0.35
    addOutline(collarL, 1.07)
    const collarR = collarL.clone()
    collarR.position.x = 0.14
    collarR.rotation.z = 0.35

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.16, 14), skinMat)
    neck.position.set(0, 0.72, 0)

    // Festive garland collar (visible on Win!)
    const garland = new THREE.Group()
    garland.position.set(0, 0.6, 0.14)
    const fMats = [
      new THREE.MeshStandardMaterial({ color: 0xf59e0b }),
      new THREE.MeshStandardMaterial({ color: 0xef4444 }),
      new THREE.MeshStandardMaterial({ color: 0xfde047 }),
    ]
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI * 0.9 + (i / 10) * Math.PI * 0.8
      const f = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), fMats[i % 3])
      f.position.set(Math.cos(a + Math.PI * 0.5) * 0.42, Math.sin(a + Math.PI * 0.5) * 0.36 - 0.16, 0.34)
      garland.add(f)
    }
    garland.visible = false

    torsoGroup.add(torso, collarL, collarR, neck, garland)
    root.add(torsoGroup)

    // === BIG EXPRESSIVE CARTOON HEAD + FULL BATTING HELMET & STEEL GRILLE ===
    const headGroup = new THREE.Group()
    headGroup.position.set(0, 1.24, 0)

    // Big adorable head sphere
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.49, 28, 22), skinMat)
    head.scale.set(1.02, 0.96, 0.98)
    addOutline(head, 1.055)

    // Cute ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), skinMat)
      ear.position.set(s * 0.48, -0.02, -0.02)
      addOutline(ear, 1.08)
      headGroup.add(ear)
    }

    // Full Navy Cartoon Batting Helmet Dome + Curved Brim + Side Guards
    const helmetDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat,
    )
    helmetDome.position.set(0, 0.08, -0.02)
    addOutline(helmetDome, 1.05)

    // Helmet curved front peak / brim
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.59, 0.07, 22, 1, false, -0.95, 1.9), helmetMat)
    brim.position.set(0, 0.18, 0.18)
    brim.rotation.x = 0.22
    addOutline(brim, 1.05)

    // Side Ear Flaps & metallic hinge bolts
    for (const s of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.28), helmetMat)
      flap.position.set(s * 0.52, -0.04, 0.04)
      addOutline(flap, 1.06)
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 12), steelMat)
      bolt.rotation.z = Math.PI / 2
      bolt.position.set(s * 0.57, 0.05, 0.08)
      headGroup.add(flap, bolt)
    }

    // Curved Steel Protective Wire Grille / Faceguard (Signature look from reference image!)
    const grilleGroup = new THREE.Group()
    grilleGroup.position.set(0, -0.1, 0.12)
    const barRadius = 0.017
    for (const gy of [0.1, -0.02, -0.14, -0.24]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.49, barRadius, 8, 24, Math.PI * 0.86), steelMat)
      arc.position.y = gy
      arc.rotation.x = Math.PI / 2
      arc.rotation.z = Math.PI * 0.07
      grilleGroup.add(arc)
    }
    for (const gx of [-0.26, -0.09, 0.09, 0.26]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(barRadius * 0.9, barRadius * 0.9, 0.38, 8), steelMat)
      strut.position.set(gx, -0.06, Math.sqrt(Math.max(0.02, 0.49 * 0.49 - gx * gx)) - 0.01)
      strut.rotation.x = 0.16
      grilleGroup.add(strut)
    }

    // BIG expressive cartoon eyes with bright sparkle highlights
    for (const s of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 16), whiteMat)
      ew.scale.set(0.88, 1.08, 0.65)
      ew.position.set(s * 0.18, 0.02, 0.43)
      addOutline(ew, 1.08)
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), darkMat)
      pu.position.set(s * 0.18, 0.015, 0.49)
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), whiteMat)
      shine.position.set(s * 0.16, 0.045, 0.54)
      headGroup.add(ew, pu, shine)
    }

    // Thick cartoon eyebrows
    const browGeo = new THREE.BoxGeometry(0.18, 0.042, 0.04)
    const browL = new THREE.Mesh(browGeo, darkMat)
    browL.position.set(-0.18, 0.165, 0.45)
    const browR = new THREE.Mesh(browGeo, darkMat)
    browR.position.set(0.18, 0.165, 0.45)

    // Cute cartoon button nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), skinMat)
    nose.position.set(0, -0.055, 0.49)

    // Big joyful open grin (white teeth + red tongue!) — flips to sad frown on CRY
    const smileGroup = new THREE.Group()
    smileGroup.position.set(0, -0.2, 0.425)
    const mouthBg = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16, Math.PI, Math.PI), redMat)
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.02), whiteMat)
    teeth.position.set(0, -0.028, 0.01)
    smileGroup.add(mouthBg, teeth)

    headGroup.add(head, helmetDome, brim, grilleGroup, browL, browR, nose, smileGroup)
    torsoGroup.add(headGroup)

    // === CHUNKY CARTOON ARMS + BATTING GLOVES ===
    const makeArm = (side: -1 | 1) => {
      const p = new THREE.Group()
      p.position.set(side * 0.46, 0.56, 0)
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.14, 6, 10), jerseyMat)
      sleeve.position.y = -0.1
      addOutline(sleeve, 1.07)
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.055, 12), accentMat)
      trim.position.y = -0.2
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.098, 0.24, 6, 10), skinMat)
      forearm.position.y = -0.36
      addOutline(forearm, 1.07)
      const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.085, 12), helmetMat)
      wristband.position.y = -0.5
      // Big chunky white padded batting glove
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), whiteMat)
      glove.scale.set(1.05, 1.05, 0.85)
      glove.position.set(0, -0.62, 0.04)
      addOutline(glove, 1.07)
      p.add(sleeve, trim, forearm, wristband, glove)
      return p
    }
    const leftArm = makeArm(-1) // Viewer's left = Character's RIGHT arm -> HOLDS OVERSIZED RED BALL!
    const rightArm = makeArm(1) // Viewer's right = Character's LEFT arm -> HOLDS WILLOW BAT!

    // === OVERSIZED SHINY RED STITCHED CRICKET BALL in raised hand (matching image!) ===
    const ballProp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 20), ballMat)
    ballProp.position.set(-0.08, -0.66, 0.2)
    addOutline(ballProp, 1.055)
    leftArm.add(ballProp)

    // === CHUNKY WILLOW CRICKET BAT with chevron sticker (matching image!) ===
    const batGroup = new THREE.Group()
    batGroup.position.set(0.06, -0.62, 0.08)
    batGroup.rotation.set(-0.22, 0, -0.28)
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.44, 12), redMat)
    handle.position.y = 0.16
    addOutline(handle, 1.08)
    const gripTop = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.08, 12), helmetMat)
    gripTop.position.y = -0.05
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.05, 0.12), [
      willowMat,
      willowMat,
      willowMat,
      willowMat,
      batBladeMat,
      willowMat,
    ])
    blade.position.y = 0.88
    addOutline(blade, 1.06)
    batGroup.add(handle, gripTop, blade)
    rightArm.add(batGroup)

    torsoGroup.add(leftArm, rightArm)

    // Confetti & tears
    const confColors = [0xfbbf24, 0x38bdf8, 0xef4444, 0xffffff, 0x14b8a6]
    const confetti = Array.from({ length: 28 }, (_, i) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.09, 0.03),
        new THREE.MeshBasicMaterial({ color: confColors[i % confColors.length] }),
      )
      m.visible = false
      scene.add(m)
      return { mesh: m, angle: (i / 28) * Math.PI * 2, speed: 0.7 + (i % 5) * 0.18, radius: 0.9 + (i % 4) * 0.3, offset: (i * 0.33) % 1 }
    })
    const tears = Array.from({ length: 16 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), tearMat)
      m.scale.set(0.8, 1.45, 0.8)
      m.visible = false
      scene.add(m)
      return { mesh: m, side: i % 2 === 0 ? -1 : 1, phase: i / 16 }
    })

    // Drag to rotate horizontally
    let dragging = false
    let prevX = 0
    let userYaw = 0
    const onDown = (e: PointerEvent) => { dragging = true; prevX = e.clientX }
    const onMove = (e: PointerEvent) => {
      if (!dragging) return
      userYaw += (e.clientX - prevX) * 0.012
      prevX = e.clientX
    }
    const onUp = () => { dragging = false }
    renderer.domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)

    const resizeObs = new ResizeObserver(() => {
      if (!container) return
      const w = container.clientWidth || 320
      camera.aspect = w / effHeight
      camera.updateProjectionMatrix()
      renderer.setSize(w, effHeight)
    })
    resizeObs.observe(container)

    let raf = 0
    const clock = new THREE.Clock()

    const animate = () => {
      raf = requestAnimationFrame(animate)
      const t = clock.getElapsedTime()
      const m = moodRef.current

      root.rotation.set(0, userYaw, 0)
      root.position.set(0, 0, 0)
      batGroup.position.set(0.06, -0.62, 0.08)
      batGroup.rotation.set(-0.22, 0, -0.28)
      ballProp.rotation.y = t * 1.4

      if (m === 'DANCE') {
        const we = winEmoteRef.current
        const beat = t * 9.5

        if (we === 'SPIN_HERO') {
          root.position.y = Math.abs(Math.sin(beat * 0.7)) * 0.42
          root.rotation.y = userYaw + t * 3.2
          leftArm.rotation.set(-0.5, 0, -2.4)
          rightArm.rotation.set(-0.5, 0, 2.4)
          leftLeg.rotation.x = Math.sin(beat) * 0.32
          rightLeg.rotation.x = -Math.sin(beat) * 0.32
        } else if (we === 'BAT_SALUTE' || we === 'TROPHY_LIFT') {
          root.position.y = Math.abs(Math.sin(beat * 0.5)) * 0.22
          root.rotation.y = userYaw + Math.sin(t * 2.4) * 0.32
          leftArm.rotation.set(-2.3 + Math.sin(beat) * 0.28, 0, -0.65)
          rightArm.rotation.set(-2.35 + Math.cos(beat) * 0.22, 0, 0.45)
          leftLeg.rotation.x = 0
          rightLeg.rotation.x = 0
        } else if (we === 'WINDMILL_ARM') {
          root.position.y = Math.abs(Math.sin(beat * 0.8)) * 0.26
          root.position.x = Math.sin(beat * 0.4) * 0.28
          leftArm.rotation.set(t * 6.5, 0, -1.0)
          rightArm.rotation.set(-t * 6.5, 0, 1.0)
          leftLeg.rotation.x = Math.sin(beat) * 0.36
          rightLeg.rotation.x = -Math.sin(beat) * 0.36
        } else if (we === 'DISCO_SWAY' || we === 'FLAG_MARCH') {
          root.position.y = Math.abs(Math.sin(beat * 0.6)) * 0.22
          root.position.x = Math.sin(beat * 0.45) * 0.34
          torsoGroup.rotation.set(0, Math.sin(beat * 0.45) * 0.25, Math.sin(beat * 0.45) * 0.16)
          leftArm.rotation.set(-2.15 + Math.sin(beat) * 0.35, 0, -0.95)
          rightArm.rotation.set(-0.6 + Math.cos(beat) * 0.35, 0, 1.35)
          leftLeg.rotation.x = Math.sin(beat * 0.5) * 0.35
          rightLeg.rotation.x = -Math.sin(beat * 0.5) * 0.35
        } else {
          // Energetic joyful jump celebration holding ball & bat high!
          root.position.y = Math.abs(Math.sin(beat)) * 0.36
          root.position.x = Math.sin(beat * 0.5) * 0.28
          root.rotation.y = userYaw + Math.sin(beat * 0.5) * 0.36
          torsoGroup.rotation.set(-0.05, Math.sin(beat) * 0.18, Math.sin(beat * 0.5) * 0.14)
          headGroup.rotation.set(-0.06, 0, -Math.sin(beat * 0.5) * 0.16)
          leftArm.rotation.set(-2.15 + Math.sin(beat) * 0.35, 0, -0.82)
          rightArm.rotation.set(-1.3 + Math.cos(beat) * 0.4, 0, 1.25)
          leftLeg.rotation.x = Math.sin(beat) * 0.48
          rightLeg.rotation.x = -Math.sin(beat) * 0.48
        }

        smileGroup.rotation.z = 0
        smileGroup.position.y = -0.2
        browL.rotation.z = 0.18
        browR.rotation.z = -0.18
        garland.visible = true
        moodSpot.color.setHex(Math.sin(beat * 0.5) > 0 ? 0xfbbf24 : 0x38bdf8)
        moodSpot.intensity = 3.2
        glowRing.scale.setScalar(1 + Math.abs(Math.sin(beat)) * 0.08)
        shadow.scale.setScalar(Math.max(0.58, 1 - root.position.y * 0.42))
        ;(puddle.material as THREE.MeshBasicMaterial).opacity = 0
        confetti.forEach((c) => {
          c.mesh.visible = true
          const prog = (t * c.speed * 0.6 + c.offset) % 1
          const a = c.angle + t * 1.8
          c.mesh.position.set(Math.cos(a) * c.radius, 3.8 - prog * 3.7, Math.sin(a) * c.radius)
          c.mesh.rotation.set(t * 4 + c.offset, t * 5, 0)
        })
        tears.forEach((d) => { d.mesh.visible = false })
      } else if (m === 'CRY') {
        const le = loseEmoteRef.current
        if (le === 'DROP_BAT_KNEEL') {
          root.position.y = -0.34
          leftLeg.rotation.x = 1.4
          rightLeg.rotation.x = 1.4
          torsoGroup.rotation.set(0.35, 0, Math.sin(t * 3) * 0.04)
          headGroup.rotation.set(0.4, 0, Math.sin(t * 2.4) * 0.08)
          leftArm.rotation.set(-1.7, 0, -0.35)
          rightArm.rotation.set(-0.3, 0, 0.55)
          batGroup.position.set(0.48, -0.22, 0.48)
          batGroup.rotation.set(Math.PI * 0.48, 0.2, 1.35)
        } else if (le === 'POUND_PITCH') {
          root.position.y = -0.36
          leftLeg.rotation.x = 1.42
          rightLeg.rotation.x = 1.42
          torsoGroup.rotation.set(0.48 + Math.sin(t * 8) * 0.08, 0, 0)
          headGroup.rotation.set(0.34, 0, Math.sin(t * 6) * 0.1)
          leftArm.rotation.set(-0.98 - Math.abs(Math.sin(t * 8.5)) * 0.5, 0, -0.2)
          rightArm.rotation.set(-0.98 - Math.abs(Math.cos(t * 8.5)) * 0.5, 0, 0.2)
        } else if (le === 'COLLAPSE_BACK' || le === 'DRAMATIC_FAINT') {
          root.position.y = -0.28
          root.rotation.x = -0.52
          torsoGroup.rotation.set(0.1, 0, 0)
          headGroup.rotation.set(0.24, Math.sin(t * 5) * 0.16, 0)
          leftArm.rotation.set(-1.1, 0, -1.2)
          rightArm.rotation.set(-1.1, 0, 1.2)
          leftLeg.rotation.x = 0.72
          rightLeg.rotation.x = 0.65
        } else {
          // Kneel & forehead tap
          root.position.y = -0.34
          leftLeg.rotation.x = 1.38
          rightLeg.rotation.x = 1.38
          torsoGroup.rotation.set(0.38, 0, Math.sin(t * 14) * 0.03)
          headGroup.rotation.set(0.36 + Math.sin(t * 7.2) * 0.1, 0, Math.sin(t * 5) * 0.08)
          rightArm.rotation.set(-2.35 + Math.sin(t * 9.5) * 0.28, 0, 0.52)
          leftArm.rotation.set(-1.7, 0, -0.38)
        }

        smileGroup.rotation.z = Math.PI
        smileGroup.position.y = -0.26
        browL.rotation.z = 0.38
        browR.rotation.z = -0.38
        garland.visible = false
        moodSpot.color.setHex(0x38bdf8)
        moodSpot.intensity = 2.4
        shadow.scale.setScalar(1.08)
        ;(puddle.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(t * 3) * 0.08
        confetti.forEach((c) => { c.mesh.visible = false })
        tears.forEach((d) => {
          d.mesh.visible = true
          const prog = (t * 1.45 + d.phase) % 1
          d.mesh.position.set(d.side * (0.2 + prog * 0.42), 1.85 - prog * 1.82, 0.58 + prog * 0.25)
        })
      } else {
        // EXACT iconic reference pose: Right hand raised holding big red ball, left hand holding bat upright!
        root.position.y = Math.sin(t * 2.4) * 0.04
        root.rotation.y = userYaw + Math.sin(t * 0.9) * 0.16
        torsoGroup.rotation.set(0, 0, Math.sin(t * 1.2) * 0.02)
        headGroup.rotation.set(0, Math.sin(t * 1.4) * 0.1, 0)
        leftArm.rotation.set(-0.35, 0, -2.05 + Math.sin(t * 2.4) * 0.06) // Raised holding big red ball!
        rightArm.rotation.set(-0.15, 0, 0.85 - Math.sin(t * 2.4) * 0.05) // Gripping upright willow bat!
        leftLeg.rotation.x = 0
        rightLeg.rotation.x = 0
        smileGroup.rotation.z = 0
        smileGroup.position.y = -0.2
        browL.rotation.z = 0.08
        browR.rotation.z = -0.08
        garland.visible = false
        moodSpot.intensity = 0.8
        ;(puddle.material as THREE.MeshBasicMaterial).opacity = 0
        confetti.forEach((c) => { c.mesh.visible = false })
        tears.forEach((d) => { d.mesh.visible = false })
      }

      renderer.render(scene, camera)
    }

    animate()

    return () => {
      cancelAnimationFrame(raf)
      resizeObs.disconnect()
      renderer.domElement.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      ballTex.dispose()
      jerseyTex.dispose()
      batTex.dispose()
      renderer.dispose()
    }
  }, [archetype, primaryColor, secondaryColor, accentColor, effHeight])

  const moodLabel =
    mood === 'DANCE'
      ? 'Victory!'
      : mood === 'CRY'
        ? 'Defeated'
        : mood === 'DRAW'
          ? 'Honours Even'
          : 'Ready'
  const moodBadgeClass =
    mood === 'DANCE'
      ? 'bg-gold text-war'
      : mood === 'CRY'
        ? 'bg-cherry text-white'
        : mood === 'DRAW'
          ? 'bg-cyan text-war'
          : 'bg-war-elevated text-text-muted'

  return (
    <div className="war-panel chamfer overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-war-border/70">
        <div className="min-w-0">
          <p className="font-display text-sm font-bold uppercase tracking-wider text-text-primary truncate">{name}</p>
          {!compact && <p className="text-[11px] text-text-muted truncate">{teamName}</p>}
        </div>
        <span className={`px-2.5 py-0.5 text-[10px] font-display font-bold uppercase tracking-wider shrink-0 rounded-full ${moodBadgeClass}`}>
          {moodLabel}
        </span>
      </div>

      {webglError ? (
        <div className="flex flex-col items-center justify-center text-center p-4" style={{ height: effHeight }}>
          <div className="h-16 w-16 rounded-full flex items-center justify-center font-display text-lg font-bold text-war mb-2" style={{ backgroundColor: primaryColor }}>
            {mood === 'DANCE' ? 'WIN' : mood === 'CRY' ? 'SOB' : 'XI'}
          </div>
          <p className="text-xs text-text-muted">3D WebGL unavailable — {moodLabel}</p>
        </div>
      ) : (
        <div
          ref={containerRef}
          style={{ height: effHeight }}
          className="w-full cursor-grab active:cursor-grabbing relative touch-pan-y"
          aria-label={`3D cartoon cricket mascot ${name} for ${teamName}, currently ${moodLabel}`}
          title="Drag left/right to rotate"
        />
      )}
    </div>
  )
}
