const $ = id => document.getElementById(id);
const KEY = 'teeli'; // the app's first name; changing this would lose saved history
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const todayKey = () => toKey(new Date());
const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => toDate(s).toLocaleDateString('en-IN', o);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);

const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && toKey(toDate(s)) === s;
function clean(raw) { // returns a safe state, or null if this isn't one
  if (!raw || typeof raw !== 'object' || !isDay(raw.start) || raw.start > todayKey() || raw.start < '2020') return null;
  const s = { start: raw.start, log: {}, restores: {}, at: {}, trips: {}, letgo: isDay(raw.letgo) ? raw.letgo : '' };
  for (const [d, v] of Object.entries(raw.log || {}))
    if (isDay(d) && Array.isArray(v)) s.log[d] = HABITS.map(h => h.id).filter(i => v.includes(i));
  for (const [d, u] of Object.entries(raw.restores || {})) if (isDay(d) && isDay(u)) s.restores[d] = u;
  for (const [d, t] of Object.entries(raw.at || {})) if (isDay(d) && Number.isFinite(t)) s.at[d] = t;
  for (const [d, t] of Object.entries(raw.trips || {}))
    if (isDay(d) && t && (t.to === '' || (isDay(t.to) && t.to >= d))) s.trips[d] = { to: t.to, at: Number.isFinite(t.at) ? t.at : 0 };
  return s;
}
let state;
try { state = clean(JSON.parse(localStorage.getItem(KEY))); } catch {}
state ||= { start: todayKey(), log: {}, restores: {}, at: {}, trips: {}, letgo: '' };
function store() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { $('backupMsg').textContent = 'This browser is blocking storage, so ticks won’t be kept. Turn off private browsing.'; }
}
// Call after every change the person makes; store() alone is for merged data.
function save(...days) { for (const d of days) state.at[d] = Date.now(); store(); Cloud.changed(); }

let today = todayKey(), view = today.slice(0, 7), sheetDay = null, result;

const STICK = '<rect class="stick" x="8" y="20" width="4" height="32" rx="1"/>';
const MATCH = {
  kept: STICK + '<path class="fire" d="M10 1c2 6 7 9 7 15a7 7 0 0 1-14 0c0-4 2-5 3-8l2 3c0-4 1-7 2-10Z"/>',
  restored: STICK + '<path class="cool" d="M10 1c2 6 7 9 7 15a7 7 0 0 1-14 0c0-4 2-5 3-8l2 3c0-4 1-7 2-10Z"/>',
  missed: '<path class="burnt" d="M8 52V33l-5-9 3-2 6 10v20Z"/>',
  holiday: '<rect class="stick" x="9" y="14" width="2.5" height="38" rx="1"/><path class="shade" d="M0 21a10 12 0 0 1 20 0q-2.500-3-5 0-2.500-3-5 0-2.500-3-5 0-2.500-3-5 0Z"/>',
  fresh: STICK + '<ellipse class="head" cx="10" cy="17" rx="4.5" ry="6.5"/>',
};
const match = k => `<svg viewBox="0 0 20 54" aria-hidden="true">${MATCH[k]}</svg>`;

function taskHTML(h, day) {
  const info = result.days[day], on = info.done.includes(h.id), rest = info.restLeft[h.id];
  const note = on ? 'Done'
    : isHoliday(state, day) ? 'Optional on holiday'
    : rest ? `Skipping uses 1 of ${plural(rest, 'rest day')} left`
    : h.perWeek < 7 ? '<span class="must">No rest days left, needed today</span>' : 'Every day';
  const mon = mondayOf(day), wk = WEEK.map((_, i) => (state.log[addDays(mon, i)] || []).includes(h.id));
  return `<button class="task" data-h="${h.id}" aria-pressed="${on}"><span><b>${h.name}</b><small>${day === today ? note : on ? 'Done' : 'Not done'}</small>
    <span class="week" aria-hidden="true">${wk.map(x => `<i class="${x ? 'on' : ''}"></i>`).join('')}<span>${wk.filter(Boolean).length} of ${h.perWeek} this week</span></span></span>
    <span class="tick"><svg viewBox="0 0 24 24"><path d="M4 13l5 5L20 6"/></svg></span></button>`;
}

