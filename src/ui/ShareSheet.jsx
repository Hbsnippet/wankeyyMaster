import React, { useEffect, useRef, useState } from 'react'
import { CloseX } from './Doodles.jsx'
import { challengeLink, shareText, targets, copy } from '../lib/share.js'

// Share / challenge a friend. rounds: how many rounds to brag about (0 for a
// plain invite). name: the player's leaderboard name, if they have one.
export default function ShareSheet({ open, onClose, rounds, name }) {
  const [copied, setCopied] = useState(false)
  const panel = useRef(null)

  useEffect(() => {
    if (!open) return
    setCopied(false)
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => panel.current?.querySelector('button, a')?.focus(), 50)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t) }
  }, [open, onClose])

  if (!open) return null

  const url = challengeLink(name, rounds)
  const text = shareText(rounds)
  const canNative = typeof navigator !== 'undefined' && !!navigator.share

  const native = async () => {
    try { await navigator.share({ title: 'wankeyy', text, url }) } catch (_) { /* closed */ }
  }
  const onCopy = async () => { if (await copy(`${text} ${url}`)) setCopied(true) }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section ref={panel} className="sheet" role="dialog" aria-modal="true" aria-labelledby="share-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2 id="share-title">{rounds > 0 ? 'Challenge a friend' : 'Share wankeyy'}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><CloseX /></button>
        </header>
        <p className="share-preview">{text}</p>
        {canNative && (
          <button className="doodle-btn share-main" onClick={native}>Share…</button>
        )}
        <div className="share-grid">
          {targets(text, url).map((t) => (
            <a key={t.id} className={`share-chip ${t.id}`} href={t.href} target="_blank" rel="noopener noreferrer">
              {t.label}
            </a>
          ))}
          <button className="share-chip copy" onClick={onCopy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
        </div>
        {rounds > 0 && (
          <p className="sheet-note">
            Your friends will see {name ? <b>{name}</b> : 'you'} challenged them to beat {rounds} {rounds === 1 ? 'round' : 'rounds'}.
          </p>
        )}
      </section>
    </div>
  )
}
