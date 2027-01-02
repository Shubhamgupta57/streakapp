// Exercise guide: pictures, steps and form tips. Uses helpers from app.js and journal.js.
// The common exercises come with the app (guide-core.js). The full list and its drawings
// load from RepDB's own repository, at a fixed version, and the service worker keeps them.
const GUIDE_URL = 'https://raw.githubusercontent.com/sergei-argutin/exercise-dataset/b4b592f/';
const GROUPS = { chest: 'Chest', back: 'Back', shoulders: 'Shoulders', upper_arms: 'Arms', lower_arms: 'Arms', upper_legs: 'Legs', lower_legs: 'Legs', core: 'Core', full_body: 'Full body' };
const MUSCLES = { anterior_deltoid: 'front shoulders', lateral_deltoid: 'side shoulders', posterior_deltoid: 'rear shoulders', biceps_brachii: 'biceps', triceps_brachii: 'triceps', brachialis: 'upper arms',
  brachioradialis: 'forearms', forearm_extensors: 'forearms', forearm_flexors: 'forearms', erector_spinae: 'lower back', quadratus_lumborum: 'lower back', gastrocnemius: 'calves', soleus: 'calves', gluteus_maximus: 'glutes', gluteus_medius: 'glutes',
  infraspinatus_teres_minor: 'rotator cuff', supraspinatus: 'rotator cuff', latissimus_dorsi: 'lats', pectoralis_major: 'chest', quadriceps: 'quads', rectus_abdominis: 'abs', transverse_abdominis: 'deep abs', obliques: 'side abs',
  rhomboids: 'upper back', trapezius: 'traps', serratus_anterior: 'ribs', tibialis_anterior: 'shins', abductors: 'outer hips', adductors: 'inner thighs', hip_flexors: 'hip flexors' };
const muscles = list => [...new Set((list || []).map(m => MUSCLES[m] || m.replace(/_/g, ' ')))];
const capital = s => s && s[0].toUpperCase() + s.slice(1);
let guideAll = GUIDE_CORE, guideState = 'idle', howId = null, howEx = null, pickFor = null, gymScreen = 'main', gymBack = [], guideShown = 30;
const guideById = id => GUIDE_CORE.find(e => e.id === id) || guideAll.find(e => e.id === id);
const guideTitle = e => e.alias || e.name_en;

async function loadGuide() { // the full list, once per visit
  if (guideState === 'loading' || guideState === 'ready') return;
  guideState = 'loading';
  try {
    const r = await fetch(`${GUIDE_URL}exercises.json`, { signal: AbortSignal.timeout?.(30000) }); if (!r.ok) throw new Error(r.status);
    const str = v => typeof v === 'string' ? v : '', strs = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
    const rest = (await r.json()).exercises.filter(e => /^[a-z0-9-]+$/.test(e?.id) && e.name_en && !GUIDE_CORE.some(c => c.id === e.id)).map(e => ({
      id: e.id, name_en: str(e.name_en), body_part: str(e.body_part), equipment: str(e.equipment), category: str(e.category), difficulty: str(e.difficulty), still: !e.images?.flat?.start,
      primary_muscles: strs(e.primary_muscles), secondary_muscles: strs(e.secondary_muscles), instructions_en: strs(e.instructions_en), tips_en: strs(e.tips_en) }));
    guideAll = [...GUIDE_CORE, ...rest]; guideState = 'ready';
  } catch { guideState = 'failed'; }
  if (tab === 'gym') { if (gymScreen === 'guide') renderGuide(); else if (gymScreen === 'main') renderGym(); }
}
addEventListener('online', () => { if (guideState !== 'failed') return; guideState = 'idle'; if (tab === 'gym' && gymScreen === 'guide') { loadGuide(); renderGuide(); } }); // one automatic try, then again when internet is back
// Which guide entry belongs to one of your exercises: your own pick first, then a close match on the name.
const matched = new Map();
function guideFor(x) {
  const ex = state.exercises[x]; if (!ex || ex.g === 'none') return null;
  if (ex.g) return guideById(ex.g) || null;
  const key = `${guideAll.length}:${ex.name}`;
  if (!matched.has(key)) {
    let best = null, top = 0.86; // strict, because a wrong picture is worse than none
    for (const e of guideAll) for (const n of [e.alias, e.name_en]) { const s = n ? likeness(ex.name, n) : 0; if (s > top) { top = s; best = e; } }
    matched.set(key, best);
  }
  return matched.get(key);
}
const guideImg = (e, pose, alt = '') => `<img src="${e.saved ? 'guide/' : `${GUIDE_URL}images/flat/`}${e.id}-${e.still ? 'main' : pose}.webp" alt="${esc(alt)}"${e.saved ? '' : ' crossorigin="anonymous"'} loading="lazy" width="512" height="512">`;
const noPic = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7v10M4 9.500v5M17 7v10M20 9.500v5M7 12h10"/></svg>';
const picButton = x => { const e = guideFor(x); return `<button class="pic" data-how="${x}" aria-label="${e ? 'How to do' : 'Choose a picture for'} ${esc(exName(x))}">${e ? guideImg(e, 'peak') : noPic}</button>`; };
const groupOf = x => { const e = guideFor(x); return e ? GROUPS[e.body_part] || 'Other' : 'Other'; };
// A picture that can't load turns into the plain dumbbell.
document.addEventListener('error', e => { if (e.target.matches?.('.pic img')) e.target.outerHTML = noPic; else if (e.target.matches?.('#howPic img')) $('howPic').classList.add('failed'); }, true);

