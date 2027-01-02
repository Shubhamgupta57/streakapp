// Gym page, by muscle: tap a muscle on the body to see the exercises that train it.
// Uses BODY_MAP (body-map.js) and the exercise guide (guide.js).
const PARTS = { // name, and the guide's muscles that belong to it
  chest: ['Chest', 'pectoralis_major'], shoulders: ['Shoulders', 'anterior_deltoid', 'lateral_deltoid', 'posterior_deltoid', 'infraspinatus_teres_minor', 'supraspinatus'],
  biceps: ['Biceps', 'biceps_brachii', 'brachialis'], triceps: ['Triceps', 'triceps_brachii'], forearms: ['Forearms', 'brachioradialis', 'forearm_extensors', 'forearm_flexors'],
  abs: ['Abs', 'rectus_abdominis', 'transverse_abdominis', 'obliques', 'serratus_anterior', 'hip_flexors'], quads: ['Quads', 'quadriceps'], inner: ['Inner thighs', 'adductors'],
  calves: ['Calves', 'gastrocnemius', 'soleus', 'tibialis_anterior'], upperback: ['Upper back', 'trapezius', 'rhomboids'], lats: ['Lats', 'latissimus_dorsi'],
  lowerback: ['Lower back', 'erector_spinae', 'quadratus_lumborum'], glutes: ['Glutes', 'gluteus_maximus', 'gluteus_medius', 'abductors'], hams: ['Hamstrings', 'hamstrings'] };
const SIDES = { front: ['chest', 'shoulders', 'biceps', 'forearms', 'abs', 'quads', 'inner', 'calves'], back: ['shoulders', 'upperback', 'lats', 'triceps', 'lowerback', 'forearms', 'glutes', 'hams', 'calves'] };
const GYM_KIT = /barbell|dumbbell|cable|machine|ez_bar|leg_|hack_squat|pec_deck|flat_bench|pull_up_bar/;
let gymView = 'muscle', bodySide = 'front', part = null, partShown = 10, partAlso = false;
try { if (localStorage.getItem('ember-gym-view') === 'day') gymView = 'day'; } catch {}

const partsOf = list => Object.keys(PARTS).filter(p => (list || []).some(m => PARTS[p].includes(m)));
const trains = (e, p) => (e?.primary_muscles || []).some(m => PARTS[p].includes(m)), helps = (e, p) => !trains(e, p) && (e?.secondary_muscles || []).some(m => PARTS[p].includes(m));
// Your own exercises: in the split, or logged at least once.
const myExercises = () => [...new Set([...plans().flatMap(p => p.list), ...lifts().map(l => l.ex)])].filter(x => state.exercises[x]);
const ownFor = id => myExercises().find(x => guideFor(x)?.id === id) || Object.keys(state.exercises).find(x => guideFor(x)?.id === id);

