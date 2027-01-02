// The bottom bar, gym record and reading notes. Uses the state, save() and render() from app.js.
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

// ---- Bottom bar ----
let tab = 'today';
function showTab(t) {
  tab = t;
  for (const b of $('tabs').children) b.setAttribute('aria-current', b.dataset.tab === t ? 'page' : 'false');
  for (const v of ['today', 'gym', 'notes', 'ask']) $(`view-${v}`).hidden = v !== t;
  $('share').hidden = t !== 'today';
  renderJournal(); scrollTo(0, 0);
}
$('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { rollover(); noteBook = null; noteScreen = 'list'; gymHome(); showTab(b.dataset.tab); } };

// ---- Gym ----
// gymDay (in app.js) is the date being logged. Everything on the page is for that date.
let planId = null, gymMonth = today.slice(0, 7);
const planOn = day => lifts().filter(l => l.day === day && state.plans[l.plan] && !state.plans[l.plan].gone).at(-1)?.plan;
function goToDay(d) { gymDay = d; gymMonth = d.slice(0, 7); planId = planOn(d) || planId; $('sayNote').textContent = ''; renderGym(); }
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
// ---- The week at a glance ----
let weekMon = null, weekDay = null, weekMode = 'days'; // null means this week, and the latest day logged
const totalKg = l => l.reduce((n, x) => n + x.sets.reduce((m, [kg, reps]) => m + kg * reps, 0), 0);
function renderWeek() {
  const now = mondayOf(today), mon = weekMon || now, end = addDays(mon, 6), all = lifts(), current = mon === now;
  const week = all.filter(l => l.day >= mon && l.day <= end), before = all.filter(l => l.day >= addDays(mon, -7) && l.day < mon);
  $('weekTitle').textContent = current ? 'This week' : mon === addDays(now, -7) ? 'Last week' : 'Week';
  $('weekDates').textContent = `${shortDay(mon)} to ${shortDay(end)}`;
  $('weekNext').disabled = current; $('weekPrev').disabled = mon <= mondayOf(all[0]?.day || today);
  $('versusBtn').textContent = current ? 'Against last week' : 'Against week before';
  for (const b of $('weekMode').children) b.setAttribute('aria-pressed', b.dataset.mode === weekMode);
  $('weekDays').hidden = weekMode !== 'days'; $('weekVersus').hidden = weekMode === 'days';
  if (weekMode === 'days') {
    const days = WEEK.map((name, i) => { const d = addDays(mon, i), l = week.filter(x => x.day === d); return { d, name, l, kg: totalKg(l) }; });
    const pick = days.find(x => x.d === weekDay) || days.findLast(x => x.l.length) || days.find(x => x.d === today) || days[0], max = Math.max(1, ...days.map(x => x.kg));
    $('bars').innerHTML = days.map(x => `<button data-d="${x.d}" class="${x.l.length ? '' : 'none'}" aria-pressed="${x === pick}" aria-label="${fmt(x.d)}, ${x.l.length ? `${plural(x.l.length, 'exercise')}, ${Math.round(x.kg)} kg in total` : 'nothing logged'}"${x.d > today ? ' disabled' : ''}>
      <small>${x.l.length ? x.kg ? Math.round(x.kg).toLocaleString('en-IN') : 'Done' : ''}</small><i style="height:${x.l.length ? Math.max(12, x.kg / max * 112) : 4}px"></i>${x.name}</button>`).join('');
    $('bars').className = week.length ? '' : 'empty'; // no tall blank space in an empty week
    const names = [...new Set(pick.l.map(x => state.plans[x.plan]?.name).filter(Boolean))].join(', ');
    $('weekDay').textContent = fmt(pick.d) + (names ? `, ${names}` : '');
    $('weekRows').innerHTML = pick.l.map(x => `<button class="ex" data-x="${x.ex}"><span><b>${esc(exName(x.ex))}</b><small>${setsText(x.sets)}</small></span><em>${kgText(topSet(x.sets)[0])}</em></button>`).join('')
      || `<p>${pick.d === today ? 'Nothing logged today yet.' : 'Nothing logged on this day.'}</p>`;
    $('weekEdit').textContent = pick.l.length ? 'Add or change this day' : 'Log this day'; $('weekEdit').dataset.d = pick.d;
    $('weekNote').textContent = week.length ? 'Bars show the total kg lifted each day: weight × reps, all sets added up. The kg on the right is your heaviest set.' : '';
    return;
  }
  const last = (l, ex) => { const s = l.filter(x => x.ex === ex).flatMap(x => x.sets); return s.length ? topSet(s) : null; };
  const ids = [...new Set([...week, ...before].map(l => l.ex))]; // in the order they were done
  $('weekVersus').innerHTML = ids.map(x => {
    const a = last(before, x), b = last(week, x), ch = a && b && changeText([b], [a]), max = Math.max(a?.[0] || 0, b?.[0] || 0) || 1;
    const bar = (s, c) => s ? `<span class="${c}"><i style="width:${Math.max(3, s[0] / max * 62)}%"></i>${kgText(s[0])} × ${s[1]}</span>` : '';
    return `<div class="versus"><div><b>${esc(exName(x))}</b><em class="${ch?.up ? 'up' : ''}">${ch ? ch.text : b ? 'New this week' : current ? 'Not done yet' : 'Not done'}</em></div>${bar(a, 'old')}${bar(b, 'new')}</div>`;
  }).join('');
  const which = current ? ['last week', 'this week'] : ['the week before', 'this one'];
  $('weekNote').textContent = ids.length ? `Heaviest set of each exercise. Grey is ${which[0]}, yellow is ${which[1]}.` : 'Nothing logged in these two weeks.';
}
const moveWeek = n => { weekMon = addDays(weekMon || mondayOf(today), 7 * n); if (weekMon >= mondayOf(today)) weekMon = null; weekDay = null; renderWeek(); };
$('weekPrev').onclick = () => moveWeek(-1);
$('weekNext').onclick = () => moveWeek(1);
$('weekMode').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) { weekMode = b.dataset.mode; renderWeek(); } };
$('bars').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { weekDay = b.dataset.d; renderWeek(); } };
$('weekRows').onclick = e => { const b = e.target.closest('[data-x]'); if (b) openChart(b.dataset.x); };
$('weekEdit').onclick = e => { goToDay(e.currentTarget.dataset.d); $('logHead').scrollIntoView({ behavior: 'smooth' }); };

