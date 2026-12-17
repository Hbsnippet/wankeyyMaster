import React, { useEffect, useRef, useState } from 'react'

// Skins. Tap a dot or swipe left/right on the screen to change.
//   shape: which drawing to use (brinjal, rose, wand)
//   veins: raised veins, with their own colours for that skin tone
//   spray: 'glitter' adds sparkly flakes to the burst
const VEIN_COOL = { shadow: '#1d0630', vein: '#4a3790', core: '#7462c4', hi: '#efe2ff' }
export const SKINS = [
  {
    id: 'veiny', name: 'Veiny Purple', shape: 'brinjal',
    stops: ['#b46ad6', '#7a2fa8', '#3f145f'], gloss: 0.3, veins: VEIN_COOL,
  },
  {
    id: 'veiny-brown', name: 'Veiny Brown', shape: 'brinjal',
    stops: ['#b07a52', '#74462a', '#3a1f10'], gloss: 0.28,
    veins: { shadow: '#1a0a03', vein: '#4a2a1a', core: '#6e4a3a', hi: '#f2d6bf' },
  },
  {
    id: 'veiny-pink', name: 'Veiny Pink', shape: 'brinjal',
    stops: ['#f8c6c6', '#e0909a', '#9a4a58'], gloss: 0.32,
    veins: { shadow: '#5a1e2c', vein: '#7a5aa8', core: '#a08ad2', hi: '#fff2f4' },
  },
  {
    id: 'veiny-tan', name: 'Veiny Tan', shape: 'brinjal',
    stops: ['#f2cc9e', '#cc9260', '#7e4f2a'], gloss: 0.3,
    veins: { shadow: '#3e2210', vein: '#6c5a8c', core: '#8f80b4', hi: '#fff3e2' },
  },
  {
    id: 'veiny-black', name: 'Veiny Black', shape: 'brinjal',
    stops: ['#5d5866', '#26222c', '#0b090e'], gloss: 0.5,
    veins: { shadow: '#000000', vein: '#141018', core: '#3a3446', hi: '#a49eb2' },
  },
  {
    id: 'veiny-blue', name: 'Veiny Blue', shape: 'brinjal',
    stops: ['#86ccff', '#2f80d8', '#123c7a'], gloss: 0.38,
    veins: { shadow: '#04142e', vein: '#0d2c66', core: '#2f5cb0', hi: '#e2f2ff' },
  },
  {
    id: 'rainbow', name: 'Rainbow Glitter ✨', shape: 'brinjal', rainbow: true, spray: 'glitter', locked: true,
    stops: ['#ff5a7a', '#ffd84a', '#7a5cff'], gloss: 0.55,
    veins: { shadow: '#2a0a4a', vein: '#5a2a9a', core: '#c8b4ff', hi: '#ffffff' },
  },
  {
    id: 'rose', name: 'Rose', shape: 'rose', locked: true,
    stops: ['#ff79a6', '#e8265f', '#8c0e36'], gloss: 0.5,
  },
  {
    id: 'rose-purple', name: 'Purple Rose', shape: 'rose', locked: true,
    stops: ['#dc96f7', '#a33fd8', '#5a1888'], gloss: 0.5,
  },
  {
    id: 'wand', name: 'Wand', shape: 'wand', locked: true,
    stops: ['#ffe0ea', '#f4a8c0', '#be6886'], gloss: 0.45,
  },
]

// Locked skins open up after this many finished rounds (on this phone, or
// on the player's leaderboard account, whichever is more)
export const UNLOCK_ROUNDS = 10

// Old saved choices from before the plain colours were removed
export const OLD_SKINS = { purple: 'veiny', yellow: 'veiny-tan', black: 'veiny-black' }

// The body outline, shared by every skin (viewBox 0 0 100 200, tip at top)
// The drawing is laid out in a 100 x 200 box, but as it droops the tip
// swings out to the right (up to x ≈ 165) and up past the top. iPhone Safari
// cuts an <svg> that has a CSS filter (the drop shadow) off at its own box,
// so the svg's box is made bigger than the 100 x 200 area: VIEW_BOX adds
// room on every side and .brinjal .layer (styles.css) grows the element by
// the same proportions, so the drawing stays exactly where it was.
const VIEW_BOX = '-10 -10 190 220'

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

