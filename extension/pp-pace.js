// Site pace and "too many requests" rests (2026-11-25: Instagram showed him "HTTP ERROR 429"
// on /p/ post links in his own browser, because PageProof had read many Instagram posts in a row).
//
// 1. Social sites are read at a safe pace by ALL of PageProof together (search page checks, post
//    checks, account reader, repost check, quiet tabs): Instagram, Threads and LinkedIn one page
//    every 30 seconds, Facebook 20, X and TikTok 15, Tumblr 10, YouTube 5 (see GAP
//    and DAY). Other websites go as fast as before.
// 2. When any site answers 429 ("too many requests"), PageProof leaves that site alone for a while:
//    1 hour the first time, then 2, 4, 8, at most 12 hours if it happens again within a day.
//    The background page also sees a 429 in your own tabs (Instagram, Facebook, Threads), so when
//    Instagram is unhappy with you, PageProof backs off too. It clears by itself.
// 3. 4.94 (2026-11-30: detroitnews.com showed "Access Restricted" in his own Edge, while
//    Firefox and an Edge InPrivate window still worked). News sites sit behind robot guards
//    (Akamai, Cloudflare, DataDome...). Those guards watch how fast one browser on one computer
//    reads a site. PageProof read news pages and their pictures quickly (several at once, the same
//    page up to 3 times), so the guard decided "Edge on this computer is a robot" and its trust
//    cookie in your normal Edge went bad. Now EVERY website is read at a calm pace too:
//      - one page read every 3 seconds per website (waits its turn, up to 90 seconds),
//      - pictures: at most 2 at once per website, 0.4 seconds apart,
//      - a robot check or "access denied" answer (403/503 from Akamai, Cloudflare, DataDome, or
//        any 403/503 for a page read) = PageProof leaves that whole website alone for 6 hours,
//        then 12, 24, at most 48 hours if it happens again within a day,
//      - the same happens when YOUR own tab gets a robot check from a website, so PageProof never
//        adds to the trouble while you are on that site.
//    Reads never send or keep cookies (credentials: 'omit'), so your own browser's sign-ins and
//    trust cookies for a site are never touched by PageProof's background reads.
// Shared by every PageProof page through storage.local "ppSiteRest" (and a browser lock so two
// pages never read Instagram at the same moment).
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const KEY = 'ppSiteRest';
  // 4.64 ("the same rules for other socials"): seconds between two pages of the site, and the
  // most pages a day, for all of PageProof together. Stricter sites wait longer.
  const S = 1000;
  const GAP = { 'instagram.com': 30 * S, 'threads.net': 30 * S, 'linkedin.com': 30 * S, 'facebook.com': 20 * S, 'x.com': 15 * S, 'tiktok.com': 15 * S, 'tumblr.com': 10 * S, 'youtube.com': 5 * S };
  const DAY = { 'instagram.com': 300, 'threads.net': 300, 'linkedin.com': 150, 'facebook.com': 400, 'x.com': 400, 'tiktok.com': 500, 'tumblr.com': 800, 'youtube.com': 1500 };
  const H = 3600000, FIRST = H, MOST = 12 * H;
  // 4.94: every other website (see 3. above).
  const PAGE_GAP = 3 * S, PAGE_WAIT = 90 * S, PIC_GAP = 400, PIC_AT_ONCE = 2;
  const BLOCK_FIRST = 6 * H, BLOCK_MOST = 48 * H;
  const NAME = { 'instagram.com': 'Instagram', 'threads.net': 'Threads', 'facebook.com': 'Facebook', 'tiktok.com': 'TikTok', 'x.com': 'X', 'linkedin.com': 'LinkedIn', 'tumblr.com': 'Tumblr', 'youtube.com': 'YouTube' };
  let cache = {};

  // instagram.com, threads.net, facebook.com... or the plain site for anything else.
  function siteOf(url) {
    let h = '';
    try { h = new URL(url).hostname.toLowerCase(); } catch (e) { h = String(url || '').toLowerCase().replace(/^www\./, ''); }
    if (/(^|\.)(instagram\.com|instagr\.am)$/.test(h)) return 'instagram.com';
    if (/(^|\.)threads\.(net|com)$/.test(h)) return 'threads.net';
    if (/(^|\.)(facebook\.com|fb\.com|fb\.watch|fb\.me)$/.test(h)) return 'facebook.com';
    if (/(^|\.)(x|twitter)\.com$/.test(h)) return 'x.com';
    if (/(^|\.)tiktok\.com$/.test(h)) return 'tiktok.com';
    if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(h)) return 'linkedin.com';
    if (/(^|\.)tumblr\.com$/.test(h)) return 'tumblr.com';
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) return 'youtube.com';
    return baseOf(h);
  }
  // 4.94: the website itself, so www.detroitnews.com and its picture host count as one site.
  // detroitnews.com, bbc.co.uk, example.com.au...
  function baseOf(h) {
    h = String(h || '').replace(/^(www|m|mobile)\./, '');
    if (/^[\d.]+$/.test(h) || !h.includes('.')) return h;
    const p = h.split('.');
    const n = p.length >= 3 && p[p.length - 1].length === 2 && /^(co|com|org|net|gov|ac|edu|ne|or|go)$/.test(p[p.length - 2]) ? 3 : 2;
    return p.slice(-n).join('.');
  }
  const nameOf = s => NAME[s] || s;
  const today = () => new Date().toDateString();
  async function load() { try { cache = (await api.storage.local.get(KEY))[KEY] || {}; } catch (e) { /* no storage here */ } return cache; }
  async function save(all) { cache = all; try { await api.storage.local.set({ [KEY]: all }); } catch (e) { /* no storage here */ } }
  try { api.storage.onChanged.addListener((ch, area) => { if (ch[KEY] && (!area || area === 'local')) cache = ch[KEY].newValue || {}; }); } catch (e) { /* no storage here */ }
  load();

  // When the site may be read again (0 = now). Uses the last known state, so it is instant.
  function restUntil(urlOrSite) {
    const s = /^[a-z0-9.-]+$/i.test(urlOrSite || '') && !/^https?:/i.test(urlOrSite) ? urlOrSite : siteOf(urlOrSite);
    const v = cache[s];
    return v && v.until > Date.now() ? v.until : 0;
  }
  const resting = u => !!restUntil(u);
  // Every site resting now: [{ site, name, until, why }].
  function rests() {
    const now = Date.now();
    return Object.entries(cache).filter(([, v]) => v.until > now).map(([site, v]) => ({ site, name: nameOf(site), until: v.until, why: v.why || '' }));
  }

  const locked = (site, fn) => globalThis.navigator && navigator.locks ? navigator.locks.request('pp-pace-' + site, fn) : fn();

  // The site said "too many requests": leave it alone for a while (longer each time today).
  async function rest(urlOrSite, why = '429') {
    const site = /^https?:/i.test(urlOrSite || '') ? siteOf(urlOrSite) : siteOf('https://' + urlOrSite + '/');
    return locked(site, async () => {
      const all = await load(), now = Date.now();
      const v = all[site] || {};
      if (v.until > now) return v.until;                  // already resting: one 429 storm = one strike
      const again = v.restAt && now - v.restAt < 24 * H;
      v.strikes = again ? (v.strikes || 0) + 1 : 1;
      v.restAt = now;
      const block = why !== '429';
      v.until = now + Math.min((block ? BLOCK_FIRST : FIRST) * 2 ** (v.strikes - 1), block ? BLOCK_MOST : MOST);
      v.why = why;
      all[site] = v;
      // Forget websites that rested more than a day ago and have no daily count (keeps this small).
      for (const [k, x] of Object.entries(all)) if (!GAP[k] && x.until && now - x.until > 24 * H) delete all[k];
      await save(all);
      // 2026-12-02: one line in the pause list too (social sites by name, other websites as "web").
      try { if (typeof PP_STATS !== 'undefined') PP_STATS.pause(GAP[site] ? site : 'web', block ? 'guard' : '429', { ms: v.until - now, n: v.strikes, site: GAP[site] ? '' : site }); } catch (e) { /* no stats */ }
      try { if (typeof PP_STATS !== 'undefined') PP_STATS.add(GAP[site] || !block ? 'limit.429.' + (GAP[site] ? site.replace(/\.(com|net)$/, '').replace(/[^a-z]/g, '') || 'other' : 'other') : 'limit.guard'); } catch (e) { /* no stats */ }
      return v.until;
    });
  }
  // A page answered: a 429 starts a rest.
  // 2026-12-11 (Ben: "LinkedIn cools down every time after 1 search"): LinkedIn answers 999
  // ("request denied") to EVERY page read that carries no sign-in, and PageProof's own reads never
  // send cookies. So the first LinkedIn read of a search got 999, LinkedIn rested an hour, then 2,
  // 4, 8, 12 hours ("time 5 today", 1 of 150 read). A 999 to one of PageProof's reads only means
  // "LinkedIn won't show this page signed out": that page is left unread, no rest. Only a real
  // 429, or a 999 in a browser tab (your own LinkedIn tab, signed in), still rests LinkedIn.
  const TOO_MANY = status => status === 429;
  const LI_DENIED = (status, url) => status === 999 && siteOf(url) === 'linkedin.com';
  // 4.94: a robot guard's answer. get(name) gives a response header. kind: 'page' (PageProof read a
  // page), 'pic' (a picture) or 'tab' (your own tab). A plain 403 on a picture is often only "no
  // hotlinking", so pictures and your tabs need the guard's own sign; a page read doesn't.
  function guarded(status, get, kind) {
    if (![401, 403, 503].includes(status)) return '';
    const g = n => { try { return String(get(n) || ''); } catch (e) { return ''; } };
    if (g('cf-mitigated') || g('x-datadome') || g('x-datadome-cid') || g('x-px-block') || /block|captcha|challenge/i.test(g('x-amzn-waf-action'))) return 'robot check';
    if (/akamai/i.test(g('server')) || (/cloudflare/i.test(g('server')) && status !== 401) || /^ak_/i.test(g('set-cookie'))) return 'robot check';
    return kind === 'page' && status !== 401 ? 'blocked' : '';
  }
  // A page answered: a 429 or a robot guard starts a rest. r can be a Response (headers too) or a
  // status number.
  function note(url, r, kind = 'page') {
    const status = typeof r === 'number' ? r : r && r.status;
    if (TOO_MANY(status, url)) return rest(url, '429');
    if (LI_DENIED(status, url)) { try { if (typeof PP_STATS !== 'undefined') PP_STATS.add('limit.999.linkedin'); } catch (e) { /* no stats */ } return null; }
    if (r && typeof r === 'object' && r.headers) { const why = guarded(status, n => r.headers.get(n), kind); if (why) return rest(url, why); }
    return null;
  }

  // Waits for this site's turn. false = don't read it now (resting, had enough today, or the wait
  // would be longer than maxWait). Sites without a pace are always true at once (unless resting).
  async function turn(url, maxWait = 2 * 60000) {
    const site = siteOf(url);
    if (restUntil(site)) return false;
    if (!GAP[site]) return pageTurn(site, Math.max(maxWait, PAGE_WAIT));
    const gap = globalThis.PP_PACE_GAP ?? GAP[site];
    const t0 = Date.now();
    for (;;) {
      const wait = await locked(site, async () => {
        const all = await load(), now = Date.now();
        const v = all[site] || (all[site] = {});
        if (v.until > now) return -1;
        if (v.day !== today()) { v.day = today(); v.n = 0; }
        if ((v.n || 0) >= (DAY[site] || Infinity)) {
          if (v.capDay !== v.day) { v.capDay = v.day; await save(all); try { if (typeof PP_STATS !== 'undefined') PP_STATS.pause(site, 'dayCap', { n: v.n }); } catch (e) { /* no stats */ } }
          return -1;
        }
        const next = (v.last || 0) + gap;
        if (next > now) return next - now;
        v.last = now; v.n = (v.n || 0) + 1;
        await save(all);
        return 0;
      });
      if (wait === 0) { try { if (typeof PP_STATS !== 'undefined') PP_STATS.ran(site); } catch (e) { /* no stats */ } return true; }
      if (wait < 0 || Date.now() - t0 + wait > maxWait) return false;
      await new Promise(r => setTimeout(r, Math.min(wait + 50, 5000)));
    }
  }
  // 4.94: any other website: one page every 3 seconds (kept in this page only, no storage writes).
  const LAST = {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function pageTurn(site, maxWait) {
    const t0 = Date.now();
    for (;;) {
      if (restUntil(site)) return false;
      const gap = globalThis.PP_PACE_PAGE_GAP ?? PAGE_GAP;
      const wait = (LAST[site] || 0) + gap - Date.now();
      if (wait <= 0) { LAST[site] = Date.now(); try { if (typeof PP_STATS !== 'undefined') PP_STATS.ran('web'); } catch (e) { /* no stats */ } return true; }
      if (Date.now() - t0 + wait > maxWait) return false;
      await sleep(Math.min(wait + 20, 5000));
    }
  }
  // 4.94: pictures: at most 2 at once per website, 0.4 s apart. Resolves to a done() to call when
  // the download has answered, or null when the website rests.
  const PIC = {};
  async function picTurn(url) {
    const site = siteOf(url);
    const s = PIC[site] || (PIC[site] = { busy: 0, last: 0, q: [] });
    for (;;) {
      if (restUntil(site)) return null;
      if (s.busy >= PIC_AT_ONCE) { await new Promise(r => s.q.push(r)); continue; }
      const gap = globalThis.PP_PACE_PIC_GAP ?? PIC_GAP;
      const wait = s.last + gap - Date.now();
      if (wait > 0) { await sleep(wait); continue; }
      break;
    }
    s.busy++; s.last = Date.now();
    let once = false;
    return () => { if (once) return; once = true; s.busy--; const n = s.q.shift(); if (n) n(); };
  }
  // fetch() a picture at its website's pace (a 429 answer while the website rests). Never sends cookies.
  async function picFetch(url, opts = {}) {
    const done = await picTurn(url);
    if (!done) return new Response(null, { status: 429, statusText: 'PageProof is leaving this website alone for now' });
    try {
      const r = await fetch(url, { ...opts, credentials: 'omit' });
      note(r.url || url, r, 'pic');
      return r;
    } finally { done(); }
  }
  // fetch() with the site's pace: resolves to null when the site may not be read now.
  async function pfetch(url, opts, maxWait) {
    if (!(await turn(url, maxWait))) return null;
    const r = await fetch(url, { ...opts, credentials: 'omit' });
    if (r) note(r.url || url, r);
    return r;
  }

  // Background page only: watch for 429 answers from the social sites, in PageProof's own reads and
  // in your own tabs.
  function watch() {
    try {
      api.webRequest.onCompleted.addListener(d => {
        if (TOO_MANY(d.statusCode, d.url)) return rest(d.url, '429');
        // A 999 only counts in a page tab while you are signed in to LinkedIn: signed out (or in
        // PageProof's own reads) LinkedIn answers 999 to everything, however slowly it is read.
        if (LI_DENIED(d.statusCode, d.url) && d.tabId >= 0 && d.type === 'main_frame') liSignedIn().then(on => { if (on) rest(d.url, '429'); else note(d.url, 999); });
      },
        { urls: ['*://*.instagram.com/*', '*://*.threads.net/*', '*://*.threads.com/*', '*://*.facebook.com/*', '*://*.x.com/*', '*://*.twitter.com/*', '*://*.tiktok.com/*', '*://*.linkedin.com/*', '*://*.tumblr.com/*', '*://*.youtube.com/*'], types: ['main_frame', 'sub_frame', 'xmlhttprequest'] });
    } catch (e) { /* no webRequest here */ }
    // 4.94: a robot check or "Access denied" page in one of your own tabs (any website): PageProof
    // leaves that website alone for a while, so it never adds to the trouble.
    try {
      api.webRequest.onCompleted.addListener(d => {
        if (d.tabId < 0 || !/^https?:/i.test(d.url || '')) return;
        const hs = d.responseHeaders || [];
        const why = guarded(d.statusCode, n => (hs.find(h => (h.name || '').toLowerCase() === n) || {}).value, 'tab');
        if (why) rest(d.url, why);
      }, { urls: ['<all_urls>'], types: ['main_frame'] }, ['responseHeaders']);
    } catch (e) { /* no webRequest here */ }
  }

  // 4.94: one call for any background read: pictures by the picture pace, pages by the page pace.
  // Always answers (a 429 when the website rests right now), never sends cookies.
  globalThis.ppCalmFetch = async (url, kind = 'text', opts = {}) => {
    if (kind === 'blob' || kind === 'pic') return picFetch(url, { redirect: 'follow', ...opts });
    return (await pfetch(url, { redirect: 'follow', ...opts })) || new Response(null, { status: 429, statusText: 'PageProof is leaving this website alone for now' });
  };
  async function liSignedIn() {
    try { return !!(api.cookies && (await api.cookies.getAll({ domain: 'linkedin.com', name: 'li_at' })).length); } catch (e) { return false; }
  }
  // 2026-12-11: once after this update, LinkedIn's rests from the 999 mix-up above are forgotten
  // (it was "cooling down until 9:18 PM" after 1 read today).
  async function forgetLinkedIn999() {
    return locked('linkedin.com', async () => {
      const all = await load(), v = all['linkedin.com'];
      if (!v || !(v.until || v.strikes)) return false;
      all['linkedin.com'] = { ...v, until: 0, strikes: 0, restAt: 0, why: '' };
      await save(all);
      return true;
    });
  }
  globalThis.PP_PACE = { forgetLinkedIn999, siteOf, baseOf, nameOf, restUntil, resting, rests, rest, note, guarded, turn, picTurn, picFetch, fetch: pfetch, watch, load, GAP, DAY };
})();
