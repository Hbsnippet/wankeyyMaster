import React from 'react'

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

// One vein drawn as three overlapping strokes of decreasing length, so it is
// thickest where it starts and tapers off (the blur hides the steps)
function Tapered({ d, w, color, dx = 0, dy = 0 }) {
  const t = dx || dy ? `translate(${dx} ${dy})` : undefined
  const common = { d, stroke: color, fill: 'none', strokeLinecap: 'round', pathLength: 1, transform: t }
  return (
    <>
      <path {...common} strokeWidth={w * 0.55} />
      <path {...common} strokeWidth={w * 0.9} strokeDasharray="0.62 2" />
      <path {...common} strokeWidth={w * 1.3} strokeDasharray="0.3 2" />
    </>
  )
}

export default function Brinjal({ skin }) {
  const s = SKINS.find((k) => k.id === skin) || SKINS[0]
  const [c0, c1, c2] = s.stops
  return (
    <svg viewBox="0 0 100 200" width="100%" height="100%">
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
        <radialGradient id="spec" cx="0.36" cy="0.12" r="0.18">
          <stop offset="0" stopColor="#fff" stopOpacity={s.gloss + 0.25} />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="bodyClip">
          <path d={BODY} />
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

      <path d={BODY} fill="url(#skin)" />

      <g clipPath="url(#bodyClip)">
        <rect x="0" y="0" width="100" height="200" filter="url(#grain)" opacity="0.18" />
        {s.veins && (
          <g>
            {/* Soft shadow beside each vein, so it looks raised */}
            <g filter="url(#veinShadow)" opacity="0.5">
              {VEINS.map(([d, w], i) => <Tapered key={`s${i}`} d={d} w={w + 1.2} color="#1d0630" dx={0.9} dy={0.7} />)}
            </g>
            {/* The vein: thick where it starts, thinning out along its length */}
            <g filter="url(#veinSoft)" opacity="0.92">
              {VEINS.map(([d, w], i) => <Tapered key={`v${i}`} d={d} w={w} color="#4a3790" />)}
            </g>
            {/* Slightly lighter core: blood under thin skin */}
            <g filter="url(#veinSoft)" opacity="0.55">
              {VEINS.map(([d, w], i) => <Tapered key={`c${i}`} d={d} w={w * 0.5} color="#7462c4" />)}
            </g>
            {/* Light catching the top-left edge of each vein */}
            <g filter="url(#veinSoft)" opacity="0.45">
              {VEINS.map(([d, w], i) => <Tapered key={`h${i}`} d={d} w={Math.max(0.35, w * 0.3)} color="#efe2ff" dx={-0.6} dy={-0.5} />)}
            </g>
          </g>
        )}
        <rect x="0" y="0" width="100" height="200" fill="url(#ends)" />
        <rect x="0" y="0" width="100" height="200" fill="url(#spec)" />
      </g>

      {/* Long gloss stripe */}
      <path d="M38 22 C30 40 30 70 32 100" stroke="#fff" strokeOpacity={s.gloss}
        strokeWidth="6" fill="none" strokeLinecap="round" />

      {/* Green cap and stem */}
      <path d="M22 160 C30 150 40 168 50 156 C60 168 70 150 78 160 C74 176 62 178 50 172 C38 178 26 176 22 160 Z" fill="url(#leaf)" />
      <path d="M30 162 C36 160 42 166 48 162" stroke="#a6dc78" strokeOpacity=".5" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      <path d="M46 170 C46 182 48 190 54 196" stroke="#4a8a26" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M45 172 C45 182 47 188 51 193" stroke="#7cc443" strokeOpacity=".45" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
}
