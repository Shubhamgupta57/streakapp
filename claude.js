// The private link for the Claude connector, and the Ask page.
const ember = (what, more, wait) => Cloud.api('/functions/v1/ember', { method: 'POST', body: JSON.stringify({ do: what, ...more }), wait });
const claudeSays = e => ({
  'unknown request': 'Supabase is still running the older “ember” code. Paste the new supabase/functions/ember/index.ts into it and deploy.',
  no_owner: 'One setup step is missing. Run supabase/claude.sql in the Supabase SQL Editor.', owner_only: 'Only the first account made in your Supabase project can use this.',
  no_key: 'Ask needs a Claude API key. In Supabase, open Edge Functions, Secrets, and add one named ANTHROPIC_API_KEY.', bad_key: 'Claude didn’t accept the API key. Check the ANTHROPIC_API_KEY secret in Supabase.',
  credit: 'Your Claude API account has no credit left. Add some in the Claude Console.', model: 'That Claude model isn’t available to your API account.',
  limit: 'You’ve asked 40 questions today, which is the daily limit. It resets at midnight.', busy: 'Claude is busy right now. Try again in a minute.',
}[e.message] || serverSays(e));

// With an API key on the server, Ask answers inside Ember. Without one it opens the person's own Claude,
// which reads Ember through the connector. Opening Connect Claude checks which it is.
let inside = false; try { inside = !!localStorage.getItem('ember-ai'); } catch {}
function askMode(on) { inside = !!on; try { on ? localStorage.setItem('ember-ai', '1') : localStorage.removeItem('ember-ai'); } catch {} drawAsk(); }

// ---- Connector link ----
const usedText = t => t ? `Claude last connected on ${new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.` : 'Claude hasn’t used the link yet.';
const LINK = 'ember-link'; // the last known state, so the label is right as soon as Ember opens
function drawLink(s, msg = '') { try { localStorage.setItem(LINK, JSON.stringify({ linked: !!s?.linked, used: s?.used || null })); } catch {} $('claudeShort').textContent = s?.linked ? (s.used ? 'On' : 'Waiting for Claude') : 'Off'; $('linkOff').hidden = !s?.linked; resetTap($('linkMake'), s?.linked ? 'Make a new link' : 'Create link'); $('claudeMsg').textContent = msg; }
async function linkJob(job) {
  if (!Cloud.session()) { $('claudeMsg').textContent = 'Sign in first, under Cloud save and backup.'; return; }
  $('linkMake').disabled = $('linkOff').disabled = true; $('claudeMsg').textContent = 'One moment…';
  try { await job(); } catch (e) { console.warn(e); $('claudeMsg').textContent = claudeSays(e); } finally { $('linkMake').disabled = $('linkOff').disabled = false; }
}
$('claudeBox').ontoggle = () => { if ($('claudeBox').open && $('linkBox').hidden) linkJob(async () => { const s = await ember('status'); askMode(s.ai); drawLink(s, s.linked ? usedText(s.used) : ''); }); };
const makeLink = () => linkJob(async () => { const { link } = await ember('link'); $('linkText').value = link; $('linkBox').hidden = false; drawLink({ linked: true }, 'Link ready. Copy it now.'); });
$('linkMake').onclick = e => $('linkOff').hidden ? makeLink() : twoTap(e.currentTarget, 'Tap again: the old link stops', makeLink);
$('linkCopy').onclick = async () => { try { await navigator.clipboard.writeText($('linkText').value); $('claudeMsg').textContent = 'Copied.'; } catch { $('linkText').select(); $('claudeMsg').textContent = 'Press and hold the link to copy it.'; } };
$('linkOff').onclick = () => linkJob(async () => { await ember('unlink'); $('linkBox').hidden = true; $('linkText').value = ''; drawLink(null, 'Disconnected. The old link no longer works.'); });
async function checkLink() { // quietly, each time Ember opens
  if (!Cloud.session()) return;
  const s = draftless(LINK); if (s) drawLink(s); else $('claudeShort').textContent = 'Checking…';
  try { const now = await ember('status'); if ($('linkBox').hidden) drawLink(now, $('claudeMsg').textContent); askMode(now.ai); } catch (e) { console.warn('Claude link:', e.message); if (!s) $('claudeShort').textContent = 'Tap to check'; }
}
if (!Cloud.enabled) $('claudeBox').hidden = true;

