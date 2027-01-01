// The menu, gym record and reading notes. Uses the state, save() and render() from app.js.
const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const exName = id => state.exercises[id]?.name || 'Exercise';
const findHabit = (id, re) => listFor(today).find(h => h.id === id) || listFor(today).find(h => re.test(h.name));
const gymHabit = () => findHabit('gym', /\b(gym|workout|weights)\b/i);
const isReading = id => id === 'read' || /\bread/i.test(state.habits[id]?.name || '');
// Half-typed entries survive the phone closing the app.
const draft = {
  get(k) { try { return JSON.parse(localStorage.getItem(`ember-draft-${k}`)); } catch { return null; } },
  set(k, v) { try { v ? localStorage.setItem(`ember-draft-${k}`, JSON.stringify(v)) : localStorage.removeItem(`ember-draft-${k}`); } catch {} },
};
const monthTitle = m => fmt(`${m}-01`, { month: 'long', year: 'numeric' });
function twoTap(btn, label, run) { // destructive buttons need a second tap
  if (btn.classList.contains('sure')) { btn.classList.remove('sure'); run(); }
  else { btn.classList.add('sure'); btn.textContent = label; }
}
const resetTap = (btn, label) => { btn.classList.remove('sure'); btn.textContent = label; };

// ---- Menu ----
let tab = 'today';
function showTab(t) {
  tab = t;
  for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false');
  for (const v of ['today', 'gym', 'notes']) $(`view-${v}`).hidden = v !== t;
  renderJournal(); scrollTo(0, 0);
}
$('menuBtn').onclick = () => $('menu').showModal();
$('menu').onclick = e => { if (e.target === $('menu')) $('menu').close(); }; // tapping outside
$('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { $('menu').close(); rollover(); showTab(b.dataset.tab); } };

// ---- Gym ----
let planId = null, gymMonth = today.slice(0, 7);
const plans = () => Object.entries(state.plans).filter(([, p]) => !p.gone).map(([id, p]) => ({ id, ...p })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
const lifts = () => Object.values(state.lifts).filter(l => l.sets.length && l.day <= today).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
const liftOn = (ex, day) => { const l = state.lifts[`${day}_${ex}`]; return l?.sets.length ? l : null; };
const lastLift = (ex, before) => lifts().filter(l => l.ex === ex && l.day < before).at(-1);
function suggestedPlan() { // today's if started, otherwise the one after the last workout
  const all = plans(), last = lifts().filter(l => all.some(p => p.id === l.plan)).at(-1);
  if (!last) return all[0]?.id;
  const i = all.findIndex(p => p.id === last.plan);
  return last.day === today ? last.plan : all[(i + 1) % all.length].id;
}
function renderGym() {
  const all = plans();
  if (!all.some(p => p.id === planId)) planId = suggestedPlan();
  $('plans').innerHTML = all.map(p => `<button data-p="${p.id}" aria-pressed="${p.id === planId}">${esc(p.name)}</button>`).join('')
    + (all.length < LIMITS.plans ? '<button data-p="" aria-label="Add a day">+</button>' : '');
  const plan = state.plans[planId];
  $('planTitle').textContent = plan.name;
  $('exercises').innerHTML = plan.list.filter(x => state.exercises[x]).map(x => {
    const now = liftOn(x, today), last = lastLift(x, today), ch = now && last && changeText(now.sets, last.sets);
    return `<button class="ex" data-x="${x}"><span><b>${esc(exName(x))}</b><small>${last ? `Last time ${setsText(last.sets)}` : 'Not logged before'}</small>${now ? `<small class="now">Today ${setsText(now.sets)}</small>` : ''}</span>
      <em class="${ch?.up ? 'up' : ''}">${ch ? ch.text : now ? 'Logged' : 'Log'}</em></button>`;
  }).join('') || '<p>No exercises yet. Say or type one above, or use Edit day.</p>';
  const h = gymHabit(), any = lifts().some(l => l.day === today), ticked = h && result.days[today].done.includes(h.id);
  $('finish').hidden = !h || !any || ticked;
  if (h) $('finish').textContent = `Finish workout and tick “${h.name}”`;
  $('finishNote').textContent = ticked && any ? `“${h.name}” is ticked for today.` : '';

  const inMonth = lifts().filter(l => l.day.startsWith(gymMonth)), ids = [...new Set(inMonth.map(l => l.ex))].sort((a, b) => exName(a).localeCompare(exName(b)));
  $('gymMonth').textContent = monthTitle(gymMonth);
  $('gymNext').disabled = gymMonth >= today.slice(0, 7);
  $('gymPrev').disabled = gymMonth <= (lifts()[0]?.day || today).slice(0, 7);
  const days = new Set(inMonth.map(l => l.day)).size;
  $('gymCount').textContent = days ? `${plural(days, 'workout')}. Tap an exercise for its chart.` : 'Nothing logged this month yet.';
  $('progress').innerHTML = ids.map(x => { const l = inMonth.filter(i => i.ex === x), ch = l.length > 1 && changeText(l.at(-1).sets, l[0].sets), top = topSet(l.at(-1).sets);
    return `<button class="ex" data-x="${x}"><span><b>${esc(exName(x))}</b><small>Now ${kgText(top[0])} × ${top[1]}, logged ${plural(l.length, 'time')}</small></span><em class="${ch && ch.up ? 'up' : ''}">${ch ? ch.text : '›'}</em></button>`; }).join('');
}
$('plans').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; if (b.dataset.p) { planId = b.dataset.p; renderGym(); } else openPlan(null); };
$('gymPrev').onclick = () => { gymMonth = monthsFrom(gymMonth, -1); renderGym(); };
$('gymNext').onclick = () => { gymMonth = monthsFrom(gymMonth, 1); renderGym(); };
$('exercises').onclick = e => { const b = e.target.closest('[data-x]'); if (b) { rollover(); openLift({ ex: b.dataset.x, day: today }); } };
$('finish').onclick = () => { if (rollover()) return; const h = gymHabit(); showTab('today'); if (h && !result.days[today].done.includes(h.id)) toggle(today, h.id); };

// Logging one exercise. `log.sets` holds what is typed, as text.
let log = null;
const asText = sets => sets.map(s => s.map(v => v === null ? '' : String(v)));
function openLift({ ex, day, sets, heard, name }) {
  const saved = ex && liftOn(ex, day), last = ex && lastLift(ex, day), d = draft.get('lift');
  const kept = !sets && d && d.ex === ex && d.day === day && d.sets;
  log = { ex, day, name: name || '', heard, sets: kept || asText(sets || saved?.sets || last?.sets || [[null, null]]) };
  $('liftTitle').textContent = ex ? exName(ex) : 'New exercise';
  $('liftNameBox').hidden = !!ex; $('liftName').value = log.name;
  $('liftHeard').hidden = !(heard && ex && heard.toLowerCase() !== exName(ex).toLowerCase());
  $('liftHeardText').textContent = `Heard “${heard}”.`;
  $('liftDay').value = day; $('liftDay').max = today;
  $('liftLast').textContent = last ? `Last time, ${fmt(last.day)}: ${setsText(last.sets)}` : ex ? 'First time logging this one.' : '';
  $('liftHint').textContent = sets ? 'Check the numbers, then save.' : !saved && !kept && last ? 'Filled in with last time’s numbers. Change what’s different.' : '';
  $('liftDelete').hidden = !saved; resetTap($('liftDelete'), 'Delete this entry'); $('liftChart').hidden = !ex || !lifts().some(l => l.ex === ex);
  drawSets(); if (!$('lift').open) $('lift').showModal();
}
function drawSets() {
  $('sets').innerHTML = log.sets.map(([kg, reps], i) => `<div class="set"><span>Set ${i + 1}</span>
    <label><input inputmode="decimal" data-i="${i}" data-k="0" value="${esc(kg)}" maxlength="6" aria-label="Set ${i + 1} weight in kg"> kg</label>
    <label><input inputmode="numeric" data-i="${i}" data-k="1" value="${esc(reps)}" maxlength="3" aria-label="Set ${i + 1} reps"> reps</label>
    <button type="button" data-del="${i}" aria-label="Remove set ${i + 1}"${log.sets.length < 2 ? ' disabled' : ''}>×</button></div>`).join('');
  $('addSet').disabled = log.sets.length >= LIMITS.sets;
}
const keepLift = () => log.ex && draft.set('lift', { ex: log.ex, day: log.day, sets: log.sets });
$('sets').oninput = e => { const { i, k } = e.target.dataset; log.sets[i][k] = e.target.value; keepLift(); };
$('sets').onfocusin = e => e.target.select?.();
$('sets').onclick = e => { const b = e.target.closest('[data-del]'); if (b) { log.sets.splice(+b.dataset.del, 1); drawSets(); keepLift(); } };
$('addSet').onclick = () => { log.sets.push([...log.sets.at(-1)]); drawSets(); keepLift(); };
$('liftDay').onchange = e => {
  const d = e.target.value;
  if (!isDay(d) || d > today) { e.target.value = log.day; $('liftHint').textContent = 'Pick today or an earlier day.'; return; }
  // Keep what was spoken or typed for a new exercise; otherwise show that day's entry.
  if (log.ex && liftOn(log.ex, d)) { draft.set('lift'); openLift({ ex: log.ex, day: d }); } else { log.day = d; keepLift(); }
};
$('liftNew').onclick = () => { const sets = log.sets.map(s => [...s]), heard = log.heard; openLift({ ex: null, day: log.day, name: heard, sets: [[null, null]] }); log.sets = sets; drawSets(); };
$('liftForm').onsubmit = e => {
  e.preventDefault(); rollover();
  const sets = [];
  for (const [a, b] of log.sets) {
    if (!a.trim() && !b.trim()) continue;
    const s = [a.trim() === '' ? NaN : Math.round(+a.replace(',', '.') * 100) / 100, +b];
    if (!validSet(s)) { $('liftHint').textContent = !a.trim() ? 'Add the weight for each set. Use 0 for bodyweight.' : !b.trim() ? 'Add the reps for each set.' : `Check set ${sets.length + 1}. Weight is 0 to 999 kg and reps are whole numbers.`; return; }
    sets.push(s);
  }
  if (!sets.length) { $('liftHint').textContent = 'Add at least one set.'; return; }
  let ex = log.ex;
  if (!ex) {
    const name = tidy($('liftName').value).slice(0, LIMITS.exercise);
    if (!name) { $('liftHint').textContent = 'Give the exercise a name.'; $('liftName').focus(); return; }
    ex = exerciseFor(name);
  }
  const plan = state.plans[planId], now = Date.now();
  state.lifts[`${log.day}_${ex}`] = { day: log.day, ex, plan: state.lifts[`${log.day}_${ex}`]?.plan || planId, sets, at: now };
  if (!plan.list.includes(ex) && log.day === today && plan.list.length < LIMITS.perPlan) { plan.list.push(ex); plan.at = now; }
  draft.set('lift'); save(); render(); $('lift').close();
  $('sayNote').textContent = `Saved ${exName(ex)}: ${setsText(sets)}.`;
};
function exerciseFor(name) { // reuse one with the same name, or make it
  const same = Object.keys(state.exercises).find(x => exName(x).toLowerCase() === name.toLowerCase());
  const id = same || newId('x');
  if (!same) state.exercises[id] = { name, at: Date.now() };
  return id;
}
$('liftDelete').onclick = e => twoTap(e.currentTarget, 'Tap again to delete', () => {
  const k = `${log.day}_${log.ex}`; state.lifts[k] = { ...state.lifts[k], sets: [], at: Date.now() };
  draft.set('lift'); save(); render(); $('lift').close();
});
$('liftClose').onclick = () => { draft.set('lift'); $('lift').close(); };
$('liftChart').onclick = () => { $('lift').close(); openChart(log.ex); };

// ---- Say or type it ----
const say = text => {
  const p = parseLift(text, Object.entries(state.exercises).map(([id, x]) => ({ id, name: x.name })));
  if (!p.name && !p.sets.length) { $('sayNote').textContent = 'Try “Squat, 60 kilos, 8 reps, 3 sets”.'; return; }
  if (!p.name) { $('sayNote').textContent = 'Start with the exercise name, like “Squat, 60 kilos, 8 reps”.'; return; }
  $('sayNote').textContent = ''; $('say').value = ''; $('say').blur();
  openLift({ ex: p.match, day: today, heard: p.name, name: p.name, sets: p.sets.length ? p.sets : undefined });
};
$('sayForm').onsubmit = e => { e.preventDefault(); rollover(); if (tidy($('say').value)) say($('say').value); else $('sayNote').textContent = 'Type or say an exercise first.'; };
const Speech = self.SpeechRecognition || self.webkitSpeechRecognition;
const KEYBOARD_MIC = 'The mic button doesn’t work here. Tap the box, then the mic on your keyboard, and speak.';
let ear = null;
$('mic').onclick = () => {
  if (ear) { ear.stop(); return; }
  if (!Speech) { $('sayNote').textContent = KEYBOARD_MIC; $('say').focus(); return; }
  const r = ear = new Speech(); let heard = '', failed = '';
  r.lang = 'en-IN'; r.interimResults = true; r.maxAlternatives = 1;
  const giveUp = setTimeout(() => { failed = failed || 'silent'; try { r.abort(); } catch {} done(); }, 15000);
  const done = () => {
    if (ear !== r) return; ear = null; clearTimeout(giveUp); $('mic').classList.remove('on'); $('mic').setAttribute('aria-label', 'Speak');
    if (heard) { $('say').value = heard; say(heard); }
    else if (failed === 'no-speech' || !failed) $('sayNote').textContent = 'Didn’t catch that. Tap the mic and try again.';
    else if (failed === 'not-allowed') $('sayNote').textContent = 'Microphone access is off. Allow it in Settings, or use the mic on your keyboard.';
    else if (failed !== 'aborted') $('sayNote').textContent = KEYBOARD_MIC;
  };
  r.onresult = e => { heard = [...e.results].map(x => x[0].transcript).join(' '); $('say').value = heard; };
  r.onerror = e => { failed = e.error; }; r.onend = done;
  try { r.start(); $('mic').classList.add('on'); $('mic').setAttribute('aria-label', 'Stop'); $('sayNote').textContent = 'Listening. Say the exercise, weight and reps.'; } catch { failed = 'start'; done(); }
};

// ---- Progress chart ----
let chart = null;
function openChart(ex) { chart = { ex, month: lifts().some(l => l.ex === ex && l.day.startsWith(gymMonth)) ? gymMonth : lifts().filter(l => l.ex === ex).at(-1).day.slice(0, 7) }; drawChart(); if (!$('chart').open) $('chart').showModal(); }
function drawChart() {
  const all = lifts().filter(l => l.ex === chart.ex), l = all.filter(x => x.day.startsWith(chart.month));
  $('chartTitle').textContent = exName(chart.ex); $('chartMonth').textContent = monthTitle(chart.month);
  $('chartPrev').disabled = !all.some(x => x.day.slice(0, 7) < chart.month); $('chartNext').disabled = chart.month >= today.slice(0, 7);
  const ch = l.length > 1 && changeText(l.at(-1).sets, l[0].sets);
  $('chartBig').textContent = ch ? ch.text : l.length ? kgText(topSet(l[0].sets)[0]) : '';
  $('chartSub').textContent = ch ? `Heaviest set, ${fmt(l[0].day, { day: 'numeric', month: 'short' })} to ${fmt(l.at(-1).day, { day: 'numeric', month: 'short' })}` : l.length ? 'Log it again to see the change.' : 'Nothing logged this month.';
  $('chartPic').innerHTML = l.length > 1 ? chartSVG(l.map(x => ({ d: +x.day.slice(8), kg: topSet(x.sets)[0] }))) : '';
  $('chartRows').innerHTML = [...l].reverse().map(x => `<button class="ex" data-day="${x.day}"><span><b>${fmt(x.day)}</b><small>${setsText(x.sets)}</small></span><em>Edit</em></button>`).join('');
}
function chartSVG(p) {
  const W = 330, H = 190, lo = Math.min(...p.map(q => q.kg)), hi = Math.max(...p.map(q => q.kg));
  const step = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200].find(s => (hi - lo) / s <= 3) || 500;
  const a = Math.max(0, Math.floor(lo / step) * step - (lo === hi ? step : 0)), b = Math.ceil(hi / step) * step + (lo === hi || a === hi ? step : 0);
  const x = d => 46 + (d - p[0].d) / (p.at(-1).d - p[0].d) * (W - 66), y = k => H - 30 - (k - a) / (b - a) * (H - 60);
  const ticks = []; for (let k = a; k <= b + 1e-9; k += step) ticks.push(Math.round(k * 10) / 10);
  const mon = fmt(`${chart.month}-01`, { month: 'short' });
  let lastX = -99; const dates = p.map((q, i) => { const X = x(q.d), keep = i === p.length - 1 || (X - lastX > 48 && x(p.at(-1).d) - X > 48); if (keep) lastX = X; return keep ? `<text x="${X}" y="${H - 6}" text-anchor="middle">${q.d} ${mon}</text>` : ''; });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Heaviest set by day, from ${p[0].kg} kg to ${p.at(-1).kg} kg">${ticks.map(k => `<path class="grid" d="M46 ${y(k)}H${W - 8}"/><text x="38" y="${y(k) + 4}" text-anchor="end">${k}</text>`).join('')}
    <path class="line" d="M${p.map(q => `${x(q.d)} ${y(q.kg)}`).join('L')}"/>${p.map(q => `<circle cx="${x(q.d)}" cy="${y(q.kg)}" r="5"/>`).join('')}<text x="0" y="12">kg</text>${dates.join('')}</svg>`;
}
$('progress').onclick = e => { const b = e.target.closest('[data-x]'); if (b) openChart(b.dataset.x); };
$('chartPrev').onclick = () => { chart.month = monthsFrom(chart.month, -1); drawChart(); };
$('chartNext').onclick = () => { chart.month = monthsFrom(chart.month, 1); drawChart(); };
$('chartRows').onclick = e => { const b = e.target.closest('[data-day]'); if (b) { $('chart').close(); openLift({ ex: chart.ex, day: b.dataset.day }); } };
$('chartClose').onclick = () => $('chart').close();

// ---- Editing a day of the split ----
let planEdit = null;
function openPlan(id) {
  const p = id && state.plans[id];
  planEdit = { id, rows: p ? p.list.filter(x => state.exercises[x]).map(x => ({ ex: x, name: exName(x) })) : [] };
  $('planHead').textContent = p ? 'Edit day' : 'New day'; $('planName').value = p ? p.name : ''; $('planMsg').textContent = '';
  $('planDelete').hidden = !p; resetTap($('planDelete'), 'Remove this day'); drawPlan(); $('plan').showModal();
}
function drawPlan() {
  $('planRows').innerHTML = planEdit.rows.map((r, i) => `<div class="planRow"><input data-i="${i}" value="${esc(r.name)}" maxlength="${LIMITS.exercise}" aria-label="Exercise ${i + 1}"><button type="button" data-del="${i}" aria-label="Remove ${esc(r.name || 'exercise')}">×</button></div>`).join('');
  $('planAdd').disabled = planEdit.rows.length >= LIMITS.perPlan;
}
$('editPlan').onclick = () => openPlan(planId);
$('planRows').oninput = e => { planEdit.rows[e.target.dataset.i].name = e.target.value; };
$('planRows').onclick = e => { const b = e.target.closest('[data-del]'); if (b) { planEdit.rows.splice(+b.dataset.del, 1); drawPlan(); $('planMsg').textContent = 'Taken off this day. Its history stays.'; } };
$('planAdd').onclick = () => { planEdit.rows.push({ ex: null, name: '' }); drawPlan(); $('planRows').lastElementChild.firstElementChild.focus(); };
$('planClose').onclick = () => $('plan').close();
$('planForm').onsubmit = e => {
  e.preventDefault();
  const name = tidy($('planName').value).slice(0, LIMITS.planName), now = Date.now(); if (!name) { $('planMsg').textContent = 'Give the day a name.'; return; }
  const rows = planEdit.rows.map(r => ({ ...r, name: tidy(r.name) })).filter(r => r.name);
  const clash = rows.find(r => r.ex && Object.entries(state.exercises).some(([id, x]) => id !== r.ex && x.name.toLowerCase() === r.name.toLowerCase() && exName(r.ex) !== r.name));
  if (clash) { $('planMsg').textContent = `You already have an exercise called ${clash.name}. Remove this row and add that one.`; return; }
  const list = rows.map(r => { if (!r.ex) return exerciseFor(r.name); if (exName(r.ex) !== r.name) state.exercises[r.ex] = { name: r.name, at: now }; return r.ex; });
  const id = planEdit.id || newId('p'), old = state.plans[id];
  state.plans[id] = { name, order: old ? old.order : Math.max(0, ...Object.values(state.plans).map(p => p.order)) + 1, list: [...new Set(list)], gone: false, at: now };
  planId = id; save(); render(); $('plan').close();
};
$('planDelete').onclick = e => {
  if (plans().length < 2) { $('planMsg').textContent = 'Keep at least one day.'; return; }
  twoTap(e.currentTarget, 'Tap again to remove', () => { Object.assign(state.plans[planEdit.id], { gone: true, at: Date.now() }); planId = null; save(); render(); $('plan').close(); });
};

// ---- Reading notes ----
let noteMonth = today.slice(0, 7), noteId = null, noteDay = today;
const notes = () => Object.entries(state.notes).filter(([, n]) => !n.gone).map(([id, n]) => ({ id, ...n })).sort((a, b) => a.day !== b.day ? (a.day < b.day ? 1 : -1) : b.id < a.id ? -1 : 1);
function renderNotes() {
  const q = tidy($('noteFind').value).toLowerCase(), all = notes();
  const show = q ? all.filter(n => `${n.book} ${n.text} ${n.take}`.toLowerCase().includes(q)) : all.filter(n => n.day.startsWith(noteMonth));
  $('noteMonthBar').hidden = !!q; $('noteMonth').textContent = monthTitle(noteMonth);
  $('notePrev').disabled = noteMonth <= (all.at(-1)?.day || today).slice(0, 7); $('noteNext').disabled = noteMonth >= today.slice(0, 7);
  $('noteCount').textContent = q ? `${plural(show.length, 'note')} found in all months.` : show.length ? plural(show.length, 'note') + '.' : 'No notes this month yet. Tick your reading, or tap Add note.';
  $('noteRows').innerHTML = show.map(n => `<button class="note" data-n="${n.id}"><small>${fmt(n.day)}<i>${esc(n.book)}</i></small><b>${esc(n.take || n.text)}</b>${n.take && n.text ? `<span>${esc(n.text)}</span>` : ''}</button>`).join('');
}
$('noteFind').oninput = renderNotes;
$('notePrev').onclick = () => { noteMonth = monthsFrom(noteMonth, -1); renderNotes(); };
$('noteNext').onclick = () => { noteMonth = monthsFrom(noteMonth, 1); renderNotes(); };
function openNote(id, day = today) {
  const d = !id && draft.get('note'), n = id ? state.notes[id] : d && d.day === day ? d : { book: notes()[0]?.book || '', text: '', take: '' };
  noteId = id; noteDay = id ? n.day : day;
  $('noteHead').textContent = id ? fmt(n.day, { weekday: 'long', day: 'numeric', month: 'long' }) : 'What did you learn?';
  $('noteBook').value = n.book; $('noteText').value = n.text; $('noteTake').value = n.take;
  $('noteMsg').textContent = id ? '' : 'You can speak it: tap the mic on your keyboard.';
  $('noteSkip').textContent = id ? 'Close' : 'Skip'; $('noteDelete').hidden = !id; resetTap($('noteDelete'), 'Delete note');
  $('noteBooks').innerHTML = [...new Set(notes().map(x => x.book).filter(Boolean))].slice(0, 20).map(b => `<option value="${esc(b)}">`).join('');
  $('note').showModal(); $('note').scrollTop = 0;
}
$('noteAdd').onclick = () => { rollover(); openNote(null); };
$('noteRows').onclick = e => { const b = e.target.closest('[data-n]'); if (b) openNote(b.dataset.n); };
$('noteForm').oninput = () => { if (!noteId) draft.set('note', { day: noteDay, book: $('noteBook').value, text: $('noteText').value, take: $('noteTake').value }); };
$('noteSkip').onclick = () => { if (!noteId) draft.set('note'); $('note').close(); };
$('noteForm').onsubmit = e => {
  e.preventDefault();
  const text = $('noteText').value.trim(), take = tidy($('noteTake').value), book = tidy($('noteBook').value);
  if (!text && !take) { $('noteMsg').textContent = 'Write what you learned or your takeaway first.'; return; }
  state.notes[noteId || newId('n')] = { day: noteDay, book, text, take, gone: false, at: Date.now() };
  if (!noteId) { draft.set('note'); noteMonth = noteDay.slice(0, 7); }
  save(); render(); $('note').close();
};
$('noteDelete').onclick = e => twoTap(e.currentTarget, 'Tap again to delete', () => {
  state.notes[noteId] = { day: noteDay, book: '', text: '', take: '', gone: true, at: Date.now() }; save(); render(); $('note').close();
});
// Called by toggle() when something is ticked. Waits for a milestone popup to close first.
function afterTick(day, id, celebrating) {
  if (!isReading(id) || notes().some(n => n.day === day)) return;
  const open = () => { if (!document.querySelector('dialog[open]:not(#sheet)') && state.log[day]?.includes(id)) openNote(null, day); };
  if (celebrating) $('party').addEventListener('close', open, { once: true }); else setTimeout(open, 450);
}
function renderJournal() { if (tab === 'gym') renderGym(); if (tab === 'notes') renderNotes(); }
