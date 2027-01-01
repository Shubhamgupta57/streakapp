// Career and communication notes, the Sunday review, the rest timer and the daily reminder.

// ---- Career and communication notes ----
const TOPICS = {
  career: { add: 'Add what I learned', title: 'What did you learn for your career?', topic: 'Topic', topicHint: 'How IAM roles work', text: 'Short note', textHint: 'The main idea, in your own words', empty: 'Nothing here yet. Tick your career learning, or tap the button above.' },
  comm: { add: 'Add by hand', title: 'Communication practice', topic: 'Topic', topicHint: 'Explaining a delayed shipment', text: 'What to fix', textHint: 'Missing "a" and "the" | Say "on a daily basis"', take: 'A better way to say it', empty: 'Nothing here yet. Copy the Ember note at the end of your practice with Claude, then tap Paste from Claude.' },
};
const isCareer = id => id === 'learn' || /\b(learn|career|study|course)/i.test(state.habits[id]?.name || '');
const commHabit = () => findHabit('comm', /\b(communicat|english|speaking)/i);
let topicId = null, topicKind = 'career', topicFrom = null, topicMonth = today.slice(0, 7);
function renderTopics() {
  const t = TOPICS[noteKind], all = notes(noteKind), q = tidy($('topicFind').value).toLowerCase();
  $('topicAdd').textContent = t.add; $('topicAdd').className = noteKind === 'career' ? 'primary' : ''; $('pasteBox').hidden = $('practiceBox').hidden = noteKind !== 'comm';
  const recent = habitsToFix(all.filter(n => n.day > addDays(today, -14))).slice(0, 3);
  $('fixBox').hidden = noteKind !== 'comm' || !recent.length || !!q;
  $('fixRows').innerHTML = recent.map(f => `<li><b>${esc(f.label)}</b> <small>${plural(f.days, 'day')} in the last 2 weeks</small></li>`).join('');
  const d = draft.get(noteKind); $('topicUnfinished').hidden = !d; if (d) $('topicUnfinishedText').textContent = tidy(d.book || d.text || d.take).slice(0, 70);
  $('topicMonthBar').hidden = !!q || !all.length; $('topicMonth').textContent = monthTitle(topicMonth);
  $('topicPrev').disabled = topicMonth <= (all.at(-1)?.day || today).slice(0, 7); $('topicNext').disabled = topicMonth >= today.slice(0, 7);
  const show = q ? all.filter(n => `${n.book} ${n.text} ${n.take}`.toLowerCase().includes(q)) : all.filter(n => n.day.startsWith(topicMonth));
  $('topicCount').textContent = !all.length ? t.empty : q ? `${plural(show.length, 'note')} found.` : show.length ? `${plural(show.length, 'note')}.` : 'No notes this month.';
  $('topicRows').innerHTML = show.map(n => `<article><small>${fmt(n.day)}</small><h3>${esc(n.book || 'Untitled')}</h3>${n.text ? `<div>${esc(n.text).replace(/^(.*?) ?\| ?(.*)$/gm, '<b>$1.</b> $2')}</div>` : ''}${n.take ? `<blockquote>${esc(n.take)}</blockquote>` : ''}
    <p>${n.link ? `<a href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">${esc(new URL(n.link).hostname.replace(/^www\./, ''))}</a>` : ''}<button data-edit="${n.id}" aria-label="Edit ${esc(n.book || 'note')}">Edit</button></p></article>`).join('');
}
$('noteKinds').onclick = e => { const b = e.target.closest('[data-kind]'); if (b) { noteKind = b.dataset.kind; noteBook = null; $('topicFind').value = ''; $('pasteNote').textContent = ''; topicMonth = today.slice(0, 7); showScreen('list'); } };
$('topicFind').oninput = renderTopics;
$('topicPrev').onclick = () => { topicMonth = monthsFrom(topicMonth, -1); renderTopics(); };
$('topicNext').onclick = () => { topicMonth = monthsFrom(topicMonth, 1); renderTopics(); };
$('topicRows').onclick = e => { const b = e.target.closest('[data-edit]'); if (b) openTopic(noteKind, b.dataset.edit); };
$('topicAdd').onclick = $('topicUnfinished').onclick = () => { rollover(); openTopic(noteKind); };

const topicDraft = () => topicId ? `note-${topicId}` : topicKind;
const topicTyped = () => ({ day: $('topicDay').value, book: $('topicName').value, text: $('topicText').value, take: $('topicTake').value, link: $('topicLink').value });
function openTopic(kind, id = null, day = today) {
  topicKind = kind; topicId = id; topicFrom = { tab, y: scrollY };
  const t = TOPICS[kind], d = draft.get(topicDraft()), n = d || (id ? state.notes[id] : { day, book: '', text: '', take: '', link: '' });
  $('topicHead').textContent = id ? 'Edit note' : t.title; $('topicMsg').textContent = d ? 'Picked up where you left off.' : '';
  $('topicDay').value = isDay(n.day) ? n.day : day; $('topicDay').max = today; $('topicNameLabel').textContent = t.topic; $('topicTextLabel').textContent = t.text; $('topicTakeLabel').textContent = t.take || '';
  $('topicName').value = n.book; $('topicText').value = n.text; $('topicTake').value = n.take; $('topicLink').value = n.link || '';
  $('topicName').placeholder = t.topicHint; $('topicText').placeholder = t.textHint; $('takeField').hidden = !t.take; $('linkField').hidden = kind !== 'career';
  $('topicDelete').hidden = !id && !d; resetTap($('topicDelete'), id ? 'Delete note' : 'Discard this note');
  noteKind = kind; noteBook = null; if (tab !== 'notes') { noteScreen = 'topic'; showTab('notes'); }
  showScreen('topic'); $('topicHead').focus({ preventScroll: true });
}
$('topicWrite').oninput = () => {
  const v = topicTyped(), old = topicId && state.notes[topicId], worth = old ? Object.keys(v).some(k => v[k] !== (old[k] || '')) : [v.book, v.text, v.take, v.link].some(x => x.trim());
  draft.set(topicDraft(), worth ? v : null); if (!topicId) $('topicDelete').hidden = !worth;
};
function leaveTopic() {
  document.activeElement?.blur(); const f = topicFrom;
  if (f && f.tab !== 'notes') { noteScreen = 'list'; document.body.classList.remove('writing'); showTab(f.tab); scrollTo(0, f.y); } else showScreen('list');
}
$('topicBack').onclick = leaveTopic;
$('topicWrite').onsubmit = e => {
  e.preventDefault(); const v = topicTyped(), say = m => { $('topicMsg').textContent = m; scrollTo({ top: 0, behavior: 'smooth' }); };
  if (!isDay(v.day) || v.day > today || v.day < '2020') return say('Pick today or an earlier day.');
  const typedLink = v.link.trim(), link = typedLink && cleanLink(/^[a-z][a-z0-9+.-]*:/i.test(typedLink) ? typedLink : `https://${typedLink}`);
  if (typedLink && !link) return say('That link doesn’t look right. Paste the full address, like https://docs.aws.amazon.com.');
  if (!tidy(v.book)) return say('Give it a topic first.');
  state.notes[topicId || newId('n')] = { day: v.day, kind: topicKind, book: tidy(v.book), text: v.text.trim(), take: v.take.trim(), link, gone: false, at: Date.now() };
  draft.set(topicDraft()); topicMonth = v.day.slice(0, 7); save(); render(); leaveTopic();
};
$('topicDelete').onclick = e => twoTap(e.currentTarget, topicId ? 'Tap again to delete' : 'Tap again to discard', () => {
  draft.set(topicDraft());
  if (topicId) { state.notes[topicId] = { ...state.notes[topicId], book: '', text: '', take: '', link: '', gone: true, at: Date.now() }; save(); render(); } leaveTopic();
});
// The note Claude writes after practice. Saving it also ticks communication for that day.
function addFromClaude(text) {
  const n = parseEmberNote(text); if (!n) return 'That isn’t an Ember note. In your practice chat, copy the block that starts with EMBER NOTE.';
  rollover(); const day = isDay(n.day) && n.day <= today && n.day >= addDays(today, -60) ? n.day : today;
  const item = { day, kind: 'comm', book: (n.topic || 'Practice').slice(0, LIMITS.book), text: n.text.slice(0, LIMITS.text), take: n.take.slice(0, LIMITS.text), link: '', gone: false };
  const twin = notes('comm').find(x => x.day === day && x.book === item.book && x.text === item.text); if (twin) return `You already saved this one, on ${fmt(day)}.`;
  state.notes[newId('n')] = { ...item, at: Date.now() }; topicMonth = day.slice(0, 7); save(); render();
  const h = commHabit(), can = h && !h.starts && day >= addDays(today, -1) && result.days[day] && !state.log[day]?.includes(h.id);
  if (can) toggle(day, h.id);
  return `Saved for ${fmt(day)}${can ? `, and ticked “${h.name}”` : ''}.`;
}
$('paste').onclick = async () => {
  let text = ''; try { text = await navigator.clipboard.readText(); } catch { /* not allowed: use the box */ }
  if (text.trim()) $('pasteNote').textContent = addFromClaude(text); else { $('pasteField').hidden = false; $('pasteText').focus(); $('pasteNote').textContent = 'Paste the note in the box.'; }
};
$('pasteText').oninput = e => { if (/ember note/i.test(e.target.value)) { const m = addFromClaude(e.target.value); $('pasteNote').textContent = m; if (m.startsWith('Saved')) { e.target.value = ''; $('pasteField').hidden = true; } } };

// ---- Sunday review ----
let reviewMon = null; // set when opened by hand
const reviewDue = () => { const d = toDate(today).getDay(); return d === 0 ? mondayOf(today) : d === 1 ? addDays(today, -7) : null; };
function renderReview() {
  const due = reviewDue(), first = mondayOf(state.start), mon = reviewMon || (due && due >= first ? due : null);
  $('review').hidden = !mon; $('openReview').hidden = !!mon; if (!mon) return;
  const r = weekReview(state, mon, today, result), list = (items, f) => `<ul>${items.map(x => `<li>${f(x)}</li>`).join('')}</ul>`;
  $('reviewTitle').textContent = mon === mondayOf(today) ? 'Your week so far' : 'Your week'; if (mon === due) $('reviewTitle').textContent = 'Your Sunday review';
  $('reviewDates').textContent = `${fmt(mon, { day: 'numeric', month: 'short' })} to ${fmt(addDays(mon, 6), { day: 'numeric', month: 'short' })}`;
  $('reviewPrev').disabled = mon <= first; $('reviewNext').disabled = mon >= mondayOf(today); $('reviewClose').hidden = !reviewMon;
  $('reviewBody').innerHTML = `<p class="big">${r.kept} of ${plural(r.days, 'day')} kept</p>
    ${r.activities.map(a => `<div class="goal"><span>${esc(a.name)}</span><b>${a.done} of ${a.goal}</b><i><u style="width:${Math.min(100, 100 * a.done / a.goal)}%"></u></i></div>`).join('')}
    ${r.up.length ? `<h3>Stronger in the gym</h3>${list(r.up.slice(0, 5), x => `${esc(x.name)} <b>${x.text}</b>`)}` : r.workouts ? `<h3>Gym</h3><p>${plural(r.workouts, 'workout')} logged.</p>` : ''}
    ${r.takeaways.length ? `<h3>Takeaways from your reading</h3>${list(r.takeaways, x => `${esc(x.text)}${x.book ? ` <small>${esc(x.book)}</small>` : ''}`)}` : ''}
    ${r.learned.length ? `<h3>Learned for your career</h3>${list(r.learned.slice(-5), esc)}` : ''}
    ${r.fix.length ? `<h3>Keep fixing when you speak</h3>${list(r.fix, x => `${esc(x.label)} <small>${plural(x.days, 'day')}</small>`)}` : ''}`;
  const past = state.reviews[addDays(mon, -7)]?.plan; $('reviewPast').hidden = !past; $('reviewPast').textContent = past ? `Last week you said: ${past}` : '';
  if (document.activeElement !== $('reviewPlan')) $('reviewPlan').value = draft.get(`review-${mon}`) ?? state.reviews[mon]?.plan ?? '';
  $('reviewForm').dataset.mon = mon;
}
const moveReview = n => { reviewMon = addDays(reviewMon || reviewDue(), 7 * n); $('reviewPlan').blur(); $('reviewMsg').textContent = ''; renderReview(); };
$('reviewPrev').onclick = () => moveReview(-1); $('reviewNext').onclick = () => moveReview(1);
$('reviewClose').onclick = () => { reviewMon = null; renderReview(); };
$('openReview').onclick = () => { reviewMon = mondayOf(today); renderReview(); $('review').scrollIntoView({ behavior: 'smooth' }); };
$('reviewPlan').oninput = e => draft.set(`review-${$('reviewForm').dataset.mon}`, e.target.value || null);
$('reviewForm').onsubmit = e => {
  e.preventDefault(); const mon = e.currentTarget.dataset.mon;
  state.reviews[mon] = { plan: tidy($('reviewPlan').value).slice(0, 300), at: Date.now() }; draft.set(`review-${mon}`); $('reviewPlan').blur(); save(); render(); $('reviewMsg').textContent = 'Saved. You’ll see it in next week’s review.';
};

// ---- Rest timer ----
const REST = [60, 90, 120, 180];
let rest = null, restLen = REST.includes(+localStorage.getItem('ember-rest')) ? +localStorage.getItem('ember-rest') : 90, sound = null, awake = null;
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function beepAt(seconds) { // booked ahead, so it is on time even if the page is busy
  sound?.close().catch(() => {}); sound = null;
  try { const A = self.AudioContext || self.webkitAudioContext, c = sound = new A(); c.resume?.();
    for (const d of [0, 0.35, 0.7]) { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + seconds + d; o.frequency.value = 880; g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.26); } } catch { sound = null; }
}
function startRest(seconds = restLen) { clearInterval(rest?.timer); rest = { end: Date.now() + seconds * 1000, rang: false, timer: setInterval(drawRest, 250) }; beepAt(seconds); navigator.wakeLock?.request('screen').then(w => { if (rest) awake = w; else w.release(); }).catch(() => {}); drawRest(); }
function stopRest() { clearInterval(rest?.timer); rest = null; sound?.close().catch(() => {}); sound = null; awake?.release().catch(() => {}); awake = null; drawRest(); }
function drawRest() {
  const left = rest ? Math.ceil((rest.end - Date.now()) / 1000) : 0;
  if (rest && left <= 0 && !rest.rang) { rest.rang = true; navigator.vibrate?.([200, 100, 200]); awake?.release().catch(() => {}); awake = null; }
  if (rest && left < -60) return stopRest();
  const done = rest && left <= 0;
  for (const b of document.querySelectorAll('.rest')) {
    b.classList.toggle('done', !!done);
    const key = !rest ? `idle${restLen}` : done ? 'done' : 'run';
    if (b.dataset.key !== key) { b.dataset.key = key; b.innerHTML = !rest ? `<span>Rest</span><div>${REST.map(s => `<button type="button" data-len="${s}" aria-pressed="${s === restLen}" aria-label="Rest for ${s} seconds">${clock(s)}</button>`).join('')}</div><button type="button" data-go>Start</button>`
      : done ? '<b role="status">Rest over. Next set!</b><button type="button" data-stop>OK</button>' : '<b class="time" role="timer"></b><button type="button" data-more>+15 s</button><button type="button" data-stop>Stop</button>'; }
    const t = b.querySelector('.time'); if (t) t.textContent = clock(Math.max(0, left));
  }
  $('restBar').hidden = !rest;
}
document.addEventListener('click', e => {
  const b = e.target.closest('.rest button'); if (!b) return;
  if (b.dataset.len) { restLen = +b.dataset.len; try { localStorage.setItem('ember-rest', restLen); } catch {} drawRest(); }
  else if ('go' in b.dataset) startRest(); else if ('stop' in b.dataset) stopRest();
  else if ('more' in b.dataset) { rest.end += 15000; beepAt(Math.max(0, (rest.end - Date.now()) / 1000)); drawRest(); }
});
drawRest();

