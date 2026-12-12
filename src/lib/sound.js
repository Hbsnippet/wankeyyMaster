// All sounds are made live with the Web Audio API: no sound files to load.
//
//   slosh  – a wet, squishy rumble while you shake (louder as you shake harder)
//   gush   – a pulsing spray while it bursts, with a squirt on every spurt
//   plip   – a tiny drip each time a drop lands on the bottom of the screen
//
// Browsers only allow sound after a tap, so nothing plays until unlock()
// is called from a tap or click.

export function createSound() {
  let ctx = null
  let master, slosh, sloshFilter, gush, gushFilter, noise
  let muted = false
  let lastPlip = 0
  let plipsThisSecond = 0
  let plipWindow = 0

  const build = () => {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return false
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.9
    master.connect(ctx.destination)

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
    sloshFilter.Q.value = 9
    sloshFilter.frequency.value = 400
    slosh = ctx.createGain()
    slosh.gain.value = 0
    loop().connect(sloshFilter).connect(slosh).connect(master)

    // Gush: brighter noise for the spray itself
    gushFilter = ctx.createBiquadFilter()
    gushFilter.type = 'bandpass'
    gushFilter.Q.value = 0.8
    gushFilter.frequency.value = 1400
    gush = ctx.createGain()
    gush.gain.value = 0
    loop().connect(gushFilter).connect(gush).connect(master)
    return true
  }

  return {
    // Call from a tap/click. Safe to call many times.
    unlock() {
      if (!ctx && !build()) return
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    },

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
      sloshFilter.frequency.setTargetAtTime(220 + 520 * wobble * (0.4 + shake), now, 0.02)
      slosh.gain.setTargetAtTime(Math.pow(shake, 1.4) * 0.55, now, 0.05)

      // Spray: follows the spurts, darker and thinner for the blood round
      const g = flow * (0.25 + 0.75 * spurt) * power * (blood ? 0.35 : 0.5)
      gush.gain.setTargetAtTime(g, now, 0.03)
      gushFilter.frequency.setTargetAtTime((blood ? 600 : 900) + 1400 * spurt, now, 0.03)
    },

    // A short "squirt" at the start of each spurt
    squirt(power = 1, blood = false) {
      if (!ctx || ctx.state !== 'running' || muted) return
      const now = ctx.currentTime
      const src = ctx.createBufferSource()
      src.buffer = noise
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = 3
      f.frequency.setValueAtTime(blood ? 1200 : 2600, now)
      f.frequency.exponentialRampToValueAtTime(blood ? 300 : 500, now + 0.22)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, now)
      g.gain.exponentialRampToValueAtTime(0.6 * power, now + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25)
      src.connect(f).connect(g).connect(master)
      src.start(now, Math.random() * 1.5)
      src.stop(now + 0.3)
    },

    // A drop landing: a quick falling "plip". Limited so a flood of drops
    // doesn't turn into noise.
    plip(size = 3, blood = false) {
      if (!ctx || ctx.state !== 'running' || muted) return
      const t = performance.now()
      if (t - plipWindow > 1000) { plipWindow = t; plipsThisSecond = 0 }
      if (plipsThisSecond > 14 || t - lastPlip < 45) return
      plipsThisSecond++
      lastPlip = t
      const now = ctx.currentTime
      const o = ctx.createOscillator()
      o.type = 'sine'
      const top = (blood ? 700 : 1100) + Math.random() * 900 - size * 40
      o.frequency.setValueAtTime(top, now)
      o.frequency.exponentialRampToValueAtTime(top * 0.35, now + 0.07)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, now)
      g.gain.exponentialRampToValueAtTime(0.16, now + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09)
      o.connect(g).connect(master)
      o.start(now)
      o.stop(now + 0.1)
    },
  }
}