// The holiday that is on now or coming next.
function currentTrip() {
  const from = Object.keys(state.trips).sort().find(f => state.trips[f].to >= today);
  return from && { from, to: state.trips[from].to, on: from <= today };
}
function renderHoliday() {
  const t = currentTrip();
  $('holTitle').textContent = !t ? 'Holiday mode' : t.on ? 'You’re on holiday' : 'Holiday planned';
  $('holText').textContent = !t ? 'Going away? Set the dates and your streak pauses until you’re back.'
    : t.on ? `Your streak is paused until ${fmt(t.to)}, and picks up again on ${fmt(addDays(t.to, 1))}. If you finish a day anyway, it still counts.`
    : `${fmt(t.from)} to ${fmt(t.to)}. Your streak pauses on those days.`;
  $('holSet').textContent = !t ? 'Set holiday dates' : t.on ? 'Change last day' : 'Change dates';
  $('holEnd').hidden = !t;
  if (t) $('holEnd').textContent = t.on ? 'End holiday today' : 'Cancel holiday';
}

// The month n months from a day or month, as 'YYYY-MM'.
function monthsFrom(s, n) { const [y, m] = s.split('-').map(Number); return toKey(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); }

function badge(m) {
  return `<svg class="badge" viewBox="0 0 200 250" aria-hidden="true"><path class="bo" fill="${m.flame}" d="M104 4c10 42 84 78 84 154a88 88 0 0 1-176 0c0-38 22-58 34-84 6 16 12 24 22 30C64 66 78 30 104 4Z"/><path class="bi" fill="${m.core}" d="M103 84c8 26 55 46 55 88a58 62 0 0 1-116 0c0-24 14-38 22-54 5 10 10 15 17 18-2-22 8-38 22-52Z"/><text x="100" y="${m.days > 99 ? 193 : 197}" font-size="${m.days > 99 ? 44 : 58}" fill="${m.text}">${m.days}</text></svg>`;
}
function renderMilestones() {
  const earned = earnedMilestones(result), next = MILESTONES.find(m => !earned[m.days]);
  $('nextText').textContent = next ? `${plural(next.days - result.streak, 'day')} to go until ${next.name}, your ${next.days}-day badge.` : 'You’ve earned every badge. A full year of showing up.';
  $('nextBar').hidden = !next;
  if (next) $('nextBar').firstElementChild.style.width = `${100 * result.streak / next.days}%`;
  $('badges').innerHTML = MILESTONES.map(m => `<button data-m="${m.days}" class="${earned[m.days] ? '' : 'locked'}" aria-label="${m.name}, ${m.days} days, ${earned[m.days] ? 'earned' : 'not earned yet'}">${badge(m)}${m.name}</button>`).join('');
}
function showMilestone(m, isNew) {
  const day = earnedMilestones(result)[m.days], next = MILESTONES[MILESTONES.indexOf(m) + 1];
  $('party').className = isNew ? 'new' : day ? '' : 'locked';
  $('partyBadge').innerHTML = badge(m);
  $('partyTitle').textContent = isNew ? `${m.days}-day streak!` : m.name;
  $('partyText').textContent = isNew ? `You’ve reached ${m.name}. ${next ? `Next is ${next.name}, at ${next.days} days.` : 'That’s every badge, and a full year.'}`
    : day ? `Earned on ${fmt(day, { day: 'numeric', month: 'long', year: 'numeric' })} with a ${m.days}-day streak.`
    : `Keep a ${m.days}-day streak to earn this. ${plural(m.days - result.streak, 'day')} to go.`;
  $('sparks').innerHTML = isNew ? Array.from({ length: 16 }, (_, i) => `<i style="left:${20 + i * 4}%;--x:${(i * 37 % 90) - 45}px;animation-delay:${i * 53 % 500}ms"></i>`).join('') : '';
  $('partyShare').hidden = !day; $('partyShare').dataset.days = m.days;
  $('party').showModal();
}

