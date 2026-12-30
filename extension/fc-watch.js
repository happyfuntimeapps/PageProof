// New tools (picks, 2026-11-24): Credit line search and the Watch list.
//
// 1. Credit line search. Now and then, in Keep searching's hours, PageProof asks Google (a normal
//    text search, in a quiet pinned tab of your browser) for pages that print a client's photo
//    credit, like "Photo: Harbor Times". Each page it lists is read without your cookies and its
//    pictures are compared with that client's photos. A match goes to New, tagged
//    "Found by credit search". Pages that name the client but show none of their photos are
//    listed on the Credit search page, to look at by hand. Each wording is searched at most once
//    a week, and never while Google is resting after a robot check (that is never got around).
//
// 2. Watch list. A site or social account with 2 or more copies marked Stolen is watched. Once a
//    week PageProof reads only its NEW posts (the site's news feed or sitemap, or the account's
//    newest posts in a quiet tab) and compares their pictures with every client's photos.
//    Old Stolen pages are never opened again.
//
// Both use the small "look" fingerprints every searched photo already has.
// Nothing is answered by itself and nothing is sent anywhere except normal visits to the pages.
const PP_WATCH = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const DAY = 864e5, WEEK = 7 * DAY;
  const CLOSE = 7;                     // how near two looks must be (out of 64) for the real photo check to look at them
  const late = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('no answer')), ms))]);
  const get = async (url, kind = 'text', ms = 15000) => { const r = await late(typeof ppCalmFetch === 'function' ? ppCalmFetch(url, kind) : fetch(url, { credentials: 'omit', redirect: 'follow' }), ms); if (!r.ok) throw new Error('answered ' + r.status); return kind === 'blob' ? r.blob() : r.text(); };
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const stat = (k, n) => { if (typeof PP_STATS !== 'undefined') PP_STATS.add(k, n); };
  // Time spent, so the stats can say whether each extra search is worth it.
  const PP_STATS_T = (k, t0) => { if (typeof PP_STATS !== 'undefined') PP_STATS.time(k, Date.now() - t0); };

  // ---------------------------------------------------------------- looks of your photos
  // Kept as two 32-bit numbers each, so a whole library compares fast.
  // Pick 4 (Ben, 2026-12-02): faster. Watching (any client) uses the fingerprint list the Whole
  // library check already keeps (FC.libLooks: two number arrays, shared by every page), instead of
  // reading all the photo records every 10 minutes. A credit search (one client) reads only that
  // client's photos. Kept for 10 minutes.
  let LOOKS = null;
  const BY = new Map();
  const toList = ps => ps.filter(p => p.look && !p.gone && p.look.length === 16).map(p => ({ id: p.id, client: p.client || '', a: parseInt(p.look.slice(0, 8), 16) >>> 0, b: parseInt(p.look.slice(8), 16) >>> 0 }));
  async function looks(client) {
    if (client) {
      const m = BY.get(client);
      if (m && Date.now() - m.at < 10 * 60000) return m.list;
      const list = toList(await FC.DB.by('photos', 'client', client));
      BY.set(client, { at: Date.now(), list });
      return list;
    }
    if (LOOKS && Date.now() - LOOKS.at < 10 * 60000) return LOOKS.list;
    let list;
    try { const L = await FC.libLooks(); list = { lib: true, a: L.a, b: L.b, n: L.n, id: L.id }; } catch (e) { list = toList(await FC.DB.all('photos')); }
    LOOKS = { at: Date.now(), list };
    return list;
  }
  const bits = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; };
  // The nearest photo to this look (only that client's photos when a client is given).
  function nearest(list, look, client) {
    const a = parseInt(look.slice(0, 8), 16) >>> 0, b = parseInt(look.slice(8), 16) >>> 0;
    let best = null, bd = 99;
    if (list && list.lib) {          // the whole library's kept fingerprint list (no client filter needed)
      let bi = -1;
      for (let i = 0; i < list.n; i++) { const d = bits((list.a[i] ^ a) >>> 0) + bits((list.b[i] ^ b) >>> 0); if (d < bd) { bd = d; bi = i; if (!d) break; } }
      return bi >= 0 && bd <= CLOSE ? { photo: list.id(bi), dist: bd } : null;
    }
    for (const p of list) {
      if (client && p.client !== client) continue;
      const d = bits((p.a ^ a) >>> 0) + bits((p.b ^ b) >>> 0);
      if (d < bd) { bd = d; best = p; if (!d) break; }
    }
    return best && bd <= CLOSE ? { photo: best.id, dist: bd } : null;
  }
  // The few nearest, nearest first.
  function nearFew(list, look, client, k) {
    const a = parseInt(look.slice(0, 8), 16) >>> 0, b = parseInt(look.slice(8), 16) >>> 0, out = [];
    const see = (photo, dist) => {
      if (dist > CLOSE || (out.length === k && dist >= out[k - 1].dist)) return;
      let i = out.length; while (i && out[i - 1].dist > dist) i--;
      out.splice(i, 0, { photo, dist }); if (out.length > k) out.pop();
    };
    if (list && list.lib) for (let i = 0; i < list.n; i++) { const d = bits((list.a[i] ^ a) >>> 0) + bits((list.b[i] ^ b) >>> 0); if (d <= CLOSE) see(list.id(i), d); }
    else for (const p of list) if (!client || p.client === client) see(p.id, bits((p.a ^ a) >>> 0) + bits((p.b ^ b) >>> 0));
    return out;
  }
  // One picture: downloaded (without your cookies), fingerprinted and compared.
  async function checkPic(img, list, client) {
    let blob;
    try { blob = await get(img, 'blob', 12000); } catch (e) { return { failed: true }; }
    if (!blob || blob.size < 4000 || blob.size > 15e6 || !/^image\//.test(blob.type || 'image/')) return {};
    let look;
    try { look = await FC.lookHash(blob); } catch (e) { return {}; }
    // 2026-12-23: the small fingerprint only says "maybe look here". Before a copy is added, the real
    // photo check (against the photo in Google Drive) must say Same or Maybe. Many photos can have
    // nearly the same fingerprint, so the 3 nearest are checked, not only the first.
    // wait = the check could not run now (Drive not reachable): the page is tried once more later.
    let maybe = null, wait = false;
    for (const hit of nearFew(list, look, client, 3)) {
      const ph = await FC.DB.get('photos', hit.photo);
      if (!ph || ph.gone) continue;
      const m = await matchPics(ph, [{ img, blob }]);
      if (!m || !m.n) { stat('look.noCheck'); wait = true; continue; }
      if (!m.hit) { stat('look.notSame'); continue; }
      const f = m.hit.f, r = { checked: true, hit, tag: { full: 1, match: m.hit.v, pct: f.pct, inl: f.inl, tiles: f.tiles, str: f.str, mid: f.mid, n: f.n } };
      if (m.hit.v === 'same') return r;
      maybe = maybe || r;
    }
    return maybe || { checked: true, hit: null, wait };
  }
  let LISTS_AT = 0;
  const skipSite = (site, url) => {
    try { if (typeof RS_LISTS !== 'undefined' && RS_LISTS.isHidden(site, url)) return true; } catch (e) { /* lists not loaded */ }
    return typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.isSocial(site);
  };

  // Approved for every client, and the adult and gambling lists (Ben, 2026-12-30: Credit search reads all the lists).
  const okAll = (site, url) => { try { return RS_LISTS.isAllowed(site, url); } catch (e) { return false; } };
  const badSite = site => { const b = typeof PP_BAD !== 'undefined' ? PP_BAD.of(site) : null; return !!b && (b.kind === 'adult' || b.kind === 'gamble'); };
  const leftOut = (site, url) => skipSite(site, url) || okAll(site, url) || badSite(site);

  // ================================================================ 1. Credit line search
  const DEFAULT_WORDS = ['"Photo: {name}"', '"Photo by {name}"', '"Credit: {name}"'];
  async function creditCfg() {
    const c = (await FC.meta.get('creditCfg')) || {};
    // usual (calm look): the wordings for every client without their own. Empty = the standard 3.
    const usual = (Array.isArray(c.usual) ? c.usual : []).map(x => String(x).trim()).filter(Boolean).slice(0, 8);
    return { on: c.on !== false, every: c.every || 15, weekly: c.weekly === true, clients: c.clients || {}, usual };
  }
  async function setCreditCfg(cfg) { await FC.meta.set('creditCfg', cfg); FC.touch('credit'); }
  async function creditState() {
    const s = (await FC.meta.get('creditState')) || { done: {}, queue: [], seen: {}, nomatch: [], log: [], found: 0, pages: 0 };
    // 4.64: a page that was being read when PageProof stopped (an update, the tab closed) goes back
    // to the front of the line, so it is not lost. Tried at most 3 times. (Only once it is clearly
    // not being read any more: 5 minutes.)
    if (s.cur && Date.now() - (s.cur.at || 0) > 5 * 60000) {
      const q = { ...s.cur.q, tries: (s.cur.q.tries || 0) + 1 };
      delete s.cur;
      if (q.tries <= 3 && !s.queue.some(x => x.url === q.url && x.client === q.client)) s.queue.unshift(q);
    }
    return s;
  }
  async function putCreditState(s) {
    // Keep it small: pages seen in the last 60 days, the last 200 pages with no match, last 60 runs.
    const cut = Date.now() - 60 * DAY;
    for (const [u, t] of Object.entries(s.seen)) if (t < cut) delete s.seen[u];
    s.nomatch = s.nomatch.slice(-200); s.log = s.log.slice(-60); s.queue = s.queue.slice(0, 150);
    // What each wording's pages turned out to be, last 30 days: [time, client + "\n" + wording, f|k|n|x].
    if (s.wlog) s.wlog = s.wlog.filter(x => x[0] > Date.now() - 30 * DAY).slice(-1500);
    await FC.meta.set('creditState', s); FC.touch('credit');
  }
  // The wordings for one client: the ones you typed, or the three usual ones.
  function wordsFor(cfg, name) {
    const c = cfg.clients[name] || {};
    const w = (c.words && c.words.length ? c.words : usualWords(cfg)).map(x => String(x).replace(/\{name\}/g, name).trim()).filter(Boolean);
    return [...new Set(w)].slice(0, 8);
  }
  const usualWords = cfg => cfg && cfg.usual && cfg.usual.length ? cfg.usual : DEFAULT_WORDS;
  // A wording as it is searched: quotes around it keep the words together.
  const quoteWord = t => { const x = String(t || '').trim().replace(/[“”]/g, '"').replace(/^"+|"+$/g, '').replace(/"/g, '').trim().slice(0, 80); return x ? '"' + x + '"' : ''; };
  // What each wording found in the last `days` days (and the pages it had read).
  function wordStats(s, days = 30) {
    const cut = Date.now() - days * DAY, out = {};
    for (const [at, key, how] of s.wlog || []) { if (at < cut) continue; const o = out[key] || (out[key] = { found: 0, known: 0, none: 0, pages: 0 }); o.pages++; if (how === 'f') o.found++; else if (how === 'k') o.known++; else if (how === 'n') o.none++; }
    return out;
  }
  const clientOn = (cfg, cl) => cl.searching !== false && (cfg.clients[cl.name] || {}).on !== false;
  // Improvement pick 11 (2026-12-22): four weeks of reading credited pages (50 or more) without one
  // new copy, and each wording is searched once a month instead of once a week. The first copy
  // found by a credit puts it back (s.slowAt is taken off), and so does "Keep it weekly".
  const SLOW_AFTER = 28 * DAY, MONTH = 28 * DAY, SLOW_PAGES = 50;
  function creditSlow(cfg, s, now = Date.now()) {
    if (cfg.weekly) { delete s.slowAt; return false; }
    const late = (s.wlog || []).filter(x => x[0] > now - SLOW_AFTER);
    if (late.some(x => x[2] === 'f')) { delete s.slowAt; return false; }
    if (s.slowAt) return true;
    let from = Infinity;
    for (const t of Object.values(s.seen || {})) if (t < from) from = t;
    if (from > now - SLOW_AFTER || late.length < SLOW_PAGES) return false;
    s.slowAt = now; stat('credit.monthly');
    return true;
  }
  // The next wording that is due (each one once a week, or once a month), least lately done first.
  async function nextWording(cfg, s) {
    const due = [], wait = creditSlow(cfg, s) ? MONTH : WEEK;
    for (const cl of await FC.DB.all('clients')) {
      if (!clientOn(cfg, cl)) continue;
      for (const w of wordsFor(cfg, cl.name)) {
        const k = cl.name + '\n' + w, t = s.done[k] || 0;
        if (Date.now() - t >= wait) due.push({ client: cl.name, words: w, key: k, t, pri: cl.priority ? 0 : 1 });
      }
    }
    due.sort((a, b) => a.t - b.t || a.pri - b.pri);
    return due[0] || null;
  }
  // The text search engines (2026-11-25: Google and Bing; a link both find is read once).
  const ENGINES = ['google', 'bing'];
  const ENG_NAME = { google: 'Google', bing: 'Bing' };
  // Each engine's address for a text search (newer than a month after the first search). Tests point it at a local page.
  const searchUrl = (q, first, eng) => (globalThis.PP_CREDIT_URL || ((q2, f, e) => e === 'bing'
    ? 'https://www.bing.com/search?q=' + encodeURIComponent(q2) + (f ? '' : '&filters=ex1%3a%22ez3%22')
    : 'https://www.google.com/search?q=' + encodeURIComponent(q2) + (f ? '' : '&tbs=qdr:m')))(q, first, eng);
  // Runs INSIDE the search tab: the result links, or a robot check.
  // 4.110: Google's result links are coded now (google.com/goto?url=<code>): the background is
  // asked where each one goes (it never opens the website), and those addresses are used.
  // 2026-12-10: o.host (Breaking News) = only the results whose shown address is on that news site
  // are worked out (fewer questions to Google, and its wait pages are followed for longer).
  async function readResultsInTab(eng, o) {
    o = o || {};
    const host = String(o.host || '').toLowerCase();
    const shown = a => ((a.querySelector('cite') || {}).textContent || a.textContent || '').toLowerCase();
    if (eng !== 'bing') {
      try {
        const api2 = globalThis.chrome || globalThis.browser;
        let coded = [...document.querySelectorAll('#search a[href], #rso a[href], a[href]')].filter(a => { try { const u = new URL(a.href); return /google\./.test(u.hostname) && (u.pathname === '/goto' || u.pathname === '/url') && !/^https?:/.test(u.searchParams.get('q') || u.searchParams.get('url') || ''); } catch (e) { return false; } });
        if (host) coded = coded.filter(a => a.querySelector('h3') && shown(a).includes(host));
        if (coded.length) {
          const map = (await api2.runtime.sendMessage({ type: 'rsGoto', urls: [...new Set(coded.map(a => a.href))].slice(0, 30), long: !!host })) || {};
          for (const a of coded) if (map[a.href]) a.setAttribute('href', map[a.href]);
        }
      } catch (e) { /* read what is there */ }
    }
    const body = (document.body ? document.body.innerText : '').slice(0, 4000);
    if (/\/sorry\/|\/challenge/.test(location.pathname) || document.querySelector('form#captcha-form, #recaptcha, iframe[src*="recaptcha"], iframe[src*="challenges.cloudflare"], #b_captcha')) return { robot: true, how: 'page', path: location.pathname, top: body.slice(0, 140) };
    // 4.125: robot words in the page text only count when the page has no results at all. A news
    // result that talks about "captcha" or "unusual traffic" is a result, not a robot check.
    const robotWords = /unusual traffic|not a robot|captcha|verify you are (a )?human/i.test(body);
    const out = [];
    const push = (u, title) => {
      if (!u || !/^https?:/.test(u) || out.some(x => x.url === u)) return;
      try { if (/(^|\.)(google|bing|microsoft|msn)\./.test(new URL(u).hostname)) return; } catch (e) { return; }
      out.push({ url: u, title: String(title || '').trim().slice(0, 160) });
    };
    // Bing wraps links in bing.com/ck/a?...&u=a1<base64>; the real address is inside.
    const unwrap = u => {
      try {
        const x = new URL(u);
        if (/google\./.test(x.hostname) && x.pathname === '/url') { const q = x.searchParams.get('q') || x.searchParams.get('url') || ''; if (/^https?:/.test(q)) return q; }
        if (/bing\.com$/.test(x.hostname) && x.pathname.startsWith('/ck/')) {
          const v = (x.searchParams.get('u') || '').replace(/^a1/, '').replace(/-/g, '+').replace(/_/g, '/');
          return atob(v + '==='.slice((v.length + 3) % 4));
        }
      } catch (e) { /* keep it */ }
      return u;
    };
    if (eng === 'bing') for (const a of document.querySelectorAll('#b_results li.b_algo h2 a, li.b_algo h2 a')) { push(unwrap(a.href), a.textContent); if (out.length >= 20) break; }
    else for (const h of document.querySelectorAll('#search a h3, #rso a h3, a h3')) { const a = h.closest('a'); push(a && unwrap(a.href), h.textContent); if (out.length >= 20) break; }
    if (!out.length && robotWords) return { robot: true, how: 'words', path: location.pathname, top: body.slice(0, 140) };
    // How many results the page showed (worked out or not), how many showed the news site's
    // address, and whether there is a next page: Breaking News reads the next page only then.
    const heads = eng === 'bing' ? [] : [...document.querySelectorAll('#search a h3, #rso a h3, a h3')].map(h => h.closest('a')).filter(Boolean);
    const more = eng === 'bing' ? !!document.querySelector('a.sb_pagN, a[title="Next page"]') : !!document.querySelector('#pnnext, a[aria-label="Next page"], a[aria-label="Next"]');
    // The search site itself says there is nothing (Video search): a page with no links and without
    // these words could not be read, and never counts as "nothing found".
    const none = !out.length && /did not match any documents|no results found for|there are no results for|no results containing all your search terms|did not match any (?:news |search )?results/i.test(body);
    return { links: out, none, n: heads.length, onHost: host ? heads.filter(a => shown(a).includes(host)).length : null, more };
  }
  // 4.127: text searches rest on their own (FC.textResting): a Lens rest counts too, but a text
  // search's robot check no longer rests Google Lens.
  async function engineResting(eng) {
    if (typeof FC !== 'undefined' && FC.textResting) return !!(await FC.textResting(eng));
    const r = (await api.storage.local.get('fcRest').catch(() => ({}))).fcRest || {};
    return (r[eng] || 0) > Date.now();
  }
  // Every engine resting after a robot check: nothing to search with.
  async function allResting() { for (const e of ENGINES) if (!(await engineResting(e))) return false; return true; }
  async function restEngine(eng) {
    const until = await FC.restText(eng, 'credit');
    stat('credit.robot'); stat('credit.robot.' + eng);
    if (typeof PP_STATS !== 'undefined') PP_STATS.pause(eng, 'robot', { ms: until - Date.now(), job: 'credit-text' });
  }
  // A link the same page under two spellings: compare without #, tracking bits and the end slash.
  const linkKey = u => { try { const x = new URL(u); x.hash = ''; for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ocid|msclkid)/i.test(k)) x.searchParams.delete(k); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + (x.search || '')).toLowerCase(); } catch (e) { return u; } };
  // when (a search by hand, Ben 2026-12-30): only pages from that long ago, the same dates as for video clients.
  const handUrl = (words, eng, when) => globalThis.PP_CREDIT_URL || typeof PP_VIDEO === 'undefined' ? searchUrl(words, when === 'any', eng) : PP_VIDEO.searchUrl(words, eng, when, 0);
  async function readEngine(eng, words, first, when) {
    let tab, res = null;
    try {
      tab = await PP_SOCIAL.openQuiet(when ? handUrl(words, eng, when) : searchUrl(words, first, eng));
      if (eng === 'google') await api.storage.local.set({ ppLastText: Date.now() }).catch(() => {});   // Video search keeps its distance from it
      await new Promise(r => setTimeout(r, 1200));
      const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: readResultsInTab, args: [eng] });
      res = r && r.result;
    } catch (e) { res = null; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
    return res;
  }
  // One wording on Google and Bing: the links go on the queue of pages to read, each page once.
  async function creditSearch(w, s) {
    if (typeof PP_SOCIAL === 'undefined' || !PP_SOCIAL.openQuiet || !api.scripting) return { why: 'no tabs here' };
    const first = !s.done[w.key];
    const by = new Map(), per = {}, used = [];
    let robots = 0, unread = 0;
    for (const eng of ENGINES) {
      if (await engineResting(eng)) continue;
      used.push(eng);
      if (w.hand && eng === 'google' && w.gap) await w.gap();
      const res = await readEngine(eng, w.words + (w.extra ? ' ' + w.extra : ''), first, w.when);
      if (typeof PP_STATS !== 'undefined') PP_STATS.ran(eng);
      if (!res) { unread++; stat('credit.fail.' + eng); continue; }
      if (res.robot) { robots++; if (typeof PP_STATS !== 'undefined' && PP_STATS.restLog) PP_STATS.restLog({ src: eng, why: 'robot', where: 'credit', how: res.how, path: res.path, top: res.top }); await restEngine(eng); continue; }
      per[eng] = (res.links || []).length;
      stat('credit.search.' + eng); stat('credit.links.' + eng, per[eng]);
      for (let l of res.links || []) {
        if (typeof FC !== 'undefined' && FC.cleanLink) l = FC.cleanLink(l);      // tracking tags off (2026-12-03)
        const k = linkKey(l.url);
        const had = by.get(k);
        if (had) { if (!had.engines.includes(eng)) had.engines.push(eng); } else by.set(k, { ...l, engines: [eng] });
      }
    }
    if (!used.length || robots + unread === used.length) {
      if (robots) return { robot: true, why: robots === used.length ? '' : 'the search sites could not be read' };
      return { why: used.length ? 'the search sites could not be read' : 'every search site is resting after a robot check' };
    }
    if (typeof RS_LISTS !== 'undefined' && Date.now() - LISTS_AT > 10 * 60000) { try { await RS_LISTS.load(); LISTS_AT = Date.now(); } catch (e) { /* use what is loaded */ } }
    const cl = await FC.DB.get('clients', w.client);
    const licensed = (cl && cl.licensed) || [];
    const own = ((typeof FC_RULES !== 'undefined' ? await FC_RULES.ownSites() : {})[w.client]) || [];
    const seenKeys = new Set([...Object.keys(s.seen).map(linkKey), ...s.queue.map(q => linkKey(q.url))]);
    let added = 0, both = 0;
    if (typeof PP_BAD !== 'undefined') await Promise.race([PP_BAD.prepare([...by.values()].map(l => hostOf(l.url)).filter(Boolean)), new Promise(q => setTimeout(q, 15000))]).catch(() => {});
    for (const l of by.values()) {
      if (l.engines.length > 1) both++;
      const site = hostOf(l.url);
      if (!site || seenKeys.has(linkKey(l.url))) continue;
      const base = FC.baseOf(site);
      if (leftOut(site, l.url) || licensed.some(x => FC.baseOf(x) === base) || own.some(x => FC.baseOf(x) === base)) continue;
      s.queue.push({ url: l.url, title: l.title, client: w.client, words: w.words, engines: l.engines, ...(w.hand ? { hand: 1 } : {}) }); added++;
      seenKeys.add(linkKey(l.url));
    }
    // A search by hand only counts as this week's when it looked at least as far as the weekly one does.
    if (!w.hand || (!w.solo && !w.extra && (w.when === 'any' || (!first && w.when !== 'w')))) s.done[w.key] = Date.now();
    s.log.push({ at: new Date().toISOString(), client: w.client, words: w.words + (w.extra ? ' ' + w.extra : ''), ...(w.hand ? { hand: 1 } : {}), links: by.size, added, per, both });
    stat('credit.search'); if (both) stat('credit.links.both', both);
    return { added, links: by.size, per, both, robot: robots > 0 };
  }
  // One page from the queue: its pictures compared with that client's photos.
  async function creditPage(q, s) {
    s.seen[q.url] = Date.now(); s.pages = (s.pages || 0) + 1;
    stat('credit.page'); if (q.hand) stat('credit.hand.page');
    let html;
    try { html = await get(q.url, 'text', 15000); } catch (e) { stat('credit.pageFail'); return 'fail'; }
    const list = await looks(q.client);
    const pics = FC_RULES.pagePics(html, q.url).slice(0, 8);
    let found = 0, known = 0, wait = false;
    for (const { img } of pics) {
      const r = await checkPic(img, list, q.client);
      stat('credit.pic');
      if (r.wait) wait = true;
      if (!r.hit) continue;
      if (await FC_RULES.addFound(r.hit.photo, q.url, img, hostOf(q.url), r.hit.dist, { by: 'a credit search for ' + q.words, tag: { via: 'credit', ...(q.hand ? { hand: 1 } : {}), ...r.tag } })) { found++; break; }
      known++;   // their photo is there, but this copy was already in Copies found
    }
    const note = how => { (s.wlog || (s.wlog = [])).push([Date.now(), q.client + '\n' + q.words, how]); };
    if (found) { s.found = (s.found || 0) + 1; delete s.slowAt; stat('credit.found'); note('f'); return 'found'; }
    if (known) { stat('credit.known'); note('k'); return 'known'; }
    if (wait && !q.again) { s.queue.push({ ...q, again: 1 }); return 'later'; }
    // Credit search full check (big batch #7): the quick look missed, so the page's pictures get
    // the full photo check against that client's photos from the 2 weeks before the article.
    try {
      const fh = await creditFull(q, html, pics);
      if (fh) { s.found = (s.found || 0) + 1; delete s.slowAt; stat('credit.found'); stat('credit.full.found'); note('f'); return 'found'; }
    } catch (e) { stat('credit.full.error'); console.warn('PageProof credit full check:', e); }
    stat('credit.none'); note('n');
    {
      const t = /<title[^>]*>([^<]{1,200})/i.exec(html);
      s.nomatch.push({ url: q.url, title: (q.title || (t && t[1]) || '').trim(), client: q.client, words: q.words, at: new Date().toISOString(), pics: pics.length });
      return 'none';
    }
  }
  // ---------------------------------------------------------------- credit full check (big batch #7)
  // When the article was published: its own published date, else today.
  function articleDay(html) {
    const pats = [/<meta[^>]+(?:property|name|itemprop)=["'](?:article:published_time|datePublished|pubdate|publishdate|date|og:published_time|parsely-pub-date|sailthru\.date)["'][^>]*content=["']([^"']+)/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["'](?:article:published_time|datePublished)["']/i,
      /"datePublished"\s*:\s*"([^"]+)"/i, /<time[^>]+datetime=["']([^"']+)/i];
    for (const re of pats) { const m = re.exec(html); const t = m && Date.parse(m[1]); if (t && t > Date.parse('2000-01-01') && t < Date.now() + 2 * DAY) return t; }
    return 0;
  }
  // When a photo was taken, from the date in its name or its folders ("11.18.26_Farrington",
  // "2026-11-18"), else its camera date (year and month only, so it is not used). 0 = not known.
  function photoDay(p) {
    const path = String(p.rel || p.id || '');
    let m = /(?:^|[^\d])(\d{1,2})[._-](\d{1,2})[._-](\d{2}|\d{4})(?:[^\d]|$)/.exec(path);
    if (m && +m[1] <= 12 && +m[2] <= 31) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return new Date(y, +m[1] - 1, +m[2]).getTime(); }
    m = /((?:19|20)\d{2})[._-](\d{1,2})[._-](\d{1,2})/.exec(path);
    if (m && +m[2] <= 12 && +m[3] <= 31) return new Date(+m[1], +m[2] - 1, +m[3]).getTime();
    return 0;
  }
  const FULL_DAYS = 14, FULL_MAX = 30, FULL_PICS = 4;
  let FULL_W = null;
  // One background checker (the same score-worker.js a search uses), so Keep searching stays smooth.
  function fullWorker() {
    if (FULL_W) return FULL_W;
    const w = new Worker(api.runtime.getURL('score-worker.js'));
    FULL_W = { w, n: 0, waits: new Map() };
    w.onmessage = e => { const r = FULL_W && FULL_W.waits.get(e.data.id); if (r) { FULL_W.waits.delete(e.data.id); r(e.data); } };
    return FULL_W;
  }
  function fullDone() { if (FULL_W) { try { FULL_W.w.terminate(); } catch (e) { /* gone */ } FULL_W = null; } }
  async function fullCheck(key, bmp) {
    const W = fullWorker(), id = ++W.n;
    return late(new Promise(r => { W.waits.set(id, r); W.w.postMessage({ type: 'check', id, key, bmp }, [bmp]); }), 30000);
  }
  // One photo against pictures already downloaded ([{ img, blob }]), for a page opened in a quiet tab
  // (pp-cant.js). { hit: { img, v, f } | null, n: compared }, or null when the photo can't be read now.
  // orig = the photo's picture when it is already at hand (its small preview, FC.doublesStep).
  async function matchPics(photo, pics, orig) {
    let A;
    try { A = await small(orig || await late(FC.fileFor(photo), 20000), 640); } catch (e) { return null; }
    const W = fullWorker(), key = 'qt' + photo.id;
    W.w.postMessage({ type: 'orig', key, bmp: A }, [A]);
    let n = 0, best = null;
    try {
      for (const p of pics) {
        let b;
        try { b = await small(p.blob, 640); } catch (e) { continue; }
        if (Math.min(b.width, b.height) < 80) { b.close && b.close(); continue; }
        const r = await fullCheck(key, b).catch(() => null);
        const f = r && r.out ? PP_VERDICT.fields(PP_VERDICT.fromWorker(r.out), 0) : null, v = f && PP_VERDICT.score(f);
        if (f) n++;
        if (v === 'same') { best = { img: p.img, v, f }; break; }
        if (v === 'maybe' && !best) best = { img: p.img, v, f };
      }
    } finally { W.w.postMessage({ type: 'forget', key }); }
    return { hit: best, n };
  }
  const small = async (blob, side) => {
    const b = await createImageBitmap(blob);
    const f = Math.min(1, side / Math.max(b.width, b.height));
    if (f >= 1) return b;
    const s = await createImageBitmap(b, { resizeWidth: Math.max(1, Math.round(b.width * f)), resizeHeight: Math.max(1, Math.round(b.height * f)), resizeQuality: 'high' });
    b.close && b.close();
    return s;
  };
  // Returns true when a copy was added.
  async function creditFull(q, html, pics) {
    if (typeof Worker === 'undefined' || typeof PP_VERDICT === 'undefined') return false;
    const day = articleDay(html) || Date.now();
    const from = day - FULL_DAYS * DAY, to = day + DAY;
    const photos = (await FC.DB.allThat('photos', p => p.client === q.client && !p.gone && /\.(jpe?g|png|webp)$/i.test(p.name || '')))
      .map(p => ({ p, d: photoDay(p) })).filter(x => x.d && x.d >= from && x.d <= to).sort((a, b) => b.d - a.d).slice(0, FULL_MAX).map(x => x.p);
    stat('credit.full');
    if (!photos.length) { stat('credit.full.noPhotos'); return false; }
    // The page's pictures, downloaded once (big enough to check).
    const theirs = [];
    for (const { img } of pics.slice(0, 8)) {
      if (theirs.length >= FULL_PICS) break;
      try {
        const blob = await get(img, 'blob', 12000);
        if (!blob || blob.size < 8000 || blob.size > 15e6) continue;
        const b = await small(blob, 640);
        if (Math.min(b.width, b.height) < 200) { b.close && b.close(); continue; }
        theirs.push({ img, b });
      } catch (e) { /* skip this picture */ }
    }
    if (!theirs.length) { stat('credit.full.noPics'); return false; }
    const t0 = Date.now();
    try {
      for (const ph of photos) {
        let A;
        try { A = await small(await late(FC.fileFor(ph), 20000), 640); } catch (e) { stat('credit.full.driveSlow'); continue; }
        const W = fullWorker(), key = 'cf' + ph.id;
        W.w.postMessage({ type: 'orig', key, bmp: A }, [A]);
        try {
          for (const t of theirs) {
            const copy = await createImageBitmap(t.b);
            const r = await fullCheck(key, copy).catch(() => null);
            stat('credit.full.pair');
            const f = r && r.out ? PP_VERDICT.fields(PP_VERDICT.fromWorker(r.out), 0) : null;
            const v = f && PP_VERDICT.score(f);
            if (v === 'same' || v === 'maybe') {
              if (await FC_RULES.addFound(ph.id, q.url, t.img, hostOf(q.url), 0, { by: 'a credit search for ' + q.words + ' (full photo check)', tag: { via: 'credit', ...(q.hand ? { hand: 1 } : {}), full: 1, match: v, pct: f.pct, inl: f.inl, tiles: f.tiles, str: f.str, mid: f.mid, n: f.n } })) return true;
              return false;   // already in Copies found
            }
          }
        } finally { W.w.postMessage({ type: 'forget', key }); }
        await new Promise(r => setTimeout(r, 200));   // gentle: a short rest between photos
      }
      return false;
    } finally {
      for (const t of theirs) try { t.b.close && t.b.close(); } catch (e) { /* freed */ }
      PP_STATS_T('credit.full.step', t0);
      fullDone();
    }
  }
  // One small step: a page from the queue, else (every `every` minutes) one Google search.
  async function creditStep(opts = {}) {
    const cfg = await creditCfg();
    if (!cfg.on && !opts.force) return false;
    if (!opts.force && await runActive()) return false;   // a "Search now" is running on the Credit search page
    const s = await creditState();
    if (s.queue.length) { const q = s.queue.shift(); s.cur = { q, at: Date.now() }; await putCreditState(s); await creditPage(q, s); delete s.cur; await putCreditState(s); return true; }
    if (!opts.force && Date.now() - (s.lastSearch || 0) < cfg.every * 60000) return false;
    if (await allResting()) return false;
    const w = opts.words ? { client: opts.client, words: opts.words, key: opts.client + '\n' + opts.words } : await nextWording(cfg, s);
    if (!w) return false;
    s.lastSearch = Date.now();
    const r = await creditSearch(w, s);
    await putCreditState(s);
    return !!r;
  }
  // "Search now" (2026-11-25): runs right there on the Credit search page, with its own progress,
  // not in the Keep searching tab. Every wording of that client is searched, then every page it listed
  // is read. Keep searching's own credit steps wait while it runs (a shared note with a heartbeat).
  const RUN_KEY = 'fcCreditRun';
  async function runActive() {
    const r = (await api.storage.local.get(RUN_KEY).catch(() => ({})))[RUN_KEY];
    return !!(r && !r.end && Date.now() - (r.beat || 0) < 90000);
  }
  async function runInfo() { return (await api.storage.local.get(RUN_KEY).catch(() => ({})))[RUN_KEY] || null; }
  let RUN = null;
  // Stop (calm look): the wording or page in hand is finished, then the search ends. Pages it
  // had listed but not read stay in line and are read later with the weekly searches.
  const STOP_KEY = 'fcCreditStop';
  async function creditStop() {
    if (RUN && !RUN.end) RUN.stop = true;
    await api.storage.local.set({ [STOP_KEY]: Date.now() }).catch(() => {});
    stat('credit.stopped');
  }
  const stopAsked = async r => r.stop || (((await api.storage.local.get(STOP_KEY).catch(() => ({})))[STOP_KEY] || 0) > r.start && (r.stop = true));
  // prev (4.64): a run that was cut off (an update closed its page): it carries on from the wording
  // it had reached, with its counts so far, then reads that client's pages still in line.
  // o: a search by hand of any client { words: the ones ticked, solo: the name on its own, extra, when }.
  const TEXT_GAP = 45000;
  async function creditRun(client, prev, o) {
    if (RUN && !RUN.end) return RUN;
    if (!prev && await runActive()) return null;      // (a cut-off run's own note still looks fresh)
    const cfg = await creditCfg();
    if (prev && prev.o) o = prev.o;
    o = { when: 'any', extra: '', ...(o || {}) };
    let words = (o.words && o.words.length ? o.words : wordsFor(cfg, client)).slice(0, 9);
    const solo = '"' + client + '"';
    if (!prev) { stat('credit.now'); stat('credit.hand.when.' + o.when); }
    const r = RUN = prev ? { ...prev, client, beat: Date.now(), now: '', end: 0, resumed: (prev.resumed || 0) + 1, words: words.length }
      : { client, start: Date.now(), beat: Date.now(), phase: 'search', words: words.length, wDone: 0, now: '', links: 0, pages: 0, read: 0, found: 0, known: 0, failed: 0, nomatch: 0, per: {}, both: 0, end: 0, why: '', o };
    if (prev) words = prev.phase === 'read' ? [] : words.slice(Math.min(prev.wDone || 0, words.length));
    const save = async () => { r.beat = Date.now(); await api.storage.local.set({ [RUN_KEY]: { ...r } }).catch(() => {}); };
    if (!prev) await api.storage.local.remove(STOP_KEY).catch(() => {});
    await save();
    const tick = setInterval(save, 20000);
    // Google text searches keep the same distance from each other as the ones for video clients.
    const gap = async () => {
      if (globalThis.PP_CREDIT_URL || globalThis.PP_VIDEO_GAP != null) return;
      const last = (await api.storage.local.get('ppLastText').catch(() => ({}))).ppLastText || 0, till = Math.min(Date.now() + 90000, last + TEXT_GAP + Math.random() * 45000);
      if (till <= Date.now()) return;
      r.waitUntil = till; await save();
      while (Date.now() < till && !(await stopAsked(r))) await new Promise(q => setTimeout(q, 500));
      r.waitUntil = 0;
    };
    try {
      for (const w of words) {
        if (await stopAsked(r)) break;
        if (typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.halt && PP_SOCIAL.halt.on && !(await api.storage.local.get('fcPause')).fcPause) PP_SOCIAL.halt.on = false;
        if (await allResting()) { r.why = 'robot'; break; }
        r.now = w; await save();
        const st = await creditState();
        const res = await creditSearch({ client, words: w, key: client + '\n' + w, hand: 1, solo: w === solo && !wordsFor(cfg, client).includes(solo), when: o.when, extra: o.extra, gap }, st);
        await putCreditState(st);
        r.wDone++;
        if (res && res.robot && !res.links) { r.why = 'robot'; break; }
        if (res && res.robot) r.robotOne = true;
        if (res && res.why) { r.why = res.why; }
        if (res && res.per) for (const [e, n] of Object.entries(res.per)) r.per[e] = (r.per[e] || 0) + n;
        r.both += (res && res.both) || 0;
        r.links += (res && res.links) || 0;
        r.pages += (res && res.added) || 0;
        await save();
      }
      r.phase = 'read'; r.now = ''; await save();
      for (;;) {
        if (await stopAsked(r)) { r.why = 'stopped'; r.left = (await creditState()).queue.filter(q => q.client === client).length; break; }
        const st = await creditState();
        const i = st.queue.findIndex(q => q.client === client);
        if (i < 0) break;
        const [q] = st.queue.splice(i, 1);
        st.cur = { q, at: Date.now() };
        await putCreditState(st);
        r.now = q.url; await save();
        const how = await creditPage(q, st);
        delete st.cur;
        await putCreditState(st);
        if (how === 'later') continue;   // the photo check could not run: tried once more at the end
        r.read++;
        if (how === 'found') r.found++; else if (how === 'known') r.known = (r.known || 0) + 1; else if (how === 'none') r.nomatch++; else r.failed = (r.failed || 0) + 1;
        if (r.read > r.pages) r.pages = r.read;
        await save();
      }
    } catch (e) { r.why = r.why || String(e && e.message || e); }
    finally { clearInterval(tick); PP_STATS_T('credit.step', r.start); r.phase = 'done'; r.now = ''; r.end = Date.now(); await save(); }
    return r;
  }

  // 4.64 : a "Search now" cut off by an update (its page closed with it) carries on in the
  // PageProof page that opens next. Only one page takes it (a lock), only if nothing has said it is
  // still running for 90 seconds, and only if it stopped in the last 30 minutes.
  async function resumeRun() {
    // An update after its last "still running" note means its page is gone for sure.
    const upd = ((await api.storage.local.get('ppPickedUp').catch(() => ({}))).ppPickedUp || {}).at || 0;
    const dead = x => x && !x.end && x.client && (Date.now() - (x.beat || 0) >= 90000 || upd > (x.beat || 0)) && Date.now() - (x.beat || 0) < 30 * 60000;
    const r = await runInfo();
    if (RUN || !dead(r)) {
      // Maybe its page is still closing: look once more in 2 minutes.
      if (!RUN && r && !r.end && Date.now() - (r.beat || 0) < 90000 && !resumeRun.again) { resumeRun.again = true; setTimeout(() => resumeRun().catch(() => {}), 120000); }
      return false;
    }
    const go = async () => {
      const now = await runInfo();
      if (!dead(now)) return false;
      stat('credit.resumed');
      await creditRun(now.client, now);
      return true;
    };
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request('pageproof-credit-run', { ifAvailable: true }, lock => lock ? go() : false);
    return go();
  }

  // Pages that credit a photo client but show none of their photos, as results to answer (Ben, 2026-12-30:
  // one list for every client). Answers live on their own (meta creditAns), so the short list of pages can
  // roll on and a Stolen page is never lost.
  const npKey = (client, k) => client + '\n' + k;
  async function noPhoto() {
    const A = (await FC.meta.get('creditAns')) || {}, m = new Map();
    for (const n of (await creditState()).nomatch) { const k = PP_VIDEO.linkKey(n.url); m.set(npKey(n.client, k), { k, client: n.client, url: n.url, site: PP_VIDEO.hostOf(n.url), title: n.title || '', words: n.words || '', kind: 'nophoto', tk: 'credit', st: 'new', at: Date.parse(n.at) || 0 }); }
    for (const [key, a] of Object.entries(A)) m.set(key, { ...(m.get(key) || {}), ...a, kind: 'nophoto', tk: 'credit', st: a.st || 'new' });
    return [...m.values()];
  }
  function noPhotoChange(client, k, fn) {
    const go = async () => {
      const A = (await FC.meta.get('creditAns')) || {}, key = npKey(client, k), x = (await noPhoto()).find(q => q.client === client && q.k === k); if (!x) return;
      const out = await fn(x);
      if (x.st === 'new' && !x.fp) delete A[key]; else A[key] = x;
      const old = Object.entries(A).filter(([, q]) => q.st === 'removed').sort((a, b) => a[1].ansAt - b[1].ansAt); for (const [q] of old.slice(0, Math.max(0, old.length - 2000))) delete A[q];
      await FC.meta.set('creditAns', A); FC.touch('credit'); if (FC.backupSoon) FC.backupSoon();
      return out;
    };
    return typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request('pp-credit-ans', go) : go();
  }
  async function noPhotoAnswer(client, k, st) {
    let was = null; await noPhotoChange(client, k, x => { was = [x.st, x.ansAt || 0]; x.st = st; if (st === 'new') delete x.ansAt; else x.ansAt = Date.now(); });
    stat('credit.ans.' + st);
    return async () => { if (was) await noPhotoChange(client, k, x => { x.st = was[0]; if (was[1]) x.ansAt = was[1]; else delete x.ansAt; }); };
  }

  // What Credit search brought for photo clients, by hand and by itself (for "Is it working?").
  async function creditNumbers(days = 30) {
    const cut = Date.now() - days * DAY, row = () => ({ runs: 0, pages: 0, found: 0, stolen: 0, licensed: 0, removed: 0 }), O = { hand: row(), self: row() };
    for (const c of await FC.allCopies()) {
      if (c.via !== 'credit' || (Date.parse(c.firstSeen) || 0) < cut) continue;
      const o = c.hand ? O.hand : O.self; o.found++; if (o[c.status] != null && /^(stolen|licensed|removed)$/.test(c.status)) o[c.status]++;
    }
    try {
      const all = await PP_STATS.all(), l = []; for (let i = 0; i < days; i++) l.push(all.days[PP_STATS.dayKey(new Date(Date.now() - i * DAY))]);
      const c = PP_STATS.sum(l).c || {}, n = k => c[k] || 0;
      O.hand.runs = n('credit.now'); O.hand.pages = n('credit.hand.page'); O.self.pages = Math.max(0, n('credit.page') - O.hand.pages); O.self.runs = null;
    } catch (e) { /* no stats here */ }
    return O;
  }

  // Older "next in line" form (kept for the Keep searching tab): that client's wordings are due straight away.
  async function creditNow(client) {
    const s = await creditState(), cfg = await creditCfg();
    for (const w of wordsFor(cfg, client)) delete s.done[client + '\n' + w];
    s.lastSearch = 0;
    await putCreditState(s);
  }

  // ================================================================ 2. Watch list
  const MIN_STOLEN = 2, SEEN_MAX = 500;
  // Turns (picks 16, 17, 20): how often a watched site or account is checked, how many new
  // posts one check reads and how many pictures of each post.
  const TURN_DAYS = { w: 7, m: 30, q: 91 }, TURN_POSTS = { w: 30, m: 15, q: 10 }, TURN_PICS = { w: 6, m: 1, q: 1 };
  const TURN_NAME = { w: 'Every week', m: 'Every month', q: 'Every 3 months' };
  const PER_CHECK = TURN_POSTS.w;
  const agoWords = (t, now) => { const d = Math.max(0, Math.round((now - Date.parse(t)) / DAY)); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? d + ' days ago' : Math.round(d / 7) + ' weeks ago'; };
  // Which turn, and why, in plain words. Moves down by itself after checks with nothing new,
  // and back to every week as soon as watching finds a copy.
  function turnOf(it, now = Date.now()) {
    if (it.by === 'hand') return ['w', 'Added by you: always weekly'];
    if (it.lastFound && now - Date.parse(it.lastFound) < 61 * DAY) return ['w', 'Found a copy ' + agoWords(it.lastFound, now)];
    const e = it.empty || 0;
    if (e >= 6) return ['q', 'Nothing new 6 times'];
    if (e >= 3) return ['m', 'Nothing new ' + e + ' times'];
    if (it.by === 'list') return ['q', 'From your stolen before list'];
    if (!it.recent) return ['q', 'No Stolen copy in the last 6 months'];
    if (it.recent >= 3) return ['w', it.recent + ' Stolen in the last 6 months'];
    if (!it.added || now - Date.parse(it.added) < 30 * DAY) return ['w', 'New: weekly for its first month'];
    return ['m', 'Only ' + it.recent + ' Stolen lately'];
  }
  async function watchState() { return (await FC.meta.get('watch')) || { items: {} }; }
  async function putWatch(w) { await FC.meta.set('watch', w); FC.touch('watch'); }
  // Sites and accounts on the stolen before list with 2 or more links (pick 22). Only
  // watched after you say yes, and then every 3 months, behind everything else.
  let LISTC = null, LIST_AT = 0;
  async function listGroups() {
    if (typeof RS_STOLEN === 'undefined' || typeof RS_SITE === 'undefined') return [];
    const items = RS_STOLEN.items || [];
    if (LISTC && LISTC.src === items && LISTC.n === items.length) return LISTC.out;
    const m = new Map(), S = typeof PP_SOCIAL !== 'undefined' ? PP_SOCIAL : null;
    const siteOf = RS_SITE.ofMany ? RS_SITE.ofMany() : RS_SITE.of, n = items.length, breathe = FC.breather(12, 'grouping the stolen links');
    for (const u of items) {
      await breathe();
      const site = siteOf(u);
      if (!site) continue;
      let e;
      if (S && S.isSocial(site)) {
        const a = S.fromUrl(u);
        if (!a || !a.key || !a.url) continue;
        e = m.get('a:' + a.key) || { key: 'a:' + a.key, kind: 'acct', base: '', url: a.url, label: a.handle || a.key, plat: (S.platform(site) || {}).name || '', links: 0 };
      } else {
        const base = FC.baseOf(site);
        e = m.get('s:' + base) || { key: 's:' + base, kind: 'site', base, url: 'https://' + base, label: base, plat: '', links: 0 };
      }
      e.links++; m.set(e.key, e);
    }
    const out = [...m.values()].filter(e => e.links >= MIN_STOLEN);
    LISTC = { src: items, n, out };
    return out;
  }
  async function listLoad() {
    if (typeof RS_STOLEN === 'undefined' || Date.now() - LIST_AT < 600000) return;
    LIST_AT = Date.now();
    try { await RS_STOLEN.load(); } catch (e) { /* the browser's copy */ }
  }
  // How many stolen before sites and accounts could be watched and are not yet.
  async function listCount() {
    await listLoad();
    const have = new Set((await watchList()).map(x => x.key));
    return (await listGroups()).filter(e => !have.has(e.key)).length;
  }
  async function watchCfg() { const w = await watchState(); return { list: w.list === true, listNo: w.list === 'no', avg: w.avg || 0 }; }
  async function setWatchList(v) { const w = await watchState(); w.list = v === true ? true : v === 'no' ? 'no' : false; await putWatch(w); }
  // Sites and accounts with 2 or more Stolen copies, plus the ones you added by hand.
  async function watchList(copies) {
    const w = await watchState();
    const auto = new Map(), now = Date.now();
    for (const c of copies || await FC.allCopies()) {
      if (c.status !== 'stolen') continue;
      const soc = typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.isSocial(c.site);
      if (soc && !(c.acct && c.acct.key && c.acct.url)) continue;
      const key = soc ? 'a:' + c.acct.key : 's:' + FC.baseOf(c.site);
      const e = auto.get(key) || { key, kind: soc ? 'acct' : 'site', base: soc ? '' : FC.baseOf(c.site), url: soc ? c.acct.url : 'https://' + FC.baseOf(c.site), label: soc ? (c.acct.handle || c.acct.key) : FC.baseOf(c.site), plat: soc ? (PP_SOCIAL.platform(c.site) || {}).name || '' : '', stolen: 0, recent: 0, clients: [] };
      e.stolen++;
      if (!c.answered || now - Date.parse(c.answered) < 183 * DAY) e.recent++;
      if (c.client && !e.clients.includes(c.client)) e.clients.push(c.client);
      auto.set(key, e);
    }
    const out = [], have = new Set();
    for (const e of auto.values()) if (e.stolen >= MIN_STOLEN) { out.push({ ...e, by: 'auto', ...(w.items[e.key] || {}), stolen: e.stolen, recent: e.recent, clients: e.clients }); have.add(e.key); }
    for (const it of Object.values(w.items)) if (it.by === 'hand' && !have.has(it.key)) { out.push({ stolen: 0, recent: 0, clients: [], ...(auto.get(it.key) || {}), ...it }); have.add(it.key); }
    if (w.list === true) {
      await listLoad();
      for (const e of await listGroups()) if (!have.has(e.key)) out.push({ stolen: 0, recent: 0, clients: [], ...(auto.get(e.key) || {}), ...e, ...(w.items[e.key] || {}), by: 'list', links: e.links });
    }
    for (const it of out) { const [t, why] = turnOf(it, now); it.turn = t; it.why = why; }
    return out.sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || b.stolen - a.stolen || (b.links || 0) - (a.links || 0) || a.label.localeCompare(b.label));
  }
  async function saveItem(it) {
    const w = await watchState();
    const keep = ['key', 'kind', 'base', 'url', 'label', 'plat', 'by', 'off', 'last', 'seen', 'checks', 'found', 'feed', 'pend', 'newPosts', 'err', 'due', 'added', 'empty', 'lastFound', 'hist', 'cf', 'cp', 't0', 'cur', 'ms', 'ct', 'lite'];
    if (!it.added) it.added = new Date().toISOString();
    w.items[it.key] = Object.fromEntries(keep.filter(k => it[k] !== undefined).map(k => [k, it[k]]));
    await putWatch(w);
  }
  async function watchAdd(text) {
    const t = String(text || '').trim();
    if (!t) return null;
    let u; try { u = new URL(/^https?:/i.test(t) ? t : 'https://' + t); } catch (e) { return null; }
    const site = u.hostname.replace(/^www\./, '');
    if (!site.includes('.')) return null;
    const soc = typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.isSocial(site);
    const acct = soc ? PP_SOCIAL.fromUrl(u.href) : null;
    if (soc && !acct) return null;
    const it = soc ? { key: 'a:' + acct.key, kind: 'acct', url: acct.url || u.href, label: acct.handle || acct.key, plat: (PP_SOCIAL.platform(site) || {}).name || '', by: 'hand' }
      : { key: 's:' + FC.baseOf(site), kind: 'site', base: FC.baseOf(site), url: 'https://' + FC.baseOf(site), label: FC.baseOf(site), by: 'hand' };
    const w = await watchState();
    if (w.items[it.key]) { w.items[it.key].off = false; await putWatch(w); return w.items[it.key]; }
    await saveItem(it);
    return it;
  }
  async function watchOff(key, off) {
    const it = (await watchList()).find(x => x.key === key) || (await watchState()).items[key];
    if (it) await saveItem({ ...it, off: !!off });
  }
  async function watchNow(key) { const it = (await watchList()).find(x => x.key === key); if (it) await saveItem({ ...it, due: true, off: false }); }
  async function watchDrop(key) { const w = await watchState(); delete w.items[key]; await putWatch(w); }
  // Stop the check that is running (pick 3): the posts it has not looked at yet are not
  // marked as seen, so the next check reads them.
  async function watchStop(key) {
    await api.storage.local.set({ fcWatchStop: { key, at: Date.now() } });   // for a step that is in the middle of its 15 seconds
    const it = (await watchState()).items[key];
    if (it && it.pend && it.pend.length) { stopCheck(it); await saveItem(it); }
  }
  function stopCheck(it) {
    const left = new Set(it.pend.map(postKey));
    it.seen = (it.seen || []).filter(k => !left.has(k));
    endCheck(it, true); stat('watch.stopped');
  }

  // ---- The shared slot (picks 18, 19, 21, 23). Credit search and Watching take
  // turns in one slot of at most 12 minutes an hour (6 on a Light computer), and Watching has its
  // own share per computer. While Google or Bing rest after a robot check Watching may use as
  // much again, because it never asks them anything. At most 5 social accounts an hour.
  const SLOT_MAX = { Light: 6, Normal: 12, Strong: 12 }, WATCH_MAX = { Light: 3, Normal: 6, Strong: 12 }, ACCTS_HOUR = 5;
  const hourNow = () => Math.floor(Date.now() / 3600000);
  async function slot() {
    const s = (await api.storage.local.get('ppSlot').catch(() => ({}))).ppSlot || {};
    return s.h === hourNow() ? s : { h: hourNow(), credit: 0, watch: 0, accts: 0 };
  }
  async function slotAdd(kind, ms, accts) {
    const s = await slot();
    s[kind] = (s[kind] || 0) + Math.max(0, ms || 0);
    if (accts) s.accts = (s.accts || 0) + accts;
    await api.storage.local.set({ ppSlot: s }).catch(() => {});
  }
  async function slotInfo() {
    let level = 'Normal';
    try { if (typeof ppHardware === 'function') level = (await ppHardware()).level || 'Normal'; } catch (e) { /* Normal */ }
    const st = await api.storage.local.get(['ppWatchCap', 'fcRest', 'fcTextRest']).catch(() => ({}));
    const max = SLOT_MAX[level] || 12, auto = WATCH_MAX[level] || 6;
    const own = [3, 6, 12].includes(st.ppWatchCap) ? st.ppWatchCap : 0;
    const resting = Object.values(st.fcRest || {}).some(t => t > Date.now()) || Object.values(st.fcTextRest || {}).some(v => (v && v.until) > Date.now());
    return { level, max, auto, own, watchMax: Math.min(own || auto, max), resting, used: await slot(), acctsHour: ACCTS_HOUR };
  }
  async function setWatchCap(n) { if ([3, 6, 12].includes(n)) await api.storage.local.set({ ppWatchCap: n }); else await api.storage.local.remove('ppWatchCap'); }
  async function slotOK(kind) {
    const i = await slotInfo(), u = i.used, M = 60000;
    const all = (u.credit || 0) + (u.watch || 0);
    if (kind === 'watch') {
      if ((u.watch || 0) < i.watchMax * M && all < i.max * M) return true;
      return i.resting && (u.watch || 0) < i.watchMax * 2 * M;
    }
    return all < i.max * M;
  }

  // A site's news feed: from its home page, else the usual addresses.
  const FEEDS = ['/feed/', '/rss', '/feed.xml', '/rss.xml', '/atom.xml', '/index.xml'];
  async function findFeed(home) {
    try {
      const html = await get(home + '/', 'text', 12000);
      const m = /<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/i.exec(html);
      if (m) { const h = /href=["']([^"']+)/i.exec(m[0]); if (h) return new URL(h[1].replace(/&amp;/g, '&'), home + '/').href; }
    } catch (e) { /* no home page */ }
    for (const p of FEEDS) {
      try { const x = await get(home + p, 'text', 8000); if (/<(rss|feed|rdf:RDF)[\s>]/i.test(x)) return home + p; } catch (e) { /* next */ }
    }
    return 'sitemap';
  }
  // Reads an RSS or Atom feed: each post's address and the pictures it names.
  function readFeed(xml, base) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const els = (root, n) => [...root.getElementsByTagName('*')].filter(e => e.localName === n);
    const out = [];
    for (const it of [...els(doc, 'item'), ...els(doc, 'entry')]) {
      const ln = els(it, 'link')[0];
      const link = ln ? (ln.getAttribute('href') || ln.textContent || '').trim() : '';
      if (!/^https?:/.test(link)) continue;
      const pics = new Set();
      for (const e of [...els(it, 'content'), ...els(it, 'thumbnail'), ...els(it, 'enclosure')]) {
        const u = e.getAttribute('url'); const ty = e.getAttribute('type') || e.getAttribute('medium') || 'image';
        if (u && /image/i.test(ty)) pics.add(u);
      }
      for (const e of [...els(it, 'description'), ...els(it, 'encoded'), ...els(it, 'summary'), ...els(it, 'content')]) {
        for (const m of (e.textContent || '').matchAll(/<img[^>]+src=["']([^"']+)/gi)) pics.add(m[1].replace(/&amp;/g, '&'));
      }
      out.push({ page: link, imgs: [...pics].map(u => { try { return new URL(u, base).href; } catch (e) { return ''; } }).filter(Boolean).slice(0, 6) });
    }
    return out;
  }
  // The newest pages from the site's sitemaps (when it has no feed).
  async function sitemapPages(home) {
    let maps = [];
    try { const r = await get(home + '/robots.txt', 'text', 8000); maps = [...r.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]); } catch (e) { /* none */ }
    if (!maps.length) maps = [home + '/news-sitemap.xml', home + '/sitemap.xml'];
    const pages = [];
    for (let i = 0; i < 6 && maps.length; i++) {
      // A sitemap index: the LAST sitemaps it lists are usually the newest.
      try {
        const r = FC_RULES.readMap(await get(maps.shift(), 'text', 12000));
        if (r.maps.length) maps.unshift(...r.maps.slice(-2).reverse());
        for (const p of r.pics) { const e = pages.find(x => x.page === p.page); if (e) e.imgs.push(p.img); else pages.push({ page: p.page, imgs: [p.img] }); }
        for (const p of r.pages) pages.push({ page: p, imgs: [] });
        if (pages.length >= PER_CHECK * 2) break;
      } catch (e) { /* next */ }
    }
    return pages.slice(-PER_CHECK * 2).reverse();
  }
  // A social account's newest posts, read in a quiet pinned tab of your browser.
  async function accountPosts(it) {
    if (typeof PP_REPOST === 'undefined' || typeof PP_SOCIAL === 'undefined' || !api.scripting) return null;
    let tab, res = null;
    try {
      tab = await PP_SOCIAL.openQuiet(it.url);
      await new Promise(r => setTimeout(r, 2500));
      const [r] = await api.scripting.executeScript({ target: { tabId: tab.id }, func: PP_REPOST.scanInTab, args: [{ screens: 4, want: [] }] });
      res = r && r.result;
    } catch (e) { res = null; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
    if (!res || (res.wall && !(res.items || []).length)) return { wall: true, posts: [] };
    const p = PP_REPOST.plat(hostOf(it.url));
    const own = PP_SOCIAL.fromUrl(it.url);
    return { posts: (res.items || []).map(item => ({ page: PP_REPOST.postUrlOf(p, item, own, null) || '', imgs: item.imgs.map(i => i.src).filter(u => /^https?:/.test(u)).slice(0, 6) })).filter(x => x.imgs.length) };
  }
  const postKey = p => p.page || (p.imgs[0] || '').split('?')[0];
  // The end of one check: its line in the history (the last 5), the turn counters.
  function endCheck(it, stopped) {
    const cf = it.cf || 0;
    it.last = new Date().toISOString();
    it.hist = [[it.last, it.newPosts || 0, cf, it.cp || 0, stopped ? 1 : 0], ...(it.hist || [])].slice(0, 5);
    if (cf) { it.empty = 0; it.lastFound = it.last; } else if (!stopped) it.empty = (it.empty || 0) + 1;
    it.ct = it.ms || 0;
    delete it.cf; delete it.cp; delete it.t0; delete it.cur; delete it.ms; delete it.lite;
    it.pend = [];
  }
  async function noteAvg(ms) { if (!(ms > 0)) return; const w = await watchState(); w.avg = w.avg ? Math.round(w.avg * 0.8 + ms * 0.2) : Math.round(ms); await putWatch(w); }
  // One small step: the next watched site or account that is due, a few posts at a time.
  // Order: a check already started, then Check now, then whoever is longest past its turn,
  // weekly ones before monthly ones before 3-monthly ones.
  async function watchStep(opts = {}) {
    const items = (await watchList()).filter(x => !x.off);
    const now = Date.now(), rank = { w: 0, m: 1, q: 2 };
    const acctsFull = !opts.fast && ((await slot()).accts || 0) >= ACCTS_HOUR;
    const late = x => now - Date.parse(x.last || 0) - TURN_DAYS[x.turn] * DAY;
    let it = items.find(x => x.pend && x.pend.length) || items.find(x => x.due)
      || items.filter(x => late(x) >= 0 && !(acctsFull && x.kind === 'acct')).sort((a, b) => rank[a.turn] - rank[b.turn] || late(b) - late(a))[0];
    if (!it) return false;
    it = { ...it, seen: it.seen || [] };
    const t0 = Date.now(), turn = it.due ? 'w' : it.turn || 'w';
    const spent = () => { it.ms = (it.ms || 0) + (Date.now() - t0); };
    // Start of a check: the new posts since last time.
    if (!it.pend || !it.pend.length) {
      let posts = [];
      it.t0 = t0; it.cf = 0; it.cp = 0; it.ms = 0;
      if (it.kind === 'acct') {
        const r = await accountPosts(it);
        if (!r) return false;
        await slotAdd('watch', 0, 1);
        if (r.wall) { stat('watch.wall'); it.err = 'asked to log in'; it.newPosts = 0; it.due = false; it.checks = (it.checks || 0) + 1; endCheck(it, true); await saveItem(it); return true; }
        posts = r.posts;
      } else {
        const home = (globalThis.PP_WATCH_HOME || (b => 'https://' + b))(it.base);   // tests point it at a local server
        if (!it.feed) it.feed = await findFeed(home);
        if (it.feed !== 'sitemap') { try { posts = readFeed(await get(it.feed, 'text', 15000), home); } catch (e) { it.feed = ''; } }
        if (!posts.length) posts = await sitemapPages(home);
      }
      const seen = new Set(it.seen);
      const fresh = posts.filter(p => postKey(p) && !seen.has(postKey(p))).slice(0, TURN_POSTS[turn]);
      it.pend = fresh; it.newPosts = fresh.length; it.err = posts.length ? '' : 'no posts found';
      it.seen = [...it.seen, ...fresh.map(postKey)].slice(-SEEN_MAX);
      it.checks = (it.checks || 0) + 1; it.due = false;
      it.lite = turn !== 'w';
      spent();
      if (!fresh.length) { const ms = it.ms; endCheck(it); await noteAvg(ms); }
      await saveItem(it);
      stat('watch.check');
      return true;
    }
    // Stopped by you: the posts not looked at yet are read by the next check.
    const stopFlag = (await api.storage.local.get('fcWatchStop').catch(() => ({}))).fcWatchStop;
    if (stopFlag) await api.storage.local.remove('fcWatchStop').catch(() => {});
    if (stopFlag && stopFlag.key === it.key && Date.now() - stopFlag.at < 120000) { stopCheck(it); await saveItem(it); return true; }
    // Then the pictures of those posts, about 15 seconds at a time. A quiet turn (monthly,
    // 3-monthly) only looks at the main picture of each post.
    const list = await looks();
    const pics = it.lite ? TURN_PICS.m : TURN_PICS.w, later = [];
    while (it.pend.length && Date.now() - t0 < 15000) {
      const p = it.pend.shift();
      stat('watch.post');
      it.cur = p.page || it.url;
      let imgs = p.imgs || [], wait = false;
      if (!imgs.length && p.page && it.kind === 'site') { try { imgs = FC_RULES.pagePics(await get(p.page, 'text', 12000), p.page).map(x => x.img); } catch (e) { imgs = []; } }
      for (const img of imgs.slice(0, pics)) {
        const r = await checkPic(img, list, '');
        if (r.wait) wait = true;
        stat('watch.pic'); it.cp = (it.cp || 0) + 1;
        if (r.hit && await FC_RULES.addFound(r.hit.photo, p.page || it.url, img, hostOf(p.page || it.url) || it.base, r.hit.dist, { by: 'the watch list (' + it.label + ')', tag: { via: 'watch', ...r.tag } })) { it.found = (it.found || 0) + 1; it.cf = (it.cf || 0) + 1; stat('watch.found'); wait = false; break; }
        if (!opts.fast) await new Promise(r2 => setTimeout(r2, 800));
      }
      if (wait && !p.again) later.push({ ...p, again: 1 });
    }
    it.pend.push(...later);      // the photo check could not run for these: once more next time
    spent();
    if (!it.pend.length) { const ms = it.ms; endCheck(it); await noteAvg(ms); }
    await saveItem(it);
    return true;
  }

  // Runs from Keep searching's housekeeping (only while it is on and in your hours). Each kind
  // only when the shared slot of this hour still has room.
  let busy = false;
  async function step() {
    if (busy) return false;
    busy = true;
    try {
      let t = Date.now(), a = false, b = false;
      if (await slotOK('credit')) {
        a = await creditStep().catch(e => { console.warn('PageProof credit search:', e); return false; });
        if (a) { PP_STATS_T('credit.step', t); await slotAdd('credit', Date.now() - t); }
      }
      t = Date.now();
      // Check now (and a check already started by it) is never held back by the slot.
      if (await slotOK('watch') || (await watchList()).some(x => !x.off && x.due)) {
        b = await watchStep().catch(e => { console.warn('PageProof watch list:', e); return false; });
        if (b) { PP_STATS_T('watch.step', t); await slotAdd('watch', Date.now() - t); }
      } else stat('watch.capped');
      return a || b;
    } finally { busy = false; }
  }

  return { noPhoto, noPhotoChange, noPhotoAnswer, creditNumbers, leftOut, creditSlow, matchPics, articleDay, photoDay, creditFull, DEFAULT_WORDS, usualWords, quoteWord, wordStats, creditStop, ENGINES, ENG_NAME, creditRun, resumeRun, runInfo, runActive, live: () => RUN, creditCfg, setCreditCfg, creditState, wordsFor, creditStep, creditNow, readResultsInTab, readFeed, findFeed, watchList, watchAdd, watchOff, watchNow, watchDrop, watchStop, watchStep, watchCfg, setWatchList, listCount, turnOf, TURN_DAYS, TURN_POSTS, TURN_NAME, slot, slotAdd, slotInfo, slotOK, setWatchCap, step, nearest, looks, dropLooks: () => { LOOKS = null; BY.clear(); } };
})();
if (typeof module !== 'undefined') module.exports = PP_WATCH;