// One of your exercises: its picture, the last numbers and what is logged on this date.
function exerciseRow(x) {
  const now = liftOn(x, gymDay), last = lastLift(x, gymDay), ch = now && last && changeText(now.sets, last.sets);
  return `<div class="exRow">${picButton(x)}<button class="ex" data-x="${x}"><span><b>${esc(exName(x))}</b><small>${last ? `Last time ${setsText(last.sets)}` : 'Not logged before'}</small>${now ? `<small class="now">${(gymDay === today) ? 'Today' : fmt(gymDay, { day: 'numeric', month: 'short' })} ${setsText(now.sets)}</small>` : ''}</span>
      <em class="${ch?.up ? 'up' : ''}">${ch ? ch.text : now ? 'Logged' : 'Log'}</em></button></div>`;
}
function renderGym() {
  renderWeek();
  const all = plans();
  if (!all.some(p => p.id === planId)) planId = suggestedPlan();
  $('plans').innerHTML = all.map(p => `<button data-p="${p.id}" aria-pressed="${p.id === planId}">${esc(p.name)}</button>`).join('')
    + (all.length < LIMITS.plans ? '<button data-p="" aria-label="Add a day">+</button>' : '');
  const isToday = gymDay === today;
  $('dayText').textContent = fmt(gymDay, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  $('daySub').textContent = isToday ? 'Today. Tap to change' : gymDay === addDays(today, -1) ? 'Yesterday. Tap to change' : 'Tap to change';
  $('dayPick').value = gymDay; $('dayPick').max = today; $('dayNext').disabled = isToday;
  const plan = state.plans[planId];
  $('planTitle').textContent = plan.name;
  const shown = plan.list.filter(x => state.exercises[x]), groups = [...new Set(shown.map(groupOf))]; // kept together by muscle group
  if (guideState === 'idle' && shown.some(x => !guideFor(x) && state.exercises[x].g !== 'none')) loadGuide(); // look for pictures of your own exercises
  const rows = shown.map(x => [groupOf(x), exerciseRow(x)]);
  $('exercises').innerHTML = groups.map(g => (groups.length > 1 ? `<h3>${g}</h3>` : '') + rows.filter(r => r[0] === g).map(r => r[1]).join('')).join('')
    || '<p>No exercises yet. Say or type one above, or add some from the exercise guide.</p>';
  // The dashboard only lets today and yesterday be ticked, so the same goes here.
  const h = gymHabit(), any = lifts().some(l => l.day === gymDay), ticked = h && state.log[gymDay]?.includes(h.id), open = gymDay >= addDays(today, -1);
  $('finish').hidden = !h || !any || ticked || !open;
  if (h) $('finish').textContent = `Finish workout and tick “${h.name}”`;
  $('finishNote').textContent = !h || !any ? '' : ticked ? `“${h.name}” is ticked for this day.` : open ? '' : 'Saved in your record. Days before yesterday can’t be ticked for the streak.';

  if (gymScreen === 'guide') renderGuide();
  const inMonth = lifts().filter(l => l.day.startsWith(gymMonth)), ids = [...new Set(inMonth.map(l => l.ex))].sort((a, b) => exName(a).localeCompare(exName(b)));
  $('gymMonth').textContent = monthTitle(gymMonth);
  $('gymNext').disabled = gymMonth >= today.slice(0, 7);
  $('gymPrev').disabled = gymMonth <= (lifts()[0]?.day || today).slice(0, 7);
  const days = new Set(inMonth.map(l => l.day)).size;
  $('gymCount').textContent = days ? `${plural(days, 'workout')}. Tap one to open that day.` : 'Nothing logged this month yet.';
  $('workouts').innerHTML = [...new Set(inMonth.map(l => l.day))].reverse().map(d => { const l = inMonth.filter(x => x.day === d), names = [...new Set(l.map(x => state.plans[x.plan]?.name).filter(Boolean))];
    return `<button class="ex" data-d="${d}"><span><b>${fmt(d)}</b><small>${esc(names.join(', '))}${names.length ? ', ' : ''}${plural(l.length, 'exercise')}</small></span><em>${d === gymDay ? 'Open' : '›'}</em></button>`; }).join('');
  $('progressHead').hidden = !ids.length;
  $('progress').innerHTML = ids.map(x => { const l = inMonth.filter(i => i.ex === x), ch = l.length > 1 && changeText(l.at(-1).sets, l[0].sets), top = topSet(l.at(-1).sets);
    return `<button class="ex" data-x="${x}"><span><b>${esc(exName(x))}</b><small>Now ${kgText(top[0])} × ${top[1]}, logged ${plural(l.length, 'time')}</small></span><em class="${ch && ch.up ? 'up' : ''}">${ch ? ch.text : '›'}</em></button>`; }).join('');
}
$('plans').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; if (b.dataset.p) { planId = b.dataset.p; renderGym(); } else openPlan(null); };
$('gymPrev').onclick = () => { gymMonth = monthsFrom(gymMonth, -1); renderGym(); };
$('gymNext').onclick = () => { gymMonth = monthsFrom(gymMonth, 1); renderGym(); };
$('exercises').onclick = e => { const p = e.target.closest('[data-how]'); if (p) { const g = guideFor(p.dataset.how); if (g) openHow(g.id, p.dataset.how); else openGuide(p.dataset.how); return; } const b = e.target.closest('[data-x]'); if (b) { rollover(); openLift({ ex: b.dataset.x, day: gymDay }); } };
$('dayPrev').onclick = () => goToDay(addDays(gymDay, -1));
$('dayNext').onclick = () => { if (gymDay < today) goToDay(addDays(gymDay, 1)); };
$('dayPick').onclick = e => { try { e.target.showPicker?.(); } catch {} };
$('dayPick').onchange = e => { const d = e.target.value; if (isDay(d) && d <= today && d >= '2020') goToDay(d); else renderGym(); };
$('workouts').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { goToDay(b.dataset.d); $('logHead').scrollIntoView({ behavior: 'smooth' }); } };
$('finish').onclick = () => { if (rollover()) return; const h = gymHabit(); showTab('today'); if (h && !state.log[gymDay]?.includes(h.id) && result.days[gymDay]) toggle(gymDay, h.id); };

