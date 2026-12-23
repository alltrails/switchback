// Switchback for the web: Explore, trail detail and Map over the same bundled dataset as the apps.
"use strict";

const STYLE_LIGHT = "https://tiles.openfreemap.org/styles/positron";
const STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";
const DIFFS = ["easy", "moderate", "hard"];
const ROUTE_LABEL = { loop: "Loop", out_and_back: "Out and back", point_to_point: "Point to point" };
const dark = matchMedia("(prefers-color-scheme: dark)");

const state = { trails: [], regions: [], query: "", diffs: new Set(), region: "", dogFriendly: false, near: null, mapRegion: "", selected: null };
const app = document.getElementById("app");
let liveMap = null;

// ---------- helpers ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const km = (m) => (m >= 10000 ? (m / 1000).toFixed(0) : (m / 1000).toFixed(1)) + " km";
const mins = (n) => (n >= 60 ? `${Math.floor(n / 60)} h ${n % 60 ? (n % 60) + " min" : ""}`.trim() : `${n} min`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const shortRegion = (r) => r.split(",")[0];

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

function distance(a, b) {
  const R = 6371000, p1 = (a.lat * Math.PI) / 180, p2 = (b.lat * Math.PI) / 180;
  const dp = p2 - p1, dl = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
const distanceToTrail = (p, t) => Math.min(...t.path.map((q) => distance(p, q)));

function bounds(paths) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const path of paths) for (const p of path) { w = Math.min(w, p.lng); e = Math.max(e, p.lng); s = Math.min(s, p.lat); n = Math.max(n, p.lat); }
  return [[w, s], [e, n]];
}

