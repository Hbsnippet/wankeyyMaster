// Offline stand-in for Supabase, used only in test builds
// (VITE_LEADERBOARD_DEMO=1). Mirrors the database rules in supabase/schema.sql.
const SEED = [
  ['ShakeShakeShake', 212], ['brinjal_baba', 187], ['Mr Wobbly', 150], ['eggplant.enjoyer', 98],
  ['tired wrist', 77], ['Aubergine Andy', 60], ['nightshift', 41], ['purple_rain', 33],
  ['lil veiny', 20], ['first timer', 4],
]

export function create() {
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (_) { return d } }
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (_) { /* ignore */ } }
  let user = load('demo-user', null)
  let me = load('demo-me', null)
  const listeners = new Set()
  const emit = () => listeners.forEach((cb) => cb(user))
  // Made-up weekly numbers for the seed players
  const WEEK = { ShakeShakeShake: 31, brinjal_baba: 12, 'Mr Wobbly': 25, 'eggplant.enjoyer': 9, 'lil veiny': 18, 'first timer': 4 }
  const weekRows = () => Object.entries(WEEK).map(([nickname, rounds]) => ({ nickname, rounds }))
  const withRank = () => me && {
    ...me,
    rank: SEED.filter(([, r]) => r > me.rounds).length + 1,
    week_rounds: me.week_rounds || 0,
    week_rank: me.week_rounds ? weekRows().filter((r) => r.rounds > me.week_rounds).length + 1 : null,
  }
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), 250))
  return {
    onAuthChange(cb) { listeners.add(cb); cb(user); return () => listeners.delete(cb) },
    async signIn() { user = { id: 'demo' }; save('demo-user', user); emit() },
    async signOut() { user = null; save('demo-user', null); emit() },
    async me() { return wait(user ? withRank() : null) },
    async setNickname(name) {
      name = (name || '').trim()
      if (!/^[A-Za-z0-9_. -]{2,20}$/.test(name)) throw new Error('Use 2 to 20 letters, numbers, spaces, dots, dashes or underscores')
      if (SEED.some(([n]) => n.toLowerCase() === name.toLowerCase())) throw new Error('That name is taken')
      me = { nickname: name, rounds: me?.rounds || 0, games: me?.games || 0 }
      save('demo-me', me)
      return wait(withRank())
    },
    async recordRound(n) {
      if (!me) throw new Error('Pick a name first')
      me = { ...me, rounds: me.rounds + 1, games: me.games + (n === 4 ? 1 : 0), week_rounds: (me.week_rounds || 0) + 1 }
      save('demo-me', me)
      return wait(withRank())
    },
    async weekly() {
      const rows = weekRows()
      if (me?.week_rounds) rows.push({ nickname: me.nickname, rounds: me.week_rounds })
      return wait(rows.sort((a, b) => b.rounds - a.rounds))
    },
    async top() {
      const rows = SEED.map(([nickname, rounds]) => ({ nickname, rounds, games: Math.floor(rounds / 4) }))
      if (me) rows.push({ ...me })
      return wait(rows.sort((a, b) => b.rounds - a.rounds))
    },
  }
}
