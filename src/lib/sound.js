// All sounds are made live with the Web Audio API: no sound files to load.
//
//   slosh  – a soft, quiet squish while you shake hard
//   gush   – a soft, low wet bed while it bursts, with a gloopy
//            "doo-whaa" glug on every spurt and little bubbles between
//   plip   – a soft, low plop each time a drop lands on the bottom of the screen
//
// Browsers only allow sound after a tap, so nothing plays until unlock()
// is called from a tap or click.

export function createSound() {
  let ctx = null
  let master, slosh, sloshFilter, gush, gushFilter, body, bodyFilter, noise
  let muted = false
  let lastPlip = 0
  let plipsThisSecond = 0
  let plipWindow = 0
  const listeners = new Set()
  const ready = () => !!ctx && ctx.state === 'running'
  const emit = () => listeners.forEach((cb) => cb(ready()))

  const build = () => {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return false
    ctx = new AC()
    ctx.onstatechange = emit
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.9
    // Gentle limiter so the thick burst never crackles on phone speakers
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 8
    master.connect(limiter).connect(ctx.destination)

    // Two seconds of white noise, looped: the raw material for liquid sounds
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    noise = buf

    const loop = () => {
      const src = ctx.createBufferSource()
      src.buffer = noise
      src.loop = true
      src.start()
      return src
    }

    // Slosh: noise through a resonant low-pass that wobbles quickly
    sloshFilter = ctx.createBiquadFilter()
    sloshFilter.type = 'lowpass'
    sloshFilter.Q.value = 4
    sloshFilter.frequency.value = 250
    slosh = ctx.createGain()
    slosh.gain.value = 0
    loop().connect(sloshFilter).connect(slosh).connect(master)

    // Gush: brighter noise for the spray itself
    gushFilter = ctx.createBiquadFilter()
    gushFilter.type = 'lowpass'
    gushFilter.Q.value = 2
    gushFilter.frequency.value = 700
    gush = ctx.createGain()
    gush.gain.value = 0
    loop().connect(gushFilter).connect(gush).connect(master)

    // Body: a deep, heavy rumble under the spray so it sounds thick
    bodyFilter = ctx.createBiquadFilter()
    bodyFilter.type = 'lowpass'
    bodyFilter.Q.value = 6
    bodyFilter.frequency.value = 140
    body = ctx.createGain()
    body.gain.value = 0
    loop().connect(bodyFilter).connect(body).connect(master)
    return true
  }

  return {
    // Call from a tap/click. Safe to call many times. iPhone only starts
    // audio from a real tap (touchend/click), and can also leave it
    // "interrupted" (after a call or switching apps), so always try resume
    // and play one silent sample to kick it awake.
    unlock() {
      if (!ctx && !build()) return
      if (ctx.state !== 'running') ctx.resume().then(emit, () => {})
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate)
        const src = ctx.createBufferSource()
        src.buffer = b
        src.connect(ctx.destination)
        src.start(0)
      } catch (_) { /* ignore */ }
      emit()
    },

    // true once the browser lets sound play
    ready,
    onReady(cb) { listeners.add(cb); return () => listeners.delete(cb) },

    setMuted(m) {
      muted = m
      if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05)
    },

    // Called every frame from the game loop.
    //   shake: 0..1 how hard the phone is moving (only while charging)
    //   flow:  0..1 how much is spraying (1 while bursting, fades after)
    //   spurt: 0..1 the current spurt pulse
    //   power: weaker in later rounds
    update({ shake, flow, spurt, power, t, blood }) {
      if (!ctx || ctx.state !== 'running') return
      const now = ctx.currentTime

      // Squishy wobble: the filter sweeps up and down several times a second
      const wobble = 0.5 + 0.5 * Math.sin(t * 17) * Math.sin(t * 6.3)
      sloshFilter.frequency.setTargetAtTime(140 + 220 * wobble * (0.4 + shake), now, 0.03)
      // Kept quiet: only a soft squish, and nothing for small moves
      const level = Math.max(0, (shake - 0.35) / 0.65)
      slosh.gain.setTargetAtTime(Math.pow(level, 2) * 0.14, now, 0.08)

      // Spray: follows the spurts, darker and thinner for the blood round
      // Kept low: a soft wet bed under the gloopy glugs
      const g = flow * (0.3 + 0.7 * spurt) * power * (blood ? 0.12 : 0.18)
      gush.gain.setTargetAtTime(g, now, 0.04)
      gushFilter.frequency.setTargetAtTime((blood ? 350 : 400) + 400 * spurt, now, 0.04)
      body.gain.setTargetAtTime(flow * (0.4 + 0.6 * spurt) * power * (blood ? 0.2 : 0.3), now, 0.05)
      bodyFilter.frequency.setTargetAtTime(90 + 90 * spurt, now, 0.05)

      // Little bubbly glugs in between the spurts
      if (flow > 0.15 && Math.random() < 0.09 * flow) {
        this.glug(0.25 * flow * power, blood, 0.55 + Math.random() * 0.5)
      }
    },

    // One spurt: a gloopy "doo-whaa" glug. A bubbly resonance that slides
    // up then back down, like thick liquid pushing out.
    squirt(power = 1, blood = false) {
      this.glug(0.42 * power, blood, 1)
    },

    glug(level = 0.3, blood = false, size = 1) {
      if (!ctx || ctx.state !== 'running' || muted) return
      const now = ctx.currentTime
      const len = 0.16 + 0.18 * size
      const low = (blood ? 170 : 220) / Math.sqrt(size) * (0.9 + Math.random() * 0.2)
      const src = ctx.createBufferSource()
      src.buffer = noise
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 7
      // "doo" ... rising "whaa" ... falling back
      f.frequency.setValueAtTime(low, now)
      f.frequency.exponentialRampToValueAtTime(low * 2.6, now + len * 0.45)
      f.frequency.exponentialRampToValueAtTime(low * 1.2, now + len)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, now)
      g.gain.exponentialRampToValueAtTime(level, now + 0.03)
      g.gain.setTargetAtTime(level * 0.7, now + 0.05, len * 0.3)
      g.gain.exponentialRampToValueAtTime(0.0001, now + len)
      src.connect(f).connect(g).connect(master)
      src.start(now, Math.random() * 1.5)
      src.stop(now + len + 0.05)

      // A soft rounded tone that follows the same slide, so it sounds gloopy
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(low * 0.5, now)
      o.frequency.exponentialRampToValueAtTime(low * 1.3, now + len * 0.45)
      o.frequency.exponentialRampToValueAtTime(low * 0.6, now + len)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.0001, now)
      og.gain.exponentialRampToValueAtTime(level * 0.35, now + 0.03)
      og.gain.exponentialRampToValueAtTime(0.0001, now + len)
      o.connect(og).connect(master)
      o.start(now)
      o.stop(now + len + 0.05)
    },

    // A drop landing: a soft, low "plop" (deep falling tone + muffled
    // splat), not a high ping. Limited so a flood of drops stays calm.
    plip(size = 3, blood = false) {
      if (!ctx || ctx.state !== 'running' || muted) return
      const t = performance.now()
      if (t - plipWindow > 1000) { plipWindow = t; plipsThisSecond = 0 }
      if (plipsThisSecond > 8 || t - lastPlip < 70) return
      plipsThisSecond++
      lastPlip = t
      const now = ctx.currentTime
      const big = Math.min(1, size / 6)

      // Deep body of the drop
      const o = ctx.createOscillator()
      o.type = 'sine'
      const top = (blood ? 150 : 210) + Math.random() * 70 - big * 50
      o.frequency.setValueAtTime(top, now)
      o.frequency.exponentialRampToValueAtTime(top * 0.5, now + 0.12)
      const og = ctx.createGain()
      og.gain.setValueAtTime(0.0001, now)
      og.gain.exponentialRampToValueAtTime(0.22 + big * 0.12, now + 0.012)
      og.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
      o.connect(og).connect(master)
      o.start(now)
      o.stop(now + 0.18)

      // Wet, muffled splat on top
      const n = ctx.createBufferSource()
      n.buffer = noise
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.Q.value = 1
      f.frequency.setValueAtTime(900, now)
      f.frequency.exponentialRampToValueAtTime(250, now + 0.08)
      const ng = ctx.createGain()
      ng.gain.setValueAtTime(0.0001, now)
      ng.gain.exponentialRampToValueAtTime(0.12 + big * 0.08, now + 0.006)
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
      n.connect(f).connect(ng).connect(master)
      n.start(now, Math.random() * 1.5)
      n.stop(now + 0.1)
    },
  }
}
