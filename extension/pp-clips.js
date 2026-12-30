// Video search, part 2 (Ben's picks 10, 11, 12 and 14, 2026-12-30): search with PICTURES of a client's
// video, for the pages that never name them.
//
//  - A video is added by its link (cover, and frames when the page plays it) or by dropping the
//    original file in. A dropped file is only read here, on this computer: its frames are taken, the
//    video itself is never sent anywhere and never copied into PageProof.
//  - The best stills are ticked: sharp, not dark, not alike, not someone talking to the camera. The
//    user can tick others.
//  - The ticked stills go through PageProof's own picture search (Google Lens, Yandex, Bing) as a big
//    search in the Keep searching tab. revsearch.js checks every page's picture against the still and
//    hands the Same and Maybe ones to take() here: they go to Video search › Results, never to All copies.
// Kept: FC.meta 'vidClips:<client>' { clips: [...] } and 'vidPic:<clip>' { still: { b: Blob, w, h } }.
const PP_CLIPS = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const stat = (k, n = 1) => { try { PP_STATS.add(k, n); } catch (e) { /* no stats here */ } };
  const late = (p, ms, why = 'no answer') => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error(why)), ms))]);
  const locked = (name, fn) => globalThis.navigator && navigator.locks ? navigator.locks.request(name, fn) : fn();
  const BIG = 1280, TH = 240, SHOW = 8, PICK = 2, MOST = 300, PIC_DAYS = 400;

  // ================================================================ which post a link is
  // { net, post, url } or null. Short links (vm.tiktok.com, fb.watch) have no post number yet.
  function postOf(text) {
    let u; try { u = new URL(/^https?:/i.test(text) ? text : 'https://' + String(text).trim()); } catch (e) { return null; }
    const h = u.hostname.replace(/^(www|m|mobile|web)\./, '').toLowerCase(), p = u.pathname;
    let m;
    if (h === 'youtu.be' && (m = /^\/([\w-]{11})/.exec(p))) return { net: 'yt', post: m[1], url: 'https://www.youtube.com/watch?v=' + m[1] };
    if (h === 'youtube.com') {
      if ((m = /^\/(shorts|embed|live)\/([\w-]{11})/.exec(p))) return { net: 'yt', post: m[2], url: m[1] === 'shorts' ? 'https://www.youtube.com/shorts/' + m[2] : 'https://www.youtube.com/watch?v=' + m[2] };
      if (/^[\w-]{11}$/.test(u.searchParams.get('v') || '')) return { net: 'yt', post: u.searchParams.get('v'), url: 'https://www.youtube.com/watch?v=' + u.searchParams.get('v') };
      return null;
    }
    if (h === 'instagram.com' && (m = /\/(p|reel|reels|tv)\/([\w-]{5,})/.exec(p))) return { net: 'ig', post: m[2], url: 'https://www.instagram.com/' + (m[1] === 'reels' ? 'reel' : m[1]) + '/' + m[2] + '/' };
    if (h === 'tiktok.com' && (m = /\/@([\w.\-]+)\/video\/(\d+)/.exec(p))) return { net: 'tt', post: m[2], url: 'https://www.tiktok.com/@' + m[1] + '/video/' + m[2] };
    if (/^(vm|vt)\.tiktok\.com$/.test(h) || (h === 'tiktok.com' && /^\/t\//.test(p))) return { net: 'tt', post: '', url: u.href };
    if ((h === 'x.com' || h === 'twitter.com') && (m = /\/(\w{1,15})\/status\/(\d+)/.exec(p))) return { net: 'x', post: m[2], url: 'https://x.com/' + m[1] + '/status/' + m[2] };
    if (h === 'fb.watch') return { net: 'fb', post: '', url: u.href };
    if (h === 'facebook.com') {
      m = /\/(?:videos|reel)\/(?:[^/]+\/)?(\d{6,})/.exec(p); const id = m ? m[1] : /^\/watch/.test(p) ? u.searchParams.get('v') || '' : '';
      if (id) return { net: 'fb', post: id, url: /\/reel\//.test(p) ? 'https://www.facebook.com/reel/' + id : 'https://www.facebook.com/watch/?v=' + id };
      if (/^\/share\/[vr]\//.test(p)) return { net: 'fb', post: '', url: u.origin + p };
    }
    return null;
  }

  // ================================================================ pictures
  const canvas = (w, h) => new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  // Black bars around a vertical or wide video are not part of the picture. [x, y, w, h] of the rest.
  function bars(src, w, h) {
    const W = 96, H = 96, c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data;
    const dark = (i, row) => { let m = 0; for (let j = 0; j < 96; j++) { const o = (row ? i * W + j : j * W + i) * 4; m = Math.max(m, d[o] + d[o + 1] + d[o + 2]); } return m < 60; };
    const run = (row, back) => { let n = 0; while (n < 40 && dark(back ? 95 - n : n, row)) n++; return n; };
    const t = run(true, false), b = run(true, true), l = run(false, false), r = run(false, true);
    // Only bars on both sides count: a night sky at the top is not a bar.
    const y = t >= 4 && b >= 4 ? [t, b] : [0, 0], z = l >= 4 && r >= 4 ? [l, r] : [0, 0];
    return [w * z[0] / W, h * y[0] / H, w * (1 - (z[0] + z[1]) / W), h * (1 - (y[0] + y[1]) / H)];
  }
  // One picture (bitmap or video element) as a still: { b, w, h, th, m } with its measurements.
  async function still(src, w, h) {
    const [sx, sy, sw, sh] = bars(src, w, h), f = Math.min(1, BIG / Math.max(sw, sh)), c = canvas(sw * f, sh * f);
    c.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const m = measure(c), tf = Math.min(1, TH / Math.max(c.width, c.height)), t = canvas(c.width * tf, c.height * tf);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    const url = async b => { const r = new FileReader(); return new Promise(k => { r.onload = () => k(r.result); r.readAsDataURL(b); }); };
    return { b: await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), w: c.width, h: c.height, th: await url(await t.convertToBlob({ type: 'image/jpeg', quality: 0.75 })), m };
  }
  async function stillOf(blob) { const b = await createImageBitmap(blob); try { return await still(b, b.width, b.height); } finally { b.close && b.close(); } }
  // light = how bright, flat = how much it varies, sharp = fine detail, skin = how much of the middle
  // has skin colours, sig = a tiny grey copy to tell alike stills apart.
  function measure(c) {
    const W = 160, H = Math.max(40, Math.round(W * c.height / c.width)), k = canvas(W, H), x = k.getContext('2d', { willReadFrequently: true });
    x.drawImage(c, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H);
    let sum = 0, skin = 0, mid = 0;
    for (let i = 0, y = 0; y < H; y++) for (let q = 0; q < W; q++, i++) {
      const r = d[i * 4], gr = d[i * 4 + 1], b = d[i * 4 + 2]; sum += g[i] = 0.299 * r + 0.587 * gr + 0.114 * b;
      if (q > W * 0.2 && q < W * 0.8 && y > H * 0.1 && y < H * 0.9) { mid++; const cb = 128 - 0.169 * r - 0.331 * gr + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * gr - 0.081 * b; if (cb > 77 && cb < 127 && cr > 135 && cr < 173 && g[i] > 30) skin++; }
    }
    const light = sum / g.length; let v = 0, ls = 0, lv = 0, n = 0;
    for (const z of g) v += (z - light) ** 2;
    for (let y = 1; y < H - 1; y++) for (let q = 1; q < W - 1; q++) { const i = y * W + q, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W]; ls += l; lv += l * l; n++; }
    const s = canvas(16, 16), y = s.getContext('2d', { willReadFrequently: true }); y.drawImage(c, 0, 0, 16, 16);
    const e = y.getImageData(0, 0, 16, 16).data, sig = []; for (let i = 0; i < 256; i++) sig.push(Math.round(0.299 * e[i * 4] + 0.587 * e[i * 4 + 1] + 0.114 * e[i * 4 + 2]));
    return { light, flat: Math.sqrt(v / g.length), sharp: Math.sqrt(Math.max(0, lv / n - (ls / n) ** 2)), skin: skin / (mid || 1), sig };
  }
  const apart = (a, b) => { let n = 0; for (let i = 0; i < 256; i++) n += Math.abs(a.m.sig[i] - b.m.sig[i]); return n / 256; };
  // The best stills of a list [{ t, m, ... }], best first, with why the others are weaker.
  // At most `show` are kept, `pick` of them ticked (on).
  function choose(list, len, pick = PICK, show = SHOW) {
    const sh = list.map(x => x.m.sharp).sort((a, b) => a - b), mid = sh[sh.length >> 1] || 1;
    for (const x of list) {
      x.why = x.m.light < 18 || x.m.light > 243 || x.m.flat < 10 ? 'dark' : x.m.skin > 0.34 ? 'face' : x.m.sharp < mid * 0.55 ? 'blurry' : '';
      x.q = Math.sqrt(x.m.sharp) * Math.min(1, x.m.flat / 45) * ({ dark: 0.1, blurry: 0.4, face: 0.5 }[x.why] || 1);
    }
    const by = [...list].sort((a, b) => b.q - a.q), out = [], gap = Math.max(1, (len || 0) * 0.15);
    const far = (x, l, d) => l.every(o => apart(x, o) >= d);
    const on = [];
    for (const x of by) if (on.length < pick && x.why !== 'dark' && far(x, on, 12) && on.every(o => Math.abs(o.t - x.t) >= gap)) on.push(x);
    for (const x of by) if (on.length < pick && !x.why && !on.includes(x) && far(x, on, 7)) on.push(x);
    if (!on.length && by.length) on.push(by[0]);
    for (const x of on) out.push(x);
    for (const x of by) if (out.length < show && !out.includes(x) && x.why !== 'dark' && far(x, out, 7)) out.push(x);
    for (const x of out) x.on = on.includes(x);
    return out.sort((a, b) => a.t - b.t);
  }

  // ================================================================ a video file, read on this computer
  const waitFor = (el, ev, ms) => late(new Promise((k, no) => { el.addEventListener(ev, () => k(), { once: true }); el.addEventListener('error', () => no(new Error('cannot play')), { once: true }); }), ms, 'slow');
  async function framesOf(file, tick) {
    const v = document.createElement('video'), u = URL.createObjectURL(file);
    v.muted = true; v.preload = 'auto'; v.playsInline = true;
    try {
      const ready = waitFor(v, 'loadeddata', 20000); v.src = u; await ready;
      if (!v.videoWidth) throw new Error('cannot play');            // sound only, or a kind the browser cannot show
      let len = v.duration;
      if (!isFinite(len)) { const s = waitFor(v, 'seeked', 15000); v.currentTime = 1e7; await s; len = v.currentTime; }
      const n = Math.max(6, Math.min(28, Math.round(len * 1.5))), out = [];
      for (let i = 0; i < n; i++) {
        const t = Math.min(len * (i + 0.5) / n, Math.max(0, len - 0.05));
        const s = waitFor(v, 'seeked', 12000); v.currentTime = t; await s;
        out.push({ t, ...(await still(v, v.videoWidth, v.videoHeight)) });
        if (tick) tick(i + 1, n);
      }
      return { len, w: v.videoWidth, h: v.videoHeight, frames: out };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
  }

  // ================================================================ a video on a network
  // Runs INSIDE the post's quiet tab: its cover and title, and frames when the player gives them.
  async function readClipInTab() {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const meta = p => { const e = document.querySelector('meta[property="' + p + '"], meta[name="' + p + '"]'); return e ? e.content || '' : ''; };
    const out = { url: location.href, title: '', covers: [], frames: [], len: 0, wall: false };
    let v = null;
    for (let i = 0; i < 16; i++) {
      v = [...document.querySelectorAll('video')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] || null;
      if ((v && v.readyState >= 2) || (!v && i > 8 && meta('og:image'))) break;
      await wait(500);
    }
    out.title = (meta('og:title') || meta('twitter:title') || meta('og:description')).slice(0, 200);
    const put = u => { try { const x = new URL(u, location.href).href; if (/^https?:/.test(x) && !out.covers.includes(x)) out.covers.push(x); } catch (e) { /* not an address */ } };
    // The post's own number, so another post's cover further down the page is never taken.
    const id = (/(?:video|status|reel|reels|p|tv|videos)\/(?:[^/]+\/)?([\w-]{5,})/.exec(location.pathname) || [])[1] || '';
    for (const s of document.querySelectorAll('script#__UNIVERSAL_DATA_FOR_REHYDRATION__, script#SIGI_STATE')) {
      const t = s.textContent || '', at = id ? t.indexOf('"id":"' + id + '"') : -1, part = at >= 0 ? t.slice(at, at + 20000) : '';
      for (const k of ['originCover', 'cover']) { const m = new RegExp('"' + k + '":("https?:[^"]+")').exec(part); if (m) try { put(JSON.parse(m[1])); } catch (e) { /* not text */ } }
      const d = /"desc":("(?:[^"\\]|\\.)*")/.exec(part); if (d && !out.title) try { out.title = JSON.parse(d[1]).slice(0, 200); } catch (e) { /* not text */ }
    }
    if (v && v.poster) put(v.poster);
    if (meta('og:image')) put(meta('og:image'));
    if (v && v.readyState >= 1 && isFinite(v.duration) && v.duration > 0) {
      out.len = v.duration;
      try {
        v.muted = true; v.pause();
        for (const f of [0.12, 0.3, 0.5, 0.7, 0.88]) {
          const done = new Promise((k, no) => { v.addEventListener('seeked', () => k(), { once: true }); setTimeout(() => no(new Error('slow')), 4000); });
          v.currentTime = v.duration * f; await done;
          const z = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
          c.width = Math.round(v.videoWidth * z); c.height = Math.round(v.videoHeight * z); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          out.frames.push({ t: v.currentTime, d: c.toDataURL('image/jpeg', 0.9) });      // refused when the player is locked: the cover is enough
        }
      } catch (e) { /* the cover is enough */ }
    }
    out.wall = !out.covers.length && !out.frames.length;
    return out;
  }
  async function pic(url) {
    const r = await late(fetch(url, { credentials: 'omit' }), 20000);
    if (!r.ok) return null;
    const b = await late(r.blob(), 20000);
    return b.size > 1500 ? b : null;
  }
  async function fromYouTube(p, noTitle) {
    const at = (globalThis.PP_CLIPS_YT || 'https://i.ytimg.com/vi/') + p.post + '/', out = { title: '', covers: [], len: 0, frames: [] };
    const first = async l => { for (const n of l) { const b = await pic(at + n + '.jpg').catch(() => null); if (b) { const s = await stillOf(b).catch(() => null); if (s && Math.max(s.w, s.h) >= 200) return s; } } return null; };
    // A Short's own upright pictures first, then the usual ones, big before small.
    const c = await first([...(/\/shorts\//.test(p.url) ? ['oardefault'] : []), 'maxresdefault', 'sddefault', 'hqdefault']);
    if (c) out.covers.push(c);
    for (const i of [1, 2, 3]) { const s = await first(['maxres' + i, 'sd' + i, 'hq' + i]); if (s) out.frames.push({ t: i / 4, part: i, ...s }); }
    try { const i = !noTitle && !globalThis.PP_CLIPS_YT && (!globalThis.PP_PACE || await PP_PACE.turn(p.url, 20000)) ? await PP_SOCIAL.publicInfo(p.url) : null; if (i && i.post) out.title = i.post.caption.slice(0, 200); } catch (e) { /* the number will do */ }
    return out;
  }
  async function fromTab(p) {
    let tab = null, r = null;
    try {
      tab = await PP_SOCIAL.openQuiet(p.url, 30000, 'reading a video\'s cover');
      const [x] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: readClipInTab }), 60000);
      r = x && x.result;
    } catch (e) { if (e && e.paced) return { err: 'rest' }; r = null; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
    if (!r || r.wall) return { err: 'wall' };
    const out = { title: r.title, url: r.url, len: r.len, covers: [], frames: [] };
    for (const u of r.covers.slice(0, 3)) { const b = await pic(u).catch(() => null), s = b && await stillOf(b).catch(() => null); if (s && Math.max(s.w, s.h) >= 200) { out.covers.push(s); break; } }
    for (const f of r.frames) { const s = await stillOf(await (await fetch(f.d)).blob()).catch(() => null); if (s) out.frames.push({ t: f.t, ...s }); }
    return out.covers.length || out.frames.length ? out : { err: 'wall' };
  }

  // ================================================================ the videos of a client
  const key = id => 'vidClips:' + id;
  async function list(id) { return ((await FC.meta.get(key(id))) || {}).clips || []; }
  const change = (id, fn) => locked('pp-video-clips', async () => {
    const l = await list(id), out = await fn(l);
    let k = Array.isArray(out) ? out : l;
    // The big stills of old videos go first; the videos stay on the list.
    if (k.length > MOST) { k.sort((a, b) => b.at - a.at); for (const c of k.slice(MOST)) await FC.meta.del('vidPic:' + c.id); k = k.slice(0, MOST); }
    for (const c of k) if (!c.old && c.at < Date.now() - PIC_DAYS * 864e5) { c.old = 1; await FC.meta.del('vidPic:' + c.id); }
    await FC.meta.set(key(id), { clips: k }); FC.touch('video');
    return out;
  });
  const edit = (id, cid, fn) => change(id, l => { const c = l.find(x => x.id === cid); if (c) fn(c); });
  const pics = async cid => (await FC.meta.get('vidPic:' + cid)) || {};
  async function keep(id, info, covers, frames) {
    const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), ...info, stills: [] }, P = {};
    const put = (k, x, o) => { P[k] = { b: x.b, w: x.w, h: x.h }; c.stills.push({ s: k, th: x.th, ...o }); };
    if (covers[0]) put('cover', covers[0], { k: 'cover', on: true });
    // The cover is often one of the frames: that frame is not searched twice.
    const fr = covers[0] ? frames.filter(f => apart(f, covers[0]) >= 7) : frames;
    if (fr.length) choose(fr, info.len || 1).forEach((x, i) => put('s' + i, x, { k: 'still', t: x.part ? null : Math.round(x.t * 10) / 10, part: x.part || 0, on: x.on, why: x.why || '' }));
    await FC.meta.set('vidPic:' + c.id, P);
    await change(id, l => { l.unshift(c); });
    return c;
  }
  // { clip } | { had: clip } | { err: 'link' | 'rest' | 'wall' }
  async function addLink(id, text) {
    let p = postOf(text);
    if (!p) return { err: 'link' };
    const had = async q => q.post && (await list(id)).find(c => c.net === q.net && c.post === q.post);
    let h = await had(p); if (h) return { had: h };
    const r = p.net === 'yt' ? await fromYouTube(p) : await fromTab(p);
    if (r.err || !(r.covers.length || r.frames.length)) { stat('clips.nocover.' + p.net); await odd(p.net, r.err !== 'rest'); return { err: r.err || 'wall', net: p.net }; }
    await odd(p.net, false);
    if (r.url) { const q = postOf(r.url); if (q && q.net === p.net && q.post) p = q; }     // a short link, now with its number
    h = await had(p); if (h) return { had: h };
    const d = typeof PP_POSTDATE !== 'undefined' ? PP_POSTDATE.fromLink(p.url) : null;
    stat('clips.link.' + p.net); if (r.frames.length) stat('clips.frames.' + p.net);
    return { clip: await keep(id, { net: p.net, post: p.post, url: p.url, title: r.title || '', pub: d ? d.ms : 0, len: r.len || 0 }, r.covers, r.frames) };
  }
  // A video found on a client's account (pp-shelf.js), with the cover from the profile. YouTube's own
  // pictures need no page, so those come at once; the others get their stills when you press Search.
  async function fromShelf(id, info, cover) {
    const p = { net: info.net, post: info.post, url: info.url };
    let covers = [], frames = [];
    if (p.net === 'yt') { const r = await fromYouTube(p, true); covers = r.covers; frames = r.frames; }
    else if (cover) { const b = await pic(cover).catch(() => null), s = b && await stillOf(b).catch(() => null); if (s) covers = [s]; }
    if (!covers.length) return null;
    const d = info.pub || (typeof PP_POSTDATE !== 'undefined' && PP_POSTDATE.fromLink(p.url) || {}).ms || 0;
    return keep(id, { ...info, pub: d, len: 0, look: 1, ...(p.net === 'yt' ? {} : { thin: 1 }) }, covers, frames);
  }
  // The stills of a video that only has its cover so far. Never a reason not to search: the cover will do.
  async function fuller(id, cid) {
    const v = (await list(id)).find(x => x.id === cid);
    if (!v || !v.thin) return;
    const r = await fromTab({ net: v.net, post: v.post, url: v.url }).catch(() => ({ err: 'wall' }));
    if (r.err === 'rest') return;
    const P = await pics(cid), cov = r.covers && r.covers[0], out = [];
    const c0 = cov || (P.cover ? await stillOf(P.cover.b).catch(() => null) : null);
    if (cov && Math.max(cov.w, cov.h) > Math.max(P.cover.w, P.cover.h)) P.cover = { b: cov.b, w: cov.w, h: cov.h };
    const fr = (r.frames || []).filter(f => !c0 || apart(f, c0) >= 7);
    if (fr.length) choose(fr, r.len || 1).forEach((x, i) => { P['s' + i] = { b: x.b, w: x.w, h: x.h }; out.push({ s: 's' + i, th: x.th, k: 'still', t: Math.round(x.t * 10) / 10, part: 0, on: x.on, why: x.why || '' }); });
    await FC.meta.set('vidPic:' + cid, P);
    await edit(id, cid, x => { delete x.thin; x.len = r.len || x.len; if (!x.title && r.title) x.title = r.title; x.stills = [...x.stills.filter(s => s.k === 'cover'), ...out]; });
    if (out.length) stat('clips.frames.' + v.net);
  }
  // { clip } | { err: 'play' }
  async function addFile(id, file, tick) {
    let r;
    try { r = await framesOf(file, tick); } catch (e) { stat('clips.file.fail'); return { err: 'play' }; }
    if (!r.frames.length) return { err: 'play' };
    stat('clips.file');
    return { clip: await keep(id, { net: '', post: '', url: '', title: String(file.name || 'Video').replace(/\.\w{2,5}$/, '').slice(0, 120), pub: 0, len: r.len }, [], r.frames) };
  }
  async function remove(id, cid) {
    const c = (await list(id)).find(x => x.id === cid), p = await pics(cid);
    await change(id, l => l.filter(x => x.id !== cid)); await FC.meta.del('vidPic:' + cid);
    return async () => { await FC.meta.set('vidPic:' + cid, p); await change(id, l => { if (c) l.push(c); l.sort((a, b) => b.at - a.at); }); };
  }
  // A client taken off the list takes its videos along. Gives back what puts them back.
  async function removeAll(id) {
    const l = await list(id), P = []; for (const c of l) { P.push([c.id, await pics(c.id)]); await FC.meta.del('vidPic:' + c.id); }
    await FC.meta.del(key(id));
    return async () => { for (const [k, p] of P) await FC.meta.set('vidPic:' + k, p); if (l.length) await FC.meta.set(key(id), { clips: l }); };
  }
  // Early warning: a network whose videos give no picture several times in a row.
  async function odd(net, bad) {
    const o = (await api.storage.local.get('vidOdd').catch(() => ({}))).vidOdd || {}, k = 'clip.' + net;
    if (!bad && !o[k]) return;
    o[k] = bad ? (o[k] || 0) + 1 : 0;
    await api.storage.local.set({ vidOdd: o }).catch(() => {});
  }

  // ================================================================ searching
  const label = s => s.k === 'cover' ? 'cover' : s.t != null ? 'still at ' + clock(s.t) : 'still ' + (s.part || '');
  const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  // The ticked stills of these videos, as one big search. Gives back { job, n } or { err }.
  async function search(id, cids, tick) {
    const thin = (await list(id)).filter(x => x.thin && cids.includes(x.id));
    for (const [i, v] of thin.entries()) { if (tick) tick(i + 1, thin.length); await fuller(id, v.id).catch(e => console.warn('PageProof video stills:', e)); }
    const c = await PP_VIDEO.client(id), l = (await list(id)).filter(x => cids.includes(x.id)), out = [];
    for (const v of l) {
      const P = await pics(v.id);
      for (const s of v.stills.filter(x => x.on && P[x.s])) {
        if (out.length >= 50) break;
        const p = await RS_JOB.prepare(new File([P[s.s].b], (c.name + ', ' + label(s)).replace(/[\\/:*?"<>|]/g, ' ') + '.jpg', { type: 'image/jpeg' }), { vid: { client: id, clip: v.id, s: s.s } });
        if (!p.error) out.push(p);
      }
    }
    if (!out.length) return { err: 'none' };
    const job = await RS_JOB.create(out, { kind: 'video' });
    if (!job) return { err: 'sites' };
    const inIt = new Set(out.map(p => p.vid.clip));
    await change(id, a => { for (const v of a) if (inIt.has(v.id)) { v.job = job.id; v.jobAt = Date.now(); v.jobN = out.filter(p => p.vid.clip === v.id).length; v.jobDone = 0; } });
    await RS_JOB.open(job, { quiet: true });
    stat('clips.search'); stat('clips.pics', out.length);
    return { job: job.id, n: out.length };
  }
  // How far a video's search is: { s: '' | 'line' | 'now' | 'done' | 'failed', ... }. jobs = the searches already read.
  async function stateOf(v, jobs) {
    if (!v.job) return { s: v.did && Object.keys(v.did).length ? 'done' : '' };
    if (v.jobDone >= v.jobN) return { s: 'done' };
    let j = jobs.get(v.job);
    if (j === undefined) { j = await RS_DB.get('jobs', v.job).catch(() => null) || null; jobs.set(v.job, j); }
    if (!j) return { s: 'failed', why: 'gone' };
    const mine = j.pics.filter(p => p.vid && p.vid.clip === v.id), runs = mine.flatMap(p => Object.values(p.runs));
    const ended = runs.filter(r => !['wait', 'go', 'captcha'].includes(r.state)).length;
    if (j.finished && mine.every(p => p.ingested || !Object.values(p.runs).some(r => r.state === 'done'))) return { s: mine.some(p => p.ingested) ? 'done' : 'failed', why: 'rest' };
    return { s: j.started ? 'now' : 'line', done: ended, of: runs.length };
  }

  // One searched still's pages, handed over by the search (revsearch.js). links: Same and Maybe only.
  async function take(p, links, engines) {
    const { client: id, clip: cid, s } = p.vid, c = await PP_VIDEO.client(id);
    if (!c) return { fresh: 0 };
    const v = (await list(id)).find(x => x.id === cid), kind = s === 'cover' ? 'cover' : 'still';
    const ph = await FC.DB.get('clients', c.name).catch(() => null), okS = new Set([...(c.ok || []), ...((ph && ph.licensed) || [])].map(x => FC.baseOf(x)));
    const good = [], left = { own: 0, ok: 0 };
    for (const l of links) {
      const site = PP_VIDEO.hostOf(l.url);
      if (!site) continue;
      if (okS.has(FC.baseOf(site))) { left.ok++; continue; }
      const soc = PP_SOCIAL.isSocial(site);
      if (soc && await theirs(c, v, l)) { left.own++; continue; }
      good.push({ l, k: PP_VIDEO.linkKey(l.url), site, soc });
    }
    const read = []; let fresh = 0;
    await PP_VIDEO.resChange(id, r => {
      for (const { l, k, site, soc } of good) {
        let x = r.items[k];
        if (!x) {
          delete r.seen[k];                                  // a page read before that names nobody
          const d = soc && typeof PP_POSTDATE !== 'undefined' ? PP_POSTDATE.fromLink(l.url) : null;
          x = r.items[k] = { k, url: l.url, site, title: l.title || '', kind: '', tk: soc ? 'social' : '', at: Date.now(), st: 'new', src: [], ...(d ? { pub: d.ms } : {}) };
          fresh++; if (!soc) { x.need = 1; read.push(x); }
        }
        if (x.hand) { delete x.hand; stat('clips.hand'); }   // found by hand before: now PageProof has it too
        const th = [l.img, l.thumb].find(u => /^https?:/.test(u || '')) || (String(l.thumb || '').length < 30000 ? l.thumb : '') || '';
        x.pics = x.pics || {};
        x.pics[cid + ':' + s] = { v: l.verdict, pct: l.pct > 0 ? Math.round(l.pct) : 0, img: th, t: ((v && v.stills.find(q => q.s === s)) || {}).t ?? null, k: v && v.net ? kind : 'own' };
        const ks = Object.keys(x.pics); if (ks.length > 12) delete x.pics[ks[0]];
        x.src = [...new Set([...(x.src || []), ...(l.engines || []).map(e => e + ':pics:0')])].slice(0, 40);
        x.kind = PP_VIDEO.mergeKind(x.tk == null ? x.kind : x.tk, x.pics);
      }
    });
    const n = q => good.filter(g => g.l.verdict === q).length;
    await edit(id, cid, x => { (x.did || (x.did = {}))[s] = { at: Date.now(), eng: engines, same: n('same'), maybe: n('maybe') }; x.jobDone = (x.jobDone || 0) + 1; });
    stat('clips.done'); if (n('same')) stat('clips.hit'); stat('clips.same', n('same')); stat('clips.maybe', n('maybe')); if (left.own) stat('clips.own', left.own);
    // Their pages are read for the published date, the embed code and the credit, 3 at a time. What is
    // not reached (the page closed) is read later by PP_VIDEO.step.
    const lane = async () => { for (let x; (x = read.shift());) await PP_VIDEO.onePage(c, x).catch(e => console.warn('PageProof video page:', e)); };
    await Promise.all([lane(), lane(), lane()]);
    FC.touch('video');
    return { fresh };
  }
  // The client's own post or account is not a copy.
  async function theirs(c, v, l) {
    const p = postOf(l.url);
    if (v && v.post && p && p.net === v.net && p.post === v.post) return true;
    const hs = PP_VIDEO.allHandles(c).map(a => a.h.toLowerCase()), is = h => !!h && hs.includes(String(h).replace(/^.*\//, '').replace(/^@/, '').toLowerCase());
    const a = PP_SOCIAL.fromUrl(l.url);
    if (a && is(a.handle)) return true;
    const m = /\(@([\w.\-]{2,60})\)/.exec(l.title || '') || /@([\w.\-]{2,60})/.exec(l.title || '');
    if (m && is(m[1].replace(/\.+$/, ''))) return true;
    if (p && p.net === 'yt') { const w = await PP_VIDEO.ytWho(p.post).catch(() => null); if (w && (is(w.h) || (c.names || []).some(n => n.toLowerCase() === String(w.name).toLowerCase()))) return true; }
    return false;
  }

  // ================================================================ does it work?
  // For the Stats tab: O.clips. Counted from the results, so answers count too.
  async function numbers(ids, cut, items) {
    const O = { n: 0, files: 0, searched: 0, used: 0, stills: 0, by: {} }, row = () => ({ n: 0, only: 0, stolen: 0, licensed: 0, removed: 0, onlyStolen: 0 }), hit = new Set();
    for (const x of items) {
      const ks = [...new Set(Object.values(x.pics || {}).map(p => p.k || 'still'))];
      for (const [k, p] of Object.entries(x.pics || {})) if (p.v === 'same' && x.st !== 'removed') hit.add(k.split(':')[0]);
      for (const k of ks) { const o = O.by[k] || (O.by[k] = row()), only = ks.length === 1; o.n++; if (x.st !== 'new') o[x.st]++; if (only) { o.only++; if (x.st === 'stolen') o.onlyStolen++; } }
    }
    for (const id of ids) for (const v of await list(id)) if (v.at >= cut) { O.n++; if (!v.net) O.files++; const d = Object.keys(v.did || {}).length; if (d) { O.searched++; O.stills += d; if (hit.has(v.id)) O.used++; } }
    return O;
  }
  const FROM = { cover: 'Cover pictures', still: 'Stills from a link', own: 'Stills from a dropped-in video' };

  return { postOf, still, stillOf, measure, choose, framesOf, list, pics, edit, addLink, addFile, fromShelf, fuller, remove, removeAll, search, stateOf, take, numbers, FROM, label, clock };
})();
if (typeof module !== 'undefined') module.exports = PP_CLIPS;
