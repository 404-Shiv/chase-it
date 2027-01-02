// Lightweight zero-dependency Web Audio stadium synthesizer for Chase It
// Unlocks cleanly on the first user gesture and never throws in restricted browsers.

let audioCtx: AudioContext | null = null
let noiseBuffer: AudioBuffer | null = null
let muted = false

try {
  muted = window.localStorage.getItem('chase_it_audio_muted') === '1'
} catch {
  // ignore storage errors
}

export function isAudioMuted(): boolean {
  return muted
}

export function setAudioMuted(next: boolean): void {
  muted = next
  try {
    window.localStorage.setItem('chase_it_audio_muted', next ? '1' : '0')
  } catch {
    // ignore storage errors
  }
}

export function unlockStadiumAudio(): void {
  if (typeof window === 'undefined') return
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      audioCtx = new AC()
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume()
    }
    if (!noiseBuffer && audioCtx) {
      const len = audioCtx.sampleRate * 1.4
      noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      // Warm pink-ish noise so crowd roars feel lush rather than harsh static
      let b0 = 0
      let b1 = 0
      let b2 = 0
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1
        b0 = 0.99765 * b0 + white * 0.099046
        b1 = 0.963 * b1 + white * 0.2965164
        b2 = 0.57 * b2 + white * 1.0526913
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.16
      }
    }
  } catch {
    // Audio unavailable
  }
}

function readyCtx(): AudioContext | null {
  if (muted) return null
  if (!audioCtx) unlockStadiumAudio()
  if (!audioCtx || audioCtx.state !== 'running') return null
  return audioCtx
}

export function playTap(pitch = 520): void {
  const ctx = readyCtx()
  if (!ctx) return
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(pitch, now)
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.045)
  gain.gain.setValueAtTime(0.06, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05)
  osc.connect(gain).connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.055)
}

export function playBatCrack(power: 'soft' | 'four' | 'six' = 'soft'): void {
  const ctx = readyCtx()
  if (!ctx) return
  const now = ctx.currentTime

  // Wooden willow knock
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  const baseF = power === 'six' ? 320 : power === 'four' ? 275 : 220
  osc.frequency.setValueAtTime(baseF * 1.9, now)
  osc.frequency.exponentialRampToValueAtTime(baseF * 0.42, now + 0.075)
  gain.gain.setValueAtTime(power === 'six' ? 0.24 : power === 'four' ? 0.18 : 0.09, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
  osc.connect(gain).connect(ctx.destination)
  osc.start(now)
  osc.stop(now + 0.095)

  // Crisp snap transient
  if (noiseBuffer) {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.setValueAtTime(power === 'six' ? 1900 : 1450, now)
    filt.Q.setValueAtTime(1.8, now)
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(power === 'six' ? 0.26 : power === 'four' ? 0.18 : 0.07, now)
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065)
    src.connect(filt).connect(ng).connect(ctx.destination)
    src.start(now)
    src.stop(now + 0.07)
  }
}

export function playStumpsRattle(): void {
  const ctx = readyCtx()
  if (!ctx) return
  const now = ctx.currentTime
  ;[0, 0.045, 0.095].forEach((offset, idx) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    const f = idx === 0 ? 520 : idx === 1 ? 390 : 660
    osc.frequency.setValueAtTime(f, now + offset)
    osc.frequency.exponentialRampToValueAtTime(180, now + offset + 0.065)
    gain.gain.setValueAtTime(0.08 - idx * 0.015, now + offset)
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.075)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + offset)
    osc.stop(now + offset + 0.08)
  })
}

export function playCrowdRoar(intensity = 0.7): void {
  const ctx = readyCtx()
  if (!ctx || !noiseBuffer) return
  const now = ctx.currentTime
  const clamped = Math.max(0.2, Math.min(1, intensity))
  const dur = 0.55 + clamped * 0.75

  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer
  const filt = ctx.createBiquadFilter()
  filt.type = 'bandpass'
  filt.frequency.setValueAtTime(420, now)
  filt.frequency.exponentialRampToValueAtTime(880 + clamped * 420, now + dur * 0.35)
  filt.frequency.exponentialRampToValueAtTime(520, now + dur)
  filt.Q.setValueAtTime(0.85, now)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.005, now)
  gain.gain.linearRampToValueAtTime(0.22 * clamped, now + 0.14)
  gain.gain.exponentialRampToValueAtTime(0.002, now + dur)

  src.connect(filt).connect(gain).connect(ctx.destination)
  src.start(now)
  src.stop(now + dur + 0.04)
}

export function playCrowdGasp(): void {
  const ctx = readyCtx()
  if (!ctx || !noiseBuffer) return
  const now = ctx.currentTime
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer
  const filt = ctx.createBiquadFilter()
  filt.type = 'bandpass'
  filt.frequency.setValueAtTime(980, now)
  filt.frequency.exponentialRampToValueAtTime(340, now + 0.34)
  filt.Q.setValueAtTime(1.5, now)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.004, now)
  gain.gain.linearRampToValueAtTime(0.14, now + 0.06)
  gain.gain.exponentialRampToValueAtTime(0.002, now + 0.38)
  src.connect(filt).connect(gain).connect(ctx.destination)
  src.start(now)
  src.stop(now + 0.4)
}

export function playPerfectTiming(): void {
  const ctx = readyCtx()
  if (!ctx) return
  const now = ctx.currentTime
  ;[587.33, 880].forEach((freq, i) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, now + i * 0.055)
    gain.gain.setValueAtTime(0.09, now + i * 0.055)
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + i * 0.055)
    osc.stop(now + i * 0.055 + 0.2)
  })
}

export function playTensionPulse(): void {
  const ctx = readyCtx()
  if (!ctx) return
  const now = ctx.currentTime
  ;[0, 0.16].forEach((offset, idx) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, now + offset)
    osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.12)
    gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.09, now + offset)
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + offset)
    osc.stop(now + offset + 0.14)
  })
}

export function playChantBeat(): void {
  const ctx = readyCtx()
  if (!ctx || !noiseBuffer) return
  const now = ctx.currentTime
  ;[0, 0.17, 0.34].forEach((offset) => {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuffer!
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.setValueAtTime(1200, now + offset)
    filt.Q.setValueAtTime(2.0, now + offset)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.11, now + offset)
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08)
    src.connect(filt).connect(gain).connect(ctx.destination)
    src.start(now + offset)
    src.stop(now + offset + 0.09)
  })
}
