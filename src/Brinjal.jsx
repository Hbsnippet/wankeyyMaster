import React, { useEffect, useRef, useState } from 'react'

// Brinjal skins. Swipe left/right on the screen to change.
export const SKINS = [
  {
    id: 'purple',
    name: 'Purple',
    stops: ['#c57be8', '#8e3fc0', '#4e1a78'],
    gloss: 0.35,
  },
  {
    id: 'yellow',
    name: 'Yellow',
    stops: ['#fff6b0', '#f2c230', '#a8740a'],
    gloss: 0.5,
  },
  {
    id: 'black',
    name: 'Black',
    stops: ['#5d5866', '#26222c', '#0b090e'],
    gloss: 0.55,
  },
  {
    id: 'veiny',
    name: 'Veiny',
    stops: ['#b46ad6', '#7a2fa8', '#3f145f'],
    gloss: 0.3,
    veins: true,
  },
]

// The body outline, shared by every skin (viewBox 0 0 100 200, tip at top)
const BODY = 'M50 6 C78 6 82 40 80 80 C78 120 82 150 70 165 L30 165 C18 150 22 120 20 80 C18 40 22 6 50 6 Z'

// Veins for the realistic skin: [path, thickness]. Main veins run the
// length of the body, with branches and fine capillaries coming off them.
const VEINS = [
  ['M44 152 C40 122 47 96 42 70 C39 50 44 32 49 16', 2.8],
  ['M62 156 C67 131 60 110 64 85 C67 64 62 45 57 28', 2.6],
  ['M42 70 C36 62 32 56 29 46', 1.7],
  ['M43 110 C50 101 56 96 63 86', 1.6],
  ['M64 85 C70 77 74 70 76 58', 1.6],
  ['M61 121 C54 117 49 112 46 103', 1.4],
  ['M29 142 C27 122 31 106 27 90', 1.5],
  ['M71 142 C74 128 72 117 75 104', 1.4],
  ['M47 40 C52 36 55 31 55 24', 1.1],
  ['M52 62 C55 56 58 51 57 44', 0.9],
  ['M36 128 C40 124 42 120 41 113', 0.9],
  ['M58 138 C63 134 66 128 66 121', 0.9],
  ['M33 96 C36 90 37 84 35 77', 0.8],
  ['M67 100 C70 96 71 91 69 86', 0.8],
]

// ---------------------------------------------------------------------------
// Sag: the brinjal gets softer each round. Instead of tilting the picture,
// every point of the drawing is bent: the base stays put and the body curls
// over more and more towards the tip, like it's going limp.
//
// Bending: a point at height y sits a fraction u of the way from the base
// (y = 165) to the tip (y = 6). The body's centre line turns by an angle
// that grows with u^1.45, so the bend is gentle near the base and strongest at
// the tip. Each point keeps its sideways distance from that centre line.
const BASE_Y = 165
const TIP_Y = 6
const LEN = BASE_Y - TIP_Y
// Higher = bend stays near the tip; lower = softer droop along the body
const BEND_POW = 1.45

// How limp it gets after 0, 1, 2, 3 and 4 finished rounds (radians the tip
// turns), and how old/dull it looks
export const SAG = [0, 0.45, 1.05, 1.7, 2.2]
export const AGE = [0, 0.3, 0.55, 0.8, 1]