function badge(d) {
  const i = DIFFS.indexOf(d);
  const pips = DIFFS.map((_, k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("");
  return `<span class="badge" style="background:var(--${d})"><span class="pips">${pips}</span>${cap(d)}</span>`;
}

// The card art: the trail's real shape drawn over a contour field, coloured from one of six palettes.
const PALETTES = [
  ["#E7EFE6", "#BFD6C3", "#7FA68A"], ["#F3E6D3", "#E2C49F", "#B98A5A"], ["#E3ECF2", "#B9CEDC", "#7D9AB0"],
  ["#EFE6EE", "#D5C0D6", "#9C7FA0"], ["#E9EDDC", "#CBD6A8", "#8C9C5C"], ["#F2E4DE", "#E0BDAF", "#B37E6B"],
];
const PALETTES_DARK = [
  ["#16211B", "#22352A", "#3E5E4B"], ["#211B14", "#33291D", "#5C4930"], ["#141C22", "#1F2C36", "#3B5466"],
  ["#1E1720", "#2E2331", "#55425A"], ["#1A1D13", "#2A2F1D", "#4E5734"], ["#221815", "#352420", "#62443A"],
];
function art(t, w = 300, h = 150, pad = 26) {
  const seed = hash(t.id);
  const [bg, mid, deep] = (dark.matches ? PALETTES_DARK : PALETTES)[seed % 6];
  const [[west, south], [east, north]] = bounds([t.path]);
  const k = Math.cos(((south + north) / 2) * Math.PI / 180);
  const sx = (east - west) * k || 1e-6, sy = north - south || 1e-6;
  const scale = Math.min((w - pad * 2) / sx, (h - pad * 2) / sy);
  const ox = (w - sx * scale) / 2, oy = (h - sy * scale) / 2;
  const pts = t.path.map((p) => [ox + (p.lng - west) * k * scale, h - oy - (p.lat - south) * scale]);
  const d = "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L");
  let rings = "";
  const cx = (seed % 97) / 97 * w, cy = ((seed >> 8) % 89) / 89 * h;
  for (let r = 1; r <= 9; r++) {
    const rx = r * (w / 9), ry = r * (h / 6.5);
    rings += `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${rx.toFixed(0)}" ry="${ry.toFixed(0)}" fill="none" stroke="${r % 5 ? mid : deep}" stroke-width="${r % 5 ? 1 : 1.6}" opacity=".8"/>`;
  }
  const ember = css("--ember"), [x0, y0] = pts[0], [x1, y1] = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Shape of ${esc(t.name)}">
    <rect width="${w}" height="${h}" fill="${bg}"/>${rings}
    <path d="${d}" fill="none" stroke="${bg}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${ember}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="4" fill="${ember}"/>
    <circle cx="${x0.toFixed(1)}" cy="${y0.toFixed(1)}" r="5" fill="${bg}" stroke="${css("--pine")}" stroke-width="3"/></svg>`;
}

function card(t) {
  const away = state.near ? ` · ${km(t._d)} away` : "";
  return `<a class="card" href="#/trail/${encodeURIComponent(t.id)}">
    <div class="art">${art(t)}${badge(t.difficulty)}</div>
    <div class="body"><h3>${esc(t.name)}</h3><div class="where">${esc(t.region)}${away}</div>
    <div class="stats"><span>${km(t.lengthMeters)}</span><span>↗ ${Math.round(t.elevationGainMeters)} m</span><span>◷ ${mins(t.estimatedMinutes)}</span></div></div></a>`;
}

// ---------- Explore ----------
function filtered() {
  const q = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let list = state.trails.filter((t) => {
    if (state.diffs.size && !state.diffs.has(t.difficulty)) return false;
    if (state.region && t.region !== state.region) return false;
    if (state.dogFriendly && !t.tags.includes("dog-friendly")) return false;
    const hay = `${t.name} ${t.region} ${t.tags.join(" ")}`.toLowerCase();
    return q.every((w) => hay.includes(w));
  });
  if (state.near) list = list.map((t) => ((t._d = distanceToTrail(state.near, t)), t)).sort((a, b) => a._d - b._d);
  return list;
}

function renderExplore() {
  const list = filtered();
  const browsing = !state.query && !state.diffs.size && !state.region && !state.near && !state.dogFriendly;
  const shelves = browsing
    ? [
        ["Short & sweet", [...list].filter((t) => t.lengthMeters <= 6000).sort((a, b) => a.lengthMeters - b.lengthMeters)],
        ["Big climbs", [...list].sort((a, b) => b.elevationGainMeters - a.elevationGainMeters).slice(0, 8)],
        ["Loops", list.filter((t) => t.routeType === "loop")],
        ["Every trail", list],
      ]
    : [[state.near ? "Near you" : `${list.length} trail${list.length === 1 ? "" : "s"}`, list]];
  const regionOpts = state.regions.map((r) => `<option value="${esc(r)}" ${r === state.region ? "selected" : ""}>${esc(shortRegion(r))}</option>`).join("");
  app.innerHTML = `
    <section class="hero"><div class="eyebrow">Switchback</div><h1>Where to next?</h1>
      <p class="muted">${state.trails.length} real trails from OpenStreetMap across ${state.regions.length} regions, with the shape of the ground and honest stats.</p></section>
    <div class="controls">
      <label class="search"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="q" type="search" placeholder="Search trails, places or tags" value="${esc(state.query)}" aria-label="Search trails"></label>
      <button class="chip near" id="near" aria-pressed="${!!state.near}">${state.near ? "✓ Near you" : "◎ Near me"}</button>
    </div>
    <div class="controls">
      ${DIFFS.map((d) => `<button class="chip" data-diff="${d}" aria-pressed="${state.diffs.has(d)}"><span class="dot" style="background:var(--${d})"></span>${cap(d)}</button>`).join("")}
      <select class="chip" id="region" aria-label="Region"><option value="">All regions</option>${regionOpts}</select>
      <button class="chip" id="dog" aria-pressed="${state.dogFriendly}">Dog friendly</button>
    </div>
    ${shelves.filter(([, l]) => l.length).map(([title, l]) => `<h2>${title}</h2><div class="grid">${l.map(card).join("")}</div>`).join("") ||
      `<div class="empty">No trails match. Try fewer filters.</div>`}`;
  const q = document.getElementById("q");
  q.addEventListener("input", () => { state.query = q.value; renderKeepFocus(); });
  document.querySelectorAll("[data-diff]").forEach((b) => b.addEventListener("click", () => {
    const d = b.dataset.diff; state.diffs.has(d) ? state.diffs.delete(d) : state.diffs.add(d); renderExplore();
  }));
  document.getElementById("region").addEventListener("change", (e) => { state.region = e.target.value; renderExplore(); });
  document.getElementById("dog").addEventListener("click", () => { state.dogFriendly = !state.dogFriendly; renderExplore(); });
  document.getElementById("near").addEventListener("click", locate);
}

function renderKeepFocus() {
  const pos = document.getElementById("q").selectionStart;
  renderExplore();
  const q = document.getElementById("q"); q.focus(); q.setSelectionRange(pos, pos);
}

function locate() {
  if (state.near) { state.near = null; return renderExplore(); }
  if (!navigator.geolocation) return alert("Location isn't available in this browser.");
  navigator.geolocation.getCurrentPosition(
    (p) => { state.near = { lat: p.coords.latitude, lng: p.coords.longitude }; renderExplore(); },
    () => alert("Couldn't get your location. You can still browse every trail."),
    { timeout: 10000, maximumAge: 600000 },
  );
}

// ---------- Trail detail ----------
function profileSvg(t) {
  const pts = t.elevationProfile, w = 600, h = 160, pad = 4;
  const maxD = pts[pts.length - 1].distanceMeters || 1;
  const lo = Math.min(...pts.map((p) => p.elevationMeters)), hi = Math.max(...pts.map((p) => p.elevationMeters));
  const span = Math.max(hi - lo, 20);
  const xy = pts.map((p) => [pad + (p.distanceMeters / maxD) * (w - pad * 2), h - pad - ((p.elevationMeters - lo) / span) * (h - pad * 2 - 16)]);
  const line = "M" + xy.map((p) => p.map((v) => v.toFixed(1)).join(",")).join("L");
  const pine = css("--pine");
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Elevation profile from ${Math.round(lo)} to ${Math.round(hi)} metres">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pine}" stop-opacity=".35"/><stop offset="1" stop-color="${pine}" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}L${w - pad},${h}L${pad},${h}Z" fill="url(#g)"/><path d="${line}" fill="none" stroke="${pine}" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
    <div class="muted" style="display:flex;justify-content:space-between;font-size:12px"><span>0 km · ${Math.round(lo)} m</span><span>high point ${Math.round(hi)} m</span><span>${km(maxD)}</span></div>`;
}

function renderTrail(id) {
  const t = state.trails.find((x) => x.id === id);
  if (!t) { app.innerHTML = `<div class="empty">That trail isn't here. <a href="#/">Back to Explore</a></div>`; return; }
  document.title = `${t.name} · Switchback`;
  const osm = t.source.match(/(relation|way) (\d+)/);
  app.innerHTML = `<a class="back" href="#/">← All trails</a>
    <div class="detail">
      <div><div class="mapbox" id="trailmap"></div></div>
      <div>
        <h1>${esc(t.name)}</h1><div class="muted">${esc(t.region)}</div>
        <div class="meta-row">${badge(t.difficulty)}<span class="tag">${ROUTE_LABEL[t.routeType] || t.routeType}</span></div>
        <p>${esc(t.summary)}</p>
        <div class="tiles">
          <div class="tile"><div class="num">${km(t.lengthMeters)}</div><div class="lbl">Length</div></div>
          <div class="tile"><div class="num">${Math.round(t.elevationGainMeters)} m</div><div class="lbl">Elevation gain</div></div>
          <div class="tile"><div class="num">${mins(t.estimatedMinutes)}</div><div class="lbl">Estimated time</div></div>
          <div class="tile"><div class="num">${Math.round(t.maxElevationMeters)} m</div><div class="lbl">Highest point</div></div>
        </div>
        <div class="profile"><strong>Elevation</strong>${profileSvg(t)}</div>
        <div class="tags">${t.tags.map((g) => `<span class="tag">${esc(g)}</span>`).join("")}</div>
        <a class="cta" href="https://www.openstreetmap.org/directions?route=%3B${t.trailhead.lat}%2C${t.trailhead.lng}" rel="noopener">Directions to the trailhead</a>
        <p class="muted" style="font-size:13px">Source: ${osm ? `<a href="https://www.openstreetmap.org/${osm[1]}/${osm[2]}" rel="noopener">${esc(t.source)}</a>` : esc(t.source)}</p>
      </div>
    </div>`;
  const map = newMap("trailmap", { interactive: true });
  map.once("style.load", () => {
    addTrailLayers(map, [t], t.id);
    map.addSource("ends", { type: "geojson", data: { type: "FeatureCollection", features: [
      { type: "Feature", properties: { k: "start" }, geometry: { type: "Point", coordinates: [t.path[0].lng, t.path[0].lat] } },
      { type: "Feature", properties: { k: "end" }, geometry: { type: "Point", coordinates: [t.path.at(-1).lng, t.path.at(-1).lat] } },
    ] } });
    map.addLayer({ id: "ends", type: "circle", source: "ends", paint: {
      "circle-radius": ["match", ["get", "k"], "start", 8, 6], "circle-color": ["match", ["get", "k"], "start", css("--surface"), css("--ember")],
      "circle-stroke-color": ["match", ["get", "k"], "start", css("--ember"), css("--surface")], "circle-stroke-width": 3 } });
  });
  map.fitBounds(bounds([t.path]), { padding: 50, duration: 0 });
}

// ---------- Map ----------
function newMap(container, opts = {}) {
  if (liveMap) { liveMap.remove(); liveMap = null; }
  liveMap = new maplibregl.Map({ container, style: dark.matches ? STYLE_DARK : STYLE_LIGHT, attributionControl: { compact: true }, ...opts });
  liveMap.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  return liveMap;
}

function trailsGeoJson(list) {
  return { type: "FeatureCollection", features: list.map((t) => ({ type: "Feature", properties: { id: t.id, difficulty: t.difficulty },
    geometry: { type: "LineString", coordinates: t.path.map((p) => [p.lng, p.lat]) } })) };
}

function addTrailLayers(map, list, selected) {
  map.addSource("trails", { type: "geojson", data: trailsGeoJson(list) });
  const color = ["case", ["==", ["get", "id"], selected || ""], css("--ember"),
    ["match", ["get", "difficulty"], "easy", css("--easy"), "moderate", css("--moderate"), css("--hard")]];
  map.addLayer({ id: "trail-casing", type: "line", source: "trails", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": css("--surface"), "line-width": ["case", ["==", ["get", "id"], selected || ""], 10, 7] } });
  map.addLayer({ id: "trail-line", type: "line", source: "trails", layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": color, "line-width": ["case", ["==", ["get", "id"], selected || ""], 6, 4] } });
}

function renderMap() {
  document.title = "Map · Switchback";
  if (!state.mapRegion) state.mapRegion = state.regions[0];
  const list = state.trails.filter((t) => t.region === state.mapRegion);
  app.innerHTML = `<div class="mapview"><div id="bigmap"></div>
    <div class="overlay"><select class="chip" id="mregion" aria-label="Region">${state.regions.map((r) =>
      `<option value="${esc(r)}" ${r === state.mapRegion ? "selected" : ""}>${esc(shortRegion(r))}</option>`).join("")}</select>
      ${DIFFS.map((d) => `<span class="chip"><span class="dot" style="background:var(--${d})"></span>${cap(d)}</span>`).join("")}</div>
    <div class="carousel" id="carousel">${list.map((t) => `<div class="mini" data-id="${esc(t.id)}" tabindex="0">${art(t, 72, 72, 10)}
      <div><h3>${esc(t.name)}</h3><div class="where">${esc(shortRegion(t.region))}</div>
      <div class="stats">${badge(t.difficulty)}<span>${km(t.lengthMeters)} · ↗ ${Math.round(t.elevationGainMeters)} m</span></div></div></div>`).join("")}</div></div>`;
  const map = newMap("bigmap");
  const frame = () => map.fitBounds(bounds(list.map((t) => t.path)), { padding: { top: 80, bottom: 140, left: 40, right: 40 }, duration: 0 });
  frame();
  map.once("style.load", () => {
    addTrailLayers(map, list, state.selected);
    map.on("click", "trail-line", (e) => select(e.features[0].properties.id, true));
    map.on("mouseenter", "trail-line", () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", "trail-line", () => (map.getCanvas().style.cursor = ""));
  });
  function select(id, scroll) {
    if (state.selected === id) { location.hash = `#/trail/${encodeURIComponent(id)}`; return; }
    state.selected = id;
    const t = list.find((x) => x.id === id);
    document.querySelectorAll(".mini").forEach((m) => m.classList.toggle("sel", m.dataset.id === id));
    if (scroll) document.querySelector(`.mini[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    if (map.getLayer("trail-line")) {
      map.removeLayer("trail-line"); map.removeLayer("trail-casing"); map.removeSource("trails"); addTrailLayers(map, list, id);
      map.on("click", "trail-line", (e) => select(e.features[0].properties.id, true));
    }
    map.fitBounds(bounds([t.path]), { padding: { top: 90, bottom: 150, left: 60, right: 60 }, maxZoom: 15 });
  }
  document.querySelectorAll(".mini").forEach((m) => {
    m.addEventListener("click", () => select(m.dataset.id, false));
    m.addEventListener("keydown", (e) => e.key === "Enter" && select(m.dataset.id, false));
  });
  document.getElementById("mregion").addEventListener("change", (e) => { state.mapRegion = e.target.value; state.selected = null; renderMap(); });
}

// ---------- routing ----------
function route() {
  const h = location.hash;
  const isMap = h.startsWith("#/map");
  document.body.classList.toggle("map-mode", isMap);
  app.className = isMap ? "full" : "";
  document.querySelectorAll(".tabs a").forEach((a) => a.toggleAttribute("aria-current", false));
  document.querySelector(`.tabs a[data-tab="${isMap ? "map" : "explore"}"]`).setAttribute("aria-current", "page");
  if (!isMap && liveMap) { liveMap.remove(); liveMap = null; }
  if (h.startsWith("#/trail/")) renderTrail(decodeURIComponent(h.slice(8)));
  else if (isMap) renderMap();
  else { document.title = "Switchback · Find your next trail"; renderExplore(); }
  if (!isMap) window.scrollTo(0, 0);
}

fetch("trails.json")
  .then((r) => r.json())
  .then((d) => {
    state.trails = d.trails;
    state.regions = [...new Set(d.trails.map((t) => t.region))];
    addEventListener("hashchange", route);
    dark.addEventListener("change", route);
    route();
  })
  .catch(() => { app.innerHTML = `<div class="empty">Couldn't load the trails. Refresh to try again.</div>`; });
