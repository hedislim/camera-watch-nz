/* Pure geometry + camera-data helpers. No DOM, so they can be unit tested in Node. */
(function (root) {
  'use strict';
  const R = 6371000; // metres
  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;

  // Great-circle distance in metres.
  function distance(lat1, lon1, lat2, lon2) {
    const dLat = rad(lat2 - lat1);
    const dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  // Initial bearing from point 1 to point 2, 0..360 degrees (0 = north).
  function bearing(lat1, lon1, lat2, lon2) {
    const y = Math.sin(rad(lon2 - lon1)) * Math.cos(rad(lat2));
    const x = Math.cos(rad(lat1)) * Math.sin(rad(lat2)) - Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lon2 - lon1));
    return (deg(Math.atan2(y, x)) + 360) % 360;
  }

  // Smallest absolute difference between two headings, 0..180.
  function angleDiff(a, b) {
    const d = Math.abs(((a - b) % 360 + 540) % 360 - 180);
    return d;
  }

  // Move a point a distance (m) along a bearing (deg).
  function destination(lat, lon, brg, dist) {
    const d = dist / R;
    const b = rad(brg);
    const la1 = rad(lat);
    const lo1 = rad(lon);
    const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b));
    const lo2 = lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
    return [deg(la2), ((deg(lo2) + 540) % 360) - 180];
  }

  /*
   * Is a camera "ahead" of the driver?
   * - With a usable heading: the bearing to the camera must sit inside a cone
   *   around the heading. The cone widens as the camera gets close, because GPS
   *   jitter makes the bearing swing a lot in the last 100 m.
   * - Without a heading (stopped, or GPS gives none) every nearby camera counts.
   */
  function isAhead(dist, brgToCam, heading) {
    if (heading == null || isNaN(heading)) return true;
    const cone = dist < 80 ? 75 : dist < 200 ? 50 : 35;
    return angleDiff(brgToCam, heading) <= cone;
  }

  /*
   * If the camera carries a numeric OSM `direction` (the travel direction it
   * enforces), skip it when we are clearly driving the other way. Cameras with
   * no direction, or "both", are always kept.
   */
  function directionMatches(cam, heading) {
    if (heading == null || isNaN(heading)) return true;
    if (cam.dir == null || isNaN(cam.dir)) return true;
    return angleDiff(cam.dir, heading) <= 100;
  }

  // Nearest camera ahead within maxDist. Returns {cam, dist, brg} or null.
  function nearestAhead(cams, lat, lon, heading, maxDist) {
    let best = null;
    const dLat = maxDist / 111000;
    for (const c of cams) {
      if (Math.abs(c.lat - lat) > dLat) continue; // cheap pre-filter
      const d = distance(lat, lon, c.lat, c.lon);
      if (d > maxDist) continue;
      const b = bearing(lat, lon, c.lat, c.lon);
      if (!isAhead(d, b, heading)) continue;
      if (!directionMatches(c, heading)) continue;
      if (!best || d < best.dist) best = { cam: c, dist: d, brg: b };
    }
    return best;
  }

  // Which alert stage a distance falls in, given stage thresholds (descending), e.g. [500,300,100].
  // Returns 0 (none) .. stages.length (closest).
  function stageFor(dist, stages) {
    let s = 0;
    for (let i = 0; i < stages.length; i++) if (dist <= stages[i]) s = i + 1;
    return s;
  }

  const TYPE = {
    speed: 'Speed camera',
    redlight: 'Red-light camera',
    average: 'Average-speed camera',
    custom: 'My marked spot'
  };

  function typeFromTags(tags) {
    const e = (tags && (tags.enforcement || tags['camera:type'] || '')).toLowerCase();
    if (e.includes('traffic_signals') || e.includes('red')) return 'redlight';
    if (e.includes('average')) return 'average';
    return 'speed';
  }

  function parseDir(v) {
    if (v == null) return null;
    const n = parseFloat(String(v));
    if (!isNaN(n) && /^\s*-?\d+(\.\d+)?\s*$/.test(String(v))) return ((n % 360) + 360) % 360;
    const card = { N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 };
    const k = String(v).trim().toUpperCase();
    return k in card ? card[k] : null;
  }

  function parseSpeed(v) {
    if (!v) return null;
    const n = parseInt(String(v), 10);
    return isNaN(n) ? null : n;
  }

  /*
   * Turn an Overpass JSON response into a flat camera list.
   * Handles: nodes tagged highway=speed_camera, and type=enforcement relations
   * (their "device" member, or "from" member when there is no device).
   */
  function parseOverpass(json) {
    const els = (json && json.elements) || [];
    const nodes = new Map();
    for (const e of els) if (e.type === 'node') nodes.set(e.id, e);
    const out = [];
    const byNode = new Map();
    for (const e of els) {
      if (e.type !== 'node' || !e.tags || e.tags.highway !== 'speed_camera') continue;
      const cam = {
        id: 'osm-n' + e.id,
        lat: e.lat,
        lon: e.lon,
        type: typeFromTags(e.tags),
        limit: parseSpeed(e.tags.maxspeed),
        dir: parseDir(e.tags.direction),
        name: e.tags.name || e.tags.description || e.tags['addr:street'] || '',
        src: 'OpenStreetMap'
      };
      byNode.set(e.id, cam);
      out.push(cam);
    }
    for (const r of els) {
      if (r.type !== 'relation' || !r.tags || r.tags.type !== 'enforcement') continue;
      const members = r.members || [];
      const dev = members.find((m) => m.type === 'node' && m.role === 'device') || members.find((m) => m.type === 'node' && m.role === 'from');
      if (!dev) continue;
      const t = typeFromTags(r.tags);
      const limit = parseSpeed(r.tags.maxspeed);
      if (byNode.has(dev.ref)) {
        const c = byNode.get(dev.ref);
        if (t !== 'speed') c.type = t;
        if (!c.limit && limit) c.limit = limit;
        continue;
      }
      const n = nodes.get(dev.ref);
      if (!n) continue;
      const cam = {
        id: 'osm-r' + r.id,
        lat: n.lat,
        lon: n.lon,
        type: t,
        limit,
        dir: null,
        name: r.tags.name || r.tags.description || '',
        src: 'OpenStreetMap'
      };
      byNode.set(dev.ref, cam);
      out.push(cam);
    }
    return out;
  }

  // Merge lists, dropping any camera within `tol` metres of one already kept (earlier lists win).
  function mergeCameras(lists, tol) {
    const kept = [];
    for (const list of lists) {
      for (const c of list) {
        if (!isFinite(c.lat) || !isFinite(c.lon)) continue;
        const dup = kept.some((k) => Math.abs(k.lat - c.lat) < 0.001 && distance(k.lat, k.lon, c.lat, c.lon) < tol);
        if (!dup) kept.push(c);
      }
    }
    return kept;
  }

  // Inside New Zealand's main bounding box (plus Stewart Island)?
  function inNZ(lat, lon) {
    return lat < -33.8 && lat > -47.8 && lon > 165.8 && lon < 179.1;
  }

  const Geo = { distance, bearing, angleDiff, destination, isAhead, directionMatches, nearestAhead, stageFor, parseOverpass, mergeCameras, inNZ, TYPE, parseDir };
  if (typeof module !== 'undefined' && module.exports) module.exports = Geo;
  else root.Geo = Geo;
})(typeof self !== 'undefined' ? self : this);