function makeBend(angle) {
  // Centre line, worked out in small steps
  const N = 48
  const pts = [{ x: 50, y: BASE_Y, a: 0 }]
  for (let i = 1; i <= N; i++) {
    const u = i / N
    const a = angle * Math.pow(u, BEND_POW)
    const prev = pts[i - 1]
    const am = angle * Math.pow((i - 0.5) / N, BEND_POW)
    pts.push({ x: prev.x + Math.sin(am) * (LEN / N), y: prev.y - Math.cos(am) * (LEN / N), a })
  }
  const at = (u) => {
    const f = Math.max(0, Math.min(1, u)) * N
    const i = Math.min(N - 1, Math.floor(f))
    const t = f - i
    const p = pts[i], q = pts[i + 1]
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, a: p.a + (q.a - p.a) * t }
  }
  const warp = (x, y) => {
    if (!angle || y >= BASE_Y) return [x, y]
    const u = (BASE_Y - y) / LEN
    const c = at(u)
    // Past the tip (gloss etc.): carry on along the last direction
    const extra = u > 1 ? (u - 1) * LEN : 0
    const o = x - 50
    return [
      c.x + Math.sin(c.a) * extra + Math.cos(c.a) * o,
      c.y - Math.cos(c.a) * extra + Math.sin(c.a) * o,
    ]
  }
  const path = (d) => {
    if (!angle) return d
    const parts = d.match(/[A-Za-z]|-?\d*\.?\d+/g)
    let out = ''
    for (let i = 0; i < parts.length;) {
      const tok = parts[i]
      if (/[A-Za-z]/.test(tok)) { out += tok + ' '; i++; continue }
      const [x, y] = warp(+parts[i], +parts[i + 1])
      out += x.toFixed(2) + ' ' + y.toFixed(2) + ' '
      i += 2
    }
    return out.trim()
  }
  const end = at(1)
  return { path, point: warp, tip: { x: end.x, y: end.y, angle: end.a } }
}

