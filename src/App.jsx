import React, { useEffect, useRef, useState } from 'react'

const SHAKE_SECONDS = 10      // seconds of phone motion before it bursts
const HARD_THRESHOLD = 0.25   // motion level (0..1) that counts; low = gentle motion is enough
const STOP_GRACE_MS = 900     // phone still this long and it counts as stopped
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
  })
  const [hud, setHud] = useState({ progress: 0, bursting: false, sensor: 'waiting' })
  // Phones need one tap first: iPhone to unlock the motion sensor,
  // Android Chrome to unlock vibration
  const [needsPermission, setNeedsPermission] = useState(
    'ontouchstart' in window || navigator.maxTouchPoints > 0
  )

  // Feed raw shake energy into the smoothed intensity
  const pump = (amount) => {
    const s = state.current
    s.intensity = Math.min(1, Math.max(s.intensity, amount))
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
        level = Math.max(level, Math.hypot(lin.x, lin.y, lin.z) / 6)
      }
      // Change in raw acceleration between readings
      const a = e.accelerationIncludingGravity
      if (a && a.x != null) {
        if (s.lastAccel) {
          const delta = Math.hypot(a.x - s.lastAccel.x, a.y - s.lastAccel.y, a.z - s.lastAccel.z)
          level = Math.max(level, delta / 8)
        }
        s.lastAccel = { x: a.x, y: a.y, z: a.z }
      }
      // Rotating / twisting the phone (degrees per second)
      const rr = e.rotationRate
      if (rr && rr.alpha != null) {
        level = Math.max(level, Math.hypot(rr.alpha, rr.beta, rr.gamma) / 250)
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
        pump(Math.min(1, delta / 4))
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
    const tryStart = (Ctor, toLevel) => {
      if (!Ctor) return
      try {
        const sensor = new Ctor({ frequency: 60 })
        sensor.addEventListener('reading', () => {
          if (sensor.x == null) return
          s.motionEvents++
          pump(Math.min(1, toLevel(Math.hypot(sensor.x, sensor.y, sensor.z))))
        })
        sensor.addEventListener('error', () => {})
        sensor.start()
      } catch (_) { /* not supported or blocked */ }
    }
    tryStart(window.LinearAccelerationSensor, (m) => m / 6)
    tryStart(window.Gyroscope, (m) => m / 4.4) // rad/s, same scale as 250°/s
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
          pump(Math.min(1, Math.max(0, (diff - 3) / 15)))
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

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = state.current
      s.t += dt

      // Hard-shake timer
      if (s.intensity > HARD_THRESHOLD) {
        s.lastHard = now
        s.progress += dt
        if (s.progress >= SHAKE_SECONDS && !s.bursting) {
          s.bursting = true
          if (navigator.vibrate) navigator.vibrate([200, 100, 400])
        }
      } else if (now - s.lastHard > STOP_GRACE_MS) {
        if (s.bursting && navigator.vibrate) navigator.vibrate(0)
        // Stopped: burst ends, timer drains back down
        s.bursting = false
        s.progress = Math.max(0, s.progress - dt * 4)
      }

      // Phone vibrates while you shake: short buzzes that get longer as the
      // meter fills, and a constant buzz while it is bursting
      if (navigator.vibrate && s.intensity > 0.3 && now - s.lastBuzz > 250) {
        s.lastBuzz = now
        const fill = Math.min(s.progress / SHAKE_SECONDS, 1)
        navigator.vibrate(s.bursting ? 260 : Math.round(30 + fill * 150))
      }

      // Brinjal shakes with the phone
      const el = emojiRef.current
      if (el) {
        const k = s.intensity
        const swell = 1 + Math.min(s.progress / SHAKE_SECONDS, 1) * 0.15
        const x = Math.sin(s.t * 55) * 30 * k
        const y = Math.cos(s.t * 47) * 20 * k
        const r = Math.sin(s.t * 40) * 18 * k
        el.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg) scale(${swell})`
        s.pose = { x, y, r, swell }
      }

      // Spray white liquid from the tip while bursting
      const w = window.innerWidth
      const h = window.innerHeight
      if (s.bursting && el && s.pose) {
        // Work out exactly where the tip is right now, following the
        // brinjal as it wobbles, tilts and swells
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
        const count = 6 + Math.floor(s.intensity * 10)
        for (let i = 0; i < count; i++) {
          const angle = base + (Math.random() - 0.5) * 0.35
          const speed = 700 + Math.random() * 800
          s.particles.push({
            x: ox + (Math.random() - 0.5) * 6,
            y: oy + (Math.random() - 0.5) * 6,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 3 + Math.random() * 6,
            life: 1,
          })
        }
        if (s.particles.length > 2500) s.particles.splice(0, s.particles.length - 2500)
      }

      ctx.clearRect(0, 0, w, h)
      // Creamy white with a soft grey edge so it shows on the white background
      ctx.fillStyle = '#fffef6'
      ctx.strokeStyle = 'rgba(120,120,135,0.55)'
      ctx.lineWidth = 1.5
      const ps = s.particles
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]
        p.vy += 1400 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        if (p.y > h - p.r) { p.y = h - p.r; p.vy *= -0.2; p.vx *= 0.6; p.life -= dt * 0.6 }
        p.life -= dt * 0.15
        if (p.life <= 0 || p.x < -50 || p.x > w + 50) { ps.splice(i, 1); continue }
        ctx.globalAlpha = Math.max(0, p.life)
        ctx.beginPath()
        ctx.ellipse(p.x, p.y, p.r, p.r * 1.4, Math.atan2(p.vy, p.vx) + Math.PI / 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      ctx.globalAlpha = 1

      // Motion level fades when the phone goes still
      s.intensity = Math.max(0, s.intensity - dt * 1.2)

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
