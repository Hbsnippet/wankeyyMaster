import React, { useEffect, useRef, useState } from 'react'

const SHAKE_SECONDS = 10      // how long you must shake hard before it bursts
const HARD_THRESHOLD = 0.55   // intensity (0..1) that counts as "shaking hard"
const STOP_GRACE_MS = 700     // pause this long and it counts as stopped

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
  })
  const [hud, setHud] = useState({ progress: 0, bursting: false })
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

  // Phone motion sensor
  useEffect(() => {
    const onMotion = (e) => {
      const a = e.accelerationIncludingGravity || e.acceleration
      if (!a || a.x == null) return
      const s = state.current
      if (s.lastAccel) {
        const dx = a.x - s.lastAccel.x
        const dy = a.y - s.lastAccel.y
        const dz = a.z - s.lastAccel.z
        const delta = Math.sqrt(dx * dx + dy * dy + dz * dz)
        pump(Math.min(1, delta / 25))
      }
      s.lastAccel = { x: a.x, y: a.y, z: a.z }
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [])

  // Desktop / touch fallback: wiggle the pointer fast over the screen
  useEffect(() => {
    const onMove = (e) => {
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
      }

      // Spray white liquid from the tip while bursting
      const w = window.innerWidth
      const h = window.innerHeight
      if (s.bursting && el) {
        const rect = el.getBoundingClientRect()
        // tip of the brinjal is at the top centre
        const ox = rect.left + rect.width * 0.5
        const oy = rect.top + rect.height * 0.04
        const count = 10 + Math.floor(s.intensity * 20)
        for (let i = 0; i < count; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.7
          const speed = 700 + Math.random() * 900
          s.particles.push({
            x: ox, y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            r: 3 + Math.random() * 7,
            life: 1,
          })
        }
        if (s.particles.length > 2500) s.particles.splice(0, s.particles.length - 2500)
      }

      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(255,255,250,0.92)'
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
      }
      ctx.globalAlpha = 1

      // Decay shake intensity so it falls when motion stops
      s.intensity = Math.max(0, s.intensity - dt * 1.5)

      hudTick += dt
      if (hudTick > 0.1) {
        hudTick = 0
        setHud({ progress: s.progress, bursting: s.bursting })
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  const askPermission = async () => {
    if (!needsPermission) return
    setNeedsPermission(false)
    if (navigator.vibrate) navigator.vibrate(30)
    if (typeof DeviceMotionEvent !== 'undefined' &&
        typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        await DeviceMotionEvent.requestPermission()
      } catch (_) { /* ignored */ }
    }
  }

  const pct = Math.min(100, (hud.progress / SHAKE_SECONDS) * 100)

  return (
    <div className="stage" onPointerDown={askPermission}>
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
            ? 'Tap the brinjal once, then shake your phone'
            : hud.bursting
              ? '💦 BURSTING 💦 keep shaking!'
              : 'Shake your phone hard for 10 seconds…'}
        </div>
        <div className="bar"><div className="fill" style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  )
}
