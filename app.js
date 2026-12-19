/* Camera Watch NZ: main app. Plain script, no build step. */
(function () {
  'use strict';
  const G = window.Geo;
  const DATA = window.CAMERA_DATA || { SEED_CAMERAS: [] };
  const NZTA = window.NZTA_CAMERAS || { AS_OF: '', list: [] };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Settings & storage ----------
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode or full */ } }
  };
  const STAGES = { early: [800, 500, 200], std: [500, 300, 100], late: [300, 150, 60] };
  const S = Object.assign({ sound: true, voice: true, stages: 'std', redlight: true, wake: true, style: 'night', terrain: true, buildings: true, course: true }, LS.get('cw.settings', {}));
  const saveSettings = () => LS.set('cw.settings', S);

  const STYLES = { night: 'https://tiles.openfreemap.org/styles/dark', day: 'https://tiles.openfreemap.org/styles/liberty' };
  const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  const NZ_BBOX = '-47.8,165.8,-33.9,179.1';
  const OSM_QUERY = '[out:json][timeout:90];(node["highway"="speed_camera"](' + NZ_BBOX + ');relation["type"="enforcement"]["enforcement"~"^(maxspeed|traffic_signals|average_speed)$"](' + NZ_BBOX + '););out body;>;out skel qt;';
  const OSM_KEY = 'cw.osm.v1';
  const OSM_MAX_AGE = 7 * 864e5;
  const COLORS = { speed: '#ff3045', redlight: '#f5b301', average: '#8b5cf6', custom: '#27d17f' };

  // ---------- State ----------
  let osm = LS.get(OSM_KEY, null); // {at, cams}
  let mine = LS.get('cw.mine.v1', []);
  let cams = [];
  let map, meMarker, targetMarker, popup;
  let driving = false, following = true, watchId = null, wakeLock = null, sim = null;
  let fix = null; // latest processed fix {lat, lon, speed (m/s), heading, t}
  let anim = null; // marker/camera interpolation
  let speedKmh = null, heading = null, lastFixRaw = null;
  const alerted = new Map(); // camId -> highest stage announced
  let currentStage = 0, currentTarget = null;
  let pitch3d = true;
  let markMode = false;
  let meAdded = false;

  function rebuildCams() {
    const base = G.mergeCameras([mine.map((c) => Object.assign({}, c, { type: 'custom' })), NZTA.list, DATA.SEED_CAMERAS], 30);
    // OpenStreetMap points are only added where no official camera is within 150 m, so one camera never alerts twice.
    const extra = ((osm && osm.cams) || []).filter((o) => !base.some((k) => Math.abs(k.lat - o.lat) < 0.002 && G.distance(k.lat, k.lon, o.lat, o.lon) < 150));
    cams = base.concat(G.mergeCameras([extra], 30));
    if (map && map.getSource('cams')) map.getSource('cams').setData(toGeoJSON(cams));
    if (map && map.getSource('zones')) map.getSource('zones').setData(zonesGeoJSON());
    renderDataNote();
    if ($('listSheet').classList.contains('show')) renderList();
  }
  const activeCams = () => (S.redlight ? cams : cams.filter((c) => c.type !== 'redlight'));

  // Lines joining the two (or more) cameras of each average-speed section.
  function zonesGeoJSON() {
    const z = {};
    for (const c of NZTA.list) if (c.zone) (z[c.zone] = z[c.zone] || []).push(c);
    return { type: 'FeatureCollection', features: Object.keys(z).filter((k) => z[k].length > 1).map((k) => ({ type: 'Feature', properties: { zone: k }, geometry: { type: 'LineString', coordinates: z[k].map((c) => [c.lon, c.lat]) } })) };
  }

  function toGeoJSON(list) {
    return { type: 'FeatureCollection', features: list.map((c) => ({ type: 'Feature', id: undefined, properties: { id: c.id, type: c.type, limit: c.limit || '' }, geometry: { type: 'Point', coordinates: [c.lon, c.lat] } })) };
  }

  // ---------- Camera data from OpenStreetMap ----------
  async function loadOsmCameras(force) {
    if (!force && osm && Date.now() - osm.at < OSM_MAX_AGE) return;
    if (force) setChip('data', 'Checking OpenStreetMap…');
    let lastErr = null;
    for (const url of OVERPASS) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 45000);
      try {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(OSM_QUERY), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        const list = G.parseOverpass(json).filter((c) => G.inNZ(c.lat, c.lon));
        osm = { at: Date.now(), cams: list };
        LS.set(OSM_KEY, osm);
        clearTimeout(timer);
        setChip('data', null);
        rebuildCams();
        if (force) toast(list.length ? list.length + ' cameras found on OpenStreetMap, extras added' : 'No extra cameras on OpenStreetMap');
        return;
      } catch (e) {
        clearTimeout(timer);
        lastErr = e;
      }
    }
    setChip('data', null);
    if (force) toast('Couldn\u2019t reach OpenStreetMap just now. The official NZTA list is still loaded.');
    console.warn('Overpass failed', lastErr);
  }

  /*
   * HOOK: live crowd-sourced reports (mobile vans, police, hazards).
   * Later, fetch recent reports for the visible area from a small backend and
   * return them in the same shape as cameras, with type 'report' and an `age`.
   * Merge them into `cams` in rebuildCams() and give 'report' its own colour/icon.
   * Kept empty on purpose: this version is fully client-side with no server.
   */
  async function fetchLiveReports(/* bounds */) { return []; }

  // ---------- Map ----------
  function styleUrl() {
    let s = S.style;
    if (s === 'auto') { const h = new Date().getHours(); s = h >= 7 && h < 19 ? 'day' : 'night'; }
    return STYLES[s];
  }

  function makeIcon(color, kind) {
    const px = 2, size = 40 * px, c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    x.scale(px, px);
    x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 4; x.shadowOffsetY = 1;
    x.fillStyle = color; x.beginPath(); x.arc(20, 20, 15, 0, Math.PI * 2); x.fill();
    x.shadowColor = 'transparent';
    x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = kind === 'redlight' ? '#111' : '#fff';
    if (kind === 'redlight') {
      x.fillRect(16, 10, 8, 20);
      x.fillStyle = '#ff3b30'; x.beginPath(); x.arc(20, 14.5, 2.6, 0, 7); x.fill();
      x.fillStyle = '#ffcc00'; x.beginPath(); x.arc(20, 20, 2.6, 0, 7); x.fill();
      x.fillStyle = '#2fd27a'; x.beginPath(); x.arc(20, 25.5, 2.6, 0, 7); x.fill();
    } else {
      x.beginPath(); x.roundRect ? x.roundRect(11, 15, 13, 10, 2) : x.rect(11, 15, 13, 10); x.fill();
      x.beginPath(); x.moveTo(24, 17.5); x.lineTo(29, 15); x.lineTo(29, 25); x.lineTo(24, 22.5); x.closePath(); x.fill();
      x.fillStyle = color; x.beginPath(); x.arc(17.5, 20, 2.6, 0, 7); x.fill();
    }
    return { width: size, height: size, data: x.getImageData(0, 0, size, size).data };
  }

  function firstSymbolLayer() {
    const layers = map.getStyle().layers || [];
    const l = layers.find((l) => l.type === 'symbol');
    return l && l.id;
  }
  function vectorSource() {
    const src = map.getStyle().sources || {};
    return Object.keys(src).find((k) => src[k].type === 'vector');
  }

  function addAppLayers() {
    // Icons
    for (const k of Object.keys(COLORS)) if (!map.hasImage('cam-' + k)) map.addImage('cam-' + k, makeIcon(COLORS[k], k), { pixelRatio: 2 });

    // Terrain + hillshade
    if (!map.getSource('dem')) map.addSource('dem', { type: 'raster-dem', tiles: [DEM_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 14 });
    if (!map.getSource('dem-hs')) map.addSource('dem-hs', { type: 'raster-dem', tiles: [DEM_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 14 });
    const below = firstSymbolLayer();
    if (!map.getLayer('hills')) {
      const night = styleUrl() === STYLES.night;
      map.addLayer({ id: 'hills', type: 'hillshade', source: 'dem-hs', paint: { 'hillshade-exaggeration': night ? 0.35 : 0.25, 'hillshade-shadow-color': night ? '#000' : '#5a5040', 'hillshade-highlight-color': night ? '#3a4656' : '#fff' } }, below);
    }

    // 3D buildings: Liberty ships its own; the dark style needs one added.
    const vs = vectorSource();
    if (vs && !map.getLayer('building-3d') && !map.getLayer('cw-buildings')) {
      map.addLayer({
        id: 'cw-buildings', type: 'fill-extrusion', source: vs, 'source-layer': 'building', minzoom: 14,
        paint: {
          'fill-extrusion-color': '#2a323d',
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.85
        }
      }, below);
    }
    applyBuildings();

    // Cameras, clustered when zoomed out
    if (!map.getSource('cams')) map.addSource('cams', { type: 'geojson', data: toGeoJSON(cams), cluster: true, clusterMaxZoom: 10, clusterRadius: 42 });
    if (!map.getSource('zones')) map.addSource('zones', { type: 'geojson', data: zonesGeoJSON() });
    if (!map.getLayer('avg-zones')) {
      map.addLayer({ id: 'avg-zones-glow', type: 'line', source: 'zones', minzoom: 8, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#8b5cf6', 'line-width': 10, 'line-opacity': 0.18, 'line-blur': 4 } });
      map.addLayer({ id: 'avg-zones', type: 'line', source: 'zones', minzoom: 8, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#a78bfa', 'line-width': 2.5, 'line-dasharray': [2, 2] } });
    }
    if (!map.getLayer('cam-cluster')) {
      map.addLayer({ id: 'cam-cluster', type: 'circle', source: 'cams', filter: ['has', 'point_count'], paint: { 'circle-color': '#e4002b', 'circle-opacity': 0.92, 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 40, 24], 'circle-stroke-width': 2, 'circle-stroke-color': 'rgba(255,255,255,.85)' } });
      map.addLayer({ id: 'cam-cluster-n', type: 'symbol', source: 'cams', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-allow-overlap': true }, paint: { 'text-color': '#fff' } });
      map.addLayer({ id: 'cam-pt', type: 'symbol', source: 'cams', filter: ['!', ['has', 'point_count']], layout: { 'icon-image': ['concat', 'cam-', ['get', 'type']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.7, 14, 1, 17, 1.25], 'icon-allow-overlap': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport' } });
      map.addLayer({ id: 'cam-limit', type: 'symbol', source: 'cams', minzoom: 13, filter: ['all', ['!', ['has', 'point_count']], ['!=', ['get', 'limit'], '']], layout: { 'text-field': ['concat', ['to-string', ['get', 'limit']], ' km/h'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-offset': [0, 1.9], 'text-allow-overlap': false }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.5 } });
    }
    applyTerrain();
    if (map.setSky) { try { map.setSky({ 'sky-color': '#0d1a2b', 'horizon-color': '#24384f', 'fog-color': '#0c1015', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.4 }); } catch (e) { /* older engine */ } }
  }

  function applyTerrain() {
    if (!map || !map.getSource('dem')) return;
    try { map.setTerrain(S.terrain ? { source: 'dem', exaggeration: 1.25 } : null); } catch (e) { console.warn(e); }
    if (map.getLayer('hills')) map.setLayoutProperty('hills', 'visibility', S.terrain ? 'visible' : 'none');
  }
  function applyBuildings() {
    for (const id of ['building-3d', 'cw-buildings']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', S.buildings ? 'visible' : 'none');
  }

  let styleFallbackTimer = null;
  function setStyle(url) {
    map.setStyle(url);
    clearTimeout(styleFallbackTimer);
    if (url === STYLES.night) styleFallbackTimer = setTimeout(() => { if (!map.isStyleLoaded()) { toast('Night map is slow to load, switching to day map'); map.setStyle(STYLES.day); } }, 12000);
  }

  function initMap() {
    const last = LS.get('cw.view', null);
    map = new maplibregl.Map({
      container: 'map',
      style: styleUrl(),
      center: last ? last.c : [174.78, -40.9],
      zoom: last ? last.z : 4.8,
      pitch: last ? last.p : 0,
      bearing: last ? last.b : 0,
      maxPitch: 80,
      attributionControl: { compact: true },
      fadeDuration: 150,
      cooperativeGestures: false
    });
    map.on('style.load', () => { clearTimeout(styleFallbackTimer); addAppLayers(); });
    map.on('error', (e) => { if (e && e.error) console.warn('map', e.error.message || e.error); });

    // Stop following when the person moves the map themselves.
    const userMove = (e) => { if (e.originalEvent && driving && following) { following = false; updateRecenter(); } };
    map.on('dragstart', userMove);
    map.on('rotatestart', userMove);
    map.on('pitchstart', userMove);
    map.on('zoomstart', (e) => { if (e.originalEvent && e.originalEvent.type !== 'wheel' && driving && following) { /* pinch zoom while following is fine */ } });
    map.on('moveend', () => { const c = map.getCenter(); LS.set('cw.view', { c: [c.lng, c.lat], z: map.getZoom(), p: map.getPitch(), b: map.getBearing() }); });

    map.on('click', 'cam-cluster', (e) => {
      const f = e.features[0];
      map.getSource('cams').getClusterExpansionZoom(f.properties.cluster_id).then((z) => map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.5, duration: 600 })).catch(() => {});
    });
    map.on('click', 'cam-pt', (e) => { showCamPopup(e.features[0].properties.id); });
    for (const l of ['cam-pt', 'cam-cluster']) {
      map.on('mouseenter', l, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', l, () => (map.getCanvas().style.cursor = ''));
    }
    map.on('click', (e) => {
      if (!markMode) return;
      markMode = false; setChip('mark', null);
      addMine(e.lngLat.lat, e.lngLat.lng);
    });

    // My position marker
    const el = document.createElement('div');
    el.className = 'me';
    el.innerHTML = '<div class="pulse"></div><svg viewBox="0 0 34 34"><circle cx="17" cy="17" r="15" fill="#2a6df4" stroke="#fff" stroke-width="3"/><path d="M17 7l7 17-7-4-7 4z" fill="#fff"/></svg>';
    meMarker = new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' });
    const tEl = document.createElement('div');
    tEl.className = 'target';
    targetMarker = new maplibregl.Marker({ element: tEl, pitchAlignment: 'map' });
  }

  function showCamPopup(id) {
    const c = cams.find((x) => x.id === id);
    if (!c) return;
    if (popup) popup.remove();
    const d = fix ? G.distance(fix.lat, fix.lon, c.lat, c.lon) : null;
    const div = document.createElement('div');
    div.className = 'pop';
    div.innerHTML = '<div class="k" style="color:' + COLORS[c.type] + '">' + esc(G.TYPE[c.type] || 'Camera') + (c.limit ? ' · ' + esc(c.limit) + ' km/h' : '') + '</div>' +
      '<b>' + esc(c.name || G.TYPE[c.type]) + '</b>' + (c.region ? '<span>' + esc(c.region) + '</span>' : '') +
      (c.zone ? '<span>One end of an average-speed section</span>' : '') +
      (d != null ? '<span>' + esc(fmtDist(d)) + ' from you</span>' : '') +
      '<span>Source: ' + esc(c.src || 'You') + '</span>' +
      (c.type === 'custom' ? '<button type="button">Remove this spot</button>' : '');
    const btn = div.querySelector('button');
    if (btn) btn.addEventListener('click', () => { mine = mine.filter((m) => m.id !== id); LS.set('cw.mine.v1', mine); rebuildCams(); popup.remove(); toast('Removed'); });
    popup = new maplibregl.Popup({ offset: 18, maxWidth: '260px' }).setLngLat([c.lon, c.lat]).setDOMContent(div).addTo(map);
  }

  function addMine(lat, lon) {
    const c = { id: 'mine-' + Date.now(), lat, lon, type: 'custom', limit: null, dir: null, name: 'Marked ' + new Date().toLocaleDateString('en-NZ'), src: 'Marked by you' };
    mine.push(c); LS.set('cw.mine.v1', mine); rebuildCams();
    toast('Camera spot saved on this phone');
  }

  // ---------- Location ----------
  function startWatch() {
    if (!('geolocation' in navigator)) { toast('This browser has no location access'); return false; }
    if (watchId != null) return true;
    watchId = navigator.geolocation.watchPosition(onPosition, onGeoError, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
    return true;
  }
  function stopWatch() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; }

  function onGeoError(err) {
    if (err.code === 1) {
      toast('Location is off. Settings › Privacy › Location Services › Safari Websites › While Using');
      stopDrive();
    } else setChip('gps', 'Waiting for GPS…');
  }

  function onPosition(p) {
    if (sim) return; // a simulated drive is running
    handleFix({ lat: p.coords.latitude, lon: p.coords.longitude, speed: p.coords.speed, heading: p.coords.heading, acc: p.coords.accuracy, t: p.timestamp || Date.now() });
  }

  function handleFix(raw) {
    setChip('gps', raw.acc && raw.acc > 60 ? 'Weak GPS (±' + Math.round(raw.acc) + ' m)' : null);
    // Speed: use GPS speed when given, else derive it from the last fix.
    let v = raw.speed != null && raw.speed >= 0 ? raw.speed : null;
    let movedBrg = null;
    if (lastFixRaw) {
      const d = G.distance(lastFixRaw.lat, lastFixRaw.lon, raw.lat, raw.lon);
      const dt = (raw.t - lastFixRaw.t) / 1000;
      if (v == null && dt > 0.4 && dt < 10) v = d / dt;
      if (d > 6) movedBrg = G.bearing(lastFixRaw.lat, lastFixRaw.lon, raw.lat, raw.lon);
    }
    if (v != null) speedKmh = speedKmh == null ? v * 3.6 : speedKmh * 0.35 + v * 3.6 * 0.65;
    // Heading: trust it only while moving; otherwise keep the last good one.
    const moving = v != null && v > 1.8;
    if (moving && raw.heading != null && !isNaN(raw.heading) && raw.heading >= 0) heading = raw.heading;
    else if (moving && movedBrg != null) heading = movedBrg;
    else if (v != null && v < 0.5) { /* stopped: keep heading for display, but alerts treat it as unknown */ }
    const prev = fix;
    fix = { lat: raw.lat, lon: raw.lon, speed: v, heading: moving ? heading : null, t: raw.t };
    lastFixRaw = raw;

    renderSpeed();
    evaluateAlerts();
    if (!map || !meMarker) return; // map failed to start: alerts still run

    // Smoothly animate between fixes.
    const from = anim ? currentAnimPos() : prev ? { lat: prev.lat, lon: prev.lon, brg: map.getBearing() } : null;
    const dur = prev ? Math.min(Math.max(raw.t - prev.t, 300), 2000) : 0;
    anim = { from: from || { lat: fix.lat, lon: fix.lon, brg: map.getBearing() }, to: { lat: fix.lat, lon: fix.lon, brg: heading != null ? heading : map.getBearing() }, t0: performance.now(), dur };
    if (!meAdded) { meMarker.setLngLat([fix.lon, fix.lat]).addTo(map); meAdded = true; }
    if (heading != null) meMarker.setRotation(heading);
    if (!prev && following) map.jumpTo({ center: [fix.lon, fix.lat], zoom: 16, pitch: pitch3d ? 60 : 0, bearing: S.course && heading != null ? heading : 0 });
    if (!rafOn) { rafOn = true; requestAnimationFrame(tick); }
  }

  function currentAnimPos() {
    const k = anim.dur ? Math.min(1, (performance.now() - anim.t0) / anim.dur) : 1;
    const db = ((anim.to.brg - anim.from.brg + 540) % 360) - 180;
    return { lat: anim.from.lat + (anim.to.lat - anim.from.lat) * k, lon: anim.from.lon + (anim.to.lon - anim.from.lon) * k, brg: anim.from.brg + db * k };
  }

  let rafOn = false;
  function tick() {
    if (!driving || !anim) { rafOn = false; return; }
    const p = currentAnimPos();
    meMarker.setLngLat([p.lon, p.lat]);
    if (following) {
      const z = speedKmh == null ? 16.5 : speedKmh > 90 ? 15.2 : speedKmh > 60 ? 15.8 : 16.5;
      const zoom = map.getZoom() + (z - map.getZoom()) * 0.03;
      const brg = S.course && heading != null ? p.brg : map.getBearing() + (0 - map.getBearing()) * 0.1;
      map.jumpTo({ center: [p.lon, p.lat], bearing: brg, zoom, pitch: map.getPitch() + ((pitch3d ? 60 : 0) - map.getPitch()) * 0.08 });
    }
    requestAnimationFrame(tick);
  }

  // ---------- Alerts ----------
  function evaluateAlerts() {
    if (!fix) return;
    const stages = STAGES[S.stages];
    const near = G.nearestAhead(activeCams(), fix.lat, fix.lon, fix.heading, stages[0] + 400);

    // Forget cameras we have left well behind.
    for (const [id] of alerted) {
      const c = cams.find((x) => x.id === id);
      if (!c || G.distance(fix.lat, fix.lon, c.lat, c.lon) > stages[0] + 600) alerted.delete(id);
    }

    if (!near) { setStage(0, null); renderNext(null); return; }
    const stage = G.stageFor(near.dist, stages);
    renderNext(near);
    if (stage > 0) {
      const had = alerted.get(near.cam.id) || 0;
      if (stage > had) { alerted.set(near.cam.id, stage); announce(near, stage); }
    }
    setStage(stage, near);
  }

  function setStage(stage, near) {
    if (stage === currentStage && (near && near.cam) === currentTarget) return;
    currentStage = stage;
    currentTarget = near && near.cam;
    if (stage) document.body.dataset.stage = String(stage); else delete document.body.dataset.stage;
    if (!targetMarker) return;
    if (stage && near) targetMarker.setLngLat([near.cam.lon, near.cam.lat]).addTo(map);
    else targetMarker.remove();
  }

  function announce(near, stage) {
    if (window.Radio) window.Radio.duck(stage === 3 ? 3500 : 2500);
    if (S.sound) beep(stage);
    if (S.voice && 'speechSynthesis' in window) {
      const m = Math.round(near.dist / 50) * 50;
      const what = near.cam.type === 'redlight' ? 'Red light camera' : near.cam.type === 'average' ? 'Average speed camera' : near.cam.type === 'custom' ? 'Marked camera spot' : 'Speed camera';
      const lim = near.cam.limit ? ', limit ' + near.cam.limit : '';
      const u = new SpeechSynthesisUtterance(what + ', ' + m + ' metres' + (stage === 1 ? lim : ''));
      u.lang = 'en-NZ'; u.rate = 1.05;
      try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* ignore */ }
    }
    if (navigator.vibrate) navigator.vibrate(stage === 3 ? [200, 80, 200, 80, 200] : [150]);
  }

  // ---------- Sound ----------
  let ac = null;
  function unlockAudio() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iOS 17+: play even on silent
    } catch (e) { /* ignore */ }
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const o = ac.createOscillator(), g = ac.createGain();
      g.gain.value = 0.0001; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.05);
    } catch (e) { /* no audio */ }
    if ('speechSynthesis' in window) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* ignore */ } }
  }
  function beep(stage) {
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume();
    const n = stage, freq = [0, 880, 988, 1175][stage], len = stage === 3 ? 0.12 : 0.16, gap = stage === 3 ? 0.08 : 0.12;
    for (let i = 0; i < n; i++) {
      const t = ac.currentTime + i * (len + gap);
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
    }
  }

  // ---------- Screen awake ----------
  async function requestWake() {
    if (!S.wake || !driving) return;
    if ('wakeLock' in navigator) {
      try { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); return; } catch (e) { /* fall through */ }
    }
    setChip('wake', 'Set Auto-Lock to Never so the screen stays on');
    setTimeout(() => setChip('wake', null), 6000);
  }
  function releaseWake() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && driving && !wakeLock) requestWake(); });

  // ---------- Drive mode ----------
  function startDrive() {
    unlockAudio();
    if (!startWatch()) return;
    driving = true; following = true;
    $('go').classList.add('stop');
    $('go').innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span>Stop</span>';
    $('go').setAttribute('aria-label', 'Stop driving');
    setChip('gps', fix ? null : 'Finding your location…');
    updateRecenter();
    requestWake();
    if (anim && map && !rafOn) { rafOn = true; requestAnimationFrame(tick); }
    renderNext(null);
  }
  function stopDrive() {
    driving = false;
    stopWatch(); stopSim(); releaseWake();
    $('go').classList.remove('stop');
    $('go').innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg><span>Start</span>';
    $('go').setAttribute('aria-label', 'Start driving');
    setStage(0, null); setChip('gps', null);
    alerted.clear();
    speedKmh = null; renderSpeed();
    $('next').classList.add('idle');
    setSign(null); $('prog').style.width = '0';
    $('nextDist').textContent = 'Ready';
    $('nextName').textContent = cams.length + ' cameras on the map';
    updateRecenter();
  }

  // ---------- Simulated drive (to test alerts without driving) ----------
  function startSim() {
    const center = fix || (map ? (() => { const c = map.getCenter(); return { lat: c.lat, lon: c.lng }; })() : { lat: -36.85, lon: 174.76 });
    let target = null, best = Infinity;
    for (const c of activeCams()) { const d = G.distance(center.lat, center.lon, c.lat, c.lon); if (d < best) { best = d; target = c; } }
    if (!target) { toast('No cameras loaded yet'); return; }
    closeSheets();
    if (!driving) startDrive();
    stopWatch();
    const brg = Math.random() * 360;
    const start = G.destination(target.lat, target.lon, (brg + 180) % 360, 1100);
    const speed = 16.7; // 60 km/h
    let s = 0;
    sim = { timer: null };
    setChip('test', 'Test drive to ' + (target.name || G.TYPE[target.type]) + ' · tap to stop');
    lastFixRaw = null; fix = null;
    sim.timer = setInterval(() => {
      const p = G.destination(start[0], start[1], brg, s);
      handleFix({ lat: p[0], lon: p[1], speed, heading: brg, acc: 5, t: Date.now() });
      s += speed;
      if (s > 1500) { stopSim(); toast('Test drive finished'); if (driving) startWatch(); }
    }, 1000);
  }
  function stopSim() {
    if (!sim) return;
    clearInterval(sim.timer); sim = null; setChip('test', null);
    lastFixRaw = null; alerted.clear();
    if (driving) startWatch();
  }

  // ---------- Rendering ----------
  function fmtDist(m) { return m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1) + ' km' : Math.round(m / 10) * 10 + ' m'; }

  const CAM_GLYPH = '<svg viewBox="0 0 24 24"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h9A1.5 1.5 0 0 1 15 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 15.5z" fill="#0b0b0b"/><path d="M15 10.5l6-3v9l-6-3z" fill="#0b0b0b"/><circle cx="8" cy="12" r="2.2" fill="#fff"/></svg>';
  const RL_GLYPH = '<svg viewBox="0 0 30 30"><rect x="10" y="3" width="10" height="24" rx="3" fill="#0b0d10" stroke="#3a3f47"/><circle cx="15" cy="9" r="3" fill="#ff3045"/><circle cx="15" cy="15" r="3" fill="#f5b301"/><circle cx="15" cy="21" r="3" fill="#27d17f"/></svg>';
  function setSign(c) {
    const sign = $('nextSign');
    if (c && c.type === 'redlight') { sign.className = 'sign rl'; sign.innerHTML = RL_GLYPH; }
    else if (c && c.limit) { sign.className = 'sign'; sign.textContent = String(c.limit); }
    else if (c && c.type === 'average') { sign.className = 'sign avg'; sign.textContent = 'AVG'; }
    else { sign.className = 'sign'; sign.innerHTML = CAM_GLYPH; }
  }

  function renderSpeed() {
    const el = $('spd');
    el.textContent = speedKmh == null ? '--' : String(Math.round(speedKmh < 2 ? 0 : speedKmh));
    const frac = speedKmh == null ? 0 : Math.min(Math.max(speedKmh, 0) / 140, 1);
    $('ring').setAttribute('stroke-dasharray', (207 * frac).toFixed(1) + ' 277');
    $('ring').style.opacity = frac > 0 ? 1 : 0;
    const lim = currentTarget && currentTarget.limit;
    $('speed').classList.toggle('over', !!(lim && speedKmh && speedKmh > lim + 2));
  }

  function renderNext(near) {
    const box = $('next');
    if (!driving) return;
    if (!near) {
      box.classList.add('idle');
      setSign(null); $('prog').style.width = '0';
      $('nextDist').textContent = 'Clear road';
      $('nextName').textContent = fix ? 'Watching ' + activeCams().length + ' cameras' : 'Finding your location…';
      return;
    }
    box.classList.remove('idle');
    const c = near.cam;
    setSign(c);
    const far = STAGES[S.stages][0] + 400;
    $('prog').style.width = Math.round(Math.min(1, Math.max(0, 1 - near.dist / far)) * 100) + '%';
    const d = fmtDist(near.dist).split(' ');
    $('nextDist').innerHTML = esc(d[0]) + '<i>' + esc(d[1]) + '</i>';
    $('nextName').textContent = (G.TYPE[c.type] || 'Camera') + (c.name ? ' · ' + c.name : '');
    renderSpeed();
  }

  function renderDataNote() {
    const when = osm ? new Date(osm.at).toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' }) : 'not yet';
    const byType = { speed: 0, redlight: 0, average: 0, custom: 0 };
    for (const c of cams) byType[c.type] = (byType[c.type] || 0) + 1;
    $('stats').innerHTML = [[byType.speed, 'Speed'], [byType.redlight, 'Red light'], [byType.average, 'Avg speed']].map((x) => '<div><b>' + x[0] + '</b><span>' + x[1] + '</span></div>').join('');
    const extra = cams.filter((c) => c.src === 'OpenStreetMap').length;
    $('dataNote').innerHTML = 'From NZTA\u2019s official fixed camera list, updated ' + esc(NZTA.AS_OF) + '. ' +
      (byType.custom ? byType.custom + ' marked by you. ' : '') + (extra ? extra + ' extra from OpenStreetMap (checked ' + esc(when) + '). ' : '') +
      'Six cameras inside the Waterview Tunnel show as one.';
    if (!driving) $('nextName').textContent = cams.length + ' cameras on the map';
  }

  let tab = 'near';
  function rowHTML(c, right) {
    const tag = { speed: 'S', redlight: 'R', average: 'A', custom: '+' }[c.type] || 'S';
    return '<button class="row" data-id="' + esc(c.id) + '"><span class="badge" style="background:' + COLORS[c.type] + '">' + tag + '</span>' +
      '<span class="t"><b>' + esc(c.name || G.TYPE[c.type]) + '</b><span>' + esc(G.TYPE[c.type]) + (c.limit ? ' · ' + esc(c.limit) + ' km/h' : '') + (c.region ? ' · ' + esc(c.region) : '') + '</span></span>' +
      (right ? '<span class="d">' + esc(right) + '</span>' : '') + '</button>';
  }
  const matches = (c, q) => !q || ((c.name || '') + ' ' + (c.region || '') + ' ' + G.TYPE[c.type]).toLowerCase().includes(q);
  function renderList() {
    const q = $('q').value.trim().toLowerCase();
    if (tab === 'near') {
      const ref = fix || (map ? { lat: map.getCenter().lat, lon: map.getCenter().lng } : null);
      let list = cams.map((c) => ({ c, d: ref ? G.distance(ref.lat, ref.lon, c.lat, c.lon) : null }));
      list = list.filter((x) => matches(x.c, q));
      if (ref) list.sort((a, b) => a.d - b.d);
      const shown = list.slice(0, 60);
      const head = fix ? 'Nearest to you' : ref ? 'Nearest to the map centre' : 'All cameras';
      $('listMap').innerHTML = shown.length ? '<div class="region"><span>' + head + '</span><span>' + list.length + '</span></div><div class="group">' + shown.map((x) => rowHTML(x.c, x.d == null ? '' : fmtDist(x.d))).join('') + '</div>' : '<p class="empty">No cameras match.</p>';
    } else {
      const order = ['Northland', 'Auckland', 'Waikato', 'Bay of Plenty', 'Taranaki', "Hawke's Bay", 'Manawatu-Whanganui', 'Wellington', 'Canterbury', 'Otago', 'Southland'];
      const groups = {};
      for (const c of cams) if (matches(c, q)) (groups[c.region || 'Other'] = groups[c.region || 'Other'] || []).push(c);
      const keys = Object.keys(groups).sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
      $('listOff').innerHTML = keys.length ? keys.map((k) => '<div class="region"><span>' + esc(k) + '</span><span>' + groups[k].length + '</span></div><div class="group">' + groups[k].map((c) => rowHTML(c, '')).join('') + '</div>').join('') : '<p class="empty">No cameras match.</p>';
    }
  }

  const chips = {};
  function setChip(key, text) {
    if (text) chips[key] = text; else delete chips[key];
    $('chips').innerHTML = Object.keys(chips).map((k) => '<button class="chip' + (k === 'test' ? ' test' : k === 'wake' || k === 'gps' ? ' warn' : '') + '" data-chip="' + k + '">' + esc(chips[k]) + '</button>').join('');
  }
  let toastT = null;
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3200); }

  function updateRecenter() { $('recenter').classList.toggle('hide', !driving || following); }

  // ---------- Sheets ----------
  function openSheet(id) { closeSheets(); $(id).classList.add('show'); $('scrim').classList.add('show'); }
  function closeSheets() { document.querySelectorAll('.sheet.show').forEach((s) => s.classList.remove('show')); $('scrim').classList.remove('show'); }

  function syncSettingsUI() {
    $('sSound').checked = S.sound; $('sVoice').checked = S.voice; $('sRL').checked = S.redlight; $('sWake').checked = S.wake;
    $('sTerrain').checked = S.terrain; $('sBld').checked = S.buildings; $('sCourse').checked = S.course;
    document.querySelectorAll('#sStages button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.stages));
    document.querySelectorAll('#sStyle button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.style));
    $('stagesLbl').textContent = STAGES[S.stages].join(' m, ') + ' m before the camera';
    $('wakeLbl').textContent = 'wakeLock' in navigator ? 'While driving' : 'Not supported here: set Auto-Lock to Never';
    $('view3d').querySelector('span').textContent = pitch3d ? '3D' : '2D';
  }

  // ---------- Wire up ----------
  function bind() {
    $('go').addEventListener('click', () => (driving ? stopDrive() : startDrive()));
    $('recenter').addEventListener('click', () => {
      following = true; updateRecenter();
      if (fix) map.easeTo({ center: [fix.lon, fix.lat], zoom: 16, pitch: pitch3d ? 60 : 0, bearing: S.course && heading != null ? heading : 0, duration: 700 });
    });
    $('view3d').addEventListener('click', () => {
      pitch3d = !pitch3d; syncSettingsUI();
      if (!driving || !following) map.easeTo({ pitch: pitch3d ? 60 : 0, duration: 700 });
    });
    $('next').addEventListener('click', () => { if (currentTarget) { following = false; updateRecenter(); map.flyTo({ center: [currentTarget.lon, currentTarget.lat], zoom: 16.5, pitch: 60, duration: 1200 }); showCamPopup(currentTarget.id); } });
    $('listBtn').addEventListener('click', () => { openSheet('listSheet'); renderList(); });
    $('setBtn').addEventListener('click', () => { syncSettingsUI(); openSheet('setSheet'); });
    $('scrim').addEventListener('click', closeSheets);
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));
    $('q').addEventListener('input', renderList);
    document.querySelectorAll('#listSheet .seg button').forEach((b) => b.addEventListener('click', () => {
      tab = b.dataset.tab;
      document.querySelectorAll('#listSheet .seg button').forEach((x) => x.classList.toggle('on', x === b));
      $('listMap').hidden = tab !== 'near'; $('listOff').hidden = tab !== 'region';
      renderList();
    }));
    const pick = (e) => {
      const r = e.target.closest('.row'); if (!r) return;
      const c = cams.find((x) => x.id === r.dataset.id); if (!c) return;
      closeSheets(); following = false; updateRecenter();
      if (!map) return;
      map.flyTo({ center: [c.lon, c.lat], zoom: 16.5, pitch: 60, bearing: map.getBearing(), duration: 1600 });
      map.once('moveend', () => showCamPopup(c.id));
    };
    $('listMap').addEventListener('click', pick);
    $('listOff').addEventListener('click', pick);
    $('chips').addEventListener('click', (e) => { const c = e.target.closest('[data-chip]'); if (!c) return; if (c.dataset.chip === 'test') { stopSim(); toast('Test stopped'); } if (c.dataset.chip === 'mark') { markMode = false; setChip('mark', null); } });

    const toggle = (id, key, after) => $(id).addEventListener('change', (e) => { S[key] = e.target.checked; saveSettings(); if (after) after(); });
    toggle('sSound', 'sound', () => { if (S.sound) { unlockAudio(); beep(1); } });
    toggle('sVoice', 'voice');
    toggle('sRL', 'redlight', () => { alerted.clear(); evaluateAlerts(); });
    toggle('sWake', 'wake', () => (S.wake ? requestWake() : releaseWake()));
    toggle('sTerrain', 'terrain', applyTerrain);
    toggle('sBld', 'buildings', applyBuildings);
    toggle('sCourse', 'course');
    $('sStages').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.stages = b.dataset.v; saveSettings(); alerted.clear(); syncSettingsUI(); });
    $('sStyle').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const before = styleUrl(); S.style = b.dataset.v; saveSettings(); syncSettingsUI(); if (styleUrl() !== before) setStyle(styleUrl()); });
    $('refresh').addEventListener('click', () => loadOsmCameras(true));
    $('markHere').addEventListener('click', () => { if (!fix) { toast('Start a drive first so I know where you are'); return; } addMine(fix.lat, fix.lon); });
    $('markMap').addEventListener('click', () => { closeSheets(); markMode = true; setChip('mark', 'Tap the map where the camera is · tap here to cancel'); });
    $('testBtn').addEventListener('click', () => { unlockAudio(); startSim(); });
    $('clearMine').addEventListener('click', () => {
      if (!mine.length) { toast('You haven\u2019t marked any'); return; }
      const b = $('clearMine');
      if (b.dataset.armed) { mine = []; LS.set('cw.mine.v1', mine); rebuildCams(); toast('Your marked spots were deleted'); delete b.dataset.armed; b.textContent = 'Delete all cameras I marked'; }
      else { b.dataset.armed = '1'; b.textContent = 'Tap again to delete ' + mine.length; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Delete all cameras I marked'; }, 4000); }
    });
    $('introGo').addEventListener('click', () => { $('intro').classList.add('gone'); LS.set('cw.intro', 1); startDrive(); });
    $('introBrowse').addEventListener('click', () => { $('intro').classList.add('gone'); LS.set('cw.intro', 1); if (map && map.getZoom() < 6) map.flyTo({ center: [175.3, -37.8], zoom: 9.6, pitch: 50, bearing: -15, duration: 2500 }); });
  }

  window.addEventListener('error', (e) => toast('Something went wrong: ' + (e.message || 'unknown error')));

  // ---------- Boot ----------
  function boot() {
    if (!window.maplibregl) { document.body.innerHTML = '<p style="padding:24px">The map library didn\u2019t load. Check your connection and reload.</p>'; return; }
    if (LS.get('cw.intro', 0)) $('intro').classList.add('gone');
    bind();
    syncSettingsUI();
    setSign(null);
    rebuildCams();
    try { initMap(); }
    catch (e) {
      console.error(e);
      const why = /webgl/i.test(String(e && e.message)) ? '3D graphics are turned off in this browser' : String((e && e.message) || 'unknown error').slice(0, 80);
      const m = document.createElement('p'); m.id = 'mapfail';
      m.textContent = 'The map couldn\u2019t start here: ' + why + '. Camera alerts still work once you press Start.';
      document.body.appendChild(m);
    }
    loadOsmCameras(false);
    fetchLiveReports(); // hook, does nothing yet
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  boot();
})();