function renderStatus() {
  const t = result.days[today];
  let msg;
  if (t.status === 'kept') {
    const resting = HABITS.filter(h => !t.done.includes(h.id)).map(h => ({ gym: 'gym', read: 'reading' })[h.id]);
    msg = resting.length && !isHoliday(state, today) ? `Today counts, with a rest day for ${list(resting)}` : resting.length ? 'Done on holiday. Today counts.' : 'All done. Today counts.';
  } else if (t.status === 'holiday') {
    msg = `Streak paused. Back on ${fmt(addDays(currentTrip().to, 1))}`;
  } else {
    const now = new Date(), mins = Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 6e4);
    const time = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
    msg = `${t.missing.length} to go, ${time} left today`;
  }
  if ($('status').textContent !== msg) $('status').textContent = msg;
}

function render() {
  result = compute(state, today);
  const { days, streak, best, restoresLeft } = result, t = days[today];
  document.body.classList.toggle('lit', t.status === 'kept');
  document.body.classList.toggle('away', t.status === 'holiday');
  renderHoliday(); renderMilestones();
  $('count').textContent = streak;
  $('count').classList.toggle('long', streak > 99);
  $('unit').textContent = streak === 1 ? 'day' : 'days';
  renderStatus();
  [$('quoteText').textContent, $('quoteBy').textContent] = quoteFor(today);

  const b = findBreak(state, today, result);
  $('broken').hidden = !b || state.letgo === b.gap.at(-1);
  if (b) {
    $('brokenTitle').textContent = `Your ${b.lost}-day streak broke`;
    $('brokenText').textContent = `You missed ${list(b.gap.map(d => fmt(d)))}. ` + (b.affordable
      ? `You have ${plural(restoresLeft, 'restore')} left this month.`
      : `Saving it takes ${plural(b.gap.length, 'restore')}, and you have ${restoresLeft} left this month.`);
    $('restore').hidden = !b.affordable;
    $('restore').textContent = `Use ${plural(b.gap.length, 'restore')}`;
  }

  const focus = document.activeElement?.dataset?.h, inSheet = $('sheet').open;
  $('tasks').innerHTML = HABITS.map(h => taskHTML(h, today)).join('');
  if (focus && !inSheet) $('tasks').querySelector(`[data-h=${focus}]`).focus();

  $('sparesTitle').textContent = `${plural(restoresLeft, 'restore')} left`;
  $('spareSticks').innerHTML = [0, 1, 2, 3, 4].map(i => match(i < restoresLeft ? 'fresh' : 'missed')).join('');

  const [y, m] = view.split('-').map(Number), first = `${view}-01`;
  $('month').textContent = fmt(first, { month: 'long', year: 'numeric' });
  $('prev').disabled = view <= monthsFrom(state.start, -12);
  $('next').disabled = view >= monthsFrom(today, 12);
  $('thisMonth').hidden = view === today.slice(0, 7);
  let html = WEEK.map(w => `<span>${w}</span>`).join('');
  html += '<span></span>'.repeat((toDate(first).getDay() + 6) % 7);
  for (let i = 1, n = new Date(y, m, 0).getDate(); i <= n; i++) {
    const d = `${view}-${String(i).padStart(2, '0')}`, st = days[d]?.status || (d > today && isHoliday(state, d) ? 'holiday' : '');
    const label = { kept: 'kept', restored: 'restored', missed: 'missed', holiday: 'holiday', open: 'in progress' }[st] || 'no record';
    html += `<button class="day${d === today ? ' today' : ''}${d < state.start ? ' pre' : ''}" data-d="${d}" aria-label="${fmt(d)}, ${label}"${days[d] ? '' : ' disabled'}>${match(MATCH[st] ? st : 'fresh')}${i}</button>`;
  }
  $('cal').innerHTML = html;
  $('best').textContent = `Longest streak: ${plural(best, 'day')}. Counting since ${fmt(state.start, { day: 'numeric', month: 'long', year: 'numeric' })}.`;
}
$('legend').innerHTML = [['kept', 'Kept'], ['restored', 'Restored'], ['missed', 'Missed'], ['holiday', 'Holiday'], ['fresh', 'To come']].map(([k, t]) => `<span>${match(k)}${t}</span>`).join('');

