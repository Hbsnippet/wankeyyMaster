import React, { useCallback, useEffect, useRef, useState } from 'react'
import Brinjal, { SKINS, OLD_SKINS, UNLOCK_ROUNDS } from './Brinjal.jsx'
import LeaderboardSheet from './ui/LeaderboardSheet.jsx'
import { Trophy, Circled, Speaker, ShareIcon, CloseX, Lock } from './ui/Doodles.jsx'
import ShareSheet from './ui/ShareSheet.jsx'
import { readChallenge } from './lib/share.js'
import { leaderboardEnabled, loadBackend } from './lib/backend.js'
import { createSound } from './lib/sound.js'

// Each round needs longer motion, gives a shorter burst, and round 4 ends
// with a little red instead of white.
//   need:  seconds of motion to fill the bar
//   burst: seconds the liquid pumps out before it stops by itself
//   power: how strong the spurts are (1 = full)
const ROUNDS = [
  { need: 10, burst: 4, power: 1, blood: false },
  { need: 15, burst: 3, power: 0.9, blood: false },
  { need: 20, burst: 2, power: 0.75, blood: false },
  { need: 25, burst: 1.5, power: 0.45, blood: true },
]
// The toy shapes (rose, wand) never get tired: every round is the same, as
// many as you like, and they gush water instead of the milky stuff.
const TOY_ROUND = { need: 10, burst: 5, power: 1, blood: false }
const roundOf = (s) => (s.toy ? TOY_ROUND : ROUNDS[s.round])
const REST_SECONDS = 2.5      // pause after each round before the next can start
const START_THRESHOLD = 0.6   // motion level (0..1) needed to START the timer (a firm move)
const KEEP_THRESHOLD = 0.38   // motion level needed to KEEP it going once started
const DEADZONE = 1.5          // m/s² of movement ignored, so tiny moves don't move the brinjal
const STOP_GRACE_MS = 350     // phone still this long and it counts as stopped
const DRAIN_SECONDS = 0.4     // how fast the bar empties after you stop

const isBrave = !!navigator.brave
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0

