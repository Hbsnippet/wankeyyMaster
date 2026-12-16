import { createClient } from '@supabase/supabase-js'

// Where the login is kept. Uses the browser's saved storage; if the browser
// blocks that (some private modes and app browsers), keeps it in memory so
// you at least stay logged in until the page is closed.
const memory = {}
const storage = {
  getItem(k) {
    try { return window.localStorage.getItem(k) ?? memory[k] ?? null } catch (_) { return memory[k] ?? null }
  },
  setItem(k, v) {
    memory[k] = v
    try { window.localStorage.setItem(k, v) } catch (_) { /* memory only */ }
  },
  removeItem(k) {
    delete memory[k]
    try { window.localStorage.removeItem(k) } catch (_) { /* ignore */ }
  },
}

// Remember which Google account was used, only on this device, so next time
// Google can skip the "choose an account" step
const HINT = 'wankeyy-login-hint'

export function create(url, key) {
  // Logins saved under Supabase's old default name: move them over once
  try {
    const old = `sb-${new window.URL(url).hostname.split('.')[0]}-auth-token`
    const saved = window.localStorage.getItem(old)
    if (saved && !window.localStorage.getItem('wankeyy-auth')) window.localStorage.setItem('wankeyy-auth', saved)
  } catch (_) { /* storage blocked */ }

  const sb = createClient(url, key, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
      storage,
      storageKey: 'wankeyy-auth',
    },
  })

  // Coming back to the tab after a while: make sure the login is fresh
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) sb.auth.stopAutoRefresh()
      else sb.auth.startAutoRefresh()
    })
  }

  // Database functions return a one-row table; unwrap it
  const one = ({ data, error }) => {
    if (error) throw new Error(error.message)
    return Array.isArray(data) ? data[0] || null : data
  }

  // Remove the one-time login code from the address bar after a sign-in
  const cleanUrl = () => {
    const u = new window.URL(window.location.href)
    if (u.searchParams.has('code')) {
      u.searchParams.delete('code')
      window.history.replaceState(null, '', u.pathname + u.search + u.hash)
    }
  }

  return {
    onAuthChange(cb) {
      const seen = (user) => {
        if (user?.email) storage.setItem(HINT, user.email)
        cb(user || null)
      }
      sb.auth.getSession().then(({ data }) => { seen(data.session?.user); cleanUrl() })
      const { data } = sb.auth.onAuthStateChange((_event, session) => seen(session?.user))
      return () => data.subscription.unsubscribe()
    },
    signIn(provider) {
      const hint = storage.getItem(HINT)
      return sb.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          // Google: go straight to the account used last time
          queryParams: provider === 'google' && hint ? { login_hint: hint } : undefined,
        },
      })
    },
    signOut() {
      // Logging out on purpose: forget the account too (shared phones)
      storage.removeItem(HINT)
      return sb.auth.signOut()
    },
    async me() {
      return one(await sb.rpc('me'))
    },
    async setNickname(name) {
      return one(await sb.rpc('set_nickname', { new_name: name }))
    },
    async recordRound(n) {
      return one(await sb.rpc('record_round', { round_no: n }))
    },
    // This week's board. Fails if the database update (schema.sql) hasn't
    // been run yet; the sheet then falls back to the all-time board.
    async weekly(limit = 50) {
      const { data, error } = await sb.rpc('weekly_top', { lim: limit })
      if (error) throw new Error(error.message)
      return data
    },
    async top(limit = 50) {
      const { data, error } = await sb
        .from('players')
        .select('nickname,rounds,games')
        .order('rounds', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(limit)
      if (error) throw new Error(error.message)
      return data
    },
  }
}
