import { createClient } from '@supabase/supabase-js'

export function create(url, key) {
  const sb = createClient(url, key, {
    auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true },
  })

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
      sb.auth.getSession().then(({ data }) => { cb(data.session?.user || null); cleanUrl() })
      const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session?.user || null))
      return () => data.subscription.unsubscribe()
    },
    signIn(provider) {
      return sb.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin + window.location.pathname },
      })
    },
    signOut() {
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