// Smoothly moves the sag towards its target (it droops over about a second)
function useEased(target, ms = 1100) {
  const [v, setV] = useState(target)
  const cur = useRef(target)
  useEffect(() => {
    const from = cur.current
    if (from === target) return
    const start = performance.now()
    let raf
    const step = (now) => {
      const k = Math.min(1, (now - start) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      cur.current = from + (target - from) * e
      setV(cur.current)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

// Wrinkles that show up as it gets old: short creases across the body
const WRINKLES = [
  'M27 48 C36 52 46 50 54 47', 'M45 58 C55 62 66 60 75 55',
  'M24 92 C34 96 44 95 52 91', 'M50 104 C60 108 70 106 78 101',
  'M25 132 C35 136 46 135 55 131', 'M48 142 C58 146 67 144 76 139',
  'M33 72 C40 75 46 74 51 71', 'M56 120 C62 123 68 122 73 119',
]

// One vein drawn as three overlapping strokes of decreasing length, so it is
// thickest where it starts and tapers off (the blur hides the steps)
function Tapered({ d, w, color, dx = 0, dy = 0, bend }) {
  const t = dx || dy ? `translate(${dx} ${dy})` : undefined
  const common = { d: bend(d), stroke: color, fill: 'none', strokeLinecap: 'round', pathLength: 1, transform: t }
  return (
    <>
      <path {...common} strokeWidth={w * 0.55} />
      <path {...common} strokeWidth={w * 0.9} strokeDasharray="0.62 2" />
      <path {...common} strokeWidth={w * 1.3} strokeDasharray="0.3 2" />
    </>
  )
}

// rounds: how many rounds are finished (0..4). tipRef receives where the
// tip is now (viewBox units) and which way it points, for the spray.
export default function Brinjal({ skin, rounds = 0, tipRef }) {
  const s = SKINS.find((k) => k.id === skin) || SKINS[0]
  const [c0, c1, c2] = s.stops
  const level = Math.max(0, Math.min(SAG.length - 1, rounds))
  const sag = useEased(SAG[level])
  const age = useEased(AGE[level])
  const { path: bend, point, tip } = makeBend(sag)
  const [specX, specY] = point(36, 24)
  if (tipRef) tipRef.current = tip
  const body = bend(BODY)
  // Old: duller, a little darker, less shine
  const look = age ? { filter: `saturate(${1 - age * 0.45}) brightness(${1 - age * 0.12})` } : undefined
  return (
    <svg viewBox="0 0 100 200" width="100%" height="100%" overflow="visible" style={look}>
      <defs>
        {/* Side-to-side colour: lit on the left, shadow on the right */}
        <linearGradient id="skin" x1="0" x2="1">
          <stop offset="0" stopColor={c0} />
          <stop offset="0.45" stopColor={c1} />
          <stop offset="1" stopColor={c2} />
        </linearGradient>
        {/* Rounded ends: a little darker at the tip and the base */}
        <linearGradient id="ends" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.22" />
          <stop offset="0.12" stopColor="#000" stopOpacity="0" />
          <stop offset="0.85" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        {/* Bright spot near the tip */}
        <radialGradient id="spec" gradientUnits="userSpaceOnUse" cx={specX} cy={specY} r="24">
          <stop offset="0" stopColor="#fff" stopOpacity={s.gloss + 0.25} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="bodyClip">
          <path d={body} />
        </clipPath>
        {/* Fine skin texture so it doesn't look like flat plastic */}
        <filter id="grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="7" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.5 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        {/* Veins: a slight organic wobble (no perfectly smooth curves),
            then softened so they sit under the skin */}
        <filter id="veinSoft" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="d" />
          <feGaussianBlur in="d" stdDeviation="0.38" />
        </filter>
        <filter id="veinShadow" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" result="d" />
          <feGaussianBlur in="d" stdDeviation="1.1" />
        </filter>
        <linearGradient id="leaf" x1="0" x2="1">
          <stop offset="0" stopColor="#7cc443" />
          <stop offset="0.5" stopColor="#5fa832" />
          <stop offset="1" stopColor="#3f7d1f" />
        </linearGradient>
      </defs>

      <path d={body} fill="url(#skin)" />

      <g clipPath="url(#bodyClip)">
        <rect x="-100" y="-100" width="300" height="400" filter="url(#grain)" opacity={0.18 + age * 0.12} />
        {s.veins && (
          <g>
            {/* Soft shadow beside each vein, so it looks raised */}
            <g filter="url(#veinShadow)" opacity="0.5">
              {VEINS.map(([d, w], i) => <Tapered key={`s${i}`} d={d} w={w + 1.2} color="#1d0630" dx={0.9} dy={0.7} bend={bend} />)}
            </g>
            {/* The vein: thick where it starts, thinning out along its length */}
            <g filter="url(#veinSoft)" opacity="0.92">
              {VEINS.map(([d, w], i) => <Tapered key={`v${i}`} d={d} w={w} color="#4a3790" bend={bend} />)}
            </g>
            {/* Slightly lighter core: blood under thin skin */}
            <g filter="url(#veinSoft)" opacity="0.55">
              {VEINS.map(([d, w], i) => <Tapered key={`c${i}`} d={d} w={w * 0.5} color="#7462c4" bend={bend} />)}
            </g>
            {/* Light catching the top-left edge of each vein */}
            <g filter="url(#veinSoft)" opacity="0.45">
              {VEINS.map(([d, w], i) => <Tapered key={`h${i}`} d={d} w={Math.max(0.35, w * 0.3)} color="#efe2ff" dx={-0.6} dy={-0.5} bend={bend} />)}
            </g>
          </g>
        )}
        {/* Creases that deepen as it gets old */}
        {age > 0.05 && (
          <g fill="none" strokeLinecap="round">
            {WRINKLES.map((d, i) => (
              <g key={i}>
                <path d={bend(d)} stroke="#1a0826" strokeOpacity={age * 0.38} strokeWidth="1.6" />
                <path d={bend(d)} stroke="#fff" strokeOpacity={age * 0.16} strokeWidth="0.9" transform="translate(0 1.3)" />
              </g>
            ))}
          </g>
        )}
        <rect x="0" y="0" width="100" height="200" fill="url(#ends)" opacity={1 - sag / 3} />
        <rect x="-100" y="-100" width="300" height="400" fill="url(#spec)" opacity={1 - age * 0.6} />
      </g>

      {/* Long gloss stripe */}
      <path d={bend('M38 22 C30 40 30 70 32 100')} stroke="#fff" strokeOpacity={s.gloss * (1 - age * 0.7)}
        strokeWidth="6" fill="none" strokeLinecap="round" />

      {/* Green cap and stem */}
      <path d="M22 160 C30 150 40 168 50 156 C60 168 70 150 78 160 C74 176 62 178 50 172 C38 178 26 176 22 160 Z" fill="url(#leaf)" />
      <path d="M30 162 C36 160 42 166 48 162" stroke="#a6dc78" strokeOpacity=".5" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M46 170 C46 182 48 190 54 196" stroke="#4a8a26" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M45 172 C45 182 47 188 51 193" stroke="#7cc443" strokeOpacity=".45" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
}
