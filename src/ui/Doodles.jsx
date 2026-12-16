import React from 'react'

// Hand-drawn icons: ballpoint strokes, slightly uneven on purpose
const pen = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }

export function Trophy(props) {
  return (
    <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true" {...props}>
      <path {...pen} d="M9.5 5.2c4.1-.6 9-.5 13 .2-.2 5.6-1.4 10.3-6.6 11.3C10.9 15.9 9.6 10.9 9.5 5.2z" />
      <path {...pen} d="M9.7 7.6C6.2 7.3 5.4 9.6 6.3 11.6c.8 1.7 2.6 2.6 4.4 2.8M22.4 7.7c3.4-.5 4.4 1.7 3.6 3.7-.7 1.8-2.4 2.7-4.3 3" />
      <path {...pen} d="M16 16.9c-.2 2.4.1 4.5.4 6.4M11.4 26.6c3-.9 6.5-1 9.6-.2M12.6 23.6c2.3-.4 4.6-.4 6.9 0" />
    </svg>
  )
}

// Little hand-drawn speaker: sound waves when on, a cross when muted
export function Speaker({ muted, ...props }) {
  return (
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" {...props}>
      <path {...pen} d="M5.4 12.6c1.9-.3 3.8-.2 5.6-.2l5.9-5.2c.4 6 .5 11.7.1 17.7l-6-5c-1.9.1-3.7.1-5.6-.2-.4-2.4-.4-4.8 0-7.1z" />
      {muted
        ? <path {...pen} d="M20.8 12.4c2.2 2.3 4.3 4.6 6.4 7M27 12.2c-2.1 2.4-4.1 4.8-6.3 7.3" />
        : <path {...pen} d="M20.6 12.1c1.6 2.2 1.7 5.6-.1 7.9M23.9 9c3.4 3.8 3.5 10.2.1 14" />}
    </svg>
  )
}

export function CloseX(props) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...props}>
      <path {...pen} d="M5.6 5.2c4.4 4.2 8.6 8.9 12.8 13.6M18.2 5.6C13.9 9.7 9.6 14 5.3 18.6" />
    </svg>
  )
}

// Hand-circled number used for round markers and podium places
export function Circled({ n, filled, done, color = '#FFE45C' }) {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
      {filled && <path d="M8 21c-.6-8 6-13.4 13-13 7.6.5 11.7 6.5 11 13-.7 6.7-6.4 11-13 10.6C12.4 31.3 8.4 27 8 21z" fill={color} />}
      <path {...pen} strokeWidth="2" d="M20.5 6.4C12 5.8 6.2 12 6.6 20.2c.4 7.6 6.6 12.6 14 12.2 7.6-.4 12.9-6.2 12.5-13.3C32.7 11.6 26.8 6.5 19.4 7.4" />
      <text x="20" y="26.5" textAnchor="middle" fontSize="17" fontWeight="700" fill="currentColor" style={{ fontFamily: 'inherit' }}>{n}</text>
      {done && <path {...pen} strokeWidth="2.4" d="M9 30.5C15 22 22 14.5 32.5 8.5" />}
    </svg>
  )
}

// Share: a box with an arrow flying out of it
export function ShareIcon(props) {
  return (
    <svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true" {...props}>
      <path {...pen} d="M11.4 12.2c-1.9 0-3.6 0-5.2.3-.4 4.6-.3 9.6.2 14 6.3.5 12.9.5 19.3 0 .4-4.5.4-9.2.1-13.9-1.6-.3-3.4-.4-5.2-.4" />
      <path {...pen} d="M16.2 19.4c-.2-5.2-.1-10.6.3-15.2M11.2 8.6c1.8-1.6 3.4-3.2 5.1-4.9 1.6 1.6 3.4 3.3 5 5" />
    </svg>
  )
}

// Padlock for skins that aren't unlocked yet
export function Lock(props) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" {...props}>
      <path d="M5.4 11.2c4.4-.4 8.8-.4 13.2 0 .4 3.2.4 6.4 0 9.5-4.4.4-8.8.4-13.2 0-.4-3.1-.4-6.3 0-9.5z" fill="#FFE45C" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path {...pen} strokeWidth="2" d="M8.2 11c-.3-3.3.6-6.6 3.9-6.7 3.4-.1 4.2 3.2 3.9 6.6" />
      <path {...pen} strokeWidth="2" d="M12 14.6v2.6" />
    </svg>
  )
}
