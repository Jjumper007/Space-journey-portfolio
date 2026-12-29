// Stateless Gesture-Unlocked Procedural WebAudio Projector for Painted Ignition.
// Zero external dependencies; projects Blood's FramePlan audio_envelopes[0..7]
// and rising-edge one-shot audio_flags bitmask onto the WebAudio synthesis graph.

export const AUDIO_FLAGS = Object.freeze({
  PULSE: 1,
  AWAKEN: 2,
  DOCK: 4,
  PORTAL_CROSS_FWD: 8,
  PORTAL_CROSS_REV: 16,
  STAGE_STEP_FWD: 32,
  STAGE_STEP_REV: 64,
  ROBOT_CHIME: 128,
  AWAKEN_SANCTUARY_SHIFT: 16,
  AWAKEN_SANCTUARY_MASK: 0x7,
})

// Subtle D-major-safe modal pitch transposition ratios per Sanctuary (0..6)
const SANCTUARY_AWAKEN_PITCH_RATIO = Object.freeze([
  1.0, // 0: origins (D4 root)
  1.12246, // 1: tech (E4)
  1.25992, // 2: python-ai (F#4)
  1.0, // 3: aya (D4)
  1.12246, // 4: datahelper (E4)
  0.8909, // 5: valenhack (C4/A-warmth)
  1.25992, // 6: data-science (F#4)
])

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo
  return v < lo ? lo : v > hi ? hi : v
}

