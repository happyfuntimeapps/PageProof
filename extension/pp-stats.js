// How PageProof is doing (Settings › How PageProof is doing): a day-by-day record of what
// PageProof did on this computer. Every page that searches, checks or reads Google Drive adds
// to it with a few small calls:
//   PP_STATS.add('eng.google.n')          count something (by 1, or by n)
//   PP_STATS.time('chk.same', 340)        how long something took (ms)
//   PP_STATS.max('mem.page', 610)         the highest value of the day
//   PP_STATS.site('example.com', 'f')     a website that failed (f), was too slow (s) or blocked us (b)
//   PP_STATS.minute('running')            one minute of Keep searching in this state (runner.js)
//   PP_STATS.ran('google')                one search (or page read) on a site, for "searches between pauses"
//   PP_STATS.pause('google', 'robot', { ms: 3600000 })   a pause, cool-down, block or break (see below)
// Numbers only: never a photo's name, a client's name, a folder or a link. Websites are kept as
// their plain name (example.com), for the "Problems by website" list.
// Stored in the browser (storage.local "ppStats"), one entry per day, the last 31 days, about
// 10 KB a day. Pages write it at most every 15 seconds, one page at a time.
const PP_STATS = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const KEY = 'ppStats', KEEP = 31, SITES = 120;
  // Time buckets (ms): "usual" is worked out from these, without keeping every single time.
  const B = [50, 100, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000, 30000, 45000, 60000, 90000, 120000, 180000, 300000, 600000, Infinity];
  const pad = n => String(n).padStart(2, '0');
  const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const blank = () => ({ c: {}, t: {}, x: {}, k: {}, s: {} });
  let buf = blank(), dirty = false, timer = null;
  // 2026-12-02 (Ben: "how often we have to pause or take a break"): every pause, cool-down, robot
  // check, block or break, one line each, so Claude can tune the pace from the stats file. Kept
  // apart from the day numbers (storage.local "ppStats".pz): the last 31 days, at most 600 lines.
  // Each line: { at, src, kind, ms (how long it rests), since (searches on that site since its
  // last pause), n (how many in a row, or which time today), from/to (speed ladder seconds),
  // job (keep / new / fifty / credit), sp (the speed settings at that moment) }.
  let pz = { r: {}, p: [] };
  const PZ_KEEP = 600;

  const soon = () => { dirty = true; if (!timer) timer = setTimeout(() => { timer = null; flush(); }, 15000); };
  function add(k, n = 1) { if (!k || !n) return; buf.c[k] = (buf.c[k] || 0) + n; soon(); }
  function bucket(ms) { let i = 0; while (ms > B[i]) i++; return i; }
  function time(k, ms) {
    if (!k || !(ms >= 0) || ms > 864e5) return;
    const t = buf.t[k] || (buf.t[k] = { n: 0, s: 0, x: 0, h: [] });
    t.n++; t.s += Math.round(ms); t.x = Math.max(t.x, Math.round(ms));
    const b = bucket(ms); t.h[b] = (t.h[b] || 0) + 1;
    soon();
  }
  function max(k, v) { if (!k || !(v >= 0)) return; buf.x[k] = Math.max(buf.x[k] || 0, v); soon(); }
  // A website, as its plain name only (never the page or the picture address).
  function siteName(s) {
    try { s = /^https?:/i.test(s) ? new URL(s).hostname : String(s || ''); } catch (e) { return ''; }
    s = s.toLowerCase().replace(/^www\./, '');
    return /^[a-z0-9.-]{1,80}$/.test(s) && s.includes('.') ? s : '';
  }
  function site(s, kind) {
    const n = siteName(s); if (!n || !'fsb'.includes(kind)) return;
    const v = buf.s[n] || (buf.s[n] = { f: 0, s: 0, b: 0 }); v[kind]++; soon();
  }
  function minute(st, d = new Date()) {
    if (!st) return;
    const h = buf.k[d.getHours()] || (buf.k[d.getHours()] = {});
    h[st] = (h[st] || 0) + 1; soon();
  }

  // One search or page read on a site (google, yandex, bing, instagram.com, web, keep...).
  function ran(src, n = 1) { if (!src || !n) return; pz.r[src] = (pz.r[src] || 0) + n; soon(); }
  // The speed settings right now: Keep searching pace (and the speed ladder's seconds for this
  // site's lane), the big search speed, the computer setting and "while you use the PC".
  async function speedNow(src) {
    try {
      const st = await api.storage.local.get(['fcKeep', 'fcLadder', 'rsSettings', 'ppHw', 'ppWhileUsing']);
      const k = st.fcKeep || {}, L = st.fcLadder || {}, lane = src === 'google' ? 'g' : /^(yandex|bing)$/.test(src) ? 'f' : '';
      const sp = { keep: k.on ? k.pace || 'Steady' : 'off', big: (st.rsSettings || {}).speed || 'normal', pc: (st.ppHw || {}).choice || 'auto', use: st.ppWhileUsing || 'gentle' };
      if (k.on && (k.pace || 'Steady') === 'Faster' && k.ladder !== false) {
        const step = lane && L[lane] && typeof L[lane].step === 'number' ? L[lane].step : null;
        if (step != null) sp.lad = [120, 90, 60, 40, 30][step];
      }
      return sp;
    } catch (e) { return null; }
  }
  // A pause. kind: robot (rested after an "are you a robot" check), robotAsk (a search you watch
  // waited for you to tick the box), blank (Google sent a blank page: limiting), zeros / noAnswer (found nothing or no answer many times in a
  // row: rested as broken), slower (the speed ladder stepped down), 429 (too many requests),
  // guard (a website's robot guard or "access denied"), dayCap (the day's limit for that site),
  // or a Keep searching break (busy, using, offline, resting, allow, paused).
  function pause(src, kind, o = {}) {
    if (!src || !kind) return null;
    const ev = { at: o.at || Date.now(), src, kind, pre: pz.r[src] || 0 };
    if (o.ms > 0) ev.ms = Math.round(o.ms);
    for (const f of ['n', 'from', 'to']) if (o[f] != null) ev[f] = o[f];
    if (o.job) ev.job = String(o.job).slice(0, 12);
    if (o.site) { const s = siteName(o.site); if (s) ev.site = s; }
    pz.r[src] = 0; pz.p.push(ev);
    add('pz.' + src + '.' + kind);
    if (ev.ms) add('pz.' + src + '.min', Math.round(ev.ms / 60000));
    speedNow(src).then(sp => { if (sp) ev.sp = sp; });
    // Pauses are rare: saved within a few seconds (the background page may stop any moment).
    clearTimeout(timer); timer = setTimeout(() => { timer = null; flush(); }, 1500);
    return ev;
  }
  function mergeInto(D, b) {
    for (const [k, n] of Object.entries(b.c)) D.c[k] = (D.c[k] || 0) + n;
    for (const [k, t] of Object.entries(b.t)) {
      const o = D.t[k] || (D.t[k] = { n: 0, s: 0, x: 0, h: [] });
      o.n += t.n; o.s += t.s; o.x = Math.max(o.x, t.x);
      t.h.forEach((v, i) => { if (v) o.h[i] = (o.h[i] || 0) + v; });
      for (let i = 0; i < o.h.length; i++) if (o.h[i] == null) o.h[i] = 0;
    }
    for (const [k, v] of Object.entries(b.x)) D.x[k] = Math.max(D.x[k] || 0, v);
    for (const [h, m] of Object.entries(b.k)) { const o = D.k[h] || (D.k[h] = {}); for (const [s, n] of Object.entries(m)) o[s] = (o[s] || 0) + n; }
    for (const [s, v] of Object.entries(b.s)) { const o = D.s[s] || (D.s[s] = { f: 0, s: 0, b: 0 }); o.f += v.f; o.s += v.s; o.b += v.b; }
    const names = Object.keys(D.s);
    if (names.length > SITES) {
      names.sort((a, b) => (D.s[b].f + D.s[b].s + D.s[b].b) - (D.s[a].f + D.s[a].s + D.s[a].b));
      for (const n of names.slice(SITES)) delete D.s[n];
    }
    return D;
  }
  const locked = fn => (globalThis.navigator && navigator.locks ? navigator.locks.request('pp-stats', fn) : fn());
  async function flush() {
    if (!dirty) return;
    const b = buf; buf = blank(); dirty = false;
    const z = pz; pz = { r: {}, p: [] };
    clearTimeout(timer); timer = null;
    try {
      await locked(async () => {
        const st = (await api.storage.local.get(KEY))[KEY] || { v: 1, days: {} };
        st.days = st.days || {};
        const day = dayKey();
        st.days[day] = mergeInto(st.days[day] || blank(), b);
        for (const k of Object.keys(st.days).sort().slice(0, -KEEP)) delete st.days[k];
        if (z.p.length || Object.keys(z.r).length) {
          const P = st.pz || (st.pz = { run: {}, ev: [] });
          P.run = P.run || {}; P.ev = P.ev || [];
          // Searches since the last pause: what was counted before this page's buffer, plus this
          // page's searches up to the pause. Then the count starts again.
          for (const ev of z.p) { ev.since = (P.run[ev.src] || 0) + ev.pre; delete ev.pre; P.run[ev.src] = 0; P.ev.push(ev); }
          for (const [s, n] of Object.entries(z.r)) P.run[s] = (P.run[s] || 0) + n;
          const cut = Date.now() - KEEP * 864e5;
          P.ev = P.ev.filter(e => e.at >= cut).sort((a, b) => a.at - b.at);
          // Keep searching's breaks never push the search sites' pauses out: at most 250 of them.
          const kb = P.ev.filter(e => e.src === 'keep');
          if (kb.length > 250) { const drop = new Set(kb.slice(0, kb.length - 250)); P.ev = P.ev.filter(e => !drop.has(e)); }
          P.ev = P.ev.slice(-PZ_KEEP);
        }
        await api.storage.local.set({ [KEY]: st });
      });
    } catch (e) { /* a help page: never worth breaking a search for */ }
  }
  async function all() { await flush(); try { return (await api.storage.local.get(KEY))[KEY] || { v: 1, days: {} }; } catch (e) { return { v: 1, days: {} }; } }
  async function setMeta(name, v) {
    await locked(async () => {
      const st = (await api.storage.local.get(KEY))[KEY] || { v: 1, days: {} };
      st[name] = v; await api.storage.local.set({ [KEY]: st });
    });
  }
  // Several days added together (for 7 days / 30 days).
  function sum(days) { const D = blank(); for (const d of days) if (d) mergeInto(D, { c: d.c || {}, t: d.t || {}, x: d.x || {}, k: d.k || {}, s: d.s || {} }); return D; }
  // The usual time: the middle one (half took longer, half less), from the buckets.
  function usual(t) {
    if (!t || !t.n) return null;
    let seen = 0; const half = t.n / 2;
    for (let i = 0; i < B.length; i++) {
      const v = t.h[i] || 0;
      if (seen + v >= half) {
        const lo = i ? B[i - 1] : 0, hi = B[i] === Infinity ? Math.max(lo * 2, t.x) : B[i];
        return Math.round(Math.min(t.x, lo + (hi - lo) * ((half - seen) / Math.max(1, v))));
      }
      seen += v;
    }
    return Math.round(t.s / t.n);
  }
  const avg = t => (t && t.n ? Math.round(t.s / t.n) : null);
  // The page's own memory, once a minute (Chrome and Edge only), for "Computer strain".
  try {
    if (typeof document !== 'undefined' && globalThis.performance && performance.memory && typeof setInterval === 'function') {
      setInterval(() => { try { max('mem.page', Math.round(performance.memory.usedJSHeapSize / 1048576)); } catch (e) { /* gone */ } }, 60000);
    }
  } catch (e) { /* none */ }
  try { addEventListener('pagehide', () => { flush(); }); addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); } catch (e) { /* worker */ }
  // 4.125 (Ben, 2026-12-03): the last 20 times a search site was rested, with what PageProof saw
  // (the page address path and its first words, never a photo or client), so a wrong "robot
  // check" can be told from a real one. Shown in Copy details for support and the stats file.
  async function restLog(e) {
    if (!e || !api || !api.storage) return;
    try {
      const list = (await api.storage.local.get('ppRestLog')).ppRestLog || [];
      list.push({ at: Date.now(), ...e, top: String(e.top || '').replace(/\s+/g, ' ').slice(0, 140) });
      await api.storage.local.set({ ppRestLog: list.slice(-20) });
    } catch (err) { /* only for support */ }
  }
  // One line of the rest log in plain words.
  function restLine(r) {
    const WHERE = { keep: 'Keep searching', fifty: 'Daily batch', new: 'a search you started', credit: 'Credit search', news: 'Breaking News' };
    const how = r.why === 'nomatch' ? '"no matches" for ' + (r.n || 'several') + ' different photos in a row' : r.why === 'blank' ? 'blank page' + (r.again ? ' (still blank on a second look)' : '') : 'robot check' + (r.sorry ? ' (Google /sorry/ page)' : r.how === 'words' ? ' (robot words, no results)' : r.form || r.box ? ' (captcha box)' : '');
    return new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' · ' + (r.src || '?') + ' · ' + how + ' · in ' + (WHERE[r.where] || r.where || '?') + (r.path ? ' · ' + r.path : '') + (r.top ? ' · "' + r.top + '"' : '');
  }
  return { restLog, restLine, add, time, max, site, siteName, minute, ran, pause, speedNow, _pz: () => pz, flush, all, sum, usual, avg, dayKey, setMeta, B, _buf: () => buf };
})();
