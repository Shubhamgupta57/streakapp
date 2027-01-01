// Cloud save. The phone copy is always written first, so the app works offline;
// this merges it with the copy in Supabase whenever there is a connection.

// Each day is taken from whichever side changed it last. Days with no
// timestamp on either side (saved before cloud save existed) keep all ticks.
function mergeStates(a, b) {
  const out = { start: a.start < b.start ? a.start : b.start, log: {}, restores: {}, at: {}, trips: {}, habits: {}, letgo: a.letgo > b.letgo ? a.letgo : b.letgo };
  const days = new Set([a, b].flatMap(s => [...Object.keys(s.log), ...Object.keys(s.restores), ...Object.keys(s.at)]));
  for (const d of [...days].sort()) {
    const ta = a.at[d] || 0, tb = b.at[d] || 0;
    const from = ta === tb ? [a, b] : ta > tb ? [a] : [b];
    const ticks = [...new Set(from.flatMap(s => s.log[d] || []))].sort();
    if (ticks.length) out.log[d] = ticks;
    const used = from.map(s => s.restores[d]).filter(Boolean).sort()[0];
    if (used) out.restores[d] = used;
    if (ta || tb) out.at[d] = Math.max(ta, tb);
  }
  for (const from of [...new Set([...Object.keys(a.trips || {}), ...Object.keys(b.trips || {})])].sort()) {
    const x = a.trips?.[from], y = b.trips?.[from], t = !y || x?.at >= y.at ? x : y;
    out.trips[from] = { to: t.to, at: t.at };
  }
  for (const id of [...new Set([...Object.keys(a.habits || {}), ...Object.keys(b.habits || {})])].sort()) {
    const x = a.habits?.[id], y = b.habits?.[id], h = !y || x?.at >= y.at ? x : y;
    out.habits[id] = { name: h.name, order: h.order, from: h.from, until: h.until, at: h.at,
      targets: Object.fromEntries(Object.entries(h.targets).sort()) };
  }
  return Object.assign(out, mergeJournal(a, b));
}
// Key order and empty days don't count as a difference.
const stable = v => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
const sameState = (a, b) => JSON.stringify(stable(mergeStates(a, a))) === JSON.stringify(stable(mergeStates(b, b)));

const Cloud = (() => {
  const KEY = 'ember-session';
  const enabled = !!(CLOUD.url && CLOUD.key), base = CLOUD.url.replace(/\/+$/, '');
  let hooks, timer, running = false, again = false;
  const session = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const keep = r => localStorage.setItem(KEY, JSON.stringify({
    access: r.access_token, refresh: r.refresh_token, expires: Date.now() + r.expires_in * 1000, id: r.user.id, email: r.user.email }));

  async function call(path, { token, wait = 20000, ...o } = {}) {
    const r = await fetch(base + path, { ...o, cache: 'no-store', signal: AbortSignal.timeout?.(wait),
      headers: { apikey: CLOUD.key, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...o.headers } });
    const text = await r.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch {}
    if (!r.ok) throw Object.assign(new Error(body?.msg || body?.message || (typeof body?.error === 'string' && body.error) || `HTTP ${r.status}`), { status: r.status, code: body?.error_code || body?.code });
    return body;
  }
  async function token(force) {
    const s = session();
    if (!force && s.expires > Date.now() + 60000) return s.access;
    try { keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh }) })); }
    catch (e) { if ([400, 401, 403].includes(e.status)) { localStorage.removeItem(KEY); e.signedOut = true; } throw e; }
    return session().access;
  }
  async function exchange() {
    const { id } = session(), row = `/rest/v1/streaks?user_id=eq.${id}`;
    let t = await token();
    for (let i = 0; i < 5; i++) {
      let found;
      try { found = await call(`${row}&select=data,rev`, { token: t }); }
      catch (e) { if (e.status !== 401 || i) throw e; t = await token(true); continue; }
      const remote = found[0];
      if (remote) hooks.receive(remote.data); // merges into the phone copy
      const mine = JSON.parse(JSON.stringify(hooks.state()));
      if (remote && hooks.same(remote.data, mine)) return;
      const body = { data: mine, rev: (remote?.rev || 0) + 1, updated_at: new Date().toISOString() };
      try {
        // The rev filter makes this a no-op if another device saved in between.
        const saved = remote
          ? await call(`${row}&rev=eq.${remote.rev}`, { method: 'PATCH', token: t, body: JSON.stringify(body), headers: { Prefer: 'return=representation' } })
          : await call('/rest/v1/streaks', { method: 'POST', token: t, body: JSON.stringify({ ...body, user_id: id }), headers: { Prefer: 'return=representation' } });
        if (saved.length) return;
      } catch (e) { if (e.status !== 409) throw e; }
    }
    throw new Error('Another device kept saving at the same time');
  }
  async function sync() {
    clearTimeout(timer);
    if (!enabled || !session()) return;
    if (running) { again = true; return; }
    running = true; hooks.status('saving');
    try {
      do { again = false; await (navigator.locks ? navigator.locks.request('ember-sync', () => session() && exchange()) : exchange()); } while (again);
      hooks.status(session() ? 'saved' : 'out'); if (typeof syncReminder === 'function') syncReminder();
    } catch (e) {
      console.warn('Cloud save:', e.message);
      hooks.status(e.signedOut ? 'expired' : e.status || e.unreadable ? 'error' : 'offline', e.message);
    } finally { running = false; }
  }
  return {
    enabled, session, sync,
    // One signed-in request. `open` skips the sign-in, for public addresses.
    async api(path, { open, ...o } = {}) { return call(path, { ...o, ...(!open && { token: await token() }) }); },
    start(h) { hooks = h; },
    changed() { if (enabled && session()) { hooks.status('saving'); clearTimeout(timer); timer = setTimeout(sync, 1200); } },
    async signIn(email, password) { keep(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) })); await sync(); },
    signOut() { const s = session(); localStorage.removeItem(KEY); clearTimeout(timer);
      if (s) call('/auth/v1/logout?scope=local', { method: 'POST', token: s.access }).catch(() => {}); },
  };
})();
if (typeof module !== 'undefined') module.exports = { mergeStates, sameState };
