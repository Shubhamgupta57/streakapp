// Career and communication notes, and the weekly review: rules only, no DOM.

// Reads the summary Claude writes at the end of a practice session:
//   EMBER NOTE / Date: / Topic: / Fix: (one "label | example" per line) / Better: / Well:
function parseEmberNote(input) {
  const text = String(input).replace(/\r/g, '').replace(/[*_`#>]/g, '').replace(/\u00a0/g, ' ');
  const at = text.search(/ember note/i); if (at < 0) return null;
  const out = { day: '', topic: '', fix: [], better: [], well: [] }; let part = '';
  for (const raw of text.slice(at).split('\n').slice(1)) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/^(date|topic|fix|better|well)\s*:\s*(.*)$/i);
    if (m) { part = m[1].toLowerCase(); if (!m[2]) continue; }
    else if (!part) continue;
    const value = (m ? m[2] : line).replace(/^[-•–]\s*/, '').trim();
    if (part === 'date') out.day = (value.match(/\d{4}-\d\d-\d\d/) || [''])[0];
    else if (part === 'topic') out.topic = out.topic || value;
    else out[part].push(value);
  }
  if (!out.topic && !out.fix.length && !out.better.length) return null;
  return { day: out.day, topic: out.topic, text: [...out.fix, ...(out.well.length ? [`Did well | ${out.well.join(' ')}`] : [])].join('\n'), take: out.better.join('\n') };
}
// The mistakes that keep coming back: [{ label, days }], most frequent first.
function habitsToFix(notes) {
  const seen = new Map();
  for (const n of notes) for (const label of new Set(n.text.split('\n').filter(l => l.includes('|')).map(l => l.split('|')[0].replace(/^[-•]\s*/, '').trim()))) {
    const k = label.toLowerCase(); if (!k || k === 'did well') continue;
    const s = seen.get(k) || { label, days: new Set() }; s.days.add(n.day); seen.set(k, s);
  }
  return [...seen.values()].map(s => ({ label: s.label, days: s.days.size })).sort((a, b) => b.days - a.days);
}

const kindOf = n => n.kind || 'read';
// Everything the review shows for the week starting on `mon`.
function weekReview(state, mon, today, result) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i)).filter(d => d >= state.start && d <= today && result.days[d]);
  const end = addDays(mon, 6), inWeek = x => x.day >= mon && x.day <= end, last = days.at(-1);
  const notes = Object.values(state.notes).filter(n => !n.gone && inWeek(n)).sort((a, b) => a.day < b.day ? -1 : 1);
  const lifts = Object.values(state.lifts).filter(l => l.sets.length), before = l => lifts.filter(x => x.ex === l.ex && x.day < mon).sort((a, b) => a.day < b.day ? -1 : 1).at(-1);
  const best = new Map(); // the last time each exercise was done this week, against the last time before it
  for (const l of lifts.filter(inWeek).sort((a, b) => a.day < b.day ? -1 : 1)) best.set(l.ex, l);
  const up = [...best.values()].map(l => ({ l, b: before(l) })).filter(x => x.b).map(x => ({ name: state.exercises[x.l.ex]?.name || 'Exercise', ...changeText(x.l.sets, x.b.sets) })).filter(x => x.up);
  return {
    days: days.length, kept: days.filter(d => result.days[d].status === 'kept').length, missed: days.filter(d => result.days[d].status === 'missed').length,
    activities: last ? habitsOn(state, last).map(h => ({ name: h.name, done: days.filter(d => state.log[d]?.includes(h.id)).length, goal: Math.min(h.perWeek, days.length) })) : [],
    workouts: new Set(lifts.filter(inWeek).map(l => l.day)).size, up,
    takeaways: notes.filter(n => kindOf(n) === 'read' && n.take).slice(-3).map(n => ({ text: n.take, book: n.book })),
    learned: notes.filter(n => n.kind === 'career').map(n => n.book), fix: habitsToFix(notes.filter(n => n.kind === 'comm')).slice(0, 3),
  };
}
// What the connector saved that should tick an activity: [{ day, id, at }]. `known` skips what this phone
// already has. As in the app, only the same day or the day before can still be ticked.
function claudeTicks(state, known, today) {
  const items = [...Object.entries(state.notes).filter(([id, n]) => n.by === 'claude' && !n.gone && !known?.notes[id]).map(([, n]) => ({ ...n, h: { comm: 'comm', career: 'learn' }[n.kind] || 'read' })),
    ...Object.entries(state.marks || {}).filter(([id]) => !known?.marks?.[id]).map(([, m]) => m)];
  return items.filter(x => x.day <= today && x.day >= state.start && x.day >= addDays(toKey(new Date(x.at)), -1))
    .map(x => ({ day: x.day, id: habitOf(state, x.day, x.h)?.id, at: x.at })).filter(x => x.id && !state.log[x.day]?.includes(x.id));
}
if (typeof module !== 'undefined') module.exports = { claudeTicks, parseEmberNote, habitsToFix, weekReview };
