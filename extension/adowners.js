// 2026-12-23 (Ben's pick 2 from "Learn from similar copy-finding tools"): who gets a site's Google ad
// money? A site that shows Google ads carries its account's number (pub-…). Google publishes a list of
// all these accounts (sellers.json); about 3 in 10 show the name the account is held in, which is
// often the company behind a site that names nobody.
//
// The list is big (about 107 MB), so it is downloaded at most once a week, only when a site PageProof
// read has an ad number, and read piece by piece as it comes in. Only the accounts that show a name
// are kept (about 280,000, ~12 MB), in their own small database (pageproof-ads). Looking a number up
// happens here, offline: no site name and no ad number is ever sent anywhere.
//
// What is found goes on the site's own record as f.ads. It is a lead to check, so it never joins the
// owner names (f.names, which groups sites) or the evidence report (f.clues).
const PP_ADS = (() => {
  const URL_LIST = 'https://storage.googleapis.com/adx-rtb-dictionaries/sellers.json';
  const WEEK = 7 * 864e5, RETRY = 6 * 36e5;
  const MIN = 50000;                    // fewer named accounts than this = not the list we know
  const TYPES = { PUBLISHER: 'P', INTERMEDIARY: 'I', BOTH: 'B' };

  // ------------------------------------------------------------ the little database
  let dbP = null;
  function db() {
    if (!dbP) dbP = new Promise((ok, no) => {
      const r = indexedDB.open('pageproof-ads', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { r.result.onclose = () => { dbP = null; }; ok(r.result); }; r.onerror = () => { dbP = null; no(r.error); };
    });
    return dbP;
  }
  async function get(k) { const d = await db(); return new Promise((ok, no) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
  async function put(k, v) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); }
  const local = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;
  async function info() { const s = local(); return s ? ((await s.get('ppAds').catch(() => ({}))).ppAds || {}) : {}; }
  async function setInfo(x) { const s = local(); if (s) await s.set({ ppAds: Object.assign(await info(), x) }).catch(() => {}); }

  // ------------------------------------------------------------ reading the list
  const flat = s => String(s || '').replace(/[\t\r\n|]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // Takes the list in pieces of text (a piece may end in the middle of an account).
  function reader() {
    const lines = []; let buf = '', all = 0, end = '';
    const one = s => {
      const id = /^\s*:\s*"(pub-\d{10,20})"/.exec(s); if (!id) return;
      all++;
      const nm = /"name"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(s); if (!nm) return;
      const ty = /"seller_type"\s*:\s*"(\w+)"/i.exec(s), dm = /"domain"\s*:\s*"([^"\\]*)"/.exec(s);
      let n = ''; try { n = flat(JSON.parse(nm[1])); } catch (e) { return; }
      if (n) lines.push(id[1] + '\t' + (TYPES[(ty ? ty[1] : '').toUpperCase()] || 'P') + '\t' + n + '\t' + flat(dm ? dm[1] : ''));
    };
    let first = true;
    return {
      add(text) {
        buf += text; end = (end + text).slice(-20);
        const parts = buf.split('"seller_id"');
        if (parts.length < 2) return;
        // The first part is what comes before an account's number: the list's own heading, or nothing.
        for (let i = first ? 1 : 0; i < parts.length - 1; i++) one(parts[i]);
        first = false; buf = parts[parts.length - 1];
      },
      done() {
        if (!first) one(buf);
        lines.sort();
        return { text: lines.join('\n'), n: lines.length, all, whole: /\]\s*\}\s*$/.test(end) };
      },
    };
  }
  // The text is sorted by number, so an account is found by halving.
  function find(t, id) {
    let lo = 0, hi = t.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1, s = m ? t.lastIndexOf('\n', m - 1) + 1 : 0;
      let e = t.indexOf('\n', s); if (e < 0) e = t.length;
      const [k, ty, n, d] = t.slice(s, e).split('\t');
      if (k === id) return { t: ty, n, d: d || '' };
      if (k < id) lo = e + 1; else hi = s;
    }
    return null;
  }
  let TEXT = null, TEXT_P = null, dropT = 0;
  async function list() {
    // The big list is let go a minute after the last look-up, so it doesn't sit in memory.
    clearTimeout(dropT); dropT = setTimeout(() => { TEXT = null; }, 60000);
    if (TEXT) return TEXT;
    if (!TEXT_P) TEXT_P = get('list').then(r => (TEXT = (r && r.text) || '')).finally(() => { TEXT_P = null; });
    return TEXT_P;
  }

  // ------------------------------------------------------------ a site's ad numbers and names
  const pub = id => { const m = /^(?:ca-)?(pub-\d{10,20})$/.exec(String(id || '')); return m ? m[1] : ''; };
  // Every Google ad number of a site: [number, where it was seen]. Its pages come first.
  function idsOf(f) {
    const out = new Map();
    for (const x of (f && f.ids) || []) { const p = pub(x); if (p && !out.has(p)) out.set(p, 'page'); }
    for (const x of (f && f.adTxt && f.adTxt.ids) || []) { const p = pub(x); if (p && !out.has(p)) out.set(p, 'ads.txt'); }
    return [...out];
  }
  // ads.txt: the file where a site says who may sell its ads. DIRECT = the site's own account.
  function readTxt(text) {
    const ids = []; let owner = '';
    for (const raw of String(text || '').split(/\r?\n/)) {
      const l = raw.replace(/#.*$/, '').trim(); if (!l) continue;
      const o = /^ownerdomain\s*=\s*([a-z0-9.-]+\.[a-z]{2,})$/i.exec(l);
      if (o) { if (!owner) owner = o[1].toLowerCase().replace(/^www\./, ''); continue; }
      const p = l.split(',').map(x => x.trim());
      if (/^(www\.)?google\.com$/i.test(p[0]) && /^direct$/i.test(p[2] || '')) { const id = pub(p[1]); if (id && !ids.includes(id) && ids.length < 12) ids.push(id); }
    }
    return { ids, owner };
  }
  // Puts the names on a site's record. Returns true when it changed. No list yet = nothing to say.
  async function fill(f) {
    const ids = idsOf(f), i = await info(); if (!i.date) return false;
    const was = JSON.stringify(f.ads || null);
    const t = ids.length ? await list() : '';
    f.ads = ids.map(([id, how]) => ({ id, how, ...(find(t, id) || {}) }));
    f.adsOf = i.date;
    return JSON.stringify(f.ads) !== was;
  }
  // Every site already read gets its names from the list that just came in (nothing is read again).
  async function fillAll() {
    if (typeof FC === 'undefined') return 0;
    const i = await info(); if (!i.date) return 0;
    let n = 0;
    for (const f of await FC.DB.all('sites')) {
      if (f.partial || f.adsOf === i.date || !idsOf(f).length) continue;
      const g = await FC.DB.get('sites', f.site); if (!g) continue;     // as it is now, not as it was when the loop began
      await fill(g); await FC.DB.put('sites', g); n++;
    }
    return n;
  }
  async function counts() {
    const o = { ids: 0, names: 0, one: 0, only: 0, agency: 0 };
    if (typeof FC === 'undefined') return o;
    for (const f of await FC.DB.all('sites')) {
      if (f.partial || !idsOf(f).length) continue;
      o.ids++;
      const a = f.ads || [];
      if (a.some(x => x.n && x.t === 'P')) o.names++; else if (a.some(x => x.n)) o.agency++;
      const s = FC.siteAdName(f); if (s) { o.one++; const c = FC.siteCompany(f); if (!c || c.ad) o.only++; }
    }
    return o;
  }

  // ------------------------------------------------------------ the download
  async function save(r) {
    const i = await info();
    if (!r.whole) throw new Error('The download stopped half way.');
    if (r.n < (globalThis.PP_ADS_MIN || MIN) || r.n < (i.n || 0) / 2) throw new Error('The list looked wrong (only ' + r.n.toLocaleString('en-US') + ' names), so the last good one is kept.');
    await put('list', { text: r.text, n: r.n });
    TEXT = null;
    const t = Date.now();
    await setInfo({ date: new Date(t).toISOString(), n: r.n, all: r.all, ended: t, err: '', fails: 0 });
  }
  async function download() {
    const ctl = new AbortController(); let t = 0;
    const alive = () => { clearTimeout(t); t = setTimeout(() => ctl.abort(), 60000); };   // a minute without a byte = give up
    alive();
    try {
      const r = await fetch(URL_LIST, { credentials: 'omit', cache: 'no-store', signal: ctl.signal });
      if (!r.ok) throw new Error('Google answered ' + r.status + '.');
      const R = reader(), s = r.body.getReader(), dec = new TextDecoder();
      for (;;) { const { done, value } = await s.read(); if (done) break; alive(); R.add(dec.decode(value, { stream: true })); }
      R.add(dec.decode());
      return R.done();
    } catch (e) { throw ctl.signal.aborted ? new Error('The download stopped coming in.') : e; } finally { clearTimeout(t); }
  }
  // Downloads the newest list, if the one here is a week old (or there is none). force = now.
  let BUSY = null;
  function refresh(force) {
    if (BUSY) return BUSY;
    BUSY = (async () => {
      const i = await info();
      if (!force) {
        if (i.date && Date.now() - Date.parse(i.date) < WEEK) return { fresh: true };
        if (i.tried && Date.now() - i.tried < RETRY && i.ended >= i.tried) return { waiting: true };
        if (typeof FC !== 'undefined' && !(await FC.DB.all('sites')).some(f => !f.partial && idsOf(f).length)) return { none: true };
      }
      // Only one PageProof page downloads at a time. A page that was closed lets go by itself.
      return await navigator.locks.request('pp-ads', { ifAvailable: true }, async lock => {
        if (!lock) return { waiting: true, err: force ? 'another PageProof tab is downloading it now.' : '' };
        await setInfo({ tried: Date.now() });
        try {
          await save(await download());
          const sites = await fillAll();
          if (typeof PP_STATS !== 'undefined') PP_STATS.add('job.adlist.n');
          return { n: (await info()).n, sites };
        } catch (e) {
          const err = String((e && e.message) || e);
          if (typeof PP_STATS !== 'undefined') PP_STATS.add('job.adlist.fail');
          await setInfo({ err, ended: Date.now(), fails: ((await info()).fails || 0) + 1 });
          return { err };
        }
      });
    })().finally(() => { BUSY = null; });
    return BUSY;
  }
  const busy = () => !!BUSY;
  return { refresh, busy, info, setInfo, reader, save, find, readTxt, idsOf, fill, fillAll, counts, URL_LIST };
})();