// ---------------------------------------------------------------------------
// Shapes. Each is drawn in the same 100 x 200 box with the tip at the top
// (y = 6) and the base around y = 165, so sagging and the spray work the same.
// ---------------------------------------------------------------------------
const SHAPES = {
  brinjal: {
    body: BODY,
    gloss: [['M38 22 C30 40 30 70 32 100', 6]],
  },
  // A rose bud with flared petals, a tongue poking out the top, a gold
  // collar and a curly stem
  rose: {
    body: 'M50 165 C28 165 18 148 18 116 C18 88 28 72 28 58 C24 50 19 43 21 35 C33 42 43 45 50 45 C57 45 67 42 79 35 C81 43 76 50 72 58 C72 72 82 88 82 116 C82 148 72 165 50 165 Z',
    gloss: [['M28 74 C24 92 24 120 29 146', 5], ['M46 14 C44 22 44 30 45 38', 2.5]],
  },
  // A massage wand: round head, slim neck, long handle with buttons
  wand: {
    body: 'M50 6 C70 6 82 16 82 32 C82 48 72 56 60 60 C58 64 58 70 62 76 C67 82 68 90 68 100 L67 168 L33 168 L32 100 C32 90 33 82 38 76 C42 70 42 64 40 60 C28 56 18 48 18 32 C18 16 30 6 50 6 Z',
    gloss: [['M28 18 C24 26 24 36 28 44', 5], ['M38 86 C36 110 36 140 37 162', 4]],
  },
}

// Petal folds drawn on the rose
const PETALS = [
  'M50 58 C40 78 33 100 36 134', 'M50 58 C60 78 67 100 64 134',
  'M28 70 C40 78 46 92 44 112', 'M72 70 C60 78 54 92 56 112',
  'M22 100 C30 112 32 130 30 150', 'M78 100 C70 112 68 130 70 150',
]

// Fixed spots for the sparkles on the rainbow skin: [x, y, size, delay]
const SPARKLES = [
  [36, 30, 3.2, 0], [60, 42, 2.4, 0.7], [44, 58, 2, 1.3], [68, 70, 3, 0.4],
  [30, 78, 2.6, 1.8], [52, 86, 3.6, 1], [40, 102, 2.2, 0.2], [66, 108, 2.8, 1.5],
  [28, 120, 2.4, 0.9], [54, 124, 2, 2.1], [70, 136, 3, 0.6], [38, 142, 2.8, 1.2],
  [56, 150, 2.2, 0.3], [48, 22, 1.8, 1.7], [62, 96, 1.8, 2.4], [34, 64, 1.6, 0.5],
]
const star = (x, y, r) => {
  const k = r * 0.22
  return `M${x} ${y - r}L${x + k} ${y - k}L${x + r} ${y}L${x + k} ${y + k}L${x} ${y + r}L${x - k} ${y + k}L${x - r} ${y}L${x - k} ${y - k}Z`
}