function sensorMessage(sensor, needsTap) {
  if (sensor === 'live') return 'Motion sensor: working ✓'
  if (!isTouchDevice) return 'On a computer? Wiggle your mouse fast. Best on a phone 📱'
  if (sensor === 'none') {
    const fix = isBrave
      ? 'In Brave: tap the 🦁 lion icon and turn Shields off for this site, then reload.'
      : isIOS
        ? 'On iPhone: reload, tap the brinjal and press Allow. If no popup appears, close the tab and open the site again.'
        : 'Allow “Motion sensors” in your browser’s site settings, then reload.'
    return `Motion sensor blocked. ${fix}`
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

// Colours: [rim r,g,b], [body r,g,b], rim alpha, body alpha
const LIQUIDS = {
  milk: { rim: [158, 164, 184], body: [248, 248, 244], ra: 0.88, ba: 0.63 },
  blood: { rim: [96, 6, 16], body: [184, 14, 28], ra: 0.95, ba: 0.86 },
  // Clear water: a blue-tinted edge and a see-through middle
  water: { rim: [40, 112, 192], body: [196, 228, 255], ra: 0.88, ba: 0.36 },
}

function drawLiquid(ctx, buf, ps, w, h, kind) {
  const P = LIQUIDS[kind] || LIQUIDS.milk
  const blood = kind === 'blood'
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
      let r = P.rim[0] + (P.body[0] - P.rim[0]) * t
      let g = P.rim[1] + (P.body[1] - P.rim[1]) * t
      let b = P.rim[2] + (P.body[2] - P.rim[2]) * t
      let a = (P.ra + (P.ba - P.ra) * t) * 255
      // Light comes from the top-left: density rising towards the
      // bottom-right means this pixel is on the lit side of the blob
      const up = y > 0 && x > 0 ? f[o + 3 - W * 4 - 4] : 0
      const dn = y < H - 1 && x < W - 1 ? f[o + 3 + W * 4 + 4] : 0
      const shine = Math.max(0, Math.min(1, (dn - up - 14) / 28)) * (1 - t * 0.6) * (blood ? 0.6 : 1)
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

// Glitter for the rainbow skin: chunky, heavy flakes in every colour that
// tumble, flash as they turn, and pile up where they land. Each colour has a
// lit face, a normal face and a dark edge so it shows up on the white page.
const GLITTER_COLOURS = [0, 28, 48, 120, 165, 195, 220, 265, 290, 320].map((h) => ({
  hi: `hsl(${h}, 100%, 78%)`, mid: `hsl(${h}, 95%, 52%)`, edge: `hsl(${h}, 90%, 28%)`,
})).concat([
  { hi: '#fff6c8', mid: '#f2c230', edge: '#7a5600' }, // gold
  { hi: '#ffffff', mid: '#c9ccd8', edge: '#555a6e' }, // silver
  { hi: '#fff6c8', mid: '#f2c230', edge: '#7a5600' },
])

function drawGlitter(ctx, gs, t, dpr) {
  for (const g of gs) {
    const c = Math.cos(g.rot), sn = Math.sin(g.rot)
    // Drawn in the flake's own turned frame, at the screen's pixel density
    ctx.setTransform(dpr * c, dpr * sn, -dpr * sn, dpr * c, dpr * g.x, dpr * g.y)
    ctx.globalAlpha = Math.min(1, g.life * 2)
    const col = GLITTER_COLOURS[g.col]
    // Flipping: the flake looks thinner side-on, and its face flashes bright
    const flip = Math.cos(t * g.tw + g.ph)
    const sx = g.size * Math.max(0.3, Math.abs(flip))
    const sy = g.size * 0.8
    ctx.fillStyle = col.edge
    ctx.fillRect(-sx - 0.7, -sy - 0.7, sx * 2 + 1.4, sy * 2 + 1.4)
    ctx.fillStyle = flip > 0.55 ? col.hi : col.mid
    ctx.fillRect(-sx, -sy, sx * 2, sy * 2)
    // A white glint when it faces you
    if (flip > 0.9) {
      const k = (flip - 0.9) * 10
      ctx.fillStyle = '#fff'
      const L = g.size * (1.2 + 2.2 * k)
      ctx.fillRect(-L, -0.8, L * 2, 1.6)
      ctx.fillRect(-0.8, -L, 1.6, L * 2)
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalAlpha = 1
}

const pickSkin = (id) => {
  const want = OLD_SKINS[id] || id
  return SKINS.some((k) => k.id === want) ? want : SKINS[0].id
}

export default function App() {
  const emojiRef = useRef(null)
  const canvasRef = useRef(null)
  const tipRef = useRef(null)    // where the brinjal's tip is (it droops later)
  const state = useRef({
    intensity: 0,       // smoothed shake strength 0..1
    progress: 0,        // seconds of hard shaking
    bursting: false,
    lastHard: 0,
    lastBuzz: 0,
    lastAccel: null,
    lastPointer: null,
    particles: [],
    glitter: [],        // glitter flakes (rainbow skin)
    sparkly: false,     // the chosen skin sprays glitter
    toy: false,         // rose/wand: unlimited same-length rounds, water
    toyCount: 0,        // rounds finished with a toy
    surge: 0,           // extra gush that comes and goes (water)
    t: 0,
    motionEvents: 0,    // sensor readings received (for the status line)
    sensorsStarted: false,
    tappedAt: 0,
    lastOrient: null,
    taper: 0,
    active: false,      // timer running (needs a firm move to start)
    acc: { x: 0, y: 0, z: 0 },  // latest phone movement, after the dead zone
    accAt: 0,           // when that reading arrived
    grav: null,         // gravity estimate, for phones without linear acceleration
    body: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, // brinjal spring position           // 1 → 0 as the spray trails off after you stop
    wob: 0,             // smoothed wobble strength
    round: 0,           // 0..3 → rounds 1..4
    phase: 'charge',    // charge → burst → rest → charge … → over
    burstLeft: 0,       // seconds of pumping left in this burst
    restUntil: 0,
    power: 1,           // strength of the current burst
    blood: false,       // current burst is red
    pointerStart: null, // for swipe detection
    swipedAt: -1e9,
  })
  const [hud, setHud] = useState({ bar: 0, phase: 'charge', round: 0, blood: false, sensor: 'waiting', toyCount: 0 })
  const [savedSkin, setSkin] = useState(() => {
    try { return pickSkin(localStorage.getItem('brinjal-skin')) } catch (_) { return SKINS[0].id }
  })
  const [skinFlash, setSkinFlash] = useState(null)
  // Unlocking: rounds finished on this phone, and on the player's account
  const [localRounds, setLocalRounds] = useState(() => {
    try { return parseInt(localStorage.getItem('wankeyy-rounds') || '0', 10) || 0 } catch (_) { return 0 }
  })
  const [accountRounds, setAccountRounds] = useState(0)
  const progress = Math.max(localRounds, accountRounds)
  const unlocked = progress >= UNLOCK_ROUNDS
  const isLocked = (k) => k.locked && !unlocked
  // A locked skin that was saved earlier shows the default until it opens up
  const skin = isLocked(SKINS.find((k) => k.id === savedSkin) || {}) ? SKINS[0].id : savedSkin
  const isToy = (SKINS.find((k) => k.id === skin)?.shape || 'brinjal') !== 'brinjal'
  useEffect(() => {
    const s = state.current
    s.sparkly = SKINS.find((k) => k.id === skin)?.spray === 'glitter'
    if (s.toy !== isToy) {
      // Switching between a brinjal and a toy starts a fresh game
      s.toy = isToy
      Object.assign(s, { round: 0, toyCount: 0, phase: 'charge', progress: 0, active: false, bursting: false, blood: false, power: 1 })
    }
  }, [skin, isToy])

  // Sound: made live in the browser, remembered on/off per device
  const sound = useRef(null)
  if (!sound.current) sound.current = createSound()
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem('brinjal-muted') === '1' } catch (_) { return false }
  })
  useEffect(() => { sound.current.setMuted(muted) }, [muted])
  // Browsers only allow sound after a tap. Any tap anywhere turns it on
  // (iPhone needs the end of the tap, so listen to all of these).
  const [soundReady, setSoundReady] = useState(false)
  // Whether sound was already playing when the current tap began (the tap
  // itself starts sound before the click arrives)
  const readyAtPress = useRef(false)
  useEffect(() => {
    const events = ['pointerdown', 'touchend', 'click', 'keydown']
    const unlock = (e) => {
      // Remember if sound was already playing when this tap began
      if (e.type === 'pointerdown' || e.type === 'keydown') readyAtPress.current = sound.current.ready()
      sound.current.unlock()
    }
    events.forEach((e) => window.addEventListener(e, unlock, true))
    const off = sound.current.onReady(setSoundReady)
    // Coming back to the tab can suspend audio again; the next tap fixes it
    const onVis = () => { if (!document.hidden) setSoundReady(sound.current.ready()) }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      events.forEach((e) => window.removeEventListener(e, unlock, true))
      document.removeEventListener('visibilitychange', onVis)
      off()
    }
  }, [])
  const toggleMute = () => {
    sound.current.unlock()
    // Sound is on but the browser hadn't started it yet: this tap just
    // starts it, it doesn't mute
    if (!muted && !readyAtPress.current) { readyAtPress.current = true; return }
    setMuted((m) => {
      try { localStorage.setItem('brinjal-muted', m ? '0' : '1') } catch (_) { /* ignore */ }
      return !m
    })
  }
  const flashTimer = useRef(0)

  // Leaderboard / login
  const [backend, setBackend] = useState(null)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)   // undefined while loading
  const [boardOpen, setBoardOpen] = useState(false)
  // Sharing: the sheet, and a challenge someone sent us in the link
  const [shareOpen, setShareOpen] = useState(false)
  const closeShare = useCallback(() => setShareOpen(false), [])
  const [challenge, setChallenge] = useState(() => readChallenge())
  const closeBoard = useCallback(() => setBoardOpen(false), [])
  const [saveNote, setSaveNote] = useState('')
  useEffect(() => { if (profile?.rounds) setAccountRounds(profile.rounds) }, [profile])
  useEffect(() => {
    if (!leaderboardEnabled) return
    let unsub = () => {}
    loadBackend().then((b) => {
      if (!b) return
      setBackend(b)
      unsub = b.onAuthChange((u) => {
        setUser(u)
        if (!u) { setProfile(null); return }
        setProfile(undefined)
        b.me().then((p) => {
          setProfile(p)
          // Just logged in without a name yet: ask for one right away
          if (!p) setBoardOpen(true)
        }).catch(() => setProfile(null))
      })
    }).catch(() => { /* leaderboard unavailable; the toy still works */ })
    return () => unsub()
  }, [])

  // Called from the game loop each time a round's burst finishes
  const roundDone = useRef(() => {})
  roundDone.current = (n) => {
    setLocalRounds((c) => {
      const next = c + 1
      try { localStorage.setItem('wankeyy-rounds', String(next)) } catch (_) { /* ignore */ }
      return next
    })
    if (backend && user && profile) {
      backend.recordRound(n)
        .then((p) => { if (p) setProfile(p); setSaveNote('Saved to the leaderboard') })
        .catch(() => setSaveNote("Couldn't save this round"))
    } else if (leaderboardEnabled) {
      setSaveNote('Log in to save your rounds')
    }
  }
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
    tryStart(window.Gyroscope, (m) => m / 7.3) // rad/s, same scale as 420°/s
  }

  // Watch whether motion data is arriving so the page can say so
  useEffect(() => {
    let lastCount = 0
    const id = setInterval(() => {
      const s = state.current
      const live = s.motionEvents > lastCount
      lastCount = s.motionEvents
      setHud((h) => {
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

    let dpr = 1
    const resize = () => {
      dpr = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      liquid.resize(window.innerWidth, window.innerHeight)
    }
    resize()
    window.addEventListener('resize', resize)


    const frame = (now) => {
      // The first frame can be stamped slightly before "last": never go negative
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000))
      last = now
      const s = state.current
      s.t += dt

      const R = roundOf(s)
      const moving = now - (s.lastRaw || 0) < STOP_GRACE_MS
      if (s.phase === 'charge') {
        // A firm move starts the timer, normal motion keeps it going
        if (!s.active && s.intensity > START_THRESHOLD) s.active = true
        if (s.active && moving) {
          s.progress += dt
          if (s.progress >= R.need) {
            // Bar full: pump it out
            s.phase = 'burst'
            s.bursting = true
            s.burstLeft = R.burst
            s.power = R.power
            s.blood = R.blood
            if (navigator.vibrate) navigator.vibrate([200, 100, 400])
          }
        } else if (!moving) {
          // Stopped: timer drains back down fast
          s.active = false
          s.progress = Math.max(0, s.progress - dt * (R.need / DRAIN_SECONDS))
          s.intensity = Math.min(s.intensity, KEEP_THRESHOLD * 0.5)
        }
      } else if (s.phase === 'burst') {
        // The burst runs for its set time, then stops by itself
        s.burstLeft -= dt
        if (s.burstLeft <= 0) {
          s.bursting = false
          s.taper = 1
          s.progress = 0
          s.active = false
          if (navigator.vibrate) navigator.vibrate(0)
          if (s.toy) s.toyCount += 1
          // Toy rounds count as round 1 on the leaderboard (10 s each)
          roundDone.current(s.toy ? 1 : s.round + 1)
          if (s.toy || s.round < ROUNDS.length - 1) {
            s.phase = 'rest'
            s.restUntil = now + REST_SECONDS * 1000
          } else {
            s.phase = 'over'
          }
        }
      } else if (s.phase === 'rest' && now > s.restUntil) {
        if (!s.toy) s.round += 1
        s.phase = 'charge'
        s.intensity = 0
      }

      // Phone vibrates while you shake: short buzzes that get longer as the
      // meter fills, and a constant buzz while it is bursting
      const buzzing = s.phase === 'burst' || (s.phase === 'charge' && s.intensity > 0.3)
      if (navigator.vibrate && buzzing && now - s.lastBuzz > 250) {
        s.lastBuzz = now
        const fill = Math.min(s.progress / R.need, 1)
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
          // Mouse mode has no direction, so sway by strength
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
        const fill = s.phase === 'burst' ? 1 : Math.min(s.progress / R.need, 1)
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
        // Where the tip really is on screen: read from the markers drawn at
        // the tip, so the spray always starts exactly at the end, whatever
        // the shape, droop, size or screen
        let ox, oy, base
        const ma = el.querySelector('.tip-a')
        const mb = el.querySelector('.tip-b')
        if (ma && mb) {
          const A = ma.getBoundingClientRect(), Bm = mb.getBoundingClientRect()
          ox = A.left + A.width / 2
          oy = A.top + A.height / 2
          base = Math.atan2(oy - (Bm.top + Bm.height / 2), ox - (Bm.left + Bm.width / 2))
        } else {
          const { x, y, r, swell } = s.pose
          const cx = el.offsetLeft + el.offsetWidth / 2 + x
          const cy = el.offsetTop + el.offsetHeight / 2 + y
          const rad = (r * Math.PI) / 180
          const tip = tipRef.current || { x: 50, y: 6, angle: 0 }
          const lx = ((tip.x - 50) / 100) * el.offsetWidth * swell
          const ly = ((tip.y - 100) / 200) * el.offsetHeight * swell
          const cos = Math.cos(rad), sin = Math.sin(rad)
          ox = cx + lx * cos - ly * sin
          oy = cy + lx * sin + ly * cos
          base = Math.atan2(-Math.cos(rad + tip.angle), Math.sin(rad + tip.angle))
        }
        // Highest the jet may reach: stay below the top of the screen
        const maxRise = Math.max(80, oy - 30)
        const vMax = Math.sqrt(2 * GRAVITY * maxRise)
        const kind = s.blood ? 'blood' : s.toy ? 'water' : 'milk'
        // How hard it is pushing right now (0..1), used for glitter too
        let push
        if (s.toy) {
          // Water: a heavy, steady gush that is never even. Several uneven
          // waves add up, with sudden surges now and then.
          if (s.bursting && Math.random() < dt * 1.8) s.surge = 0.6 + Math.random() * 0.6
          s.surge = Math.max(0, s.surge - dt * 2.2)
          const wob = 0.5 + 0.22 * Math.sin(s.t * 4.3) + 0.16 * Math.sin(s.t * 11.7 + 1.3)
            + 0.12 * Math.sin(s.t * 23.1 + 0.4) + (Math.random() - 0.5) * 0.2
          push = Math.max(0.2, Math.min(1.3, wob + s.surge * 0.55))
          const strength = flow * (0.45 + 0.5 * push) * s.power
          const aim = base + Math.sin(s.t * 2.3) * 0.07 + Math.sin(s.t * 6.1) * 0.05
          const count = Math.round((7 + 7 * push + 8 * s.surge) * flow)
          for (let i = 0; i < count; i++) {
            const angle = aim + (Math.random() - 0.5) * (0.07 + 0.16 * s.surge)
            const speed = vMax * strength * (0.82 + Math.random() * 0.2)
            s.particles.push({
              x: ox + (Math.random() - 0.5) * 5,
              y: oy + (Math.random() - 0.5) * 5,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: (3.2 + Math.random() * 2.6 + s.surge * 2.2) * Math.max(flow, 0.5),
              life: 1,
              kind,
            })
          }
          // Splashes that break off the sides of the gush
          const splash = Math.round((1 + 3 * s.surge + 2 * Math.random()) * flow)
          for (let i = 0; i < splash; i++) {
            const angle = aim + (Math.random() - 0.5) * 1.1
            const speed = vMax * strength * (0.4 + Math.random() * 0.5)
            s.particles.push({
              x: ox, y: oy,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: 1.6 + Math.random() * 2.4,
              life: 1,
              kind,
            })
          }
        } else {
          // Spurts: strong pulses about 1.4 times a second
          const spurt = Math.pow(Math.max(0, Math.sin(s.t * 9)), 2)
          push = spurt
          const strength = flow * (0.35 + 0.65 * spurt) * s.power
          // Main jet: a tight stream of drops that melt together on screen
          const jetCount = Math.round((3 + 3 * spurt) * (s.blood ? 0.45 : 1))
          for (let i = 0; i < jetCount; i++) {
            const angle = base + (Math.random() - 0.5) * 0.1 + Math.sin(s.t * 5) * 0.05
            const speed = vMax * strength * (0.9 + Math.random() * 0.1)
            s.particles.push({
              x: ox + (Math.random() - 0.5) * 3,
              y: oy + (Math.random() - 0.5) * 3,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: ((2.5 + 2.5 * spurt) * Math.max(flow, 0.5) + 1.5) * (s.blood ? 0.75 : 1),
              life: 1,
              kind,
            })
          }
          // Loose droplets that fly off the sides of the jet
          const extra = s.blood ? 0 : Math.round(2 * spurt * flow)
          for (let i = 0; i < extra; i++) {
            const angle = base + (Math.random() - 0.5) * 0.6
            const speed = vMax * strength * (0.55 + Math.random() * 0.35)
            s.particles.push({
              x: ox, y: oy,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              r: 1.8 + Math.random() * 2,
              life: 1,
              kind,
            })
          }
        }
        if (s.particles.length > 1500) s.particles.splice(0, s.particles.length - 1500)
        // Rainbow skin: a thick shower of heavy glitter mixed into the jet
        if (s.sparkly) {
          const n = Math.round((5 + 9 * push) * flow * (s.blood ? 0.5 : 1))
          const strength = flow * (0.4 + 0.6 * push) * s.power
          for (let i = 0; i < n; i++) {
            const angle = base + (Math.random() - 0.5) * 0.7
            const speed = vMax * strength * (0.55 + Math.random() * 0.45)
            s.glitter.push({
              x: ox + (Math.random() - 0.5) * 6,
              y: oy + (Math.random() - 0.5) * 6,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              size: 2.6 + Math.random() * 2.8,
              col: (Math.random() * GLITTER_COLOURS.length) | 0,
              rot: Math.random() * 6.28,
              spin: (Math.random() - 0.5) * 14,
              tw: 4 + Math.random() * 8,
              ph: Math.random() * 6.28,
              life: 1,
            })
          }
          if (s.glitter.length > 700) s.glitter.splice(0, s.glitter.length - 700)
        }
      }

      // Move the drops: they always fall down the screen (whichever way
      // the phone is held) and pool along the bottom
      const gy = GRAVITY
      const ps = s.particles
      let kind = 'milk'
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]
        if (p.kind === 'blood') kind = 'blood'
        else if (p.kind === 'water' && kind !== 'blood') kind = 'water'
        p.vy += gy * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        let resting = false
        if (p.y > h - p.r * 0.6) {
          p.y = h - p.r * 0.6
          p.vy = -Math.abs(p.vy) * 0.15
          p.vx *= 0.9
          resting = true
          // First touch down: a little drip sound for the bigger drops
          if (!p.landed) { p.landed = true; if (p.r > 2.2 && Math.random() < (p.kind === 'water' ? 0.25 : 1)) sound.current.plip(p.r, p.kind === 'blood') }
        }
        p.life -= dt * (resting ? (p.kind === 'water' ? 0.35 : 0.22) : 0.05)
        const gone = p.y < -60 || p.y > h + 60 || p.x < -60 || p.x > w + 60
        if (p.life <= 0 || gone) ps.splice(i, 1)
      }
      drawLiquid(ctx, liquid, ps, w, h, kind)

      // Glitter: lighter than the drops, so air slows it and it flutters
      const gs = s.glitter
      for (let i = gs.length - 1; i >= 0; i--) {
        const g = gs[i]
        // Heavy flakes: only a little air drag, so they fall nearly like
        // the drops, with a slight sideways flutter
        const drag = Math.exp(-dt * 0.5)
        g.vx = g.vx * drag + Math.sin(s.t * 3 + g.ph) * 18 * dt
        g.vy = g.vy * drag + GRAVITY * 0.85 * dt
        g.x += g.vx * dt
        g.y += g.vy * dt
        g.rot += g.spin * dt
        let resting = false
        if (g.y > h - g.size) {
          g.y = h - g.size; g.vy = 0; g.vx *= 0.8; g.spin *= 0.9
          resting = true
        }
        g.life -= dt * (resting ? 0.09 : 0.03)
        if (g.life <= 0 || g.x < -40 || g.x > w + 40) gs.splice(i, 1)
      }
      if (gs.length) drawGlitter(ctx, gs, s.t, dpr)

      // Sound follows what's on screen
      const wave = Math.sin(s.t * 9)
      if (s.bursting && !s.toy && wave > 0 && (s.lastWave ?? 0) <= 0) sound.current.squirt(s.power, s.blood)
      if (s.bursting && s.toy && s.surge > 0.55 && (s.lastSurge ?? 0) <= 0.55) sound.current.squirt(0.8, false)
      s.lastSurge = s.surge
      s.lastWave = wave
      sound.current.update({
        shake: s.phase === 'charge' && moving ? s.intensity : s.intensity * 0.3,
        flow,
        spurt: Math.pow(Math.max(0, wave), 2),
        power: s.power,
        t: s.t,
        blood: s.blood,
      })

      // Motion level fades when the phone goes still
      s.intensity = Math.max(0, s.intensity - dt * 0.5)

      hudTick += dt
      if (hudTick > 0.1) {
        hudTick = 0
        const bar = s.phase === 'burst' ? Math.max(0, s.burstLeft / roundOf(s).burst)
          : s.phase === 'charge' ? Math.min(1, s.progress / roundOf(s).need) : 0
        setHud((h) => ({ ...h, bar, phase: s.phase, round: s.round, blood: s.blood, toyCount: s.toyCount }))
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
    sound.current.unlock()
    if (performance.now() - s.swipedAt < 400) return // that was a swipe
    if (s.phase === 'over') {
      // Play again from round 1
      Object.assign(s, { round: 0, phase: 'charge', progress: 0, active: false, intensity: 0, blood: false, power: 1 })
      return
    }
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

  // Swipe left/right anywhere to change the brinjal's colour
  const onPointerDown = (e) => {
    state.current.pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() }
  }
  const onPointerUp = (e) => {
    const s = state.current
    const st = s.pointerStart
    s.pointerStart = null
    if (!st) return
    const dx = e.clientX - st.x
    const dy = e.clientY - st.y
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5 || performance.now() - st.t > 800) return
    s.swipedAt = performance.now()
    // Swiping skips skins that are still locked
    const open = SKINS.filter((k) => !isLocked(k))
    const i = open.findIndex((k) => k.id === skin)
    selectSkin(open[(i + (dx < 0 ? 1 : -1) + open.length) % open.length].id)
  }
  const flash = (text, ms = 1200) => {
    setSkinFlash(text)
    clearTimeout(flashTimer.current)
    flashTimer.current = setTimeout(() => setSkinFlash(null), ms)
  }
  const selectSkin = (id) => {
    const next = SKINS.find((k) => k.id === id)
    if (isLocked(next)) {
      flash(`🔒 ${next.name}: unlocks after ${UNLOCK_ROUNDS} rounds (${progress}/${UNLOCK_ROUNDS})`, 2200)
      return
    }
    setSkin(next.id)
    try { localStorage.setItem('brinjal-skin', next.id) } catch (_) { /* ignore */ }
    flash(next.name)
  }
  // The moment they open up: celebrate once
  useEffect(() => {
    if (!unlocked) return
    let seen = false
    try { seen = localStorage.getItem('wankeyy-unlocked') === '1'; localStorage.setItem('wankeyy-unlocked', '1') } catch (_) { /* ignore */ }
    if (!seen) flash('🔓 Unlocked: Rainbow Glitter, Roses & Wand!', 3500)
  }, [unlocked])

  const pct = Math.round(hud.bar * 100)
  const roundNo = hud.round + 1
  const need = isToy ? TOY_ROUND.need : ROUNDS[hud.round].need
  const hint = needsPermission
    ? 'Tap the brinjal, then move your phone'
    : hud.phase === 'burst'
      ? (hud.blood ? 'Uh oh. Nothing left but this 🩸' : 'Bursting 💦')
      : hud.phase === 'rest'
        ? `Round ${isToy ? hud.toyCount || 1 : roundNo} done`
        : hud.phase === 'over'
          ? 'Game over 💀 Tap to play again'
          : `Keep moving for ${need} seconds`
  const showNote = (hud.phase === 'rest' || hud.phase === 'over') && saveNote
  // How many rounds are finished, for the circled round markers
  const doneCount = hud.phase === 'rest' || hud.phase === 'over' ? hud.round + 1 : hud.round
  // Rounds finished in this game, for sharing and challenges
  const gameRounds = isToy ? hud.toyCount || 0 : doneCount
  const beatChallenge = challenge && challenge.rounds > 0 && gameRounds >= challenge.rounds
  // Buttons on the play area must not also count as a tap on the brinjal
  const own = { onClick: (e) => e.stopPropagation(), onPointerDown: (e) => e.stopPropagation(), onPointerUp: (e) => e.stopPropagation() }

  return (
    <>
      <div className="stage" onClick={onTap} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div ref={emojiRef} className="brinjal">
          <Brinjal skin={skin} rounds={isToy ? 0 : doneCount} tipRef={tipRef} />
        </div>
        <canvas ref={canvasRef} />
        <div className="hud">
          {isToy ? (
            <p className="toy-rounds">Round {(hud.toyCount || 0) + (hud.phase === 'rest' ? 0 : 1)} · no limit ∞</p>
          ) : (
          <ol className="rounds" aria-label={`Round ${Math.min(roundNo, 4)} of 4`}>
            {ROUNDS.map((r, i) => (
              <li key={i} className={i === hud.round && hud.phase !== 'over' ? 'now' : ''}>
                <Circled n={i + 1} filled={i < doneCount} done={i < doneCount}
                  color={r.blood ? '#FF9AA6' : '#FFE45C'} />
              </li>
            ))}
          </ol>
          )}
          <p className="hint" aria-live="polite">{hint}</p>
          {showNote && <p className="save-note">{saveNote}</p>}
          {gameRounds > 0 && (hud.phase === 'rest' || hud.phase === 'over' || hud.phase === 'charge') && (
            <button className="share-cta" {...own} onClick={(e) => { e.stopPropagation(); setShareOpen(true) }}>
              {beatChallenge ? `You beat ${challenge.name}! Brag 📤` : 'Challenge a friend 📤'}
            </button>
          )}
          <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className={`fill ${hud.phase === 'burst' ? (hud.blood ? 'red' : 'pink') : ''}`} style={{ width: `${pct}%` }} />
          </div>
          <p className={`sensor ${hud.sensor}`}>{sensorMessage(hud.sensor, needsPermission)}</p>
        </div>
      </div>

      <header className="topbar">
        <h1 className="wordmark">wankeyy</h1>
        <div className="top-actions">
        <button className={`sound-btn ${muted ? 'off' : ''} ${!muted && !soundReady ? 'waiting' : ''}`}
          onClick={toggleMute} aria-pressed={!muted}
          aria-label={muted ? 'Sound off. Turn sound on' : soundReady ? 'Sound on. Turn sound off' : 'Tap to start sound'}>
          <Speaker muted={muted} />
        </button>
        <button className="share-btn" onClick={() => setShareOpen(true)} aria-label="Share">
          <ShareIcon />
        </button>
        {leaderboardEnabled && (
          <button className="board-btn" onClick={() => setBoardOpen(true)} aria-label="Leaderboard">
            <Trophy />
            <span className={profile ? '' : 'board-label'}>{profile ? `#${profile.rank}` : 'Leaderboard'}</span>
          </button>
        )}
        </div>
      </header>

      <div className="swatches">
        {SKINS.map((k) => (
          <button key={k.id} className={`swatch ${k.id === skin ? 'on' : ''} ${isLocked(k) ? 'locked' : ''}`} onClick={() => selectSkin(k.id)}
            aria-label={isLocked(k) ? `${k.name}, locked until ${UNLOCK_ROUNDS} rounds` : k.name} aria-pressed={k.id === skin}>
            <span style={{ background: k.rainbow
              ? 'conic-gradient(#ff3d6e, #ff9a3c, #ffe14a, #3fe08a, #3ab4ff, #8a5cff, #ff5ad6, #ff3d6e)'
              : `linear-gradient(135deg, ${k.stops[0]}, ${k.stops[1]} 55%, ${k.stops[2]})` }}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                {k.veins && (
                  <path d="M7 18c-1-5 1-8 0-14M13 17c1-4-1-7 1-12M7 10c2-1 4-2 6-4" fill="none"
                    stroke={k.rainbow ? '#fff' : k.veins.vein} strokeOpacity={k.rainbow ? 0.8 : 1} strokeWidth="1.6" strokeLinecap="round" />
                )}
                {k.shape === 'rose' && (
                  <path d="M6 7c2 1.5 6 1.5 8 0-.3 5-2 8-4 8s-3.7-3-4-8zM10 7.5c-.6-2 0-4 .6-4.5" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
                )}
                {k.shape === 'wand' && (
                  <path d="M10 2.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7zM10 9.5v8" fill="none" stroke="#9a3c5c" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </svg>
            </span>
            {isLocked(k) && <Lock className="swatch-lock" />}
          </button>
        ))}
        <span className="swatch-hint">
          {unlocked ? 'or swipe ↔' : `🔒 ${Math.max(0, UNLOCK_ROUNDS - progress)} more ${UNLOCK_ROUNDS - progress === 1 ? 'round' : 'rounds'} to unlock`}
        </span>
      </div>
      {skinFlash && <p className="skin-flash">{skinFlash}</p>}

      {challenge && (
        <div className="challenge" role="status">
          <p>
            {beatChallenge
              ? <>🏆 You beat <b>{challenge.name}</b>! Send it back to them.</>
              : challenge.rounds > 0
                ? <>🍆 <b>{challenge.name}</b> challenged you: last {challenge.rounds} {challenge.rounds === 1 ? 'round' : 'rounds'}!</>
                : <>🍆 <b>{challenge.name}</b> sent you this. Shake your phone!</>}
          </p>
          <button className="icon-btn" onClick={() => setChallenge(null)} aria-label="Close challenge"><CloseX /></button>
        </div>
      )}
      <ShareSheet open={shareOpen} onClose={closeShare} rounds={gameRounds} name={profile?.nickname} />

      <LeaderboardSheet open={boardOpen} onClose={closeBoard} backend={backend}
        user={user} profile={profile} onProfile={setProfile} />
    </>
  )
}