function renderBody() {
  for (const b of $('gymView').children) b.setAttribute('aria-pressed', b.dataset.v === gymView);
  $('byMuscle').hidden = gymView !== 'muscle'; $('byDay').hidden = gymView !== 'day';
  if (gymView !== 'muscle') return;
  if (guideState === 'idle') loadGuide();
  // Sets for each muscle in the last 7 days, and the last day it was trained.
  const from = addDays(today, -6), sets = {}, last = {};
  for (const l of lifts()) for (const p of partsOf(guideFor(l.ex)?.primary_muscles)) { last[p] = l.day; if (l.day >= from) sets[p] = (sets[p] || 0) + l.sets.length; }
  const map = BODY_MAP[bodySide], tag = p => `data-m="${p}" class="${p === part ? 'on' : sets[p] ? 'did' : ''}"`, draw = list => list.map(d => `<path d="${d}"/>`).join('');
  const tappable = Object.keys(map).filter(Boolean);
  // The first layer is invisible and wider than the muscle, so small ones are easy to hit.
  $('bodyPic').innerHTML = `<svg viewBox="${bodySide === 'front' ? 46 : 766} 88 636 1262" aria-hidden="true"><g class="rest">${draw(map[''])}</g>${tappable.map(p => `<g class="hit" data-m="${p}">${draw(map[p])}</g>`).join('')}${tappable.map(p => `<g ${tag(p)}>${draw(map[p])}</g>`).join('')}</svg>`;
  for (const b of $('bodySides').children) b.setAttribute('aria-pressed', b.dataset.s === bodySide);
  $('bodyNames').innerHTML = SIDES[bodySide].map(p => `<button ${tag(p)} aria-pressed="${p === part}">${PARTS[p][0]}${sets[p] ? `<small>${plural(sets[p], 'set')}</small>` : ''}</button>`).join('');
  $('bodyKey').textContent = !part ? 'Tap a muscle to see its exercises. Green ones were trained in the last 7 days.' : '';
  $('partBox').hidden = !part; if (!part) return;

  const name = PARTS[part][0], mine = myExercises().filter(x => trains(guideFor(x), part));
  $('partTitle').textContent = name;
  $('partSub').textContent = last[part] ? `Last trained ${last[part] === today ? 'today' : last[part] === addDays(today, -1) ? 'yesterday' : fmt(last[part])}.${sets[part] ? ` ${plural(sets[part], 'set')} in the last 7 days.` : ''}` : 'Not trained yet in your record.';
  $('partMineHead').hidden = !mine.length;
  $('partMine').innerHTML = mine.map(x => exerciseRow(x)).join('');
  const have = new Set(mine.map(x => guideFor(x).id)), fit = e => (e.saved ? 4 : 0) + (GYM_KIT.test(e.equipment) ? 2 : e.equipment ? 0 : 1) - e.primary_muscles.length * .1;
  const pool = guideAll.filter(e => !have.has(e.id) && e.primary_muscles && (!e.category || /strength|olympic/.test(e.category)));
  const more = f => pool.filter(f).map(e => [fit(e), e]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
  const main = more(e => trains(e, part)), also = more(e => helps(e, part)), list = partAlso ? [...main, ...also] : main;
  $('partMoreHead').hidden = !list.length; $('partMoreHead').textContent = mine.length ? `More for ${name.toLowerCase()}` : `Exercises for ${name.toLowerCase()}`;
  $('partMore').innerHTML = list.slice(0, partShown).map(e => guideRow(e, trains(e, part) ? '' : `Also works ${name.toLowerCase()}`)).join('');
  $('partNext').hidden = list.length <= partShown && (partAlso || !also.length);
  $('partNext').textContent = list.length > partShown ? `Show more (${list.length - partShown} left)` : `Show ${also.length} more that also work ${name.toLowerCase()}`;
  $('partState').textContent = guideState === 'loading' ? 'Loading more exercises…' : guideState === 'failed' ? 'Can’t load the full list right now, so these are the ones saved on your phone.' : '';
}
function pickPart(p) {
  part = part === p ? null : p; partShown = 10; partAlso = false; renderBody();
  if (part) $('partTitle').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
}
$('gymView').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; gymView = b.dataset.v; try { localStorage.setItem('ember-gym-view', gymView); } catch {} renderGym(); };
$('bodySides').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { bodySide = b.dataset.s; if (part && !BODY_MAP[bodySide][part]) part = null; renderBody(); } };
$('bodyPic').onclick = $('bodyNames').onclick = e => { const b = e.target.closest('[data-m]'); if (b) pickPart(b.dataset.m); };
$('partMine').onclick = e => $('exercises').onclick(e);
$('partMore').onclick = e => { const b = e.target.closest('[data-g]'); if (b) openHow(b.dataset.g); };
$('partNext').onclick = () => { const left = guideAll.length && $('partNext').textContent.startsWith('Show more'); if (!left) partAlso = true; partShown += 10; renderBody(); };
$('bodyTop').onclick = () => $('gymView').scrollIntoView({ behavior: 'smooth' });
// Log straight from the guide. The exercise joins your record when you save the first set.
$('howStart').onclick = () => { const g = guideById(howId), x = ownFor(g.id); rollover(); gymReturn(); x ? openLift({ ex: x, day: gymDay }) : openLift({ ex: null, day: gymDay, name: guideTitle(g).slice(0, LIMITS.exercise), g: g.id }); };
