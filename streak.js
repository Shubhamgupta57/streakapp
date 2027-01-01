// Streak rules. No DOM in here, so the rules can be tested on their own.
// Activities are part of the saved state, so they can be edited in the app:
// { id: { name, order, from, until, targets: { day: daysPerWeek }, at } }
// `from` and `until` are the first and last day it counts ('' = still going).
// Targets are dated, so changing one never rewrites days already lived.
const starter = (name, order, n) => ({ name, order, from: '2020-01-01', until: '', targets: { '2020-01-01': n }, at: 0 });
const STARTER_HABITS = {
  gym: starter('Hit the gym', 1, 4),
  read: starter('Read a book', 2, 6),
  comm: starter('Practise communication', 3, 7),
  learn: starter('Learn something for my career', 4, 7),
};
const MAX_NAME = 40, MAX_HABITS = 10;
function targetOn(h, d) {
  const days = Object.keys(h.targets).sort();
  return h.targets[days.filter(k => k <= d).at(-1) || days[0]];
}
// The activities that count on a day, in order, with that day's target.
function habitsOn(state, d) {
  return Object.entries(state.habits || STARTER_HABITS)
    .filter(([, h]) => h.from <= d && (!h.until || d <= h.until))
    .map(([id, h]) => ({ id, name: h.name, order: h.order, perWeek: targetOn(h, d) }))
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}
// The activity a saved item belongs to, even if the starting one was replaced by one with a similar name.
const HABIT_WORDS = { gym: /\b(gym|workout|weights)\b/i, read: /\bread/i, comm: /\b(communicat|english|speaking)/i, learn: /\b(learn|career|study|course)/i };
function habitOf(state, day, id) { const all = habitsOn(state, day); return all.find(h => h.id === id) || all.find(h => HABIT_WORDS[id]?.test(h.name)); }
// Badges get hotter as the streak grows: red, orange, yellow, white, then blue.
// [days, name, flame colour, core colour, number colour]
const MILESTONES = [
  [3, 'Spark', '#8f1d14', '#3d0b07', '#fff'], [7, 'Candle', '#c9281c', '#5a0f09', '#fff'],
  [14, 'Lantern', '#ee4b1f', '#7a1d08', '#fff'], [21, 'Torch', '#ff7a1f', '#8a3205', '#fff'],
  [30, 'Campfire', '#ffa31f', '#b3260f', '#fff'], [50, 'Bonfire', '#ffc72c', '#e0261d', '#fff'],
  [75, 'Furnace', '#ffe169', '#ff8a1f', '#000'], [100, 'Beacon', '#fff0b3', '#ffc72c', '#000'],
  [150, 'Wildfire', '#ffffff', '#ffe169', '#000'], [200, 'Volcano', '#cfe4ff', '#e0261d', '#fff'],
  [300, 'Comet', '#8fc0ff', '#ffffff', '#000'], [365, 'Sun', '#3f86ff', '#ffc72c', '#000'],
].map(([days, name, flame, core, text]) => ({ days, name, flame, core, text }));
const RESTORES_PER_MONTH = 5;
const RESTORE_WINDOW_DAYS = 7;

// Dates are local 'YYYY-MM-DD' strings. Noon avoids daylight-saving edges.
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const toKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return toKey(d); };
const mondayOf = s => addDays(s, -((toDate(s).getDay() + 6) % 7));

// Holidays are kept by start day: { from: { to, at } }. An empty `to` means cancelled.
const MAX_HOLIDAY_DAYS = 30;
const isHoliday = (state, d) => Object.entries(state.trips || {}).some(([from, t]) => t.to && from <= d && d <= t.to);

// state: { start, log: { day: [habitId] }, restores: { missedDay: dayItWasUsed }, trips }
// A day is kept when every habit is either done or covered by a rest day left
// in that Monday-to-Sunday week (4 days a week leaves 3, every day leaves 0).
// A day with only rest days and nothing done neither adds to the streak nor breaks it.
// A holiday never breaks the streak or uses rest days, but a day finished anyway still counts.
function compute(state, today) {
  const days = {};
  let streak = 0, best = 0, week = '', skips = {};
  for (let d = state.start; d <= today; d = addDays(d, 1)) {
    if (mondayOf(d) !== week) { week = mondayOf(d); skips = {}; }
    const habits = habitsOn(state, d), done = state.log[d] || [], away = isHoliday(state, d);
    const restLeft = {}, missing = [];
    for (const h of habits) {
      restLeft[h.id] = Math.max(0, 7 - h.perWeek - (skips[h.id] || 0));
      if (!done.includes(h.id) && !restLeft[h.id]) missing.push(h.id);
    }
    let status;
    const any = habits.some(h => done.includes(h.id));
    if (!missing.length && any) { status = 'kept'; streak++; }
    else if (away) status = 'holiday';
    else if (!missing.length) status = 'rest';
    else if (d === today) status = 'open';
    else if (state.restores[d]) status = 'restored';
    else { status = 'missed'; streak = 0; }
    // A restore covers the whole day, so it uses no rest days.
    if (status !== 'restored' && !away)
      for (const h of habits) if (!done.includes(h.id)) skips[h.id] = (skips[h.id] || 0) + 1;
    best = Math.max(best, streak);
    days[d] = { status, done, missing, restLeft, streak };
  }
  const used = Object.values(state.restores).filter(u => u.slice(0, 7) === today.slice(0, 7)).length;
  return { days, streak, best, restoresLeft: Math.max(0, RESTORES_PER_MONTH - used) };
}

// The first day each milestone was reached: { 7: '2027-01-07', ... }
function earnedMilestones(result) {
  const earned = {};
  for (const [d, info] of Object.entries(result.days))
    for (const m of MILESTONES) if (info.streak >= m.days) earned[m.days] ||= d;
  return earned;
}

// The most recent break, if there was a streak before it.
function findBreak(state, today, result) {
  let d = addDays(today, -1);
  while (d >= state.start && result.days[d].status !== 'missed') d = addDays(d, -1);
  const gap = [];
  while (d >= state.start && result.days[d].status === 'missed') { gap.unshift(d); d = addDays(d, -1); }
  if (!gap.length || d < state.start) return null;
  const lost = result.days[d].streak;
  if (!lost || gap[0] < addDays(today, -RESTORE_WINDOW_DAYS)) return null;
  return { gap, lost, affordable: gap.length <= result.restoresLeft };
}

if (typeof module !== 'undefined') module.exports = { habitOf, STARTER_HABITS, habitsOn, targetOn, compute, findBreak, isHoliday, MILESTONES, earnedMilestones, addDays, mondayOf, toKey, toDate };
