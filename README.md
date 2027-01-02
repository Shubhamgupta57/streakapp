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
3. In Ember, opened from the home screen, turn on Daily reminder. Morning practice appears under it once it is on.

## Claude connector and Ask (optional)
Both use the same `ember` function.
1. Run `supabase/claude.sql` in the SQL Editor.
2. Connector: in Ember, open Connect Claude, create the link, and add it in Claude as a custom connector with no sign-in. The link is a password; only its hash is stored, and Disconnect turns it off.
3. Ask opens your own Claude app, which answers through the connector. To get answers inside Ember instead, add a Claude API key as the Edge Function secret `ANTHROPIC_API_KEY`. Never put it in this repo. `EMBER_MODEL` can name another model. The app notices the key when you next open Connect Claude.

`index.ts` is made by `supabase/build.sh` from `supabase/src/ember.ts` and the rule files. Run it after changing either.

## Change it
- Activities are edited in the app. The starting four, milestones and the 5 restores are at the top of `streak.js`.
- Daily quotes are in `quotes.js`.
- After any edit, bump `VERSION` in `sw.js` so phones fetch the new files.

## Exercise drawings
[Exercise data by RepDB (repdb.co)](https://repdb.co), free tier. The drawings in `guide/` and the text in `guide-core.js` belong to RepDB and are used here inside the app under [their licence](https://github.com/sergei-argutin/exercise-dataset/blob/main/LICENSE-DATA.md). Don't republish them as a dataset.

The body drawing on the Gym page (`body-map.js`) is adapted from [react-native-body-highlighter](https://www.npmjs.com/package/react-native-body-highlighter), MIT licence, included in that file.
