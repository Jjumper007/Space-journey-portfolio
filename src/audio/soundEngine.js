// Procedural WebAudio engine for IGNITION v2
// Calm Unhued / Yogi Suria warm atmospheric pad, silky wind-glide on scroll/dash,
// soft pentatonic harmonic ripple, and poetic sanctuary awakening chime.

class IgnitionSoundEngine {
  constructor() {
    this.ctx = null
    this.initialized = false
    this.enabled = false
    this.masterGain = null
    this.compressor = null

    // Atmospheric pad nodes
    this.padGain = null
    this.padFilter = null

    // Wind-silk glide nodes
    this.glideGain = null
    this.glideFilter = null
    this.shimmerGain = null
    this.shimmerOscA = null
    this.shimmerOscB = null

    // Entry Portal threshold resonance nodes
    this.portalGain = null
    this.portalFilter = null
    this.portalOscA = null
    this.portalOscB = null

    // Gesture unlock handler
    this._unlockBound = null
  }

  _bindGestureUnlock() {
    if (this._unlockBound || typeof window === 'undefined') return
    this._unlockBound = () => {
      if (!this.enabled) return
      this.init()
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {})
      }
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', this._unlockBound)
        window.removeEventListener('keydown', this._unlockBound)
        this._unlockBound = null
      }
    }
    window.addEventListener('pointerdown', this._unlockBound, { passive: true })
    window.addEventListener('keydown', this._unlockBound, { passive: true })
  }

  init() {
    if (this.initialized || typeof window === 'undefined') return
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    try {
      const ctx = new AudioCtx()
      this.ctx = ctx

      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -18
      compressor.knee.value = 22
      compressor.ratio.value = 3.2
      compressor.attack.value = 0.015
      compressor.release.value = 0.28
      compressor.connect(ctx.destination)
      this.compressor = compressor

      const masterGain = ctx.createGain()
      masterGain.gain.value = 0.0001
      masterGain.connect(compressor)
      this.masterGain = masterGain

      this._buildAtmosphericPad(ctx, masterGain)
      this._buildWindSilkGlide(ctx, masterGain)
      this._buildPortalResonance(ctx, masterGain)

      this.initialized = true
      if (this.enabled) {
        this._applyMasterGain(true)
      }
    } catch {
      // Headless or restricted audio environments safely no-op
    }
  }

  _buildAtmosphericPad(ctx, destination) {
    // Serene warm D-major / pentatonic mist bed (calm, spacious, zero harsh rumble)
    const padGain = ctx.createGain()
    padGain.gain.value = 0.17

    const padFilter = ctx.createBiquadFilter()
    padFilter.type = 'lowpass'
    padFilter.frequency.value = 265
    padFilter.Q.value = 0.72

    padFilter.connect(padGain)
    padGain.connect(destination)

    const voices = [
      { freq: 73.42, type: 'sine', gain: 0.42 }, // D2 warm root
      { freq: 110.0, type: 'sine', gain: 0.28 }, // A2 open fifth
      { freq: 146.83, type: 'triangle', gain: 0.16 }, // D3 soft body
      { freq: 147.25, type: 'sine', gain: 0.14 }, // Gentle chorus beat
      { freq: 185.0, type: 'sine', gain: 0.09 }, // F#3 warm color
      { freq: 220.0, type: 'sine', gain: 0.07 }, // A3 mist air
    ]

    for (const v of voices) {
      const osc = ctx.createOscillator()
      osc.type = v.type
      osc.frequency.value = v.freq
      const g = ctx.createGain()
      g.gain.value = v.gain
      osc.connect(g)
      g.connect(padFilter)
      osc.start()
    }

    // Slow misty breathing LFO on filter cutoff
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 0.055
    const lfoDepth = ctx.createGain()
    lfoDepth.gain.value = 72
    lfo.connect(lfoDepth)
    lfoDepth.connect(padFilter.frequency)
    lfo.start()

    this.padGain = padGain
    this.padFilter = padFilter
  }

  _buildWindSilkGlide(ctx, destination) {
    // 3.0s smooth pink-weighted silk breeze noise loop (no aggressive jet rumble)
    const sampleRate = ctx.sampleRate
    const length = Math.floor(sampleRate * 3.0)
    const buffer = ctx.createBuffer(1, length, sampleRate)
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

    const noiseSrc = ctx.createBufferSource()
    noiseSrc.buffer = buffer
    noiseSrc.loop = true

    const glideFilter = ctx.createBiquadFilter()
    glideFilter.type = 'bandpass'
    glideFilter.frequency.value = 340
    glideFilter.Q.value = 1.15

    const glideGain = ctx.createGain()
    glideGain.gain.value = 0.018

    noiseSrc.connect(glideFilter)
    glideFilter.connect(glideGain)
    glideGain.connect(destination)
    noiseSrc.start()

    // Subtle airy harmonic fifth shimmer that blooms softly on fast scroll / Shift dash
    const shimmerFilter = ctx.createBiquadFilter()
    shimmerFilter.type = 'lowpass'
    shimmerFilter.frequency.value = 720
    shimmerFilter.Q.value = 0.7

    const shimmerGain = ctx.createGain()
    shimmerGain.gain.value = 0.004

    const oscA = ctx.createOscillator()
    oscA.type = 'sine'
    oscA.frequency.value = 220.0
    const oscB = ctx.createOscillator()
    oscB.type = 'sine'
    oscB.frequency.value = 329.63

    oscA.connect(shimmerFilter)
    oscB.connect(shimmerFilter)
    shimmerFilter.connect(shimmerGain)
    shimmerGain.connect(destination)
    oscA.start()
    oscB.start()

    this.glideFilter = glideFilter
    this.glideGain = glideGain
    this.shimmerGain = shimmerGain
    this.shimmerOscA = oscA
    this.shimmerOscB = oscB
  }

  _buildPortalResonance(ctx, destination) {
    // Subtle dimensional resonance bed that blooms only as the Glider traverses the Entry Portal
    const portalFilter = ctx.createBiquadFilter()
    portalFilter.type = 'bandpass'
    portalFilter.frequency.value = 180
    portalFilter.Q.value = 1.8

    const portalGain = ctx.createGain()
    portalGain.gain.value = 0.0001

    const oscA = ctx.createOscillator()
    oscA.type = 'triangle'
    oscA.frequency.value = 73.42 // D2 threshold root

    const oscB = ctx.createOscillator()
    oscB.type = 'sine'
    oscB.frequency.value = 220.6 // Slightly detuned A3 shimmer

    oscA.connect(portalFilter)
    oscB.connect(portalFilter)
    portalFilter.connect(portalGain)
    portalGain.connect(destination)

    oscA.start()
    oscB.start()

    this.portalFilter = portalFilter
    this.portalGain = portalGain
    this.portalOscA = oscA
    this.portalOscB = oscB
  }

  _applyMasterGain(active) {
    if (!this.ctx || !this.masterGain) return
    try {
      const now = this.ctx.currentTime
      const target = active ? 0.5 : 0.0001
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(target, now, active ? 0.25 : 0.14)
    } catch {
      // Safe fallback
    }
  }

  setEnabled(enabled) {
    const next = Boolean(enabled)
    this.enabled = next

    if (next) {
      this._bindGestureUnlock()
      if (!this.initialized) {
        this.init()
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {})
      }
      this._applyMasterGain(true)
    } else {
      this._applyMasterGain(false)
    }
  }

  // Smooth wind-silk glide modulation driven by free-flight speed, boost, or spline scroll velocity
  setThrust(speedRatio = 0, boosting = false, scrollEnergy = 0) {
    if (!this.initialized || !this.enabled || !this.ctx) return
    if (this.ctx.state !== 'running') return

    try {
      const now = this.ctx.currentTime
      const s = Math.max(0, Math.min(1.4, speedRatio))
      const scr = Math.max(0, Math.min(1.2, scrollEnergy))
      const glideEnergy = Math.max(s, scr)
      const boostAdd = boosting ? 0.55 : 0

      // Silky bandpass wind breeze
      const targetCutoff = 310 + glideEnergy * 420 + boostAdd * 260
      const targetGain = 0.015 + glideEnergy * 0.095 + boostAdd * 0.055
      const targetQ = 1.05 + glideEnergy * 0.6 + boostAdd * 0.35

      this.glideFilter.frequency.setTargetAtTime(targetCutoff, now, 0.12)
      this.glideFilter.Q.setTargetAtTime(targetQ, now, 0.14)
      this.glideGain.gain.setTargetAtTime(targetGain, now, 0.11)

      // Delicate harmonic air shimmer
      const shimmerVol = 0.003 + glideEnergy * 0.022 + boostAdd * 0.018
      const pitchLift = 1 + glideEnergy * 0.035 + boostAdd * 0.025
      this.shimmerGain.gain.setTargetAtTime(shimmerVol, now, 0.14)
      this.shimmerOscA.frequency.setTargetAtTime(220.0 * pitchLift, now, 0.16)
      this.shimmerOscB.frequency.setTargetAtTime(329.63 * pitchLift, now, 0.16)

      // Open the warm pad slightly when gliding smoothly
      if (this.padFilter) {
        const padCutoff = 250 + glideEnergy * 110 + boostAdd * 70
        this.padFilter.frequency.setTargetAtTime(padCutoff, now, 0.2)
      }
    } catch {
      // Safe fallback
    }
  }

  // Calm Unhued harmonic water/mist ripple chime (Space)
  pulse() {
    if (!this.enabled) return
    if (!this.initialized) this.init()
    if (!this.ctx || !this.masterGain) return

    try {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {})
      }
      if (this.ctx.state !== 'running') return

      const ctx = this.ctx
      const now = ctx.currentTime

      // 1. Warm singing-bowl fundamental bloom (D3 = 146.83 Hz)
      const bowlOsc = ctx.createOscillator()
      bowlOsc.type = 'sine'
      bowlOsc.frequency.setValueAtTime(146.83, now)
      bowlOsc.frequency.exponentialRampToValueAtTime(145.6, now + 2.3)

      const bowlGain = ctx.createGain()
      bowlGain.gain.setValueAtTime(0.0008, now)
      bowlGain.gain.linearRampToValueAtTime(0.22, now + 0.08)
      bowlGain.gain.exponentialRampToValueAtTime(0.0006, now + 2.4)

      bowlOsc.connect(bowlGain)
      bowlGain.connect(this.masterGain)
      bowlOsc.start(now)
      bowlOsc.stop(now + 2.5)

      // 2. Soft pentatonic harmonic shimmer (D4, A4, D5, E5)
      const shimmerFilter = ctx.createBiquadFilter()
      shimmerFilter.type = 'lowpass'
      shimmerFilter.frequency.setValueAtTime(1850, now)
      shimmerFilter.frequency.exponentialRampToValueAtTime(520, now + 2.2)
      shimmerFilter.Q.value = 0.9
      shimmerFilter.connect(this.masterGain)

      const bells = [
        { freq: 293.66, delay: 0.01, gain: 0.11, dur: 2.1 },
        { freq: 440.0, delay: 0.055, gain: 0.085, dur: 1.95 },
        { freq: 587.33, delay: 0.11, gain: 0.06, dur: 1.85 },
        { freq: 659.25, delay: 0.17, gain: 0.045, dur: 1.65 },
      ]

      for (const b of bells) {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(b.freq, now + b.delay)

        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0005, now + b.delay)
        g.gain.linearRampToValueAtTime(b.gain, now + b.delay + 0.045)
        g.gain.exponentialRampToValueAtTime(0.0005, now + b.delay + b.dur)

        osc.connect(g)
        g.connect(shimmerFilter)
        osc.start(now + b.delay)
        osc.stop(now + b.delay + b.dur + 0.06)
      }

      // 3. Delicate mist ripple air veil
      const dur = 1.5
      const bufLen = Math.floor(ctx.sampleRate * dur)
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
      airGain.connect(this.masterGain)
      noise.start(now)
      noise.stop(now + dur + 0.05)
    } catch {
      // Safe fallback
    }
  }

  // Poetic ascending pentatonic chime when a sanctuary awakens via proximity/orbit or ripple
  awaken() {
    if (!this.enabled) return
    if (!this.initialized) this.init()
    if (!this.ctx || !this.masterGain) return
    if (this.ctx.state !== 'running') return

    try {
      const ctx = this.ctx
      const now = ctx.currentTime

      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2100, now)
      filter.frequency.exponentialRampToValueAtTime(680, now + 2.4)
      filter.Q.value = 0.8
      filter.connect(this.masterGain)

      const notes = [
        { freq: 293.66, delay: 0.0, gain: 0.095, dur: 1.9 }, // D4
        { freq: 369.99, delay: 0.09, gain: 0.085, dur: 1.9 }, // F#4
        { freq: 440.0, delay: 0.19, gain: 0.09, dur: 2.0 }, // A4
        { freq: 587.33, delay: 0.31, gain: 0.08, dur: 2.2 }, // D5
        { freq: 659.25, delay: 0.44, gain: 0.055, dur: 2.1 }, // E5
      ]

      for (const n of notes) {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(n.freq, now + n.delay)

        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0005, now + n.delay)
        g.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.04)
        g.gain.exponentialRampToValueAtTime(0.0005, now + n.delay + n.dur)

        osc.connect(g)
        g.connect(filter)
        osc.start(now + n.delay)
        osc.stop(now + n.delay + n.dur + 0.06)
      }
    } catch {
      // Safe fallback
    }
  }

  // Calm ceramic harmonic chord on docking into a sanctuary
  dock() {
    if (!this.enabled || !this.initialized || !this.ctx || !this.masterGain) return
    if (this.ctx.state !== 'running') return

    try {
      const ctx = this.ctx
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
      gain.connect(this.masterGain)

      for (const freq of [146.83, 220.0, 369.99]) {
        const osc = ctx.createOscillator()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now)
        osc.connect(filter)
        osc.start(now)
        osc.stop(now + 1.55)
      }
    } catch {
      // Safe fallback
    }
  }

  // Continuous Entry Portal threshold resonance modulation during Portal Crossing
  setPortalProximity(streamIntensity = 0, wakeIntensity = 0) {
    if (!this.initialized || !this.enabled || !this.ctx || !this.portalGain || !this.portalFilter) return
    if (this.ctx.state !== 'running') return

    try {
      const now = this.ctx.currentTime
      const s = Math.max(0, Math.min(1, streamIntensity))
      const w = Math.max(0, Math.min(1, wakeIntensity))
      const energy = Math.max(s, w * 0.85)

      const targetGain = energy > 0.005 ? 0.002 + energy * 0.095 : 0.0001
      const targetFreq = 165 + s * 310 + w * 220
      const targetQ = 1.4 + s * 1.35

      this.portalGain.gain.setTargetAtTime(targetGain, now, 0.09)
      this.portalFilter.frequency.setTargetAtTime(targetFreq, now, 0.1)
      this.portalFilter.Q.setTargetAtTime(targetQ, now, 0.12)
      if (this.portalOscA && this.portalOscB) {
        this.portalOscA.frequency.setTargetAtTime(73.42 * (1 + s * 0.06), now, 0.12)
        this.portalOscB.frequency.setTargetAtTime(220.6 * (1 + w * 0.12 + s * 0.05), now, 0.12)
      }
    } catch {
      // Safe fallback
    }
  }

  // Dimensional threshold resonance & whoosh triggered when the Glider crosses the Event Horizon (z = 0)
  portalCrossing(direction = 1) {
    if (!this.enabled) return
    if (!this.initialized) this.init()
    if (!this.ctx || !this.masterGain) return
    if (this.ctx.state !== 'running') return

    try {
      const ctx = this.ctx
      const now = ctx.currentTime
      const forward = direction >= 0

      // 1. Deep dimensional sub-harmonic swell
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
      subGain.connect(this.masterGain)
      subOsc.start(now)
      subOsc.stop(now + 2.05)

      // 2. Sculpted plasma-silk dimensional whoosh
      const dur = 1.65
      const bufLen = Math.floor(ctx.sampleRate * dur)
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
      whooshGain.connect(this.masterGain)
      noiseSrc.start(now)
      noiseSrc.stop(now + dur + 0.06)

      // 3. Harmonic emergence resonance chord (brighter ascending fifth on Origins emergence)
      const chordFilter = ctx.createBiquadFilter()
      chordFilter.type = 'lowpass'
      chordFilter.frequency.setValueAtTime(forward ? 1950 : 980, now)
      chordFilter.frequency.exponentialRampToValueAtTime(420, now + 1.9)
      chordFilter.Q.value = 0.85
      chordFilter.connect(this.masterGain)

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
    } catch {
      // Safe fallback
    }
  }

  // Subtle tactile harmonic pluck when stepping across project scroll stages (0 -> 1 -> 2)
  stageStep(direction = 1) {
    if (!this.enabled || !this.initialized || !this.ctx || !this.masterGain) return
    if (this.ctx.state !== 'running') return

    try {
      const ctx = this.ctx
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
      g.connect(this.masterGain)
      osc.start(now)
      osc.stop(now + 0.4)
    } catch {
      // Safe fallback
    }
  }
}

export const soundEngine = new IgnitionSoundEngine()