// ---- Daily reminder ----
const REMIND = 'ember-remind', remind = () => draftless(REMIND);
function draftless(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
const clock12 = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
// What the server needs to word tonight's reminder. It sees no history, only this.
function reminderSummary() {
  const t = result.days[today], trip = currentTrip(), done = t.status !== 'open';
  return { day: today, done, streak: result.streak, ...(commHabit() && state.log[today]?.includes(commHabit().id) && { practised: today }), left: t.missing.map(id => state.habits[id]?.name).filter(Boolean), ...(trip && { from: trip.from, to: trip.to }) };
}
let remindSent = '';
async function syncReminder() {
  const r = remind(); if (!r || !Cloud.session()) return;
  const s = JSON.stringify(reminderSummary()); if (s === remindSent) return;
  try { await Cloud.api(`/rest/v1/reminders?endpoint=eq.${encodeURIComponent(r.endpoint)}`, { method: 'PATCH', body: JSON.stringify({ summary: JSON.parse(s) }) }); remindSent = s; } catch (e) { console.warn('Reminder:', e.message); }
}
let elsewhere = '', remindBusy = false; // the time set on another device, if only that one has reminders
function drawReminder(msg = '') {
  // iPhones can keep saying "default" for a while after Allow, so only a clear no counts as off.
  const r = remind(), on = r && self.Notification?.permission !== 'denied';
  $('remindShort').textContent = on ? `On, ${clock12(r.time)}` : elsewhere ? 'On, other device' : 'Off'; $('remindOn').hidden = !!on; $('remindRow').hidden = !on; $('remindTime').value = r?.time || $('remindTime').value || '21:00';
  $('remindText').textContent = on ? 'You’ll get one message at this time, only on days you haven’t finished. On Sundays it also brings your review.' : elsewhere ? `Reminders are on for another device, at ${clock12(elsewhere)}. Turn them on here only if you want them on this one too.` : 'Pick a time, then turn it on. You’ll get one message, only on days you haven’t finished.';
  $('remindMsg').textContent = msg; drawMorning();
}
// Supabase knows what is really set. This puts the label right each time Ember opens.
async function checkReminder() {
  if (!Cloud.session() || remindBusy) return;
  try {
    const rows = await Cloud.api('/rest/v1/reminders?select=endpoint,remind_at,practice_at'); if (remindBusy || !Array.isArray(rows)) return;
    const sw = await navigator.serviceWorker?.getRegistration?.(), sub = await sw?.pushManager?.getSubscription(), here = [remind()?.endpoint, sub?.endpoint].filter(Boolean);
    const mine = rows.find(x => here.includes(x.endpoint)), had = remind(); if (remindBusy) return;
    if (mine) localStorage.setItem(REMIND, JSON.stringify({ endpoint: mine.endpoint, time: mine.remind_at.slice(0, 5), ...(mine.practice_at && { practice: mine.practice_at.slice(0, 5) }) })); else localStorage.removeItem(REMIND);
    elsewhere = mine ? '' : rows[0]?.remind_at.slice(0, 5) || '';
    drawReminder(!mine && had ? 'Reminders stopped on this device. Turn them on again.' : $('remindMsg').textContent);
  } catch (e) { console.warn('Reminder check:', e.message); }
}
// Plain words for what went wrong in Supabase. `what` is the part that failed.
const serverSays = (e, what = 'server') => e.name === 'TimeoutError' ? `Supabase didn’t answer within 20 seconds. Check your internet and try again.`
  : e.message === 'tables' || ['PGRST205', '42P01', '42501'].includes(e.code) ? 'The Supabase tables are missing. Run supabase/reminders.sql in the SQL Editor.'
  : e.status === 404 ? 'Supabase has no function called “ember”. Check its address ends in /functions/v1/ember.'
  : e.status === 401 && what === 'server' ? 'Supabase refused. Open the “ember” function’s settings and turn off Verify JWT.'
  : e.signedOut || e.status === 401 ? 'Your sign-in ended. Sign in again under Cloud save and backup.'
  : e.status ? `Supabase answered with an error: ${e.message} (${e.status}).`
  : 'Can’t reach the “ember” function. Check your internet, and that it’s deployed with exactly that name.';
// Nothing may hang in silence: each step is listed, and each has a time limit.
const within = (job, ms, say) => Promise.race([job, new Promise((_, no) => setTimeout(() => no(Object.assign(new Error(say), { say })), ms))]);
$('remindOn').onclick = async () => {
  const steps = [], box = $('remindSteps'), time = $('remindTime').value || '21:00'; box.hidden = false; $('remindMsg').textContent = '';
  const draw = () => { box.innerHTML = steps.map(s => `<li class="${s.state}"><b>${{ ok: '✓', bad: '✗', now: '…' }[s.state]}</b><span>${esc(s.name)}${s.why ? `<small>${esc(s.why)}</small>` : ''}</span></li>`).join(''); };
  const step = async (name, job, explain) => {
    const s = { name, state: 'now' }; steps.push(s); draw();
    try { const v = await job(); s.state = 'ok'; draw(); return v; }
    catch (e) { console.warn(name, e); s.state = 'bad'; s.why = e.say || explain?.(e) || `${e.name}: ${e.message}`; draw(); throw { shown: true }; }
  };
  const stop = say => { throw Object.assign(new Error(say), { say }); };
  remindBusy = true; $('remindOn').disabled = true; $('remindOn').textContent = 'Turning on…';
  try {
    // The permission question must come first: iPhones only show it straight after a tap.
    await step('Ember can show notifications', async () => {
      if (!('PushManager' in self) || !self.Notification || !navigator.serviceWorker) stop(/iPhone|iPad/.test(navigator.userAgent) ? 'Open Ember from its home screen icon, not in Safari. It also needs iOS 16.4 or later.' : 'This browser can’t show reminders.');
      const p = await within(Notification.requestPermission(), 60000, 'The permission question wasn’t answered. Close Ember fully, open it again and retry.');
      if (p !== 'granted') stop('Notifications are blocked. On your iPhone, open Settings, Notifications, Ember, and allow them. If Ember isn’t listed, delete it from the home screen and add it again. Your history is safe in the cloud.');
    });
    await step('You’re signed in', async () => { if (!Cloud.session()) stop('Sign in under Cloud save and backup, just below, then try again.'); });
    const key = await step('The reminder service answers', async () => (await Cloud.api('/functions/v1/ember', { open: true }))?.key || stop('The “ember” function is running different code. Paste supabase/functions/ember/index.ts into it and deploy again.'), serverSays);
    const sub = await step('This phone is registered', async () => {
      const sw = await within(navigator.serviceWorker.ready, 15000, 'Ember hasn’t finished updating. Close it fully, open it again and retry.'), raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      await (await sw.pushManager.getSubscription())?.unsubscribe();
      return (await within(sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }), 30000, 'Your phone didn’t answer in time. Try again.')).toJSON();
    }, e => e.name === 'NotAllowedError' ? 'Your phone refused. Check Settings, Notifications, Ember.' : `Your phone refused: ${e.message}`);
    await step('Your reminder time is saved', async () => {
      await Cloud.api('/rest/v1/reminders?on_conflict=endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, remind_at: time, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, summary: reminderSummary() }) });
      localStorage.setItem(REMIND, JSON.stringify({ endpoint: sub.endpoint, time }));
    }, e => serverSays(e, 'table'));
    await step('A test notification was sent', async () => { if (!(await Cloud.api('/functions/v1/ember', { method: 'POST', body: '{"do":"test"}' })).sent) stop('Supabase couldn’t deliver it. Turn reminders off and on again.'); }, serverSays);
    drawReminder('All set. The test should arrive in a few seconds.'); box.hidden = true;
  } catch (e) { drawReminder(e.shown ? '' : `Something went wrong: ${e.message}`); } finally { remindBusy = false; $('remindOn').disabled = false; $('remindOn').textContent = 'Turn on reminders'; }
};
$('remindTest').onclick = async () => {
  drawReminder('Sending…'); try { const { sent } = await Cloud.api('/functions/v1/ember', { method: 'POST', body: '{"do":"test"}' }); drawReminder(sent ? 'Sent a test. It should arrive in a few seconds.' : 'The test didn’t go out. Turn reminders off and on again.'); } catch (e) { drawReminder(serverSays(e)); }
};
$('remindTime').onchange = async e => {
  const r = remind(), time = e.target.value; if (!r || !time) return;
  try { await Cloud.api(`/rest/v1/reminders?endpoint=eq.${encodeURIComponent(r.endpoint)}`, { method: 'PATCH', body: JSON.stringify({ remind_at: time, last_sent: null }) }); localStorage.setItem(REMIND, JSON.stringify({ ...r, time })); drawReminder(`Changed to ${clock12(time)}.`); } catch (x) { drawReminder(serverSays(x, 'table')); }
};
$('remindOff').onclick = async () => {
  const r = remind(); remindBusy = true; localStorage.removeItem(REMIND); $('remindSteps').hidden = true; drawReminder('Reminders are off.');
  try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); await Cloud.api(`/rest/v1/reminders?endpoint=eq.${encodeURIComponent(r.endpoint)}`, { method: 'DELETE' }); } catch (e) { console.warn(e); } finally { remindBusy = false; }
};
// ---- Morning practice ----
function drawMorning(msg = '') {
  const r = remind(), on = r && $('remindOn').hidden; $('mornBox').hidden = !on || !commHabit(); if (!on) return;
  $('mornText').textContent = r.practice ? `You’ll get a nudge at ${clock12(r.practice)} every day, unless you’ve already practised or you’re on holiday.` : 'A nudge each morning to start your English practice with Claude.';
  $('mornTime').value = r.practice || $('mornTime').value || '08:00'; $('mornOn').hidden = !!r.practice; $('mornOff').hidden = !r.practice; $('mornMsg').textContent = msg;
}
async function setMorning(time) {
  const r = remind(); if (!r) return; $('mornOn').disabled = $('mornOff').disabled = true; $('mornMsg').textContent = 'Saving…';
  try {
    await Cloud.api(`/rest/v1/reminders?endpoint=eq.${encodeURIComponent(r.endpoint)}`, { method: 'PATCH', body: JSON.stringify({ practice_at: time, practice_sent: null, summary: reminderSummary() }) });
    const next = { ...r, practice: time }; if (!time) delete next.practice; localStorage.setItem(REMIND, JSON.stringify(next));
    drawMorning(time ? `Set for ${clock12(time)}.` : 'Morning practice is off.');
  } catch (e) { console.warn(e); $('mornMsg').textContent = ['PGRST204', '42703'].includes(e.code) ? 'Supabase needs the newer reminders.sql. Run it in the SQL Editor, then try again.' : serverSays(e, 'table'); }
  finally { $('mornOn').disabled = $('mornOff').disabled = false; }
}
$('mornOn').onclick = () => setMorning($('mornTime').value || '08:00'); $('mornOff').onclick = () => setMorning(null);
$('mornTime').onchange = e => { if (remind()?.practice && e.target.value) setMorning(e.target.value); };
// Tapping the notification lands on the communication notes, where Start practice is.
function openPractice() { history.scrollRestoration = 'manual'; rollover(); noteKind = 'comm'; noteBook = null; noteScreen = 'list'; showTab('notes'); history.replaceState(null, '', location.pathname); }
navigator.serviceWorker?.addEventListener?.('message', e => { if (e.data?.open === 'practice') openPractice(); });
const PRACTICE = 'ember-practice-chat';
const practiceLink = () => { try { const u = new URL(localStorage.getItem(PRACTICE)); return u.hostname === 'claude.ai' && /^\/chat\/[\w-]+$/.test(u.pathname) ? u : null; } catch { return null; } };
$('startPractice').onclick = async () => {
  const u = practiceLink(), path = u ? `claude.ai${u.pathname}` : 'claude.ai/recents';
  await Promise.race([navigator.clipboard?.writeText('start').catch(() => {}), new Promise(r => setTimeout(r, 400))]);
  $('practiceMsg').textContent = `${u ? 'In your practice chat' : 'Open your “Daily English practice” chat'}, type “start”.`; $('practiceWeb').hidden = false; $('practiceWeb').querySelector('a').href = `https://${path}`;
  if (/iPhone|iPad|Android/.test(navigator.userAgent)) location.href = u ? `claude://${path}` : 'claude://'; else window.open(`https://${path}`, '_blank', 'noopener');
};
$('chatLink').value = practiceLink()?.href || '';
$('chatLink').onchange = e => {
  const v = e.target.value.trim(); try { v ? localStorage.setItem(PRACTICE, v) : localStorage.removeItem(PRACTICE); } catch {}
  $('practiceMsg').textContent = !v ? 'Link removed.' : practiceLink() ? 'Saved. Start practice now opens this chat.' : 'That isn’t a chat link. It looks like https://claude.ai/chat/…';
  if (v && !practiceLink()) localStorage.removeItem(PRACTICE);
};
if (!Cloud.enabled) $('remindBox').hidden = true;
drawReminder(); renderReview(); syncReminder(); checkReminder();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminder(); }); if (location.hash === '#practice') openPractice();
