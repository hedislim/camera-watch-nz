# Camera Watch NZ

A phone web app that warns you as you approach New Zealand's fixed safety cameras (speed, red-light and average-speed), on a live 3D map. Fully client-side: no accounts, no server.

It is a GPS proximity alert app (like Waze or Radarbot). It does not detect radar, and it does not know about mobile camera vans or police patrols.

## What's in it
- Live 3D map (MapLibre GL JS, OpenFreeMap tiles, AWS terrain): pan, pinch, tilt, rotate, 3D buildings and hills.
- Drive mode: follows you smoothly, rotates with your heading, big speed readout from GPS.
- Staged alerts at 500 / 300 / 100 m (Early and Late presets too) for cameras ahead of you only: coloured banner, screen-edge glow, beeps and a spoken warning.
- Camera list with search, distances and fly-to; the official NZTA site list for comparison.
- Mark your own camera spots (saved on the phone).
- Test mode: a simulated drive past the nearest camera.
- Radio: paste any https audio stream (direct, .m3u8, .pls or .m3u) and keep listening while you browse the map. http:// streams are blocked by browsers on https sites.
- Keep-screen-awake (Wake Lock), home-screen install (PWA manifest + offline shell).

## Camera data
- Main source: `cameras.js`, NZTA's official "Fixed safety camera locations" list with GPS coordinates (139 cameras: 61 spot speed, 36 red light, 42 average speed; updated by NZTA 1 October 2026). Built into the app, so it works with no download.
- `data.js` holds any extra cameras you add (`SEED_CAMERAS`).
- Settings > "Check OpenStreetMap for extra cameras" adds community-mapped cameras from OpenStreetMap, if the phone can reach the Overpass API.
- Cameras you mark in the app are saved on that phone only.
- Live crowd-sourced reports: see the `fetchLiveReports` hook in `app.js`.

## Hosting
Must be served over https (iPhone only gives location to secure sites). Any static host works:
- GitHub Pages: put these files in a public repo, Settings > Pages > Deploy from branch `main`, folder `/ (root)`.
- Netlify Drop: drag this folder onto app.netlify.com/drop.

Then open the link in Safari on the iPhone, tap Share > Add to Home Screen.

## Files
`index.html` (layout and styles), `app.js` (app), `geo.js` (distance/bearing/alert maths and OSM parsing), `cameras.js` (NZTA camera list), `data.js` (extra cameras), `radio.js` (stream player), `sw.js` (offline shell), `manifest.webmanifest`, `icons/`, `vendor/` (MapLibre GL JS 4.7.1, BSD-3 licence).
