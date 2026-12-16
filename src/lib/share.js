// Sharing and challenge links.
//
// A challenge link is the normal site address with ?c=<name>&r=<rounds>.
// Whoever opens it sees "<name> challenged you: beat <rounds> rounds".
export const SITE = 'https://wankerrr.vercel.app/'

const NAME_OK = /^[A-Za-z0-9_. -]{1,20}$/

export function challengeLink(name, rounds) {
  const u = new URL(SITE)
  if (name && NAME_OK.test(name)) u.searchParams.set('c', name)
  if (rounds > 0) u.searchParams.set('r', String(Math.min(999, Math.round(rounds))))
  return u.toString()
}

// The message that goes with the link
export function shareText(rounds) {
  if (rounds > 0) {
    return `I lasted ${rounds} ${rounds === 1 ? 'round' : 'rounds'} on wankeyy 🍆💦 Think you can beat me?`
  }
  return 'Shake your phone, fill the meter, make it burst 🍆💦 How many rounds can you last?'
}

// A challenge someone sent: read once from the address, then removed from
// the address bar so it isn't shared on again by accident
export function readChallenge() {
  try {
    const u = new URL(window.location.href)
    const c = (u.searchParams.get('c') || '').trim()
    const r = parseInt(u.searchParams.get('r') || '', 10)
    if (!u.searchParams.has('c') && !u.searchParams.has('r')) return null
    u.searchParams.delete('c')
    u.searchParams.delete('r')
    window.history.replaceState(null, '', u.pathname + u.search + u.hash)
    return {
      name: NAME_OK.test(c) ? c : 'A friend',
      rounds: Number.isFinite(r) && r > 0 && r < 1000 ? r : 0,
    }
  } catch (_) {
    return null
  }
}

// Where to share: each opens that app's own "new post / message" screen
export function targets(text, url) {
  const t = encodeURIComponent(text)
  const u = encodeURIComponent(url)
  return [
    { id: 'x', label: 'Post on X', href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { id: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}` },
    { id: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${t}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'reddit', label: 'Reddit', href: `https://www.reddit.com/submit?url=${u}&title=${t}` },
  ]
}

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch (_) {
    // Older browsers: a hidden text box and the copy command
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      ta.remove()
      return ok
    } catch (_) {
      return false
    }
  }
}
