import React, { useEffect, useRef, useState } from 'react'
import { CloseX, Circled } from './Doodles.jsx'
import { providers, providerLabel } from '../lib/backend.js'
import { inAppName, openInBrowser, copyLink } from '../lib/inApp.js'

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const MEDAL = ['#FFE45C', '#DCE3EF', '#F7C590']

// Days until the weekly board starts again (Monday, midnight India time)
function resetIn() {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000)
  const day = ist.getUTCDay() // 0 = Sunday
  const days = (8 - day) % 7 || 7
  const hoursLeft = days * 24 - ist.getUTCHours()
  if (hoursLeft <= 24) return `Resets in ${Math.max(1, hoursLeft)} ${hoursLeft === 1 ? 'hour' : 'hours'}`
  return `Resets Monday · ${days} ${days === 1 ? 'day' : 'days'} left`
}

export default function LeaderboardSheet({ open, onClose, backend, user, profile, onProfile }) {
  const [rows, setRows] = useState(null)
  // Which board: this week (default) or all time
  const [tab, setTab] = useState('week')
  const [weekMissing, setWeekMissing] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const onCopy = async () => { if (await copyLink()) setCopied(true) }
  const panel = useRef(null)

  // Load the board whenever it's opened by someone with a name
  useEffect(() => {
    if (!open || !backend || !profile) return
    let live = true
    setError('')
    setRows(null)
    const load = tab === 'week' && !weekMissing
      ? backend.weekly(50).catch(() => {
        // Database not updated for weekly yet: show the all-time board
        if (live) { setWeekMissing(true); setTab('all') }
        return null
      })
      : backend.top(50)
    load.then((r) => live && r && setRows(r)).catch((e) => live && setError(e.message))
    return () => { live = false }
  }, [open, backend, profile, tab, weekMissing])

  // Esc closes; focus moves into the sheet when it opens
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => panel.current?.querySelector('button, input')?.focus(), 50)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t) }
  }, [open, onClose])

  if (!open) return null

  const saveName = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onProfile(await backend.setNickname(name))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  let body
  if (!backend || (user && profile === undefined)) {
    body = <p className="sheet-note">Loading…</p>
  } else if (!user) {
    body = (
      <>
        <p className="sheet-lead">Log in to see the leaderboard and get your rounds on it.</p>
        {inAppName && (
          <div className="inapp-note" role="note">
            <p>
              You're in the <b>{inAppName}</b> app's browser. It forgets your login when you close it,
              and Google may not let you sign in here.
            </p>
            <div className="inapp-actions">
              <button className="doodle-btn small" onClick={() => { if (!openInBrowser()) onCopy() }}>
                Open in browser
              </button>
              <button className="text-btn" onClick={onCopy}>{copied ? 'Link copied ✓' : 'Copy link'}</button>
            </div>
          </div>
        )}
        <div className="login-buttons">
          {providers.map((p) => (
            <button key={p} className="doodle-btn" onClick={() => backend.signIn(p)}>
              Continue with {providerLabel(p)}
            </button>
          ))}
        </div>
        <p className="sheet-note">Only the name you pick is shown. Never your email.</p>
      </>
    )
  } else if (!profile) {
    body = (
      <form className="name-form" onSubmit={saveName}>
        <label htmlFor="nick" className="sheet-lead">Pick a name for the leaderboard</label>
        <input id="nick" className="doodle-input" value={name} maxLength={20} autoComplete="off"
          placeholder="e.g. brinjal_baba" onChange={(e) => setName(e.target.value)} />
        {error && <p className="sheet-error" role="alert">{error}</p>}
        <button className="doodle-btn" disabled={busy || name.trim().length < 2}>
          {busy ? 'Saving…' : 'Save name'}
        </button>
      </form>
    )
  } else {
    body = (
      <>
        {!weekMissing && (
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'week'} className={tab === 'week' ? 'on' : ''} onClick={() => setTab('week')}>This week</button>
            <button role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'on' : ''} onClick={() => setTab('all')}>All time</button>
          </div>
        )}
        {tab === 'week' ? (
          <>
            <p className="sheet-lead">
              {profile.week_rank
                ? <>This week you're <b>#{profile.week_rank}</b> with {plural(profile.week_rounds, 'round', 'rounds')}.</>
                : <>No rounds this week yet. Finish one to get on the board.</>}
            </p>
            <p className="sheet-note reset">{resetIn()}</p>
          </>
        ) : (
          <p className="sheet-lead">
            You're <b>#{profile.rank}</b> with {plural(profile.rounds, 'round', 'rounds')}.
          </p>
        )}
        {error && <p className="sheet-error" role="alert">{error}</p>}
        {!rows && !error && <p className="sheet-note">Loading…</p>}
        {rows && rows.length === 0 && <p className="sheet-note">{tab === 'week' ? 'Nobody has played this week yet. Be first!' : "No one's on the board yet. Finish a round to be first."}</p>}
        {rows && rows.length > 0 && (
          <div className="board-head" aria-hidden="true"><span>Name</span><span>Rounds</span></div>
        )}
        {rows && rows.length > 0 && (
          <ol className="board">
            {rows.map((r, i) => (
              <li key={r.nickname} className={r.nickname === profile.nickname ? 'me' : ''}>
                <span className="place">
                  {i < 3 ? <Circled n={i + 1} filled color={MEDAL[i]} /> : <span className="num">{i + 1}</span>}
                </span>
                <span className="who">{r.nickname}</span>
                <span className="score" aria-label={plural(r.rounds, 'round', 'rounds')}>{r.rounds}</span>
              </li>
            ))}
          </ol>
        )}
        <button className="text-btn" onClick={() => backend.signOut()}>Log out</button>
      </>
    )
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section ref={panel} className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"
        onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2 id="sheet-title">Leaderboard</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close leaderboard"><CloseX /></button>
        </header>
        {body}
      </section>
    </div>
  )
}
