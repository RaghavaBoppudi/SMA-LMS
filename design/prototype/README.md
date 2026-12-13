# SMELearn prototype

Open `index.html` in a browser. No build step.

- `css/theme.css` holds every colour, for light and dark. Change `--accent` to rebrand; links, tints, hovers and focus rings derive from it.
- `css/styles.css` is layout and components. It contains no colour values.
- `css/icons.css` is Framework7 Icons (MIT), inlined.
- `js/theme.js` handles Light / Dark / Automatic and remembers the choice.
- `js/data.js` seed data, `js/core.js` helpers and shared UI pieces, `js/views/*` one file per role, `js/actions.js` every button, `js/events.js` event wiring, `js/app.js` shell and boot.
