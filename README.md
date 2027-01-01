# Ember

A daily streak PWA. Plain HTML, CSS and JavaScript with no build step and no server of its own. History stays on the phone, plus an optional private copy in Supabase.

## Put it online (HTTPS is required to install it)
- Netlify Drop: unzip, then drag the folder onto app.netlify.com/drop. Claim the site so it stays up.
- GitHub Pages: push these files to a repo, then Settings > Pages > deploy from the main branch.

Keep the same web address afterwards. History is tied to it.

## Install
- Android: open the link in Chrome, then menu > Add to Home screen > Install.
- iPhone: open the link in Safari, then Share > Add to Home Screen.

## Cloud save (optional)
1. Create a free Supabase project and run `supabase.sql` in its SQL Editor.
2. Authentication > Users > Add user: create your login, with auto-confirm on. Then turn off new sign-ups in the sign-in settings.
3. Put the project URL and the publishable key in `config.js`. Never use a secret key there.

## Daily reminder (optional)
1. Run `supabase/reminders.sql` in the SQL Editor.
2. Edge Functions > Deploy a new function > Via Editor. Name it `ember`, paste `supabase/functions/ember/index.ts`, deploy, then turn off Verify JWT in its settings.
3. In Ember, opened from the home screen, turn on Daily reminder.

## Change it
- Activities are edited in the app. The starting four, milestones and the 5 restores are at the top of `streak.js`.
- Daily quotes are in `quotes.js`.
- After any edit, bump `VERSION` in `sw.js` so phones fetch the new files.

## Exercise drawings
[Exercise data by RepDB (repdb.co)](https://repdb.co), free tier. The drawings in `guide/` and the text in `guide-core.js` belong to RepDB and are used here inside the app under [their licence](https://github.com/sergei-argutin/exercise-dataset/blob/main/LICENSE-DATA.md). Don't republish them as a dataset.