// Logging one exercise. `log.sets` holds what is typed, as text.
let log = null;
const asText = sets => sets.map(s => s.map(v => v === null ? '' : String(v)));
function openLift({ ex, day, sets, heard, name, g, free }) {
  const saved = ex && liftOn(ex, day), last = ex && lastLift(ex, day), d = draft.get('lift');
  const kept = !sets && d && d.ex === ex && d.day === day && d.sets;
  log = { ex, day, name: name || '', heard, g, free, sets: kept || asText(sets || saved?.sets || last?.sets || [[null, null]]) };
  $('liftTitle').textContent = ex ? exName(ex) : 'New exercise';
  $('liftNameBox').hidden = !!ex; $('liftName').value = log.name;
  $('liftHeard').hidden = !(heard && ex && heard.toLowerCase() !== exName(ex).toLowerCase());
  $('liftHeardText').textContent = `Heard “${heard}”.`;
  $('liftDay').textContent = fmt(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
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
$('liftNew').onclick = () => { const sets = log.sets.map(s => [...s]), heard = log.heard; openLift({ free: log.free, ex: null, day: log.day, name: heard, sets: [[null, null]] }); log.sets = sets; drawSets(); };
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
    if (log.g && !guideFor(ex)) state.exercises[ex] = { ...state.exercises[ex], g: log.g, at: Date.now() };
  }
  // From the guide, your split stays as it is: the workout is filed under the day that has this exercise.
  const free = log.free, has = id => state.plans[id]?.list.includes(ex);
  const into = !free || has(planId) ? planId : planOn(log.day) || plans().find(p => has(p.id))?.id || planId;
  const plan = state.plans[into], now = Date.now();
  state.lifts[`${log.day}_${ex}`] = { day: log.day, ex, plan: state.lifts[`${log.day}_${ex}`]?.plan || into, sets, at: now };
  if (!free && !plan.list.includes(ex) && log.day === gymDay && plan.list.length < LIMITS.perPlan) { plan.list.push(ex); plan.at = now; }
  weekMon = mondayOf(log.day) === mondayOf(today) ? null : mondayOf(log.day); weekDay = log.day; // show what was just saved
  draft.set('lift'); save(); render(); $('lift').close();
  $('sayNote').textContent = `Saved ${exName(ex)} for ${fmt(log.day)}: ${setsText(sets)}.`;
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
  openLift({ ex: p.match, day: gymDay, heard: p.name, name: p.name, sets: p.sets.length ? p.sets : undefined });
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
  const list = rows.map(r => { if (!r.ex) return exerciseFor(r.name); if (exName(r.ex) !== r.name) state.exercises[r.ex] = { ...state.exercises[r.ex], name: r.name, at: now }; return r.ex; });
  const id = planEdit.id || newId('p'), old = state.plans[id];
  state.plans[id] = { name, order: old ? old.order : Math.max(0, ...Object.values(state.plans).map(p => p.order)) + 1, list: [...new Set(list)], gone: false, v: 1, at: now };
  planId = id; save(); render(); $('plan').close();
};
$('planDelete').onclick = e => {
  if (plans().length < 2) { $('planMsg').textContent = 'Keep at least one day.'; return; }
  twoTap(e.currentTarget, 'Tap again to remove', () => { Object.assign(state.plans[planEdit.id], { gone: true, at: Date.now() }); planId = null; save(); render(); $('plan').close(); });
};

