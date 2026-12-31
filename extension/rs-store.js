// Reverse image search: where things are kept.
//  - The browser's own database (IndexedDB) holds each search, the links seen before for
//    each picture, the "My pictures folder" notes, and the link to the Documents folder.
//  - Hidden and allowed sites are ALSO kept as plain text files in Documents\PageProof,
//    so they survive a reinstall and can be edited in Notepad. The files are the master copy.
const RS_DB = {
  _db: PP_IDB('pageproof-rs', 1, db => { for (const s of ['jobs', 'seen', 'folder', 'handles']) db.createObjectStore(s); }),   // db.js
  open: () => RS_DB._db.open(),
  run(store, mode, fn) {
    return RS_DB._db.use(db => new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = tx.onabort = () => reject(PP_IDB.stopped(tx));
    }));
  },
  get: (store, key) => RS_DB.run(store, 'readonly', s => s.get(key)),
  put: (store, key, val) => RS_DB.run(store, 'readwrite', s => s.put(val, key)),
  del: (store, key) => RS_DB.run(store, 'readwrite', s => s.delete(key)),
  all: (store) => RS_DB.run(store, 'readonly', s => s.getAll()),
  keys: (store) => RS_DB.run(store, 'readonly', s => s.getAllKeys()),
  // Every record, five at a time with pauses (2026-12-24). A saved search holds its photos and all its
  // links: reading every search in one go froze PageProof for half a second.
  async list(store, name = 'reading the saved searches') {
    const keys = await RS_DB.keys(store), out = [], breathe = RS_REST(name);
    for (let i = 0; i < keys.length; i += 5) { out.push(...await RS_DB.some(store, keys.slice(i, i + 5))); await breathe(); }
    return out;
  },
  some: (store, keys) => RS_DB._db.use(db => new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly'), s = tx.objectStore(store), rs = keys.map(k => s.get(k));
    tx.oncomplete = () => resolve(rs.map(r => r.result).filter(v => v !== undefined));
    tx.onerror = tx.onabort = () => reject(PP_IDB.stopped(tx));
  })),
  // The newest n searches that pass the test. Their keys hold the time they were made, so only the
  // newest ones are read; any other kind of key means reading them all.
  async recentJobs(n, keep = () => true) {
    const keys = await RS_DB.keys('jobs'), newest = l => l.filter(keep).sort((a, b) => b.created.localeCompare(a.created)).slice(0, n);
    if (!keys.every(k => /^rs\d{13}/.test(k))) return newest(await RS_DB.list('jobs'));
    keys.sort().reverse();
    const out = [], breathe = RS_REST('reading the newest searches');
    for (let i = 0; i < keys.length && out.length < n; i += 5) { out.push(...(await RS_DB.some('jobs', keys.slice(i, i + 5))).filter(keep)); await breathe(); }
    return newest(out);
  },
  // Searches made since a time: their keys are 'rs' + the time in ms, so they sort by time.
  since: (store, ms) => RS_DB.run(store, 'readonly', s => s.getAll(IDBKeyRange.lowerBound('rs' + Math.floor(ms)))),
};

