// Streak rules. No DOM in here, so the rules can be tested on their own.
const HABITS = [
  { id: 'gym',   name: 'Hit the gym',                  perWeek: 4 },
  { id: 'read',  name: 'Read a book',                  perWeek: 6 },
  { id: 'comm',  name: 'Practise communication',       perWeek: 7 },
  { id: 'learn', name: 'Learn something for my career', perWeek: 7 },
];
const RESTORES_PER_MONTH = 5;
const RESTORE_WINDOW_DAYS = 7;

// Dates are local 'YYYY-MM-DD' strings. Noon avoids daylight-saving edges.
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const toKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return toKey(d); };
const mondayOf = s => addDays(s, -((toDate(s).getDay() + 6) % 7));

// Holidays are kept by start day: { from: { to, at } }. An empty `to` means cancelled.
const MAX_HOLIDAY_DAYS = 90;
const isHoliday = (state, d) => Object.entries(state.trips || {}).some(([from, t]) => t.to && from <= d && d <= t.to);

// state: { start, log: { day: [habitId] }, restores: { missedDay: dayItWasUsed }, trips }
// A day is kept when every habit is either done or covered by a rest day left
// in that Monday-to-Sunday week (gym has 3, reading has 1, the others 0).
// A holiday never breaks the streak or uses rest days, but a day finished anyway still counts.
function compute(state, today) {
  const days = {};
  let streak = 0, best = 0, week = '', skips = {};
  for (let d = state.start; d <= today; d = addDays(d, 1)) {
    if (mondayOf(d) !== week) { week = mondayOf(d); skips = {}; }
    const done = state.log[d] || [], away = isHoliday(state, d);
    const restLeft = {}, missing = [];
    for (const h of HABITS) {
      restLeft[h.id] = Math.max(0, 7 - h.perWeek - (skips[h.id] || 0));
      if (!done.includes(h.id) && !restLeft[h.id]) missing.push(h.id);
    }
    let status;
    if (!missing.length) { status = 'kept'; streak++; }
    else if (away) status = 'holiday';
    else if (d === today) status = 'open';
    else if (state.restores[d]) status = 'restored';
    else { status = 'missed'; streak = 0; }
    // A restore covers the whole day, so it uses no rest days.
    if (status !== 'restored' && !away)
      for (const h of HABITS) if (!done.includes(h.id)) skips[h.id] = (skips[h.id] || 0) + 1;
    best = Math.max(best, streak);
    days[d] = { status, done, missing, restLeft, streak };
  }
  const used = Object.values(state.restores).filter(u => u.slice(0, 7) === today.slice(0, 7)).length;
  return { days, streak, best, restoresLeft: Math.max(0, RESTORES_PER_MONTH - used) };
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

if (typeof module !== 'undefined') module.exports = { HABITS, compute, findBreak, isHoliday, addDays, mondayOf, toKey, toDate };