// ---- Reading notes ----
let noteMonth = today.slice(0, 7), noteId = null, noteMode = 'books', noteBook = null, reading = null, noteScreen = 'list';
let noteKind = 'read';
const notes = (kind = 'read') => Object.entries(state.notes).filter(([, n]) => !n.gone && kindOf(n) === kind).map(([id, n]) => ({ id, ...n })).sort((a, b) => a.day !== b.day ? (a.day < b.day ? 1 : -1) : b.id < a.id ? -1 : 1);
const bookKey = n => tidy(n.book).toLowerCase(); // so "atomic habits" and "Atomic Habits" are one book
const inBook = key => notes().filter(n => bookKey(n) === key);
// The best-written spelling: most capitals, then the latest one used.
const bookName = list => { const caps = s => (s.match(/[A-Z]/g) || []).length; return list.reduce((a, n) => caps(n.book) > caps(a) && n.book !== n.book.toUpperCase() ? tidy(n.book) : a, tidy(list[0].book)); };
const bookTitle = list => bookName(list) || 'No book named';
const dayCount = list => plural(new Set(list.map(n => n.day)).size, 'day');
const shortDay = d => fmt(d, { day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) });
const span = list => list[0].day === list.at(-1).day ? shortDay(list[0].day) : `${shortDay(list.at(-1).day)} to ${shortDay(list[0].day)}`;
const noteRow = (n, withBook) => `<button class="note" data-n="${n.id}"><small>${fmt(n.day)}${withBook ? `<i>${esc(n.book)}</i>` : ''}</small><b>${esc(n.take || n.text)}</b>${n.take && n.text ? `<span>${esc(n.text)}</span>` : ''}</button>`;
function renderNotes() {
  const book = noteBook !== null && inBook(noteBook);
  if (book && !book.length) noteBook = null;
  const list = noteScreen === 'list';
  $('read').hidden = noteScreen !== 'read'; $('write').hidden = noteScreen !== 'write'; $('topicWrite').hidden = noteScreen !== 'topic';
  for (const b of $('noteKinds').children) b.setAttribute('aria-pressed', b.dataset.kind === noteKind);
  const other = noteKind !== 'read'; $('noteKinds').hidden = !list || noteBook !== null; $('topics').hidden = !list || !other;
  if (list && other) { $('shelf').hidden = $('book').hidden = true; return renderTopics(); }
  $('shelf').hidden = !list || noteBook !== null; $('book').hidden = !list || noteBook === null;
  if (!list) return;
  if (noteBook !== null) {
    $('bookTitle').textContent = bookTitle(book); $('bookSub').textContent = `${dayCount(book)} of notes, ${span(book)}`;
    let month = '';
    $('bookRows').innerHTML = book.map(n => { const m = n.day.slice(0, 7), head = m !== month ? `<h3>${monthTitle(m)}</h3>` : ''; month = m; return head + noteRow(n); }).join('');
    return;
  }
  const d = draft.get('note'), latest = notes()[0];
  $('unfinished').hidden = !d; if (d) $('unfinishedText').textContent = `${d.book ? `${tidy(d.book)}: ` : ''}${tidy(d.take || d.text).slice(0, 70)}`;
  $('nowReading').hidden = !latest?.book || !!$('noteFind').value.trim(); $('noteAdd').hidden = !!latest?.book;
  if (latest?.book) { // the last book written about
    const l = inBook(bookKey(latest)); $('nowTitle').textContent = bookTitle(l); $('nowSub').textContent = `${dayCount(l)}, ${span(l)}`;
    $('nowTake').textContent = latest.take || latest.text; $('nowAdd').textContent = latest.day === today ? 'Add another' : 'Add note';
  }
  const q = tidy($('noteFind').value).toLowerCase(), all = notes(), books = !q && noteMode === 'books';
  for (const b of $('noteMode').children) b.setAttribute('aria-pressed', b.dataset.mode === noteMode);
  $('noteMode').hidden = !!q; $('noteMonthBar').hidden = !!q || books;
  if (books) {
    const keys = [...new Set(all.map(bookKey))]; // most recently read first
    $('noteCount').textContent = keys.length ? '' : 'No notes yet. Tick your reading, or tap Add note.';
    $('noteRows').innerHTML = keys.map(k => { const l = inBook(k); return `<button class="ex" data-b="${esc(k)}"><span><b>${esc(bookTitle(l))}</b><small>${dayCount(l)}, ${span(l)}</small></span><em>›</em></button>`; }).join('');
    return;
  }
  const show = q ? all.filter(n => `${n.book} ${n.text} ${n.take}`.toLowerCase().includes(q)) : all.filter(n => n.day.startsWith(noteMonth));
  $('noteMonth').textContent = monthTitle(noteMonth);
  $('notePrev').disabled = noteMonth <= (all.at(-1)?.day || today).slice(0, 7); $('noteNext').disabled = noteMonth >= today.slice(0, 7);
  $('noteCount').textContent = q ? `${plural(show.length, 'note')} found in all books.` : show.length ? plural(show.length, 'note') + '.' : 'No notes this month.';
  $('noteRows').innerHTML = show.map(n => noteRow(n, true)).join('');
}
$('noteFind').oninput = renderNotes;
$('noteMode').onclick = e => { const b = e.target.closest('[data-mode]'); if (b) { noteMode = b.dataset.mode; renderNotes(); } };
$('notePrev').onclick = () => { noteMonth = monthsFrom(noteMonth, -1); renderNotes(); };
$('noteNext').onclick = () => { noteMonth = monthsFrom(noteMonth, 1); renderNotes(); };
$('noteRows').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.n) return openRead(b.dataset.n);
  openBook(b.dataset.b);
};
function openBook(key) { noteBook = key; $('bookEdit').open = false; $('bookName').value = bookName(inBook(key)); showScreen('list'); }
$('bookBack').onclick = () => { noteBook = null; renderNotes(); scrollTo(0, 0); };
$('bookRows').onclick = e => { const b = e.target.closest('[data-n]'); if (b) openRead(b.dataset.n); };
$('bookForm').onsubmit = e => {
  e.preventDefault(); const name = tidy($('bookName').value); if (!name) return;
  for (const n of inBook(noteBook)) Object.assign(state.notes[n.id], { book: name, at: Date.now() });
  noteBook = name.toLowerCase(); $('bookEdit').open = false; save(); render(); scrollTo(0, 0);
};
const showScreen = s => { noteScreen = s; document.body.classList.toggle('writing', s === 'write' || s === 'topic'); renderNotes(); scrollTo(0, 0); };
// Reading one day. Earlier and Later move through the same book.
function openRead(id) {
  reading = id; const n = state.notes[id], list = inBook(bookKey(n)), i = list.findIndex(x => x.id === id);
  $('readDay').textContent = fmt(n.day, { weekday: 'long', day: 'numeric', month: 'long' });
  $('readBack').textContent = `‹ ${noteBook !== null ? bookTitle(list) : 'Reading notes'}`;
  const points = n.text.split('\n').map(x => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  $('readText').innerHTML = points.length > 1 ? `<ul>${points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : esc(points[0] || 'Nothing written.');
  $('takeBox').hidden = !n.take; $('readTake').textContent = n.take;
  $('readPrev').disabled = i >= list.length - 1; $('readNext').disabled = i <= 0;
  $('readPrev').onclick = () => openRead(list[i + 1].id); $('readNext').onclick = () => openRead(list[i - 1].id);
  showScreen('read');
}
$('readBack').onclick = () => showScreen('list');
$('readEdit').onclick = () => openNote(reading);

// The page for writing a note. What is typed is kept until it is saved, even if the phone closes the app.
let writeFrom = null;
const draftKey = () => noteId ? `note-${noteId}` : 'note';
const typed = () => ({ day: $('noteDay').value, book: $('noteBook').value, text: $('noteText').value, take: $('noteTake').value });
function openNote(id, day = today, book) {
  noteId = id; writeFrom = { tab, y: scrollY, screen: noteScreen };
  const d = draft.get(draftKey()), n = d || (id ? state.notes[id] : { day, book: book ?? (notes()[0] ? bookName(inBook(bookKey(notes()[0]))) : ''), text: '', take: '' });
  $('noteHead').textContent = id ? 'Edit note' : 'What did you learn?';
  $('noteDay').value = isDay(n.day) ? n.day : day; $('noteDay').max = today;
  $('noteBook').value = n.book; $('noteText').value = n.text; $('noteTake').value = n.take;
  $('noteMsg').textContent = d ? 'Picked up where you left off.' : '';
  drawBooks(); drawDelete(); $('noteUndo').hidden = !noteId || !d;
  if (tab !== 'notes') { noteScreen = 'write'; showTab('notes'); }
  showScreen('write'); growNote(); $('noteHead').focus({ preventScroll: true });
}
const drawDelete = () => { $('noteDelete').hidden = !noteId && !draft.get('note'); resetTap($('noteDelete'), noteId ? 'Delete note' : 'Discard this note'); };
function drawBooks(asNew) { // pick a saved book, or type a new one
  const names = [...new Set(notes().map(bookKey).filter(Boolean))].map(k => bookName(inBook(k))), now = tidy($('noteBook').value).toLowerCase();
  const known = !asNew && names.some(b => b.toLowerCase() === now);
  $('bookPick').innerHTML = names.length ? names.map(b => `<button type="button" data-b="${esc(b)}" aria-pressed="${known && b.toLowerCase() === now}">${esc(b)}</button>`).join('') + `<button type="button" data-b="" aria-pressed="${!known}">+ New book</button>` : '';
  $('newBook').hidden = known;
}
$('bookPick').onclick = e => {
  const b = e.target.closest('[data-b]'); if (!b) return;
  $('noteBook').value = b.dataset.b; drawBooks(!b.dataset.b); if (!b.dataset.b) $('noteBook').focus(); keepNote();
};
const keepNote = () => {
  const v = typed(), old = noteId && state.notes[noteId];
  const worth = old ? ['day', 'book', 'text', 'take'].some(f => v[f] !== old[f]) : v.text.trim() || v.take.trim();
  draft.set(draftKey(), worth ? v : null); if (!noteId) $('noteDelete').hidden = !worth; $('noteUndo').hidden = !noteId || !worth;
};
$('noteUndo').onclick = () => { draft.set(draftKey()); leaveNote(false); };
// Boxes grow with the text. Newer browsers do this in CSS.
const growNote = () => { if (CSS.supports('field-sizing', 'content')) return; for (const x of [$('noteText'), $('noteTake')]) { const y = scrollY; x.style.height = 'auto'; x.style.height = `${x.scrollHeight + 4}px`; scrollTo(0, y); } };
$('write').oninput = () => { growNote(); keepNote(); };
function leaveNote(saved) {
  const from = writeFrom || { tab: 'notes', y: 0, screen: 'list' };
  document.activeElement?.blur();
  if (from.tab !== 'notes') { noteScreen = 'list'; document.body.classList.remove('writing'); showTab(from.tab); scrollTo(0, from.y); return; }
  if (saved && from.screen === 'read' && !state.notes[noteId]?.gone) openRead(noteId); else if (from.screen === 'read' && noteId && !state.notes[noteId]?.gone) openRead(noteId); else showScreen('list');
}
$('writeBack').onclick = () => leaveNote(false);
$('noteAdd').onclick = $('unfinished').onclick = () => { rollover(); openNote(null); };
$('nowAdd').onclick = () => { rollover(); openNote(null); };
$('nowOpen').onclick = () => openBook(bookKey(notes()[0]));
$('bookAdd').onclick = () => { rollover(); openNote(null, today, bookName(inBook(noteBook))); };
$('write').onsubmit = e => {
  e.preventDefault(); const v = typed(), say = m => { $('noteMsg').textContent = m; scrollTo({ top: 0, behavior: 'smooth' }); };
  if (!isDay(v.day) || v.day > today || v.day < '2020') return say('Pick today or an earlier day.');
  const text = v.text.trim(), take = v.take.trim(), list = inBook(tidy(v.book).toLowerCase()), book = tidy(v.book) && list.length ? bookName(list) : tidy(v.book);
  if (!text && !take) return say('Write what you learned or your takeaway first.');
  state.notes[noteId || newId('n')] = { day: v.day, book, text, take, gone: false, at: Date.now() };
  draft.set(draftKey()); noteMonth = v.day.slice(0, 7); save(); render(); leaveNote(true);
};
$('noteDelete').onclick = e => twoTap(e.currentTarget, noteId ? 'Tap again to delete' : 'Tap again to discard', () => {
  draft.set(draftKey());
  if (noteId) { state.notes[noteId] = { day: state.notes[noteId].day, book: '', text: '', take: '', gone: true, at: Date.now() }; save(); render(); }
  leaveNote(false);
});
// Called by toggle() when something is ticked. Waits for a milestone popup to close first.
function afterTick(day, id, celebrating) {
  const kind = isReading(id) ? 'read' : isCareer(id) ? 'career' : '';
  if (!kind || notes(kind).some(n => n.day === day)) return;
  const open = () => { if (!document.querySelector('dialog[open]:not(#sheet)') && state.log[day]?.includes(id)) { $('sheet').close(); if (kind === 'career') openTopic('career', null, day); else { noteKind = 'read'; openNote(null, day); } } };
  if (celebrating) $('party').addEventListener('close', open, { once: true }); else setTimeout(open, 450);
}
function renderJournal() { if (tab === 'gym') renderGym(); if (tab === 'notes') renderNotes(); }
