import React, { useEffect, useRef, useState } from 'react'

const SHAKE_SECONDS = 10      // seconds of phone motion before it bursts
const START_THRESHOLD = 0.6   // motion level (0..1) needed to START the timer (a firm move)
const KEEP_THRESHOLD = 0.38   // motion level needed to KEEP it going once started
const DEADZONE = 1.5          // m/s² of movement ignored, so tiny moves don't move the brinjal
const STOP_GRACE_MS = 350     // phone still this long and it counts as stopped
const DRAIN_SECONDS = 0.4     // how fast the bar empties after you stop
const TIP_Y = 0.03            // where the tip is, as a fraction of the brinjal's height

const isBrave = !!navigator.brave
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

function sensorMessage(sensor, needsTap) {
  if (sensor === 'live') return 'Motion sensor: working ✓'
  if (sensor === 'camera') return 'Using the camera to feel your motion 📷 Keep moving the phone.'
  if (sensor === 'camera-denied') {
    return 'Camera blocked too. Allow motion sensors or the camera for this site, then reload.'
  }
  if (sensor === 'none') {
    const fix = isBrave
      ? 'In Brave: tap the 🦁 lion icon and turn Shields off for this site, then reload.'
      : isIOS
        ? 'On iPhone: reload, tap the brinjal and press Allow. If no popup appears, close the tab and open the site again.'
        : 'Allow “Motion sensors” in your browser’s site settings, then reload.'
    return `Motion sensor blocked. ${fix} Or tap the brinjal to use the camera instead.`
  }
  return needsTap ? 'Tap the brinjal to start' : 'Motion sensor: checking…'
}

// ---------------------------------------------------------------------------
// Liquid rendering ("metaballs"): every drop adds a soft blob to a low-res
// density map. Where the density passes a threshold we paint liquid, so drops
// that are close together melt into one smooth stream. The rim is tinted
// grey-blue, the body is milky and see-through, and the side facing the
// light gets a glossy highlight.
// ---------------------------------------------------------------------------
const LIQUID_SCALE = 2     // density map is 1/2 of screen resolution
const LIQUID_T = 120       // density threshold (0..255)

// One soft round blob, drawn once and reused for every drop
function makeBlob() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(0,0,0,0.75)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return c
}

function makeLiquidBuffers() {
  const field = document.createElement('canvas')
  const out = document.createElement('canvas')
  const buf = {
    field, out,
    fctx: field.getContext('2d', { willReadFrequently: true }),
    octx: out.getContext('2d'),
    img: null,
    blob: makeBlob(),
    resize(w, h) {
      field.width = out.width = Math.ceil(w / LIQUID_SCALE)
      field.height = out.height = Math.ceil(h / LIQUID_SCALE)
      buf.img = buf.octx.createImageData(out.width, out.height)
    },
  }
  return buf
}

function drawLiquid(ctx, buf, ps, w, h) {
  ctx.clearRect(0, 0, w, h)
  if (!ps.length || !buf.img) return
  const { fctx, field, out, octx, img } = buf
  const W = field.width, H = field.height
  fctx.globalCompositeOperation = 'source-over'
  fctx.clearRect(0, 0, W, H)
  fctx.globalCompositeOperation = 'lighter'
  for (const p of ps) {
    const R = (p.r * 2.4) / LIQUID_SCALE
    fctx.globalAlpha = Math.min(1, p.life * 1.5)
    fctx.drawImage(buf.blob, p.x / LIQUID_SCALE - R, p.y / LIQUID_SCALE - R, R * 2, R * 2)
  }
  fctx.globalAlpha = 1
  const f = fctx.getImageData(0, 0, W, H).data
  const d = img.data
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const o = i * 4
      const v = f[o + 3]
      if (v < LIQUID_T - 24) { d[o + 3] = 0; continue }
      // Soft, anti-aliased edge
      const edge = Math.min(1, (v - (LIQUID_T - 24)) / 48)
      // 0 at the rim → 1 deep inside the liquid, eased
      let t = Math.max(0, Math.min(1, (v - LIQUID_T) / ((255 - LIQUID_T) * 0.45)))
      t = t * t * (3 - 2 * t)
      // Grey-blue rim fading into a milky, see-through body
      let r = 158 + (248 - 158) * t
      let g = 164 + (248 - 164) * t
      let b = 184 + (244 - 184) * t
      let a = (0.88 - 0.25 * t) * 255
      // Light comes from the top-left: density rising towards the
      // bottom-right means this pixel is on the lit side of the blob
      const up = y > 0 && x > 0 ? f[o + 3 - W * 4 - 4] : 0
      const dn = y < H - 1 && x < W - 1 ? f[o + 3 + W * 4 + 4] : 0
      const shine = Math.max(0, Math.min(1, (dn - up - 14) / 28)) * (1 - t * 0.6)
      r += (255 - r) * shine
      g += (255 - g) * shine
      b += (255 - b) * shine
      a += (250 - a) * shine
      a *= edge
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a
    }
  }
  octx.putImageData(img, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(out, 0, 0, w, h)
}