// Pauses for a long loop when the page has them (FC.breather), else none.
const RS_REST = name => { const F = typeof FC !== 'undefined' ? FC : globalThis.FC; return F && F.breather ? F.breather(12, name) : async () => {}; };
// ---------- site names ----------
const RS_SITE = {
  // "https://m.facebook.com/x" -> "facebook.com"
  of(url) {
    try { return new URL(url).hostname.toLowerCase().replace(/^(www\d?|m|mobile)\./, ''); } catch (e) { return ''; }
  },
  // Speed (2026-12-16): the same answer as of() for a long list of full http(s) links, without
  // reading every link apart. A link's site only depends on its start (up to the first / ? # or \
  // after https://), and thousands of links share a few sites, so each start is worked out once.
  ofMany() {
    const seen = new Map();
    return url => {
      const m = /^https?:\/\/[^/?#\\]*/i.exec(url);
      if (!m) return RS_SITE.of(url);
      let v = seen.get(m[0]);
      if (v === undefined) { v = RS_SITE.of(m[0]); seen.set(m[0], v); }
      return v;
    };
  },
  // Turn whatever someone typed ("https://www.Pinterest.com/pin/1") into "pinterest.com".
  // A whole ending works too: ".gov", "*.gov" or "gov.uk" style endings typed with a dot first.
  tidy(text) {
    let t = String(text || '').trim().toLowerCase();
    if (!t || t.startsWith('#')) return '';
    const end = /^\*?\.([a-z0-9-]+(\.[a-z0-9-]+)*)$/.exec(t);
    if (end) return '.' + end[1];
    if (!/^[a-z]+:\/\//.test(t)) t = 'http://' + t;
    const h = RS_SITE.of(t);
    // 2026-12-11 (Ben): sites written in other letters (скачатьвидеосютуба.рф) reach PageProof
    // coded as xn--... names, also the ending (.рф = .xn--p1ai). Those were refused here, so
    // Hide did nothing and the copy came back after every hide.
    if (!/^[a-z0-9.-]+\.([a-z]{2,}|xn--[a-z0-9-]+)$/.test(h)) return '';
    // "x.com/examplesports" or "site.com/forum": only that part of the site.
    let path = '';
    try { path = decodeURIComponent(new URL(t).pathname).replace(/\/+$/, ''); } catch (e) { /* none */ }
    return path && path !== '/' ? h + path : h;
  },
  // 2026-12-11: a site name the way people read it. Web addresses in other letters are kept as
  // xn--... codes (punycode); this turns "xn--80aaademhwo0czaihgp8c1exb.xn--p1ai" back into
  // "скачатьвидеосютуба.рф". Names without a coded part come back unchanged.
  show(site) {
    const s = String(site || '');
    if (!/xn--/i.test(s)) return s;
    return s.split('.').map(l => { if (!/^xn--/i.test(l)) return l; const d = RS_SITE.puny(l.slice(4).toLowerCase()); return d || l; }).join('.');
  },
  // 2026-12-11 (Ben): a site on Google Cloud Run (tag---service-abc123-lz.a.run.app) or App
  // Engine (version-dot-app.appspot.com) gets a new first part for every version the owner puts
  // up, so hiding one version let the next one in. This is the site without the version part
  // ('' when it has none).
  unversioned(site) {
    const s = String(site || ''), i = s.indexOf('.');
    if (i < 0) return '';
    const first = s.slice(0, i), rest = s.slice(i);
    const m = /^[a-z0-9-]*?---(.+)$/.exec(first) || /^[a-z0-9-]*?-dot-(.+)$/.exec(first);
    return m && m[1] && rest.split('.').length >= 3 ? m[1] + rest : '';
  },
  // The punycode decoder from RFC 3492 (what browsers use for these names). '' when it isn't valid.
  puny(code) {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    const adapt = (delta, num, first) => { delta = first ? Math.floor(delta / damp) : delta >> 1; delta += Math.floor(delta / num); let k = 0; while (delta > 455) { delta = Math.floor(delta / 35); k += base; } return k + Math.floor(36 * delta / (delta + skew)); };
    const dig = ch => { const c = ch.charCodeAt(0); return c >= 48 && c <= 57 ? c - 22 : c >= 97 && c <= 122 ? c - 97 : -1; };
    const out = [], cut = code.lastIndexOf('-');
    for (let j = 0; j < Math.max(0, cut); j++) { if (code.charCodeAt(j) >= 128) return ''; out.push(code.charCodeAt(j)); }
    let n = 128, bias = 72, i = 0;
    for (let ix = cut > 0 ? cut + 1 : 0; ix < code.length;) {
      const old = i;
      for (let w = 1, k = base; ; k += base) {
        if (ix >= code.length) return '';
        const d = dig(code[ix++]); if (d < 0) return '';
        i += d * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (d < t) break;
        w *= base - t;
        if (i > 0x10FFFF * 4) return '';
      }
      bias = adapt(i - old, out.length + 1, old === 0);
      n += Math.floor(i / (out.length + 1)); i %= out.length + 1;
      if (n > 0x10FFFF) return '';
      out.splice(i++, 0, n);
    }
    try { return String.fromCodePoint(...out); } catch (e) { return ''; }
  },
  // Does a link fall under a "site.com/part" entry?
  underPath(url, entry) {
    const i = entry.indexOf('/');
    if (i < 0) return false;
    const host = entry.slice(0, i), path = entry.slice(i);
    let u; try { u = new URL(url); } catch (e) { return false; }
    const site = RS_SITE.of(url);
    if (!(site === host || site.endsWith('.' + host))) return false;
    let p = u.pathname; try { p = decodeURIComponent(p); } catch (e) { /* keep */ }
    p = p.toLowerCase();
    return p === path || p.startsWith(path + '/');
  },
  // The part worth offering to hide: the account on social sites, or a forum section.
  part(url) {
    try {
      const u = new URL(url), seg = u.pathname.split('/').filter(Boolean)[0];
      if (!seg || /^(status|statuses|p|pin|pins|reel|reels|watch|shorts|video|videos|photo|photos|post|posts|news|article|articles|story|stories|search|explore|i|hashtag|tag|tags|en|us|uk|www|amp|images|img|media|wp-content|uploads|\d+)$/i.test(seg) || seg.length > 40 || /\.[a-z]{2,4}$/i.test(seg)) return '';
      return RS_SITE.of(url) + '/' + seg.toLowerCase();
    } catch (e) { return ''; }
  },
  // Does this link's site fall under a listed site? (facebook.com covers m.facebook.com too)
  inList(site, list) { return list.some(d => !d.includes('/') && (d.startsWith('.') ? site.endsWith(d) : site === d || site.endsWith('.' + d))); },
  // The list entry that covers this link (whole site, ending, or site.com/part), if any.
  // Lists can hold thousands of entries, so they are indexed once: whole sites by name, endings
  // (.gov) in a short list, and site parts (x.com/name) grouped by site.
  // 4.22.1: fast even with tens of thousands of entries. "site.com/part" entries are kept per site
  // as a set of paths, and a link is looked up by its own path and each shorter part of it
  // (/a/b/c, /a/b, /a), so the time no longer grows with the size of the list.
  index(list) {
    let ix = RS_SITE._ix.get(list);
    if (!ix || ix.n !== list.length) {
      ix = { n: list.length, all: new Set(list), sites: new Set(), ends: [], parts: new Map() };
      for (const d of list) {
        if (d.includes('/')) { const i = d.indexOf('/'), host = d.slice(0, i); if (!ix.parts.has(host)) ix.parts.set(host, new Set()); ix.parts.get(host).add(d.slice(i)); }
        else if (d.startsWith('.')) ix.ends.push(d);
        else ix.sites.add(d);
      }
      RS_SITE._ix.set(list, ix);
    }
    return ix;
  },
  has: (list, entry) => RS_SITE.index(list).all.has(entry),
  entryFor(site, url, list) {
    if (!site || !list || !list.length) return undefined;
    const ix = RS_SITE.index(list);
    // the site itself, then each shorter ending of it (m.facebook.com -> facebook.com -> com)
    const labels = site.split('.');
    for (let i = 0; i < labels.length - 1; i++) { const d = labels.slice(i).join('.'); if (ix.sites.has(d)) return d; }
    // the same site without its version part (see unversioned)
    const uv = ix.sites.size ? RS_SITE.unversioned(site) : '';
    if (uv && ix.sites.has(uv)) return uv;
    const end = ix.ends.find(e => site.endsWith(e));
    if (end) return end;
    if (url && ix.parts.size) {
      let p = null;
      for (let i = 0; i < labels.length - 1; i++) {
        const host = labels.slice(i).join('.'), ps = ix.parts.get(host);
        if (!ps) continue;
        if (p === null) {
          try { p = new URL(url).pathname; } catch (e) { return undefined; }
          try { p = decodeURIComponent(p); } catch (e) { /* keep */ }
          p = p.toLowerCase().replace(/\/+$/, '');
          // x.com/twitter/status/123: the name is a stand-in, not the account (social.js fromUrl).
          if (/^\/twitter\/status(es)?\//.test(p) && /(^|\.)(x|twitter)\.com$/.test(site)) return undefined;
        }
        for (let q = p; q; q = q.slice(0, q.lastIndexOf('/'))) if (ps.has(q)) return host + q;
      }
    }
    return undefined;
  },
  _ix: new WeakMap(),
};

// A folder or drive that never answers must not freeze PageProof: give up after ms and use the fallback.
const RS_LATE = (p, ms, fallback) => Promise.race([Promise.resolve(p), new Promise(r => setTimeout(() => r(fallback), ms))]);

// ---------- the Documents\PageProof folder ----------
const RS_DOCS = {
  supported: typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function',
  _slowUntil: 0, // the folder stopped answering: leave it alone until then
  async handle() { try { return await RS_DB.get('handles', 'docs'); } catch (e) { return null; } },
  // 'granted', 'prompt' (needs one click on Allow), or 'none' (never linked, or reinstalled)
  async state() {
    const h = await RS_DOCS.handle();
    if (!h) return 'none';
    if (Date.now() < RS_DOCS._slowUntil) return 'none';
    try {
      const p = await RS_LATE(h.queryPermission({ mode: 'readwrite' }), 4000, 'slow');
      if (p === 'slow') { RS_DOCS._slowUntil = Date.now() + 120000; return 'none'; }
      return p;
    } catch (e) { return 'none'; }
  },
  // Must be called from a click.
  async allow() {
    const h = await RS_DOCS.handle();
    if (!h) return false;
    return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
  },
  // Must be called from a click. The picker opens in Documents; whatever folder is picked,
  // PageProof uses (or makes) a "PageProof" folder inside it, unless it already is one.
  async choose() {
    const picked = await window.showDirectoryPicker({ id: 'pageproof-docs', mode: 'readwrite', startIn: 'documents' });
    // Never inside (or around) the photos folders: PageProof only ever READS those.
    if (await RS_DOCS.touchesPhotos(picked)) { const e = new Error('That folder is part of your photos folder. PageProof never writes there. Pick a folder in Documents instead.'); e.name = 'PhotosFolder'; throw e; }
    // Never inside PageProof's own program files (Documents\PageProof\Install). Windows Defender
    // flagged PageProof once when it wrote into its own folder, so the data stays next to it, not in it.
    if (await RS_DOCS.isInstall(picked)) { const e = new Error('That is the folder PageProof is installed in. PageProof never writes there. Pick the PageProof folder one level up (Documents › PageProof) instead.'); e.name = 'InstallFolder'; throw e; }
    const dir = /^pageproof$/i.test(picked.name) ? picked : await picked.getDirectoryHandle('PageProof', { create: true });
    try { await dir.getDirectoryHandle('My pictures', { create: true }); } catch (e) { /* made later instead */ }
    await RS_DB.put('handles', 'docs', dir);
    return dir;
  },
  // True for PageProof's own program folder: it is named Install, or it holds a manifest.json.
  async isInstall(d) {
    if (!d) return false;
    if (/^install$/i.test(d.name)) return true;
    try { return !!(await RS_LATE(d.getFileHandle('manifest.json'), 3000, null)); } catch (e) { return false; }
  },
  async dir() {
    if ((await RS_DOCS.state()) !== 'granted') return null;
    // The "not inside the photos" check runs only when a folder is picked (here and in Find copies
    // setup). Running it again and again (4.3.2) asked Google Drive questions it could get stuck on.
    return RS_DOCS.handle();
  },
  // True when a folder is one of the picked photos folders, sits inside one, or contains one.
  async photoHandles() {
    const out = [];
    try {
      const keys = await RS_DB.keys('handles');
      for (const k of keys) if (k === 'fcRoot' || String(k).startsWith('fcExtra:')) { const h = await RS_DB.get('handles', k); if (h) out.push(h); }
      const door = await RS_DB.get('handles', 'fcDoor'); for (const d of (door && door.list) || [door]) if (d && d.h) out.push(d.h);
    } catch (e) { /* none */ }
    return out;
  },
  // Each folder question gets 2 seconds and the whole check 4 seconds: a slow drive (Google Drive)
  // can leave the browser's answer hanging, and that froze PageProof's main page in 4.3.2. If the
  // browser cannot tell in time, the folder counts as safe (it was already checked when it was picked).
  async touchesPhotos(d) {
    if (!d) return false;
    const late = (p, ms, v) => Promise.race([p, new Promise(r => setTimeout(() => r(v), ms))]);
    return late(RS_DOCS._touches(d, late), 4000, false);
  },
  async _touches(d, late) {
    for (const p of await late(RS_DOCS.photoHandles(), 2000, [])) {
      try {
        if (await late(p.isSameEntry(d), 2000, false)) return true;
        if ((await late(p.resolve(d), 2000, null)) !== null) return true;   // picked folder is inside the photos
        if ((await late(d.resolve(p), 2000, null)) !== null) return true;   // picked folder holds the photos
      } catch (e) { /* can't tell for this one */ }
    }
    return false;
  },
  async readText(name) {
    const d = await RS_DOCS.dir();
    if (!d) return null;
    // null = the file is not there (or is empty, see below); undefined = the folder did not answer,
    // or the file could not be read just now (leave the file alone).
    if (Date.now() < RS_DOCS._slowUntil) return undefined;
    try {
      const t = await RS_LATE((async () => (await (await d.getFileHandle(name)).getFile()).text())(), 8000, undefined);
      if (t === undefined) RS_DOCS._slowUntil = Date.now() + 120000;   // skip the folder for 2 minutes
      // Stability (2026-12-23): a file being made when the tab closes is left behind empty (0 letters).
      // PageProof's own files are never empty, so that counts as "not there" and it is written again.
      // Before, an empty list file emptied the list in the browser too.
      return t !== undefined && !t.trim() ? null : t;
    } catch (e) {
      // Only "not found" means the file is not there. A file that is locked or can't be read for a
      // moment used to count as missing too, and was then written over with the browser's copy.
      return e && e.name === 'NotFoundError' ? null : undefined;
    }
  },
  async writeText(name, text) {
    const d = await RS_DOCS.dir();
    if (!d || Date.now() < RS_DOCS._slowUntil) return false;
    return RS_LATE((async () => {
      const w = await (await d.getFileHandle(name, { create: true })).createWritable();
      await w.write(text); await w.close();
      return true;
    })(), 15000, false);
  },
};

// ---------- changes to the list files that are never lost ----------
// Stability (2026-12-23). The text files are the master copy of your lists, but a change can only go
// into its file while the Documents folder is allowed and answers. A Hide, Approve or Remove made while it was not
// was saved in the browser only, and the next time the file could be read it was taken back without a
// word. Now each change waits in the browser (rsOwe:…: what was added and taken out) until it is really
// in the file, and is put on top of the file's list when that is read again. Two PageProof pages
// that change a list in the same moment also no longer write over each other's change.
// A list is described by: key (its name in the browser), stamp (changes with every save), file, id
// (what makes two lines the same), parse and text.
const RS_OWE = {
  api: () => (globalThis.browser || globalThis.chrome).storage.local,
  lock: (name, fn) => (globalThis.navigator && navigator.locks ? navigator.locks.request('pp-list ' + name, fn) : fn()),
  name: L => 'rsOwe:' + L.key,
  diff(L, was, now) {
    const a = new Set(was.map(L.id)), b = new Set(now.map(L.id));
    return { add: now.filter(x => !a.has(L.id(x))), del: was.filter(x => !b.has(L.id(x))) };
  },
  put(L, list, d) {
    if (!d || !(d.add.length + d.del.length)) return list;
    const gone = new Set(d.del.map(L.id)), out = list.filter(x => !gone.has(L.id(x))), have = new Set(out.map(L.id));
    for (const x of d.add) if (!have.has(L.id(x))) { have.add(L.id(x)); out.push(x); }
    return out;
  },
  join(L, a, b) {                                // b happened after a
    if (!a) return b;
    const undone = new Set(b.del.map(L.id)), back = new Set(b.add.map(L.id));
    return { add: a.add.filter(x => !undone.has(L.id(x))).concat(b.add), del: a.del.filter(x => !back.has(L.id(x))).concat(b.del) };
  },
  // Lists as they are in this page (now) and as it last read or saved them (was). Gives back the
  // lists as saved: with anything another page changed in between.
  async save(items) {
    const S = RS_OWE.api(), out = [];
    await RS_OWE.lock('lists', async () => {
      const st = await S.get(items.flatMap(({ L }) => [L.key, RS_OWE.name(L)])), set = {}, at = Date.now() + Math.random();
      for (const { L, was, now } of items) {
        const cur = st[L.key] || [], d = RS_OWE.diff(L, was, now), o = st[RS_OWE.name(L)];
        const same = cur.length === was.length && cur.every((x, i) => L.id(x) === L.id(was[i]));
        const list = same ? now : RS_OWE.put(L, cur, d);
        out.push(list); set[L.key] = list; set[L.stamp] = at;
        if (o || d.add.length + d.del.length) set[RS_OWE.name(L)] = { ...RS_OWE.join(L, o, d), at, late: !!o };
      }
      await S.set(set);
    });
    return out;
  },
  // The browser's list into its file. Says what was written, or false: then the change stays owed.
  // Whenever a change has waited, it is put on top of the file's own list: the file may hold more
  // than the browser does (after a reinstall, or a line you added in Notepad).
  async write(L, waited) {
    const S = RS_OWE.api(), n = RS_OWE.name(L);
    if ((await RS_DOCS.state()) !== 'granted') return false;
    return RS_OWE.lock(L.file, async () => {
      const st = await S.get([L.key, n]), o = st[n];
      const mix = !!o && (o.late || waited);
      let list = st[L.key] || [];
      if (mix) {
        const t = await RS_DOCS.readText(L.file);
        if (t === undefined) return false;
        if (t !== null) list = RS_OWE.put(L, L.parse(t), o);
      }
      const text = L.text(list);
      if (!(await RS_DOCS.writeText(L.file, text))) return false;
      return RS_OWE.lock('lists', async () => {
        const now = await S.get([L.key, n]), again = (now[n] || {}).at !== (o || {}).at;      // changed once more while writing
        if (!again) { if (mix) await S.set({ [L.key]: list, [L.stamp]: Date.now() + Math.random() }); await S.remove(n); }
        return again ? false : { text, list };
      });
    });
  },
};

// ---------- Forums are never pursued  ----------
// Reddit is a forum, and the team never goes after forums, so links from them are dropped
// before they reach Copies found. The rule is kept small and sure on purpose:
//  - Reddit and its picture hosts (reddit.com and every sub-site like old.reddit.com, redd.it,
//    i.redd.it, preview.redd.it, redditmedia.com).
//  - Addresses that only forum software makes: a forum.* / forums.* / boards.* site, or a page
//    under /forum/, /forums/ or /threads/ (XenForo and most others), or phpBB / vBulletin /
//    Simple Machines pages (viewtopic.php, viewforum.php, showthread.php, forumdisplay.php,
//    index.php?topic=), or a Discourse topic (/t/some-title/123).
// Copies you already marked Stolen always stay.
// Also sites the team lead decided are not worth pursuing (Pinterest and Substack, 2026-12-02):
// their links are dropped the same way, and copies found before stay off Copies found (Stolen stays).
// And LinkedIn personal profiles (2026-12-11).
const RS_FORUM = {
  HOST: /(^|\.)(reddit\.com|redd\.it|redditmedia\.com|reddituploads\.com)$/,
  NEVER: /(^|\.)(pinterest\.(com?\.)?[a-z]{2,3}|pin\.it|pinimg\.com|substack\.com|substackcdn\.com)$/,
  LI_PERSON: /(^|\.)linkedin\.com$/,
  SUB: /^(forum|forums|boards)\./,
  PATH: /\/(forum|forums|threads)\/|\/(viewtopic|viewforum|showthread|forumdisplay|showpost)\.php|\/index\.php\?topic=|\/t\/[^/?#]+\/\d+(\/|$|\?|#)/i,
  is(site, url) {
    let h = String(site || '').toLowerCase(), path = '';
    try { const u = new URL(url); h = h || u.hostname.toLowerCase(); path = u.pathname + u.search; } catch (e) { /* no address */ }
    h = h.replace(/^www\d?\./, '');
    if (!h) return false;
    if (RS_FORUM.HOST.test(h) || RS_FORUM.NEVER.test(h) || RS_FORUM.SUB.test(h)) return true;
    // 2026-12-11 (Ben): LinkedIn personal profiles (linkedin.com/in/name, old /pub/name) are never
    // pursued, so they never show. Company pages (/company/) and posts (/posts/) stay.
    if (RS_FORUM.LI_PERSON.test(h) && path && /^\/(in|pub)\/[^/?#]/i.test(path)) return true;
    // Threads (the Meta app) is social media, not a forum.
    if (/(^|\.)threads\.(net|com)$/.test(h)) return false;
    return !!path && RS_FORUM.PATH.test(path);
  },
};

// Speed (2026-12-16): the list files (hidden-sites.txt has thousands of lines, stolen-links.txt
// tens of thousands) were read line by line, and copied into the browser again, every time any
// PageProof page opened. Now a short fingerprint of the file's text is kept next to the browser's
// copy (rsSeenHidden, rsSeenAllowed, rsSeenStolen). The same text read by the same version means
// the browser's copy is already right: nothing is worked out again and nothing is written. A file
// you changed by hand has another fingerprint, so it is read in full exactly as before.
const RS_SEEN = {
  hash(text) {                                   // cyrb53: 53 bits, far more than enough here
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + text.length;
  },
  ver() { try { return (globalThis.browser || globalThis.chrome).runtime.getManifest().version; } catch (e) { return ''; } },
  // Is the browser's copy (`stored`) the list this text was read into before?
  ok: (mark, h, stored) => !!mark && mark.h === h && mark.v === RS_SEEN.ver() && Array.isArray(stored) && mark.n === stored.length && (mark.soc || !globalThis.PP_SOCIAL),
  same: (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i]),
};

// ---------- hidden and allowed sites ----------
const RS_LISTS = {
  hidden: [], allowed: [], fileState: 'none', _seen: {}, _was: { hidden: [], allowed: [] },
  FILES: { hidden: 'hidden-sites.txt', allowed: 'allowed-sites.txt' },
  HEAD: {
    hidden: '# PageProof hidden sites, one per line.\n# Links from these sites never show in reverse search results.\n# Start a line with a dot to hide a whole ending, for example .gov or .edu\n# Add a part after the site to hide only that part, for example x.com/examplesports or example.com/forum\n# Lines starting with # are notes and are ignored.\n',
    allowed: '# PageProof allowed sites, one per line (your own site, licensees...).\n# Links from these sites still show, with a green "Allowed" label.\n# Lines starting with # are notes and are ignored.\n',
  },
  parse(text) { return [...new Set(String(text || '').split(/\r?\n/).map(RS_SITE.tidy).filter(Boolean))]; },
  // The same list, read with pauses (a page that opens does this after every update).
  async parseSlow(text) {
    const out = new Set(), breathe = RS_REST('reading the hidden sites list');
    for (const l of String(text || '').split(/\r?\n/)) { const t = RS_SITE.tidy(l); if (t) out.add(t); await breathe(); }
    return [...out];
  },
  text(kind, list) { return RS_LISTS.HEAD[kind] + (list || RS_LISTS[kind]).join('\n') + '\n'; },
  _L: kind => ({ key: kind === 'hidden' ? 'rsHidden' : 'rsAllowed', stamp: 'rsListsSaved', file: RS_LISTS.FILES[kind], id: x => x, parse: RS_LISTS.parse, text: list => RS_LISTS.text(kind, list) }),   // see RS_OWE
  _note() { for (const kind of ['hidden', 'allowed']) RS_LISTS._was[kind] = RS_LISTS[kind].slice(); },   // the lists as this page last read or saved them
  // Read the lists: from the text files when they can be reached, otherwise the browser's copy.
  async load() {
    const api = globalThis.browser || globalThis.chrome;
    const st = await api.storage.local.get(['rsHidden', 'rsAllowed', 'rsSeenHidden', 'rsSeenAllowed', 'rsOwe:rsHidden', 'rsOwe:rsAllowed', 'rsListsSaved']);
    RS_LISTS.hidden = st.rsHidden || [];
    RS_LISTS.allowed = st.rsAllowed || [];
    RS_LISTS.fileState = await RS_DOCS.state();
    let known = false;                           // the hidden list is one that was fully read and checked before
    if (RS_LISTS.fileState === 'granted') {
      let wrote = false, fresh = false;
      const marks = {}, late = [];
      for (const kind of ['hidden', 'allowed']) {
        // A change that never got into the file: put on top of the file's list and written now.
        const L = RS_LISTS._L(kind);
        if (st[RS_OWE.name(L)]) { late.push(kind); continue; }
        const t = await RS_DOCS.readText(RS_LISTS.FILES[kind]);
        if (t === undefined) continue;                              // folder too slow: keep the browser's copy
        // the file wins (4.22.1: an unchanged file is not read again, so a long list stays quick)
        if (t !== null) {
          const K = kind === 'hidden' ? 'Hidden' : 'Allowed', stored = st['rs' + K] || [];
          const c = RS_LISTS._seen[kind], same = c && c.t === t;
          if (same) { if (!c.stored || stored.length !== c.a.length) fresh = true; RS_LISTS[kind] = c.a; if (kind === 'hidden') known = !!c.known; }
          else {
            const h = RS_SEEN.hash(t);
            // Speed (2026-12-16): the same text this version already read: the browser's copy is that list.
            if (RS_SEEN.ok(st['rsSeen' + K], h, stored)) { RS_LISTS[kind] = stored; if (kind === 'hidden') known = true; }
            else {
              const a = await RS_LISTS.parseSlow(t);
              if (RS_SEEN.same(a, stored)) RS_LISTS[kind] = stored; else { RS_LISTS[kind] = a; fresh = true; }
              marks['rsSeen' + K] = { h, n: a.length, v: RS_SEEN.ver(), soc: !!globalThis.PP_SOCIAL };
            }
          }
          RS_LISTS._seen[kind] = { t, a: RS_LISTS[kind], stored: true, known: kind === 'hidden' && known };
        }
        else { await RS_DOCS.writeText(RS_LISTS.FILES[kind], RS_LISTS.text(kind)); wrote = true; fresh = true; }
      }
      // 4.22.1: only copied into the browser when something changed (a big list made every page slow).
      // (2026-12-16: "changed" is now checked entry by entry. Before, every newly opened page wrote
      // both lists again, which also made every other open PageProof page read its lists again.)
      // (2026-12-23: and only when no other page saved a change while the files were being read.)
      if (fresh || Object.keys(marks).length) await RS_OWE.lock('lists', async () => {
        const now = await api.storage.local.get(['rsHidden', 'rsAllowed', 'rsListsSaved']);
        if (now.rsListsSaved !== st.rsListsSaved) { RS_LISTS.hidden = now.rsHidden || []; RS_LISTS.allowed = now.rsAllowed || []; RS_LISTS._seen = {}; known = false; }
        else await api.storage.local.set(fresh ? { rsHidden: RS_LISTS.hidden, rsAllowed: RS_LISTS.allowed, ...marks } : marks);
      });
      for (const kind of late) { const w = await RS_LISTS._write(kind, true); if (w) RS_LISTS[kind] = w.list; }
      RS_LISTS.wrote = wrote;
    }
    RS_LISTS._note();
    // 4.9.4: social sites hidden whole before are shown again (only accounts can be hidden now).
    // (A list already checked by this version holds none, so it is not gone through again.)
    const whole = [];
    if (!known) { const breathe = RS_REST('checking the hidden list for social sites'); for (const d of RS_LISTS.hidden.slice()) { if (RS_LISTS.wholeSocial(d)) whole.push(d); await breathe(); } }
    if (whole.length) {
      RS_LISTS.hidden = RS_LISTS.hidden.filter(d => !whole.includes(d));
      const old = (await api.storage.local.get('ppSocialUnhid')).ppSocialUnhid || [];
      await api.storage.local.set({ ppSocialUnhid: [...new Set(old.concat(whole))] });
      await RS_LISTS.save();
    }
    // 4.25.0: sites shown again by 4.9.4 that are NOT on the fixed social list (Twitch, Flickr,
    // Naver Blog...) are hidden again, once, as you had them.
    const st2 = globalThis.PP_SOCIAL ? await api.storage.local.get(['ppSocialUnhid', 'ppSocialRehid']) : {};
    if (!st2.ppSocialRehid && globalThis.PP_SOCIAL) {
      const back = (st2.ppSocialUnhid || []).filter(d => !RS_LISTS.wholeSocial(d) && !RS_LISTS.hidden.includes(d));
      if (back.length) { RS_LISTS.hidden = RS_LISTS.hidden.concat(back); await RS_LISTS.save(); }
      await api.storage.local.set({ ppSocialRehid: back.length ? back : true, ppSocialUnhid: (st2.ppSocialUnhid || []).filter(d => RS_LISTS.wholeSocial(d)) });
    }
    await RS_REJECT.load();
    return RS_LISTS;
  },
  async save() {
    const api = globalThis.browser || globalThis.chrome;
    const kinds = ['hidden', 'allowed'];
    const now = await RS_OWE.save(kinds.map(k => ({ L: RS_LISTS._L(k), was: RS_LISTS._was[k], now: RS_LISTS[k].slice() })));
    kinds.forEach((k, i) => { RS_LISTS[k] = now[i]; });
    RS_LISTS._note();
    await api.storage.local.remove(['rsSeenHidden', 'rsSeenAllowed']).catch(() => {});   // the next page that opens reads the files in full once
    if ((await RS_DOCS.state()) === 'granted') {
      for (const kind of kinds) { const mine = RS_LISTS[kind], w = await RS_LISTS._write(kind); if (w && RS_LISTS[kind] === mine) { RS_LISTS[kind] = w.list; RS_LISTS._was[kind] = w.list.slice(); } }
      RS_LISTS.fileState = 'granted';
    }
  },
  async _write(kind, waited) {
    const w = await RS_OWE.write(RS_LISTS._L(kind), waited);
    if (w) RS_LISTS._seen[kind] = { t: w.text, a: w.list, stored: true }; else delete RS_LISTS._seen[kind];
    return w;
  },
  // 4.9.4: a whole social site (x.com, instagram.com...) can never be hidden or (2026-12-31) approved, only its accounts.
  wholeSocial(entry) {
    const e = String(entry || '');
    const S = globalThis.PP_SOCIAL;
    if (!S || !e || e.includes('/') || e.startsWith('.')) return false;
    // 4.25.0: only the 17 fixed social platforms. Any other site can be hidden whole again.
    const L = S.listed(e);
    return !!L && (e === L || !S.fromUrl('https://' + e + '/'));
  },
  async add(kind, site) {
    site = RS_SITE.tidy(site);
    if (!site) return false;
    if (RS_LISTS.wholeSocial(site)) return false;
    const other = kind === 'hidden' ? 'allowed' : 'hidden';
    RS_LISTS[other] = RS_LISTS[other].filter(d => d !== site);
    if (!RS_LISTS[kind].includes(site)) RS_LISTS[kind].push(site);
    await RS_LISTS.save();
    return true;
  },
  async remove(kind, site) {
    RS_LISTS[kind] = RS_LISTS[kind].filter(d => d !== site);
    await RS_LISTS.save();
  },
  // Forums (Reddit...) count as hidden too, always.
  isHidden: (site, url) => RS_FORUM.is(site, url) || !!RS_SITE.entryFor(site, url, RS_LISTS.hidden),
  // (2026-12-31: a whole social network on the list counts for nothing, only its accounts do.)
  isAllowed: (site, url) => { const e = RS_SITE.entryFor(site, url, RS_LISTS.allowed); return !!e && !RS_LISTS.wholeSocial(e); },
};

// ---------- 4.23: links stolen before (a list you bring in from a file) ----------
// Pages you already found and dealt with somewhere else (a spreadsheet, your legal portal...).
// A copy found on one of these exact pages gets a red "Stolen before" tag in Copies found, and the
// site (or the social account) counts as a repeat offender. Nothing is answered by itself.
const RS_STOLEN = {
  items: [], _was: [], FILE: 'stolen-links.txt',
  HEAD: '# PageProof links stolen before, one per line.\n# Copies found on these exact pages get a "Stolen before" tag and stay out of New, and their sites count as repeat offenders.\n# Lines starting with # are notes.\n',
  parse(text) { const out = new Set(); for (const line of String(text || '').split(/\r?\n/)) RS_STOLEN._line(line, out); return [...out]; },
  // The same list, read with pauses (tens of thousands of links, after every update).
  async parseSlow(text) {
    const out = new Set(), breathe = RS_REST('reading the stolen links list');
    for (const line of String(text || '').split(/\r?\n/)) { RS_STOLEN._line(line, out); await breathe(); }
    return [...out];
  },
  _line(line, out) {
    for (const part of line.split(/,\s*(?=[a-z]+:\/\/)/i)) {
      let t = part.trim().replace(/[\s,;]+$/, '');
      if (!t || t.startsWith('#')) continue;
      if (!/^[a-z]+:\/\//i.test(t)) t = 'https://' + t;
      try { const u = new URL(t); if (/^https?:$/.test(u.protocol) && /\./.test(u.hostname)) out.add(t); } catch (e) { /* not a link */ }
    }
  },
  text(list) { return RS_STOLEN.HEAD + (list || RS_STOLEN.items).join('\n') + '\n'; },
  _L: { key: 'rsStolen', stamp: 'rsStolenSaved', file: 'stolen-links.txt', id: x => x, parse: t => RS_STOLEN.parse(t), text: list => RS_STOLEN.text(list) },   // see RS_OWE
  async load() {
    const api = globalThis.browser || globalThis.chrome;
    const old = RS_STOLEN.items;
    const granted = (await RS_DOCS.state()) === 'granted';
    const t = granted ? await RS_DOCS.readText(RS_STOLEN.FILE) : undefined;
    const owed = (await api.storage.local.get('rsOwe:rsStolen'))['rsOwe:rsStolen'];
    if (!owed && t != null && t === RS_STOLEN._t) { RS_STOLEN.items = RS_STOLEN._a; RS_STOLEN._was = RS_STOLEN.items.slice(); await RS_STOLEN.warm(); return RS_STOLEN; }   // unchanged: nothing to do
    const st = await api.storage.local.get(['rsStolen', 'rsSeenStolen', 'rsStolenSaved']);
    RS_STOLEN.items = st.rsStolen || [];
    if (granted && owed) { const w = await RS_OWE.write(RS_STOLEN._L, true); if (w) { RS_STOLEN.items = RS_STOLEN._a = w.list; RS_STOLEN._t = w.text; } }
    else if (granted) {
      if (t === undefined) { /* folder too slow: keep the browser's copy */ }
      else if (t !== null) {
        const h = RS_SEEN.hash(t); let stale = false;
        // Speed (2026-12-16): the same text this version already read: the browser's copy is that
        // list, so tens of thousands of links are not read one by one and written again.
        if (!RS_SEEN.ok(st.rsSeenStolen, h, RS_STOLEN.items)) {
          const a = await RS_STOLEN.parseSlow(t), mark = { rsSeenStolen: { h, n: a.length, v: RS_SEEN.ver(), soc: true } };
          if (RS_SEEN.same(a, RS_STOLEN.items)) await api.storage.local.set(mark);
          else await RS_OWE.lock('lists', async () => {
            const now = await api.storage.local.get(['rsStolen', 'rsStolenSaved']);
            if (now.rsStolenSaved !== st.rsStolenSaved) { RS_STOLEN.items = now.rsStolen || []; stale = true; return; }   // another page saved a change meanwhile
            RS_STOLEN.items = a; await api.storage.local.set({ rsStolen: a, ...mark });
          });
        }
        RS_STOLEN._a = RS_STOLEN.items; RS_STOLEN._t = stale ? null : t;
      }
      else if (RS_STOLEN.items.length) await RS_DOCS.writeText(RS_STOLEN.FILE, RS_STOLEN.text());
    }
    RS_STOLEN._was = RS_STOLEN.items.slice();
    if (old.length !== RS_STOLEN.items.length || old.some((x, i) => x !== RS_STOLEN.items[i])) RS_STOLEN._ix = null;
    await RS_STOLEN.warm();
    return RS_STOLEN;
  },
  // Speed (2026-12-16): the page keys of the list are worked out once and kept (FC.stolenKeys),
  // so index() below does not work them out again for every page that opens.
  async warm() {
    const FCx = typeof FC !== 'undefined' ? FC : globalThis.FC, a = RS_STOLEN.items;
    if (!FCx || !FCx.stolenKeys || (RS_STOLEN._pk && RS_STOLEN._pk.list === a)) return;
    try { const keys = await FCx.stolenKeys(a); if (Array.isArray(keys) && keys.length === a.length) RS_STOLEN._pk = { list: a, keys }; } catch (e) { /* index() works them out itself */ }
  },
  async save() {
    const api = globalThis.browser || globalThis.chrome;
    [RS_STOLEN.items] = await RS_OWE.save([{ L: RS_STOLEN._L, was: RS_STOLEN._was, now: RS_STOLEN.items.slice() }]);
    RS_STOLEN._was = RS_STOLEN.items.slice();
    await api.storage.local.remove('rsSeenStolen').catch(() => {});
    RS_STOLEN._pk = null;
    const mine = RS_STOLEN.items, w = await RS_OWE.write(RS_STOLEN._L);
    if (w && RS_STOLEN.items === mine) { RS_STOLEN.items = RS_STOLEN._a = w.list; RS_STOLEN._was = w.list.slice(); RS_STOLEN._t = w.text; } else RS_STOLEN._t = null;
    RS_STOLEN._ix = null;
  },
  // pages: exact pages (same page key Copies found uses). sites: links per website.
  // accts: links per social account (a whole social site never counts, only its accounts).
  index() {
    if (RS_STOLEN._ix) return RS_STOLEN._ix;
    const it = RS_STOLEN._index(); let s = it.next(); while (!s.done) s = it.next();
    return (RS_STOLEN._ix = s.value);
  },
  // The same, made with pauses: in one go it froze every PageProof tab for up to a second when All
  // copies opened for the first time (2026-12-24). A list that changed meanwhile is done again.
  async indexReady() {
    if (!RS_STOLEN._ix) {
      const items = RS_STOLEN.items, n = items.length, it = RS_STOLEN._index(), breathe = RS_REST('sorting the stolen links');
      let s; while (!(s = it.next()).done) await breathe();
      if (!RS_STOLEN._ix && items === RS_STOLEN.items && n === items.length) RS_STOLEN._ix = s.value;
    }
    return RS_STOLEN.index();
  },
  * _index() {
    const FCx = typeof FC !== 'undefined' ? FC : globalThis.FC, S = typeof PP_SOCIAL !== 'undefined' ? PP_SOCIAL : globalThis.PP_SOCIAL;
    const pages = new Set(), sites = new Map(), accts = new Map();
    const pk = RS_STOLEN._pk && RS_STOLEN._pk.list === RS_STOLEN.items && RS_STOLEN._pk.keys.length === RS_STOLEN.items.length ? RS_STOLEN._pk.keys : null;
    let n = 0;
    const siteOf = RS_SITE.ofMany();
    let i = 0;
    for (const u of RS_STOLEN.items) {
      if (++i % 200 === 0) yield;
      pages.add(pk ? pk[n++] : FCx && FCx.pageKey ? FCx.pageKey(u) : u.toLowerCase());
      const site = siteOf(u);
      const social = !!(S && S.isSocial && S.isSocial(site));
      const a = social && S.fromUrl ? S.fromUrl(u) : null;
      if (a && a.key) accts.set(a.key, (accts.get(a.key) || 0) + 1);
      else if (site && !social) sites.set(site, (sites.get(site) || 0) + 1);
    }
    return { pages, sites, accts };
  },
};

// ---------- 4.22: files you added to a list, and undoing them ----------
// Each "Add from a file" (and each "Take out the sites in a file") is remembered with the exact
// sites it changed, so it can be undone later without touching sites that were there before.
const RS_IMPORTS = {
  KEY: 'rsImports', KEEP: 6,
  // One link per line. A line holding several links ("https://a.com/x, https://b.com/y") counts as several.
  parseFile(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) for (const part of line.split(/,\s*(?=[a-z]+:\/\/)/i)) out.push(part);
    return RS_LISTS.parse(out.join('\n'));
  },
  async all() {
    const api = globalThis.browser || globalThis.chrome;
    return (await api.storage.local.get(RS_IMPORTS.KEY))[RS_IMPORTS.KEY] || [];
  },
  async record(e) {
    const api = globalThis.browser || globalThis.chrome;
    const list = await RS_IMPORTS.all();
    list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), undone: 0, ...e });
    await api.storage.local.set({ [RS_IMPORTS.KEY]: list.slice(0, RS_IMPORTS.KEEP) });
  },
  // Undo (or redo) one entry. Returns how many sites changed.
  async toggle(id) {
    const api = globalThis.browser || globalThis.chrome;
    const list = await RS_IMPORTS.all();
    const e = list.find(x => x.id === id);
    if (!e) return 0;
    const L = e.kind === 'stolen' ? RS_STOLEN : RS_LISTS;
    await L.load();
    const takeOut = (e.op === 'add') === !e.undone;
    const n = takeOut ? RS_IMPORTS.takeOut(e.kind, e.sites) : RS_IMPORTS.putIn(e.kind, e.sites);
    await L.save();
    e.undone = e.undone ? 0 : Date.now();
    await api.storage.local.set({ [RS_IMPORTS.KEY]: list });
    return n;
  },
  arr: kind => (kind === 'stolen' ? RS_STOLEN.items : RS_LISTS[kind]),
  setArr(kind, a) { if (kind === 'stolen') RS_STOLEN.items = a; else RS_LISTS[kind] = a; },
  takeOut(kind, sites) {
    const gone = new Set(sites), was = RS_IMPORTS.arr(kind), before = was.length;
    RS_IMPORTS.setArr(kind, was.filter(d => !gone.has(d)));
    return before - RS_IMPORTS.arr(kind).length;
  },
  putIn(kind, sites) {
    const a = RS_IMPORTS.arr(kind), have = new Set(a); let n = 0;
    for (const s of sites) if (!have.has(s) && !RS_LISTS.wholeSocial(s)) { have.add(s); a.push(s); n++; }
    return n;
  },
  // For a file added before 4.22 (nothing was remembered then): which sites in the list did that file add?
  // 4.23.1: every entry that came from the file comes out, except whole sites and endings
  // (patch.com, .gov) that were on the list before the file's first page: those are the kind you
  // hide by hand, so they stay. (4.22 guessed from the order of the list, and on a real list that
  // had been synced and backed up the order was no longer the file's, so most entries stayed.)
  fromFile(text, list) {
    const inFile = new Set([...RS_LISTS.parse(text), ...RS_IMPORTS.parseFile(text), ...RS_STOLEN.parse(text)]);
    const firstPage = list.findIndex(s => inFile.has(s) && s.includes('/'));
    const added = [], before = [];
    list.forEach((s, i) => { if (!inFile.has(s)) return; if (!s.includes('/') && (firstPage < 0 || i < firstPage)) before.push(s); else added.push(s); });
    return { added, before };
  },
};

// ---------- rejected links (the trash can) ----------
// One line per link you have looked at and ruled out: "link | picture name".
// Kept in rejected-links.txt next to the site lists, so it survives updates too.
const RS_REJECT = {
  items: [], _was: [], FILE: 'rejected-links.txt',
  HEAD: '# PageProof rejected links, one per line: link | picture name | reason\n# Reason "not a match" = you said it is a different photo (it moves to Different photo).\n# No reason = you do not want it (it never shows again for that picture).\n# Leave the picture name empty to apply to every picture.\n# Delete a line to bring a link back. Lines starting with # are notes.\n',
  parse(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const [url, pic, why] = t.split(/\s*\|\s*/);
      if (/^https?:\/\//i.test(url)) out.push({ url, pic: (pic || '').trim(), why: /not a match/i.test(why || '') ? 'nomatch' : '' });
    }
    return out;
  },
  _L: { key: 'rsRejected', stamp: 'rsRejectSaved', file: 'rejected-links.txt', id: r => r.url + '\n' + (r.pic || '') + '\n' + (r.why || ''), parse: t => RS_REJECT.parse(t), text: list => RS_REJECT.text(list) },   // see RS_OWE
  text(list) { return RS_REJECT.HEAD + (list || RS_REJECT.items).map(r => r.url + ' | ' + (r.pic || '') + (r.why === 'nomatch' ? ' | not a match' : '')).join('\n') + '\n'; },
  async load() {
    const api = globalThis.browser || globalThis.chrome;
    const st = await api.storage.local.get(['rsRejected', 'rsOwe:rsRejected', 'rsRejectSaved']);
    RS_REJECT.items = st.rsRejected || [];
    if ((await RS_DOCS.state()) === 'granted') {
      if (st['rsOwe:rsRejected']) { const w = await RS_OWE.write(RS_REJECT._L, true); if (w) RS_REJECT.items = w.list; }
      else {
        const t = await RS_DOCS.readText(RS_REJECT.FILE);
        if (t === undefined) { /* folder too slow: keep the browser's copy */ }
        else if (t !== null) {
          const a = RS_REJECT.parse(t);
          await RS_OWE.lock('lists', async () => {
            const now = await api.storage.local.get(['rsRejected', 'rsRejectSaved']);
            if (now.rsRejectSaved !== st.rsRejectSaved) { RS_REJECT.items = now.rsRejected || []; return; }   // another page saved a change meanwhile
            RS_REJECT.items = a;
            // Only written when it changed (2026-12-24): every page that opened wrote it again, and every open search read its lists and drew itself again.
            const was = now.rsRejected || [];
            if (was.length !== a.length || a.some((r, i) => r.url !== was[i].url || r.pic !== was[i].pic || r.why !== was[i].why)) await api.storage.local.set({ rsRejected: a });
          });
        } else await RS_DOCS.writeText(RS_REJECT.FILE, RS_REJECT.text());
      }
    }
    RS_REJECT._was = RS_REJECT.items.slice();
    RS_REJECT._keys = null;
  },
  async save() {
    RS_REJECT._keys = null;
    [RS_REJECT.items] = await RS_OWE.save([{ L: RS_REJECT._L, was: RS_REJECT._was, now: RS_REJECT.items.slice() }]);
    RS_REJECT._was = RS_REJECT.items.slice();
    RS_REJECT._keys = null;
    const mine = RS_REJECT.items, w = await RS_OWE.write(RS_REJECT._L);
    if (w && w.list !== mine && RS_REJECT.items === mine) { RS_REJECT.items = w.list; RS_REJECT._was = w.list.slice(); RS_REJECT._keys = null; }
  },
  // why: '' = trash (do not want it), 'nomatch' = not the same photo.
  // The list grows with every "Remove", and this is asked for every link each time a results
  // page is drawn, so it is looked up by link instead of read from top to bottom.
  find(url, pic, why) {
    if (!RS_REJECT._keys) {
      RS_REJECT._keys = new Map();
      for (const r of RS_REJECT.items) {
        const k = RS_UTIL.key(r.url);
        if (!RS_REJECT._keys.has(k)) RS_REJECT._keys.set(k, []);
        RS_REJECT._keys.get(k).push({ pic: r.pic, why: r.why || '' });
      }
    }
    const list = RS_REJECT._keys.get(RS_UTIL.key(url));
    return !!list && list.some(r => (!r.pic || r.pic === pic) && r.why === (why || ''));
  },
  // A line was just added to items: add it to the look-up too (instead of building it again).
  noteKey(url, pic, why) {
    if (!RS_REJECT._keys) return;
    const k = RS_UTIL.key(url);
    if (!RS_REJECT._keys.has(k)) RS_REJECT._keys.set(k, []);
    RS_REJECT._keys.get(k).push({ pic: pic || '', why: why || '' });
  },
  is(url, pic) { return RS_REJECT.find(url, pic, ''); },
  notMatch(url, pic) { return RS_REJECT.find(url, pic, 'nomatch'); },
  async add(url, pic, why) { if (!RS_REJECT.find(url, pic, why)) RS_REJECT.items.push({ url, pic: pic || '', why: why || '' }); await RS_REJECT.save(); },
  async remove(url, pic, why) {
    const k = RS_UTIL.key(url);
    RS_REJECT.items = RS_REJECT.items.filter(r => !(RS_UTIL.key(r.url) === k && (!r.pic || r.pic === pic) && (r.why || '') === (why || '')));
    await RS_REJECT.save();
  },
};

// ---------- what PageProof remembers about each picture ----------
// For each picture (by its fingerprint): every link found before, when it was first seen, and
// how well its picture matched. Kept in the browser AND as one small file per picture in
// Documents\PageProof\Memory, so updates or even a reinstall never lose it.
const RS_MEM = {
  async dir() {
    const d = await RS_DOCS.dir();
    if (!d) return null;
    if (Date.now() < RS_DOCS._slowUntil) return null;
    try { return await RS_LATE(d.getDirectoryHandle('Memory', { create: true }), 8000, null); } catch (e) { return null; }
  },
  async get(hash) {
    let rec = null;
    try { rec = await RS_DB.get('seen', hash); } catch (e) { /* none */ }
    if (rec) return rec;
    try {                                                   // not in the browser (reinstalled?): read the file
      const d = await RS_MEM.dir();
      if (!d) return null;
      rec = JSON.parse(await RS_LATE((async () => (await (await d.getFileHandle(hash.slice(0, 32) + '.json')).getFile()).text())(), 8000, 'null'));
      if (rec && rec.urls) { await RS_DB.put('seen', hash, rec); return rec; }
    } catch (e) { /* no file */ }
    return null;
  },
  async put(hash, rec) {
    await RS_DB.put('seen', hash, rec);
    try {
      const d = await RS_MEM.dir();
      if (!d) return;
      await RS_LATE((async () => {
        const w = await (await d.getFileHandle(hash.slice(0, 32) + '.json', { create: true })).createWritable();
        await w.write(JSON.stringify(rec)); await w.close();
      })(), 15000, null);
    } catch (e) { /* file copy is a backup only */ }
  },
};

// ---------- small helpers ----------
const RS_UTIL = {
  async sha256(blob) {
    const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
  },
  // Links are the same page even if the tracking bits on the end differ.
  key(url) {
    const hit = RS_UTIL._keyMemo.get(url);
    if (hit !== undefined) return hit;
    const k = RS_UTIL._key(url);
    if (RS_UTIL._keyMemo.size > 20000) RS_UTIL._keyMemo.clear();
    RS_UTIL._keyMemo.set(url, k);
    return k;
  },
  _keyMemo: new Map(),
  _key(url) {
    try {
      const u = new URL(url);
      for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh|ref$|ref_src|si$)/i.test(k)) u.searchParams.delete(k);
      u.hash = '';
      return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + (u.search || '')).toLowerCase();
    } catch (e) { return url; }
  },
  // 2026-12-03 (Ben): the tracking tags a search site or a share button adds to the end of a link
  // (?utm_source=yasmartcamera, yclid, gclid, fbclid, ved ...) are taken off, so a copy is saved
  // under the page's own address and the same page never shows twice. Tags that pick the content
  // (id=, p=, story= ...) stay. A Google "jump to this text" ending (#:~:text=...) goes too.
  // clean() gives back the same text when there is nothing to take off.
  TRACK_TAG: /^(utm_.*|yclid|ysclid|_openstat|from_block|gclid|gclsrc|gbraid|wbraid|dclid|srsltid|ved|ei|fbclid|igsh|igshid|msclkid|cvid|twclid|ttclid|li_fat_id|mc_cid|mc_eid|mkt_tok|_ga|_gl|_hsenc|_hsmi|hsa_.*|pk_campaign|pk_kwd|pk_source|pk_medium|mtm_.*|oly_anon_id|oly_enc_id|vero_id|vero_conv|ocid|ncid|cmpid|rdt_cid|epik|sc_cid|s_cid|wt_mc|wt\.mc_id|at_medium|at_campaign|at_source|xtor|ref_src|ref_url|__twitter_impression|soc_src|soc_trk|spm|guccounter|guce_referrer|guce_referrer_sig)$/i,
  clean(url) {
    const s = String(url == null ? '' : url);
    if (!/^https?:/i.test(s) || (s.indexOf('?') < 0 && s.indexOf('#') < 0)) return s;
    const hit = RS_UTIL._cleanMemo.get(s);
    if (hit !== undefined) return hit;
    let out = s;
    try {
      const u = new URL(s);
      let changed = false;
      if (u.search) {
        const keep = u.search.slice(1).split('&').filter(part => {
          if (!part) { changed = true; return false; }
          let k = part.split('=')[0];
          try { k = decodeURIComponent(k.replace(/\+/g, ' ')); } catch (e) { /* keep as written */ }
          if (RS_UTIL.TRACK_TAG.test(k)) { changed = true; return false; }
          return true;
        });
        if (changed) u.search = keep.length ? '?' + keep.join('&') : '';
      }
      if (u.hash) {
        const i = u.hash.indexOf(':~:');
        if (i >= 0) { u.hash = u.hash.slice(0, i).replace(/^#$/, ''); changed = true; }
        else if (/^#(utm_|yclid|gclid|fbclid)/i.test(u.hash)) { u.hash = ''; changed = true; }
      }
      if (changed) out = u.href.replace(/#$/, '');
    } catch (e) { out = s; }
    if (RS_UTIL._cleanMemo.size > 20000) RS_UTIL._cleanMemo.clear();
    RS_UTIL._cleanMemo.set(s, out);
    return out;
  },
  _cleanMemo: new Map(),
  today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  niceDate(iso) {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  },
  IMAGE_EXT: /\.(jpe?g|png|webp|gif|bmp|avif|tiff?|heic|heif)$/i,
};