const partied = new Set();
function toggle(day, id) {
  const before = result.days[today].status, was = result.days[day].status, done = new Set(state.log[day] || []);
  done.has(id) ? done.delete(id) : done.add(id);
  state.log[day] = [...done];
  // Ticking a restored day until it counts by itself gives the restore back.
  if (state.restores[day] && compute(state, today).days[day].status === 'kept') delete state.restores[day];
  save(day); render();
  if (before !== 'kept' && result.days[today].status === 'kept') {
    document.body.classList.remove('flare'); void document.body.offsetWidth; document.body.classList.add('flare');
    navigator.vibrate?.([40, 60, 90]);
  }
  // Celebrate when this tick completed a milestone day, once per visit.
  for (const [d, old] of [[day, was], [today, before]]) {
    const now = result.days[d], m = now.status === 'kept' && old !== 'kept' && MILESTONES.find(m => m.days === now.streak);
    if (m && !partied.has(d + m.days)) { partied.add(d + m.days); setTimeout(() => { $('sheet').close(); if (!$('party').open) showMilestone(m, true); }, 750); break; }
  }
}
$('tasks').onclick = e => { const b = e.target.closest('[data-h]'); if (b && !rollover()) toggle(today, b.dataset.h); };

function renderSheet() {
  const info = result.days[sheetDay], editable = sheetDay === addDays(today, -1);
  $('sheetTitle').textContent = fmt(sheetDay, { weekday: 'long', day: 'numeric', month: 'long' });
  $('sheetText').textContent = { kept: `Kept. Streak was ${plural(info.streak, 'day')}.`, restored: 'Saved with a restore.', missed: 'Missed.', holiday: 'Holiday. The streak was paused.', open: 'In progress.' }[info.status]
    + (editable ? ' Forgot to log something? You can still tick yesterday.' : '');
  $('sheetTasks').innerHTML = HABITS.map(h => taskHTML(h, sheetDay)).join('');
  if (!editable) $('sheetTasks').querySelectorAll('button').forEach(b => b.disabled = true);
}
$('cal').onclick = e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  if (b.dataset.d === today) return $('tasks').scrollIntoView({ behavior: 'smooth', block: 'center' });
  sheetDay = b.dataset.d; renderSheet(); $('sheet').showModal();
};
$('sheetTasks').onclick = e => {
  const b = e.target.closest('[data-h]'); if (!b || rollover()) return;
  const id = b.dataset.h; toggle(sheetDay, id); renderSheet(); $('sheetTasks').querySelector(`[data-h=${id}]`).focus();
};
$('sheetClose').onclick = () => $('sheet').close();