function gymTo(screen, push = true) {
  if (push) gymBack.push({ screen: gymScreen, y: scrollY, howId, howEx, pickFor });
  gymScreen = screen;
  for (const s of ['main', 'how', 'guide']) $(`gym-${s}`).hidden = s !== screen;
  scrollTo(0, 0);
}
function gymReturn() {
  const b = gymBack.pop() || { screen: 'main', y: 0 }; ({ howId, howEx, pickFor } = b);
  gymTo(b.screen, false); if (b.screen === 'main') renderGym(); if (b.screen === 'guide') renderGuide(); if (b.screen === 'how') renderHow(); scrollTo(0, b.y);
}
const gymHome = () => { gymBack = []; pickFor = null; gymTo('main', false); };
$('howBack').onclick = $('guideBack').onclick = gymReturn;

// ---- One exercise ----
function openHow(id, ex = null) { gymTo('how'); howId = id; howEx = ex; renderHow(); }
function renderHow() {
  const e = guideById(howId);
  $('howTitle').textContent = howEx ? exName(howEx) : guideTitle(e);
  $('howPic').className = e.still ? 'still' : ''; $('howPic').innerHTML = guideImg(e, 'start', `${guideTitle(e)}, first position`) + (e.still ? '' : guideImg(e, 'peak', `${guideTitle(e)}, second position`));
  $('howPause').hidden = !!e.still; $('howPause').textContent = 'Pause';
  const main = muscles(e.primary_muscles), also = muscles(e.secondary_muscles).filter(m => !main.includes(m));
  $('howMuscles').innerHTML = `<b>Works</b> ${esc(main.join(', '))}${also.length ? `<br><b>Also</b> ${esc(also.join(', '))}` : ''}`;
  $('howSteps').innerHTML = e.instructions_en.filter(s => !/^repeat\W*$/i.test(s)).map(s => `<li>${esc(s)}</li>`).join('');
  $('howTips').innerHTML = (e.tips_en || []).map(s => `<li>${esc(s)}</li>`).join(''); $('howTipsHead').hidden = !e.tips_en?.length;
  $('howMine').hidden = !howEx; $('howAdd').hidden = !!howEx;
  if (!howEx) $('howPlans').innerHTML = plans().map(p => { const has = p.list.some(x => guideFor(x)?.id === e.id), full = p.list.length >= LIMITS.perPlan;
    return `<button data-p="${p.id}"${has || full ? ' disabled' : ''}>${has ? '✓ ' : '+ '}${esc(p.name)}</button>`; }).join('');
}
$('howPause').onclick = () => { const on = $('howPic').classList.toggle('paused'); $('howPause').textContent = on ? 'Play' : 'Pause'; };
$('howLog').onclick = () => { const x = howEx; gymReturn(); openLift({ ex: x, day: gymDay, free: gymScreen === 'guide' }); };
$('howChange').onclick = () => { const x = howEx; openGuide(x); };
$('howPlans').onclick = e => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const p = state.plans[b.dataset.p], g = guideById(howId), now = Date.now();
  // Reuse your own exercise if you already have this one, so its history stays together.
  let x = Object.keys(state.exercises).find(k => guideFor(k)?.id === g.id);
  if (!x) { x = exerciseFor(guideTitle(g).slice(0, LIMITS.exercise)); Object.assign(state.exercises[x], { g: g.id, at: now }); }
  if (!p.list.includes(x)) { p.list.push(x); p.at = now; }
  save(); render(); renderHow();
};

