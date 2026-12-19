/*
 * Stream player: plays an audio stream URL the user pastes in, while the map stays usable.
 * Accepts a direct stream, an HLS .m3u8 (Safari plays it natively), or a .pls / .m3u
 * playlist, which is read to find the real stream address.
 * The app is served over https, so browsers refuse http:// streams (mixed content).
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'cw.radio.url';
  const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  const audio = new Audio();
  audio.preload = 'none';
  audio.setAttribute('playsinline', '');
  let current = '';       // URL the user entered
  let triedShout = false; // retried with Shoutcast's "/;" path
  let wanted = false;     // the user wants it playing

  // iOS only lets a page set volume through the phone's buttons.
  const canVolume = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch (e) { return false; } })();

  const store = { get() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }, set(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* ignore */ } } };

  // A short silent sound, played inside the tap so iOS lets us start the real stream after an async lookup.
  const SILENT = (() => {
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44); let s = ''; b.forEach((x) => (s += String.fromCharCode(x))); return 'data:audio/wav;base64,' + btoa(s);
  })();

  function status(text, kind) { const el = $('rStatus'); el.textContent = text; el.className = 'rstat' + (kind ? ' ' + kind : ''); }
  function hostOf(u) { try { return new URL(u).host; } catch (e) { return u; } }
  function render() {
    const playing = !audio.paused && wanted;
    document.body.classList.toggle('radio-on', wanted);
    document.body.classList.toggle('radio-live', playing);
    $('rPlay').innerHTML = playing ? PAUSE : PLAY;
    $('rPlay').setAttribute('aria-label', playing ? 'Pause stream' : 'Play stream');
    $('rMiniPlay').innerHTML = playing ? PAUSE : PLAY;
    $('rMiniName').textContent = hostOf(current) || 'Radio';
  }

  // Check an address; returns an error sentence or ''.
  function problem(u) {
    let url;
    try { url = new URL(u); } catch (e) { return 'That doesn\u2019t look like a web address. It should start with https://'; }
    if (url.protocol === 'http:' && location.protocol === 'https:') return 'This stream uses http://, which iPhone blocks on secure sites like this one. Only https:// streams can play here.';
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'Only web streams (https://) can play here.';
    return '';
  }

  async function resolve(u) {
    const path = new URL(u).pathname.toLowerCase();
    if (!/\.(pls|m3u)$/.test(path)) return u; // direct stream or .m3u8
    let text;
    try {
      const res = await fetch(u, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      text = await res.text();
    } catch (e) {
      throw new Error('Couldn\u2019t open that playlist, because the station doesn\u2019t let other sites read it. Paste the stream address from inside the playlist instead.');
    }
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let found = null;
    for (const l of lines) {
      const m = /^File\d+\s*=\s*(.+)$/i.exec(l);
      if (m) { found = m[1]; break; }
      if (!l.startsWith('#') && !l.startsWith('[') && !/=/.test(l.split('/')[0])) { found = l; break; }
    }
    if (!found) throw new Error('That playlist has no stream address in it.');
    return new URL(found, u).href;
  }

  async function play(u) {
    u = u.trim();
    const bad = problem(u);
    if (bad) { status(bad, 'bad'); return; }
    current = u; store.set(u); wanted = true; triedShout = false;
    // Unlock playback inside the tap (iOS).
    audio.src = SILENT; audio.play().catch(() => {});
    status('Connecting\u2026');
    render();
    let src;
    try { src = await resolve(u); } catch (e) { wanted = false; audio.pause(); render(); status(e.message, 'bad'); return; }
    const bad2 = problem(src);
    if (bad2) { wanted = false; audio.pause(); render(); status('The playlist points to ' + hostOf(src) + ' over http://, which iPhone blocks here. Only https:// streams can play.', 'bad'); return; }
    if (!wanted) return;
    audio.src = src;
    audio.play().catch(() => { /* error event explains */ });
    if ('mediaSession' in navigator && window.MediaMetadata) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: hostOf(u), artist: 'Camera Watch NZ' }); } catch (e) { /* ignore */ }
    }
  }

  function stop() { wanted = false; audio.pause(); render(); status(current ? 'Paused' : ''); }

  audio.addEventListener('playing', () => { if (audio.src !== SILENT) { status('Live', 'ok'); render(); } });
  audio.addEventListener('waiting', () => { if (wanted && audio.src !== SILENT) status('Buffering\u2026'); });
  audio.addEventListener('pause', render);
  audio.addEventListener('error', () => {
    if (!wanted || audio.src === SILENT) return;
    // Shoutcast v1 servers send a web page to browsers unless the path is "/;".
    try {
      const url = new URL(audio.src);
      if (!triedShout && (url.pathname === '/' || url.pathname === '')) { triedShout = true; url.pathname = '/;'; audio.src = url.href; audio.play().catch(() => {}); return; }
    } catch (e) { /* ignore */ }
    wanted = false; render();
    status('That stream didn\u2019t play. Check the address is a live audio stream that starts with https://', 'bad');
  });

  // Called by the alert code: turn the stream down briefly where the browser allows it.
  let duckT = null, before = null;
  function duck(ms) {
    if (!canVolume || audio.paused) return;
    if (before == null) before = audio.volume;
    audio.volume = Math.max(0.05, before * 0.2);
    clearTimeout(duckT);
    duckT = setTimeout(() => { audio.volume = before; before = null; }, ms || 2500);
  }

  function open() { document.body.classList.add('radio-open'); if (!$('rUrl').value) $('rUrl').focus(); }
  function close() { document.body.classList.remove('radio-open'); }

  function init() {
    $('rUrl').value = current = store.get();
    if (!canVolume) { $('rVolRow').hidden = true; $('rVolNote').hidden = false; }
    $('radioBtn').addEventListener('click', () => (document.body.classList.contains('radio-open') ? close() : open()));
    $('rClose').addEventListener('click', close);
    $('rMini').addEventListener('click', (e) => { if (!e.target.closest('#rMiniPlay')) open(); });
    $('rMiniPlay').addEventListener('click', () => (audio.paused ? play(current) : stop()));
    $('rForm').addEventListener('submit', (e) => { e.preventDefault(); const u = $('rUrl').value; if (!audio.paused && u.trim() === current) stop(); else play(u); });
    $('rUrl').addEventListener('input', () => { const u = $('rUrl').value.trim(); status(/^http:\/\//i.test(u) ? problem(u) : '', 'bad'); });
    $('rVol').addEventListener('input', (e) => { audio.volume = e.target.value / 100; before = null; });
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.setActionHandler('play', () => play(current)); navigator.mediaSession.setActionHandler('pause', stop); } catch (e) { /* ignore */ }
    }
    render();
  }

  window.Radio = { duck, play, stop, problem };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