$('restore').onclick = () => {
  if (rollover()) return;
  const b = findBreak(state, today, result); if (!b?.affordable) return;
  for (const d of b.gap) state.restores[d] = today;
  save(...b.gap); render(); scrollTo({ top: 0, behavior: 'smooth' });
};
$('letgo').onclick = () => { const b = findBreak(state, today, result); if (b) { state.letgo = b.gap.at(-1); save(); render(); } };
const setTrip = (from, to) => { state.trips[from] = { to, at: Date.now() }; };
function checkHoliday() { // returns what's wrong, or ''
  const from = $('holFrom').value, to = $('holTo').value, t = currentTrip();
  if (!from || !to) return 'Choose both dates.';
  if (!t?.on && from < today) return 'The first day can’t be in the past.';
  if (to < from) return 'The last day is before the first day.';
  if (to < today) return 'The last day can’t be in the past. To stop now, use End holiday today.';
  if (addDays(from, MAX_HOLIDAY_DAYS - 1) < to) return `A holiday can be up to ${MAX_HOLIDAY_DAYS} days.`;
  return '';
}
const noteHoliday = () => {
  const bad = checkHoliday(), from = $('holFrom').value, to = $('holTo').value;
  $('holNote').textContent = bad || `${plural(Math.round((toDate(to) - toDate(from)) / 864e5) + 1, 'day')} paused. Back on ${fmt(addDays(to, 1))}.`;
  return !bad;
};
$('holSet').onclick = () => {
  rollover(); const t = currentTrip();
  $('holFrom').value = t?.from || today; $('holTo').value = t?.to || today; $('holFrom').disabled = !!t?.on;
  $('holFrom').min = today; $('holTo').min = today;
  noteHoliday(); $('hol').showModal();
};
$('holFrom').onchange = () => { if ($('holTo').value < $('holFrom').value) $('holTo').value = $('holFrom').value; noteHoliday(); };
$('holTo').onchange = noteHoliday;
$('holCancel').onclick = () => $('hol').close();
$('holForm').onsubmit = e => {
  e.preventDefault(); if (!noteHoliday()) return;
  const t = currentTrip(), from = $('holFrom').value;
  if (t && t.from !== from) setTrip(t.from, '');
  setTrip(from, $('holTo').value); save(); render(); $('hol').close();
};
$('holEnd').onclick = () => {
  rollover(); const t = currentTrip(); if (!t) return;
  setTrip(t.from, t.from < today ? addDays(today, -1) : ''); save(); render();
};
const shift = n => { view = monthsFrom(view, n); render(); };
$('thisMonth').onclick = () => { view = today.slice(0, 7); render(); };
$('prev').onclick = () => shift(-1);
$('next').onclick = () => shift(1);

$('badges').onclick = e => { const b = e.target.closest('[data-m]'); if (b) showMilestone(MILESTONES.find(m => m.days === +b.dataset.m), false); };
$('partyClose').onclick = () => $('party').close();
$('partyShare').onclick = e => share(e.currentTarget, `I kept a ${e.currentTarget.dataset.days}-day streak: gym, reading, communication and learning.`);

$('share').onclick = () => {
  const t = result.days[today], done = HABITS.filter(h => t.done.includes(h.id)).map(h => h.name.toLowerCase());
  const text = `I'm on a ${result.streak}-day streak. ` + (done.length ? `Done today: ${list(done)}.` : 'Nothing ticked yet today, so hold me to it.');
  share($('share'), text);
};
async function share(btn, text) {
  const label = btn.textContent;
  try {
    if (navigator.share) return await navigator.share({ text });
    await navigator.clipboard.writeText(text); btn.textContent = 'Copied';
  } catch (e) { if (e.name !== 'AbortError') btn.textContent = 'Couldn’t share'; else return; }
  setTimeout(() => btn.textContent = label, 2000);
}

