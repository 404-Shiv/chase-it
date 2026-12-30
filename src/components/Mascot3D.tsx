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
  compact?: boolean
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
  height = 270,
  compact = false,
}: Mascot3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const moodRef = useRef<MascotMood>(mood)
  const winEmoteRef = useRef<WinEmote>(winEmote)
  const loseEmoteRef = useRef<LoseEmote>(loseEmote)
  const [webglError, setWebglError] = useState(false)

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
    renderer.setSize(width, height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50)
    camera.position.set(0, 1.9, 6.1)
    camera.lookAt(0, 1.2, 0)

    // Warm realistic stadium floodlight lighting
    scene.add(new THREE.HemisphereLight(0xf8fafc, 0x0c1b15, 1.3))
    const key = new THREE.DirectionalLight(0xffffff, 2.05)
    key.position.set(3.2, 6.5, 4.8)
    scene.add(key)
    const rimL = new THREE.PointLight(new THREE.Color(primaryColor), 3.2, 14)
    rimL.position.set(-3.0, 2.8, -2.5)
    scene.add(rimL)
    const rimR = new THREE.PointLight(new THREE.Color(accentColor), 2.2, 14)
    rimR.position.set(3.0, 2.5, -2.0)
    scene.add(rimR)
    const moodSpot = new THREE.PointLight(0x19c37d, 0, 12)
    moodSpot.position.set(0, 4.6, 2.0)
    scene.add(moodSpot)

    // === MATERIALS (Human cricketer skin + team jersey + gear) ===
    const skinTones = [0xc98f66, 0xb87a52, 0xd8a37c, 0xa86c48]
    const skinColor = skinTones[archetype.length % skinTones.length]
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.58, metalness: 0.02 })
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1614, roughness: 0.72 })
    const primaryMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.36, metalness: 0.08 })
    const secondaryMat = new THREE.MeshStandardMaterial({ color: secondaryColor, roughness: 0.45, metalness: 0.06 })
    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3, metalness: 0.25 })
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.48 })
    const turfMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.88 })
    const pitchMat = new THREE.MeshStandardMaterial({ color: 0xd6b57c, roughness: 0.9 })
    const willowMat = new THREE.MeshStandardMaterial({ color: 0xe3b97a, roughness: 0.52 })
    const tearMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.1 })

    // === CRICKET PITCH STAGE + MINI STUMPS ===
    const stage = new THREE.Group()
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.98, 0.24, 32), darkMat)
    base.position.y = -0.16
    const turf = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.72, 0.08, 32), turfMat)
    turf.position.y = -0.02
    const pitch = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.09, 2.4), pitchMat)
    pitch.position.set(0, -0.015, -0.1)
    const crease = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.095, 0.055), whiteMat)
    crease.position.set(0, -0.012, 0.72)
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.052, 10, 48), primaryMat)
    glowRing.rotation.x = Math.PI / 2
    glowRing.position.y = 0.02

    const stumps = new THREE.Group()
    stumps.position.set(0, 0.02, -0.96)
    for (const sx of [-0.18, 0, 0.18]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), willowMat)
      s.position.set(sx, 0.45, 0)
      stumps.add(s)
    }
    const bails = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.04), accentMat)
    bails.position.set(0, 0.92, 0)
    stumps.add(bails)

    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 }),
    )
    puddle.rotation.x = -Math.PI / 2
    puddle.position.y = 0.04

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 24),
      new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.4 }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.035

    stage.add(base, turf, pitch, crease, glowRing, stumps, puddle, shadow)
    scene.add(stage)

    // === REAL HUMAN CRICKET PLAYER ROOT ===
    const root = new THREE.Group()
    scene.add(root)

    // Articulated human legs wearing team trousers + white batting pads + cleats
    const makeLeg = (x: number) => {
      const p = new THREE.Group()
      p.position.set(x, 0.96, 0)
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.28, 6, 12), secondaryMat)
      thigh.position.y = -0.22
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), whiteMat)
      knee.position.set(0, -0.44, 0.06)
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.3, 6, 10), secondaryMat)
      shin.position.y = -0.62
      // White cricket batting pad on shin
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.16), whiteMat)
      pad.position.set(0, -0.58, 0.09)
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.18), accentMat)
      strap.position.set(0, -0.49, 0.09)
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.38), whiteMat)
      shoe.position.set(0, -0.88, 0.09)
      const cleatAccent = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.045, 0.34), primaryMat)
      cleatAccent.position.set(0, -0.92, 0.09)
      p.add(thigh, knee, shin, pad, strap, shoe, cleatAccent)
      return p
    }
    const leftLeg = makeLeg(-0.2)
    const rightLeg = makeLeg(0.2)
    root.add(leftLeg, rightLeg)

    // Waist / Trousers top + Team Belt
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.37, 0.28, 16), secondaryMat)
    pelvis.position.set(0, 1.0, 0)
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.065, 16), accentMat)
    belt.position.set(0, 1.12, 0)
    root.add(pelvis, belt)

    // Athletic Human Torso wearing crisp team cricket jersey
    const torsoGroup = new THREE.Group()
    torsoGroup.position.set(0, 1.16, 0)
    const jersey = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.8, 18), primaryMat)
    jersey.position.y = 0.4
    // Collar + V-neck placket
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 16), secondaryMat)
    collar.rotation.x = Math.PI / 2
    collar.position.y = 0.8
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.05), accentMat)
    placket.position.set(0, 0.66, 0.36)
    // Chest stripe + sponsor-style geometric band + crest badge
    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.56), accentMat)
    chestBand.position.set(0, 0.42, 0.08)
    const crest = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), whiteMat)
    crest.position.set(-0.18, 0.58, 0.385)
    const crestDot = new THREE.Mesh(new THREE.CircleGeometry(0.065, 12), secondaryMat)
    crestDot.position.set(-0.18, 0.58, 0.39)
    // Side athletic panels
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.34), secondaryMat)
    sideL.position.set(-0.37, 0.4, 0)
    const sideR = sideL.clone()
    sideR.position.x = 0.37

    // Neck (human skin)
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 12), skinMat)
    neck.position.set(0, 0.88, 0)

    // Festive TN election marigold garland collar (visible on Win!)
    const garland = new THREE.Group()
    garland.position.set(0, 0.72, 0.15)
    const flowerMats = [
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.3 }),
    ]
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI * 0.9 + (i / 12) * Math.PI * 0.8
      const f = new THREE.Mesh(new THREE.DodecahedronGeometry(0.082, 0), flowerMats[i % 3])
      f.position.set(Math.cos(a + Math.PI * 0.5) * 0.4, Math.sin(a + Math.PI * 0.5) * 0.42 - 0.16, 0.34)
      garland.add(f)
    }
    garland.visible = false

    torsoGroup.add(jersey, collar, placket, chestBand, crest, crestDot, sideL, sideR, neck, garland)
    root.add(torsoGroup)

    // === REAL HUMAN HEAD + HAIR + TEAM CRICKET CAP ===
    const headGroup = new THREE.Group()
    headGroup.position.set(0, 1.24, 0)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 22, 18), skinMat)
    head.scale.set(0.95, 1.08, 1.0)
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.26), skinMat)
    jaw.position.set(0, -0.18, 0.08)
    // Ears
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), skinMat)
    earL.position.set(-0.3, 0.0, 0)
    const earR = earL.clone()
    earR.position.x = 0.3
    // Nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 6), skinMat)
    nose.position.set(0, -0.02, 0.32)
    nose.rotation.x = Math.PI * 0.55
    // Styled Hair + Team Cricket Cap
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.325, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat)
    hair.position.set(0, 0.05, -0.02)
    const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.335, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), primaryMat)
    capCrown.position.set(0, 0.08, 0)
    const capPeak = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.28), secondaryMat)
    capPeak.position.set(0, 0.12, 0.3)
    capPeak.rotation.x = 0.12
    const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), accentMat)
    capButton.position.set(0, 0.42, 0)

    // Eyes with specular catchlights + expressive brows + mouth
    for (const side of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), whiteMat)
      ew.position.set(side * 0.11, 0.03, 0.275)
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), darkMat)
      pu.position.set(side * 0.11, 0.03, 0.318)
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), whiteMat)
      gl.position.set(side * 0.1, 0.045, 0.342)
      headGroup.add(ew, pu, gl)
    }
    const browGeo = new THREE.BoxGeometry(0.11, 0.028, 0.035)
    const browL = new THREE.Mesh(browGeo, hairMat)
    browL.position.set(-0.115, 0.105, 0.305)
    const browR = new THREE.Mesh(browGeo, hairMat)
    browR.position.set(0.115, 0.105, 0.305)

    // Subtle beard/mustache accent line + expressive mouth
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 8, 14, Math.PI), darkMat)
    mouth.position.set(0, -0.14, 0.295)
    mouth.rotation.z = Math.PI

    headGroup.add(head, jaw, earL, earR, nose, hair, capCrown, capPeak, capButton, browL, browR, mouth)
    torsoGroup.add(headGroup)

    // === HUMAN ARMS (short-sleeve jersey + skin forearm + batting glove) ===
    const makeArm = (side: -1 | 1) => {
      const p = new THREE.Group()
      p.position.set(side * 0.5, 0.72, 0)
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.18, 6, 10), primaryMat)
      sleeve.position.y = -0.1
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.045, 10), accentMat)
      trim.position.y = -0.2
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.32, 6, 10), skinMat)
      forearm.position.y = -0.4
      const wristband = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 10), secondaryMat)
      wristband.position.y = -0.58
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), whiteMat)
      glove.position.set(0, -0.66, 0.03)
      p.add(sleeve, trim, forearm, wristband, glove)
      return p
    }
    const leftArm = makeArm(-1)
    const rightArm = makeArm(1)

    // Willow Cricket Bat in right hand
    const batGroup = new THREE.Group()
    batGroup.position.set(0.06, -0.66, 0.12)
    batGroup.rotation.x = -0.55
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), darkMat)
    handle.position.y = 0.18
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8), accentMat)
    grip.position.y = 0.14
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.055), willowMat)
    blade.position.y = 0.7
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.62, 0.075), willowMat)
    spine.position.set(0, 0.68, -0.02)
    batGroup.add(handle, grip, blade, spine)
    rightArm.add(batGroup)

    // Waving Team Flag in left hand (for Victory!)
    const flagGroup = new THREE.Group()
    flagGroup.position.set(-0.06, -0.62, 0.1)
    flagGroup.rotation.x = -0.35
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.45, 8), whiteMat)
    pole.position.y = 0.68
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.025), primaryMat)
    cloth.position.set(-0.34, 1.15, 0)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.03), accentMat)
    stripe.position.set(-0.34, 1.15, 0)
    flagGroup.add(pole, cloth, stripe)
    flagGroup.visible = false
    leftArm.add(flagGroup)

    torsoGroup.add(leftArm, rightArm)

    // Floating trophy beside winning player
    const trophy = new THREE.Group()
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.1, 0.34, 14), accentMat)
    cup.position.y = 0.28
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.22, 10), accentMat)
    stem.position.y = 0.06
    trophy.add(cup, stem)
    trophy.position.set(-1.18, 1.75, 0.28)
    trophy.visible = false
    root.add(trophy)

    // Confetti & tears
    const confColors = [0xf59e0b, 0x19c37d, 0x38bdf8, 0xffffff, 0xec4899]
    const confetti = Array.from({ length: 30 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.03), new THREE.MeshBasicMaterial({ color: confColors[i % confColors.length] }))
      m.visible = false
      scene.add(m)
      return { mesh: m, angle: (i / 30) * Math.PI * 2, speed: 0.7 + (i % 5) * 0.18, radius: 0.8 + (i % 4) * 0.32, offset: (i * 0.33) % 1 }
    })
    const tears = Array.from({ length: 18 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), tearMat)
      m.scale.set(0.75, 1.5, 0.75)
      m.visible = false
      scene.add(m)
      return { mesh: m, side: i % 2 === 0 ? -1 : 1, phase: i / 18 }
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
      camera.aspect = w / height
      camera.updateProjectionMatrix()
      renderer.setSize(w, height)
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
      batGroup.position.set(0.06, -0.66, 0.12)
      batGroup.rotation.set(-0.55, 0, 0)

      if (m === 'DANCE') {
        const we = winEmoteRef.current
        const beat = t * 9.8

        if (we === 'SPIN_HERO') {
          root.position.y = Math.abs(Math.sin(beat * 0.7)) * 0.44
          root.rotation.y = userYaw + t * 3.4
          torsoGroup.rotation.set(-0.06, 0, Math.sin(beat) * 0.1)
          headGroup.rotation.set(-0.08, 0, 0)
          leftArm.rotation.set(-0.2, 0, -2.5)
          rightArm.rotation.set(-0.2, 0, 2.5)
          leftLeg.rotation.x = Math.sin(beat) * 0.35
          rightLeg.rotation.x = -Math.sin(beat) * 0.35
        } else if (we === 'BAT_SALUTE') {
          root.position.y = Math.abs(Math.sin(beat * 0.5)) * 0.18
          root.rotation.y = userYaw + Math.sin(t * 2.2) * 0.35
          torsoGroup.rotation.set(-0.05, Math.sin(t * 2.2) * 0.22, 0)
          headGroup.rotation.set(-0.1, Math.sin(t * 2.2) * 0.18, 0)
          rightArm.rotation.set(-2.3 + Math.sin(t * 5) * 0.22, 0, 0.6)
          leftArm.rotation.set(-0.4 + Math.sin(beat) * 0.18, 0, -1.45)
          leftLeg.rotation.x = 0
          rightLeg.rotation.x = 0
        } else if (we === 'ROAR_STOMP') {
          const stomp = Math.abs(Math.sin(beat * 0.75))
          root.position.y = stomp * 0.3
          root.rotation.y = userYaw + Math.sin(beat * 0.35) * 0.25
          torsoGroup.rotation.set(-0.12 + stomp * 0.18, 0, Math.sin(beat * 0.5) * 0.14)
          headGroup.rotation.set(-0.22, 0, Math.sin(beat) * 0.16)
          leftArm.rotation.set(-1.3, 0, -1.85 + stomp * 0.42)
          rightArm.rotation.set(-1.3, 0, 1.85 - stomp * 0.42)
          leftLeg.rotation.x = Math.sin(beat * 0.75) * 0.7
          rightLeg.rotation.x = -Math.sin(beat * 0.75) * 0.7
        } else if (we === 'WINDMILL_ARM') {
          root.position.y = Math.abs(Math.sin(beat * 0.8)) * 0.28
          root.position.x = Math.sin(beat * 0.4) * 0.3
          torsoGroup.rotation.set(0, Math.sin(beat * 0.4) * 0.28, Math.sin(beat * 0.4) * 0.18)
          headGroup.rotation.set(-0.08, 0, -Math.sin(beat * 0.4) * 0.18)
          leftArm.rotation.set(t * 7.2, 0, -1.15)
          rightArm.rotation.set(-t * 7.2, 0, 1.15)
          leftLeg.rotation.x = Math.sin(beat) * 0.38
          rightLeg.rotation.x = -Math.sin(beat) * 0.38
        } else if (we === 'DISCO_SWAY') {
          root.position.y = Math.abs(Math.sin(beat * 0.6)) * 0.22
          root.position.x = Math.sin(beat * 0.45) * 0.38
          torsoGroup.rotation.set(0, Math.sin(beat * 0.45) * 0.32, Math.sin(beat * 0.45) * 0.22)
          headGroup.rotation.set(0, -Math.sin(beat * 0.45) * 0.22, -Math.sin(beat * 0.45) * 0.16)
          rightArm.rotation.set(-2.2, 0, 0.85 + Math.sin(beat * 0.9) * 0.38)
          leftArm.rotation.set(-0.4, 0, -0.85 - Math.sin(beat * 0.9) * 0.38)
          leftLeg.rotation.x = Math.sin(beat * 0.45) * 0.3
          rightLeg.rotation.x = -Math.sin(beat * 0.45) * 0.3
        } else if (we === 'FLAG_MARCH' || we === 'FIST_PUMP' || we === 'DOUBLE_HOP' || we === 'TROPHY_LIFT') {
          root.position.y = we === 'DOUBLE_HOP' ? Math.abs(Math.sin(beat * 1.15)) * 0.48 : Math.abs(Math.sin(beat * 0.8)) * 0.3
          root.position.x = we === 'FLAG_MARCH' ? Math.sin(t * 2.6) * 0.42 : 0
          root.rotation.y = userYaw + Math.sin(t * 3.0) * 0.35
          torsoGroup.rotation.set(-0.04, Math.sin(beat * 0.5) * 0.16, Math.sin(beat * 0.5) * 0.14)
          headGroup.rotation.set(-0.08, 0, -Math.sin(beat * 0.5) * 0.16)
          leftArm.rotation.set(-2.35 + Math.sin(beat) * 0.4, 0, -0.6)
          rightArm.rotation.set(we === 'TROPHY_LIFT' ? -2.65 : -2.05 + Math.cos(beat) * 0.55, 0, 0.6)
          leftLeg.rotation.x = Math.sin(beat) * 0.58
          rightLeg.rotation.x = -Math.sin(beat) * 0.58
        } else {
          // TN Election-style Kuthu Dance!
          root.position.y = Math.abs(Math.sin(beat)) * 0.38
          root.position.x = Math.sin(beat * 0.5) * 0.36
          root.rotation.y = userYaw + Math.sin(beat * 0.5) * 0.42
          torsoGroup.rotation.set(Math.abs(Math.sin(beat)) * 0.1 - 0.04, Math.sin(beat) * 0.22, Math.sin(beat * 0.5) * 0.2)
          headGroup.rotation.set(-0.08 + Math.sin(beat * 2) * 0.08, 0, -Math.sin(beat * 0.5) * 0.22)
          leftArm.rotation.set(Math.cos(beat) * 0.42 - 0.2, 0, -2.3 + Math.sin(beat) * 0.6)
          rightArm.rotation.set(Math.sin(beat) * 0.42 - 0.2, 0, 2.3 - Math.cos(beat) * 0.6)
          leftLeg.rotation.x = Math.sin(beat) * 0.54
          rightLeg.rotation.x = -Math.sin(beat) * 0.54
        }

        cloth.rotation.y = Math.sin(beat * 1.5) * 0.35
        mouth.rotation.z = Math.PI
        mouth.position.y = -0.14
        browL.rotation.z = 0.18
        browR.rotation.z = -0.18
        garland.visible = true
        flagGroup.visible = true
        trophy.visible = true
        trophy.rotation.y = t * 2.8
        trophy.position.y = 1.75 + Math.sin(beat * 0.5) * 0.15
        moodSpot.color.setHex(Math.sin(beat * 0.5) > 0 ? 0xf59e0b : 0x19c37d)
        moodSpot.intensity = 3.9
        glowRing.scale.setScalar(1 + Math.abs(Math.sin(beat)) * 0.09)
        shadow.scale.setScalar(Math.max(0.55, 1 - root.position.y * 0.45))
        ;(puddle.material as THREE.MeshBasicMaterial).opacity = 0

        confetti.forEach((c) => {
          c.mesh.visible = true
          const prog = (t * c.speed * 0.65 + c.offset) % 1
          const a = c.angle + t * 1.9
          c.mesh.position.set(Math.cos(a) * c.radius * (0.9 + prog * 0.35), 3.7 - prog * 3.6, Math.sin(a) * c.radius * (0.9 + prog * 0.35))
          c.mesh.rotation.set(t * 5 + c.offset, t * 6, 0)
        })
        tears.forEach((d) => { d.mesh.visible = false })
      } else if (m === 'CRY') {
        const le = loseEmoteRef.current
        if (le === 'KNEEL_HEAD_HIT') {
          // Kneels onto pitch & repeatedly hits forehead in disbelief ("aiyo!")
          root.position.y = -0.42
          leftLeg.rotation.x = 1.48
          rightLeg.rotation.x = 1.48
          torsoGroup.rotation.set(0.45, 0, Math.sin(t * 14) * 0.04)
          headGroup.rotation.set(0.44 + Math.sin(t * 7.8) * 0.14, 0, Math.sin(t * 5) * 0.09)
          rightArm.rotation.set(-2.5 + Math.sin(t * 10.5) * 0.38, 0, 0.58 + Math.sin(t * 10.5) * 0.25)
          leftArm.rotation.set(-1.78, 0, -0.48)
        } else if (le === 'POUND_PITCH') {
          root.position.y = -0.44
          leftLeg.rotation.x = 1.5
          rightLeg.rotation.x = 1.5
          torsoGroup.rotation.set(0.58 + Math.sin(t * 8) * 0.08, 0, 0)
          headGroup.rotation.set(0.38, 0, Math.sin(t * 6) * 0.1)
          leftArm.rotation.set(-0.98 - Math.abs(Math.sin(t * 8.5)) * 0.55, 0, -0.2)
          rightArm.rotation.set(-0.98 - Math.abs(Math.cos(t * 8.5)) * 0.55, 0, 0.2)
        } else if (le === 'DROP_BAT_KNEEL') {
          root.position.y = -0.42
          leftLeg.rotation.x = 1.48
          rightLeg.rotation.x = 1.48
          torsoGroup.rotation.set(0.4, 0, Math.sin(t * 3) * 0.05)
          headGroup.rotation.set(0.5, 0, Math.sin(t * 2.4) * 0.07)
          leftArm.rotation.set(-1.7, 0, -0.42)
          rightArm.rotation.set(-0.35, 0, 0.62)
          batGroup.position.set(0.6, -0.2, 0.52)
          batGroup.rotation.set(Math.PI * 0.48, 0.2, 1.35)
        } else if (le === 'COLLAPSE_BACK') {
          const fall = Math.min(1, (Math.sin(t * 1.1) * 0.5 + 0.5) * 1.3)
          root.position.y = -0.28 - fall * 0.2
          root.rotation.x = -0.58 - fall * 0.4
          torsoGroup.rotation.set(0.1, 0, 0)
          headGroup.rotation.set(0.28, Math.sin(t * 5) * 0.14, 0)
          leftArm.rotation.set(-1.2, 0, -1.5)
          rightArm.rotation.set(-1.2, 0, 1.5)
          leftLeg.rotation.x = 0.85
          rightLeg.rotation.x = 0.72
        } else if (le === 'DRAMATIC_FAINT') {
          root.position.y = -0.32
          root.rotation.z = Math.sin(t * 1.5) * 0.32 + 0.85
          torsoGroup.rotation.set(0.15, 0, 0.2)
          headGroup.rotation.set(0.25, Math.sin(t * 6) * 0.22, 0.2)
          leftArm.rotation.set(-1.55, 0, -0.85)
          rightArm.rotation.set(-0.55, 0, 1.15)
          leftLeg.rotation.x = 0.4
          rightLeg.rotation.x = -0.2
        } else if (le === 'HEAD_SHAKE_SOB') {
          root.position.y = -0.24
          leftLeg.rotation.x = 0.9
          rightLeg.rotation.x = 0.9
          torsoGroup.rotation.set(0.36, 0, Math.sin(t * 14) * 0.03)
          headGroup.rotation.set(0.28, Math.sin(t * 8.5) * 0.4, Math.sin(t * 4.5) * 0.1)
          leftArm.rotation.set(-1.75, 0, -0.45)
          rightArm.rotation.set(-1.75, 0, 0.45)
        } else if (le === 'COVER_EYES_ROCK') {
          root.position.y = -0.4
          leftLeg.rotation.x = 1.44
          rightLeg.rotation.x = 1.44
          torsoGroup.rotation.set(0.4 + Math.sin(t * 3.8) * 0.15, 0, Math.sin(t * 2.5) * 0.1)
          headGroup.rotation.set(0.36, 0, 0)
          leftArm.rotation.set(-1.85, 0, -0.28)
          rightArm.rotation.set(-1.85, 0, 0.28)
        } else {
          root.position.y = -0.34
          leftLeg.rotation.x = 1.25
          rightLeg.rotation.x = 1.25
          torsoGroup.rotation.set(0.44, 0, Math.sin(t * 12) * 0.025)
          headGroup.rotation.set(0.42 + Math.sin(t * 9) * 0.05, 0, Math.sin(t * 4) * 0.07)
          leftArm.rotation.set(-1.72, 0, -0.42)
          rightArm.rotation.set(-2.0, 0, 0.3)
        }

        mouth.rotation.z = 0
        mouth.position.y = -0.2
        browL.rotation.z = 0.42
        browR.rotation.z = -0.42
        garland.visible = false
        flagGroup.visible = false
        trophy.visible = false
        moodSpot.color.setHex(0x38bdf8)
        moodSpot.intensity = 2.6
        glowRing.scale.setScalar(0.97)
        shadow.scale.setScalar(1.12)
        ;(puddle.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(t * 3) * 0.08
        puddle.scale.setScalar(0.9 + Math.sin(t * 2) * 0.08)

        confetti.forEach((c) => { c.mesh.visible = false })
        tears.forEach((d) => {
          d.mesh.visible = true
          const prog = (t * 1.5 + d.phase) % 1
          d.mesh.position.set(d.side * (0.14 + prog * 0.36), 1.8 - prog * 1.78, 0.56 + prog * 0.3)
        })
      } else {
        root.position.y = Math.sin(t * 2.6) * 0.035
        root.rotation.y = userYaw + Math.sin(t * 0.85) * 0.22
        torsoGroup.rotation.set(0, 0, Math.sin(t * 1.3) * 0.02)
        headGroup.rotation.set(0, Math.sin(t * 1.5) * 0.12, 0)
        leftArm.rotation.set(Math.sin(t * 2.6) * 0.08, 0, -0.18)
        rightArm.rotation.set(-0.2 + Math.sin(t * 2.6) * 0.06, 0, 0.18)
        leftLeg.rotation.x = 0
        rightLeg.rotation.x = 0
        mouth.rotation.z = Math.PI
        mouth.position.y = -0.14
        browL.rotation.z = 0
        browR.rotation.z = 0
        garland.visible = false
        flagGroup.visible = false
        trophy.visible = false
        moodSpot.intensity = m === 'DRAW' ? 1.2 : 0.7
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
      renderer.dispose()
    }
  }, [archetype, primaryColor, secondaryColor, accentColor, height])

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
      ? 'bg-turf text-war'
      : mood === 'CRY'
        ? 'bg-cyan text-war'
        : mood === 'DRAW'
          ? 'bg-gold text-war'
          : 'bg-war-elevated text-text-muted'

  return (
    <div className="war-panel chamfer overflow-hidden flex flex-col">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-war-border/70">
        <div className="min-w-0">
          <p className="font-display text-xs font-bold uppercase tracking-wider text-text-primary truncate">{name}</p>
          {!compact && <p className="text-[11px] text-text-muted truncate">{teamName}</p>}
        </div>
        <span className={`px-2 py-0.5 text-[10px] font-display font-bold uppercase tracking-wider shrink-0 chamfer-sm ${moodBadgeClass}`}>
          {moodLabel}
        </span>
      </div>

      {webglError ? (
        <div className="flex flex-col items-center justify-center text-center p-4" style={{ height }}>
          <div className="h-16 w-16 rounded-full flex items-center justify-center font-display text-lg font-bold text-war mb-2" style={{ backgroundColor: primaryColor }}>
            {mood === 'DANCE' ? 'WIN' : mood === 'CRY' ? 'SOB' : 'XI'}
          </div>
          <p className="text-xs text-text-muted">3D WebGL unavailable — {moodLabel}</p>
        </div>
      ) : (
        <div
          ref={containerRef}
          style={{ height }}
          className="w-full cursor-grab active:cursor-grabbing relative"
          aria-label={`3D jersey player mascot ${name} for ${teamName}, currently ${moodLabel}`}
          title="Drag left/right to rotate"
        />
      )}
    </div>
  )
}