// ---- Search ----
const guideRow = (e, note = '') => `<button class="ex guide" data-g="${e.id}"><span class="pic">${guideImg(e, 'peak')}</span><span><b>${esc(guideTitle(e))}</b><small>${esc([GROUPS[e.body_part], note || capital(muscles(e.primary_muscles).join(', '))].filter(Boolean).join('. '))}</small></span><em>›</em></button>`;
function openGuide(forEx = null) { gymTo('guide'); pickFor = forEx; guideShown = 30; $('guideFind').value = forEx ? exName(forEx) : ''; loadGuide(); renderGuide(); }
function searchGuide(text) {
  const words = tidy(text).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean).map(w => w.length > 3 ? w.replace(/s$/, '') : w);
  if (!words.length) return guideAll;
  const hay = e => `${e.alias || ''} ${e.name_en} ${GROUPS[e.body_part] || ''} ${(e.equipment || 'bodyweight').replace(/_/g, ' ')} ${[...muscles(e.primary_muscles)].join(' ')} ${(e.primary_muscles || []).join(' ')}`.toLowerCase().replace(/-/g, ' ');
  const score = e => Math.max(likeness(text, e.name_en), e.alias ? likeness(text, e.alias) : 0);
  const hit = guideAll.filter(e => { const h = hay(e); return words.every(w => h.includes(w)); });
  // Nothing has every word: fall back to names that look alike, for typos and half-remembered names.
  return (hit.length ? hit : guideAll.filter(e => score(e) > 0.45)).map(e => [score(e), e]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
}
function renderGuide() {
  const q = tidy($('guideFind').value), byBody = !q && !pickFor; // the body, unless you search or choose a picture
  for (const id of ['guideState', 'guideRows', 'guideMore']) $(id).hidden = byBody; $('byMuscle').hidden = !byBody;
  const list = byBody ? [] : searchGuide(q);
  $('guideTitle').textContent = pickFor ? 'Choose a picture' : 'Exercise guide';
  $('guideSub').textContent = pickFor ? `For ${exName(pickFor)}. Tap the one that matches.` : '';
  $('guideNone').hidden = !pickFor;
  $('guideState').textContent = guideState === 'loading' ? 'Loading the full list…' : guideState === 'failed' ? `Can’t load the full list right now. Showing the ${GUIDE_CORE.length} saved on your phone.` : !list.length ? 'Nothing found. Try another name, or a muscle such as “biceps”.' : q ? plural(list.length, 'exercise') : `${list.length} exercises`;
  $('guideRetry').hidden = byBody || guideState !== 'failed';
  $('guideRows').innerHTML = list.slice(0, guideShown).map(e => guideRow(e)).join('');
  $('guideMore').hidden = list.length <= guideShown;
  if (byBody) renderBody();
}
$('openGuide').onclick = () => openGuide();
$('guideFind').oninput = () => { guideShown = 30; renderGuide(); };
$('guideForm').onsubmit = e => { e.preventDefault(); $('guideFind').blur(); };
$('guideMore').onclick = () => { guideShown += 30; renderGuide(); };
$('guideRetry').onclick = () => { loadGuide(); renderGuide(); };
function setPicture(g) { Object.assign(state.exercises[pickFor], { g, at: Date.now() }); save(); render(); }
$('guideNone').onclick = () => { setPicture('none'); gymHome(); renderGym(); };
$('guideRows').onclick = e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  if (!pickFor) return openHow(b.dataset.g);
  const x = pickFor; setPicture(b.dataset.g); gymHome(); openHow(b.dataset.g, x);
};