$('export').onclick = async () => {
  const file = new File([JSON.stringify(state, null, 1)], `ember-backup-${today}.json`, { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  $('backupMsg').textContent = `Saving ${file.name} to your downloads.`;
};
let incoming;
$('import').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { incoming = clean(JSON.parse(await f.text())); } catch { incoming = null; }
  if (!incoming) { $('backupMsg').textContent = 'That file isn’t an Ember backup. Choose one named ember-backup.'; return; }
  const r = compute(incoming, today);
  $('askText').textContent = `The backup starts on ${fmt(incoming.start)} and has a ${r.streak}-day streak. It replaces everything on this phone.`;
  $('ask').showModal();
};
$('askYes').onclick = () => { const days = [state, incoming].flatMap(s => [...Object.keys(s.log), ...Object.keys(s.restores)]);
  for (const f of Object.keys(state.trips)) incoming.trips[f] ||= { to: '' };
  for (const t of Object.values(incoming.trips)) t.at = Date.now();
  state = incoming; view = today.slice(0, 7); save(...days); render(); $('ask').close(); $('backupMsg').textContent = 'Backup loaded.'; };
$('askNo').onclick = () => $('ask').close();

// A new day can begin while the app is open.
function rollover() {
  if (todayKey() === today) return false;
  if (view === today.slice(0, 7)) view = todayKey().slice(0, 7);
  today = todayKey(); $('sheet').close(); $('hol').close(); render(); return true;
}
const tick = () => { if (!rollover()) renderStatus(); };
document.addEventListener('visibilitychange', () => document.hidden || tick());
setInterval(tick, 20000);

const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (!standalone) {
  $('install').hidden = false;
  $('installText').textContent = /iPhone|iPad/.test(navigator.userAgent)
    ? 'In Safari, tap Share, then Add to Home Screen. Do this before you start ticking, because the installed app keeps its own history.'
    : 'In Chrome, open the ⋮ menu and choose Add to Home screen or Install app.';
  let prompt;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('installBtn').hidden = false; });
  $('installBtn').onclick = async () => { await prompt?.prompt(); $('installBtn').hidden = true; };
  addEventListener('appinstalled', () => $('install').hidden = true);
}
store(); render();

const TEXT = {
  out: 'Sign in to keep your streak safe if you lose or change your phone.',
  saving: 'Saving…',
  saved: () => `Saved to the cloud at ${new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.`,
  offline: 'Can’t reach the cloud. Your ticks are safe on this phone and will be saved when you’re back online.',
  expired: 'Your sign-in ended. Sign in again to keep saving to the cloud. Your ticks are still on this phone.',
  error: why => `The cloud refused the save (${why}). Your ticks are still on this phone.`,
};
function cloudStatus(kind, why) {
  const s = Cloud.session(), t = TEXT[kind];
  $('cloudText').textContent = typeof t === 'function' ? t(why) : t;
  $('signin').hidden = !!s; $('cloudRow').hidden = !s;
  $('backupText').textContent = s ? `Signed in as ${s.email}, so your history is kept in the cloud too. A file is an extra copy.`
    : 'Your history is stored only on this phone. Save a backup now and then, and before you change phones.';
}
if (Cloud.enabled) {
  $('cloud').hidden = false;
  const read = data => { const s = clean(data); if (!s) throw Object.assign(new Error('the saved copy can’t be read'), { unreadable: true }); return s; };
  Cloud.start({
    state: () => state, status: cloudStatus, same: (remote, mine) => sameState(read(remote), mine),
    receive(data) {
      const merged = mergeStates(state, read(data));
      if (sameState(merged, state)) return;
      state = merged; store(); render(); if ($('sheet').open) renderSheet();
    },
  });
  cloudStatus('out');
  $('signin').onsubmit = async e => {
    e.preventDefault(); $('signinBtn').disabled = true; $('cloudText').textContent = 'Signing in…';
    try { await Cloud.signIn($('email').value.trim(), $('password').value); $('password').value = ''; }
    catch (x) {
      $('cloudText').textContent = x.code === 'invalid_credentials' ? 'That email and password don’t match. Check both and try again.'
        : x.status ? `Couldn’t sign in (${x.message}).` : 'Can’t reach the cloud. Check your connection and try again.';
    }
    $('signinBtn').disabled = false;
  };
  $('syncNow').onclick = () => Cloud.sync();
  $('signout').onclick = () => { Cloud.signOut(); cloudStatus('out'); };
  addEventListener('online', () => Cloud.sync());
  document.addEventListener('visibilitychange', () => Cloud.sync()); // pulls on return, saves on leaving
  Cloud.sync();
}
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(console.warn);
