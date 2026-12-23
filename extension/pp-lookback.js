// Look back for photos that were in the paper (Ben's search pick 5, 2026-12-23).
// For each Breaking News client, Google is searched for the client's name and each of their news
// sites, one month at a time, from this month back to 3 years ago. Each article is read once, and
// the pictures with the client's credit are compared by fingerprint with that client's own photos.
// A photo that was in the paper gets the tag Published: if it was never searched it goes near the
// front of the line, and after that it is searched every 7 days (FC.paperPhoto).
//
// It runs in the Keep searching tab, only while Keep searching runs: at most 10 months of one client
// and site a day, 20 minutes apart. It stops for the day when Google asks "are you a robot?", waits
// while Google rests, and never runs beside the morning Breaking News search. Nothing is written to
// Drive, and no copy is ever answered.
//
// Kept in meta bnBack: { on, from 'YYYY-MM', done { month: [client|site] }, read, tagged, fresh,
//   seen, zero, day { d, n, tabs, stop }, last, cur { client, site, month, links [], i, tries }, open [] }
globalThis.PP_BACK = (() => {
  const KEY = 'bnBack', MONTHS = 36, A_DAY = 10, TABS_DAY = 10, GAP = 20 * 60000, OPEN_MAX = 3000, PER_STEP = 4, ZERO_WARN = 20;
  const stat = (k, n) => { if (typeof PP_STATS !== 'undefined') PP_STATS.add('bnback.' + k, n); };
  const pad = n => String(n).padStart(2, '0');
  const monthOf = (d, back = 0) => { const x = new Date(d.getFullYear(), d.getMonth() - back, 1); return x.getFullYear() + '-' + pad(x.getMonth() + 1); };
  async function state() {
    const s = (await FC.meta.get(KEY)) || {};
    return { on: s.on !== false, from: s.from || monthOf(new Date()), done: s.done || {}, read: s.read || 0, tagged: s.tagged || 0, fresh: s.fresh || 0, zero: s.zero || 0, day: s.day || {}, last: s.last || 0, cur: s.cur || null, open: s.open || [], openAt: s.openAt || 0 };
  }
  const save = async s => {
    const now = (await FC.meta.get(KEY)) || {};           // Pause pressed meanwhile stays pressed
    await FC.meta.set(KEY, { ...s, on: now.on !== false });
    FC.touch('bn');
  };
  async function setOn(on) { await FC.meta.set(KEY, { ...(await state()), on: !!on }); FC.touch('bn'); }
  const months = s => { const [y, m] = s.from.split('-').map(Number); return Array.from({ length: MONTHS }, (_, i) => monthOf(new Date(y, m - 1, 1), i)); };
  const pairs = cls => cls.filter(c => c.on && c.sites.length).flatMap(c => c.sites.map(site => ({ client: c.name, site, key: c.name + '|' + site })));
  // For the card: which months are done, and which one is being looked at.
  function progress(s, cls) {
    const ps = pairs(cls), ms = months(s).map(m => { const d = new Set(s.done[m] || []), n = ps.filter(p => d.has(p.key)).length; return { m, n, of: ps.length, done: !!ps.length && n === ps.length }; });
    return { months: ms, done: ms.filter(x => x.done).length, total: ms.length, now: ms.find(x => !x.done) || null, finished: !!ps.length && ms.every(x => x.done), quiet: s.zero >= ZERO_WARN };
  }
  function nextPair(s, cls) {
    const ps = pairs(cls);
    for (const m of months(s)) { const d = new Set(s.done[m] || []); const p = ps.find(x => !d.has(x.key)); if (p) return { ...p, month: m }; }
    return null;
  }
  const range = (month, now = new Date()) => {
    const [y, m] = month.split('-').map(Number), last = PP_NEWS.dayStr(new Date(y, m, 0)), yes = PP_NEWS.yesterday(now), first = month + '-01';
    return last < yes ? first + '..' + last : first <= yes ? first + '..' + yes : '';
  };
  // One credited picture: its fingerprint, and the client's own photo that looks the same (if any).
  async function pictureOf(img, client) {
    try {
      const blob = await PP_NEWS.get(img, 'blob', 15000);
      if (!blob || blob.size < 3000) return null;
      const look = await FC.lookHash(blob);
      return { look, hit: PP_WATCH.nearest(await PP_WATCH.looks(client), look, client) };
    } catch (e) { return null; }
  }
  async function tag(s, photo, url, day) {
    const p = await FC.DB.get('photos', photo), r = await FC.paperPhoto(photo, url, day);
    if (r !== 'new') return;
    s.tagged++; stat('tagged');
    if (p && !p.lastSearched) { s.fresh++; stat('fresh'); }
  }
  async function readOne(s, cl, l) {
    let html = '';
    try { html = await PP_NEWS.get(l.url, 'text', 20000); } catch (e) { html = ''; }
    if ((!html || html.length < 5000) && (s.day.tabs || 0) < TABS_DAY) { s.day.tabs = (s.day.tabs || 0) + 1; const t = await PP_NEWS.readInTab(l.url); if (t && t.length > html.length) html = t; }
    if (!html) { stat('pageFail'); return; }
    s.read++; stat('read');
    const a = PP_NEWS.readArticle(html, l.url, [cl]), mine = (a.per[cl.name] || { pics: [] }).pics.filter(p => !p.pool);
    for (const pic of mine) {
      const got = await pictureOf(pic.img, cl.name);
      if (!got) continue;
      stat('pics');
      if (got.hit) await tag(s, got.hit.photo, l.url, a.pub || '');
      else { s.open.push({ c: cl.name, look: got.look, url: l.url, day: a.pub || '' }); s.open = s.open.slice(-OPEN_MAX); }
    }
  }
  // Pictures that matched nothing are kept as fingerprints (not as pictures) and compared again once a
  // day: photos PageProof reads later (new ones, or ones without a preview inside) can still match.
  async function again(s) {
    const left = [];
    for (const o of s.open) { const hit = PP_WATCH.nearest(await PP_WATCH.looks(o.c), o.look, o.c); if (hit) await tag(s, hit.photo, o.url, o.day); else left.push(o); }
    s.open = left; s.openAt = Date.now();
  }
  // Not from 1 hour before to 2 hours after the morning Breaking News search.
  function nearMorning(c, now = new Date()) {
    if (!c.auto) return false;
    const [h, m] = c.time.split(':').map(Number), at = h * 60 + m, t = now.getHours() * 60 + now.getMinutes();
    return t > at - 60 && t < at + 120;
  }
  let busy = false;
  // One small step: read a few articles of the month at hand, or search the next month.
  async function step(now = new Date()) {
    if (busy || typeof PP_NEWS === 'undefined' || typeof PP_WATCH === 'undefined') return null;
    busy = true;
    try {
      const cls = await PP_NEWS.clients();
      if (!pairs(cls).length) return null;
      const s = await state();
      if (!s.on || !(await FC.quietOK()).ok || await PP_NEWS.runActive()) return null;
      const today = PP_NEWS.dayStr(now);
      if (s.day.d !== today) s.day = { d: today, n: 0, tabs: 0 };
      if (s.cur) {
        const cl = cls.find(c => c.name === s.cur.client && c.on);
        for (let k = 0; cl && k < PER_STEP && s.cur.i < s.cur.links.length; k++) { const l = s.cur.links[s.cur.i++]; await readOne(s, cl, l).catch(e => console.warn('PageProof look back:', e)); }
        if (!cl || s.cur.i >= s.cur.links.length) { if (cl) (s.done[s.cur.month] || (s.done[s.cur.month] = [])).push(s.cur.client + '|' + s.cur.site); s.cur = null; }
        await save(s);
        return { state: 'read' };
      }
      if (s.open.length && Date.now() - s.openAt > 864e5) { await again(s); await save(s); return { state: 'again' }; }
      if (s.day.stop || s.day.n >= A_DAY || Date.now() - s.last < (globalThis.PP_BACK_GAP ?? GAP) || nearMorning(await PP_NEWS.cfg(), now) || await FC.textResting('google')) return null;
      const next = nextPair(s, cls);
      if (!next) return { state: 'finished' };
      const span = range(next.month, now);
      if (!span) { (s.done[next.month] || (s.done[next.month] = [])).push(next.key); await save(s); return { state: 'read' }; }     // the 1st of a month: nothing to look at yet
      s.last = Date.now(); s.day.n++; await save(s);
      const g = await PP_NEWS.googleDay(cls.find(c => c.name === next.client), next.site, span);
      if (g.resting) { s.day.n--; await save(s); return { state: 'resting' }; }
      stat('search');
      if (g.robot) { s.day.stop = 1; stat('robot'); await save(s); return { state: 'robot' }; }
      if (g.why) {
        // Google could not be read: this month is tried again later, 3 times, then left out.
        const t = s.day.miss || (s.day.miss = {}), k = next.key + '|' + next.month; t[k] = (t[k] || 0) + 1; stat('noread');
        if (t[k] >= 3) { (s.done[next.month] || (s.done[next.month] = [])).push(next.key); stat('gaveUp'); }
        await save(s); return { state: 'noread' };
      }
      const seen = new Set(), links = g.links.filter(l => { const k = PP_NEWS.linkKey(l.url); return !seen.has(k) && seen.add(k); }).map(l => ({ url: l.url }));
      s.zero = links.length ? 0 : s.zero + 1; stat('links', links.length);
      s.cur = { client: next.client, site: next.site, month: next.month, links, i: 0 };
      await save(s);
      return { state: 'searched', links: links.length };
    } finally { busy = false; }
  }
  return { state, setOn, progress, months, nextPair, range, nearMorning, step, A_DAY, MONTHS };
})();
