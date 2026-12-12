// Leaderboard + login. Uses Supabase when its URL and public key are set in
// the environment (see README → Leaderboard setup). Without them the
// leaderboard button is hidden and the toy works exactly as before.
const DEMO = import.meta.env.VITE_LEADERBOARD_DEMO === '1'
const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

export const leaderboardEnabled = DEMO || !!(URL && KEY)

// Which login buttons to show: comma-separated Supabase provider ids
export const providers = (import.meta.env.VITE_AUTH_PROVIDERS || 'google')
  .split(',').map((p) => p.trim()).filter(Boolean)

export const providerLabel = (p) =>
  ({ google: 'Google', twitter: 'X', discord: 'Discord', github: 'GitHub' }[p] || p)

let loading = null
// Loaded on demand so the login code doesn't slow down the first paint
export function loadBackend() {
  if (!leaderboardEnabled) return Promise.resolve(null)
  if (!loading) {
    loading = DEMO
      ? import('./demoBackend.js').then((m) => m.create())
      : import('./supabaseBackend.js').then((m) => m.create(URL, KEY))
  }
  return loading
}
