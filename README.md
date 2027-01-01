# Ember

A daily streak PWA. Plain HTML, CSS and JavaScript with no build step and no server. History stays on the phone.

## Put it online (HTTPS is required to install it)
- Netlify Drop: unzip, then drag the folder onto app.netlify.com/drop. Claim the site so it stays up.
- GitHub Pages: push these files to a repo, then Settings > Pages > deploy from the main branch.

Keep the same web address afterwards. History is tied to it.

## Install
- Android: open the link in Chrome, then menu > Add to Home screen > Install.
- iPhone: open the link in Safari, then Share > Add to Home Screen.

## Change it
- Habits, weekly targets and the 5 restores are at the top of `streak.js`.
- Daily quotes are in `quotes.js`.
- After any edit, bump `VERSION` in `sw.js` so phones fetch the new files.