export function createSoundEngine() {
  let ctx = null
  let initialized = false
  let enabled = false
  let masterGain = null
  let compressor = null

  // Atmospheric pad nodes
  let padGain = null
  let padFilter = null

  // Wind-silk glide nodes
  let glideGain = null
  let glideFilter = null
  let shimmerGain = null
  let shimmerOscA = null
  let shimmerOscB = null

  // Entry Portal threshold resonance nodes
  let portalGain = null
  let portalFilter = null
  let portalOscA = null
  let portalOscB = null

  // State & diagnostics
  let gestureListenersBound = false
  let lastAppliedMaster = -1
  let oneShotCount = 0

  function buildAtmosphericPad(audioCtx, destination) {
    const pGain = audioCtx.createGain()
    pGain.gain.value = 0.17

    const pFilter = audioCtx.createBiquadFilter()
    pFilter.type = 'lowpass'
    pFilter.frequency.value = 265
    pFilter.Q.value = 0.72

    pFilter.connect(pGain)
    pGain.connect(destination)

    // 6 serene D-major pentatonic mist oscillators
    const voices = [
      { freq: 73.42, type: 'sine', gain: 0.42 }, // D2 warm root
      { freq: 110.0, type: 'sine', gain: 0.28 }, // A2 open fifth
      { freq: 146.83, type: 'triangle', gain: 0.16 }, // D3 soft body
      { freq: 147.25, type: 'sine', gain: 0.14 }, // Gentle chorus beat
      { freq: 185.0, type: 'sine', gain: 0.09 }, // F#3 warm color
      { freq: 220.0, type: 'sine', gain: 0.07 }, // A3 mist air
    ]

    for (let i = 0; i < voices.length; i++) {
      const v = voices[i]
      const osc = audioCtx.createOscillator()
      osc.type = v.type
      osc.frequency.value = v.freq
      const g = audioCtx.createGain()
      g.gain.value = v.gain
      osc.connect(g)
      g.connect(pFilter)
      osc.start()
    }

    padGain = pGain
    padFilter = pFilter
  }

  function buildWindSilkGlide(audioCtx, destination) {
    // 3.0s pink-weighted silk breeze noise loop
    const sampleRate = audioCtx.sampleRate
    const length = Math.max(1, Math.floor(sampleRate * 3.0))
    const buffer = audioCtx.createBuffer(1, length, sampleRate)
    const data = buffer.getChannelData(0)

    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.997 * b0 + white * 0.029
      b1 = 0.985 * b1 + white * 0.032
      b2 = 0.95 * b2 + white * 0.048
      b3 = 0.85 * b3 + white * 0.075
      data[i] = (b0 + b1 + b2 + b3) * 0.55
    }

    const noiseSrc = audioCtx.createBufferSource()
    noiseSrc.buffer = buffer
    noiseSrc.loop = true

    const gFilter = audioCtx.createBiquadFilter()
    gFilter.type = 'bandpass'
    gFilter.frequency.value = 340
    gFilter.Q.value = 1.15

    const gGain = audioCtx.createGain()
    gGain.gain.value = 0.015

    noiseSrc.connect(gFilter)
    gFilter.connect(gGain)
    gGain.connect(destination)
    noiseSrc.start()

    // Airy fifth shimmer (220.0 & 329.63 Hz sines -> LP 720 Hz)
    const sFilter = audioCtx.createBiquadFilter()
    sFilter.type = 'lowpass'
    sFilter.frequency.value = 720
    sFilter.Q.value = 0.7

    const sGain = audioCtx.createGain()
    sGain.gain.value = 0.003

    const oscA = audioCtx.createOscillator()
    oscA.type = 'sine'
    oscA.frequency.value = 220.0
    const oscB = audioCtx.createOscillator()
    oscB.type = 'sine'
    oscB.frequency.value = 329.63

    oscA.connect(sFilter)
    oscB.connect(sFilter)
    sFilter.connect(sGain)
    sGain.connect(destination)
    oscA.start()
    oscB.start()

    glideFilter = gFilter
    glideGain = gGain
    shimmerGain = sGain
    shimmerOscA = oscA
    shimmerOscB = oscB
  }

  function buildPortalResonance(audioCtx, destination) {
    const pFilter = audioCtx.createBiquadFilter()
    pFilter.type = 'bandpass'
    pFilter.frequency.value = 180
    pFilter.Q.value = 1.8

    const pGain = audioCtx.createGain()
    pGain.gain.value = 0.0001

    const oscA = audioCtx.createOscillator()
    oscA.type = 'triangle'
    oscA.frequency.value = 73.42

    const oscB = audioCtx.createOscillator()
    oscB.type = 'sine'
    oscB.frequency.value = 220.6

    oscA.connect(pFilter)
    oscB.connect(pFilter)
    pFilter.connect(pGain)
    pGain.connect(destination)

    oscA.start()
    oscB.start()

    portalFilter = pFilter
    portalGain = pGain
    portalOscA = oscA
    portalOscB = oscB
  }

  function initGraphFromGesture() {
    if (initialized || typeof window === 'undefined') return initialized
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return false

    try {
      const audioCtx = new AudioCtx()
      ctx = audioCtx

      const comp = audioCtx.createDynamicsCompressor()
      comp.threshold.value = -18
      comp.knee.value = 22
      comp.ratio.value = 3.2
      comp.attack.value = 0.015
      comp.release.value = 0.28
      comp.connect(audioCtx.destination)
      compressor = comp

      const mGain = audioCtx.createGain()
      mGain.gain.value = 0.0001
      mGain.connect(comp)
      masterGain = mGain

      buildAtmosphericPad(audioCtx, mGain)
      buildWindSilkGlide(audioCtx, mGain)
      buildPortalResonance(audioCtx, mGain)

      initialized = true
      return true
    } catch {
      return false
    }
  }

  function applyMasterGain(targetGain) {
    if (!ctx || !masterGain) return
    const active = targetGain > 0.001
    const safeTarget = active ? clamp(targetGain, 0.0001, 0.85) : 0.0001
    if (Math.abs(safeTarget - lastAppliedMaster) < 0.0005) return
    lastAppliedMaster = safeTarget
    try {
      const now = ctx.currentTime
      masterGain.gain.cancelScheduledValues(now)
      masterGain.gain.setTargetAtTime(safeTarget, now, active ? 0.25 : 0.14)
    } catch {
      // Safe fallback
    }
  }

  function unbindGestureUnlock() {
    if (!gestureListenersBound || typeof window === 'undefined') return
    gestureListenersBound = false
    window.removeEventListener('pointerdown', onDeferredGesture)
    window.removeEventListener('keydown', onDeferredGesture)
  }

  function onDeferredGesture() {
    if (!enabled) return
    unlockFromGesture(true)
  }

  function bindGestureUnlock() {
    if (gestureListenersBound || typeof window === 'undefined') return
    gestureListenersBound = true
    window.addEventListener('pointerdown', onDeferredGesture, { passive: true })
    window.addEventListener('keydown', onDeferredGesture, { passive: true })
  }

  /**
   * Must be invoked synchronously inside a browser user-gesture handler
   * (pointerdown, keydown, button click) when sound is enabled or about to be enabled.
   */
  function unlockFromGesture(forceInit = false) {
    if (!forceInit && !enabled) return
    if (!initialized) {
      initGraphFromGesture()
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    if (ctx && ctx.state === 'running') {
      unbindGestureUnlock()
    }
  }

  // --------------------------------------------------------------------------
  // Procedural One-Shot Synthesizers (Matching reference soundEngine.js)
  // --------------------------------------------------------------------------

  function playPulse() {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    try {
      const now = ctx.currentTime

      // 1. Singing-bowl fundamental bloom (D3 = 146.83 -> 145.6 Hz)
      const bowlOsc = ctx.createOscillator()
      bowlOsc.type = 'sine'
      bowlOsc.frequency.setValueAtTime(146.83, now)
      bowlOsc.frequency.exponentialRampToValueAtTime(145.6, now + 2.3)

      const bowlGain = ctx.createGain()
      bowlGain.gain.setValueAtTime(0.0008, now)
      bowlGain.gain.linearRampToValueAtTime(0.22, now + 0.08)
      bowlGain.gain.exponentialRampToValueAtTime(0.0006, now + 2.4)

      bowlOsc.connect(bowlGain)
      bowlGain.connect(masterGain)
      bowlOsc.start(now)
      bowlOsc.stop(now + 2.5)

      // 2. Pentatonic harmonic shimmer bells (D4, A4, D5, E5)
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(1850, now)
      filter.frequency.exponentialRampToValueAtTime(520, now + 2.2)
      filter.Q.value = 0.9
      filter.connect(masterGain)

      const bells = [
        { freq: 293.66, delay: 0.01, gain: 0.11, dur: 2.1 },
        { freq: 440.0, delay: 0.055, gain: 0.085, dur: 1.95 },
        { freq: 587.33, delay: 0.11, gain: 0.06, dur: 1.85 },
        { freq: 659.25, delay: 0.17, gain: 0.045, dur: 1.65 },
      ]

      for (let i = 0; i < bells.length; i++) {
        const b = bells[i]
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(b.freq, now + b.delay)

        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0005, now + b.delay)
        g.gain.linearRampToValueAtTime(b.gain, now + b.delay + 0.045)
        g.gain.exponentialRampToValueAtTime(0.0005, now + b.delay + b.dur)

        osc.connect(g)
        g.connect(filter)
        osc.start(now + b.delay)
        osc.stop(now + b.delay + b.dur + 0.06)
      }

      // 3. Delicate 1.5s mist ripple air veil
      const dur = 1.5
      const bufLen = Math.max(1, Math.floor(ctx.sampleRate * dur))
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
      const ch = noiseBuf.getChannelData(0)
      let prev = 0
      for (let i = 0; i < bufLen; i++) {
        prev = prev * 0.92 + (Math.random() * 2 - 1) * 0.08
        ch[i] = prev * 2.2
      }
      const noise = ctx.createBufferSource()
      noise.buffer = noiseBuf

      const airFilter = ctx.createBiquadFilter()
      airFilter.type = 'bandpass'
      airFilter.frequency.setValueAtTime(680, now)
      airFilter.frequency.exponentialRampToValueAtTime(240, now + dur)
      airFilter.Q.value = 1.6

      const airGain = ctx.createGain()
      airGain.gain.setValueAtTime(0.0008, now)
      airGain.gain.linearRampToValueAtTime(0.065, now + 0.14)
      airGain.gain.exponentialRampToValueAtTime(0.0006, now + dur)

      noise.connect(airFilter)
      airFilter.connect(airGain)
      airGain.connect(masterGain)
      noise.start(now)
      noise.stop(now + dur + 0.05)

      oneShotCount++
    } catch {
      // Safe fallback
    }
  }

  function playAwaken(sanctuaryId = 0) {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    try {
      const now = ctx.currentTime
      const ratio = SANCTUARY_AWAKEN_PITCH_RATIO[sanctuaryId] || 1.0

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2100, now)
      filter.frequency.exponentialRampToValueAtTime(680, now + 2.4)
      filter.Q.value = 0.8
      filter.connect(masterGain)

      const notes = [
        { freq: 293.66, delay: 0.0, gain: 0.095, dur: 1.9 }, // D4
        { freq: 369.99, delay: 0.09, gain: 0.085, dur: 1.9 }, // F#4
        { freq: 440.0, delay: 0.19, gain: 0.09, dur: 2.0 }, // A4
        { freq: 587.33, delay: 0.31, gain: 0.08, dur: 2.2 }, // D5
        { freq: 659.25, delay: 0.44, gain: 0.055, dur: 2.1 }, // E5
      ]

      for (let i = 0; i < notes.length; i++) {
        const n = notes[i]
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(n.freq * ratio, now + n.delay)

        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0005, now + n.delay)
        g.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.04)
        g.gain.exponentialRampToValueAtTime(0.0005, now + n.delay + n.dur)

        osc.connect(g)
        g.connect(filter)
        osc.start(now + n.delay)
        osc.stop(now + n.delay + n.dur + 0.06)
      }
      oneShotCount++
    } catch {
      // Safe fallback
    }
  }

  function playDock() {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    try {
      const now = ctx.currentTime

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(760, now)
      filter.frequency.exponentialRampToValueAtTime(260, now + 1.45)

      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0.0008, now)
      gain.gain.linearRampToValueAtTime(0.11, now + 0.07)
      gain.gain.exponentialRampToValueAtTime(0.0006, now + 1.5)

      filter.connect(gain)
      gain.connect(masterGain)

      const freqs = [146.83, 220.0, 369.99]
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freqs[i], now)
        osc.connect(filter)
        osc.start(now)
        osc.stop(now + 1.55)
      }
      oneShotCount++
    } catch {
      // Safe fallback
    }
  }

  function playPortalCrossing(direction = 1) {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    try {
      const now = ctx.currentTime
      const forward = direction >= 0

      // 1. Sub-harmonic swell
      const subOsc = ctx.createOscillator()
      subOsc.type = 'sine'
      subOsc.frequency.setValueAtTime(forward ? 65.41 : 130.81, now)
      subOsc.frequency.exponentialRampToValueAtTime(forward ? 146.83 : 65.41, now + 0.85)
      subOsc.frequency.exponentialRampToValueAtTime(73.42, now + 1.85)

      const subGain = ctx.createGain()
      subGain.gain.setValueAtTime(0.0008, now)
      subGain.gain.linearRampToValueAtTime(0.24, now + 0.16)
      subGain.gain.exponentialRampToValueAtTime(0.0006, now + 1.95)

      subOsc.connect(subGain)
      subGain.connect(masterGain)
      subOsc.start(now)
      subOsc.stop(now + 2.05)

      // 2. Sculpted 1.65s plasma-silk BP whoosh
      const dur = 1.65
      const bufLen = Math.max(1, Math.floor(ctx.sampleRate * dur))
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
      const ch = noiseBuf.getChannelData(0)
      let b0 = 0
      let b1 = 0
      for (let i = 0; i < bufLen; i++) {
        const w = Math.random() * 2 - 1
        b0 = 0.975 * b0 + w * 0.045
        b1 = 0.88 * b1 + w * 0.11
        ch[i] = (b0 + b1) * 1.4
      }
      const noiseSrc = ctx.createBufferSource()
      noiseSrc.buffer = noiseBuf

      const whooshFilter = ctx.createBiquadFilter()
      whooshFilter.type = 'bandpass'
      whooshFilter.frequency.setValueAtTime(forward ? 210 : 1220, now)
      whooshFilter.frequency.exponentialRampToValueAtTime(forward ? 1380 : 280, now + 0.42)
      whooshFilter.frequency.exponentialRampToValueAtTime(forward ? 340 : 190, now + dur)
      whooshFilter.Q.value = 1.35

      const whooshGain = ctx.createGain()
      whooshGain.gain.setValueAtTime(0.0008, now)
      whooshGain.gain.linearRampToValueAtTime(0.145, now + 0.24)
      whooshGain.gain.exponentialRampToValueAtTime(0.0006, now + dur)

      noiseSrc.connect(whooshFilter)
      whooshFilter.connect(whooshGain)
      whooshGain.connect(masterGain)
      noiseSrc.start(now)
      noiseSrc.stop(now + dur + 0.06)

      // 3. Harmonic emergence triad
      const chordFilter = ctx.createBiquadFilter()
      chordFilter.type = 'lowpass'
      chordFilter.frequency.setValueAtTime(forward ? 1950 : 980, now)
      chordFilter.frequency.exponentialRampToValueAtTime(420, now + 1.9)
      chordFilter.Q.value = 0.85
      chordFilter.connect(masterGain)

      const freqs = forward ? [293.66, 440.0, 659.25] : [440.0, 293.66, 220.0]
      for (let i = 0; i < freqs.length; i++) {
        const delay = 0.08 + i * 0.075
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freqs[i], now + delay)

        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0005, now + delay)
        g.gain.linearRampToValueAtTime(0.065 - i * 0.01, now + delay + 0.09)
        g.gain.exponentialRampToValueAtTime(0.0005, now + delay + 1.55)

        osc.connect(g)
        g.connect(chordFilter)
        osc.start(now + delay)
        osc.stop(now + delay + 1.62)
      }
      oneShotCount++
    } catch {
      // Safe fallback
    }
  }

  function playStageStep(direction = 1) {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    try {
      const now = ctx.currentTime
      const freq = direction > 0 ? 440.0 : 329.63

      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now)
      osc.frequency.exponentialRampToValueAtTime(freq * (direction > 0 ? 1.03 : 0.97), now + 0.28)

      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0005, now)
      g.gain.linearRampToValueAtTime(0.05, now + 0.018)
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.36)

      osc.connect(g)
      g.connect(masterGain)
      osc.start(now)
      osc.stop(now + 0.4)
      oneShotCount++
    } catch {
      // Safe fallback
    }
  }

  function playRobotChime() {
    if (!ctx || !masterGain || ctx.state !== 'running') return
    try {
      const now = ctx.currentTime
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2400, now)
      filter.Q.value = 0.85
      filter.connect(masterGain)

      // Cheerful Companion Robot ascending double-pip (D5 -> E5, then A5)
      const pips = [
        { f0: 587.33, f1: 659.25, delay: 0.0, dur: 0.14, gain: 0.075 },
        { f0: 880.0, f1: 932.33, delay: 0.095, dur: 0.22, gain: 0.065 },
      ]
      for (let i = 0; i < pips.length; i++) {
        const p = pips[i]
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(p.f0, now + p.delay)
        osc.frequency.exponentialRampToValueAtTime(p.f1, now + p.delay + p.dur * 0.7)

        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0005, now + p.delay)
        g.gain.linearRampToValueAtTime(p.gain, now + p.delay + 0.015)
        g.gain.exponentialRampToValueAtTime(0.0005, now + p.delay + p.dur)

        osc.connect(g)
        g.connect(filter)
        osc.start(now + p.delay)
        osc.stop(now + p.delay + p.dur + 0.03)
      }
      oneShotCount++
    } catch {
      // Safe fallback
    }
  }

  /**
   * Projects Blood's FramePlan `audio_envelopes[0..7]` and `audio_flags` onto WebAudio.
   * Never creates AudioContext outside a user gesture (zero autoplay console warnings).
   */
  function applyFrame(planF32, envOffset, audioFlags, audioEnabledFlag) {
    const masterTarget = planF32[envOffset + 0]
    const nextEnabled = Boolean(audioEnabledFlag) && masterTarget > 0.001
    enabled = nextEnabled

    if (nextEnabled) {
      if (!initialized || (ctx && ctx.state !== 'running')) {
        bindGestureUnlock()
      }
      if (!initialized || !ctx) return
      applyMasterGain(masterTarget)
      if (ctx.state !== 'running') return
    } else {
      if (initialized && ctx) {
        applyMasterGain(0.0)
      }
      return
    }

    // Project continuous envelopes from Blood
    const now = ctx.currentTime
    const padG = clamp(planF32[envOffset + 1], 0.0001, 0.3)
    const padHz = clamp(planF32[envOffset + 2], 120, 1200)
    const windG = clamp(planF32[envOffset + 3], 0.0001, 0.35)
    const windHz = clamp(planF32[envOffset + 4], 180, 1600)
    const windPitch = clamp(planF32[envOffset + 5], 0.8, 1.3)
    const portalG = clamp(planF32[envOffset + 6], 0.0001, 0.25)
    const portalHz = clamp(planF32[envOffset + 7], 100, 1200)

    try {
      if (padGain && padFilter) {
        padGain.gain.setTargetAtTime(padG, now, 0.18)
        padFilter.frequency.setTargetAtTime(padHz, now, 0.16)
      }

      if (glideGain && glideFilter && shimmerGain && shimmerOscA && shimmerOscB) {
        const windEnergy = clamp((windHz - 310) / 420, 0, 1.8)
        glideGain.gain.setTargetAtTime(windG, now, 0.11)
        glideFilter.frequency.setTargetAtTime(windHz, now, 0.12)
        glideFilter.Q.setTargetAtTime(1.05 + windEnergy * 0.6, now, 0.14)
        shimmerGain.gain.setTargetAtTime(0.003 + windEnergy * 0.022, now, 0.14)
        shimmerOscA.frequency.setTargetAtTime(220.0 * windPitch, now, 0.16)
        shimmerOscB.frequency.setTargetAtTime(329.63 * windPitch, now, 0.16)
      }

      if (portalGain && portalFilter && portalOscA && portalOscB) {
        const portalEnergy = clamp((portalG - 0.002) / 0.095, 0, 1)
        const targetPortalG = portalG > 0.0025 ? portalG : 0.0001
        portalGain.gain.setTargetAtTime(targetPortalG, now, 0.09)
        portalFilter.frequency.setTargetAtTime(portalHz, now, 0.1)
        portalFilter.Q.setTargetAtTime(1.4 + portalEnergy * 1.35, now, 0.12)
        portalOscA.frequency.setTargetAtTime(73.42 * (1 + portalEnergy * 0.06), now, 0.12)
        portalOscB.frequency.setTargetAtTime(220.6 * (1 + portalEnergy * 0.14), now, 0.12)
      }
    } catch {
      // Safe fallback
    }

    // Dispatch rising-edge one-shots from Blood's audio_flags bitmask
    const flags = audioFlags >>> 0
    if (flags === 0) return

    if ((flags & AUDIO_FLAGS.PULSE) !== 0) {
      playPulse()
    }
    if ((flags & AUDIO_FLAGS.AWAKEN) !== 0) {
      const sid = (flags >>> AUDIO_FLAGS.AWAKEN_SANCTUARY_SHIFT) & AUDIO_FLAGS.AWAKEN_SANCTUARY_MASK
      playAwaken(sid)
    }
    if ((flags & AUDIO_FLAGS.DOCK) !== 0) {
      playDock()
    }
    if ((flags & AUDIO_FLAGS.PORTAL_CROSS_FWD) !== 0) {
      playPortalCrossing(1)
    } else if ((flags & AUDIO_FLAGS.PORTAL_CROSS_REV) !== 0) {
      playPortalCrossing(-1)
    }
    if ((flags & AUDIO_FLAGS.STAGE_STEP_FWD) !== 0) {
      playStageStep(1)
    } else if ((flags & AUDIO_FLAGS.STAGE_STEP_REV) !== 0) {
      playStageStep(-1)
    }
    if ((flags & AUDIO_FLAGS.ROBOT_CHIME) !== 0) {
      playRobotChime()
    }
  }

  function getState() {
    return {
      initialized,
      enabled,
      contextState: ctx ? ctx.state : 'idle',
      oneShotCount,
    }
  }

  return {
    unlockFromGesture,
    applyFrame,
    getState,
  }
}
