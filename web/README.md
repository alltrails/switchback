# Switchback for the web

A static web version of Switchback's Explore, trail detail and Map screens, reading the same
`data/bundle/trails.json` as the apps. Plain HTML, CSS and JavaScript with no build step and no API keys.
MapLibre GL JS 5.24.2 is vendored in `vendor/` (BSD-3-Clause, see `vendor/MAPLIBRE-LICENSE.txt`); base maps are
[OpenFreeMap](https://openfreemap.org) (`positron` in light mode, `dark` in dark mode). Fonts are the app's
Bricolage Grotesque and Manrope (SIL OFL 1.1, licences in `fonts/`).

Live at https://switchback.hivecodes.app/. Recording hikes needs the Android or iOS app.

```sh
./web/build.sh                                   # assembles web/dist with the dataset
python3 -m http.server 8000 --directory web/dist # then open http://localhost:8000
node --test web/tests/explore.test.js             # run unit and integration tests
```
