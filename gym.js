// Gym log and reading notes: the data rules, with no DOM, so they can be tested.
// Everything is kept by id with an `at` time, and the newest version of each item wins.
//   plans:     { id: { name, order, list: [exerciseId], gone, at } }
//   exercises: { id: { name, at } }
//   lifts:     { 'day_exerciseId': { day, ex, plan, sets: [[kg, reps]], at } }   no sets = deleted
//   notes:     { id: { day, kind, book, text, take, link, gone, at } }   kind: career, comm, or none for reading; book holds the topic
//              by: 'claude' marks notes the connector added
//   reviews:   { monday: { plan, at } }
//   marks:     { id: { day, h, at } }   activities the connector marked as done
const JOURNAL = ['plans', 'exercises', 'lifts', 'notes', 'reviews', 'marks'];
const LIMITS = { planName: 20, exercise: 40, book: 120, text: 5000, take: 1000, sets: 20, kg: 999, reps: 999, plans: 7, perPlan: 15 };
const STARTERS = [
  ['upa', 'Upper A', ['Incline dumbbell press', 'Lat pulldown', 'Shoulder press']],
  ['loa', 'Lower A', ['Squat', 'Romanian deadlift', 'Leg extension']],
  ['upb', 'Upper B', ['Bench press', 'Seated cable row', 'Lateral raise']],
  ['lob', 'Lower B', ['Leg press', 'Leg curl', 'Calf raise']],
];
// The split grew once. This adds the new exercises to days saved before that, a single time per day
// (marked by `v`), and never takes anything away. `at` moves by one so real edits elsewhere still win.
const ADDED = { exdec: 'Decline dumbbell press', exche: 'Chest press', exbic: 'Biceps curl', extri: 'Triceps pushdown', excru: 'Cable crunch', exleg: 'Lying leg raise' };
const GROWN = {
  upa: ['upa1', 'exdec', 'exche', 'upa2', 'upb2', 'upa3', 'exbic', 'extri'],
  loa: ['loa1', 'loa2', 'loa3', 'lob2', 'lob3', 'excru', 'exleg'],
  upb: ['upb1', 'exche', 'upa2', 'upb2', 'upb3', 'exbic', 'extri'],
  lob: ['lob1', 'loa3', 'lob2', 'lob3', 'excru', 'exleg'],
};
function growPlans(j) {
  const names = { ...ADDED, ...Object.fromEntries(Object.entries(starterJournal().exercises).map(([id, x]) => [id, x.name])) };
  for (const [id, want] of Object.entries(GROWN)) {
    const p = j.plans[id]; if (!p || p.v || p.gone) continue;
    const ids = want.map(x => {
      if (j.exercises[x]) return x;
      const same = Object.keys(j.exercises).find(k => j.exercises[k].name.toLowerCase() === names[x].toLowerCase());
      if (!same) j.exercises[x] = { name: names[x], at: 0 };
      return same || x;
    });
    const untouched = p.list.join() === STARTERS.find(s => s[0] === id)[2].map((_, n) => `${id}${n + 1}`).join();
    p.list = [...new Set(untouched ? ids : [...p.list, ...ids])].slice(0, LIMITS.perPlan); p.v = 1; p.at++;
  }
  return j;
}
function starterJournal() {
  const j = { plans: {}, exercises: {}, lifts: {}, notes: {}, reviews: {}, marks: {} };
  STARTERS.forEach(([id, name, list], i) => {
    j.plans[id] = { name, order: i + 1, list: list.map((_, n) => `${id}${n + 1}`), gone: false, at: 0 };
    list.forEach((n, k) => { j.exercises[`${id}${k + 1}`] = { name: n, at: 0 }; });
  });
  return j;
}
// Only ordinary web addresses, so a saved link can never run code.
function cleanLink(s) { try { const u = new URL(s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && u.href.length <= 1000 ? u.href : ''; } catch { return ''; } }
const validSet = s => Array.isArray(s) && Number.isFinite(s[0]) && s[0] >= 0 && s[0] <= LIMITS.kg && Number.isInteger(s[1]) && s[1] >= 1 && s[1] <= LIMITS.reps;
// Copies only well-formed items out of saved or downloaded data.
function cleanJournal(raw, isDay) {
  const out = { plans: {}, exercises: {}, lifts: {}, notes: {}, reviews: {}, marks: {} };
  const ok = id => /^[a-z][a-z0-9]{0,30}$/.test(id), at = x => Number.isFinite(x.at) ? x.at : 0;
  const str = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
  const each = (k, f) => { for (const [id, x] of Object.entries(raw[k] || {})) if (x && typeof x === 'object') f(id, x); };
  each('exercises', (id, x) => { const name = str(x.name, LIMITS.exercise).trim(); if (ok(id) && name) out.exercises[id] = { name, ...(/^[a-z0-9-]{1,60}$/.test(x.g) && { g: x.g }), at: at(x) }; });
  each('plans', (id, x) => { const name = str(x.name, LIMITS.planName).trim();
    if (ok(id) && name) out.plans[id] = { name, order: +x.order || 0, list: Array.isArray(x.list) ? [...new Set(x.list)].filter(e => typeof e === 'string' && ok(e)).slice(0, LIMITS.perPlan) : [], gone: !!x.gone, v: x.v ? 1 : 0, at: at(x) }; });
  each('lifts', (_, x) => { if (isDay(x.day) && ok(String(x.ex)) && Array.isArray(x.sets))
    out.lifts[`${x.day}_${x.ex}`] = { day: x.day, ex: x.ex, plan: ok(String(x.plan)) ? x.plan : '', sets: x.sets.filter(validSet).slice(0, LIMITS.sets).map(s => [s[0], s[1]]), at: at(x) }; });
  each('notes', (id, x) => { if (ok(id) && isDay(x.day)) out.notes[id] = { day: x.day, book: str(x.book, LIMITS.book), text: str(x.text, LIMITS.text), take: str(x.take, x.kind === 'comm' ? LIMITS.text : LIMITS.take), ...(['career', 'comm'].includes(x.kind) && { kind: x.kind, link: cleanLink(x.link) }), ...(x.by === 'claude' && { by: 'claude' }), gone: !!x.gone, at: at(x) }; });
  each('reviews', (id, x) => { if (isDay(id)) out.reviews[id] = { plan: str(x.plan, 300), at: at(x) }; });
  each('marks', (id, x) => { if (ok(id) && isDay(x.day) && ok(String(x.h))) out.marks[id] = { day: x.day, h: x.h, at: at(x) }; });
  if (!Object.keys(out.plans).length) Object.assign(out, { plans: starterJournal().plans, exercises: { ...starterJournal().exercises, ...out.exercises } });
  return growPlans(out);
}
function mergeJournal(a, b) {
  const out = {};
  for (const k of JOURNAL) {
    out[k] = {};
    const x = a[k] || {}, y = b[k] || {};
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const p = x[id], q = y[id];
      // On a tie, pick the same side whichever way round they come.
      out[k][id] = !q ? p : !p ? q : p.at !== q.at ? (p.at > q.at ? p : q) : JSON.stringify(p) >= JSON.stringify(q) ? p : q;
    }
  }
  return out;
}