export default function App() {
  const emojiRef = useRef(null)
  const canvasRef = useRef(null)
  const state = useRef({
    intensity: 0,       // smoothed shake strength 0..1
    progress: 0,        // seconds of hard shaking
    bursting: false,
    lastHard: 0,
    lastBuzz: 0,
    lastAccel: null,
    lastPointer: null,
    particles: [],
    t: 0,
    motionEvents: 0,    // sensor readings received (for the status line)
    sensorsStarted: false,
    tappedAt: 0,
    lastOrient: null,
    cameraOn: false,
    taper: 0,
    active: false,      // timer running (needs a firm move to start)
    acc: { x: 0, y: 0, z: 0 },  // latest phone movement, after the dead zone
    accAt: 0,           // when that reading arrived
    grav: null,         // gravity estimate, for phones without linear acceleration
    down: { x: 0, y: 1 },  // which way is down on the screen (1 = full gravity)
    body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, // brinjal spring position           // 1 → 0 as the spray trails off after you stop
    wob: 0,             // smoothed wobble strength
  })
  const [hud, setHud] = useState({ progress: 0, bursting: false, sensor: 'waiting' })
  // Phones need one tap first: iPhone to unlock the motion sensor,
  // Android Chrome to unlock vibration
  const [needsPermission, setNeedsPermission] = useState(
    'ontouchstart' in window || navigator.maxTouchPoints > 0
  )

  // Record the phone's movement direction (m/s², phone axes: x right,
  // y up, z out of the screen). Small movements fall in the dead zone.
  const feedAccel = (x, y, z) => {
    const s = state.current
    const m = Math.hypot(x, y, z)
    const k = m > DEADZONE ? (m - DEADZONE) / m : 0
    s.acc = { x: x * k, y: y * k, z: z * k }
    s.accAt = performance.now()
  }

  // Turn a gravity reading (device axes: x right, y up, z out of the screen;
  // Android/spec style, where an upright phone reads y = +9.8) into the
  // direction liquid should fall on screen, allowing for landscape rotation.
  const feedGravity = (gx, gy) => {
    const s = state.current
    // Falling direction in screen-style axes (y pointing down)
    let fx = -gx / 9.81
    let fy = gy / 9.81
    const angle = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180
    const c = Math.cos(angle), sn = Math.sin(angle)
    const sx = fx * c - fy * sn
    const sy = fx * sn + fy * c
    // Smooth it so shaking doesn't throw the liquid around
    s.down = { x: s.down.x * 0.9 + sx * 0.1, y: s.down.y * 0.9 + sy * 0.1 }
  }

  // Feed raw shake energy into the smoothed intensity
  const pump = (amount) => {
    const s = state.current
    s.intensity = Math.min(1, Math.max(s.intensity, amount))
    // Raw reading (not the smoothed one) decides when you've stopped
    if (amount > KEEP_THRESHOLD) s.lastRaw = performance.now()
  }

  // Phone motion sensor: any movement, tilt or rotation of the phone counts,
  // not just hard shakes
  useEffect(() => {
    const onMotion = (e) => {
      const s = state.current
      let level = 0
      // Movement without gravity (m/s²)
      const lin = e.acceleration
      if (lin && lin.x != null) {
        level = Math.max(level, Math.hypot(lin.x, lin.y, lin.z) / 10)
        feedAccel(lin.x, lin.y, lin.z)
      }
      // Change in raw acceleration between readings
      const a = e.accelerationIncludingGravity
      if (a && a.x != null) {
        if (s.lastAccel) {
          const delta = Math.hypot(a.x - s.lastAccel.x, a.y - s.lastAccel.y, a.z - s.lastAccel.z)
          level = Math.max(level, delta / 14)
        }
        s.lastAccel = { x: a.x, y: a.y, z: a.z }
        // iPhone reports gravity with the opposite sign to Android
        if (isIOS) feedGravity(-a.x, -a.y)
        else feedGravity(a.x, a.y)
        // No gravity-free reading? Estimate gravity and subtract it
        if (!lin || lin.x == null) {
          const g = s.grav || { x: a.x, y: a.y, z: a.z }
          s.grav = { x: g.x * 0.9 + a.x * 0.1, y: g.y * 0.9 + a.y * 0.1, z: g.z * 0.9 + a.z * 0.1 }
          feedAccel(a.x - s.grav.x, a.y - s.grav.y, a.z - s.grav.z)
        }
      }
      // Rotating / twisting the phone (degrees per second)
      const rr = e.rotationRate
      if (rr && rr.alpha != null) {
        level = Math.max(level, Math.hypot(rr.alpha, rr.beta, rr.gamma) / 420)
      }
      if (lin?.x != null || a?.x != null || rr?.alpha != null) s.motionEvents++
      pump(Math.min(1, level))
    }
    // Tilt angles: some browsers send these even when they block devicemotion
    const onOrient = (e) => {
      if (e.beta == null) return
      const s = state.current
      s.motionEvents++
      if (s.lastOrient) {
        let da = Math.abs(e.alpha - s.lastOrient.alpha)
        if (da > 180) da = 360 - da
        const delta = Math.hypot(da, e.beta - s.lastOrient.beta, e.gamma - s.lastOrient.gamma)
        pump(Math.min(1, delta / 7))
      }
      s.lastOrient = { alpha: e.alpha || 0, beta: e.beta, gamma: e.gamma }
    }
    window.addEventListener('devicemotion', onMotion)
    window.addEventListener('deviceorientation', onOrient)
    return () => {
      window.removeEventListener('devicemotion', onMotion)
      window.removeEventListener('deviceorientation', onOrient)
    }
  }, [])

  // Backup: Chrome's Generic Sensor API, for phones where devicemotion
  // doesn't deliver data
  const startBackupSensors = () => {
    const s = state.current
    if (s.sensorsStarted) return
    s.sensorsStarted = true
    const tryStart = (Ctor, toLevel, isAccel) => {
      if (!Ctor) return
      try {
        const sensor = new Ctor({ frequency: 60 })
        sensor.addEventListener('reading', () => {
          if (sensor.x == null) return
          s.motionEvents++
          pump(Math.min(1, toLevel(Math.hypot(sensor.x, sensor.y, sensor.z))))
          if (isAccel) feedAccel(sensor.x, sensor.y, sensor.z)
        })
        sensor.addEventListener('error', () => {})
        sensor.start()
      } catch (_) { /* not supported or blocked */ }
    }
    tryStart(window.LinearAccelerationSensor, (m) => m / 10, true)
    if (window.GravitySensor) {
      try {
        const g = new window.GravitySensor({ frequency: 30 })
        g.addEventListener('reading', () => { if (g.x != null) feedGravity(g.x, g.y) })
        g.addEventListener('error', () => {})
        g.start()
      } catch (_) { /* not supported or blocked */ }
    }
    tryStart(window.Gyroscope, (m) => m / 7.3) // rad/s, same scale as 420°/s
  }

  // Last resort when the browser blocks every motion sensor: watch the front
  // camera. When the phone moves, the picture changes, and that counts as
  // motion. Nothing is shown, stored or sent anywhere.
  const startCamera = async () => {
    const s = state.current
    if (s.cameraOn || !navigator.mediaDevices?.getUserMedia) return
    s.cameraOn = true
    setHud((h) => ({ ...h, sensor: 'camera' }))
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 160, height: 120 },
        audio: false,
      })
      const video = document.createElement('video')
      video.muted = true
      video.playsInline = true
      video.setAttribute('playsinline', '')
      video.srcObject = stream
      await video.play()
      const W = 32, H = 24
      const c = document.createElement('canvas')
      c.width = W; c.height = H
      const cx = c.getContext('2d', { willReadFrequently: true })
      let prev = null
      const tick = () => {
        cx.drawImage(video, 0, 0, W, H)
        const px = cx.getImageData(0, 0, W, H).data
        const gray = new Float32Array(W * H)
        for (let i = 0; i < W * H; i++) gray[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 3
        if (prev) {
          let diff = 0
          for (let i = 0; i < gray.length; i++) diff += Math.abs(gray[i] - prev[i])
          diff /= gray.length
          pump(Math.min(1, Math.max(0, (diff - 4) / 22)))
        }
        prev = gray
        setTimeout(tick, 50)
      }
      tick()
    } catch (_) {
      s.cameraOn = false
      setHud((h) => ({ ...h, sensor: 'camera-denied' }))
    }
  }

  // Watch whether motion data is arriving so the page can say so
  useEffect(() => {
    let lastCount = 0
    const id = setInterval(() => {
      const s = state.current
      const live = s.motionEvents > lastCount
      lastCount = s.motionEvents
      setHud((h) => {
        if (s.cameraOn) return { ...h, sensor: 'camera' }
        if (h.sensor === 'camera-denied') return h
        if (live || s.motionEvents) return { ...h, sensor: 'live' }
        // Only call it blocked once they've tapped and given it a moment
        if (s.tappedAt && performance.now() - s.tappedAt > 2000) return { ...h, sensor: 'none' }
        return { ...h, sensor: 'waiting' }
      })
    }, 1500)
    return () => clearInterval(id)
  }, [])

  // Desktop only: wiggle the mouse fast. Finger swipes on a phone don't count.
  useEffect(() => {
    const onMove = (e) => {
      if (e.pointerType !== 'mouse') return
      const s = state.current
      const now = performance.now()
      if (s.lastPointer) {
        const dt = Math.max(1, now - s.lastPointer.t)
        const v = Math.hypot(e.clientX - s.lastPointer.x, e.clientY - s.lastPointer.y) / dt
        pump(Math.min(1, v / 4))
      }
      s.lastPointer = { x: e.clientX, y: e.clientY, t: now }
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [])

  // Main loop: shake animation, burst timer, liquid particles
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    let raf
    let last = performance.now()
    let hudTick = 0
    const liquid = makeLiquidBuffers()

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      liquid.resize(window.innerWidth, window.innerHeight)
    }
    resize()
    window.addEventListener('resize', resize)


    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = state.current
      s.t += dt

      // Motion timer: a firm move starts it, normal motion keeps it going
      if (!s.active && s.intensity > START_THRESHOLD) s.active = true
      const moving = now - (s.lastRaw || 0) < STOP_GRACE_MS
      if (s.active && moving) {
        s.lastHard = now
        s.progress += dt
        if (s.progress >= SHAKE_SECONDS && !s.bursting) {
          s.bursting = true
          if (navigator.vibrate) navigator.vibrate([200, 100, 400])
        }
      } else if (!moving) {
        if (s.bursting) {
          s.taper = 1
          if (navigator.vibrate) navigator.vibrate(0)
        }
        // Stopped: burst ends, timer drains back down
        s.bursting = false
        s.active = false
        s.progress = Math.max(0, s.progress - dt * (SHAKE_SECONDS / DRAIN_SECONDS))
        s.intensity = Math.min(s.intensity, KEEP_THRESHOLD * 0.5)
      }

      // Phone vibrates while you shake: short buzzes that get longer as the
      // meter fills, and a constant buzz while it is bursting
      if (navigator.vibrate && s.intensity > 0.3 && now - s.lastBuzz > 250) {
        s.lastBuzz = now
        const fill = Math.min(s.progress / SHAKE_SECONDS, 1)
        navigator.vibrate(s.bursting ? 260 : Math.round(30 + fill * 150))
      }

      // Brinjal follows the phone's real movement on a soft spring:
      // left-right slides it, up-down lifts it, forward-back pushes it
      // nearer/further (it grows/shrinks). Fast moves move it a lot, slow
      // moves a little, and tiny moves not at all (dead zone).
      const el = emojiRef.current
      if (el) {
        if (now - s.accAt > 150) s.acc = { x: 0, y: 0, z: 0 } // phone is still
        let tx, ty, tz
        if (s.accAt && now - s.accAt < 600) {
          // Like something loose in your hand, it lags opposite to the move
          tx = -s.acc.x * 9
          ty = s.acc.y * 8
          tz = -s.acc.z * 0.022
        } else {
          // Camera / mouse mode has no direction, so sway by strength
          const k = Math.max(0, (s.intensity - 0.15) / 0.85)
          tx = Math.sin(s.t * 14) * 14 * k
          ty = Math.sin(s.t * 9) * 8 * k
          tz = Math.sin(s.t * 7) * 0.06 * k
        }
        tx = Math.max(-50, Math.min(50, tx))
        ty = Math.max(-40, Math.min(40, ty))
        tz = Math.max(-0.16, Math.min(0.16, tz))
        // Spring: pulled toward the target, slightly bouncy
        const B = s.body, K = 140, D = 13
        const step = Math.min(dt, 1 / 30)
        B.vx += ((tx - B.x) * K - B.vx * D) * step
        B.vy += ((ty - B.y) * K - B.vy * D) * step
        B.vz += ((tz - B.z) * K - B.vz * D) * step
        B.x += B.vx * step
        B.y += B.vy * step
        B.z += B.vz * step
        const fill = Math.min(s.progress / SHAKE_SECONDS, 1)
        const pulse = s.bursting ? Math.pow(Math.max(0, Math.sin(s.t * 9)), 2) : 0
        const swell = (1 + fill * 0.12 + pulse * 0.03) * (1 + B.z)
        const x = B.x
        const y = B.y
        // Leans into sideways moves
        const r = Math.max(-10, Math.min(10, B.x * 0.15 + B.vx * 0.01))
        el.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg) scale(${swell})`
        s.pose = { x, y, r, swell }
      }

      // Liquid comes out of the tip in spurts that arc up to a peak and
      // fall back down, all on screen. After you stop it trails off.
      const w = window.innerWidth
      const h = window.innerHeight
      const GRAVITY = 1500
      if (!s.bursting) s.taper = Math.max(0, s.taper - dt / 1.6)
      const flow = s.bursting ? 1 : s.taper
      if (flow > 0 && el && s.pose) {
        const { x, y, r, swell } = s.pose
        const cx = el.offsetLeft + el.offsetWidth / 2 + x
        const cy = el.offsetTop + el.offsetHeight / 2 + y
        const rad = (r * Math.PI) / 180
        const dist = (el.offsetHeight / 2 - el.offsetHeight * TIP_Y) * swell
        const ux = Math.sin(rad)     // unit vector from centre to tip
        const uy = -Math.cos(rad)
        const ox = cx + ux * dist
        const oy = cy + uy * dist
        const base = Math.atan2(uy, ux)
        // Spurts: strong pulses about 1.4 times a second
        const spurt = Math.pow(Math.max(0, Math.sin(s.t * 9)), 2)
        const strength = flow * (0.35 + 0.65 * spurt)
        // Highest the jet may reach: stay below the top of the screen
        const maxRise = Math.max(80, oy - 30)
        const vMax = Math.sqrt(2 * GRAVITY * maxRise)
        // Main jet: a tight stream of drops that melt together on screen
        const jetCount = Math.round(3 + 3 * spurt)
        for (let i = 0; i < jetCount; i++) {
          const angle = base + (Math.random() - 0.5) * 0.1 + Math.sin(s.t * 5) * 0.05
          const speed = vMax * strength * (0.9 + Math.random() * 0.1)
          s.particles.push({
            x: ox + (Math.random() - 0.5) * 3,
            y: oy + (Math.random() - 0.5) * 3,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: (2.5 + 2.5 * spurt) * Math.max(flow, 0.5) + 1.5,
            life: 1,
          })
        }
        // Loose droplets that fly off the sides of the jet
        const extra = Math.round(2 * spurt * flow)
        for (let i = 0; i < extra; i++) {
          const angle = base + (Math.random() - 0.5) * 0.6
          const speed = vMax * strength * (0.55 + Math.random() * 0.35)
          s.particles.push({
            x: ox, y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 1.8 + Math.random() * 2,
            life: 1,
          })
        }
        if (s.particles.length > 1800) s.particles.splice(0, s.particles.length - 1800)
      }

      // Move the drops: gravity pulls whichever way is really down, so
      // turning the phone makes the liquid fall and slide to the other side.
      // Drops collect against the screen edges like a puddle.
      const gx = s.down.x * GRAVITY
      const gy = s.down.y * GRAVITY
      const ps = s.particles
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]
        p.vx += gx * dt
        p.vy += gy * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        let touching = false
        const m = p.r * 0.6
        if (p.x < m)     { p.x = m;     p.vx = Math.abs(p.vx) * 0.15; p.vy *= 0.92; touching = true }
        if (p.x > w - m) { p.x = w - m; p.vx = -Math.abs(p.vx) * 0.15; p.vy *= 0.92; touching = true }
        if (p.y < m)     { p.y = m;     p.vy = Math.abs(p.vy) * 0.15; p.vx *= 0.92; touching = true }
        if (p.y > h - m) { p.y = h - m; p.vy = -Math.abs(p.vy) * 0.15; p.vx *= 0.92; touching = true }
        // Drops resting in the puddle fade faster than drops in the air
        p.life -= dt * (touching ? 0.22 : 0.05)
        if (p.life <= 0) ps.splice(i, 1)
      }
      drawLiquid(ctx, liquid, ps, w, h)

      // Motion level fades when the phone goes still
      s.intensity = Math.max(0, s.intensity - dt * 0.5)

      hudTick += dt
      if (hudTick > 0.1) {
        hudTick = 0
        setHud((h) => ({ ...h, progress: s.progress, bursting: s.bursting }))
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  // Runs on a completed tap ("click"). iPhone only shows its motion
  // permission popup, and Android only allows vibration, from a full tap.
  const onTap = () => {
    const s = state.current
    // Sensors already found to be blocked: a tap switches to the camera
    if (hud.sensor === 'none') { startCamera(); return }
    if (!s.tappedAt) s.tappedAt = performance.now()
    startBackupSensors()
    setNeedsPermission(false)
    if (navigator.vibrate) navigator.vibrate(30)
    // Both requests must start right here, inside the tap, before any await
    const asks = []
    if (typeof DeviceMotionEvent !== 'undefined' &&
        typeof DeviceMotionEvent.requestPermission === 'function') {
      asks.push(DeviceMotionEvent.requestPermission().catch(() => 'denied'))
    }
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      asks.push(DeviceOrientationEvent.requestPermission().catch(() => 'denied'))
    }
    Promise.all(asks).then((res) => {
      if (res.length && res.every((r) => r !== 'granted')) {
        s.tappedAt = performance.now() - 5000 // show the blocked message now
      }
    })
  }

  const pct = Math.min(100, (hud.progress / SHAKE_SECONDS) * 100)
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0

  return (
    <div className="stage" onClick={onTap}>
      <div ref={emojiRef} className="brinjal">
        <svg viewBox="0 0 100 200" width="100%" height="100%">
          <defs>
            <linearGradient id="skin" x1="0" x2="1">
              <stop offset="0" stopColor="#c57be8" />
              <stop offset="0.45" stopColor="#8e3fc0" />
              <stop offset="1" stopColor="#4e1a78" />
            </linearGradient>
          </defs>
          <path d="M50 6 C78 6 82 40 80 80 C78 120 82 150 70 165 L30 165 C18 150 22 120 20 80 C18 40 22 6 50 6 Z" fill="url(#skin)" />
          <path d="M38 22 C30 40 30 70 32 100" stroke="#fff" strokeOpacity=".35" strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M22 160 C30 150 40 168 50 156 C60 168 70 150 78 160 C74 176 62 178 50 172 C38 178 26 176 22 160 Z" fill="#5fa832" />
          <path d="M46 170 C46 182 48 190 54 196" stroke="#4a8a26" strokeWidth="7" fill="none" strokeLinecap="round" />
        </svg>
      </div>
      <canvas ref={canvasRef} />
      <div className="hud">
        <div className="hint">
          {needsPermission
            ? 'Tap the brinjal once, then move your phone'
            : hud.bursting
              ? '💦 BURSTING 💦 keep moving!'
              : 'Keep your phone moving for 10 seconds…'}
        </div>
        <div className="bar"><div className="fill" style={{ width: `${pct}%` }} /></div>
        {isTouch && (
          <div className={`sensor ${hud.sensor}`}>
            {sensorMessage(hud.sensor, needsPermission)}
          </div>
        )}
      </div>
    </div>
  )
}
