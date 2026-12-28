// Breaking News helper (Ben's picks, 2026-12-02). Every day the team searches each Breaking News
// client's news sites for the day before, finds the client's credited photos in each article,
// saves them with the firm's file names and enters a row per article in the firm's portal
// (Client View › BN URLS › Add URLs), with a "No Image Found" row on days with nothing.
//
// PP_NEWS does the searching and keeps each day's results. The page is ui/pp-news.js.
//  - For each client and site: Google with the date set to that day ("Name" site:x). (The news
//    site's own list of the day, its sitemap, is off since 2026-12-02: too slow.) An article found
//    is read once (without your cookies, at the calm page pace), for every client on that site.
//  - In each article: the pictures whose caption carries the client's credit, the biggest copy
//    of each, POOL in the caption, the published date (other days are left out), a hint when the
//    picture looks like a photo the client already has, and credit wordings not on their list.
//  - Nothing is ever written to Drive. Saved photos and proof PDFs go to Downloads › PageProof.
const PP_NEWS = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const DAY = 864e5;
  const KEEP_DAYS = 60;            // days of results kept
  const MAX_LIST = 250;            // articles taken from one site's daily list
  // 4.138 (Ben, 2026-12-04: PageProof found 2 articles where his by-hand search found 13): one
  // client per search again, like by hand, and up to 3 pages of results (30 links).
  const GOOGLE_PAGES = 3;          // result pages read per Google search (10 links each)
  const late = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('no answer')), ms))]);
  const get = async (url, kind = 'text', ms = 20000) => {
    const r = await late(typeof ppCalmFetch === 'function' ? ppCalmFetch(url, kind) : fetch(url, { credentials: 'omit', redirect: 'follow' }), ms);
    if (!r.ok) throw new Error('answered ' + r.status);
    return kind === 'blob' ? r.blob() : r.text();
  };
  const stat = (k, n) => { if (typeof PP_STATS !== 'undefined') PP_STATS.add(k, n); };
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch (e) { return ''; } };
  const cleanSite = s => String(s || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
  const onSite = (u, site) => { const h = hostOf(u); return !!h && (h === site || h.endsWith('.' + site)); };
  const linkKey = u => { try { const x = new URL(u); x.hash = ''; x.search = ''; return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '')).toLowerCase(); } catch (e) { return String(u || '').toLowerCase(); } };
  const norm = s => String(s || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

  // ---------------------------------------------------------------- days
  const pad = n => String(n).padStart(2, '0');
  const dayStr = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const dayOf = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const yesterday = (now = new Date()) => dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const addDays = (s, n) => { const d = dayOf(s); return dayStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
  // 11.28.26 (the firm's file names: month.day.year, no leading zeros)
  const dots = s => { const d = dayOf(s); return (d.getMonth() + 1) + '.' + d.getDate() + '.' + String(d.getFullYear()).slice(2); };
  // 11/28/2026 (the portal's Search Date)
  const slash = s => { const d = dayOf(s); return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear(); };
  const weekend = s => { const w = dayOf(s).getDay(); return w === 0 || w === 6; };

  // ---------------------------------------------------------------- settings
  // bnCfg: { auto, time 'HH:MM', proof, soon, portalHost, clients: { name: { on, sites[], words[], last,
  //   weekdays, who, known: { linkKey: 1 }, lastEntered 'YYYY-MM-DD', suggest: { text: n }, no: [text] } } }
  async function cfg() {
    const c = (await FC.meta.get('bnCfg')) || {};
    return { lists: c.lists === true, auto: c.auto !== false, time: /^\d\d:\d\d$/.test(c.time || '') ? c.time : '07:00', proof: c.proof !== false, soon: c.soon !== false, quietDays: Number.isFinite(+c.quietDays) && c.quietDays !== '' && c.quietDays != null ? Math.max(0, Math.min(90, Math.round(+c.quietDays))) : 7, portalHost: c.portalHost || '', clients: c.clients || {} };
  }
  async function setCfg(c) {
    await FC.meta.set('bnCfg', c); FC.touch('bn');
    // The background sets the morning alarm from this small copy.
    try { await api.storage.local.set({ bnAuto: { on: !!c.auto && Object.values(c.clients).some(x => x.on !== false), time: c.time } }); } catch (e) { /* no storage */ }
  }
  // 4.133 (Ben's screenshot, 2026-12-04): client names carry who looks after them, "Michael Nigro - Ben",
  // "Richard Harbus -Ben". Google got the whole name in quotes ("Michael Nigro - Ben"), which no credit
  // ever says, and the last name came out as "Ben". The search name drops that ending. A hyphen with no
  // space on either side ("Smith-Jones") is part of the name and stays.
  const searchName = name => String(name || '').replace(/(\s+-\s*|\s*-\s+)[A-Za-z][A-Za-z.' ]{0,20}$/, '').trim() || String(name || '').trim();
  const lastOf = name => { const w = String(name || '').replace(/\b(photo(graphy)?|studio|images?|media|llc|inc)\b/gi, '').trim().split(/\s+/); return (w.pop() || '').replace(/[^A-Za-z0-9-]/g, ''); };
  const clientCfg = (c, name) => {
    const x = c.clients[name] || {};
    const sites = [...new Set((x.sites || []).map(cleanSite).filter(Boolean))];
    const q = searchName(name);
    const words = [...new Set([q, ...(x.words || [])].map(w => String(w).trim()).filter(Boolean))];
    return { name, q, on: x.on !== false, sites, words, last: x.last || lastOf(q), weekdays: !!x.weekdays, who: x.who || '', known: x.known || {}, lastEntered: x.lastEntered || '', suggest: x.suggest || {}, no: x.no || [], portalNo: x.portalNo || '' };
  };
  async function clients() { const c = await cfg(); return Object.keys(c.clients).sort((a, b) => a.localeCompare(b)).map(n => clientCfg(c, n)); }
  async function addClient(name) {
    name = String(name || '').trim(); if (!name) return false;
    const c = await cfg();
    if (!c.clients[name]) c.clients[name] = { on: true, sites: [], words: [], added: Date.now() };
    await setCfg(c); return true;
  }
  async function updClient(name, fn) { const c = await cfg(); const x = c.clients[name] || (c.clients[name] = { on: true, sites: [], words: [] }); fn(x); await setCfg(c); }
  async function dropClient(name) { const c = await cfg(); delete c.clients[name]; await setCfg(c); }

  // ---------------------------------------------------------------- results per day
  // bnDay:YYYY-MM-DD { day, start, end, ms, by: 'auto'|'you', clients: { name: { sites, arts[], google, list, err } },
  //   left[] (published on another day), entered: { rowKey: at } }
  // art: { url, key, title, site, pub, via: ['google'|'list'], pics[], status, named, saved, proof }
  // pic: { img, cap, desc, pool, file, status 'new'|'pool'|'rec'|'no', hint: { file, rel, reg } }
  const dayKey = s => 'bnDay:' + s;
  async function getDay(s) { return fixDay((await FC.meta.get(dayKey(s))) || null); }
  // 4.133 (Ben, 2026-12-04): a client whose Google search did not happen (Google resting after a
  // robot check, or its page could not be read) keeps those sites in gMiss. Such a client is NOT
  // searched: no "No Image Found" row, and the day is not done until every client is searched.
  const missOf = x => (x && x.gMiss) || [];
  const pendingOf = d => (d ? Object.keys(d.clients || {}).filter(n => missOf(d.clients[n]).length) : []);
  const dayDone = d => !!(d && d.done && !pendingOf(d).length);
  // Days searched before 4.133 did not keep that. On a day Google asked for a robot check, a client
  // with no Google link and nothing found may never have been searched, so it counts as not searched.
  function fixDay(d) {
    if (!d || d.gV || !(d.robot || d.gTries || d.gGaveUp)) return d;
    let n = 0;
    for (const x of Object.values(d.clients || {})) if (!x.gMiss && !x.google && !(x.arts || []).length) { x.gMiss = [...(x.sites || [])]; n++; }
    if (n) { d.done = false; d.gTries = 0; d.gGaveUp = false; d.retryAt = 0; d.legacy = true; }
    d.gV = 1;
    return d;
  }
  async function putDay(d) {
    await FC.meta.set(dayKey(d.day), d); QMEMO = null;
    const idx = new Set((await FC.meta.get('bnDays')) || []); idx.add(d.day);
    const keep = [...idx].sort().reverse();
    for (const old of keep.slice(KEEP_DAYS)) { try { await FC.DB.del('meta', dayKey(old)); } catch (e) { /* gone */ } }
    await FC.meta.set('bnDays', keep.slice(0, KEEP_DAYS)); FC.touch('bn');
  }
  async function dayList() { return (await FC.meta.get('bnDays')) || []; }

  // ---------------------------------------------------------------- reading an article
  const STOP = new Set('a an the of in on at to for and or but with by from as into over after before up out is are was were be been its it his her their they this that these those new nyc ny us says say said one two three more most just how why what who when where will can could would should may might has have had not no yes all any about off than then there here s'.split(' '));
  // Subject for the file name: the first two real words of the headline, joined (NursingHome).
  function subjectOf(title, url) {
    let t = String(title || '');
    if (!t.trim()) { try { t = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' '); } catch (e) { t = ''; } }
    const w = t.replace(/[’']s\b/gi, '').split(/[^A-Za-z0-9]+/).filter(x => x.length > 1 && !STOP.has(x.toLowerCase()) && !/^\d+$/.test(x));
    return w.slice(0, 2).map(x => x[0].toUpperCase() + x.slice(1).toLowerCase()).join('') || 'Photo';
  }
  // The firm's file name: 11.28.26_Subject_Seidman.jpg (POOL photos 11.28.26_POOL_Subject_Seidman.jpg).
  const fileName = (day, subject, last, pool) => [dots(day), pool ? 'POOL' : '', String(subject || 'Photo').replace(/[^A-Za-z0-9-]/g, '') || 'Photo', String(last || '').replace(/[^A-Za-z0-9-]/g, '')].filter(Boolean).join('_') + '.jpg';
  // The biggest copy of a picture: the widest srcset entry, else src / data-src.
  function bigImg(el, base) {
    const abs = u => { try { return new URL(String(u).trim().replace(/&amp;/g, '&'), base).href; } catch (e) { return ''; } };
    const cands = [];
    const fromSet = set => { for (const part of String(set || '').split(/,\s+(?=\S)/)) { const [u, w] = part.trim().split(/\s+/); if (u) cands.push({ u: abs(u), w: parseFloat(w) || 0 }); } };
    const imgs = el.tagName === 'IMG' ? [el] : [...el.querySelectorAll('img, source')];
    for (const i of imgs) {
      fromSet(i.getAttribute('srcset')); fromSet(i.getAttribute('data-srcset')); fromSet(i.getAttribute('data-lazy-srcset'));
      for (const a of ['data-src', 'data-lazy-src', 'data-original', 'src']) { const v = i.getAttribute(a); if (v && !/^data:/.test(v)) cands.push({ u: abs(v), w: parseFloat(i.getAttribute('width')) || 1 }); }
    }
    const ok = cands.filter(c => /^https?:/.test(c.u) && !/\.svg(\?|$)/i.test(c.u));
    ok.sort((a, b) => b.w - a.w);
    return ok.length ? ok[0].u : '';
  }
  // Every picture with a caption or credit on the article (figures, caption boxes, JSON-LD).
  function picsOf(doc, base) {
    const out = [], seen = new Set();
    const add = (img, cap) => {
      const k = linkKey(img); if (!img || seen.has(k)) return;
      seen.add(k); out.push({ img, cap: String(cap || '').replace(/\s+/g, ' ').trim().slice(0, 600) });
    };
    for (const f of doc.querySelectorAll('figure')) {
      const cap = [...f.querySelectorAll('figcaption, [class*="caption" i], [class*="credit" i]')].map(x => x.textContent).join(' ');
      const img = bigImg(f, base);
      if (img) add(img, cap || (f.querySelector('img') || {}).getAttribute && f.querySelector('img').getAttribute('alt'));
    }
    for (const c of doc.querySelectorAll('[class*="caption" i], [class*="credit" i]')) {
      if (c.closest('figure')) continue;
      let box = c.parentElement, img = '';
      for (let i = 0; i < 3 && box && !img; i++, box = box.parentElement) if (box.querySelector('img')) img = bigImg(box, base);
      if (img) add(img, c.textContent);
    }
    const walk = (o, depth = 0) => {
      if (!o || typeof o !== 'object' || depth > 6) return;
      if (Array.isArray(o)) { o.forEach(x => walk(x, depth + 1)); return; }
      if (/ImageObject/i.test(String(o['@type'] || '')) && (o.url || o.contentUrl)) {
        const who = [o.caption, o.creditText, typeof o.author === 'object' ? o.author && o.author.name : o.author, typeof o.copyrightHolder === 'object' ? o.copyrightHolder && o.copyrightHolder.name : o.copyrightHolder].filter(x => typeof x === 'string').join(' ');
        if (who) { try { add(new URL(o.url || o.contentUrl, base).href, who); } catch (e) { /* bad address */ } }
      }
      for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v, depth + 1);
    };
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent)); } catch (e) { /* not JSON */ } }
    return out;
  }
  // A caption carries this client's credit when one of their wordings is in it.
  const credits = (cap, cl) => { const c = norm(cap); return cl.words.some(w => w && c.includes(norm(w))); };
  // A caption that names the client (last name) in a way not on their list: a wording to suggest.
  function suggestion(cap, cl) {
    if (!cl.last || cl.last.length < 3) return '';
    const re = new RegExp('\\b' + cl.last.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    if (!re.test(cap) || credits(cap, cl)) return '';
    const parts = String(cap).split(/(?<=[a-z0-9)\]][.!?])\s+|\s*[|•]\s*|\n/).map(x => x.trim()).filter(Boolean);
    const p = parts.find(x => re.test(x)) || '';
    return p.length <= 70 ? p.replace(/^[(\[]|[)\]]$/g, '').trim() : '';
  }
  // Artwork Description: the caption without the credit.
  function descOf(cap, cl) {
    let d = String(cap || '');
    for (const w of [...cl.words].sort((a, b) => b.length - a.length)) d = d.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s*(for|/)\\s*[A-Z][\\w. ]{0,25})?', 'gi'), '');
    d = d.replace(/\b(photo|credit|photograph(ed)? by|courtesy of)\s*:?\s*$/i, '').replace(/[\s(|•–—:-]+$/, '').replace(/^[\s|•–—:-]+/, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
    return d.slice(0, 200);
  }
  const isPoolCap = cap => /\bpool\b/i.test(String(cap || ''));
  // The whole article: title, published day and, per client on that site, their credited pictures.
  function readArticle(html, url, cls) {
    const doc = new DOMParser().parseFromString(typeof ppInertHtml === 'function' ? ppInertHtml(html) : html, 'text/html');
    const t = (doc.querySelector('meta[property="og:title"]') || {}).content || (doc.querySelector('h1') || {}).textContent || (doc.querySelector('title') || {}).textContent || '';
    const pubT = typeof PP_WATCH !== 'undefined' ? PP_WATCH.articleDay(html) : 0;
    let pub = pubT ? dayStr(new Date(pubT)) : '';
    if (!pub) { const m = /\/(20\d\d)\/(\d\d)\/(\d\d)\//.exec(url); if (m) pub = m[1] + '-' + m[2] + '-' + m[3]; }
    const pics = picsOf(doc, url);
    const text = norm(doc.body ? doc.body.textContent : '');
    const per = {};
    for (const cl of cls) {
      const mine = pics.filter(p => credits(p.cap, cl));
      const sugg = [...new Set(pics.map(p => suggestion(p.cap, cl)).filter(Boolean))];
      per[cl.name] = { pics: mine.map(p => ({ img: p.img, cap: p.cap, pool: isPoolCap(p.cap), desc: descOf(p.cap, cl) })), named: !mine.length && cl.words.some(w => text.includes(norm(w))), sugg };
    }
    return { title: String(t).replace(/\s+/g, ' ').trim().slice(0, 200), pub, per, pics: pics.length };
  }

  // ---------------------------------------------------------------- finding the day's articles
  // Google, with the date set to that one day: "Helayne Seidman" site:nypost.com. Tests point it at a local page.
  const googleUrl = (q, day, start) => (globalThis.PP_NEWS_URL || ((q2, d, s) => {
    // One day, or 'from..to' (the look back searches a month at a time, pp-lookback.js).
    const mdy = v => { const x = dayOf(v); return (x.getMonth() + 1) + '/' + x.getDate() + '/' + x.getFullYear(); };
    const [from, to] = String(d).split('..').map(mdy);
    return 'https://www.google.com/search?q=' + encodeURIComponent(q2) + '&tbs=' + encodeURIComponent('cdr:1,cd_min:' + from + ',cd_max:' + (to || from)) + (s ? '&start=' + s : '');
  }))(q, day, start);
  // The time of the last one is kept for every PageProof page (2026-12-28): a refreshed page that
  // carries on a search, or the look back in the Keep searching tab, never asks Google too soon.
  const TEXT_KEY = 'bnLastText';
  const textGap = async () => {
    if (globalThis.PP_NEWS_URL && !globalThis.PP_NEWS_GAP) return;    // tests: a local page, no wait
    const lastText = Math.min(Date.now(), (await api.storage.local.get(TEXT_KEY).catch(() => ({})))[TEXT_KEY] || 0);
    // 4.133 (Ben, 2026-12-04): Google still asked "are you a robot?" at 20 to 40 seconds, so 45 to 90.
    const wait = lastText + (globalThis.PP_NEWS_GAP || 45000 + Math.random() * 45000) - Date.now();
    // 4.137 (Ben, 2026-12-04: "stuck at 4%"): the wait is shown on the search card with a countdown.
    if (wait > 0 && RUN && !RUN.end) RUN.waitUntil = Date.now() + wait;
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    if (RUN) RUN.waitUntil = 0;
    await api.storage.local.set({ [TEXT_KEY]: Date.now() }).catch(() => {});
  };
  // 4.133: several clients on the same news site share one search, ("Name A" OR "Name B") site:x,
  // so 12 clients take about 4 Google searches instead of 14. Fewer searches = fewer robot checks.
  const GROUP = 1;
  // 4.138 (Ben, 2026-12-04): the team searches "Robert Miller" NYPOST (the site's name as a word,
  // date set to the day), not site:nypost.com, and finds far more. PageProof searches the same way.
  const siteWord = site => String(site || '').split('.')[0].toUpperCase();
  const queryOf = (cls, site) => {
    const qs = cls.map(c => '"' + (c.q || searchName(c.name)) + '"');
    return (qs.length > 1 ? '(' + qs.join(' OR ') + ')' : qs[0]) + ' ' + siteWord(site);
  };
  // Try anyway (Ben, 2026-12-04): "Allow pushing past a cool down to try." With o.force the search
  // goes ahead while Google rests. If Google shows "are you a robot?", that page opens in a normal
  // tab in front of you to answer yourself (PageProof never answers it), and the search carries on
  // once Google shows results there. Closing the tab, or 5 minutes without an answer, stops it as before.
  const ASK_MS = 5 * 60000;
  async function askPerson(u, o) {
    let tab = null;
    try {
      tab = await api.tabs.create({ url: u, active: true });
      if (o.onAsk) o.onAsk(true);
      stat('bn.google.ask');
      const end = Date.now() + (globalThis.PP_NEWS_ASK_MS || ASK_MS);
      while (Date.now() < end) {
        await new Promise(r => setTimeout(r, globalThis.PP_NEWS_URL ? 500 : 3000));
        try { await api.tabs.get(tab.id); } catch (e) { tab = null; return null; }      // closed: you said no
        let res = null;
        try { const [r] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: PP_WATCH.readResultsInTab, args: ['google', { host: o.site || '' }] }), 150000); res = r && r.result; } catch (e) { res = null; }
        if (res && !res.robot) { stat('bn.google.answered'); return res; }
      }
      return null;
    } finally {
      if (o.onAsk) o.onAsk(false);
      if (tab) api.tabs.remove(tab.id).catch(() => {});
    }
  }
  // An article page read in a quiet tab, like a person opening it (for sites that refuse plain reads).
  async function readInTab(u) {
    if (globalThis.PP_NEWS_URL && !globalThis.PP_NEWS_TAB) return '';
    if (typeof PP_SOCIAL === 'undefined' || !PP_SOCIAL.openQuiet || !api.scripting) return '';
    let tab = null;
    try {
      tab = await PP_SOCIAL.openQuiet(u);
      await new Promise(r => setTimeout(r, 1500));
      const [r] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: () => document.documentElement.outerHTML }), 30000);
      return (r && r.result) || '';
    } catch (e) { return ''; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
  }
  async function googleDay(cl, site, day, o = {}) {
    const cls = Array.isArray(cl) ? cl : [cl];
    if (typeof PP_SOCIAL === 'undefined' || !PP_SOCIAL.openQuiet || !api.scripting) return { why: 'no tabs here', links: [] };
    if (!o.force && await FC.textResting('google')) return { resting: true, links: [] };
    const links = [];
    let full = false;                // every page Google had for this news site was read
    for (let p = 0; p < GOOGLE_PAGES; p++) {
      let tab, res = null;
      const u = googleUrl(queryOf(cls, site), day, p * 10);
      // 4.127 (Ben, 2026-12-03): a calm pace for Google text searches, like a person: 20 to 40
      // seconds between pages (was 1 second). Google asked "are you a robot?" after 2 quick ones.
      await textGap();
      try {
        tab = await PP_SOCIAL.openQuiet(u);
        await new Promise(r => setTimeout(r, 1200));
        // A time limit (bug check 2026-12-02): a results tab that never answers no longer holds the whole morning search.
        // 2026-12-10: up to 100 seconds to work out Google's coded links (its wait pages), see background gotoMany.
        const [r] = await late(api.scripting.executeScript({ target: { tabId: tab.id }, func: PP_WATCH.readResultsInTab, args: ['google', { host: site }] }), 150000);
        res = r && r.result;
      } catch (e) { res = null; } finally { if (tab) PP_SOCIAL.closeQuiet(tab); }
      stat('bn.google');
      if (!res) return { why: 'Google could not be read', asked: true, links };
      if (res.robot && o.force) {
        const got = await askPerson(u, { ...o, site });
        if (got) {
          // You answered it: Google's text-search rest is over (the count of robot checks today stays).
          const st = await api.storage.local.get('fcTextRest').catch(() => ({}));
          const all = st.fcTextRest || {};
          if (all.google) { all.google = { ...all.google, until: 0 }; await api.storage.local.set({ fcTextRest: all }).catch(() => {}); }
          res = got;
        }
      }
      if (res.robot) {
        const until = await FC.restText('google', 'news'); stat('bn.google.robot'); stat('bn.google.robot.' + (res.how || 'page'));
        if (typeof PP_STATS !== 'undefined') { PP_STATS.pause('google', 'robot', { ms: until - Date.now(), job: 'news-text' }); if (PP_STATS.restLog) PP_STATS.restLog({ src: 'google', why: 'robot', where: 'news', how: res.how, path: res.path, top: res.top, text: true }); }
        return { robot: true, asked: true, links };
      }
      const got = (res.links || []).map(l => (typeof FC !== 'undefined' && FC.cleanLink ? FC.cleanLink(l) : l)).filter(l => onSite(l.url, site) || (globalThis.PP_NEWS_URL && /^http:\/\/127\.0\.0\.1[:/]/.test(l.url)));
      links.push(...got);
      // 2026-12-28: this page's articles are read while waiting to ask Google for the next page.
      if (o.onLinks) o.onLinks(got);
      // 2026-12-10: the next page is read when Google has one and this page still showed the
      // news site. (It used to stop when fewer than 10 links were worked out, which, with most
      // coded links lost, was nearly always after page 1.)
      if (res.n != null) { stat('bn.google.shown', res.onHost || 0); if (res.onHost != null && res.onHost > got.length) stat('bn.google.lost', res.onHost - got.length); }
      if (res.more === false || res.onHost === 0 || (res.more == null && (res.links || []).length < 10)) { full = true; break; }
    }
    return { links, asked: true, full };
  }
  // The news site's own list of the day: its sitemaps (robots.txt), the news sitemap first.
  // A sitemap index names its parts; the parts with that day (or month) in their address are read.
  const homeOf = site => (globalThis.PP_NEWS_HOME ? globalThis.PP_NEWS_HOME(site) : 'https://' + site);
  function parseMap(xml) {
    const locs = [], maps = [];
    const isIndex = /<sitemapindex[\s>]/i.test(xml);
    for (const m of xml.matchAll(/<(url|sitemap)>([\s\S]*?)<\/\1>/gi)) {
      const b = m[2], loc = ((/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/i.exec(b) || [])[1] || '').trim().replace(/&amp;/g, '&');
      if (!loc) continue;
      const pub = ((/<news:publication_date>\s*([^<]+)/i.exec(b) || [])[1] || '').trim();
      const mod = ((/<lastmod>\s*([^<]+)/i.exec(b) || [])[1] || '').trim();
      const title = ((/<news:title>\s*(?:<!\[CDATA\[)?([^<\]]+)/i.exec(b) || [])[1] || '').trim();
      (isIndex || m[1].toLowerCase() === 'sitemap' ? maps : locs).push({ loc, pub, mod, title });
    }
    return { locs, maps };
  }
  const dayIn = (iso, day) => { const t = Date.parse(iso); return !!t && dayStr(new Date(t)) === day; };
  async function listDay(site, day) {
    const home = homeOf(site);
    const [y, m, d] = day.split('-');
    const dayTok = [y + '-' + m + '-' + d, y + '/' + m + '/' + d, 'yyyy=' + y + '&mm=' + m + '&dd=' + d, y + m + d];
    const monTok = [y + '-' + m, y + '/' + m, 'yyyy=' + y + '&mm=' + m];
    let roots = [];
    try { roots = [...(await get(home + '/robots.txt', 'text', 10000)).matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(x => x[1]); } catch (e) { /* none */ }
    if (!roots.length) roots = [home + '/news-sitemap.xml', home + '/sitemap_index.xml', home + '/sitemap.xml'];
    roots.sort((a, b) => (/news/i.test(b) ? 1 : 0) - (/news/i.test(a) ? 1 : 0));
    const out = new Map(), done = new Set();
    let reads = 0;
    const take = list => {
      for (const u of list) {
        if (out.size >= MAX_LIST) break;
        const path = /\/(20\d\d)\/(\d\d)\/(\d\d)\//.exec(u.loc);
        const byPath = path ? path[1] + '-' + path[2] + '-' + path[3] === day : null;
        const byDate = u.pub ? dayIn(u.pub, day) : null;
        // The URL's own date wins; then the news publication date; a lastmod alone only when it is that day.
        const yes = byPath != null ? byPath : byDate != null ? byDate : dayIn(u.mod, day);
        if (yes && onSite(u.loc, site) || (yes && globalThis.PP_NEWS_HOME)) out.set(linkKey(u.loc), { url: u.loc, title: u.title });
      }
    };
    const read = async (u, depth) => {
      if (done.has(u) || reads >= 8 || depth > 2) return;
      done.add(u); reads++;
      let xml;
      try { xml = await get(u, 'text', 20000); } catch (e) { return; }
      const { locs, maps } = parseMap(xml);
      take(locs);
      if (!maps.length) return;
      const has = t => x => t.some(k => x.loc.includes(k));
      let pick = maps.filter(has(dayTok));
      if (!pick.length) pick = maps.filter(has(monTok));
      if (!pick.length) pick = maps.filter(x => /news/i.test(x.loc));
      if (!pick.length) pick = maps.filter(x => x.mod && Date.parse(x.mod) >= dayOf(day).getTime()).slice(0, 3);
      for (const x of pick.slice(0, 4)) await read(x.loc, depth + 1);
    };
    for (const r of roots.slice(0, 4)) { if (out.size >= MAX_LIST) break; await read(r, 0); }
    stat('bn.list'); stat('bn.list.links', out.size);
    return [...out.values()];
  }

  // ---------------------------------------------------------------- the search of one day
  let RUN = null;
  const RUN_KEY = 'bnRun', STOP_KEY = 'bnStop';
  async function runInfo() { return (await api.storage.local.get(RUN_KEY).catch(() => ({})))[RUN_KEY] || null; }
  // Running on some PageProof page right now. A page that was closed or refreshed lets go of its lock
  // at once, so the next page need not wait for its heartbeat to go cold (2026-12-28).
  async function runActive() {
    const r = await runInfo();
    if (!r || r.end || Date.now() - (r.beat || 0) >= 90000) return false;
    if (!r.lock || typeof navigator === 'undefined' || !navigator.locks || !navigator.locks.query) return true;
    try { return (await navigator.locks.query()).held.some(l => l.name === LIVE_LOCK); } catch (e) { return true; }
  }
  async function stop() { if (RUN && !RUN.end) RUN.stop = true; await api.storage.local.set({ [STOP_KEY]: Date.now() }).catch(() => {}); }
  const stopAsked = async r => r.stop || (((await api.storage.local.get(STOP_KEY).catch(() => ({})))[STOP_KEY] || 0) > r.start && (r.stop = true));
  const dueFor = (cl, day) => cl.on && cl.sites.length && !(cl.weekdays && weekend(day));
  // Speed (bug check 2026-12-02): only that client's photos are read for the hint, not the whole
  // library (85,000 photos on a big Drive), and kept for 10 minutes.
  const LOOKS_BY = new Map();
  async function clientLooks(client) {
    const m = LOOKS_BY.get(client);
    if (m && Date.now() - m.at < 10 * 60000) return m.list;
    const list = [];
    for (const p of await FC.DB.by('photos', 'client', client)) if (p.look && !p.gone && p.look.length === 16) list.push({ id: p.id, client: p.client || '', a: parseInt(p.look.slice(0, 8), 16) >>> 0, b: parseInt(p.look.slice(8), 16) >>> 0 });
    LOOKS_BY.set(client, { at: Date.now(), list });
    return list;
  }
  // Recycled hint: the nearest of that client's photos to this picture's look.
  async function hintFor(img, client) {
    try {
      const blob = await get(img, 'blob', 15000);
      if (!blob || blob.size < 3000) return null;
      const look = await FC.lookHash(blob);
      const hit = PP_WATCH.nearest(await clientLooks(client), look, client);
      if (!hit) return null;
      const p = await FC.DB.get('photos', hit.photo);
      if (!p) return null;
      const rel = String(p.rel || p.id || '');
      return { id: p.id, file: p.name, rel, reg: /registered|\bVA\s?\d/i.test(rel) && !/not registered/i.test(rel), dist: hit.dist };
    } catch (e) { return null; }
  }
  // ---------------------------------------------------------------- speed (Ben, 2026-12-28)
  // "Far too slow to be useful." His stats: 20 to 26 minutes a day searched, nearly all of it the
  // 45 to 90 seconds between Google searches, nothing to look at until the very end, and about half
  // the searches wasted because a refreshed or closed page threw the whole run away. The wait stays
  // (it is what keeps Google from asking "are you a robot?"), but now:
  //  - each client's articles are read while waiting for the next Google search, and saved at once;
  //  - a closed or refreshed page carries on with the clients still to do (resume);
  //  - clients who were in the paper lately are searched first;
  //  - days next to each other share one Google search with the dates set to all of them (SPAN).
  const SPAN = 3;                  // days searched together
  // Days next to each other, at most SPAN together, oldest group first.
  function groupDays(days) {
    const out = [];
    for (const day of [...days].sort()) {
      const g = out[out.length - 1];
      if (g && g.length < SPAN && addDays(g[g.length - 1], 1) === day) g.push(day); else out.push([day]);
    }
    return out;
  }
  // The day in the article's own address (nypost.com/2026/12/22/...), or ''.
  const urlDay = u => { const m = /\/(20\d\d)\/(\d\d)\/(\d\d)\//.exec(u); return m ? m[1] + '-' + m[2] + '-' + m[3] : ''; };
  const LIVE_LOCK = 'pageproof-bn-live';
  const runDay = (day, opts = {}) => runDays([day], opts);
  // Several days next to each other in one go. Only one search runs at a time, on any PageProof page.
  async function runDays(days, opts = {}) {
    if (RUN && !RUN.end) return RUN;
    if (!opts.resume && await runActive()) return null;
    if (typeof navigator === 'undefined' || !navigator.locks) return runDaysNow(days, opts);
    return navigator.locks.request(LIVE_LOCK, { ifAvailable: true }, lock => lock ? runDaysNow(days, opts) : null);
  }
  // one: only this client (the Clients tab's Search now). Otherwise every client due that day.
  async function runDaysNow(days, opts) {
    days = [...days].sort();
    const c = await cfg(), all = await clients();
    // What each day still needs: { day, old0, finish, cls, d, bySite }.
    const S = new Map();
    for (const day of days) {
      const old0 = await getDay(day);
      // 4.133: a day with clients Google has not searched yet is finished, not searched from scratch:
      // only those clients, only the sites still missing (Search again on a finished day does them all).
      const finish = !opts.one && !opts.again && !!old0 && pendingOf(old0).length > 0;
      let cls = all.filter(cl => (opts.one ? cl.name === opts.one && cl.sites.length : dueFor(cl, day)));
      if (finish) cls = cls.filter(cl => missOf(old0.clients[cl.name]).length || !old0.clients[cl.name]).map(cl => ({ ...cl, all: cl.sites, sites: old0.clients[cl.name] ? cl.sites.filter(x => missOf(old0.clients[cl.name]).includes(x)) : cl.sites })).filter(cl => cl.sites.length);
      S.set(day, { day, old0, finish, cls });
    }
    const names = new Set([...S.values()].flatMap(s => s.cls.map(cl => cl.name)));
    const lastDay = days[days.length - 1];
    // 4.133 (Ben, 2026-12-04): Google already resting (robot check) when the search starts: nothing
    // is searched and no try is used up. The day searches by itself 2 minutes after the rest ends.
    const restUntil = names.size && !opts.force ? await FC.textResting('google') : 0;
    if (restUntil) {
      const at = restUntil + 2 * 60000;
      if (!opts.one) {
        for (const { day, old0, cls } of S.values()) {
          if (!cls.length) continue;
          // A day not searched before is saved with every client "not searched yet" (no rows), so the
          // page shows it waiting for Google instead of nothing.
          const keep = old0 || { day, by: opts.by || 'you', start: Date.now(), end: Date.now(), ms: 0, gV: 1, done: false, left: [], entered: {},
            clients: Object.fromEntries(cls.map(cl => [cl.name, { sites: cl.all || cl.sites, arts: [], google: 0, list: 0, sugg: [], gMiss: [...cl.sites] }])) };
          keep.retryAt = at; await putDay(keep);
        }
        await api.storage.local.set({ bnRetry: { at, day: lastDay } }).catch(() => {});
      }
      stat('bn.waitRest');
      return (RUN = { day: lastDay, days, start: Date.now(), end: Date.now(), beat: Date.now(), by: opts.by || 'you', clients: names.size, step: 'done', why: 'resting', until: restUntil, retryAt: opts.one ? 0 : at, gSkip: true, found: 0 });
    }
    const r = RUN = { day: lastDay, days, one: opts.one || '', lock: 1, range: opts.range || null, start: Date.now(), beat: Date.now(), by: opts.by || 'you', clients: names.size, ready: 0, step: 'google', gDone: 0, gTotal: 0, read: 0, total: 0, found: 0, now: '', end: 0, why: '' };
    const save = async () => { r.beat = Date.now(); await api.storage.local.set({ [RUN_KEY]: { ...r } }).catch(() => {}); };
    await api.storage.local.remove(STOP_KEY).catch(() => {});
    await save();
    const tick = setInterval(save, 20000);
    let asked = false;               // Google really answered at least once in this run
    for (const s of S.values()) {
      const old = s.old = s.old0 || { day: s.day, clients: {}, left: [], entered: {} };
      const part = opts.one || s.finish;
      const d = s.d = { ...old, day: s.day, start: r.start, by: r.by, clients: part ? { ...old.clients } : {}, left: part ? [...(old.left || [])] : [] };
      if (s.finish) for (const n of Object.keys(d.clients)) if (missOf(d.clients[n]).length && !s.cls.some(cl => cl.name === n)) d.clients[n] = { ...d.clients[n], gMiss: [] };
      // Every client starts with all its sites still to search (gMiss); a site comes off the list
      // only when Google's results for it were read. A robot check stops Google for this run.
      s.bySite = new Map();
      for (const cl of s.cls) {
        const was = (s.finish && old.clients[cl.name]) || {};
        d.clients[cl.name] = { sites: cl.all || cl.sites, arts: [], google: was.google || 0, list: 0, sugg: [], gMiss: [...cl.sites] };
        for (const x of cl.sites) { if (!s.bySite.has(x)) s.bySite.set(x, []); s.bySite.get(x).push(cl); }
      }
    }
    // Saved after every client, so there is something to look at within a minute or two and a closed
    // page loses nothing. A day that was already finished and is searched again stays finished until
    // this run ends: a client not reached yet keeps what it had.
    const checkpoint = async day => {
      const s = S.get(day), d = s.d;
      const cur = (await getDay(day)) || s.old;
      keepReview(d, cur, opts.one);
      const redo = !!s.old0 && !s.finish;
      const cl2 = !redo ? d.clients : Object.fromEntries(Object.entries(d.clients).map(([n, x]) => [n, missOf(x).length && (s.old.clients || {})[n] ? { ...x, gMiss: missOf(s.old.clients[n]) } : x]));
      await putDay({ ...d, clients: cl2, end: Date.now(), ms: (s.old.ms || 0) + Math.round((Date.now() - r.start) / days.length), gV: 1, robot: false, stopped: false, retryAt: 0, done: redo ? !!s.old.done : false });
    };
    const suggs = {};
    // ---- reading. Every article once per run, for every client on that site.
    const READ = new Map();          // linkKey -> { ok, pub } (read), so a second client's link is only noted
    const lists = new Map();         // site -> Map(linkKey -> { url, title, day }) (only with bnCfg.lists)
    const put = (list, l) => { if (!list.some(x => linkKey(x.url) === linkKey(l.url))) list.push({ url: l.url, title: l.title || '' }); };
    // Which of the run's days an article belongs to: with one day, that day (another published day is
    // left out, below). With several, its published day; not known = all of the search's days.
    const note = (link, name, jobDays, got) => {
      const key = linkKey(link.url), dd = jobDays.length === 1 ? jobDays : got.pub ? jobDays.filter(x => x === got.pub) : jobDays;
      for (const day of dd) {
        const x = S.get(day).d.clients[name]; if (!x) continue;
        if (jobDays.length > 1) x.google++;
        // Google listed it for this client: kept to show "Google listed it, no credited photo found".
        if (got.ok) { put(x.listed || (x.listed = []), link); if (x.unread) x.unread = x.unread.filter(l => linkKey(l.url) !== key); } else put(x.unread || (x.unread = []), link);
      }
    };
    // Reads one article; { ok, pub, lost } (lost: a credited photo whose day could not be told).
    const readOne = async (link, site, via, jobDays) => {
      const key = linkKey(link.url);
      if (READ.has(key)) return READ.get(key);
      r.reading = link.url; r.total++; await save();
      let html = '';
      try { html = await get(link.url, 'text', 20000); } catch (err) { html = ''; }
      // 4.138: a news site that turns away a plain page read is read in a quiet tab instead,
      // like a person opening it. Still unreadable: those clients get "check by hand", never
      // No Image Found.
      if (!html || html.length < 5000) { const t = await readInTab(link.url); if (t && t.length > (html || '').length) { html = t; stat('bn.page.tab'); } }
      r.read++;
      const got = { ok: !!html, pub: urlDay(link.url), lost: false };
      READ.set(key, got);
      if (!html) { stat('bn.page.fail'); return got; }
      stat('bn.page');
      // Quick look first: an article that names none of the clients is not read further.
      const low = norm(html);
      const named = cl => cl.words.some(w => low.includes(norm(w))) || (cl.last.length > 3 && low.includes(cl.last.toLowerCase()));
      const who = [...new Map([...S.values()].flatMap(s => s.bySite.get(site) || []).filter(named).map(cl => [cl.name, cl])).values()];
      if (!who.length) { const t = days.length > 1 && typeof PP_WATCH !== 'undefined' ? PP_WATCH.articleDay(html) : 0; if (t) got.pub = dayStr(new Date(t)); return got; }
      const a = readArticle(html, link.url, who);
      got.pub = a.pub || '';
      const day = a.pub && S.has(a.pub) ? a.pub : !a.pub && jobDays.length === 1 ? jobDays[0] : '';
      if (!day) {
        const has = who.filter(cl => a.per[cl.name].pics.length);
        if (!a.pub) { got.lost = has.length > 0; if (got.lost) READ.delete(key); return got; }
        const d = S.get(jobDays[jobDays.length - 1]).d;
        if (has.length && !d.left.some(l => linkKey(l.url) === key)) d.left.push({ url: link.url, title: a.title, pub: a.pub, clients: has.map(cl => cl.name) });
        stat('bn.otherDay'); return got;
      }
      const s = S.get(day), here = s.bySite.get(site) || [];
      for (const cl of who) {
        if (!here.some(x => x.name === cl.name)) continue;
        const p = a.per[cl.name], x = s.d.clients[cl.name];
        for (const sg of p.sugg) (suggs[cl.name] || (suggs[cl.name] = new Set())).add(sg);
        if (!p.pics.length || x.arts.some(y => y.key === key)) continue;
        const subject = subjectOf(a.title, link.url);
        const pics = [];
        for (const [i, pic] of p.pics.entries()) {
          const hint = await hintFor(pic.img, cl.name);
          // One of the client's own photos was in the paper: tagged Published (search pick 5).
          if (hint && hint.id && !pic.pool) await FC.paperPhoto(hint.id, link.url, a.pub || day).catch(() => {});
          pics.push({ ...pic, hint, status: pic.pool ? 'pool' : 'new', file: fileName(day, subject + (i ? i + 1 : ''), cl.last, pic.pool) });
        }
        x.arts.push({ url: link.url, key, title: a.title, site, pub: a.pub, via, pics, subject, known: !!cl.known[key], status: 'look' });
        r.found += pics.length; stat('bn.photos', pics.length);
      }
      return got;
    };
    // Reading runs beside the Google searches (in the wait between them), one article at a time.
    let line = Promise.resolve(), readErr = null;
    const queue = fn => { line = line.then(() => (readErr ? null : fn())).catch(e => { readErr = e; }); return line; };
    try {
      if (!names.size) { r.why = 'none'; return r; }
      // One Google search per client and news site (GROUP), for all of its days in this run.
      const byKey = new Map();
      for (const s of S.values()) for (const [site, list] of s.bySite) for (let i = 0; i < list.length; i += GROUP) {
        const g = list.slice(i, i + GROUP), k = site + '|' + g.map(x => x.name).join('|');
        if (!byKey.has(k)) byKey.set(k, { site, cls: g, days: [] });
        byKey.get(k).days.push(s.day);
      }
      // Clients who were in the paper most lately come first: their photos are ready soonest.
      const F = (await foundDays().catch(() => ({ found: {} }))).found || {};
      const newest = j => j.cls.reduce((a, cl) => ((F[cl.name] || '') > a ? F[cl.name] : a), '');
      const jobs = [...byKey.values()].map((j, i) => ({ ...j, i, f: newest(j) })).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : a.i - b.i));
      // Ben 2026-12-02: reading each news site's whole list of the day (250 NY Post articles
      // after Google was done) took far too long for what it added, and Google is consistent
      // enough. So it is off: only Google's results are read. (bnCfg.lists = true brings it back.)
      const useLists = !!c.lists;
      r.gTotal = jobs.length + (useLists ? [...S.values()].reduce((a, s) => a + s.bySite.size, 0) : 0);
      for (const s of useLists ? S.values() : []) for (const site of s.bySite.keys()) {
        if (await stopAsked(r)) break;
        r.now = site + ': the day\'s list of articles'; await save();
        let list = [];
        try { list = await listDay(site, s.day); } catch (e) { list = []; }
        const m = lists.get(site) || new Map(); lists.set(site, m);
        for (const l of list) m.set(linkKey(l.url), { ...l, day: s.day });
        for (const cl of s.bySite.get(site)) s.d.clients[cl.name].list += list.length;
        r.gDone++; await save();
      }
      const waiting = new Map();     // client -> its jobs not finished yet
      for (const j of jobs) for (const cl of j.cls) waiting.set(cl.name, (waiting.get(cl.name) || 0) + 1);
      const viaOf = (site, url) => (lists.has(site) && lists.get(site).has(linkKey(url)) ? ['google', 'list'] : ['google']);
      let robot = false, gSkip = false;
      for (let k = 0; k < jobs.length; k++) {
        const j = jobs[k];
        if (await stopAsked(r) || readErr) break;
        if (robot) { gSkip = true; break; }
        r.now = 'Google: ' + queryOf(j.cls, j.site); await save();
        const span = j.days.length > 1, forName = j.cls.length === 1 ? j.cls[0].name : '';
        j.lost = false;
        const readLinks = links => queue(async () => {
          for (const l of links) {
            if (await stopAsked(r)) { j.cut = true; return; }
            const got = await readOne(l, j.site, viaOf(j.site, l.url), j.days);
            if (got.lost) j.lost = true;
            else for (const cl of j.cls) if (!forName || cl.name === forName) note(l, cl.name, j.days, got);
          }
        });
        const g = await googleDay(j.cls, j.site, span ? j.days[0] + '..' + j.days[j.days.length - 1] : j.days[0], { force: !!opts.force, onLinks: readLinks, onAsk: on => { r.ask = on; r.now = on ? 'Google asked "are you a robot?". Answer it in the tab that opened; the search carries on after.' : r.now; save(); } });
        if (span) stat('bn.span');
        if (g.asked) asked = true;
        if (g.robot) robot = true;
        const failed = g.resting || g.robot || g.why;
        if (failed) gSkip = true;
        r.gDone++; await save();
        // The site comes off the client's list once its articles are read too, and the day is saved.
        const finishJob = async () => {
          if (j.cut || await stopAsked(r)) return;
          if (failed) { for (const day of j.days) await checkpoint(day); return; }
          // Several days in one search: if Google had more than PageProof reads, or a credited photo's
          // day could not be told, each day is searched by itself after all, so nothing is missed.
          if (span && (!g.full || j.lost)) {
            stat('bn.span.redo'); r.gTotal += j.days.length;
            for (const cl of j.cls) waiting.set(cl.name, waiting.get(cl.name) + j.days.length);
            jobs.push(...j.days.map(day => ({ site: j.site, cls: j.cls, days: [day] })));
          } else for (const day of j.days) for (const cl of j.cls) {
            const x = S.get(day).d.clients[cl.name]; x.gMiss = x.gMiss.filter(z => z !== j.site); if (!span) x.google += g.links.length;
          }
          for (const cl of j.cls) { const n = waiting.get(cl.name) - 1; waiting.set(cl.name, n); if (!n) { r.ready++; if (r.ready === 1 && typeof PP_STATS !== 'undefined') PP_STATS.time('bn.first', Date.now() - r.start); } }
          for (const day of j.days) await checkpoint(day);
          r.saved = Date.now(); await save();
        };
        const done = queue(finishJob);
        // The last searches wait for their reading: it may add day by day searches.
        if (k === jobs.length - 1) { r.step = 'read'; await done; if (k < jobs.length - 1) r.step = 'google'; }
      }
      r.step = 'read'; r.now = ''; await save();
      await line;
      // Articles only on a news site's own list (bnCfg.lists).
      for (const [site, m] of lists) for (const l of m.values()) { if (readErr || await stopAsked(r)) break; const s = S.get(l.day); if (s) await readOne(l, site, ['list'], [l.day]); }
      if (readErr) throw readErr;
      if (robot) r.robot = true;
      if (gSkip) r.gSkip = true;
      // Wordings not on a client's list, counted across days (pick 21).
      if (Object.keys(suggs).length) {
        const c2 = await cfg();
        for (const [n, set] of Object.entries(suggs)) {
          const x = c2.clients[n]; if (!x) continue;
          x.suggest = x.suggest || {};
          for (const t of set) if (!(x.no || []).includes(t) && !(x.words || []).includes(t)) x.suggest[t] = (x.suggest[t] || 0) + 1;
          for (const s of S.values()) if (s.d.clients[n] && s.cls.some(cl => cl.name === n)) s.d.clients[n].sugg = [...set];
        }
        await setCfg(c2);
      }
      r.why = (await stopAsked(r)) ? 'stopped' : '';
    } catch (e) { r.why = r.why || String(e && e.message || e); console.warn('PageProof Breaking News:', e); await line; }
    finally {
      clearInterval(tick);
      const end = Date.now(); r.now = '';
      if (r.why !== 'none') {
        let retry = 0;
        for (const s of S.values()) {
          if (!s.cls.length) continue;
          const { d, old, cls, day } = s;
          d.end = end; d.ms = (old.ms || 0) + Math.round((end - r.start) / days.length); d.robot = !!r.robot; d.stopped = r.why === 'stopped';
          d.gV = 1;
          // A run that broke (an error) leaves every client it did not search as not searched.
          if (r.why && r.why !== 'stopped') for (const cl of cls) if (d.clients[cl.name] && !d.clients[cl.name].gMiss) d.clients[cl.name].gMiss = [...cl.sites];
          // 4.133 (Ben, 2026-12-04): the day is done only when every client's Google search happened.
          // It used to count as done after 3 robot checks, and the clients Google never searched got
          // "No Image Found" rows ready for the portal. Now they stay "not searched yet".
          d.done = opts.one ? !!old.done : !d.stopped && !pendingOf(d).length;
          if (!opts.one && !d.stopped && pendingOf(d).length) {
            // Pick 3 (2026-12-02): it runs again by itself once Google's rest is over (alarm bnRetry),
            // keeping everything found so far. Only a run where Google really answered with a robot
            // check (or an unreadable page) uses up one of the 3 tries of the day; a run that found
            // Google already resting does not. After 3, it waits for you or the next morning.
            d.gTries = (old.gTries || 0) + (asked ? 1 : 0);
            if (d.gTries < 3) {
              const until = await FC.textResting('google');
              d.retryAt = Math.max(until, Date.now()) + (until ? 2 : 30) * 60000;
              d.gGaveUp = false;
              if (!retry || d.retryAt < retry) { retry = d.retryAt; await api.storage.local.set({ bnRetry: { at: d.retryAt, day } }).catch(() => {}); }
            } else { d.retryAt = 0; d.gGaveUp = true; }
          } else if (!opts.one && !d.stopped) { d.retryAt = 0; d.gGaveUp = false; d.gTries = 0; }
          // Bug check 2026-12-02: "Search again" used to start the day from nothing, so your
          // answers (New / Pool / Recycled / Not theirs, file names, descriptions, Saved, skipped
          // articles) were lost, and anything marked Entered while it ran was overwritten.
          // Now the day as it is right now is read again and kept, with the new finds added.
          try { keepReview(d, (await getDay(day)) || old, opts.one); } catch (e) { console.warn('PageProof Breaking News keep answers:', e); }
          await putDay(d);
          if (d.done && typeof PP_STATS !== 'undefined') PP_STATS.time('bn.day', (end - r.start) / days.length);
        }
      }
      r.end = Date.now(); r.step = 'done';
      await save();
      stat('bn.run'); if (typeof PP_STATS !== 'undefined') PP_STATS.time('bn.run', r.end - r.start);
    }
    return r;
  }
  // The search a closed or refreshed page left part way: carried on by the next PageProof page.
  // Not one you stopped, not one older than 12 hours.
  async function resume() {
    const r = await runInfo();
    if (!r || r.end || !r.lock || r.stop || r.one || Date.now() - r.start > 12 * 3600000 || await runActive()) return null;
    if ((((await api.storage.local.get(STOP_KEY).catch(() => ({})))[STOP_KEY]) || 0) > r.start) return null;
    stat('bn.resume');
    if (r.range) return runRange(r.range.from, r.range.to, { by: r.by });
    const days = [];
    for (const day of r.days || [r.day]) if (!dayDone(await getDay(day))) days.push(day);
    if (!days.length) return null;
    const go = () => runDays(days, { by: r.by });
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request('pageproof-bn-run', { ifAvailable: true }, lock => lock ? go() : null);
    return go();
  }

  // What you already did on a day stays when it is searched again: your answers on each article
  // and picture, Entered marks, and articles found before that this search did not find again
  // (a stopped search, or Google resting). Clients this search did not cover keep their rows.
  function keepReview(d, cur, one) {
    if (!cur) return;
    d.entered = { ...(cur.entered || {}) };
    for (const [n, was] of Object.entries(cur.clients || {})) {
      const x = d.clients[n];
      if (!x || (one && n !== one)) { d.clients[n] = was; continue; }
      const prev = new Map((was.arts || []).map(a => [a.key, a]));
      for (const a of x.arts || []) {
        const p = prev.get(a.key); if (!p) continue;
        prev.delete(a.key);
        for (const f of ['saved', 'savedAt', 'proof', 'subject']) if (p[f] != null) a[f] = p[f];
        if (p.status) a.status = p.status;
        const pics = new Map((p.pics || []).map(q => [linkKey(q.img), q]));
        for (const q of a.pics || []) { const o = pics.get(linkKey(q.img)); if (o) { q.status = o.status; q.file = o.file; q.desc = o.desc; if (o.hint && !q.hint) q.hint = o.hint; } }
      }
      for (const p of prev.values()) x.arts.push(p);
      if (!x.sugg || !x.sugg.length) x.sugg = was.sugg || [];
      // Bug check 4 (2026-12-07): articles an earlier run of this day could not open ("Check by
      // hand") and articles Google listed were dropped when the day was finished after a robot
      // check (only the missing sites are searched then), so the client could get a wrong
      // No Image Found row. They stay now, unless this run read that article after all.
      const readNow = new Set([...(x.listed || []), ...(x.arts || [])].map(l => linkKey(l.url)));
      const keepLinks = (mine, old, skip) => { const have = new Set((mine || []).map(l => linkKey(l.url))); const add = (old || []).filter(l => !have.has(linkKey(l.url)) && !(skip && skip.has(linkKey(l.url)))); return add.length ? [...(mine || []), ...add] : mine; };
      const un = keepLinks(x.unread, was.unread, readNow); if (un && un.length) x.unread = un;
      const li = keepLinks(x.listed, was.listed, null); if (li && li.length) x.listed = li;
    }
    for (const l of cur.left || []) if (!(d.left || (d.left = [])).some(m => linkKey(m.url) === linkKey(l.url))) d.left.push(l);
  }

  // ---------------------------------------------------------------- the morning run and catching up
  // Days in the last week that no one searched (for clients due that day), oldest first.
  // auto: only days the morning run may start now. A day waiting for Google's rest to end has its
  // own alarm (bnRetry), and a day that got 3 robot checks waits 12 hours, so opening a PageProof
  // page never starts it again early (4.133: before, each page opening used up one of the 3 tries).
  async function missing(now = new Date(), auto = false) {
    const cls = await clients(), out = [];
    for (let i = 7; i >= 1; i--) {
      const day = dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
      if (!cls.some(cl => dueFor(cl, day))) continue;
      const d = await getDay(day);
      if (dayDone(d)) continue;
      if (auto && d && ((d.retryAt || 0) > now.getTime() || (d.gGaveUp && now.getTime() - (d.end || 0) < 12 * 3600000))) continue;
      out.push(day);
    }
    return out;
  }
  // By itself: yesterday, then up to 2 other missed days of the last week. Only one PageProof page runs it.
  async function autoRun(why = 'auto') {
    const c = await cfg();
    if (!c.auto && why === 'auto') return null;
    const go = async () => {
      if (RUN && !RUN.end) return null;
      // Days next to each other (a weekend) are searched together, the newest ones first.
      const days = (await missing(new Date(), true)).reverse().slice(0, 3);
      let last = null;
      for (const g of groupDays(days).reverse()) { last = await runDays(g, { by: 'auto' }); if (!last || last.why === 'stopped' || last.why === 'resting' || last.robot || last.gSkip) break; }
      return last;
    };
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request('pageproof-bn-run', { ifAvailable: true }, lock => lock ? go() : null);
    return go();
  }
  // A PageProof page opening after the morning time, with yesterday not searched yet: run it now.
  async function autoDue(now = new Date()) {
    const c = await cfg();
    if (!c.auto || !Object.values(c.clients).some(x => x.on !== false && (x.sites || []).length)) return false;
    const [h, m] = c.time.split(':').map(Number);
    if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return false;
    return (await missing(now, true)).includes(yesterday(now));
  }

  // ---------------------------------------------------------------- a date range (Ben, 2026-12-03)
  // "Sometimes we have to search multiple days at a time due to being out a couple days or
  // holidays or vacations." A range is searched one day after another, each day saved as its own
  // day (its own portal rows, Search Date and Past days line), exactly as if it had been searched
  // that morning. So the days count as searched for the check-in alert too.
  const RANGE_MAX = 31;            // days in one range
  // The oldest day that can be searched is the oldest day still kept (60 days).
  const rangeLimits = (now = new Date()) => ({ min: dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (KEEP_DAYS - 1))), max: yesterday(now), most: RANGE_MAX });
  // { from, to, days: [{ day, due (clients), done }], todo: [days to search], clipped }
  async function rangeDays(from, to, opts = {}) {
    const L = rangeLimits(opts.now);
    if (!/^\d{4}-\d\d-\d\d$/.test(from || '')) from = L.max;
    if (!/^\d{4}-\d\d-\d\d$/.test(to || '')) to = from;
    if (from > to) [from, to] = [to, from];
    let clipped = false;
    if (to > L.max) { to = L.max; clipped = true; }
    if (from < L.min) { from = L.min; clipped = true; }
    if (from > to) from = to;
    if (between(from, to) + 1 > RANGE_MAX) { from = addDays(to, -(RANGE_MAX - 1)); clipped = true; }
    const cls = (await clients()).filter(cl => !opts.one || cl.name === opts.one), days = [];
    for (let s = from; s <= to; s = addDays(s, 1)) {
      const due = cls.filter(cl => dueFor(cl, s)).length;
      const d = due ? await getDay(s) : null;
      days.push({ day: s, due, done: opts.one ? !!(d && d.done && (d.clients || {})[opts.one] && !missOf(d.clients[opts.one]).length) : dayDone(d) });
    }
    const todo = days.filter(x => x.due && (opts.again || !x.done)).map(x => x.day);
    return { from, to, days, todo, clipped };
  }
  // Searches the range's days oldest first. Days already searched are left alone unless
  // opts.again. Stops when Stop is pressed or Google asks for a robot check (those days stay
  // "to do"). opts.onDay(i, n, day) after each day. Only one PageProof page runs it.
  async function runRange(from, to, opts = {}) {
    const R = await rangeDays(from, to, opts);
    const go = async () => {
      if ((RUN && !RUN.end) || await runActive()) return { ...R, busy: true, ran: [], found: 0 };
      const out = { ...R, ran: [], found: 0, why: '' };
      let at = 0;
      for (const g of groupDays(R.todo)) {
        const r = await runDays(g, { by: opts.by || 'you', one: opts.one, again: opts.again, range: { from: R.from, to: R.to, i: at + 1, k: g.length, n: R.todo.length } });
        if (!r) { out.why = 'busy'; break; }
        at += g.length;
        if (r.why === 'none') continue;
        if (r.why === 'resting') { out.why = 'google'; break; }
        for (const day of g) { const d = await getDay(day); if (dayDone(d) || (opts.one && d && !missOf((d.clients || {})[opts.one]).length)) out.ran.push(day); }
        out.found += r.found || 0;
        if (opts.onDay) { try { opts.onDay(at, R.todo.length, g[g.length - 1]); } catch (e) { /* page gone */ } }
        if (r.why === 'stopped') { out.why = 'stopped'; break; }
        if (r.robot || r.gSkip) { out.why = 'google'; break; }
        if (r.why) { out.why = r.why; break; }
      }
      out.left = R.todo.filter(d => !out.ran.includes(d));
      stat('bn.range'); stat('bn.range.days', out.ran.length);
      return out;
    };
    if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request('pageproof-bn-run', { ifAvailable: true }, lock => lock ? go() : { ...R, busy: true, ran: [], found: 0 });
    return go();
  }

  // ---------------------------------------------------------------- portal rows
  // One row per article (its pictures' statuses together, as the portal's Found from URL allows
  // several), and a "No Image Found" row for each client with nothing that day.
  const STATUS = { new: 'New Image Found', pool: 'New Image-Pool', rec: 'Recycled Registered', recn: 'Recycled Not Registered', none: 'No Image Found' };
  function rowsOf(d, cls) {
    const rows = [];
    if (!d) return rows;
    const names = Object.keys(d.clients || {}).sort((a, b) => a.localeCompare(b));
    for (const n of names) {
      const x = d.clients[n], cl = (cls || []).find(c => c.name === n);
      const arts = (x.arts || []).filter(a => a.status !== 'skip' && !a.known);
      const used = arts.map(a => ({ a, pics: a.pics.filter(p => p.status !== 'no') })).filter(o => o.pics.length);
      for (const { a, pics } of used) {
        const nw = pics.filter(p => p.status === 'new'), pl = pics.filter(p => p.status === 'pool'), rc = pics.filter(p => p.status === 'rec');
        const recReg = rc.filter(p => !p.hint || p.hint.reg !== false), recNot = rc.filter(p => p.hint && p.hint.reg === false);
        const statuses = [nw.length && 'new', pl.length && 'pool', recReg.length && 'rec', recNot.length && 'recn'].filter(Boolean);
        rows.push({ key: n + '|' + a.key, client: n, portalNo: cl ? cl.portalNo : '', date: slash(d.day), day: d.day, url: a.url, statuses, found: STATUS[statuses[0]],
          news: nw.map(p => ({ img: p.img, file: p.file, desc: p.desc })), pools: pl.map(p => ({ img: p.img, file: p.file })),
          recs: rc.map(p => ({ file: (p.hint && p.hint.file) || '', orig: '' })), recReg: recReg.length, recNot: recNot.length, note: '', title: a.title });
      }
      // 4.133: never a No Image Found row for a client Google has not searched yet.
      if (!used.length && !(x.arts || []).some(a => a.known) && !missOf(x).length && !(x.unread || []).length) rows.push({ key: n + '|none', client: n, portalNo: cl ? cl.portalNo : '', date: slash(d.day), day: d.day, url: '', statuses: ['none'], found: STATUS.none, news: [], pools: [], recs: [], note: '', title: '' });
    }
    for (const r of rows) r.entered = !!(d.entered || {})[r.key];
    return rows;
  }
  const csvCell = v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
  function csv(rows) {
    const head = ['Client', 'Search Date', 'URL Found', 'Found from URL', '#Found URL (New)', '#Found Image (New)', 'Image URLs', 'Upload Image files', 'Artwork Descriptions', '#Found URL (Pool)', '#Found Image (Pool)', 'Pool Image URLs', '#Found (Recycled)', 'Copyright File Names', 'Note', 'Entered'];
    const lines = [head.join(',')];
    for (const r of rows) lines.push([r.client, r.date, r.url, r.statuses.map(s => STATUS[s]).join('; '), r.news.length ? 1 : '', r.news.length || '', r.news.map(p => p.img).join(' '), r.news.map(p => p.file).join(' '), r.news.map(p => p.desc).join(' | '),
      r.pools.length ? 1 : '', r.pools.length || '', r.pools.map(p => p.img).join(' '), r.recs.length || '', r.recs.map(p => p.file).join(' '), r.note, r.entered ? 'yes' : ''].map(csvCell).join(','));
    return lines.join('\r\n');
  }
  async function markEntered(day, key, on = true) {
    const d = await getDay(day); if (!d) return;
    d.entered = d.entered || {};
    if (on) d.entered[key] = Date.now(); else delete d.entered[key];
    await putDay(d);
    // The newest day entered, per client (the Past days tab and Learn from an export use it).
    if (on) { const n = key.split('|')[0]; await updClient(n, x => { if (!x.lastEntered || x.lastEntered < day) x.lastEntered = day; }); }
  }

  // ---------------------------------------------------------------- learn from the portal's export
  // The BN URLS tab's Export file (Excel or CSV): the news sites the client's articles came from,
  // every article already entered (searches leave them out), and the newest Search Date.
  function learn(rowsIn) {
    const rows = rowsIn.filter(r => r && typeof r === 'object');
    const keys = rows.length ? Object.keys(rows[0]) : [];
    const col = re => keys.find(k => re.test(String(k)));
    const cu = col(/url\s*found/i) || col(/^url$/i), cd = col(/search\s*date/i), cs = col(/found\s*from/i);
    const sites = {}, known = {};
    let last = '', found = '';
    const today = dayStr(new Date());
    for (const r of rows) {
      const u = String(r[cu] || '').trim();
      if (/^https?:/i.test(u)) { const h = hostOf(u); if (h) sites[h] = (sites[h] || 0) + 1; known[linkKey(u)] = 1; }
      const v = r[cd];
      let t = v instanceof Date ? v : null;
      if (!t && v) { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(v)); if (m) t = new Date(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1] - 1, +m[2]); else if (Date.parse(v)) t = new Date(Date.parse(v)); }
      if (t && !isNaN(t)) {
        const s = dayStr(t); if (s > last) last = s;
        // Gone quiet: the newest row that is a find (a link, and not No Image Found / Awaiting).
        if (/^https?:/i.test(u) && !/no image|awaiting/i.test(String(r[cs] || '')) && s > found && s <= today) found = s;
      }
    }
    return { rows: rows.length, cols: { url: cu || '', date: cd || '', status: cs || '' }, sites: Object.entries(sites).sort((a, b) => b[1] - a[1]), known, last, found };
  }
  async function applyLearn(name, got) {
    await updClient(name, x => {
      x.sites = [...new Set([...(x.sites || []), ...got.sites.filter(([, n]) => n >= 3 || got.sites.length <= 3).map(([h]) => cleanSite(h))])];
      x.known = { ...(x.known || {}), ...got.known };
      if (got.last && (!x.lastEntered || got.last > x.lastEntered)) x.lastEntered = got.last;
      if (got.found && (!x.lastFound || got.found > x.lastFound)) x.lastFound = got.found;
    });
  }

  // ---------------------------------------------------------------- search new photos soon (pick 19)
  // The saved file names wait here (30 days). When the photo shows up in Drive under that name,
  // Keep searching takes it first (fc-store.js plan).
  async function searchSoon(names) {
    const cur = (await api.storage.local.get('bnSoon').catch(() => ({}))).bnSoon || {};
    const cut = Date.now() - 30 * DAY;
    for (const [k, t] of Object.entries(cur)) if (t < cut) delete cur[k];
    for (const n of names) cur[String(n).toLowerCase()] = Date.now();
    await api.storage.local.set({ bnSoon: cur });
  }

  // ---------------------------------------------------------------- gone quiet (Ben, 2026-12-03)
  // "For any client we have set up in Breaking News, if we do not find a link in over 7 days with
  // an image of theirs, we need an alert to check in." A client that is on (with news sites) and
  // has no article with one of their photos for over 7 days shows on Home, in the pop-up and on
  // the Clients tab. Checked in starts their 7 days again. The newest find comes from the kept
  // days (an article skipped or every photo marked Not theirs does not count) and from a portal
  // export (Learn from a portal export: rows that are not No Image Found).
  // bnCfg.quietDays (default 7, 0 = off). Per client: lastFound 'YYYY-MM-DD' (from an export),
  // checks [{ at, by, note }] (newest last).
  const QUIET_DAYS = 7;
  const between = (a, b) => Math.round((dayOf(b) - dayOf(a)) / DAY);
  let QMEMO = null;
  // From the kept days: each client's newest day with a find, oldest day searched, days searched.
  async function foundDays() {
    const list = await dayList(), key = list.join(',');
    if (QMEMO && QMEMO.key === key && Date.now() - QMEMO.t < 60000) return QMEMO.v;
    const found = {}, first = {}, done = {};
    for (const day of list) {
      const d = await getDay(day); if (!d) continue;
      for (const [n, x] of Object.entries(d.clients || {})) {
        if (!first[n] || day < first[n]) first[n] = day;
        if (d.done && !missOf(x).length) (done[n] || (done[n] = new Set())).add(day);
        if ((!found[n] || day > found[n]) && (x.arts || []).some(a => a.status !== 'skip' && (a.pics || []).some(p => p.status !== 'no'))) found[n] = day;
      }
    }
    const v = { found, first, done };
    QMEMO = { key, t: Date.now(), v };
    return v;
  }
  // Every client that is on with a news site: { name, last, from, days, quiet, never, unsearched, check }.
  async function quiet(now = new Date()) {
    const c = await cfg(), today = dayStr(now), lim = c.quietDays;
    const F = await foundDays(), rows = [], oldest = rangeLimits(now).min;
    for (const name of Object.keys(c.clients)) {
      const cl = clientCfg(c, name), x = c.clients[name];
      if (!cl.on || !cl.sites.length) continue;
      const last = [F.found[name] || '', /^\d{4}-\d\d-\d\d$/.test(x.lastFound || '') ? x.lastFound : ''].sort().pop();
      // Never found yet: counted from the day they were added (or first searched).
      const from = last || (x.added ? dayStr(new Date(x.added)) : F.first[name] || '');
      if (!from) { rows.push({ name, last: '', from: '', days: 0, quiet: false, never: true, unsearched: 0, check: null }); continue; }
      const check = (x.checks || []).slice(-1)[0] || null;
      const chk = check && check.at ? dayStr(new Date(check.at)) : '';
      const clock = chk > from ? chk : from;
      const days = Math.max(0, between(from, today)), wait = Math.max(0, between(clock, today));
      // Days in that time nobody searched for them (the computer was off, Google resting).
      // (Days older than the 60 kept are not known either way, so they are not counted.)
      let unsearched = 0, missFrom = '', missTo = '';
      for (let s = addDays(clock, 1); s < today; s = addDays(s, 1)) {
        if (s < oldest || !dueFor(cl, s) || (F.done[name] && F.done[name].has(s))) continue;
        unsearched++; if (!missFrom) missFrom = s; missTo = s;
      }
      // Date range (2026-12-03): a day nobody searched is not a day with nothing found. Only the
      // searched days count toward the alert. Over the limit only because days were not searched:
      // "behind", with a button to search those days (a range) instead of a check-in.
      const quietNow = lim > 0 && wait - unsearched > lim;
      rows.push({ name, last, from, days, wait, quiet: quietNow, behind: lim > 0 && !quietNow && wait > lim && unsearched > 0, never: !last, unsearched, missFrom, missTo, check, who: cl.who });
    }
    rows.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
    const q = rows.filter(r => r.quiet);
    // The toolbar pop-up reads this small copy.
    try {
      const old = (await api.storage.local.get('bnQuietCount').catch(() => ({}))).bnQuietCount || {};
      if (old.n !== q.length || old.w !== rows.length || Date.now() - (old.at || 0) > 3600000) await api.storage.local.set({ bnQuietCount: { n: q.length, w: rows.length, at: Date.now(), names: q.slice(0, 5).map(r => r.name) } });
    } catch (e) { /* no storage */ }
    return { lim, rows, quiet: q, behind: rows.filter(r => r.behind) };
  }
  async function checkIn(name, by, note) {
    const at = Date.now();
    await updClient(name, x => { x.checks = [...(x.checks || []), { at, by: String(by || '').slice(0, 60), note: String(note || '').slice(0, 300) }].slice(-20); });
    return at;
  }
  async function undoCheckIn(name, at) { await updClient(name, x => { x.checks = (x.checks || []).filter(k => k.at !== at); }); }

  // ---------------------------------------------------------------- stats (pick 24)
  async function stats(month) {
    const m = month || dayStr(new Date()).slice(0, 7);
    const out = { month: m, days: 0, ms: 0, new: 0, pool: 0, rec: 0, none: 0, arts: 0, listOnly: 0, googleOnly: 0, both: 0, entered: 0, rows: 0, clients: {} };
    const cls = await clients();
    for (const day of await dayList()) {
      if (!day.startsWith(m)) continue;
      const d = await getDay(day); if (!d) continue;
      out.days++; out.ms += d.ms || 0;
      for (const r of rowsOf(d, cls)) { out.rows++; if (r.entered) out.entered++; if (r.statuses[0] === 'none') { out.none++; const c = out.clients[r.client] || (out.clients[r.client] = { new: 0, pool: 0, rec: 0, none: 0 }); c.none++; } }
      for (const [n, x] of Object.entries(d.clients || {})) {
        const c = out.clients[n] || (out.clients[n] = { new: 0, pool: 0, rec: 0, none: 0 });
        for (const a of x.arts || []) {
          if (a.status === 'skip' || a.known) continue;
          out.arts++;
          const v = a.via || [];
          if (v.includes('list') && !v.includes('google')) out.listOnly++; else if (v.includes('google') && !v.includes('list')) out.googleOnly++; else out.both++;
          for (const p of a.pics) if (p.status === 'new') { out.new++; c.new++; } else if (p.status === 'pool') { out.pool++; c.pool++; } else if (p.status === 'rec') { out.rec++; c.rec++; }
        }
      }
    }
    return out;
  }

  return { get, readInTab, DAY, dayStr, dayOf, yesterday, addDays, dots, slash, weekend, cfg, setCfg, clients, clientCfg, addClient, updClient, dropClient, lastOf, getDay, putDay, dayList,
    subjectOf, fileName, bigImg, picsOf, credits, suggestion, descOf, readArticle, parseMap, listDay, googleDay, googleUrl, runDay, runDays, groupDays, SPAN, resume, runInfo, runActive, stop, live: () => RUN,
    missing, pendingOf, dayDone, searchName, queryOf, GROUP, autoRun, autoDue, keepReview, rangeLimits, rangeDays, runRange, RANGE_MAX, quiet, checkIn, undoCheckIn, QUIET_DAYS, rowsOf, csv, markEntered, learn, applyLearn, searchSoon, stats, STATUS, linkKey, cleanSite, hostOf, dueFor };
})();
if (typeof module !== 'undefined') module.exports = PP_NEWS;