// ---- Ask ----
const IDEAS = ['How was my week?', 'What should I lift in my next workout?', 'Which speaking mistakes keep coming back?', 'Quiz me on what I learned this month'];
let turns = draft.get('ask') || [], asking = false;
// Claude's answer is shown as text. Only bold and dashes are styled.
const styled = t => esc(t).split(/\n+/).map(l => l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')).map(l => /^\s*[-•] /.test(l) ? `<p class="dot">${l.replace(/^\s*[-•] /, '')}</p>` : `<p>${l}</p>`).join('');
function drawAsk() {
  $('askLog').innerHTML = turns.map(t => `<article class="${t.role}">${t.role === 'user' ? `<p>${esc(t.text)}</p>` : styled(t.text)}</article>`).join('') + (asking ? '<article class="assistant"><p>Looking at your records…</p></article>' : '');
  $('askIntro').textContent = inside ? 'It can see your streak, gym record and notes, and nothing else. Your question and those records go to Claude to be answered.' : 'Tap a question or write your own. It opens your Claude app, which reads your Ember records to answer.';
  $('askBtn').textContent = inside ? 'Ask' : 'Ask in Claude';
  $('askIntro').hidden = $('askIdeas').hidden = !!turns.length; $('askClear').hidden = !turns.length || asking; $('askForm').querySelector('button').disabled = asking;
}
$('askIdeas').innerHTML = IDEAS.map(q => `<button type="button">${q}</button>`).join('');
$('askIdeas').onclick = e => { if (e.target.closest('button')) askClaude(e.target.textContent); };
// Copies the question too, in case the app opens without it.
async function openClaude(q) {
  const full = `${q}\n\nUse my Ember connector to answer.`, query = `claude.ai/new?q=${encodeURIComponent(full)}`, web = `https://${query}`;
  const copied = await Promise.race([navigator.clipboard?.writeText(full).then(() => true, () => false) ?? false, new Promise(r => setTimeout(() => r(false), 400))]);
  $('askMsg').textContent = copied ? 'Your question is copied. If Claude opens with an empty box, paste it there.' : 'If Claude opens with an empty box, type your question there.';
  $('askWeb').hidden = false; $('askWeb').querySelector('a').href = web; $('askText').value = '';
  if (/iPhone|iPad|Android/.test(navigator.userAgent)) location.href = `claude://${query}`; else window.open(web, '_blank', 'noopener');
}
async function askClaude(q) {
  q = q.trim(); if (!q || asking) return;
  if (!inside) return openClaude(q);
  if (!Cloud.session()) { $('askMsg').textContent = 'Sign in first. It’s under Cloud save and backup, at the bottom of the dashboard.'; return; }
  asking = true; $('askMsg').textContent = ''; $('askText').value = ''; turns.push({ role: 'user', text: q }); drawAsk(); $('askLog').lastChild.scrollIntoView({ block: 'center' });
  try { await Cloud.sync(); const { answer } = await ember('ask', { turns: turns.slice(-9) }, 90000); turns.push({ role: 'assistant', text: answer }); }
  catch (e) { console.warn(e); turns.pop(); $('askText').value = q; $('askMsg').textContent = e.name === 'TimeoutError' ? 'Claude took too long. Try again.' : claudeSays(e); }
  asking = false; turns = turns.slice(-20); draft.set('ask', turns.length ? turns : null); drawAsk(); $('askLog').lastChild?.scrollIntoView({ block: 'start' });
}
$('askForm').onsubmit = e => { e.preventDefault(); $('askText').blur(); askClaude($('askText').value); };
$('askClear').onclick = () => { turns = []; draft.set('ask', null); $('askMsg').textContent = ''; drawAsk(); };
drawAsk();
checkLink();