// rounds: how many rounds are finished (0..4). tipRef receives where the
// tip is now (viewBox units) and which way it points, for the spray.
export default function Brinjal({ skin, rounds = 0, tipRef }) {
  const s = SKINS.find((k) => k.id === skin) || SKINS[0]
  const shape = SHAPES[s.shape] || SHAPES.brinjal
  const [c0, c1, c2] = s.stops
  const level = Math.max(0, Math.min(SAG.length - 1, rounds))
  const sag = useEased(SAG[level])
  const age = useEased(AGE[level])
  const { path: bend, point, tip } = makeBend(sag)
  const [specX, specY] = point(36, 24)
  // Two invisible markers on the centre line: right at the tip, and a little
  // behind it. The game reads where they really are on screen to aim the spray.
  const [tipAx, tipAy] = point(50, TIP_Y)
  const [tipBx, tipBy] = point(50, TIP_Y + 12)
  if (tipRef) tipRef.current = tip
  const body = bend(shape.body)
  const V = s.veins
  // Old: duller, a little darker, less shine
  // (the drop shadow sits here, on the still drawing, not on the moving effects)
  const shadow = 'drop-shadow(3px 5px 0 rgba(35, 40, 92, 0.12))'
  const look = { filter: age ? `saturate(${1 - age * 0.45}) brightness(${1 - age * 0.12}) ${shadow}` : shadow }
  return (
    <>
    <svg className="layer" viewBox={VIEW_BOX} overflow="visible" style={look}>
      <defs>
        {/* Side-to-side colour: lit on the left, shadow on the right */}
        <linearGradient id="skin" x1="0" x2="1">
          <stop offset="0" stopColor={c0} />
          <stop offset="0.45" stopColor={c1} />
          <stop offset="1" stopColor={c2} />
        </linearGradient>
        {/* Rainbow: bands that slowly flow along the body */}
        <linearGradient id="rainbow" x1="0" y1="0" x2="0.35" y2="0.5" spreadMethod="reflect">
          <stop offset="0" stopColor="#ff3d6e" />
          <stop offset="0.18" stopColor="#ff9a3c" />
          <stop offset="0.36" stopColor="#ffe14a" />
          <stop offset="0.54" stopColor="#3fe08a" />
          <stop offset="0.72" stopColor="#3ab4ff" />
          <stop offset="0.9" stopColor="#8a5cff" />
          <stop offset="1" stopColor="#ff5ad6" />
        </linearGradient>
        {/* Round shading laid over the rainbow */}
        <linearGradient id="shade" x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#1a0030" stopOpacity="0.5" />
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
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
        <linearGradient id="leaf" x1="0" x2="1">
          <stop offset="0" stopColor="#7cc443" />
          <stop offset="0.5" stopColor="#5fa832" />
          <stop offset="1" stopColor="#3f7d1f" />
        </linearGradient>
        <linearGradient id="gold" x1="0" x2="1">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.35" stopColor="#e2b453" />
          <stop offset="0.7" stopColor="#a8772a" />
          <stop offset="1" stopColor="#f3d68a" />
        </linearGradient>
      </defs>

      {/* Rose: the inside of the cup and the tongue sit behind the front petals */}
      {s.shape === 'rose' && (
        <>
          <path d={bend('M21 35 C30 26 70 26 79 35 C67 44 33 44 21 35 Z')} fill={c2} />
          <path d={bend('M41 48 C39 28 43 9 50 6 C57 9 61 28 59 48 Z')} fill="url(#skin)" />
          <path d={bend('M50 12 C49 22 49 32 50 44')} stroke={c2} strokeOpacity=".45" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        </>
      )}

      <path d={body} fill={s.rainbow ? 'url(#rainbow)' : 'url(#skin)'} />

      <g clipPath="url(#bodyClip)">
        {s.rainbow && <rect x="-100" y="-100" width="300" height="400" fill="url(#shade)" />}
        <rect x="-100" y="-100" width="300" height="400" filter="url(#grain)"
          opacity={(s.shape === 'brinjal' ? 0.18 : 0.08) + age * 0.12} />
        {V && (
          <g>
            {/* Soft shadow beside each vein, so it looks raised */}
            <g filter="url(#veinShadow)" opacity="0.5">
              {VEINS.map(([d, w], i) => <Tapered key={`s${i}`} d={d} w={w + 1.2} color={V.shadow} dx={0.9} dy={0.7} bend={bend} />)}
            </g>
            {/* The vein: thick where it starts, thinning out along its length */}
            <g filter="url(#veinSoft)" opacity={s.rainbow ? 0.6 : 0.92}>
              {VEINS.map(([d, w], i) => <Tapered key={`v${i}`} d={d} w={w} color={V.vein} bend={bend} />)}
            </g>
            {/* Slightly lighter core: blood under thin skin */}
            <g filter="url(#veinSoft)" opacity="0.55">
              {VEINS.map(([d, w], i) => <Tapered key={`c${i}`} d={d} w={w * 0.5} color={V.core} bend={bend} />)}
            </g>
            {/* Light catching the top-left edge of each vein */}
            <g filter="url(#veinSoft)" opacity="0.45">
              {VEINS.map(([d, w], i) => <Tapered key={`h${i}`} d={d} w={Math.max(0.35, w * 0.3)} color={V.hi} dx={-0.6} dy={-0.5} bend={bend} />)}
            </g>
          </g>
        )}
        {s.shape === 'rose' && (
          <g fill="none" strokeLinecap="round">
            {PETALS.map((d, i) => (
              <g key={i}>
                <path d={bend(d)} stroke={c2} strokeOpacity=".55" strokeWidth="1.6" />
                <path d={bend(d)} stroke="#fff" strokeOpacity=".3" strokeWidth=".8" transform="translate(-1 -.6)" />
              </g>
            ))}
          </g>
        )}
        {s.shape === 'wand' && (
          <g fill="none" strokeLinecap="round">
            {/* Neck groove and diagonal grip ribs */}
            <path d={bend('M36 60 C44 64 56 64 64 60')} stroke={c2} strokeOpacity=".6" strokeWidth="2" />
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <path key={i} d={bend(`M30 ${150 - i * 10} L70 ${128 - i * 10}`)} stroke={c2} strokeOpacity=".25" strokeWidth="1.1" />
            ))}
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

      {/* Long gloss stripes */}
      {shape.gloss.map(([d, w], i) => (
        <path key={i} d={bend(d)} stroke="#fff" strokeOpacity={s.gloss * (1 - age * 0.7)}
          strokeWidth={w} fill="none" strokeLinecap="round" />
      ))}

      {s.shape === 'brinjal' && (
        <>
          {/* Green cap and stem */}
          <path d="M22 160 C30 150 40 168 50 156 C60 168 70 150 78 160 C74 176 62 178 50 172 C38 178 26 176 22 160 Z" fill="url(#leaf)" />
          <path d="M30 162 C36 160 42 166 48 162" stroke="#a6dc78" strokeOpacity=".5" strokeWidth="1.2" fill="none" strokeLinecap="round" />
          <path d="M46 170 C46 182 48 190 54 196" stroke="#4a8a26" strokeWidth="7" fill="none" strokeLinecap="round" />
          <path d="M45 172 C45 182 47 188 51 193" stroke="#7cc443" strokeOpacity=".45" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      )}

      {s.shape === 'rose' && (
        <>
          {/* Glowing buttons */}
          {[100, 122].map((y) => {
            const [bx, by] = point(50, y)
            return (
              <g key={y}>
                <circle cx={bx} cy={by} r="6" fill="#ffd2ec" opacity=".7" filter="url(#glow)" />
                <circle cx={bx} cy={by} r="5.2" fill={c1} stroke="#ffe0f2" strokeWidth="1.1" />
              </g>
            )
          })}
          {(() => { const [bx, by] = point(50, 100); return <path d={`M${bx - 3} ${by}h1.5l1-2 1.2 4 1-2h1.3`} stroke="#ffe0f2" strokeWidth=".8" fill="none" strokeLinejoin="round" /> })()}
          {(() => { const [bx, by] = point(50, 122); return <path d={`M${bx - 1.9} ${by - 1.4}a2.6 2.6 0 1 0 3.8 0M${bx} ${by - 2.8}v2.4`} stroke="#ffe0f2" strokeWidth=".8" fill="none" strokeLinecap="round" /> })()}
          {/* Gold collar and curly stem */}
          <path d="M33 160 L67 160 L61 172 L39 172 Z" fill="url(#gold)" />
          {[38, 44, 50, 56, 62].map((x) => <path key={x} d={`M${x} 161 L${x + (50 - x) * 0.2} 171`} stroke="#8a5a14" strokeOpacity=".5" strokeWidth=".8" />)}
          <path d="M50 172 C50 186 34 194 30 184 C27 175 44 174 52 197" stroke="url(#skin)" strokeWidth="6" fill="none" strokeLinecap="round" />
        </>
      )}

      {s.shape === 'wand' && (
        <>
          {/* Buttons on the handle */}
          {[112, 127, 142].map((y) => {
            const [bx, by] = point(52, y)
            return <circle key={y} cx={bx} cy={by} r="5" fill="none" stroke={c2} strokeOpacity=".7" strokeWidth="1.3" />
          })}
          {/* Gold end cap */}
          <path d="M33 168 L67 168 C67 182 62 190 50 190 C38 190 33 182 33 168 Z" fill="url(#gold)" />
          <path d="M36 172 C38 180 42 184 46 186" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </>
      )}
      <circle className="tip-a" cx={tipAx} cy={tipAy} r="0.5" fill="none" />
      <circle className="tip-b" cx={tipBx} cy={tipBy} r="0.5" fill="none" />
    </svg>
    {s.rainbow && (
      // Moving shine and twinkling glitter live in their own light layer, so
      // the heavy textured drawing underneath is not redrawn every frame
      <svg className="layer fx" viewBox={VIEW_BOX} overflow="visible" aria-hidden="true">
        <defs>
          <clipPath id="fxClip"><path d={body} /></clipPath>
          <linearGradient id="holo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.5" />
            <stop offset="0.65" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g clipPath="url(#fxClip)" opacity={1 - age * 0.6}>
          <rect className="holo" x="-60" y="-60" width="220" height="320" fill="url(#holo)" />
          {SPARKLES.map(([x, y, r, delay], i) => {
            const [px, py] = point(x, y)
            return <path key={i} className="twinkle" d={star(px, py, r)} fill="#fff"
              style={{ animationDelay: `${delay}s` }} />
          })}
        </g>
      </svg>
    )}
    </>
  )
}
