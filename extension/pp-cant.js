// "Could not check" (improvement picks 5 and 6, 2026-12-22).
//
// 1. The list: links Google put under "Exact matches" that PageProof could not compare, because the
//    page would not open or gave no picture. They used to disappear. Now each one is kept with the
//    reason (Copies found › Could not check) until you say "It is a copy" or "Not a copy".
// 2. The quiet tab: a page the background reader was refused is opened ONCE in a quiet tab of your
//    own browser, the way you would open it. Its pictures are compared with your client's photo. The
//    tab closes by itself.
//      - at most 40 pages a day, 3 a day per website, and only when that website is not resting,
//      - only while Keep searching is on, in its hours and not paused,
//      - if the website asks "are you a robot?" the tab closes at once and the website is left alone
//        for the rest of the day. PageProof never answers or gets around such a check.
//    A match goes to New like any other find. Nothing is ever answered or removed by itself.
// Loaded by the search page (adds links), the Keep searching tab (opens pages) and PageProof itself.
globalThis.PP_CANT = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const KEY = 'cantList', MOST = 400, DAY_MAX = 40, SITE_MAX = 3, GAP = 2 * 60000;
  const WHY = {
    blocked: 'The website turned PageProof away',
    rest: 'The website was being left alone for a while',
    noanswer: 'The page did not answer',
    noread: 'The page could not be read',
    nopics: 'No picture could be found on the page',
    picblocked: 'The website would not hand over its picture',
    signin: 'The post only shows to people who are signed in',
    small: 'Their picture is too small to compare',
    robot: 'The website asked "are you a robot?", so PageProof left it alone',
  };
  const stat = (k, n = 1) => { try { PP_STATS.add(k, n); } catch (e) { /* no stats here */ } };
  const siteOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const baseOf = u => { try { return FC.baseOf(siteOf(u)); } catch (e) { return siteOf(u); } };
  const social = u => !!(globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(siteOf(u)));
  const locked = fn => globalThis.navigator && navigator.locks ? navigator.locks.request('pp-cant', fn) : fn();
  const list = async () => (await FC.meta.get(KEY)) || [];
  // Changes the list under a lock (the search page and the Keep searching tab both write it).
  const change = fn => locked(async () => { const l = await list(), n = (await fn(l)) || l; await FC.meta.set(KEY, n.slice(0, MOST)); FC.touch('cant'); return n; });

  // Links of one finished search that could not be checked. kept: the addresses that became copies.
  async function add(photo, links, kept = []) {
    if (!photo || !photo.id || (!links.length && !kept.length)) return 0;
    const now = new Date().toISOString(), have = new Set(kept.map(l => l.key));
    let n = 0;
    await change(l => {
      let out = l.filter(x => x.photo !== photo.id || !have.has(x.key));     // checked after all
      const by = new Map(out.map(x => [x.id, x]));
      for (const k of links) {
        const id = photo.id + '|' + k.key;
        if (have.has(k.key)) continue;
        const old = by.get(id);
        if (old) { old.last = now; if (!old.q && WHY[k.cw]) old.why = k.cw; continue; }
        const th = String(k.thumb || '');
        const it = { id, photo: photo.id, name: photo.name || '', client: photo.client || '', url: k.url, key: k.key, site: k.site || siteOf(k.url), title: String(k.title || '').slice(0, 200), thumb: th.length <= 30000 ? th : '', img: k.img || '', engines: k.engines || [], why: WHY[k.cw] ? k.cw : 'noread', at: now, last: now };
        out.unshift(it); by.set(id, it); n++;
      }
      return out;
    });
    if (n) stat('cant.added', n);
    return n;
  }
  // Takes one off the list. Gives it back, so Undo can put it on again.
  async function drop(id) { let it = null; await change(l => { it = l.find(x => x.id === id) || null; return l.filter(x => x.id !== id); }); return it; }
  const back = it => it ? change(l => l.some(x => x.id === it.id) ? l : [it, ...l]) : null;

  // ---------------------------------------------------------------- the quiet tab
  const today = () => new Date().toDateString();
  async function dayState() { const s = (await api.storage.local.get('ppQuietPages')).ppQuietPages || {}; return s.day === today() ? s : { day: today(), n: 0, sites: {}, off: {}, last: s.last || 0 }; }
  const TRY = new Set(['blocked', 'rest', 'noanswer', 'noread', 'picblocked']);
  // The next page worth opening: the list first (newest first), then website Maybes whose page
  // could not be read when they were found.
  async function next(st) {
    const hidden = u => { try { return typeof RS_LISTS !== 'undefined' && RS_LISTS.isHidden(siteOf(u), u); } catch (e) { return false; } };
    const free = u => /^https?:/i.test(u || '') && !social(u) && !st.off[baseOf(u)] && (st.sites[baseOf(u)] || 0) < SITE_MAX && !(globalThis.PP_PACE && PP_PACE.resting(u)) && !hidden(u);
    const it = (await list()).find(x => !x.q && TRY.has(x.why) && free(x.url));
    if (it) return { kind: 'cant', it, url: it.url, photo: it.photo };
    const since = new Date(Date.now() - 14 * 864e5).toISOString();
    const c = (await FC.allCopiesSoft()).filter(x => x.status === 'new' && x.match === 'maybe' && x.onPage === 'unknown' && x.from === 'preview' && !x.qt && x.firstSeen > since && !/by hand/.test(x.by || '') && free(x.url))
      .sort((a, b) => (b.pct || 0) - (a.pct || 0))[0];
    return c ? { kind: 'copy', it: c, url: c.url, photo: c.photo } : null;
  }
  // Runs INSIDE the quiet tab: a robot check, a "page not found", or the page's own pictures.
  async function readPageInTab() {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const words = () => (document.title + '\n' + (document.body ? document.body.innerText : '')).slice(0, 3000);
    const robot = () => {
      const t = words(), short = (document.body ? document.body.innerText : '').length < 2500;
      if (document.querySelector('iframe[src*="challenges.cloudflare"], iframe[src*="captcha-delivery"], iframe[src*="geo.captcha"], #px-captcha, #challenge-form, #challenge-running, form#captcha-form')) return true;
      return short && /are you (a )?(robot|human)|not a robot|verify(ing)? (that )?you are (a )?human|just a moment|checking your browser|access (is )?(temporarily )?(denied|restricted)|pardon our interruption|press (&|and) hold|unusual (traffic|activity)|complete the security check|captcha/i.test(t);
    };
    if (robot()) return { robot: true };
    try { for (const i of document.querySelectorAll('img[loading="lazy"]')) i.loading = 'eager'; } catch (e) { /* fine */ }
    await wait(1500);
    if (robot()) return { robot: true };
    if (/^\W*(404|410)\b|page (was )?not found|page (doesn[’']t|does not) exist|no longer available/i.test(document.title)) return { gone: true };
    const out = [], junk = /(^data:|^blob:|\.svg(\?|$)|logo|icon|avatar|sprite|placeholder|blank|spacer|pixel|gravatar|emoji|badge|\/ads?\/)/i;
    const add = u => { try { const h = new URL(u, location.href).href; if (/^https?:/i.test(h) && !junk.test(h) && !out.includes(h)) out.push(h); } catch (e) { /* not an address */ } };
    const og = document.querySelector('meta[property="og:image:secure_url"], meta[property="og:image"], meta[name="twitter:image"]');
    if (og) add(og.getAttribute('content') || '');
    const side = 'aside, nav, footer, [class*="related" i], [class*="sidebar" i], [class*="recommend" i], [class*="comment" i], [class*="trending" i]';
    const main = document.querySelector('article, main, [role="main"]') || document.body;
    const imgs = [...(main ? main.querySelectorAll('img') : [])].filter(i => !i.closest(side)).map(i => ({ u: i.currentSrc || i.src, a: (i.naturalWidth || i.width || 0) * (i.naturalHeight || i.height || 0), w: i.naturalWidth || i.width || 0 }));
    for (const i of imgs.filter(i => i.w >= 200).sort((a, b) => b.a - a.a)) { if (out.length >= 7) break; add(i.u); }
    return { pics: out };
  }
  // A picture the website only gives to its own page is read from inside that page.
  async function picInTab(u) {
    try {
      const b = await (await fetch(u)).blob();
      if (!/^image\//.test(b.type) || b.size > 8e6) return '';
      return await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.onerror = () => r(''); f.readAsDataURL(b); });
    } catch (e) { return ''; }
  }
  async function picOf(tabId, u) {
    try {
      const r = await (typeof ppCalmFetch === 'function' ? ppCalmFetch(u, 'pic', { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) }) : fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) }));
      const b = r.ok ? await r.blob() : null;
      if (b && b.size > 4000 && !/html|json|text/.test(b.type)) return b;
    } catch (e) { /* only for its own page */ }
    try {
      const [x] = await api.scripting.executeScript({ target: { tabId }, func: picInTab, args: [u] });
      return x && x.result ? await (await fetch(x.result)).blob() : null;
    } catch (e) { return null; }
  }
  // Opens one page and compares it. Gives back { state: seen | none | robot | gone | noread | held | later }.
  async function openOne(j) {
    const photo = await FC.DB.get('photos', j.photo);
    if (!photo || photo.gone) return { state: 'gone' };
    let tab = null;
    PP_SOCIAL.halt.on = false;
    try {
      tab = await PP_SOCIAL.openQuiet(j.url, 25000, 'checking a page');
      await new Promise(r => setTimeout(r, globalThis.PP_CANT_WAIT ?? 3000));
      if (PP_SOCIAL.halt.on) return { state: 'held' };
      const [x] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: readPageInTab });
      const r = x && x.result;
      if (!r) return { state: 'noread' };
      if (r.robot) return { state: 'robot' };
      if (r.gone) return { state: 'pagegone' };
      const pics = [];
      for (const u of r.pics.slice(0, 6)) { if (PP_SOCIAL.halt.on) return { state: 'held' }; const blob = await picOf(tab.id, u); if (blob) pics.push({ img: u, blob }); }
      if (!pics.length) return { state: 'noread' };
      const m = await PP_WATCH.matchPics(photo, pics);
      return m === null ? { state: 'later' } : m.hit ? { state: 'seen', hit: m.hit } : m.n ? { state: 'none', n: m.n } : { state: 'noread' };
    } catch (e) { return { state: e && e.paced ? 'later' : 'noread' }; }
    finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
  }
  let busy = false;
  // One small step for the Keep searching tab.
  async function step() {
    if (busy || !globalThis.PP_SOCIAL || !PP_SOCIAL.openQuiet || !api.scripting) return null;
    busy = true;
    try {
      if ((await FC.keep()).quietPages === false || !(await FC.quietOK()).ok) return null;
      let st = await dayState();
      if (st.n >= DAY_MAX || Date.now() - (st.last || 0) < (globalThis.PP_CANT_GAP ?? GAP)) return null;
      const j = await next(st);
      if (!j) return null;
      const site = baseOf(j.url);
      st.n++; st.last = Date.now(); st.sites[site] = (st.sites[site] || 0) + 1;
      await api.storage.local.set({ ppQuietPages: st });
      const r = await openOne(j);
      if (r.state === 'held' || r.state === 'later') {               // paused, or the site or Drive has to wait: not counted
        st = await dayState(); st.n = Math.max(0, st.n - 1); st.sites[site] = Math.max(0, (st.sites[site] || 1) - 1); await api.storage.local.set({ ppQuietPages: st });
        return r;
      }
      stat('quiet.open'); stat('quiet.' + r.state);
      if (r.state === 'robot') {
        st = await dayState(); st.off[site] = 1; await api.storage.local.set({ ppQuietPages: st });
        if (globalThis.PP_PACE) await PP_PACE.rest(j.url, 'robot check');
      }
      await save(j, r);
      return r;
    } finally { busy = false; }
  }
  async function save(j, r) {
    const at = new Date().toISOString();
    if (j.kind === 'copy') {
      const c = await FC.DB.get('copies', j.it.id);
      if (!c || c.status !== 'new') return;
      c.qt = { at, s: r.state };
      if (r.hit) { const f = r.hit.f; Object.assign(c, { onPage: 'seen', img: r.hit.img, match: r.hit.v, pct: f.pct, inl: f.inl, tiles: f.tiles, str: f.str, mid: f.mid, from: 'page' }); }
      await FC.DB.put('copies', c); FC.touch('copies');
      return;
    }
    if (r.state === 'seen') {
      const f = r.hit.f, it = j.it;
      await FC_RULES.addFound(it.photo, it.url, r.hit.img, it.site, 0, { by: 'a page opened in a quiet tab', tag: { title: it.title, thumb: it.thumb, engines: it.engines, exact: true, match: r.hit.v, pct: f.pct, inl: f.inl, tiles: f.tiles, str: f.str, mid: f.mid, from: 'page', onPage: 'seen', via: 'quiet' } });
      await drop(it.id);
    } else if (r.state === 'none' || r.state === 'pagegone') await drop(j.it.id);   // read in full: a different photo, or no page any more
    else await change(l => { const x = l.find(y => y.id === j.it.id); if (x) { x.q = { at, s: r.state }; if (r.state === 'robot') x.why = 'robot'; } });
  }
  return { WHY, DAY_MAX, SITE_MAX, list, add, drop, back, step, next, dayState, social, readPageInTab, save };
})();