const topSet = sets => sets.reduce((a, b) => b[0] > a[0] || (b[0] === a[0] && b[1] > a[1]) ? b : a);
const kgText = kg => kg ? `${kg} kg` : 'Bodyweight';
function setsText(sets) { // 20 kg × 10 (2 sets), 22.5 kg × 8
  const runs = [];
  for (const [kg, reps] of sets) { const l = runs.at(-1); if (l && l.kg === kg && l.reps === reps) l.n++; else runs.push({ kg, reps, n: 1 }); }
  return runs.map(r => `${kgText(r.kg)} × ${r.reps}${r.n > 1 ? ` (${r.n} sets)` : ''}`).join(', ');
}
function changeText(now, before) { // heaviest set against last time's heaviest set
  const a = topSet(now), b = topSet(before), kg = Math.round((a[0] - b[0]) * 100) / 100, reps = a[1] - b[1];
  const sign = n => n > 0 ? `+${n}` : `−${-n}`;
  return kg ? { text: `${sign(kg)} kg`, up: kg > 0 } : reps ? { text: `${sign(reps)} rep${Math.abs(reps) === 1 ? '' : 's'}`, up: reps > 0 } : { text: 'Same', up: false };
}

// ---- Turning speech or typing into an exercise and its sets ----
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
function wordsToNumbers(text) {
  const one = ONES.join('|'), ten = Object.keys(TENS).join('|'), small = `(?:(?:${ten})(?:[ -](?:${ONES.slice(1, 10).join('|')}))?|${one})`;
  const val = s => s.split(/[ -]/).reduce((n, w) => n + (TENS[w] ?? ONES.indexOf(w)), 0);
  return text
    .replace(new RegExp(`\\b(?:(one|two|three|four|five|a) )?hundred(?: and)?(?: (${small}))?\\b`, 'g'), (_, h, r) => 100 * (h && h !== 'a' ? ONES.indexOf(h) : 1) + (r ? val(r) : 0))
    .replace(new RegExp(`\\b${small}\\b`, 'g'), val)
    .replace(/(\d+) point (\d+)/g, '$1.$2').replace(/(\d+) and (?:a )?half/g, '$1.5');
}
function parseLift(input, known = []) { // known: [{ id, name }]
  let s = ` ${input.toLowerCase()} `.replace(/[“”"']/g, '').replace(/[×*]/g, ' x ').replace(/(\d),(\d)(?=\s*(?:kg|kilo))/g, '$1.$2');
  s = wordsToNumbers(s)
    .replace(/(\d)\s*(?:kilograms?|kilos?|kgs?|k\.?g\.?)(?![a-z])/g, '$1 kg ').replace(/(\d)\s*(?:pounds?|lbs?)(?![a-z])/g, '$1 lb ')
    .replace(/body ?weight/g, ' 0 kg ').replace(/\b(?:repetitions?|reps?|times)\b/g, ' reps ')
    .replace(/(\d)\s*(?:x|by|into)\s*(?=\d)/g, '$1 x ').replace(/(\d)reps/g, '$1 reps').replace(/(\d)\s*sets?\b/g, '$1 sets ')
    .replace(/\b(?:first|second|third|fourth|fifth|last|next) set\b/g, ' , ').replace(/(?<!\d )\bset (?:number )?\d+\b(?!\s*(?:kg|lb|reps|x|\.))/g, ' , ')
    .replace(/(\d+(?:\.\d+)?) lb/g, (_, n) => `${Math.round(n * 4.5359) / 10} kg`).replace(/\s+/g, ' ');
  const at = s.search(/\d/), heard = (at < 0 ? s : s.slice(0, at)).replace(/[,.:;-]+/g, ' ')
    .replace(/^\s*(?:(?:today|i|ive|have|just|did|done|do|add|log|so|uh|um|and) )+/g, ' ').replace(/(?: (?:at|with|for|of|did|i|is|was|a|set|sets|weight|using|used|,))+\s*$/g, '').replace(/\s+/g, ' ').trim();
  const N = '(\\d+(?:\\.\\d+)?)', R = '(\\d+)', e = '(?![\\d.])';
  let t = at < 0 ? '' : s.slice(at)
    .replace(new RegExp(`${R} x ${R}${e}(?: reps)? (?:at|with|@|of) ${N}(?: kg)?`, 'g'), '$1 sets $2 reps $3 kg')
    .replace(new RegExp(`${R} sets (?:of |x )?${R}${e}(?! kg)(?: reps)?`, 'g'), '$1 sets $2 reps')
    .replace(new RegExp(`${N}(?: kg)? (?:x|for) ${R}${e}(?: reps)? (?:x|for) ${R}${e}(?: sets)?`, 'g'), '$1 kg $2 reps $3 sets')
    .replace(new RegExp(`(?<!sets )${N}(?: kg)? (?:x|for) ${R}${e}(?! sets)(?: reps)?`, 'g'), '$1 kg $2 reps');
  const groups = []; let g = {}, hasKg = false;
  for (const [, n, unit] of t.matchAll(/(\d+(?:\.\d+)?)(?: (kg|reps|sets))?/g)) {
    const k = unit || (hasKg ? 'reps' : 'kg');
    if (k in g) { groups.push(g); g = {}; }
    g[k] = +n; if (k === 'kg') hasKg = true;
  }
  if (Object.keys(g).length) groups.push(g);
  const sets = [];
  groups.forEach((x, i) => {
    if (!('kg' in x) && !('reps' in x) && groups.length > 1) return;
    const find = k => x[k] ?? groups.slice(0, i).findLast(o => k in o)?.[k] ?? groups.slice(i).find(o => k in o)?.[k] ?? null;
    const kg = find('kg'), reps = find('reps');
    for (let n = 0; n < Math.min(x.sets || 1, LIMITS.sets) && sets.length < LIMITS.sets; n++) sets.push([kg, reps === null ? null : Math.round(reps)]);
  });
  const best = known.map(k => ({ ...k, score: likeness(heard, k.name) })).sort((a, b) => b.score - a.score)[0];
  const name = heard ? heard[0].toUpperCase() + heard.slice(1, LIMITS.exercise) : '';
  return { name, sets, match: best && best.score >= 0.72 ? best.id : null };
}
function likeness(a, b) { // 0 to 1, forgiving of small spelling and hearing slips
  const pairs = s => { const w = s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(\w+?)(?:ed|es|s|d)\b/g, '$1').split(/\s+/).filter(Boolean);
    return w.flatMap(x => { const p = ` ${x} `; return Array.from({ length: p.length - 1 }, (_, i) => p.slice(i, i + 2)); }); };
  const x = pairs(a), y = pairs(b), total = x.length + y.length; let hit = 0;
  for (const p of x) { const i = y.indexOf(p); if (i >= 0) { hit++; y.splice(i, 1); } }
  return total ? 2 * hit / total : 0;
}
if (typeof module !== 'undefined') module.exports = { cleanLink, starterJournal, growPlans, cleanJournal, mergeJournal, parseLift, setsText, changeText, topSet, likeness };
