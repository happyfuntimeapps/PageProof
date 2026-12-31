// Find copies: where PageProof keeps your clients, their photos and every copy found.
//  - Your photos stay in the shared Google Drive (Drive for desktop shows it as G:). PageProof
//    only remembers each photo's path, how new it is, and when it was searched.
//  - Copies found, clients, flags and site facts live in the browser's own database (IndexedDB
//    "pageproof-fc"), with a plain-text copy in Documents\PageProof (found-copies.txt and
//    pageproof-settings.json), so a reinstall never loses them.
// Used by the full PageProof page, the search results window and the Keep searching window.
const FC = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const DAY = 86400000;
  const FRESH_MAX = 300;   // 4.42: more new photos than this at once is a bulk upload, not the fast lane

  // ---------------------------------------------------------------- database
  const FCDB = PP_IDB('pageproof-fc', 1, db => {        // db.js
    const ph = db.createObjectStore('photos', { keyPath: 'id' });
    ph.createIndex('client', 'client');
    ph.createIndex('hash', 'hash');
    const cp = db.createObjectStore('copies', { keyPath: 'id' });
    cp.createIndex('photo', 'photo');
    cp.createIndex('status', 'status');
    db.createObjectStore('clients', { keyPath: 'name' });
    db.createObjectStore('sites', { keyPath: 'site' });
    db.createObjectStore('meta');
  });
  const tx = (store, mode, fn) => FCDB.use(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => { PP_STEP((mode === 'readonly' ? 'reading ' : 'saving ') + store); resolve(r && 'result' in r ? r.result : undefined); };
    t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
  }));
  // ---- big library jobs beside the page (heavy-worker.js, 2026-12-23) ----
  // Only for a library big enough to be felt: a small one is quicker without starting a worker.
  // Anything that goes wrong there (no workers, a crash, no answer) and the page does the job itself.
  const HEAVY_FROM = 15000, HEAVY_WAIT = 10 * 60000;
  // The Keep searching tab asks for a photo every few minutes, so there the search line is kept longer.
  const HEAVY_IDLE = typeof location !== 'undefined' && /runner\.html$/.test(location.pathname) ? 12 * 60000 : 2 * 60000;
  const inHeavy = !!globalThis.PP_HEAVY_IN;
  let HEAVY = null, HEAVY_BAD = 0, HEAVY_BIG = null, heavyN = 0;
  async function heavyOn() {
    if (inHeavy || typeof Worker === 'undefined' || typeof document === 'undefined' || HEAVY_BAD > 2) return false;
    if (HEAVY) return true;
    if (!HEAVY_BIG || Date.now() - HEAVY_BIG.at > 5 * 60000) {
      const n = (await DB.all('clients')).reduce((a, c) => a + (c.removed ? 0 : c.photos || 0), 0);
      HEAVY_BIG = { at: Date.now(), n };
    }
    return HEAVY_BIG.n >= (globalThis.PP_HEAVY_FROM ?? HEAVY_FROM);
  }
  // Changes the jobs need to hear about. The two long lists are only named, not copied over.
  const HEAVY_HEARS = ['fcChanged', 'fcQueueDirty', 'ppGoneSites', 'ppSocialSites', 'rsHidden', 'rsStolen'];
  function heavyHear(ch) {
    if (!HEAVY) return;
    const out = {};
    for (const k of HEAVY_HEARS) if (ch[k]) out[k] = k === 'rsHidden' || k === 'rsStolen' ? {} : { newValue: ch[k].newValue };
    if (Object.keys(out).length) HEAVY.w.postMessage({ t: 'changed', ch: out });
  }
  function heavyStop(why) {
    const h = HEAVY; if (!h) return;
    HEAVY = null; clearTimeout(h.idle); h.w.terminate();
    try { api.storage.onChanged.removeListener(heavyHear); } catch (e) { /* no storage events here */ }
    for (const p of h.waits.values()) { clearTimeout(p.t); p.rej(new Error(why || 'stopped')); }
  }
  function heavyStart() {
    const h = { w: new Worker('heavy-worker.js'), waits: new Map(), idle: 0 };
    h.w.onmessage = e => {
      const m = e.data;
      if (m.t === 'store') {
        Promise.resolve().then(() => api.storage.local[m.fn](m.arg)).then(v => h.w.postMessage({ t: 're', id: m.id, v }), x => h.w.postMessage({ t: 're', id: m.id, err: String(x && x.message || x) || 'failed' }));
        return;
      }
      const p = h.waits.get(m.id); if (!p) return;
      h.waits.delete(m.id); clearTimeout(p.t);
      if (m.err) p.rej(new Error(m.err)); else { HEAVY_BAD = 0; p.res(m.v); }
      if (!h.waits.size) { clearTimeout(h.idle); h.idle = setTimeout(() => { if (HEAVY === h && !h.waits.size) heavyStop(); }, HEAVY_IDLE); }
    };
    h.w.onerror = e => { if (e.preventDefault) e.preventDefault(); if (HEAVY === h) { HEAVY_BAD++; heavyStop('the library worker stopped: ' + (e.message || 'unknown')); } };
    h.w.postMessage({ t: 'start', manifest: { version: api.runtime.getManifest().version } });
    try { api.storage.onChanged.addListener(heavyHear); } catch (e) { /* no storage events here */ }
    return HEAVY = h;
  }
  function heavyDo(fn, args) {
    const h = HEAVY || heavyStart(), id = ++heavyN;
    clearTimeout(h.idle);
    return new Promise((res, rej) => {
      const t = setTimeout(() => { if (HEAVY === h) { HEAVY_BAD++; heavyStop('the library worker did not answer'); } }, HEAVY_WAIT);
      h.waits.set(id, { res, rej, t });
      h.w.postMessage({ t: 'do', id, fn, args });
    });
  }
  const heavyTell = (fn, ...args) => { if (HEAVY) HEAVY.w.postMessage({ t: 'tell', fn, args }); };
  // heavy(name, args, here): the job in the worker, or here() when that isn't possible.
  async function heavy(fn, args, here) {
    if (await heavyOn().catch(() => false)) {
      try { return await heavyDo(fn, args); }
      catch (e) { console.warn('PageProof library worker, done in the page instead:', e); }
    }
    return here();
  }
  // The worker rests between parts while someone is at the computer, longer on a smaller one, so a
  // big read never takes a whole core or the whole disk line from the page being opened.
  let RESTS = false, REST = { at: 0, share: 0 };
  function heavyRests(on) { RESTS = on; }
  async function restAfter(ms) {
    if (!RESTS) return breath();
    if (Date.now() - REST.at > 30000) {
      REST.at = Date.now();
      try {
        const g = (await api.storage.local.get('ppWhileUsing')).ppWhileUsing || 'gentle', cores = (globalThis.navigator || {}).hardwareConcurrency || 4;
        REST.share = g === 'full' ? 0 : cores >= 12 ? 0.25 : cores >= 8 ? 0.5 : 1;
      } catch (e) { REST.share = 0.5; }
    }
    return REST.share ? new Promise(r => setTimeout(r, Math.min(400, ms * REST.share))) : breath();
  }
  // A pause so clicks and drawing (in every PageProof tab: they share one process) get their turn.
  const breath = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
  // await breathe() inside a long loop: pauses only when 12 ms went by since the last pause.
  // name: what the loop does, for the support details (PP_STEP).
  const breather = (ms = 12, name = '') => { let at = performance.now(); if (name) PP_STEP(name); return async () => { if (performance.now() - at < ms) return; await breath(); at = performance.now(); if (name) PP_STEP(name); }; };
  const DB = {
    get: (s, k) => tx(s, 'readonly', o => o.get(k)),
    put: (s, v, k) => wrote(s, [v && v.id], () => tx(s, 'readwrite', o => (k === undefined ? o.put(v) : o.put(v, k)))),
    del: (s, k) => wrote(s, [k], () => tx(s, 'readwrite', o => o.delete(k))),
    all: s => tx(s, 'readonly', o => o.getAll()),
    // Every record a test lets through, read in parts (see each): only the kept ones stay in memory.
    async allThat(s, keep) { const out = []; await DB.each(s, part => { for (const v of part) if (keep(v)) out.push(v); }); return out; },
    // Speed (2026-12-17): every record of a store, a few thousand at a time, with a breath between
    // the parts. Reading 60,000 photos in one go froze the page for a third of a second (longer on
    // a bigger library) and held them all in memory at once. fn gets each part as a list. Only for
    // stores whose records carry their own key (photos: id, copies: id).
    async each(s, fn, size = 4000) {
      const keyOf = { photos: 'id', copies: 'id', clients: 'name', sites: 'site' }[s];
      let from = null;
      for (;;) {
        const t0 = Date.now(), part = await tx(s, 'readonly', o => o.getAll(from === null ? null : IDBKeyRange.lowerBound(from, true), size));
        if (part.length) await fn(part);
        if (part.length < size) return;
        from = part[part.length - 1][keyOf];
        await restAfter(Date.now() - t0);
      }
    },
    count: s => tx(s, 'readonly', o => o.count()),
    by: (s, index, v) => tx(s, 'readonly', o => o.index(index).getAll(v)),
    // How many (without reading them), and several by id in one go.
    countBy: (s, index, v) => tx(s, 'readonly', o => o.index(index).count(v)),
    async getMany(s, keys) {
      if (!keys.length) return [];
      return FCDB.use(db => new Promise((resolve, reject) => {
        const t = db.transaction(s, 'readonly'), o = t.objectStore(s), out = new Array(keys.length);
        keys.forEach((k, i) => { o.get(k).onsuccess = e => { out[i] = e.target.result; }; });
        t.oncomplete = () => resolve(out); t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
      }));
    },
    // One client's photos, a part at a time: a big client read in one go froze every tab (2026-12-24).
    async photosOf(client, size = 2000) {
      const keys = await tx('photos', 'readonly', o => o.index('client').getAllKeys(client)), out = [];
      for (let i = 0; i < keys.length; i += size) {
        const some = keys.slice(i, i + size), last = some[some.length - 1];
        // A client's photos lie next to each other. If others lie in between, they are asked for one by one.
        let part = await tx('photos', 'readonly', o => o.getAll(IDBKeyRange.bound(some[0], last), size * 2));
        if (part.length && part[part.length - 1].id !== last && part.length >= size * 2) part = await DB.getMany('photos', some);
        for (const p of part) if (p && p.client === client) out.push(p);
        await breath();
      }
      return out;
    },
    prefix: (s, p) => tx(s, 'readonly', o => o.getAll(IDBKeyRange.bound(p, p + '\uffff'))),
    async putMany(s, list) {
      if (!list.length) return;
      await wrote(s, list.map(v => v.id), () => FCDB.use(db => new Promise((resolve, reject) => {
        const t = db.transaction(s, 'readwrite'), o = t.objectStore(s);
        for (const v of list) o.put(v);
        t.oncomplete = resolve; t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
      })));
    },
    async delMany(s, keys) {
      if (!keys.length) return;
      await wrote(s, keys, () => FCDB.use(db => new Promise((resolve, reject) => {
        const t = db.transaction(s, 'readwrite'), o = t.objectStore(s);
        for (const k of keys) o.delete(k);
        t.oncomplete = resolve; t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
      })));
    },
  };
  // One write. A copy is marked as changed before and after it: a read of the list that starts
  // while the write is still on its way may see the old copy, so it is read once more.
  function wrote(s, ids, run) {
    stale(s, ids);
    const p = run();
    if (s !== 'copies') return p;
    const done = () => stale(s, ids);
    p.then(done, done);
    return p;
  }
  const meta = { get: k => DB.get('meta', k), set: (k, v) => DB.put('meta', v, k), del: k => DB.del('meta', k) };
  // 2026-12-23: one client's record read and saved in one step, so a ★, a switch or an approved
  // site saved a moment earlier (another page, or during a long folder read) is never put back.
  // fn gets the record as it is right now and returns the new one (nothing = leave it).
  async function clientPut(name, fn) {
    stale('clients');
    await FCDB.use(db => new Promise((resolve, reject) => {
      const t = db.transaction('clients', 'readwrite'), o = t.objectStore('clients');
      o.get(name).onsuccess = e => { const v = fn(e.target.result); if (v) o.put(v); };
      t.oncomplete = resolve; t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
    }));
  }
  // What a folder read may change on a client. Everything else (★, on/off, approved sites, where
  // they sell, big shoots) belongs to the person and stays as it is now.
  const READ_FIELDS = ['folder', 'rel', 'baseName', 'extra', 'pick', 'photos', 'scanned', 'ignored', 'readErrors', 'nDirs', 'badDirs', 'also'];
  const readPut = client => clientPut(client.name, now => {
    if (!now) return client;
    const out = { ...now };
    for (const k of READ_FIELDS) out[k] = client[k];
    delete out.from;      // it has its own ticked folder now
    if (client.nDirs != null) delete out.dirs;
    return out;
  });
  // Speed (2026-12-23): a client's folder-by-folder list (up to 4,000 lines) is kept beside its
  // record, not in it. Nearly every page reads every client, and only Client folders needs the lists.
  const nRead = dirs => Object.values(dirs || {}).filter(d => !d.s).length;
  async function dirsOf(name) { return (await meta.get('dirs:' + name)) || ((await DB.get('clients', name)) || {}).dirs || null; }
  async function moveDirs() {
    if (await meta.get('dirsMoved')) return;
    for (const c of await DB.all('clients')) {
      if (!c.dirs) continue;
      if (!(await meta.get('dirs:' + c.name))) await meta.set('dirs:' + c.name, c.dirs);
      await clientPut(c.name, now => { if (!now || !now.dirs) return null; const out = { ...now, nDirs: nRead(now.dirs) }; delete out.dirs; return out; });
    }
    await meta.set('dirsMoved', 1);
  }
  // Speed check round 4: the saved items whose names start with `prefix`, without reading every
  // saved item (the capture log and reports can be megabytes). Older browsers read everything.
  async function storedLike(prefix) {
    const L = api.storage.local;
    if (typeof L.getKeys === 'function') {
      try { const keys = (await L.getKeys()).filter(k => k.startsWith(prefix)); return keys.length ? await L.get(keys) : {}; } catch (e) { /* read everything below */ }
    }
    const all = await L.get(null), out = {};
    for (const k of Object.keys(all)) if (k.startsWith(prefix)) out[k] = all[k];
    return out;
  }

  // ---------------------------------------------------------------- small preview pictures
  // Preview pictures are kept in their own small database ("pageproof-fc-pics"), one per copy or
  // photo, so lists of thousands of copies load without them. A record that has one says th: 1.
  // Version 2 added two more drawers: "kept" (their copy of the photo, exactly as downloaded
  // the moment it was found) and "pages" (a small picture of their page).
  const PICDB = PP_IDB('pageproof-fc-pics', 2, db => { for (const n of ['p', 'kept', 'pages']) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n); });
  const PICMEM = new Map();                    // the last few hundred shown, so a redraw doesn't flicker
  // Speed check round 3: a redraw put each remembered picture into the page as its full text
  // (about 10 KB each, 5 MB for Copies found), and the browser had to read all that text again
  // every time. A redraw now uses a short blob: address for the same picture.
  const SEENURL = new Map();
  const forget = id => { const u = SEENURL.get(id); if (u) { SEENURL.delete(id); setTimeout(() => URL.revokeObjectURL(u[1]), 60000); } };
  const remember = (id, v) => { PICMEM.delete(id); PICMEM.set(id, v); if (PICMEM.size > 900) { const k = PICMEM.keys().next().value; PICMEM.delete(k); forget(k); } };
  // The short address is made in the background when a picture is remembered (the first redraw
  // after that still uses the full text, every later one the short address).
  function seenUrl(id) {
    const v = PICMEM.get(id);
    if (!v) return '';
    const had = SEENURL.get(id);
    if (had && had[0] === v) return had[1];
    if (!had || had[0] !== v) makeUrl(id, v);
    return v;
  }
  const MAKING = new Set();
  function makeUrl(id, v) {
    if (MAKING.has(id) || typeof URL.createObjectURL !== 'function' || !/^data:image\/[a-z0-9.+-]+;base64,/i.test(v)) return;
    MAKING.add(id);
    fetch(v).then(r => r.blob()).then(b => {
      if (PICMEM.get(id) !== v) return;
      forget(id);
      SEENURL.set(id, [v, URL.createObjectURL(b)]);
    }).catch(() => {}).finally(() => MAKING.delete(id));
  }
  const pics = {
    seen: seenUrl,
    async getMany(ids) {
      const need = ids.filter(id => !PICMEM.has(id));
      if (need.length) {
        await PICDB.use(db => new Promise((resolve, reject) => {
          const t = db.transaction('p', 'readonly'), o = t.objectStore('p');
          need.forEach(id => { o.get(id).onsuccess = e => { if (e.target.result) { remember(id, e.target.result); makeUrl(id, e.target.result); } }; });
          t.oncomplete = resolve; t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
        }));
      }
      return ids.map(id => PICMEM.get(id) || '');
    },
    get: async id => (await pics.getMany([id]))[0],
    // 2026-12-10: read one picture again from the store (for a preview that showed up broken), and
    // hand back its full text, not the short blob: address.
    async fresh(id) { PICMEM.delete(id); forget(id); await pics.getMany([id]); return PICMEM.get(id) || ''; },
    async putMany(list) {                      // [[id, dataUrl], …]
      if (!list.length) return;
      await PICDB.use(db => new Promise((resolve, reject) => {
        const t = db.transaction('p', 'readwrite'), o = t.objectStore('p');
        for (const [id, v] of list) { o.put(v, id); if (PICMEM.has(id)) remember(id, v); }
        t.oncomplete = resolve; t.onerror = t.onabort = () => reject(PP_IDB.stopped(t));
      }));
    },
    count: () => PICDB.use(db => new Promise((res, rej) => { const r = db.transaction('p', 'readonly').objectStore('p').count(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })),
    // How many previews there are and roughly how much room they take (for the storage meter).
    async stats() {
      return PICDB.use(db => new Promise((res, rej) => {
        let n = 0, bytes = 0;
        const r = db.transaction('p', 'readonly').objectStore('p').openCursor();
        r.onsuccess = () => { const c = r.result; if (!c) return res({ n, bytes }); n++; bytes += typeof c.value === 'string' ? Math.round(c.value.length * 0.75) : 0; c.continue(); };
        r.onerror = () => rej(r.error);
      }));
    },
  };
  // ---------------------------------------------------------------- their copy and their page, kept
  // "kept": their copy of the photo, saved the moment a search finds it, so it is still here if
  // they delete it later. { blob, type, size, sha, at, from }. "pages": a small picture of their
  // page, taken the first time you look at the copy. { pic (a small JPEG), at }.
  const KEEP_MAX = 4 * 1024 * 1024;            // a bigger file than this is not kept (the preview still is)
  const box = name => ({
    get: id => PICDB.use(db => new Promise((res, rej) => { const r = db.transaction(name, 'readonly').objectStore(name).get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); })),
    put: (id, v) => PICDB.use(db => new Promise((res, rej) => { const t = db.transaction(name, 'readwrite'); t.objectStore(name).put(v, id); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(PP_IDB.stopped(t)); })),
    del: ids => PICDB.use(db => new Promise((res, rej) => { const t = db.transaction(name, 'readwrite'), o = t.objectStore(name); [].concat(ids).forEach(id => o.delete(id)); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(PP_IDB.stopped(t)); })),
    async stats() {                            // how many, and how much room they take
      return PICDB.use(db => new Promise((res, rej) => {
        let n = 0, bytes = 0; const ids = [], each = [];
        const r = db.transaction(name, 'readonly').objectStore(name).openCursor();
        r.onsuccess = () => { const c = r.result; if (!c) return res({ n, bytes, ids, each }); n++; ids.push(c.key); const v = c.value || {}; const b = v.size || (v.pic ? Math.round(v.pic.length * 0.75) : 0); bytes += b; each.push([c.key, b, v.at || '']); c.continue(); };
        r.onerror = () => rej(r.error);
      }));
    },
    clear: () => PICDB.use(db => new Promise((res, rej) => { const t = db.transaction(name, 'readwrite'); t.objectStore(name).clear(); t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(PP_IDB.stopped(t)); })),
  });
  const kept = box('kept'), pages = box('pages');
  async function shaHex(buf) { const d = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  // Download their copy once and keep it. Quietly gives up if the site refuses or the file is huge.
  async function keepOriginal(c) {
    if (!c || !/^https?:/i.test(c.img || '')) return false;
    try {
      if (await kept.get(c.id)) return true;
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
      const r = await (typeof ppCalmFetch === 'function' ? ppCalmFetch(c.img, 'pic', { referrerPolicy: 'no-referrer', signal: ctl.signal }) : fetch(c.img, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal }));
      clearTimeout(t);
      if (!r.ok) return false;
      const type = (r.headers.get('content-type') || '').split(';')[0];
      if (type && !/^image\//i.test(type)) return false;
      const buf = await r.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > KEEP_MAX) return false;
      await kept.put(c.id, { blob: new Blob([buf], { type: type || 'image/jpeg' }), type: type || 'image/jpeg', size: buf.byteLength, sha: await shaHex(buf), at: new Date().toISOString(), from: c.img });
      return true;
    } catch (e) { return false; }
  }
  // After a search: keep each new find's picture, one at a time so the search isn't slowed.
  let keepChain = Promise.resolve();
  function keepSoon(list) { for (const c of list) keepChain = keepChain.then(() => keepOriginal(c)).catch(() => {}); return keepChain; }
  // Tidy up: copies you removed more than a week ago (so Undo still works) lose their kept
  // picture and page picture. Everything else stays.
  async function pruneKept() {
    try {
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      for (const b of [kept, pages]) {
        const { ids } = await b.stats();
        if (!ids.length) continue;
        const recs = await DB.getMany('copies', ids);
        const dead = ids.filter((id, i) => !recs[i] || (recs[i].status === 'removed' && (recs[i].answered || '') < weekAgo));
        if (dead.length) await b.del(dead);
      }
    } catch (e) { /* tidy next time */ }
  }

  // Take the preview out of a record before it is saved. Returns [id, picture] to save, or null.
  // (A preview that is just a web address stays where it is: it is tiny.)
  function splitPic(rec) {
    const t = rec && rec.thumb;
    if (typeof t !== 'string' || !t.startsWith('data:')) return null;
    rec.thumb = ''; rec.th = 1;
    return [rec.id, t];
  }
  // A record's preview picture, wherever it is kept.
  async function thumbOf(rec) {
    if (!rec) return '';
    if (rec.thumb) return rec.thumb;
    return rec.th ? pics.get(rec.id) : '';
  }
  async function setThumb(store, rec, dataUrl) {
    rec.thumb = dataUrl;
    const pair = splitPic(rec);
    if (pair) await pics.putMany([pair]);
    await DB.put(store, rec);
  }
  // One time, after updating from a version that kept previews inside each record: move them.
  // A few hundred at a time, so the pages stay quick while it runs. Safe to stop part-way.
  async function movePics(progress) {
    if (await meta.get('picsMoved')) return 0;
    const run = async () => {
      if (await meta.get('picsMoved')) return 0;
      let moved = 0;
      for (const [store, step] of [['copies', 300], ['photos', 3000]]) {
        let last = null;
        for (;;) {
          const part = await tx(store, 'readonly', o => o.getAll(last === null ? null : IDBKeyRange.lowerBound(last, true), step));
          if (!part.length) break;
          last = part[part.length - 1].id;
          const pairs = [], changed = [];
          for (const r of part) { const pr = splitPic(r); if (pr) { pairs.push(pr); changed.push(r); } }
          if (pairs.length) {
            await pics.putMany(pairs);
            // Only records nobody changed in the meantime are written back.
            const now = await DB.getMany(store, changed.map(r => r.id));
            const safe = now.filter(r => r && typeof r.thumb === 'string' && r.thumb.startsWith('data:'));
            for (const r of safe) splitPic(r);
            await DB.putMany(store, safe);
            moved += safe.length;
          }
          if (progress) progress(moved);
          await new Promise(r => setTimeout(r, 0));
        }
      }
      await meta.set('picsMoved', new Date().toISOString());
      if (moved) touch('pics');
      return moved;
    };
    if (globalThis.navigator && navigator.locks) return navigator.locks.request('pageproof-move-pics', run);
    return run();
  }
  // The copies list and the "how up to date" numbers are kept in this page's memory between
  // looks, because reading thousands of copies or hundreds of thousands of photos takes seconds.
  // They are dropped the moment anything changes them, here or in another PageProof page.
  let COPIES = null, COPIES_GEN = 0, COVER = null, COVER_DIRTY = false;   // DIRTY = changed on this page: wait for fresh numbers
  // Speed (2026-12-17): when this page last saved a copy. A change note sent more than 10 seconds
  // after that says "no copy changed" (c: 0), so the other pages keep their copies list.
  let COPY_W_AT = 0;
  // Speed (2026-12-23, Ben: tabs still open slowly while Keep searching runs): one new copy used to make
  // every open page read all the copies again (7,000 of them, 36,000 times a day). Now each change
  // says which copies it was about, and only those are read again, into a new list (allCopies).
  //   COPY_BASE  = the last full list and when it was read · COPY_DIRTY = ids changed since (null = any)
  //   COPY_READS = changes seen while a list is being read · COPY_SAY = ids to put in the next note
  const COPY_MANY = 400, COPY_FULL = 3600000, PAGE_ID = Math.random().toString(36).slice(2);
  let COPY_BASE = null, COPY_DIRTY = null, COPY_READS = new Set(), COPY_SAY = new Set();
  const addIds = (set, ids) => { if (!set || !ids) return null; for (const id of ids) set.add(id); return set.size > COPY_MANY ? null : set; };
  function copiesChanged(ids) {
    COPIES = null; COPIES_GEN++;
    COPY_DIRTY = addIds(COPY_DIRTY, ids);
    for (const r of COPY_READS) r.since = addIds(r.since, ids);
  }
  function stale(store, ids) {
    if (store === 'copies') { copiesChanged(ids); COPIES_LAST = null; COPY_W_AT = Date.now(); COPY_SAY = addIds(COPY_SAY, ids); }   // changed on this page: no old list
    if (store === 'photos' || store === 'clients') { COVER = null; COVER_DIRTY = true; }
  }
  try {
    api.storage.onChanged.addListener(ch => {
      // Most notes from Keep searching are "a photo was searched, nothing found": the copies are the
      // same, so the list in memory stays (reading 6,000 copies again froze every open page a moment).
      // A note with ids names the copies that changed. Any note without either (a restore, the team
      // lists, an older page) drops the list as before. This page's own notes tell it nothing new.
      if (ch.fcChanged) {
        const v = ch.fcChanged.newValue, ids = v && Array.isArray(v.ids) ? v.ids : null;
        if (!(v && v.c === 0) && !(ids && (!ids.length || v.by === PAGE_ID))) copiesChanged(ids);
        COVER = null;
      }
      if (ch.fcQueueDirty) COVER = null;
    });
  } catch (e) { /* no storage events here */ }
  // Tell every open PageProof page that something changed (they redraw).
  const touch = what => {
    const ids = COPY_SAY; COPY_SAY = new Set();
    return api.storage.local.set({ fcChanged: { what, at: Date.now(), by: PAGE_ID, c: !ids || ids.size || Date.now() - COPY_W_AT < 10000 ? 1 : 0, ...(ids ? { ids: [...ids] } : {}) } })
      .catch(() => { COPY_SAY = addIds(COPY_SAY, ids); });
  };
  // A note that changes nothing on a list of copies: a photo was searched, or a list elsewhere changed.
  const NOT_COPIES = new Set(['copies', 'skipped', 'shoots', 'firstNotes', 'credit', 'watch', 'video']);
  const notCopies = v => !!(v && Array.isArray(v.ids) && !v.ids.length && NOT_COPIES.has(v.what));

  // ---------------------------------------------------------------- settings
  const KEEP_DEFAULT = { on: false, pace: 'Faster', hours: 'work', from: 8, to: 18, weekdays: true, fiftyTime: '09:00', fiftyAuto: false, perDay: 50, firstShare: 3, fiftyWhich: 'next', ladder: true, ladderTop: 40, bigFrom: 100, softRest: true };
  const PACE = { Gentle: 10, Steady: 5, Faster: 2 };      // minutes between photos
  // Speed ladder (pick): on Faster, Keep searching climbs one step after every calm hour
  // (no "are you a robot" check on that lane's sites): one photo every 2 minutes, then 90, 60,
  // 40 seconds (30 if picked). A robot check still rests that site for an hour (PageProof never
  // tries to get past one), and its lane comes back two steps slower and stays there for the
  // rest of the day. The next day starts one step below where the day before ended.
  // Two lanes: g = Google, f = Yandex and Bing (their photos come twice as often as Google's).
  const LADDER = [120, 90, 60, 40, 30];                      // seconds between photos
  const LADDER_LANES = { g: ['google'], f: ['yandex', 'bing'] };
  // 2026-12-07 (Ben's speed pick 1): on Gentle and Steady, Yandex and Bing go by their own steps
  // (the 'f' lane above): seconds between their photos. Never slower than the pace already was.
  const FLADDER = [90, 60, 45, 30];
  // Second tries (Ben's search pick 4, 2026-12-23). When Google finds nothing for a photo, 1 in 10 of
  // those photos gets one more try. Four kinds take turns, each is counted, and the kind that finds
  // the most gets more turns (never under a tenth, so a kind can still prove itself):
  //   mid = the middle of the photo, name = the whole photo with the name from its file name,
  //   mirror = left and right swapped, busy = the busiest part of the photo.
  // Before, a close crop ran on 1 in 5 empty photos, and on every one for 30 days after a find: 166
  // tries, 4 finds, and up to 30% of the Google searches of a day.
  // fcCrop = { tried, found, foundAt, kinds: { mid: { t, f, x }, ... } } (x = Google gave no answer).
  const TRY_KINDS = ['mid', 'name', 'mirror', 'busy'], TRY_SHARE = 0.1, TRY_FLOOR = 0.1;
  function tryKinds(c = {}) {
    const k = c.kinds || { mid: { t: c.tried || 0, f: c.found || 0 } };
    return Object.fromEntries(TRY_KINDS.map(n => [n, { t: 0, f: 0, x: 0, ...(k[n] || {}) }]));
  }
  // Each kind's share of the turns. A kind that Google never answers (5 times, more often than it did
  // answer) gets no more turns, and Keep searching › Settings says so.
  const tryBroken = v => v.x >= 5 && v.x > v.t;
  function tryShares(kinds, can = TRY_KINDS) {
    const on = can.filter(n => !tryBroken(kinds[n])), w = on.map(n => (kinds[n].f + 0.5) / (kinds[n].t + 25));
    const sum = w.reduce((a, b) => a + b, 0) || 1, spare = 1 - TRY_FLOOR * on.length;
    return Object.fromEntries(on.map((n, i) => [n, TRY_FLOOR + spare * w[i] / sum]));
  }
  // Which second try this photo gets if Google finds nothing: a kind, or '' for none.
  async function cropTurn(k = {}, words = '', rnd = Math.random(), pick = Math.random()) {
    if (k.crop === false || rnd >= TRY_SHARE) return '';
    const sh = Object.entries(tryShares(tryKinds((await api.storage.local.get('fcCrop')).fcCrop), TRY_KINDS.filter(n => n !== 'name' || words)));
    for (const [n, v] of sh) { pick -= v; if (pick < 0) return n; }
    return sh.length ? sh[sh.length - 1][0] : '';
  }
  // what: 'found', 'none' or 'fail' (Google gave no answer to it).
  async function cropNote(kind, what) {
    const c = (await api.storage.local.get('fcCrop')).fcCrop || {}, kinds = tryKinds(c), v = kinds[kind] || kinds.mid;
    if (what === 'fail') v.x++;
    else { v.t++; c.tried = (c.tried || 0) + 1; if (what === 'found') { v.f++; c.found = (c.found || 0) + 1; c.foundAt = Date.now(); } }
    await api.storage.local.set({ fcCrop: { ...c, kinds } });
  }
  // The name for the "name" try, from the file name: "06.03.26_Awards_Jane Doe_1234.jpg" gives
  // "Awards Jane Doe". Two words or more, or nothing: one word, a camera name or a number says too
  // little. The photographer (the last _Word, and any word of the client's name) is left out.
  function searchWords(name, client = '') {
    let s = String(name || '').replace(/\.\w+$/, '').replace(/^\s*(\d{1,2}[._-]\d{1,2}[._-]\d{2,4}|\d{8}|\d{6})[\s._-]*/, '').replace(/(^|[_\s.-])POOL(?=[_\s.-]|$)/g, '$1');
    // A number at the end (and all after it) goes; without one, the last _Word is the photographer.
    const cut = s.replace(/__?[A-Z0-9]*\d{3,}.*$/, '');
    s = cut !== s ? cut : s.includes('_') ? s.replace(/_[A-Za-z]+$/, '') : s;
    const no = new Set((String(client).toLowerCase() + ' img dsc dscf mg photo photos image final edit edited copy web hires lowres small large crop new untitled').split(/[^\p{L}]+/u));
    const w = s.replace(/(\p{Ll})(?=\p{Lu})/gu, '$1 ').split(/[^\p{L}'’]+/u).filter(x => x.length > 1 && !no.has(x.toLowerCase()));
    return w.length > 1 ? w.slice(0, 5).join(' ') : '';
  }
  // 2026-12-17 (Ben): Faster is the pace PageProof starts on. After a real "are you a robot"
  // check from Google, Google goes at the Steady pace for the rest of that day (its lane's drop is
  // held for the day already), and the next morning it starts on Faster again by itself.
  const gHeld = (g, now = Date.now()) => !!(g && g.drops && g.day === new Date(now).toDateString());
  // Once, when PageProof updates to this version: a computer still on Steady moves to Faster
  // (Gentle is left alone, and a smaller computer is still held to the pace it can take).
  async function paceUp() {
    const st = await api.storage.local.get(['fcKeep', 'fcPaceUp']);
    if (st.fcPaceUp) return false;
    const set = { fcPaceUp: Date.now() }, up = !!(st.fcKeep && st.fcKeep.pace === 'Steady');
    if (up) set.fcKeep = { ...st.fcKeep, pace: 'Faster' };
    await api.storage.local.set(set);
    return up;
  }
  const ladderTop = k => LADDER.indexOf([60, 40, 30].includes(+k.ladderTop) ? +k.ladderTop : 40);
  // 2026-12-11 (Ben: "speed back up sooner after a failure that was our bug"): only a real robot
  // check (Google's /sorry page, Yandex's or Bing's captcha) drops a lane 2 steps and holds it
  // there for the day (fcRobotAt). A blank Google page (fcSoftAt: Google may be holding back, or
  // its page changed and PageProof could not read it) drops ONE step and climbs back after the
  // next calm hour as usual. A search that failed because of PageProof itself (no answer, stuck
  // page, unreadable page) never touches the ladder.
  const LADDER_FIX = '2026-12-11';
  async function ladder(k, now = Date.now(), lanes = ['g', 'f']) {
    const st = await api.storage.local.get(['fcLadder', 'fcRobotAt', 'fcSoftAt', 'fcLadderFix']);
    const L = st.fcLadder || {}, robot = st.fcRobotAt || {}, soft = st.fcSoftAt || {};
    const day = new Date(now).toDateString(), top = ladderTop(k);
    let changed = false;
    // Once after this update: today's slow-down (from the Lens failures that were PageProof's own
    // bug, 2026-12-10/11) is undone, back to one step below the fastest.
    if (st.fcLadderFix !== LADDER_FIX) {
      for (const lane of ['g', 'f']) {
        const s = L[lane];
        if (s && typeof s.step === 'number' && s.day === day && (s.drops || s.cap < top)) L[lane] = { ...s, step: Math.min(top, Math.max(s.step, top - 1)), cap: top, at: now, day };
      }
      await api.storage.local.set({ fcLadderFix: LADDER_FIX });
      changed = true;
    }
    for (const lane of ['g', 'f']) {
      let s = L[lane];
      if (!lanes.includes(lane) && s && typeof s.step === 'number') continue;   // only the lanes asked for move
      if (!s || typeof s.step !== 'number') { s = { step: 0, at: now, cap: top, day }; changed = true; }
      if (s.day !== day) { s = { step: Math.max(0, Math.min(s.step, top) - 1), at: now, cap: top, day }; changed = true; }
      const hit = Math.max(0, ...LADDER_LANES[lane].map(e => robot[e] || 0));
      const softHit = Math.max(0, ...LADDER_LANES[lane].map(e => soft[e] || 0));
      if (hit <= s.at && softHit > s.at) {
        const was = s.step;
        s = { ...s, step: Math.max(0, s.step - 1), at: now, soft: (s.soft || 0) + 1 }; changed = true;
        if (typeof PP_STATS !== 'undefined') { PP_STATS.add('keep.ladder.softDown'); if (was !== s.step) PP_STATS.pause(LADDER_LANES[lane].find(e => (soft[e] || 0) === softHit) || LADDER_LANES[lane][0], 'slower', { from: LADDER[was], to: LADDER[s.step], job: 'keep' }); }
      } else if (hit > s.at) {
        const was = s.step;
        s = { ...s, step: Math.max(0, s.step - 2), at: now, drops: (s.drops || 0) + 1 }; s.cap = s.step; changed = true;
        if (typeof PP_STATS !== 'undefined') { PP_STATS.add('keep.ladder.down'); PP_STATS.pause(LADDER_LANES[lane].find(e => (robot[e] || 0) === hit) || LADDER_LANES[lane][0], 'slower', { from: LADDER[was], to: LADDER[s.step], job: 'keep' }); }
      } else if (s.step < Math.min(s.cap, top) && now - s.at >= 3600000) {
        s = { ...s, step: s.step + 1, at: now }; changed = true;
        if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.ladder.up');
      }
      if (s.step > top) { s = { ...s, step: top }; changed = true; }
      L[lane] = s;
    }
    if (changed) await api.storage.local.set({ fcLadder: L });
    const held = gHeld(L.g, now);
    return { g: L.g, f: L.f, top, held, gSec: held ? PACE.Steady * 60 : LADDER[L.g.step], fSec: LADDER[L.f.step] };
  }
  async function keep() { const k = { ...KEEP_DEFAULT, ...((await api.storage.local.get('fcKeep')).fcKeep || {}) }; KEEP_LAST = k; return k; }
  // Inside the hours picked on Keep searching (8 AM to 6 PM on weekdays unless changed).
  function inHours(k, d = new Date()) {
    if (k.hours === 'all') return true;
    const day = d.getDay(), hr = d.getHours() + d.getMinutes() / 60;
    if (k.weekdays !== false && (day === 0 || day === 6)) return false;
    return hr >= (k.from ?? 8) && hr < (k.to ?? 18);
  }
  // Pause for a while (big batch #3, 2026-12-01): Pause asks how long. fcPauseUntil holds when
  // searching starts again by itself (0 or missing = until Resume is pressed). The background's
  // one-minute alarm and the Keep searching page both call pauseCheck(), so a missed alarm
  // never leaves it paused for good.
  function pauseEnd(choice, k = {}, now = new Date()) {
    if (choice === 'tomorrow') {
      const d = new Date(now); d.setDate(d.getDate() + 1);
      if (k.weekdays !== false && k.hours !== 'all') while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
      const from = k.hours === 'all' ? 9 : (k.from ?? 9);
      d.setHours(Math.floor(from), Math.round((from % 1) * 60), 0, 0);
      return d.getTime();
    }
    const m = +choice;
    return m > 0 ? now.getTime() + m * 60000 : 0;
  }
  async function pauseFor(choice) {
    const until = pauseEnd(choice, await keep());
    await api.storage.local.set({ fcPause: Date.now(), fcPauseUntil: until, fcPauseAway: choice === 'away' });
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.pauseFor.' + (['tomorrow', 'away'].includes(choice) ? choice : +choice > 0 ? choice + 'm' : 'resume'));
    return until;
  }
  // "Until I step away" (improvement pick 1, 2026-12-22): searching starts 5 minutes after the last
  // mouse move or key (or at once when the computer is locked) and pauses again when you are back.
  // fcPauseAway stays on until Resume is pressed or another pause is picked; fcPause itself says
  // whether it is paused right now, so everything that already waits for a pause waits here too.
  const AWAY_SEC = 300, BACK_SEC = 60;
  const canAway = () => !!(api.idle && api.idle.queryState);
  async function useState(sec) { try { return canAway() ? await api.idle.queryState(sec) : null; } catch (e) { return null; } }
  async function awayCheck(paused) {
    if (paused) {
      const s = await useState(AWAY_SEC);
      if (!s || s === 'active') return false;
      await api.storage.local.remove(['fcPause', 'fcPauseUntil']);
      if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.away.start');
      return true;
    }
    if ((await useState(BACK_SEC)) !== 'active') return false;
    // Resume pressed this very moment: not paused again.
    if (!(await api.storage.local.get('fcPauseAway')).fcPauseAway) return false;
    await api.storage.local.set({ fcPause: Date.now(), fcPauseUntil: 0 });
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.away.back');
    return false;
  }
  async function resume() {
    // The search window hears the change and carries on (the background checks it every minute).
    await api.storage.local.remove(['fcPause', 'fcPauseUntil', 'fcPauseAway']);
  }
  // Adds more time to a timed pause (from now when it already ran out).
  async function pauseMore(min) {
    const s = await api.storage.local.get(['fcPause', 'fcPauseUntil']);
    if (!s.fcPause || !s.fcPauseUntil) return 0;
    const until = Math.max(Date.now(), s.fcPauseUntil) + min * 60000;
    await api.storage.local.set({ fcPauseUntil: until });
    return until;
  }
  async function pauseCheck() {
    const s = await api.storage.local.get(['fcPause', 'fcPauseUntil', 'fcPauseAway']);
    if (s.fcPauseAway) return awayCheck(!!s.fcPause);
    if (s.fcPause && s.fcPauseUntil && Date.now() >= s.fcPauseUntil) {
      await api.storage.local.remove(['fcPause', 'fcPauseUntil']);
      if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.pauseFor.ended');
      return true;
    }
    return false;
  }
  // "until 3:40 PM", "until tomorrow 9:00 AM", "until you press Resume".
  function pauseWords(until, now = new Date()) {
    if (!until) return 'until you press Resume';
    const d = new Date(until), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'until ' + t;
    const tm = new Date(now); tm.setDate(tm.getDate() + 1);
    if (d.toDateString() === tm.toDateString()) return 'until tomorrow ' + t;
    return 'until ' + d.toLocaleDateString([], { weekday: 'long' }) + ' ' + t;
  }
  // The same words from what is stored (st: fcPauseUntil and fcPauseAway).
  const pauseSay = st => st && st.fcPauseAway ? 'until you step away for 5 minutes' : pauseWords(st && st.fcPauseUntil);
  // Skip (Keep searching › Now, 2026-12-02): "not now" for the photo being searched. Its search
  // stops, the line moves on to the next photo, and this photo is left out of the line for an
  // hour (fcSkipLater: id -> until). It is still due, so it comes back after that. Not the same as
  // Stop searching this photo, which is for good.
  const SKIP_LATER_MS = 3600000;
  async function laterIds(now = Date.now()) {
    const g = (await api.storage.local.get('fcSkipLater')).fcSkipLater || {};
    return Object.keys(g).filter(id => g[id] > now);
  }
  async function skipForNow(id) {
    const now = Date.now(), g = (await api.storage.local.get('fcSkipLater')).fcSkipLater || {};
    for (const k of Object.keys(g)) if (!(g[k] > now)) delete g[k];
    g[id] = now + SKIP_LATER_MS;
    await api.storage.local.set({ fcSkipLater: g });
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.skipNow');
    return g[id];
  }
  const PAUSE_CHOICES = [...(canAway() ? [['away', 'Until I step away']] : []), ['15', '15 minutes'], ['60', '1 hour'], ['tomorrow', 'Until tomorrow morning'], ['0', 'Until I press Resume']];

  // 4.30.2 : may PageProof do quiet work by itself (read account details, open pinned tabs)?
  // Only while Keep searching is on, not paused, and inside its hours.
  async function quietOK() {
    const k = await keep();
    const st = await api.storage.local.get('fcPause');
    if (!k.on) return { ok: false, why: 'off' };
    if (st.fcPause) return { ok: false, why: 'paused' };
    if (!inHours(k)) return { ok: false, why: 'hours' };
    // 2026-12-15: the internet is down (Keep searching looks every 30 s, ui/hardware.js ppNetDown).
    const net = (await api.storage.local.get('ppNet')).ppNet;
    // Bug check 2026-12-16: the note is only kept up to date while Keep searching's tab steps. If that
    // tab was closed (or a big search ended) while the internet was down, the note said "down" for good
    // and all quiet work waited. A page that can look itself looks again (at most every 30 s).
    if (net && net.down && (typeof ppNetDown !== 'function' || await ppNetDown().catch(() => true))) return { ok: false, why: 'nonet' };
    return { ok: true };
  }
  // 4.42 (pick): a goal instead of a pace. "Every photo searched once by <date>": the work
  // minutes left (your hours, weekdays) are shared out over the photos still never searched (each
  // takes share searches, as 1 in share searches go to them). Never faster than Faster or this
  // computer's limit, never slower than Gentle. Says if it is on track and, if not, when it would end.
  function workMinutes(k, from, to) {
    let n = 0;
    const d = new Date(from);
    for (let i = 0; i < 800 && d < to; i++) {
      const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const open = k.hours === 'all' ? 0 : (k.from ?? 8), shut = k.hours === 'all' ? 24 : (k.to ?? 18);
      const weekend = k.hours !== 'all' && k.weekdays !== false && (day.getDay() === 0 || day.getDay() === 6);
      if (!weekend) {
        const a = Math.max(+day + open * 3600000, +d), b = Math.min(+day + shut * 3600000, +to);
        if (b > a) n += (b - a) / 60000;
      }
      d.setTime(+day + DAY + 3600000); d.setHours(0, 0, 0, 0);
    }
    return n;
  }
  function goalPlan(k, never, fastest = 'Faster', now = new Date()) {
    if (!k.goal || !/^\d{4}-\d{2}-\d{2}$/.test(k.goal)) return null;
    const share = [2, 3, 4].includes(k.firstShare) ? k.firstShare : 3;
    const end = new Date(k.goal + 'T23:59:00');
    const left = workMinutes(k, now, end);
    const fast = PACE[fastest] || PACE.Faster, slow = PACE.Gentle;
    if (!never) return { done: true, gap: null, never: 0, goal: k.goal };
    const need = never * share;
    const want = left / need;
    const gap = Math.max(fast, Math.min(slow, want));
    const hpd = Math.max(1, k.hours === 'all' ? 24 : (k.to ?? 18) - (k.from ?? 8));
    const days = Math.max(1, Math.round(left / (hpd * 60)));
    let eta = null;
    if (want < fast) {
      // When it would end at the fastest safe pace.
      let mins = need * fast; const d = new Date(now);
      for (let i = 0; i < 2000 && mins > 0; i++) { const next = new Date(+d + DAY); mins -= workMinutes(k, d, next); d.setTime(+next); }
      eta = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');   // the day here, not in UTC (in the evening that was a day late)
    }
    return { done: false, gap, onTrack: want >= fast, never, perDay: Math.ceil(never / days), eta, goal: k.goal, left: Math.round(left) };
  }
  async function setKeep(ch) { const k = { ...(await keep()), ...ch }; await api.storage.local.set({ fcKeep: k }); backupSoon(); return k; }
  // 4.124: the example photos folder for this computer (G:\\… on Windows, Google Drive/… on a Mac).
  const OS_PHOTOS = () => (typeof PP_OS !== 'undefined' ? PP_OS.drivePhotos : 'G:\\Shared drives\\Photos');
  async function drive() { return { label: OS_PHOTOS(), done: false, ...((await api.storage.local.get('fcDrive')).fcDrive || {}) }; }
  async function setDrive(ch) { const d = { ...(await drive()), ...ch }; await api.storage.local.set({ fcDrive: d }); backupSoon(); return d; }

  // ---------------------------------------------------------------- the Drive folder
  // The handle to G:\Shared drives\Photos (or wherever it is) is kept in the same place as the
  // Documents\PageProof handle. Extra folders (outside Photos) are kept as "extra:<client>".
  async function rootHandle() { try { return await RS_DB.get('handles', 'fcRoot'); } catch (e) { return null; } }
  async function extraHandles() {
    const out = [];
    try {
      const keys = await RS_DB.keys('handles');
      for (const k of keys) if (String(k).startsWith('fcExtra:')) { const h = await RS_DB.get('handles', k); if (h) out.push({ client: String(k).slice(8), h }); }
    } catch (e) { /* none */ }
    return out;
  }
  // 'granted', 'prompt' (one click on Allow, usually after the browser restarts), 'none', or
  // 'offline' (allowed, but the folder can't be opened: Drive for desktop isn't running).
  async function driveState(check) {
    const h = await rootHandle();
    if (!h) return 'none';
    let p;
    const t00 = Date.now();
    try { p = await RS_LATE(h.queryPermission({ mode: 'read' }), check ? 20000 : 4000, 'slow'); } catch (e) { return 'none'; }
    if (p === 'slow') { if (check) driveWhy('The browser gave no answer when asked if PageProof may still read the folder "' + h.name + '" (waited 20 s).'); return 'offline'; }
    if (p !== 'granted') { driveOk(false); return 'prompt'; }
    if (check) {
      const t0 = Date.now();
      // Ask Drive for ONE folder you ticked, not for the whole top folder: listing every shared
      // drive can take a minute, which made pages slow (4.3.3) or wrongly "not answering" (4.3.4).
      // A missing folder answers at once (NotFoundError) when Drive is up, so that still counts as up.
      let first = '';
      try { const pk = await picked(); first = pk && pk.length ? String(pk[0]).split('/')[0] : ''; } catch (e) { /* none */ }
      const what = first ? 'the folder "' + first + '"' : 'the list of folders';
      let away = '';
      const probe = first
        ? h.getDirectoryHandle(first).then(() => true, e => e && e.name === 'NotFoundError' ? topsAway(h).then(w => { if (w) away = w; return true; }) : Promise.reject(e))
        : h.entries().next().then(() => true);
      try {
        const ok = await RS_LATE(probe, 45000, false);
        if (!ok) { driveWhy('Asked Drive for ' + what + ' in "' + h.name + '": no answer in 45 s.'); return 'offline'; }
        if (away) { driveWhy(away); return 'offline'; }
      } catch (e) { driveWhy('Asked Drive for ' + what + ' in "' + h.name + '": ' + ((e && e.name) || 'Error') + ': ' + ((e && e.message) || String(e)) + ' (after ' + Math.round((Date.now() - t00) / 1000) + ' s)'); return 'offline'; }
      perf('driveAnswer', Date.now() - t0);
      driveWhy('');
      driveOk(true);
    }
    return 'granted';
  }
  // 2026-12-30 (Ben: 30 folders "can't be found", Drive for desktop was simply off): with Drive closed or
  // signed out the browser says "not found" for every folder, exactly like a renamed one. So when the
  // first ticked folder is not found: does another one open, and does the top folder still list anything?
  // '' = Drive is there (that one folder really is gone), otherwise why it isn't.
  async function topsAway(h) {
    const tops = [...new Set(((await picked()) || []).map(r => String(r).split('/')[0]))];
    for (const t of tops.slice(1)) {
      try { await h.getDirectoryHandle(t); return ''; } catch (e) { if (!e || e.name !== 'NotFoundError') throw e; }
    }
    for await (const k of h.keys()) {
      void k;
      return tops.length > 1 ? 'None of the ' + tops.length + ' folders that hold your clients are in "' + h.name + '" now. Google Drive is still starting, or signed in with another account.' : '';
    }
    return 'The folder "' + h.name + '" is empty now. Google Drive is closed, signed out or still starting.';
  }
  // 2026-12-01 (Ben: "Drive needs one click" stayed in the pop-up while searching ran fine):
  // a page that really read Google Drive says so (fcDriveOk), and the "needs one click" note
  // goes away at once. The pop-up, Health and the background trust this over a stale note.
  // Lost for real ('prompt' here) clears it, so the real warning still shows.
  let okSaid = 0;
  function driveOk(yes) {
    const now = Date.now();
    if (yes && now - okSaid < 45000) return;
    okSaid = yes ? now : 0;
    api.storage.local.get(['fcNeedsAllow', 'fcDriveOk']).then(o => {
      const ch = { fcDriveOk: yes ? now : 0 };
      if (yes && o.fcNeedsAllow) ch.fcNeedsAllow = 0;
      if (!yes && !o.fcDriveOk) return;
      return api.storage.local.set(ch);
    }).catch(() => {});
  }
  // Why the last Drive check failed, in plain words, for the red bar and Copy details for support.
  // Each page also remembers its own reason: another open tab that does reach Drive clears the shared
  // note, and the red bar here then lost its "What happened" line.
  let whyHere = '';
  function driveWhy(why) { whyHere = why || ''; api.storage.local.set({ fcDriveWhy: why ? { why, at: Date.now() } : null }).catch(() => {}); }
  // Pages never wait for Google Drive. They show the last answer at once; a fresh check runs in
  // the background (one at a time) and the page is redrawn if the answer changed.
  // fresh = "Try again": wait for a new answer.
  let driveSeen = null, driveAsk = null;
  function driveAskNow() {
    if (!driveAsk) driveAsk = driveState(true).then(st => {
      const was = driveSeen && driveSeen.st;
      driveSeen = { at: Date.now(), st };
      if (st !== (was || 'granted')) touch('drive');
      // Drive answers again: clear the red "can't reach" notes at once (4.3.8: they stayed up
      // after Allow until Keep searching next looked).
      if (st === 'granted') api.storage.local.get('fcDriveOffline').then(o => { if (o.fcDriveOffline) api.storage.local.set({ fcDriveOffline: 0, fcDriveBack: Date.now(), fcDriveWhy: null }); }).catch(() => {});
      return st;
    }).finally(() => { driveAsk = null; });
    return driveAsk;
  }
  async function driveStateSoft(fresh) {
    if (fresh) return driveAskNow();
    if (!driveSeen || Date.now() - driveSeen.at > 60000) {
      const ask = driveAskNow();
      if (!driveSeen) {
        // First look on this page: wait a moment for a quick answer, else assume it's fine for now.
        const quick = await RS_LATE(ask, 1500, null);
        if (quick) return quick;
        const p = await driveState(false);
        return p === 'granted' ? 'granted' : p;
      }
    }
    return driveSeen.st;
  }
  // 4.95 ("Drive constantly needs to be allowed"): every time the browser asks, and every
  // answer, goes in a short log, so the Reconnect page can say how often it happens and whether
  // "Allow on every visit" stuck. The background adds why it was lost (update, restart, closed).
  async function allowLog(e) {
    try {
      const r = (await api.storage.local.get('fcAllowLog')).fcAllowLog || [];
      await api.storage.local.set({ fcAllowLog: [...r, { at: Date.now(), ...e }].slice(-40) });
    } catch (x) { /* only a log */ }
  }
  // Must be called from a click, on a normal PageProof tab (not the toolbar pop-up: the browser
  // can't show its question there, and a question it couldn't show may count as "No" and stop it
  // offering "Allow on every visit").
  async function allowDrive() {
    driveSeen = null;
    const h = await rootHandle();
    if (h) {
      let got = 'error';
      try { got = await h.requestPermission({ mode: 'read' }); } catch (e) { allowLog({ asked: 1, got }); throw e; }
      allowLog({ asked: 1, got });
      if (got !== 'granted') return false;
    }
    for (const x of await extraHandles()) { try { await x.h.requestPermission({ mode: 'read' }); } catch (e) { /* skip */ } }
    await doorAllow().catch(() => {});
    if (h) driveAskNow().catch(() => {});      // a fresh check clears any red "can't reach" note
    return !!h;
  }
  // PageProof only ever READS the photos. If the Documents › PageProof folder turns out to be inside a
  // photos folder (or to hold one), PageProof forgets it and saves nothing there. Checked only when a
  // folder is picked: asking again and again could get stuck on a slow Google Drive (4.3.2).
  async function docsAwayFromPhotos() {
    try { const d = await RS_DOCS.handle(); if (d && await RS_DOCS.touchesPhotos(d)) await RS_DB.del('handles', 'docs'); } catch (e) { /* can't tell */ }
  }
  async function pickRoot() {
    const h = await window.showDirectoryPicker({ id: 'pageproof-photos', mode: 'read' });
    await RS_DB.put('handles', 'fcRoot', h);
    await docsAwayFromPhotos();
    return h;
  }
  async function pickExtra(client) {
    const h = await window.showDirectoryPicker({ id: 'pageproof-extra', mode: 'read' });
    const name = tidyClient(client || h.name);
    await RS_DB.put('handles', 'fcExtra:' + name, h);
    await docsAwayFromPhotos();
    return { name, h };
  }
  // 2026-12-02: after a reinstall the browser has no saved top folder, so "is it the same one?"
  // can't be told by its handle. Instead: if the newly picked folder holds the folders your
  // ticks start with (most of them), it is the same top folder and the ticks are kept.
  async function keepsPicks(h) {
    const p = (await picked()) || [];
    if (!h || !p.length) return false;
    const tops = [...new Set(p.map(r => String(r).split('/')[0]).filter(Boolean))].slice(0, 6);
    let hit = 0;
    for (const t of tops) if (await RS_LATE(h.getDirectoryHandle(t).then(() => true, () => false), 8000, false)) hit++;
    return hit > 0 && hit * 2 >= tops.length;
  }
  const tidyClient = s => String(s || '').replace(/[\\/|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Client';

  // Bug and speed check (2026-12-01): every Google Drive question has a time limit. A question
  // Drive never answers (Drive for desktop stuck, the PC waking from sleep) used to wait forever:
  // Keep searching froze on "Reading every folder…" or on one photo until the tab was closed,
  // and preview pictures stopped loading. Now it gives up, says Drive did not answer, and carries on.
  function driveLate(p, ms, what) {
    let t;
    ms = dms(ms);
    const out = Promise.race([Promise.resolve(p), new Promise((res, rej) => { t = setTimeout(() => { const e = new Error('Google Drive did not answer in ' + Math.round(ms / 1000) + ' seconds (' + what + ')'); e.name = 'TimeoutError'; rej(e); }, ms); })]);
    return out.finally(() => clearTimeout(t));
  }
  // (The checks shorten these with PP_DRIVE_MS so they don't wait minutes.)
  const dms = ms => globalThis.PP_DRIVE_MS || ms;
  const DRIVE_FILE_MS = 45000, DRIVE_DIR_MS = 30000, DRIVE_LIST_MS = 120000;
  // Walk a path like "Sample Client/Registered images/2026/Q4/x.jpg" down from its top folder.
  // 2026-12-24 (Ben: "It is definitely in Drive"): the browser can't open an address over about 260
  // letters. A short drive letter (S: = H:\Shared drives, made by PageProof-short-drive.cmd) is a
  // second, shorter way in. It is only used when the normal way says "not found", so without the
  // letter everything works as before. Each letter is kept as { h, pre }: pre = the folder it stands
  // for ('' = the top). There can be more than one: S: for all shared drives, R: for one of them, which
  // saves its name too. The one that starts deepest gives the shortest address, so it goes first.
  async function doors() {
    try { const d = await RS_DB.get('handles', 'fcDoor'); return ((d && d.list) || (d && d.h ? [d] : [])).filter(x => x && x.h).sort((a, b) => b.pre.length - a.pre.length); } catch (e) { return []; }
  }
  const doorOK = async d => (await RS_LATE(d.h.queryPermission({ mode: 'read' }).catch(() => ''), 4000, '')) === 'granted';
  // 'none', 'prompt' (one click on Allow), 'missing' (a letter isn't there now) or 'granted'.
  async function doorState() {
    const all = await doors(); if (!all.length) return 'none';
    for (const d of all) if (!(await doorOK(d))) return 'prompt';
    for (const d of all) if (!(await RS_LATE(d.h.keys().next().then(() => true, () => false), 10000, false))) return 'missing';
    return 'granted';
  }
  // Runs read(folder) through each letter that leads to this folder, until one works. Null when none does.
  async function viaDoor(parts, read) {
    for (const d of await doors()) {
      const pre = d.pre ? d.pre.split('/') : [];
      if (pre.some((x, i) => parts[i] !== x) || !(await doorOK(d))) continue;
      try { let dir = d.h; for (const x of parts.slice(pre.length)) dir = await dir.getDirectoryHandle(x); return await read(dir); } catch (e) { /* the next letter */ }
    }
    return null;
  }
  // A folder that can be listed (its first name is asked for, because a too long folder opens but doesn't list).
  const doorDir = parts => viaDoor(parts, async dir => { await dir.keys().next(); return dir; });
  // The photo through the short letter, or null.
  async function doorFile(rel) {
    const parts = String(rel).split('/'), name = parts.pop();
    return viaDoor(parts, async dir => (await dir.getFileHandle(name)).getFile());
  }
  // For the support details: when it was connected, how many skipped photos went back, how often a photo was read through it.
  let DOOR_LINE = Promise.resolve();
  function doorNote(fn) { return DOOR_LINE = DOOR_LINE.then(async () => { const d = (await meta.get('doorUse')) || { at: 0, back: 0, reads: 0, last: 0 }; fn(d); await meta.set('doorUse', d); }).catch(() => {}); }
  async function doorUse() { await DOOR_LINE; return (await meta.get('doorUse')) || null; }
  const tooLong = async () => (await skipped()).filter(x => x[3] === 'blocked').map(x => x[0]);
  // Allowed after a restart: photos skipped while the letter could not be used go back to the line.
  async function doorAllow() {
    let ok = true, back = false; const all = await doors();
    for (const d of all) { if (await doorOK(d)) continue; if ((await d.h.requestPermission({ mode: 'read' })) === 'granted') back = true; else ok = false; }
    if (back) await retrySkipped(await tooLong());
    return ok && !!all.length;
  }
  // Pick the short drive. It must hold the same folders as the photos folder (or as one folder in it).
  async function pickDoor() {
    const h = await window.showDirectoryPicker({ id: 'pageproof-door', mode: 'read' });
    const root = await rootHandle();
    if (root && await RS_LATE(root.isSameEntry(h).catch(() => false), 4000, false)) return { error: 'same' };
    let pre = (await keepsPicks(h)) ? '' : null;
    // Or one top folder (a shared drive): most of its first folders must be in the picked one too.
    if (pre === null && root) for (const t of new Set(((await picked()) || []).map(r => String(r).split('/')[0]))) {
      const names = await RS_LATE((async () => { const out = []; for await (const [n, x] of (await root.getDirectoryHandle(t)).entries()) { if (x.kind === 'directory') out.push(n); if (out.length >= 5) break; } return out; })().catch(() => []), 15000, []);
      let hit = 0;
      for (const n of names) if (await RS_LATE(h.getDirectoryHandle(n).then(() => true, () => false), 8000, false)) hit++;
      if (hit && hit * 2 > names.length) { pre = t; break; }
    }
    if (pre === null) return { error: 'other' };
    await RS_DB.put('handles', 'fcDoor', { list: [...(await doors()).filter(d => d.pre !== pre), { h, pre }] });
    await docsAwayFromPhotos();
    const n = await retrySkipped((await skipped()).filter(x => x[3] === 'blocked' || x[3] === 'gone').map(x => x[0]));
    await doorNote(d => { Object.assign(d, { at: Date.now(), back: n, reads: 0, last: 0 }); });
    return { ok: true, n };
  }
  async function dropDoor() { await RS_DB.del('handles', 'fcDoor'); touch('skipped'); }
  function fileFor(photo) { return driveLate(fileFor1(photo), DRIVE_FILE_MS, 'opening a photo'); }
  async function fileFor1(photo) {
    const parts = photo.rel.split('/');
    let dir;
    if (photo.extra) { const x = (await extraHandles()).find(e => e.client === photo.client); dir = x && x.h; parts.shift(); }
    else dir = await rootHandle();
    if (!dir) throw new Error('The photos folder is not connected');
    try {
      for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
      return await (await dir.getFileHandle(parts[parts.length - 1])).getFile();
    } catch (e) {
      const f = e && e.name === 'NotFoundError' && !photo.extra ? await doorFile(photo.rel) : null;
      if (f) { doorNote(d => { d.reads++; d.last = Date.now(); }); return f; }
      throw e;
    }
  }

  // ---------------------------------------------------------------- folder names
  const IMAGE = /\.(jpe?g|png|webp|gif|bmp|avif|tiff?|heic|heif)$/i;
  const SHEET = /\.(xlsx|xlsm|xls|csv|ods|pdf|docx?)$/i;
  // 2026-12-03: what kind of file a non-photo is, for the folder counts. Spreadsheets (registration
  // lists), shortcuts and Windows/Drive housekeeping files are not counted.
  const RAW = /\.(cr2|cr3|crw|nef|nrw|arw|srf|sr2|dng|orf|rw2|raf|pef|srw|3fr|iiq|erf|kdc|mrw|x3f)$/i;
  const VIDEO = /\.(mp4|mov|m4v|avi|mkv|wmv|mts|m2ts|webm|3gp|mpg|mpeg)$/i;
  function otherKind(name) {
    if (/^(desktop\.ini|thumbs\.db|icon\r?)$/i.test(name) || /\.(xlsx|xlsm|xls|csv|ods|ini|lnk|url|tmp|db|gdoc|gsheet|gslides|gform|gdraw|gmap|gsite|txt)$/i.test(name)) return '';
    if (RAW.test(name)) return 'raw';
    if (VIDEO.test(name)) return 'video';
    const m = /\.([a-z0-9]{1,6})$/i.exec(name);
    return m ? m[1].toLowerCase() : 'no type';
  }
  const yearOf = s => { const m = /(?:^|[^\d])((?:19|20)\d{2})(?:[^\d]|$)/.exec(s); return m ? +m[1] : 0; };
  const quarterOf = s => { const m = /(?:^|[^a-z0-9])q([1-4])(?:[^a-z0-9]|$)/i.exec(s) || /(?:^|\s)([1-4])(?:st|nd|rd|th)\s+quarter/i.exec(s); return m ? +m[1] : 0; };
  // "6.18.22", "11.18.26_Farrington", "2024-05-03", "May 3": a day, as a sortable number (month*40+day).
  function dayOf(s) {
    // 4.104: 11302026_Name.jpg (month-day-year run together at the start) and 20261130_Name.jpg.
    let m = /^(\d{2})(\d{2})(\d{4})(?!\d)/.exec(s);
    if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return +m[1] * 40 + +m[2];
    m = /^(?:19|20)\d{2}(\d{2})(\d{2})(?!\d)/.exec(s);
    if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) return +m[1] * 40 + +m[2];
    m = /(?:^|[^\d])(\d{1,2})[.\-_](\d{1,2})[.\-_](\d{2}|\d{4})(?:[^\d]|$)/.exec(s);
    if (m && +m[1] <= 12 && +m[2] <= 31) return +m[1] * 40 + +m[2];
    m = /((?:19|20)\d{2})[.\-_](\d{1,2})[.\-_](\d{1,2})/.exec(s);
    if (m && +m[2] <= 12) return +m[2] * 40 + +m[3];
    m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(s);
    if (m) return ('janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1].toLowerCase()) / 3 + 1) * 40 + +m[2];
    return 0;
  }
  // Copyright Office numbers. "VA0001234567" or "VA 1-234-567" = registered (the registration number).
  // "1-12345678901" = the application (case) number.
  function regIn(s) {
    const out = {};
    const va = /(?:^|[^a-z])VA([\s\-_.]*u)?[\s\-_.]*((?:\d[\s\-]?){6,10})(?!\d)/i.exec(s);
    if (va) {
      const d = va[2].replace(/\D/g, '').replace(/^0+/, '');
      if (d.length >= 6) out.va = (va[1] ? 'VAu ' : 'VA ') + (d.length > 6 ? d.slice(0, d.length - 6) + '-' : '') + d.slice(-6, -3) + '-' + d.slice(-3);
    }
    const app = /(?:^|[^\d])(1-\d{9,12})(?:[^\d]|$)/.exec(s);
    if (app) out.app = app[1];
    // 2026-12-01: the registration date, written after "reg" ("... 1-9708272378 - 69 pics- reg 11.3.20").
    // Only a date right after the word counts: "2nd quarter reg - 3.28.20-7.9.20" is the shoot
    // dates, not the registration, so a dash between them (or a date range) is not taken.
    const rd = regDateIn(s);
    if (rd) out.date = rd;
    return out.va || out.app || out.date ? out : null;
  }
  const iso = (y, mo, d) => y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  function dateOk(mo, d, y) { y = String(y).length === 2 ? 2000 + +y : +y; const dt = new Date(y, mo - 1, d); return mo >= 1 && mo <= 12 && dt.getMonth() === mo - 1 && y >= 1990 && dt <= new Date(Date.now() + 864e5) ? iso(y, +mo, +d) : ''; }
  // 2026-12-02 (Ben: the registration date is usually at the end of the folder name, after
  // "reg"): many more ways of writing it are read. The word: reg, reg., Reg, REG, reg'd, regd,
  // registered, registration, reg date, registered on, reg eff date. Then (after a space, a colon,
  // an underscore or a dash with no spaces) the date: 11.3.20, 11/03/2020, 11-3-20, 110320,
  // 11032020, 2020-11-03, Nov 3 2020, November 3, 2020, 3 Nov 2020. Still never taken: a date range
  // ("reg - 3.28.20-7.9.20" are the shoot dates) or a date after a spaced dash ("reg - 3.28.20").
  // When a name has several, the last one counts.
  const MONTHS = 'janfebmaraprmayjunjulaugsepoctnovdec';
  const monIx = w => { const i = MONTHS.indexOf(String(w).slice(0, 3).toLowerCase()); return i >= 0 && i % 3 === 0 ? i / 3 + 1 : 0; };
  const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
  // A second date straight after this one = a range (shoot dates), not a registration.
  const RANGE = /^(?:[./-]?\d|\s*(?:-|–|to|thru|through|until|till)\s*(?:\d{1,2}[./-]\d{1,2}[./-]\d{2}|\d{6}(?!\d)|\d{8}(?!\d)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)))/i;
  const DATE_AT = [
    [/^(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})/, m => [+m[1], +m[3], m[4]]],
    [/^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})/, m => [+m[1], +m[2], m[3]]],
    [/^((?:19|20)\d{2})[./-](\d{1,2})[./-](\d{1,2})/, m => [+m[2], +m[3], m[1]]],
    [/^(\d{2})(\d{2})(\d{4})(?!\d)/, m => [+m[1], +m[2], m[3]]],
    [/^(\d{2})(\d{2})(\d{2})(?!\d)/, m => [+m[1], +m[2], m[3]]],
    [new RegExp('^' + MON + '[\\s_-]*(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,[\\s_]*|[\\s_-]+)((?:19|20)\\d{2}|\\d{2})(?!\\d)', 'i'), m => [monIx(m[1]), +m[2], m[3]]],
    [new RegExp('^(\\d{1,2})(?:st|nd|rd|th)?[\\s_-]*' + MON + '(?:,[\\s_]*|[\\s_-]+)((?:19|20)\\d{2}|\\d{2})(?!\\d)', 'i'), m => [monIx(m[2]), +m[1], m[3]]],
  ];
  function dateAt(rest) {
    for (const [re, get] of DATE_AT) {
      const m = re.exec(rest);
      if (!m) continue;
      if (RANGE.test(rest.slice(m[0].length))) return '';
      const [mo, d, y] = get(m);
      return dateOk(mo, d, y);
    }
    return '';
  }
  // 2026-12-03 (Ben: "reg by Neil on 2.3.15"; hard to guess every wording): up to 4 plain words may
  // sit between the word and the date ("reg by Neil on 2.3.15", "registered w/ CO on 2.3.15",
  // "reg'd by Neil, 2.3.15", "reg by Neil (2.3.15)"). Words only: a number, a spaced dash or a date
  // range stops the look, so "reg - 3.28.20-7.9.20" and "reg 1-9708272378" still give no date.
  // "filed", "submitted", "EDR" and "effective date" count like "reg" (the effective date of
  // registration is the day the application was filed).
  const REG_WORD = /(?:^|[^a-z])(?:reg(?:istered|istration|'d|d)?(?![a-z])\.?|filed|submitted|edr|eff(?:ective|\.)?(?:[\s_]+date|[\s_]+dt)|copyright(?:ed)?)(?:[\s_]+(?:date|dt|on|eff(?:ective)?(?:[\s_]+date)?))?[\s_]*:?[\s_]*/ig;
  // Words that mean the name is about something else (the photos, the quarter), not the date.
  const NOT_FILLER = /^(?:images?|photos?|pics?|pictures?|folders?|quarters?|shoots?|range|from|thru|through|until|till|to|and)$/i;
  function regDateFind(s) {
    s = String(s || '');
    let m, last = null;
    REG_WORD.lastIndex = 0;
    while ((m = REG_WORD.exec(s))) {
      const at = m.index + (/^[^a-z]/i.test(m[0]) ? 1 : 0);
      let pos = REG_WORD.lastIndex, rest = s.slice(pos);
      // "reg-11.3.20" (dash, no spaces) counts; "reg - 11.3.20" does not.
      if (/^-[\dA-Za-z]/.test(rest) && !/\s$/.test(m[0])) { rest = rest.slice(1); pos++; }
      for (let words = 0; words <= 4; words++) {
        const br = /^[(\[]\s*/.exec(rest);
        const r0 = br ? rest.slice(br[0].length) : rest;
        const d = dateAt(r0);
        if (d) { const dm = DATE_AT.map(([re]) => re.exec(r0)).find(Boolean); last = { date: d, start: at, end: pos + (br ? br[0].length : 0) + (dm ? dm[0].length : 0) }; break; }
        const w = /^([A-Za-z][A-Za-z'&/.]*)[\s_]*,?[\s_]*:?[\s_]*/.exec(rest);
        if (!w || NOT_FILLER.test(w[1].replace(/[.']+$/, '')) || /^-/.test(rest)) break;
        if (/^-\s/.test(rest.slice(w[0].length))) break;
        rest = rest.slice(w[0].length); pos += w[0].length;
      }
    }
    return last;
  }
  function regDateIn(s, loose) {
    s = String(s || '');
    const f = regDateFind(s);
    if (f || !loose) return f ? f.date : '';
    // Typed in by hand: any one date counts ("1-12345678901 11.3.20").
    const m = /(?:^|[^\d])(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?![\d./-])/.exec(s);
    return m ? dateOk(+m[1], +m[2], m[3]) : '';
  }
  // The name with the registration date taken out, so the publish date is never read from it
  // ("VA 1-951-553 reg by Neil on 2.3.15" has no publish date).
  function withoutRegDate(s) {
    s = String(s || '');
    const f = regDateFind(s);
    return f ? s.slice(0, f.start) + ' '.repeat(f.end - f.start) + s.slice(f.end) : s;
  }
  // 2026-12-03 (fallback): a name with a VA or 1-… number, a date range (the photos' dates) and
  // exactly one other date after the range starts: that date is probably the registration date,
  // but nothing says so. It is only offered ("Maybe registered …"), and counts once confirmed.
  function regDateMaybe(s) {
    s = String(s || '');
    if (regDateFind(s)) return '';
    const r = regIn(s);
    if (!r || !(r.va || r.app)) return '';
    const cut = s.replace(/(?:^|[^a-z])VA[\s\-_.]*u?[\s\-_.]*(?:\d[\s\-]?){6,10}/ig, ' ').replace(/(?:^|[^\d])1-\d{9,12}(?!\d)/g, ' ');
    let range = null; const singles = [];
    for (let i = 0; i < cut.length; i++) {
      if (!/\d/.test(cut[i]) || (i && /[\d.\/]/.test(cut[i - 1])) || (i > 1 && cut[i - 1] === '-' && /\d/.test(cut[i - 2]))) continue;
      const rest = cut.slice(i);
      const hit = DATE_AT.slice(0, 5).map(([re, get]) => [re.exec(rest), get]).find(([x]) => x);
      if (!hit) continue;
      const dm = hit[0];
      const after = rest.slice(dm[0].length), before = cut.slice(0, i);
      const d = dateAt(rest);
      if (!d && RANGE.test(after)) { if (!range) { const [mo, dd, y] = hit[1](dm); range = dateOk(mo, dd, y) || '0'; } }
      else if (d && /(?:\d[./-]\d{1,2}[./-]\d{2,4}|\d{6,8})\s*(?:-|–|to|thru|through|until|till)\s*$/i.test(before)) { /* the end of the range */ }
      else if (d) singles.push({ d, i });
      i += dm[0].length - 1;
    }
    if (!range || singles.length !== 1) return '';
    // The one other date must come after the range's first day.
    return singles[0].d > range ? singles[0].d : '';
  }
  // 2026-12-02: the number and the date are also read straight from the names of the photo's
  // folder and every folder above it (the photo's address already holds those names), so no extra
  // Google Drive reads are needed and a folder that was never read (the hourly look only opens the
  // newest quarters) still counts. What was read or typed in for a folder comes first.
  const NAME_REG = new Map();
  function regOfName(name) {
    if (!NAME_REG.has(name)) { if (NAME_REG.size > 5000) NAME_REG.clear(); NAME_REG.set(name, regIn(name)); }
    return NAME_REG.get(name);
  }
  function regsAlong(folder, regs) {
    let rel = String(folder || '');
    const found = {};
    while (rel) {
      const r = (regs && regs[rel]) || null;
      const n = regOfName(rel.slice(rel.lastIndexOf('/') + 1));
      for (const [x, from] of [[r, r && r.from], [n, 'Folder name: ' + rel.slice(rel.lastIndexOf('/') + 1)]]) {
        if (!x) continue;
        if (x.va && !found.va) { found.va = x.va; found.vaFrom = from || 'Folder name'; if (!found.numFolder) found.numFolder = rel; }
        if (x.app && !found.app) { found.app = x.app; found.appFrom = from || 'Folder name'; if (!found.numFolder) found.numFolder = rel; }
        if (x.date && !found.date) { found.date = x.date; found.dateFrom = (x === r && r.dateFrom) || from || 'Folder name'; found.dateFolder = rel; }
      }
      if (!found.maybe && !(r && r.date)) { const mb = regDateMaybe(rel.slice(rel.lastIndexOf('/') + 1)); if (mb) { found.maybe = mb; found.maybeFolder = rel; found.maybeFrom = 'Folder name: ' + rel.slice(rel.lastIndexOf('/') + 1); } }
      if (found.va && found.app && found.date) break;
      rel = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    }
    if (found.date) { delete found.maybe; delete found.maybeFolder; delete found.maybeFrom; }
    return found.va || found.app || found.date ? found : null;
  }

  // ---------------------------------------------------------------- scanning the folders
  // Client folders are the folders straight inside Photos. Inside each, only "Registered images"
  // is searched (if a client has no such folder, the whole client folder is used).
  // Each photo gets: client, year, quarter, day, and a "newness" number for newest-first.
  const SCAN = { busy: false, since: 0 };
  // client_info.txt (client_id=…) names the client for a folder and everything inside it.
  // client_info_ignore.txt (ignore_client=true) means: don't search this folder or anything inside it.
  // The same files your other monitoring platform reads.
  const INFO = 'client_info.txt', IGNORE = 'client_info_ignore.txt';
  function parseInfo(text) {
    const o = {};
    for (const line of String(text || '').slice(0, 20000).split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_]+)\s*[=:]\s*(.*?)\s*$/);
      if (m) o[m[1].toLowerCase()] = m[2];
    }
    return o;
  }
  // 2026-12-10: some teams' client_info.txt holds the client's NUMBER (client_id=5555), not a
  // name. A number never names a client (the list showed only numbers): the folder's own name
  // does, and the number stays only as the ID. client_id with any letter in it still names it.
  const idOnly = s => !!s && !/\p{L}/u.test(String(s));
  const infoName = (info, folderName) => (info && info.id && !idOnly(info.id) ? info.id : folderName);
  async function readInfo(dir, names) {
    const out = {};
    const read = async n => { try { return parseInfo(await driveLate((async () => (await (await dir.getFileHandle(n)).getFile()).text())(), DRIVE_DIR_MS, 'reading ' + n)); } catch (e) { return null; } };
    const has = n => (names ? names.find(x => x.toLowerCase() === n) : n);
    const ign = has(IGNORE), inf = has(INFO);
    if (ign) { const o = await read(ign); if (o !== null && !/^(false|no|0)$/i.test(o.ignore_client || '')) { out.ignore = true; out.ignoreId = o.client_id || ''; } }
    if (inf) { const o = await read(inf); if (o && o.client_id) out.id = tidyClient(o.client_id); }
    return out;
  }
  function listDirs(dir) {
    return driveLate((async () => {
      const out = [];
      for await (const [name, h] of dir.entries()) if (h.kind === 'directory' && !/^[.$~]/.test(name) && !/^pageproof (team|backup)$/i.test(name)) out.push([name, h]);   // PageProof's own team/backup folders are never photos
      return out.sort((a, b) => a[0].localeCompare(b[0]));
    })(), DRIVE_LIST_MS, 'listing a folder');
  }
  // 2026-12-23: a ticked folder Drive opens but will not list (usually Drive for desktop still
  // starting up) is asked twice, then the whole read waits for next time ("DriveError"). It is never
  // skipped: without its list PageProof can't tell if it has a Registered images folder, and its
  // photos would be saved under other addresses.
  function driveError(e) {
    const x = new Error('Google Drive could not list a folder (' + ((e && e.name) || 'Error') + ': ' + ((e && e.message) || e) + ')');
    x.name = 'DriveError';
    return x;
  }
  async function listDirsTwice(dir) {
    try { return await listDirs(dir); } catch (e) { await new Promise(r => setTimeout(r, 1500)); }
    try { return await listDirs(dir); } catch (e) { throw driveError(e); }
  }
  // A folder inside the top folder, by its path ("Group G-H/Sample Client").
  function dirAt(rel) {
    return driveLate((async () => {
      let d = await rootHandle();
      if (!d) throw new Error('The photos folder is not connected');
      for (const p of String(rel || '').split('/').filter(Boolean)) d = await d.getDirectoryHandle(p);
      return d;
    })(), DRIVE_DIR_MS, 'opening a folder');
  }
  // The folders inside one folder, for the folder tree in setup. [{ name, rel }]
  // Quick: names only. folderInfo() reads the client_info files of one folder (slower on Drive).
  async function subfolders(rel) {
    const d = await dirAt(rel);
    return (await listDirs(d)).map(([name]) => ({ name, rel: (rel ? rel + '/' : '') + name }));
  }
  async function folderInfo(rel) {
    // Asks for the two file names directly, so a folder full of photos is never listed.
    return readInfo(await dirAt(rel));
  }
  // The folders you ticked (paths inside the top folder). null = never picked (older setups:
  // every folder directly inside the top folder is a client).
  async function picked() { const p = await meta.get('picked'); return Array.isArray(p) ? p : null; }
  // 4.47.3: folders you UNticked inside a ticked folder (for example a "No longer monitoring"
  // folder you don't want searched). They are left out with everything inside them.
  async function unpicked() { const p = await meta.get('unpicked'); return Array.isArray(p) ? p : []; }
  const tidyRels = list => [...new Set((list || []).map(r => String(r).replace(/^\/+|\/+$/g, '')).filter(Boolean))].sort();
  // 4.47.5: folders with client_info_ignore.txt that you ticked anyway (inside a ticked folder).
  // 4.51.1: folders a person set aside by name. Inside a ticked folder they are skipped (shown as
  // Skipped in setup), unless ticked there by hand. "No longer monitoring" is NOT set aside: the team searches it in ticked clients.
  const SET_ASIDE = /\b(not to use|do not use|don'?t use|recycled?|recycle bin|should not have been)\b/i;
  async function forced() { const p = await meta.get('forced'); return Array.isArray(p) ? p : []; }
  // The client's own folder for a ticked folder: a ticked year or "Registered images" folder belongs
  // to the client folder above it. 2026-12-29 (Ben): any folder inside the client's own folder can be
  // switched on by hand (forced), also next to a Registered images folder.
  function clientDir(rel) {
    const ps = rel.split('/');
    if (ps.length > 1 && YEAR_ONLY.test(ps[ps.length - 1])) ps.pop();
    if (ps.length > 1 && /^registered/i.test(ps[ps.length - 1])) ps.pop();
    return ps.join('/');
  }
  async function setPicked(list, unlist, forceList) {
    // A folder inside another ticked folder is already included.
    const clean = tidyRels(list);
    const keep = clean.filter(r => !clean.some(o => o !== r && r.startsWith(o + '/')));
    await meta.set('picked', keep);
    if (unlist) {
      // Only unticks that sit inside a ticked client (and not inside another untick) matter.
      const un = tidyRels(unlist).filter(r => keep.some(o => r.startsWith(clientDir(o) + '/')));
      await meta.set('unpicked', un.filter(r => !un.some(o => o !== r && r.startsWith(o + '/') && !tidyRels(forceList).some(f => f.startsWith(o + '/') && r.startsWith(f + '/')))));
    }
    if (forceList) await meta.set('forced', tidyRels(forceList).filter(r => keep.some(o => r.startsWith(clientDir(o) + '/'))));
    queueDirty(); backupSoon();
    return keep;
  }
  // Is this ticked folder the one this client is read from: its own folder, or one of its years?
  const pickOf = (c, p) => !c.extra && !!c.rel && (p === c.rel || c.rel.startsWith(p + '/') || (p.startsWith(c.rel + '/') && YEAR_ONLY.test(p.slice(c.rel.length + 1))));
  // The ticked folders whose client is ★ priority, for the stars on the folder pages.
  async function starPicks() {
    const pk = (await picked()) || [];
    return new Set((await DB.all('clients')).filter(c => c.priority).map(c => pk.find(p => pickOf(c, p))).filter(Boolean));
  }
  // Did you change this client's ★ on a folder page? true / false = you did, undefined = leave it
  // as it is. was = the stars the page opened with, now = the stars on it, ticked = the ticked folders.
  function starChange(c, was, now, ticked) {
    const has = [...now].some(p => pickOf(c, p)), had = [...was].some(p => ticked.has(p) && pickOf(c, p));
    return has === had ? undefined : has;
  }
  // Add one folder with the folder window. Inside the top folder: its path is ticked. Anywhere
  // else: it is added as its own folder (asks for a client name).
  async function pickInside() {
    const root = await rootHandle();
    const h = await window.showDirectoryPicker({ id: 'pageproof-add', mode: 'read' });
    const path = root ? await root.resolve(h).catch(() => null) : null;
    return { h, rel: path ? path.join('/') : null };
  }
  // Every client folder, with its Registered images folder. Quick: no photos read.
  // A ticked folder called "Registered images" belongs to the folder above it.
  async function clientFolders() {
    const root = await rootHandle();
    const out = [];
    if (root) {
      const picks = await picked();
      const list = [];
      // Only ticked folders. (Nothing ticked = nothing read: never the whole drive.)
      // 4.39: a ticked folder that Drive says is not there any more (renamed, moved or deleted) is
      // written down, so Home and Clients can say so instead of the client quietly going quiet.
      const missing = [], unpick = await unpicked(), force = await forced();
      // 2026-12-30: "not found" alone proves nothing (Drive for desktop off says it for every folder), so
      // a folder only counts as missing when the folder above it opens and doesn't list it.
      const shut = [];
      for (const rel of picks || []) { try { list.push([rel, await dirAt(rel)]); } catch (e) { shut.push([rel, !!e && e.name === 'NotFoundError']); } }
      if (shut.length && !list.length && (await driveState(true)) !== 'granted') throw driveError(new Error('none of the ticked folders open'));
      const lists = new Map();
      for (const [rel, nf] of shut) if (nf && await pickGone(root, rel, lists, list.length > 0)) missing.push(rel);
      const unsure = shut.map(([rel]) => rel).filter(rel => !missing.includes(rel));
      const was = (await meta.get('missingPicks')) || [];
      const now = missing.map(rel => was.find(m => m.rel === rel && m.sure) || { rel, since: new Date().toISOString(), sure: 1 });
      if (JSON.stringify(now) !== JSON.stringify(was)) await meta.set('missingPicks', now);
      // 4.97: a ticked YEAR folder ("…/Client/2025") belongs to the client folder above it, like a
      // ticked "Registered images" folder. Some clients keep their years straight inside their own
      // folder (no Registered images folder), and ticking just those years used to list each year
      // as its own client called "2025", "2026". Now every ticked year of one client folder is read
      // as ONE client, named by that folder (or its client_info.txt). Only folder names are used.
      const groups = new Map();
      for (const [rel, h] of list) {
        const parts = rel.split('/');
        if (parts.length > 1 && YEAR_ONLY.test(parts[parts.length - 1])) {
          const up = parts.slice(0, -1).join('/');
          if (!groups.has(up)) groups.set(up, []);
          groups.get(up).push([rel, h]);
        }
      }
      for (const [up, yrs] of groups) {
        let uh = null;
        try { uh = await dirAt(up); } catch (e) { /* the client folder could not be opened: the years stay as they were */ }
        if (!uh) { groups.delete(up); continue; }
        // Years inside "Registered images" belong to the client folder above that.
        const ups = up.split('/'), inReg = ups.length > 1 && /^registered/i.test(ups[ups.length - 1]);
        let info = await readInfo(uh);
        if (inReg) { try { info = { ...(await readInfo(await dirAt(ups.slice(0, -1).join('/')))), ...info }; } catch (e) { /* only the Registered images folder's own client_info.txt */ } }
        const name = infoName(info, ups[ups.length - (inReg ? 2 : 1)]);
        out.push({ numWas: idOnly(info.id) ? info.id : '', name: tidyClient(name), folder: inReg ? ups.slice(0, -1).join('/') : up, base: uh, baseName: inReg ? ups[ups.length - 1] : '', rel: up, pick: yrs[0][0],
          roots: yrs.map(([rel, h]) => ({ base: h, rel, year: yearOf(rel.split('/').pop()) })), years: yrs.map(([rel]) => rel.split('/').pop()), was: yrs.map(([rel]) => tidyClient(rel.split('/').pop())) });
      }
      const grouped = new Set([...groups.values()].flat().map(([rel]) => rel));
      for (const [rel, h] of list) {
        if (grouped.has(rel)) continue;
        const parts = rel.split('/');
        let base = null, baseName = '', name = parts[parts.length - 1], folderRel = rel;
        if (/^registered/i.test(name) && parts.length > 1) { base = h; name = parts[parts.length - 2]; folderRel = parts.slice(0, -1).join('/'); }
        else for (const [n2, h2] of await listDirsTwice(h)) if (/^registered/i.test(n2)) { base = h2; baseName = n2; break; }
        const info = { ...(await readInfo(h)), ...(base && base !== h ? await readInfo(base) : {}) };
        name = infoName(info, name);
        // 4.97: no Registered images folder, so the whole client folder is read. Its "Case Evidence"
        // folder (your own captures of the copies) is left out, so they are never searched as photos.
        const noReg = !base;
        out.push({ name: tidyClient(name), folder: folderRel, base: base || h, baseName: base === h ? '' : baseName, rel: rel + (baseName && base !== h ? '/' + baseName : ''), pick: rel, noReg, numWas: idOnly(info.id) ? info.id : '' });
      }
      // What was switched off and on by hand inside each client's own folder. "also" = switched on, but
      // outside the folder that is read for this client (next to Registered images, 2026-12-29).
      const first = new Set();
      for (const c of out) {
        const mine = r => r.startsWith(c.folder + '/'), tops = c.roots ? c.roots.map(x => x.rel) : [c.rel];
        const under = (r, o) => r === o || r.startsWith(o + '/');
        c.skip = unpick.filter(mine); c.force = force.filter(mine);
        // Not a folder that is ticked as a client of its own, and only once for each client folder.
        c.also = first.has(c.folder) ? [] : c.force.filter(r => !tops.some(o => under(r, o) || under(o, r)) && !(picks || []).some(o => clientDir(o) !== c.folder && under(r, o)));
        first.add(c.folder);
        // One of its ticked years did not open just now: its photos are unread, not gone (see scan).
        c.half = unsure.some(r => clientDir(r) === c.folder);
      }
      // Two ticked folders with the same name: add the folder above to tell them apart.
      const count = {};
      for (const c of out) count[c.name] = (count[c.name] || 0) + 1;
      for (const c of out) if (count[c.name] > 1) { const up = c.folder.split('/').slice(-2, -1)[0]; if (up) c.name = tidyClient(up + ' › ' + c.name); }
      // 2026-12-10: a client saved under its number by older versions joins its named client.
      for (const c of out) { if (c.numWas) c.was = [...(c.was || []), c.numWas]; delete c.numWas; }
    }
    for (const x of await extraHandles()) out.push({ name: x.client, folder: x.h.name, base: x.h, baseName: '', rel: x.client, extra: true });
    return out;
  }
  // 4.97: clients that were saved under a year folder's name ("2025", "2026") before those years
  // were read as one client are joined into that client once: on/off, priority, approved sites
  // and accounts, last searched, and every photo and copy move over. Nothing in Drive changes.
  async function joinYearClients(folders) {
    const names = new Set(folders.map(f => f.name));
    let moved = 0;
    for (const cf of folders) {
      for (const w of cf.was || []) {
        if (!w || w === cf.name || names.has(w)) continue;
        if (await mergeClient(w, cf.name)) moved++;
      }
    }
    if (moved) { COVER = null; COVER_DIRTY = true; queueDirty(); backupSoon(true); backupCopiesSoon(); touch('clients'); touch('photos'); touch('copies'); }
    return moved;
  }
  // One saved client joined into another: on/off, priority, approved sites and accounts, last
  // searched, every photo and copy. Used for old year-named and number-named clients.
  async function mergeClient(w, to) {
        const old = await DB.get('clients', w);
        if (!old) return false;
        await awayLock(() => unpack(w));      // removed and packed away: they get the new name too
        if (old.removed && old.removed.pack === false) old.removed.pack = true;
        const t = (await DB.get('clients', to)) || { name: to, searching: null, priority: false, photos: 0, licensed: [], ...(old.removed ? { removed: old.removed } : {}) };
        const on = [t.searching, old.searching];
        t.searching = on.includes(true) ? true : on.includes(false) ? false : null;
        t.priority = !!(t.priority || old.priority);
        t.licensed = [...new Set([...(t.licensed || []), ...(old.licensed || [])])];
        if (old.licensedAcc || t.licensedAcc) t.licensedAcc = [...new Set([...(t.licensedAcc || []), ...(old.licensedAcc || [])])];
        if ((old.lastSearched || '') > (t.lastSearched || '')) t.lastSearched = old.lastSearched;
        t.photos = (t.photos || 0) + (old.photos || 0);
        await DB.put('clients', t);
        await DB.del('clients', w); await meta.del('dirs:' + w);
        const ph = await DB.by('photos', 'client', w);
        for (const p of ph) p.client = to;
        if (ph.length) await DB.putMany('photos', ph);
        const cp = (await DB.all('copies')).filter(c => c.client === w);
        for (const c of cp) c.client = to;
        if (cp.length) await DB.putMany('copies', cp);
        return true;
  }
  // Read one client's photos. "only" = a list of year/quarter keys to look in (the hourly check
  // looks at this quarter and last quarter only). onFile(photoFields) for each photo.
  async function walkClient(cf, onFile, only, onDir) {
    const regs = {};
    // Folders read, and folders left out (a folder switched on inside one of those is still read).
    const seen = new Set(), shut = [];
    const out = (rel, why) => { shut.push(rel); if (onDir) onDir(rel, 0, why); };
    const walk = async (dir, rel, depth, ctx) => {
      if (seen.has(rel)) return;
      seen.add(rel);
      if (cf.check) await cf.check();
      let files = [], dirs = [], txt = [], other = {};
      // 4.47.1: one folder Google Drive can't list (a hiccup) no longer stops the whole read.
      // It is tried twice, then left out and counted, so the photos already in the list stay.
      let short = false;
      for (let tries = 0; ; tries++) {
        files = []; dirs = []; txt = [];
        try {
          // Listed into its own lists first, then used: a listing Drive gives up on (time limit)
          // can't add half a folder later on.
          const got = await driveLate((async () => {
            const g = { files: [], dirs: [], txt: [], sheets: [], other: {} };
            for await (const [name, h] of dir.entries()) {
              if (/^[.$~]/.test(name)) continue;
              if (h.kind === 'directory') g.dirs.push([name, h]);
              else if (IMAGE.test(name)) g.files.push(name);
              else if (/^client_info(_ignore)?\.txt$/i.test(name)) g.txt.push(name);
              else {
                if (SHEET.test(name)) g.sheets.push(name);
                // 2026-12-03 (Ben's folder counts): files that aren't photos PageProof can search
                // (RAW, .psd, video, PDF) are counted by kind, so the folder list can say so.
                const k = otherKind(name); if (k) g.other[k] = (g.other[k] || 0) + 1;
              }
            }
            return g;
          })(), DRIVE_LIST_MS, 'listing a folder');
          ({ files, dirs, txt } = got); other = got.other;
          for (const name of got.sheets) { const r = regIn(name); if (r) regs[rel] = { ...(regs[rel] || {}), ...r, from: 'File name in this folder: ' + name }; }
          break;
        } catch (e) {
          // 2026-12-24: a folder whose own address is too long is read through the short drive letter, if there is one.
          if (tries >= 1 && !short && !cf.extra) {
            short = true;
            const d2 = await driveLate(doorDir(rel.split('/')), DRIVE_DIR_MS, 'opening a folder').catch(() => null);
            if (d2) { dir = d2; continue; }
          }
          if (tries >= 1) {
            cf.errors = (cf.errors || 0) + 1;
            // 4.51.1: say what Drive actually answered ("[object DOMException]" told nothing).
            // Full check (2026-11-30): also say WHY, and keep the folder for Home's "Google Drive
            // can't open N folders" line. The usual causes are Windows limits, not PageProof: a
            // folder whose name ends in a dot or a space (Drive allows it, Windows can't open it)
            // or a folder address longer than Windows' 260 letters. The folder's name is no longer
            // written in the warning (Save stats for Claude keeps no folder names).
            const name = String(dir.name || rel.split('/').pop() || ''), len = (cf.driveLabel || '').length + 1 + rel.length;
            const why = /[. ]$/.test(name) ? 'dot' : len > 245 ? 'long' : (e && e.name === 'NotFoundError') ? 'gone' : 'other';
            (cf.badDirs || (cf.badDirs = [])).push({ rel, why, len });
            // 4.147.5: written to PageProof's own error diary only, not the console: the client's
            // page already lists the folder under "Folders left out" with the reason, and a console
            // warning showed up as an error on the browser's Extensions page for something only
            // the folder's owner can change (shorter names, or a folder moved up).
            const msg = ((e && e.name) || 'Error') + ' · ' + ({ dot: 'name ends in a dot or space', long: 'address about ' + len + ' letters long', gone: 'moved or deleted while reading', other: 'Drive did not answer' })[why] + ' · ' + (depth + 1) + ' folders deep';
            if (typeof PP_GUARD !== 'undefined') PP_GUARD.note('PageProof could not read a folder', msg); else console.info('PageProof could not read a folder: ' + msg);
            return;
          }
          await new Promise(r => setTimeout(r, 1500));
        }
      }
      if (txt.length) {
        const info = await readInfo(dir, txt);
        if (info.ignore && !(cf.force || []).includes(rel)) { out(rel, 'ignore'); return; }
        if (info.id) {
          // 2026-12-10: a number names no one: the folder does (the client's own folder = this client).
          let nm = info.id;
          if (idOnly(info.id)) {
            const ps = rel.split('/');
            while (ps.length > 1 && (/^registered/i.test(ps[ps.length - 1]) || YEAR_ONLY.test(ps[ps.length - 1]))) ps.pop();
            nm = ps.join('/') === cf.folder ? cf.name : tidyClient(ps[ps.length - 1]);
            if (nm !== info.id) (cf.renames || (cf.renames = {}))[info.id] = nm;
          }
          ctx = { ...ctx, client: nm };
        }
      }
      // 2026-12-01: also the top folder that was read (a ticked folder named with its number).
      const own = regIn(dir.name);
      if (own) regs[rel] = { ...own, ...(regs[rel] || {}), from: regs[rel] ? regs[rel].from : 'Folder name: ' + dir.name };
      if (onDir) onDir(rel, files.length, '', other);
      for (const f of files) {
        onFile({ rel: rel + '/' + f, name: f, folder: rel, year: ctx.year || yearOf(f), quarter: ctx.quarter || 0, day: dayOf(f) || ctx.day || 0, client: ctx.client || '' });
      }
      if (depth >= 8) return;
      for (const [name, h] of dirs) {
        // 4.47.3: a folder you unticked in setup is left out, with everything inside it.
        if (cf.skip && cf.skip.includes(rel + '/' + name)) { out(rel + '/' + name, 'left'); continue; }
        // 4.51.1: set-aside folders ("Image not to use", "recycled") are left
        // out unless ticked by hand in setup.
        if (SET_ASIDE.test(name) && !(cf.force || []).includes(rel + '/' + name)) { out(rel + '/' + name, 'aside'); continue; }
        if (cf.noReg && depth === 0 && EVIDENCE.test(name) && !(cf.force || []).includes(rel + '/' + name)) { out(rel + '/' + name, 'evidence'); continue; }
        const c2 = { ...ctx };
        const y = yearOf(name), q = quarterOf(name), d = dayOf(name);
        // A folder that is clearly a year ("2024", "2024 Q1", "Year 2024"), at any depth. Right
        // under the client folder, any year in the name counts (as before).
        const yearDir = y && !ctx.year && (depth === 0 || YEAR_DIR.test(name));
        if (y && !c2.year) c2.year = y;
        if (yearDir) c2.yearDir = true;
        if (q) c2.quarter = q;
        if (d && (c2.quarter || c2.year)) c2.day = d;
        // The hourly look only opens this and last quarter's folders. (It used to stop only at
        // year folders straight inside the client folder, so a ticked folder holding several
        // clients, each with its own year folders, was read from top to bottom every hour.)
        if (only && yearDir && !only.some(k => k.year === c2.year)) continue;
        if (only && q && c2.yearDir && !only.some(k => k.year === c2.year && (!k.quarter || k.quarter === c2.quarter))) continue;
        await walk(h, rel + '/' + name, depth + 1, c2);
      }
    };
    // 4.97: a client made of ticked year folders is read one year folder at a time (each keeps
    // its own address, so photo ids and search history stay the same). The hourly look only
    // opens this and last quarter's years.
    // 2026-12-29 (Ben: "let us see all folders for every client and we can still force select"): folders
    // switched on by hand that the normal read doesn't reach: next to Registered images, or inside a
    // folder that is left out.
    const byHand = async () => {
      for (const rel of [...(cf.force || [])].sort((a, b) => a.length - b.length)) {
        if (seen.has(rel) || !((cf.also || []).includes(rel) || shut.some(o => rel === o || rel.startsWith(o + '/')))) continue;
        const ctx = { year: 0, quarter: 0, day: 0 };
        let old = false;
        for (const seg of rel.slice(cf.folder.length + 1).split('/')) {
          const y = yearOf(seg), q = quarterOf(seg), d = dayOf(seg);
          if (y && !ctx.year) { ctx.year = y; if (YEAR_DIR.test(seg)) ctx.yearDir = true; }
          if (q) ctx.quarter = q;
          if (d && (ctx.quarter || ctx.year)) ctx.day = d;
        }
        if (only && ctx.yearDir) old = !only.some(k => k.year === ctx.year && (!k.quarter || !ctx.quarter || k.quarter === ctx.quarter));
        if (old) continue;
        let h;
        try { h = await dirAt(rel); } catch (e) { h = await driveLate(doorDir(rel.split('/')), DRIVE_DIR_MS, 'opening a folder').catch(() => null); if (!h) {
          cf.errors = (cf.errors || 0) + 1;
          (cf.badDirs || (cf.badDirs = [])).push({ rel, why: e && e.name === 'NotFoundError' ? 'gone' : 'other', len: (cf.driveLabel || '').length + 1 + rel.length });
          continue;
        } }
        await walk(h, rel, 1, ctx);
      }
    };
    if (cf.roots) {
      for (const r of cf.roots) {
        if (only && r.year && !only.some(k => k.year === r.year)) continue;
        await walk(r.base, r.rel, 1, { year: r.year, quarter: 0, day: 0, yearDir: true });
      }
      await byHand();
      return regs;
    }
    // The Registered images folder itself can be switched off too.
    if ((cf.skip || []).includes(cf.rel)) out(cf.rel, 'left');
    else await walk(cf.base, cf.rel, 0, { year: 0, quarter: 0, day: 0 });
    await byHand();
    return regs;
  }
  const YEAR_DIR = /^\s*(?:year|fy)?[\s._-]*(?:19|20)\d{2}(?!\d)/i;
  // 4.97: a folder that is just a year ("2025", "Year 2025", "FY2025"), and a client's own evidence folder.
  const YEAR_ONLY = /^\s*(?:year|fy)?[\s._-]*(?:19|20)\d{2}\s*$/i;
  const EVIDENCE = /^\s*(case\s*)?evidence\b/i;
  const newness = p => p.year ? p.year * 1000 + (p.quarter || 0) * 200 + (p.day || 0) : (p.exifY || 0) * 1000 + (p.exifQ || 0) * 200;
  // This quarter and last quarter (for the hourly look for new photos).
  function recentQuarters(d = new Date()) {
    const y = d.getFullYear(), q = Math.floor(d.getMonth() / 3) + 1;
    return [{ year: y, quarter: q }, q === 1 ? { year: y - 1, quarter: 4 } : { year: y, quarter: q - 1 }];
  }
  // 2026-12-03 (Ben's folder counts, "Count in Google Drive and compare"): counts the files in ONE
  // client's folders straight from Google Drive, every folder (the skipped ones too, so you can see
  // what is left out), one folder at a time, each with a time limit. Nothing is written or saved
  // in Drive. onStep({ folder, n }) as it goes; stopIf() true stops it. Returns { dirs: { rel:
  // { n, o } }, bad: [rel], roots: [rel] }.
  async function countDrive(name, { onStep, stopIf } = {}) {
    const cf = (await clientFolders()).find(c => c.name === name && !c.extra);
    if (!cf) throw new Error('This client folder could not be found in Google Drive');
    const out = { dirs: {}, bad: [], roots: [] };
    let n = 0;
    const walk = async (dir, rel, depth) => {
      if (stopIf && stopIf()) { const e = new Error('Stopped'); e.name = 'AbortError'; throw e; }
      let got;
      try {
        got = await driveLate((async () => {
          const g = { n: 0, o: {}, dirs: [] };
          for await (const [nm, h] of dir.entries()) {
            if (/^[.$~]/.test(nm)) continue;
            if (h.kind === 'directory') g.dirs.push([nm, h]);
            else if (IMAGE.test(nm)) g.n++;
            else if (!/^client_info(_ignore)?\.txt$/i.test(nm)) { const k = otherKind(nm); if (k) g.o[k] = (g.o[k] || 0) + 1; }
          }
          return g;
        })(), DRIVE_LIST_MS, 'counting a folder');
      } catch (e) { if (e && e.name === 'AbortError') throw e; out.bad.push(rel); return; }
      n += got.n;
      out.dirs[rel] = Object.keys(got.o).length ? { n: got.n, o: got.o } : { n: got.n };
      if (onStep) onStep({ folder: rel, n });
      if (depth >= 8) return;
      for (const [nm, h] of got.dirs) await walk(h, rel + '/' + nm, depth + 1);
    };
    if (cf.roots) for (const r of cf.roots) { out.roots.push(r.rel); await walk(r.base, r.rel, 1); }
    else { out.roots.push(cf.rel); await walk(cf.base, cf.rel, 0); }
    for (const rel of (cf.also || []).filter((r, i, a) => !a.some(o => r.startsWith(o + '/')))) {
      out.roots.push(rel);
      let h; try { h = await dirAt(rel); } catch (e) { out.bad.push(rel); continue; }
      await walk(h, rel, 1);
    }
    return out;
  }
  // Look through the folders and update the photo list. full = every folder (the weekly check, or
  // "Look for new photos"); otherwise only this and last quarter's folders.
  // Returns { clients, photos, added, removed }. progress(text) is called as it goes.
  // background = the automatic checks of Keep searching. They wait (and stop part-way) while the
  // folder setup page is open, so Google Drive is free to list folders quickly.
  const setupOpen = async () => { try { return Date.now() - ((await api.storage.local.get('fcSetupAt')).fcSetupAt || 0) < 90000; } catch (e) { return false; } };
  async function scan({ full = true, clients: onlyClients = null, progress, background = false, since = 0, stopIf = null } = {}) {
    // A read that has been "busy" for 3 hours is stuck (every Drive question now has a time
    // limit, so this is only a safety net): a new read may start.
    if (SCAN.busy && Date.now() - SCAN.since < 3 * 3600000) return { busy: true };
    if (background && await setupOpen()) return { busy: true };
    SCAN.busy = true; SCAN.since = Date.now();
    const scanT0 = SCAN.since;
    let lastCheck = Date.now();
    const check = !background ? (stopIf ? async () => { if (stopIf()) { const e = new Error('Stopped'); e.name = 'AbortError'; throw e; } } : null) : async () => {
      if (stopIf && stopIf()) { const e = new Error('Stopped'); e.name = 'AbortError'; throw e; }
      if (Date.now() - lastCheck < 3000) return;
      lastCheck = Date.now();
      if (await setupOpen()) throw new Error('Paused: folder setup is open');
    };
    try {
      const st = await driveState(true);
      if (st !== 'granted') return { state: st };
      let folders;
      try { folders = await clientFolders(); } catch (e) { if (!e || e.name !== 'DriveError') throw e; return { state: 'offline', why: e.message }; }
      await joinYearClients(folders).catch(e => console.warn('PageProof joining year clients:', e));
      const driveLabel = String((await drive()).label || '');
      const alias = (await meta.get('photoAlias')) || {};
      const pres = [];
      const known = new Map((await DB.all('clients')).map(c => [c.name, c]));
      // Removed clients (2026-12-23) are not read, unless their folder also holds a client you kept.
      const holds = new Set([...known.values()].filter(c => c.from && !c.removed).map(c => c.from));
      folders = folders.filter(f => !(known.get(f.name) || {}).removed || holds.has(f.name));
      const regs = (await meta.get('regs')) || {};
      const gen = Date.now();
      let added = 0, removed = 0, total = 0;
      const only = full ? null : recentQuarters();
      // Keep in touch (2026-12-02): clients someone watches are read by the hourly look too, even when
      // searching is off for them (this and last quarter's folders only, names only).
      let watched = new Set();
      try { const T = await api.storage.local.get(['ppTouch', 'ppTouchTeam']); const cs = { ...((T.ppTouchTeam || {}).clients || {}) }; for (const [n, v] of Object.entries((T.ppTouch || {}).clients || {})) if (!cs[n] || String(v.at) > String(cs[n].at)) cs[n] = v; watched = new Set(Object.entries(cs).filter(([, v]) => v && v.on).map(([n]) => n)); } catch (e) { /* none */ }
      // Pick 9: photo counts that suddenly drop are held (see below).
      const dropHeld = (await meta.get('dropHeld')) || {}, dropOk = (await meta.get('dropOk')) || {};
      for (const cf of folders) {
        cf.check = check;
        const old = known.get(cf.name);
        const client = { name: cf.name, folder: cf.folder, rel: cf.rel, baseName: cf.baseName, extra: !!cf.extra, pick: cf.pick || '', searching: old ? old.searching : null, priority: old ? !!old.priority : false,
          photos: old ? old.photos : 0, licensed: old ? old.licensed || [] : [], scanned: old && old.scanned, lastSearched: old && old.lastSearched,
          // Full check (2026-11-30): accounts approved for this client (4.9) and the folders Drive
          // couldn't open were dropped by every read of the folders, so an approved account came back.
          licensedAcc: old ? old.licensedAcc || [] : [], badDirs: old ? old.badDirs || [] : [], nDirs: old ? old.nDirs : undefined, also: cf.also || [] };
        if (onlyClients && !onlyClients.includes(cf.name)) { await readPut(client); continue; }
        // The hourly look skips clients nobody searches. A ticked folder that holds several
        // clients (each named by its client_info.txt) is still read if any of those is searched.
        if (!full && client.searching !== true && !watched.has(cf.name) && ![...known.values()].some(c => c.from === cf.name && (c.searching === true || watched.has(c.name)))) continue;
        // 4.64: a weekly check that was cut off carries on: clients already read all the way
        // through since it started are not read again.
        if (full && since && old && old.scanned && Date.parse(old.scanned) >= since) { pres.push('d:' + (cf.extra ? '+' : '') + cf.rel + '/', ...(cf.also || []).map(r => 'd:' + r + '/')); total += old.photos || 0; continue; }
        // 4.47.1: a client whose folders were never read all the way through (the first read was
        // cut short: page closed, Drive busy) gets a full read now, every year, not just the
        // hourly look at this and last quarter. Before, such a client only ever showed its two
        // newest quarters until the weekly check, which itself waits a week after setup.
        const fullC = full || !(old && old.scanned);
        cf.errors = cf.half ? 1 : 0; cf.badDirs = []; cf.driveLabel = driveLabel;
        const pre = 'd:' + (cf.extra ? '+' : '') + cf.rel + '/';
        // Also the folders switched on by hand outside it, now or at the last read (so photos of one
        // that is switched off again leave the search).
        const alsoNow = (cf.also || []).map(r => 'd:' + r + '/'), wasBy = ((old && old.also) || []).filter(r => !(cf.also || []).some(o => r === o || r.startsWith(o + '/')) && !folders.some(f => f !== cf && !f.extra && (r === f.rel || r.startsWith(f.rel + '/')))), alsoWas = wasBy.map(r => 'd:' + r + '/');
        pres.push(pre, ...alsoNow);
        const seen = new Set(), batch = [], subs = {}, subsNew = {}, found = [], newOnes = [], back = [];
        let n = 0, skipped = 0, mineNew = 0;
        if (progress) progress('Reading ' + cf.name + '…');
        // 2026-12-03 (Ben's folder counts): every folder read is written down with its number of
        // photos, its other files and, for folders left out, why. Client folders shows it.
        const dirs = {};
        let lastP = 0;
        const r = await walkClient(cf, f => { found.push(f); }, fullC ? null : only, (rel, k, why, other) => {
          if (why) skipped++;
          const d = { n: k };
          if (why) d.s = why;
          if (other && Object.keys(other).length) d.o = other;
          dirs[rel] = d;
          if (progress && Date.now() - lastP > 400) { lastP = Date.now(); progress('Reading ' + cf.name + '…', { client: cf.name, folder: rel, n: found.length, about: old ? old.photos || 0 : 0 }); }
        });
        // What's already known about these photos, so flags and search history stay. The weekly
        // check reads all of this client's photos (to spot the ones that are gone); the hourly
        // look only reads the few it found, not the whole library.
        // 4.39: photos that moved (folder renamed or moved) keep their first address as their id.
        for (const f of found) { const id0 = 'd:' + (cf.extra ? '+' : '') + f.rel; f.id = alias[id0] || id0; }
        const have = fullC ? new Map((await Promise.all([...new Set([pre, ...alsoNow, ...alsoWas])].map(x => DB.prefix('photos', x)))).flat().map(p => [p.id, p]))
          : new Map((await DB.getMany('photos', found.map(f => f.id))).filter(Boolean).map(p => [p.id, p]));
        const away = found.filter(f => f.id !== 'd:' + (cf.extra ? '+' : '') + f.rel && !have.has(f.id));
        if (away.length) for (const p of (await DB.getMany('photos', away.map(f => f.id))).filter(Boolean)) have.set(p.id, p);
        for (const f of found) {
          const id = f.id;
          delete f.id;
          // A client_info.txt further down names a different client for those photos.
          const who = f.client || cf.name;
          delete f.client;
          seen.add(id);
          if (who === cf.name) n++; else subs[who] = (subs[who] || 0) + 1;
          const p = have.get(id);
          // 2026-12-23: a photo skipped as "moved or deleted" that is in its folder goes back to the line.
          const was = p && p.skip === 'gone';
          if (was) { unskip(p); back.push(id); }
          if (p) { if (was || p.year !== f.year || p.quarter !== f.quarter || p.day !== f.day || p.gone || p.client !== who) { Object.assign(p, f, { gone: false, client: who }); p.order = newness(p); batch.push(p); } continue; }
          const np = { id, client: who, extra: !!cf.extra, ...f, flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, added: gen };
          np.order = newness(np);
          batch.push(np); added++; newOnes.push(np);
          if (who === cf.name) mineNew++; else subsNew[who] = (subsNew[who] || 0) + 1;
        }
        // Clients named by a client_info.txt inside this folder: searched like the folder they're in.
        for (const [name, cnt] of Object.entries(subs)) {
          await clientPut(name, o => ({ ...(o || {}), name, searching: o ? o.searching : client.searching, priority: o ? !!o.priority : client.priority, photos: fullC ? cnt : ((o && o.photos) || 0) + (subsNew[name] || 0), licensed: o ? o.licensed || [] : [], from: cf.name, scanned: fullC ? new Date().toISOString() : o && o.scanned }));
        }
        // 4.42 new photo fast lane: photos that arrive in a client PageProof already knows (not
        // the first big read, not a whole new shoot library of hundreds) are searched first.
        if (old && old.scanned && newOnes.length && newOnes.length <= FRESH_MAX) for (const np of newOnes) np.fresh = gen;
        client.ignored = skipped;
        for (const [k, v] of Object.entries(r)) { const o = regs[k]; regs[k] = { ...v, ...(o && o.manual ? o : {}), ...(o && o.dateManual ? { date: o.date, dateFrom: o.dateFrom, dateManual: true } : {}) }; }
        // 2026-12-01: saved after every client. Before, they were only saved when the whole read
        // finished, so a weekly check that was cut off (and then carried on, skipping the clients
        // it had already read) lost those clients' registration numbers.
        await meta.set('regs', regs);
        await DB.putMany('photos', batch);
        if (old && old.scanned && newOnes.length) await noteWork(newOnes, gen).catch(() => {});
        if (back.length) { await clearSkip(back); if (typeof PP_STATS !== 'undefined') PP_STATS.add('drive.skipBack', back.length); }
        if (fullC) {
          // Photos no longer in the folder are kept (their copies matter) but marked gone.
          // (Not when a folder couldn't be read: its photos are still there, just unread.)
          const gone = [];
          if (!cf.errors) for (const [id, p] of have) if (!seen.has(id) && !p.gone) { p.gone = true; gone.push(p); }
          // 2026-12-10 (Ben's pick 9): Google Drive can give an empty or short list while it starts
          // up, or after a folder is moved. When a lot of a client's photos vanish at once (and about as
          // many new ones did not appear, which is a renamed folder), they are NOT marked gone: they keep being searched, and Home asks if the change is real.
          // Folders you switched off yourself are never a surprise: their photos leave at once.
          const offBy = [...(cf.skip || []), ...wasBy].map(r => r + '/'), meant = p => offBy.some(o => String(p.rel || '').startsWith(o));
          const lost = gone.filter(p => !meant(p));
          const knew = [...have.values()].filter(p => !p.gone || lost.includes(p)).length;
          if (knew >= 20 && lost.length >= Math.max(20, knew * 0.2) && newOnes.length < lost.length * 0.8 && !(dropOk[cf.name] && Date.now() - dropOk[cf.name] < 2 * 864e5)) {
            for (const p of lost) p.gone = false;
            dropHeld[cf.name] = { was: knew, now: knew - lost.length, n: lost.length, at: Date.now(), ids: lost.map(p => p.id).slice(0, 60000) };
            if (typeof PP_STATS !== 'undefined') PP_STATS.add('drive.dropHeld');
            gone.splice(0, gone.length, ...gone.filter(meant));
          } else if (dropHeld[cf.name]) delete dropHeld[cf.name];
          removed += gone.length;
          await DB.putMany('photos', gone);
          client.photos = n + (cf.errors || dropHeld[cf.name] ? [...have.values()].filter(p => !seen.has(p.id) && !p.gone && p.client === cf.name).length : 0);
        } else client.photos = (old ? old.photos : 0) + mineNew;
        if (fullC) client.scanned = new Date().toISOString();
        client.readErrors = cf.errors || 0;
        let list = fullC ? dirs : { ...((await dirsOf(cf.name)) || {}), ...dirs };
        if (Object.keys(list).length > 4000) list = Object.fromEntries(Object.entries(list).slice(0, 4000));
        await meta.set('dirs:' + cf.name, list);
        client.nDirs = nRead(list);
        // The hourly look only opens the newest folders, so it keeps what the last full read found.
        client.badDirs = (fullC ? cf.badDirs : [...cf.badDirs, ...client.badDirs]).filter((d, i, a) => a.findIndex(x => x.rel === d.rel) === i).slice(0, 20);
        total += client.photos;
        await readPut(client);
        // 2026-12-10: a client inside this folder that older versions saved under its number joins its named client.
        let ren = 0;
        for (const [w, to] of Object.entries(cf.renames || {})) if (w !== to && !folders.some(f => f.name === w) && await mergeClient(w, to).catch(() => false)) ren++;
        if (ren) { COVER = null; COVER_DIRTY = true; queueDirty(); backupSoon(true); backupCopiesSoon(); touch('clients'); touch('copies'); }
        // 4.47.4: each client's photos show on the open pages as soon as that client is read
        // (before, nothing changed on screen until every client was done).
        touch('photos');
      }
      await meta.set('regs', regs);
      await meta.set('dropHeld', dropHeld);
      let moved = 0;
      if (full && (added || removed)) { moved = await followMoves(gen, pres, alias).catch(e => { console.warn('PageProof moved photos:', e); return 0; }); added -= moved; removed = Math.max(0, removed - moved); }
      await meta.set('scan', { at: new Date().toISOString(), full, added, removed, total, moved });
      if (full) await meta.set('fullScan', new Date().toISOString());
      queueDirty();
      await findDoubles().catch(() => {});
      await applyPendingFlags().catch(() => {});
      touch('photos');
      perf(full ? 'readEveryFolder' : 'readNewFolders', Date.now() - scanT0, total);
      return { clients: folders.length, photos: total, added, removed, moved };
    } finally { if (SCAN.since === scanT0) SCAN.busy = false; }
  }
  // 2026-12-28 (Ben, Home's "New work from your clients"): what each client added last. Written down as the
  // photos are found, so Home never has to read the whole photo list. One line per client per day.
  const lastFolder = p => { const x = String(p.folder || '').split('/').pop(); return /^registered/i.test(x) ? '' : x; };
  async function noteWork(photos, at, count) {
    const list = (await meta.get('newWork')) || [], day = new Date(at).toDateString(), by = new Map();
    for (const p of photos) { if (!by.has(p.client)) by.set(p.client, []); by.get(p.client).push(p); }
    for (const [client, ps] of by) {
      let e = list.find(x => x.client === client && new Date(x.at).toDateString() === day);
      if (e) list.splice(list.indexOf(e), 1); else e = { client, n: 0, folders: [], ids: [] };
      e.at = at; e.n += count || ps.length;
      e.folders = [...new Set([...e.folders, ...ps.map(lastFolder).filter(Boolean)])].slice(0, 20);
      e.ids = [...ps.slice(0, 6).map(p => p.id), ...e.ids].slice(0, 6);
      list.push(e);
    }
    list.sort((a, b) => b.at - a.at);
    await meta.set('newWork', list.slice(0, 60));
  }
  const newWork = () => meta.get('newWork');
  // Once per computer: the last photos of every client that came after its first read. One walk through the
  // photo list, in the library worker, so no page waits for it. Returns true when it wrote something down.
  let WORK1 = false;
  async function newWorkFirst() {
    if (WORK1 || await meta.get('newWorkRead')) return false;
    WORK1 = true;
    const have = new Set(((await newWork()) || []).map(w => w.client)), found = await heavy('newWorkRead', [], newWorkRead);
    for (const w of found) if (!have.has(w.client)) await noteWork(w.ps, w.at, w.n);
    await meta.set('newWorkRead', 1);
    return found.length > 0;
  }
  async function newWorkRead() {
    const live = new Set((await DB.all('clients')).filter(c => !c.removed).map(c => c.name)), by = new Map();
    await DB.each('photos', part => { for (const p of part) {
      if (p.gone || !p.added || !live.has(p.client)) continue;
      const day = new Date(p.added).toDateString();
      let w = by.get(p.client); if (!w) by.set(p.client, w = { client: p.client, first: p.added, at: 0, day: '', n: 0, ps: [] });
      if (p.added < w.first) w.first = p.added;
      if (day !== w.day) { if (p.added < w.at) continue; w.day = day; w.n = 0; w.ps = []; }
      if (p.added > w.at) w.at = p.added;
      w.n++;
      if (w.ps.length < 40) w.ps.push({ id: p.id, client: p.client, folder: p.folder });   // enough for its folder names and pictures
    } });
    return [...by.values()].filter(w => w.at - w.first > DAY);
  }
  // 4.39 (pick): a photo that disappeared from its old place and turned up in a new one
  // (same file name, one of a kind on both sides) is the same photo moved. The new address is
  // pointed at the old record, so its copies, answers, flags and search dates all stay, and it
  // is not searched again as if it were new. Only full checks do this (they see what is gone).
  // Pick 9: the photo count drop on Home was real ("The change is real"): those photos are marked
  // gone now (their copies are kept), and the next reads in 2 days don't hold this client again.
  async function dropConfirm(name) {
    const held = (await meta.get('dropHeld')) || {}, h = held[name];
    if (!h) return 0;
    const ps = (await DB.getMany('photos', h.ids || [])).filter(p => p && !p.gone);
    for (const p of ps) p.gone = true;
    await DB.putMany('photos', ps);
    const ok = (await meta.get('dropOk')) || {}; ok[name] = Date.now(); await meta.set('dropOk', ok);
    delete held[name]; await meta.set('dropHeld', held);
    const c = await DB.get('clients', name); if (c) { c.photos = Math.max(0, (c.photos || 0) - ps.length); await DB.put('clients', c); }
    queueDirty(); touch('photos');
    return ps.length;
  }
  async function dropHeldList() { return Object.entries((await meta.get('dropHeld')) || {}).map(([name, v]) => ({ name, ...v, ids: undefined })); }
  async function followMoves(gen, pres, alias) {
    const all = await DB.all('photos');
    const young = p => p.added === gen || (Date.now() - (p.added || 0) < 8 * DAY && !p.searches && !p.copies && !p.lastSearched);
    const fresh = all.filter(p => !p.gone && young(p) && !Object.values(alias).includes(p.id));
    if (!fresh.length) return 0;
    const under = p => pres.some(x => p.id.startsWith(x)) || Object.values(alias).includes(p.id);
    const out = new Set((await DB.all('clients')).filter(c => c.removed).map(c => c.name));
    const olds = all.filter(p => !young(p) && !p.movedTo && !out.has(p.client) && (p.gone || !under(p)) && (p.searches || p.lastSearched || p.copies || p.flag));
    if (!olds.length) return 0;
    const key = p => String(p.name || '').toLowerCase();
    const count = list => { const m = new Map(); for (const p of list) m.set(key(p), (m.get(key(p)) || 0) + 1); return m; };
    const nf = count(fresh), no = count(olds.concat(all.filter(p => !p.gone && !young(p) && under(p))));
    const byName = new Map(olds.map(p => [key(p), p]));
    const put = [], del = [], back = [];
    for (const n of fresh) {
      const k = key(n);
      if (!k || nf.get(k) !== 1 || no.get(k) !== 1) continue;
      const o = byName.get(k);
      if (!o || !!o.extra !== !!n.extra) continue;
      // 2026-12-23: skipped as "moved or deleted" at the old address: it is found now, so it is searched again.
      if (o.skip === 'gone' || o.skip === 'blocked') { unskip(o); back.push(o.id); }
      alias[n.id] = o.id;
      for (const [a, b] of Object.entries(alias)) if (b === n.id) alias[a] = o.id;
      Object.assign(o, { rel: n.rel, name: n.name, folder: n.folder, year: n.year, quarter: n.quarter, day: n.day, client: n.client, extra: n.extra, gone: false, movedAt: new Date().toISOString() });
      o.order = newness(o);
      if (n.lastSearched > (o.lastSearched || '')) o.lastSearched = n.lastSearched;
      o.searches = (o.searches || 0) + (n.searches || 0);
      put.push(o); del.push(n.id);
    }
    if (!put.length) return 0;
    await DB.putMany('photos', put);
    await DB.delMany('photos', del);
    if (back.length) await clearSkip(back);
    await meta.set('photoAlias', alias);
    await meta.set('movedNote', { at: new Date().toISOString(), n: put.length, seen: false });
    return put.length;
  }
  // Only the ones that were proven (sure): older versions also wrote folders down while Drive was off.
  async function missingPicks() { return ((await meta.get('missingPicks')) || []).filter(m => m.sure); }
  // Is this ticked folder really not there? Walks down to it; where a step is "not found", the folder
  // above is listed (once for all ticks: lists). An empty list only counts when Drive is surely up.
  async function pickGone(root, rel, lists, up) {
    let d = root, at = '';
    for (const part of rel.split('/').filter(Boolean)) {
      try { d = await driveLate(d.getDirectoryHandle(part), DRIVE_DIR_MS, 'opening a folder'); }
      catch (e) {
        if (!e || e.name !== 'NotFoundError') return false;
        if (!lists.has(at)) lists.set(at, await driveLate((async () => { const g = new Set(); for await (const n of d.keys()) g.add(n); return g; })(), DRIVE_LIST_MS, 'listing a folder').catch(() => null));
        const names = lists.get(at);
        return !!names && (names.size > 0 || (!!at && up)) && !names.has(part);
      }
      at += '/' + part;
    }
    return false;
  }
  // Home asks for the folders written down as missing again (every 10 minutes at most, not waited for),
  // so the red line goes by itself when a folder is back, without waiting for the hourly look.
  let missAt = 0;
  async function missingAgain() {
    if (Date.now() - missAt < 600000) return;
    missAt = Date.now();
    const was = await missingPicks();
    if (!was.length) return;
    const back = new Set();
    for (const m of was) if (await dirAt(m.rel).then(() => true, () => false)) back.add(m.rel);
    if (!back.size) return;
    await meta.set('missingPicks', ((await meta.get('missingPicks')) || []).filter(m => !back.has(m.rel)));
    touch('drive');
  }
  // Saving the ticks: which saved clients stay although they are not in the list that was just read?
  // Those whose folder is still ticked but did not open now. Only a client you unticked is taken out.
  function stillTicked(all, list, picks) {
    const shut = (picks || []).filter(p => !list.some(c => pickOf(c, p)));
    const keep = new Set(all.filter(c => shut.some(p => pickOf(c, p))).map(c => c.name));
    for (const c of all) if (c.from && keep.has(c.from)) keep.add(c.name);
    return keep;
  }
  // Full check (2026-11-30): folders Google Drive could not open on the last read, for Home.
  async function unreadFolders() { const out = []; for (const c of await DB.all('clients')) if (!c.removed) for (const d of c.badDirs || []) out.push({ client: c.name, ...d }); return out; }
  async function movedNote() { return meta.get('movedNote'); }
  // Just the client folders and a photo count for each (setup step 3). Fast-ish.
  async function quickClients(progress) {
    const folders = await clientFolders();
    await joinYearClients(folders).catch(e => console.warn('PageProof joining year clients:', e));
    const known = new Map((await DB.all('clients')).map(c => [c.name, c]));
    const out = [];
    for (const cf of folders) {
      const old = known.get(cf.name);
      out.push({ name: cf.name, folder: cf.folder, rel: cf.rel, baseName: cf.baseName, extra: !!cf.extra, pick: cf.pick || '', searching: old ? old.searching : null, priority: old ? !!old.priority : false, photos: old ? old.photos : 0, licensed: old ? old.licensed || [] : [] });
      if (progress) progress(out.length, folders.length);
    }
    await DB.putMany('clients', out.map(c => ({ ...(known.get(c.name) || {}), ...c })));
    return out;
  }

  // ---------------------------------------------------------------- registration numbers
  // The nearest folder (this one, or one above it) with a VA or 1-… number.
  async function regFor(photo) {
    const f = regsAlong(photo && photo.folder, (await meta.get('regs')) || {});
    return f ? { va: f.va, app: f.app, date: f.date, from: f.vaFrom || f.appFrom || f.dateFrom || 'Folder name', dateFrom: f.dateFrom || '', dateFolder: f.dateFolder || '', numFolder: f.numFolder || '', maybe: f.maybe || '', maybeFolder: f.maybeFolder || '', maybeFrom: f.maybeFrom || '', manual: false } : null;
  }
  // 2026-12-03 (Ben: "let us manually enter it somewhere in that area to fix ourselves"): the
  // registration date typed in by hand. It is kept for the folder whose name holds the number (so
  // every photo of that registration gets it) and wins over a date read from a folder name.
  // An empty text takes a typed date away again.
  async function setRegDate(folder, text) {
    const regs = (await meta.get('regs')) || {};
    const t = String(text || '').trim();
    const cur = regs[folder] || {};
    if (!t) {
      if (!cur.dateManual) return false;
      const { date, dateFrom, dateManual, ...rest } = cur;
      if (Object.keys(rest).length) regs[folder] = rest; else delete regs[folder];
    } else {
      const d = regDateIn(t, true) || regDateIn('reg ' + t, true);
      if (!d) return false;
      regs[folder] = { ...cur, date: d, dateFrom: 'Typed in by you', dateManual: true };
    }
    await meta.set('regs', regs);
    backupSoon(); touch('regs');
    return true;
  }
  // "Add the number": typed once, it sticks for the whole folder.
  async function setReg(folder, text) {
    const regs = (await meta.get('regs')) || {};
    const r = regIn(text) || {};
    if (!r.va && !r.app) return false;
    const d = regDateIn(text, true);
    const was = regs[folder] || {};
    if (d) r.date = d; else if (was.date) { r.date = was.date; if (was.dateManual) { r.dateManual = true; r.dateFrom = was.dateFrom; } } else delete r.date;
    regs[folder] = { ...r, from: 'Typed in by you for this folder', manual: true };
    await meta.set('regs', regs);
    backupSoon(); touch('regs');
    return true;
  }

  // ---------------------------------------------------------------- doubles (the same picture twice)
  // A tiny "look" fingerprint (64-bit difference hash) of each photo, made when it is searched.
  // Two photos of one client whose fingerprints are almost the same may be the same picture (the
  // real photo check decides, see findDoubles):
  // the older one is searched, the other is noted, and every copy says which it matches.
  async function lookHash(blob) {
    const b = await createImageBitmap(blob);
    try { return lookOfBitmap(b); } finally { b.close && b.close(); }
  }
  // The same look from a picture already open (a bitmap or a canvas), so a search can fingerprint
  // every picture it downloads without opening it twice (whole library check, big batch #5).
  // Look version 2 (2026-12-01, whole library check): each of the 9x8 cells is the AVERAGE of
  // its part of the picture (it used to be a few sampled pixels), so a small preview and the full
  // photo give the same look. Looks made before are made again (LOOK_V).
  const LOOK_V = 2;
  function lookOfBitmap(b) {
    const c = new OffscreenCanvas(72, 64), x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(b, 0, 0, 72, 64);
    return lookOfPixels(x.getImageData(0, 0, 72, 64).data);
  }
  // The same, from the 72 by 64 pixels (pic-worker.js draws them beside the page).
  function lookOfPixels(px) {
    const d = new Float64Array(72);
    for (let y = 0; y < 64; y++) for (let i = 0; i < 72; i++) { const a = (y * 72 + i) * 4; d[(y >> 3) * 9 + (i >> 3)] += px[a] * 3 + px[a + 1] * 6 + px[a + 2]; }
    let bits = '';
    for (let y = 0; y < 8; y++) for (let i = 0; i < 8; i++) bits += d[y * 9 + i] > d[y * 9 + i + 1] ? '1' : '0';
    return parseInt(bits.slice(0, 32), 2).toString(16).padStart(8, '0') + parseInt(bits.slice(32), 2).toString(16).padStart(8, '0');
  }
  // ---------------------------------------------------------------- whole library check (big batch #5)
  // Every photo gets a look, not only the searched ones, so a search for one photo also spots
  // copies of ANY other photo in the library. The look is made from the small preview the camera
  // stores inside the photo (EXIF thumbnail, in the first 64 KB), so the whole photo is never
  // downloaded from Drive. Photos without one get their look when they are searched.
  const LIB_READ = 65536;
  const stat = (k, n) => { if (typeof PP_STATS !== 'undefined') PP_STATS.add(k, n); };
  // The camera's small preview inside a JPEG: { jpg: Blob, turn: EXIF orientation } or null.
  function exifPreview(buf) {
    const v = new DataView(buf);
    if (v.byteLength < 12 || v.getUint16(0) !== 0xFFD8) return null;
    let o = 2;
    while (o + 4 <= v.byteLength) {
      if (v.getUint8(o) !== 0xFF) return null;
      const mk = v.getUint8(o + 1), len = v.getUint16(o + 2);
      if (mk === 0xDA || mk === 0xD9) return null;                   // the picture itself starts: no EXIF
      if (mk === 0xE1 && o + 10 <= v.byteLength && v.getUint32(o + 4) === 0x45786966) {   // "Exif"
        const t = o + 10;
        if (t + 8 > v.byteLength) return null;
        const le = v.getUint16(t) === 0x4949;
        const u16 = a => v.getUint16(a, le), u32 = a => v.getUint32(a, le);
        const ifd0 = t + u32(t + 4);
        if (ifd0 + 2 > v.byteLength) return null;
        const n0 = u16(ifd0);
        let turn = 1;
        for (let i = 0; i < n0; i++) { const e = ifd0 + 2 + i * 12; if (e + 12 > v.byteLength) return null; if (u16(e) === 0x0112) turn = u16(e + 8); }
        const nx = ifd0 + 2 + n0 * 12;
        if (nx + 4 > v.byteLength) return null;
        const off1 = u32(nx);
        if (!off1) return null;
        const ifd1 = t + off1;
        if (ifd1 + 2 > v.byteLength) return null;
        let at = 0, n = 0;
        for (let i = 0, k = u16(ifd1); i < k; i++) {
          const e = ifd1 + 2 + i * 12;
          if (e + 12 > v.byteLength) return null;
          if (u16(e) === 0x0201) at = u32(e + 8);
          if (u16(e) === 0x0202) n = u32(e + 8);
        }
        if (!at || n < 600 || t + at + n > v.byteLength) return null;
        return { jpg: new Blob([buf.slice(t + at, t + at + n)], { type: 'image/jpeg' }), turn };
      }
      o += 2 + len;
    }
    return null;
  }
  // The preview turned the way the photo shows, with the black bars some cameras add around it
  // (a 3:2 photo in a 4:3 preview) cut off. Returns a canvas, or null.
  async function previewCanvas(pv) {
    if (![1, 3, 6, 8].includes(pv.turn)) return null;              // mirrored photos are rare: searched later
    const b = await createImageBitmap(pv.jpg, { imageOrientation: 'none' });
    try {
      const side = pv.turn === 6 || pv.turn === 8;
      const W = side ? b.height : b.width, H = side ? b.width : b.height;
      const c = new OffscreenCanvas(W, H), x = c.getContext('2d');
      x.translate(W / 2, H / 2);
      x.rotate({ 1: 0, 3: Math.PI, 6: Math.PI / 2, 8: -Math.PI / 2 }[pv.turn]);
      x.drawImage(b, -b.width / 2, -b.height / 2);
      x.setTransform(1, 0, 0, 1, 0, 0);
      const d = x.getImageData(0, 0, W, H).data;
      const lum = i => d[i] * 3 + d[i + 1] * 6 + d[i + 2];
      const darkRow = y => { for (let i = 0; i < W; i++) if (lum((y * W + i) * 4) > 300) return false; return true; };
      const darkCol = i => { for (let y = 0; y < H; y++) if (lum((y * W + i) * 4) > 300) return false; return true; };
      let t = 0, bt = H - 1, l = 0, r = W - 1;
      while (t < bt && darkRow(t)) t++;
      while (bt > t && darkRow(bt)) bt--;
      while (l < r && darkCol(l)) l++;
      while (r > l && darkCol(r)) r--;
      const w = r - l + 1, h = bt - t + 1;
      if (w < 40 || h < 40) return null;                           // an all-dark preview
      const out = new OffscreenCanvas(w, h);
      out.getContext('2d').drawImage(c, l, t, w, h, 0, 0, w, h);
      return out;
    } finally { b.close && b.close(); }
  }
  // A look from the first 64 KB of a photo file. null = no usable preview inside.
  async function previewLook(file) {
    const buf = await file.slice(0, LIB_READ).arrayBuffer();
    const pv = exifPreview(buf);
    if (!pv) return null;
    const c = await previewCanvas(pv);
    return c ? lookOfBitmap(c) : null;
  }
  // One read of the first 64 KB: the look, the preview's brightness and sharpness, and the file
  // info (Smart big shoots).
  async function previewRead(file) {
    const buf = await file.slice(0, LIB_READ).arrayBuffer();
    const info = fileInfo(buf), pv = exifPreview(buf);
    const c = pv ? await previewCanvas(pv) : null;
    return { info, look: c ? lookOfBitmap(c) : null, q: c ? previewQuality(c) : null };
  }
  // A look with too few or too many light-to-dark steps (a plain sky, a dark stage) matches far
  // too much to be trusted on its own.
  function plainLook(look) {
    let n = 0;
    for (let i = 0; i < 16; i += 8) { let v = parseInt(look.slice(i, i + 8), 16) >>> 0; while (v) { n += v & 1; v >>>= 1; } }
    return n < 10 || n > 54;
  }
  let LIB_TODO = null;
  // Photos still without a look (newest first). Read again every 6 hours and when used up.
  async function libTodo() {
    if (LIB_TODO && LIB_TODO.list.length && Date.now() - LIB_TODO.at < 6 * 3600000) return LIB_TODO;
    return LIB_TODO = await heavy('libTodoRead', [], libTodoRead);
  }
  // Only the first few thousand are handed over; more = how many wait behind them.
  const TODO_PART = 5000;
  const todoPart = list => { list.sort((a, b) => b.o - a.o); return { at: Date.now(), list: list.slice(0, TODO_PART).map(x => x.id), more: Math.max(0, list.length - TODO_PART) }; };
  async function libTodoRead() {
    let have = 0, total = 0, none = 0;
    const list = [];
    await DB.each('photos', part => { for (const p of part) {
      if (p.gone) continue;
      total++;
      const jpg = /\.jpe?g$/i.test(p.name || p.rel || '');
      // Big shoots: photos fingerprinted before 4.125 are read once more for their file info.
      const needInfo = jpg && p.infoV !== INFO_V && p.lookTry !== 'unreadable';
      if (p.look && p.lookV === LOOK_V) { have++; if (needInfo) list.push({ id: p.id, o: p.order || 0 }); }
      else if (p.lookTry) { none++; if (needInfo) list.push({ id: p.id, o: p.order || 0 }); }
      else if (IMAGE.test(p.name || p.rel || '') && jpg) list.push({ id: p.id, o: p.order || 0 });
      else none++;
    } });
    await meta.set('libLooks', { full: ((await meta.get('libLooks')) || {}).full || 0, have, none, total, left: list.length, at: Date.now() });
    return todoPart(list);
  }
  // Fingerprint up to n photos. Stops early when Drive is slow (a read over 8 seconds), so it
  // never holds anything up. Returns { done, slow, left }.
  async function libStep(n = 20) {
    const todo = await libTodo();
    const ids = todo.list.splice(0, n);
    let done = 0, none = 0, slow = false;
    const put = [];
    for (const id of ids) {
      const p = await DB.get('photos', id);
      const hasLook = p && ((p.look && p.lookV === LOOK_V) || p.lookTry);
      if (!p || p.gone || (hasLook && (p.infoV === INFO_V || p.lookTry === 'unreadable'))) continue;
      const t0 = Date.now();
      try {
        const file = await driveLate(fileFor1(p), 8000, 'reading a photo preview');
        const r = await driveLate(previewRead(file), 8000, 'reading a photo preview');
        p.info = r.info; p.infoV = INFO_V;
        if (r.q) { p.lum = r.q.lum; p.sharp = r.q.sharp; }
        if (!hasLook) { if (r.look) { p.look = r.look; p.lookV = LOOK_V; p.lookFrom = 'preview'; done++; } else { p.lookTry = 'nothumb'; none++; } }
        put.push(p);
      } catch (e) {
        if (e && e.name === 'TimeoutError') { slow = true; todo.list.unshift(id); break; }
        p.lookTry = 'unreadable'; none++; put.push(p);
      }
      if (Date.now() - t0 > 8000) { slow = true; break; }
    }
    if (put.length) await DB.putMany('photos', put);
    const left = todo.list.length + (todo.more || 0);
    const m = (await meta.get('libLooks')) || {};
    await meta.set('libLooks', { ...m, have: (m.have || 0) + done, none: (m.none || 0) + none, left, at: Date.now() });
    if (done) { stat('lib.looks', done); LIB_LIST = null; }
    if (none) stat('lib.noPreview', none);
    if (slow) stat('lib.slowDrive');
    return { done, none, slow, left };
  }
  // Photos with no small preview inside (improvement pick 10, 2026-12-22): about half of Ben's. They
  // are opened in full, one at a time and only read, while nobody uses the computer (runner.js
  // libFullTick), newest first and only for clients that are searched. At most LIB_FULL_DAY a day,
  // because Google Drive downloads each of them whole.
  const LIB_FULL_DAY = 500;
  let FULL_TODO = null;
  const fullToday = async () => { const s = (await api.storage.local.get('fcLibFull')).fcLibFull || {}; return s.day === new Date().toDateString() ? s.n || 0 : 0; };
  async function libFullTodo() {
    if (FULL_TODO && FULL_TODO.list.length && Date.now() - FULL_TODO.at < 6 * 3600000) return FULL_TODO;
    return FULL_TODO = await heavy('libFullRead', [], libFullRead);
  }
  async function libFullRead() {
    const on = new Set((await DB.all('clients')).filter(c => c.searching === true).map(c => c.name)), list = [];
    await DB.each('photos', part => { for (const p of part) if (p.lookTry === 'nothumb' && !p.look && !p.gone && !p.doubleOf && !p.stopped && on.has(p.client) && !cantSearch(p)) list.push({ id: p.id, o: p.order || 0 }); });
    return todoPart(list);
  }
  // Reads up to n of them. ok() is asked before each one (still away, not paused).
  async function libFullStep(n = 5, ok = async () => true) {
    let today = await fullToday(), done = 0, slow = false;
    if (today >= LIB_FULL_DAY) return { done, full: true, left: null };
    const todo = await libFullTodo();
    while (n-- > 0 && todo.list.length && today < LIB_FULL_DAY && await ok()) {
      const id = todo.list.shift(), t0 = Date.now();
      let p = await DB.get('photos', id);
      if (!p || p.gone || p.look || p.lookTry !== 'nothumb') continue;
      let look = '';
      try { look = await driveLate((async () => lookHash(await fileFor1(p)))(), 60000, 'reading a photo'); }
      catch (e) {
        if (e && (e.name === 'TimeoutError' || (await driveState(true).catch(() => 'offline')) !== 'granted')) { slow = true; todo.list.push(id); break; }   // the next one first, so one stuck file can't hold up the rest
      }
      // Read again just before saving: a search may have finished this photo meanwhile.
      p = await DB.get('photos', id);
      if (!p) continue;
      if (look && !p.look) { p.look = look; p.lookV = LOOK_V; p.lookFrom = 'full'; delete p.lookTry; done++; }
      else if (!look) p.lookTry = 'nofull';
      await DB.put('photos', p);
      await api.storage.local.set({ fcLibFull: { day: new Date().toDateString(), n: ++today } });
      if (Date.now() - t0 > 20000) { slow = true; break; }
    }
    if (done) {
      const m = (await meta.get('libLooks')) || {};
      await meta.set('libLooks', { ...m, have: (m.have || 0) + done, none: Math.max(0, (m.none || 0) - done), full: (m.full || 0) + done, at: Date.now() });
      stat('lib.full', done); LIB_LIST = null;
    }
    if (slow) stat('lib.slowDrive');
    return { done, slow, left: todo.list.length + (todo.more || 0), full: today >= LIB_FULL_DAY };
  }
  // Every look in the library as two 32-bit numbers (fast to compare), with its shoot.
  let LIB_LIST = null;
  // Speed check round 4: every photo search page read EVERY photo once to build this list (about a
  // second and a lot of memory per photo searched on a big library). The list is now kept in the
  // library itself and shared by every page, made again after an hour, or 15 minutes after new looks
  // were added (2026-12-23: the library check adds some every few seconds, so every search page made
  // its own list again). Kept as numbers and one long text, which any page reads at once.
  const LOOK_NEW = 15 * 60000;
  async function libLooks() {
    if (LIB_LIST && Date.now() - LIB_LIST.at < LOOK_NEW) return LIB_LIST;
    const read = async () => {
      const kept = await meta.get('libLookList').catch(() => null);
      if (!kept || kept.v !== 2 || !(kept.a instanceof Uint32Array) || Date.now() - kept.at > 3600000) return null;
      if (Date.now() - kept.at > LOOK_NEW && kept.have !== (((await meta.get('libLooks').catch(() => null)) || {}).have || 0)) return null;
      return kept;
    };
    const make = async () => (await read()) || (await heavy('libLooksMake', [], libLooksMake), await meta.get('libLookList'));
    const kept = (await read()) || (globalThis.navigator && navigator.locks ? await navigator.locks.request('pp-lib-looks', make) : await make());
    LIB_LIST = { at: Date.now(), n: kept.a.length, a: kept.a, b: kept.b, shoot: kept.shoot, id: i => kept.ids.slice(kept.off[i], kept.off[i + 1]) };
    return LIB_LIST;
  }
  const textNum = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
  async function libLooksMake() {
    const have = ((await meta.get('libLooks').catch(() => null)) || {}).have || 0;
    const a = [], b = [], shoot = [], off = [0], ids = [];
    let end = 0;
    await DB.each('photos', part => { for (const p of part) {
      if (!p.look || p.look.length !== 16 || p.gone || plainLook(p.look)) continue;
      a.push(parseInt(p.look.slice(0, 8), 16) >>> 0); b.push(parseInt(p.look.slice(8), 16) >>> 0); shoot.push(textNum(shootKey(p)));
      ids.push(p.id); off.push(end += p.id.length);
    } });
    const u = l => Uint32Array.from(l);
    await meta.set('libLookList', { v: 2, at: Date.now(), have, a: u(a), b: u(b), shoot: u(shoot), off: u(off), ids: ids.join('') });
  }
  const bitsOf = v => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; };
  const LIB_CLOSE = 5;                       // stricter than the 7 used for one client's own photos
  // The library photo this look belongs to, if any (never the photo being searched or its shoot).
  async function libMatch(look, notId) {
    if (!look || look.length !== 16 || plainLook(look)) return null;
    const L = await libLooks();
    const a = parseInt(look.slice(0, 8), 16) >>> 0, b = parseInt(look.slice(8), 16) >>> 0;
    const notShoot = notId ? textNum(shootKey({ id: notId, name: notId.split('/').pop() })) : -1;
    let best = -1, bd = 99;
    for (let i = 0; i < L.n; i++) {
      const d = bitsOf((L.a[i] ^ a) >>> 0) + bitsOf((L.b[i] ^ b) >>> 0);
      if (d < bd && L.shoot[i] !== notShoot && L.id(i) !== notId) { bd = d; best = i; if (!d) break; }
    }
    return best >= 0 && bd <= LIB_CLOSE ? { photo: L.id(best), dist: bd } : null;
  }
  const hamming = (a, b) => { let n = 0; for (let i = 0; i < 16; i += 8) { let v = (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0; while (v) { n += v & 1; v >>>= 1; } } return n; };
  // 2026-12-23 (after Ben's manta rays, library and Sun photos counted as one photo): the small look
  // alone never makes a double any more. A bright middle that fades to the sides gives nearly the same
  // look for any picture. Now a photo is a double (left to its other version's search) only when
  // the two files are the same file, or the real photo check said Same photo for the two (dblOk).
  // A pair that only looks alike waits in "dblPend" for doublesStep below, and both photos stay in
  // line to be searched meanwhile. That also puts back every double the look alone had made.
  const DBL_TRIES = 4;                       // look-alikes checked for one photo before it counts as its own
  const findDoubles = () => heavy('findDoublesHere', [], findDoublesHere);
  async function findDoublesHere() {
    // Photos get their "look" together with their fingerprint, so the fingerprint list holds
    // every photo that can be compared (a small part of a big library).
    const all = (await tx('photos', 'readonly', o => o.index('hash').getAll())).filter(p => p.look && p.look.length === 16 && !p.gone);
    const byClient = new Map(), breathe = breather();
    for (const p of all) { const l = byClient.get(p.client); if (l) l.push(p); else byClient.set(p.client, [p]); }
    const want = new Map(), pend = [];
    for (const list of byClient.values()) {
      list.sort((a, b) => (a.order - b.order) || a.rel.localeCompare(b.rel));
      const mains = [], mainIds = new Set(), byHash = new Map();
      for (const p of list) {
        await breathe();
        if (p.notDouble) continue;
        const a = parseInt(p.look.slice(0, 8), 16) >>> 0, b = parseInt(p.look.slice(8), 16) >>> 0, shape = p.w && p.h ? p.w / p.h : 0;
        let main = byHash.get(p.hash) || (mainIds.has(p.dblOk) ? p.dblOk : null);
        const no = p.dblNo || [];
        if (!main && no.length < DBL_TRIES) {
          let near = null, bd = 6;
          for (const m of mains) {
            const d = bitsOf((m.a ^ a) >>> 0) + bitsOf((m.b ^ b) >>> 0);
            if (d < bd && Math.abs(shape - m.shape) < 0.35 && !no.includes(m.id)) { bd = d; near = m.id; }
          }
          if (near) pend.push([p.id, near]);
        }
        if (!main) { mains.push({ id: p.id, a, b, shape }); mainIds.add(p.id); byHash.set(p.hash, p.id); }
        if ((p.doubleOf || null) !== main) want.set(p.id, main);
      }
    }
    // Read again just before saving: a search may have finished one of them meanwhile.
    const put = [], ids = [...want.keys()];
    let back = 0;
    for (let i = 0; i < ids.length; i += 500) {
      const part = (await DB.getMany('photos', ids.slice(i, i + 500))).filter(Boolean);
      for (const p of part) { if (p.doubleOf && !want.get(p.id)) back++; p.doubleOf = want.get(p.id); put.push(p); }
      await DB.putMany('photos', part);
    }
    await meta.set('dblPend', pend.slice(0, 20000));
    if (back) stat('doubles.back', back);
    if (put.length) { queueDirty(); COVER = null; COVER_DIRTY = true; }
    return put.length;
  }
  // The real photo check for photos that only look alike, a few at a time (runner.js). Uses the
  // small previews kept on this computer, so nothing is read from Google Drive.
  // check(photo, pics, blob) = PP_WATCH.matchPics. Returns { done, left }.
  async function doublesStep(check, n = 6) {
    return navigator.locks.request('pp-doubles', { ifAvailable: true }, async lock => {
      const list = lock ? (await meta.get('dblPend').catch(() => null)) || [] : [];
      if (!list.length) return { done: 0, left: 0 };
      const part = list.slice(0, n), blobOf = async p => { const t = p.thumb || (p.th ? await pics.fresh(p.id) : ''); return /^data:image/.test(t) ? (await fetch(t)).blob() : null; };
      let done = 0, more = false;
      for (const [id, mainId] of part) {
        const [p, m] = await DB.getMany('photos', [id, mainId]);
        if (!p || !m || p.gone || m.gone || p.notDouble || p.doubleOf || m.doubleOf || (p.dblNo || []).includes(mainId)) { more = more || !!(p && m && m.doubleOf); continue; }
        let r = null;
        try { const [a, b] = [await blobOf(m), await blobOf(p)]; if (a && b) r = await check(m, [{ img: '', blob: b }], a); } catch (e) { /* no preview: both stay in line */ }
        if (!r || !r.n) { stat('doubles.noCheck'); continue; }
        const now = await DB.get('photos', id);
        if (!now || now.notDouble || now.doubleOf) continue;
        done++;
        if (r.hit && r.hit.v === 'same') { now.dblOk = mainId; now.doubleOf = mainId; stat('doubles.same'); }
        else { now.dblNo = [...(now.dblNo || []), mainId].slice(-DBL_TRIES); more = true; stat('doubles.notSame'); }
        await DB.put('photos', now);
      }
      if (done) queueDirty(true);
      const left = list.length - part.length;
      await meta.set('dblPend', list.slice(part.length));
      if (more) DBL_AGAIN = true;
      if (!left && DBL_AGAIN) { DBL_AGAIN = false; await findDoubles(); return { done, left: ((await meta.get('dblPend')) || []).length }; }   // the next look-alike of a photo whose first one was another photo
      return { done, left };
    });
  }
  let DBL_AGAIN = false;
  async function doublesOf(photo) {
    const mainId = photo.doubleOf || photo.id;
    const all = await DB.photosOf(photo.client);
    return all.filter(p => p.id === mainId || p.doubleOf === mainId);
  }
  // The same for the copy window, on a big library (2026-12-24, Ben: "takes almost 2 seconds").
  // doublesOf reads every photo of the client, tens of thousands for some, each time a copy opened.
  // Here the few photos that are doubles are listed once, beside the page. null = the list is still
  // being made: the window opens without that line, and `later` runs when it is known.
  let DBL = null, DBL_P = null;
  async function doublesAll() {
    const out = [];
    await DB.each('photos', part => { for (const p of part) if (p.doubleOf) out.push([p.id, p.doubleOf]); });
    return out;
  }
  function doublesList() {
    if (!DBL_P) {
      const p = DBL_P = heavy('doublesAll', [], doublesAll).then(l => {
        const m = new Map(); for (const [id, main] of l) { if (!m.has(main)) m.set(main, []); m.get(main).push(id); }
        if (DBL_P === p) { DBL = { at: Date.now(), m }; DBL_P = null; }
      }, e => { if (DBL_P === p) DBL_P = null; throw e; });
    }
    return DBL_P;
  }
  const doublesDrop = () => { DBL = null; DBL_P = null; };
  async function doublesWarm() { if (!DBL && await heavyOn()) await doublesList(); }
  async function doublesQuick(photo, later) {
    if (!await heavyOn()) return doublesOf(photo);
    if (!DBL || Date.now() - DBL.at > 10 * 60000) { const first = !DBL; doublesList().then(() => { if (first && later) later(); }).catch(() => {}); }
    if (!DBL) return null;
    const main = photo.doubleOf || photo.id, ids = DBL.m.get(main) || [];
    if (!ids.length) return [];
    return (await DB.getMany('photos', [...new Set([main, ...ids])].sort())).filter(p => p && (p.id === main || p.doubleOf === main));
  }

  // ---------------------------------------------------------------- which photo next
  // 1 High priority (next, then every 3 days) · 2 priority clients · 3 newest photos ·
  // 4 Popular and stolen before (every 7 days) · 5 everything else · quiet photos last.
  const ageDays = iso => iso ? (Date.now() - Date.parse(iso)) / DAY : Infinity;
  function monthsOld(p, now = new Date()) {
    const y = p.year || p.exifY, q = p.year ? p.quarter : p.exifQ;     // 4.42: EXIF date when the folders have none
    if (!y) return 999;
    const m = (now.getFullYear() - y) * 12 + now.getMonth() - ((q || 4) * 3 - 1);
    return Math.max(0, m);
  }
  // POOL photos (court photos shared with other papers, named like 10.29.26_POOL_Subject_Name.jpg)
  // may be used by others on purpose, so they are never searched. Rename without POOL to search.
  const isPool = name => /(^|[_\s.-])POOL([_\s.-]|$)/.test(String(name || ''));
  function plan(p, client) {
    if (isPool(p.name)) return { tier: 7, due: false, pool: true };
    // Stopped by hand ("Stop searching this photo", the team lead 4.52): never searched by Keep searching or
    // Daily batch until someone turns it back on. Its copies found so far stay.
    if (p.stopped) return { tier: 7, due: false, stopped: true };
    // Smart big shoots: a resting frame has no search of its own (a quick look once a year).
    if (resting(p, client)) return { tier: 7, due: false, resting: true, yearly: ageDays(p.lastSearched > (p.quickAt || '') ? p.lastSearched : p.quickAt) > 365 };
    // A woken shoot or set (Wake this shoot, or a copy found for one of its frames): every frame once.
    if (p.woke && p.woke > (p.lastSearched || '')) return { tier: 0, due: true, hot: true };
    const since = ageDays(p.lastSearched);
    if (p.retry) return { tier: 0, due: true };                       // "Try again" on the Skipped photos page
    // A photo that could not be opened is tried again every 3 months (never, if it is a kind
    // of file that can't be searched).
    if (p.unreadable) return { tier: 6, due: p.skip !== 'type' && since > 90, quiet: true };
    if (p.flag === 'hi' && (since > 3 || !p.lastSearched || (p.flagged && p.flagged > (p.lastSearched || '')))) return { tier: 0, due: true };
    // 4.42 hot shoot: a photo from the same shoot as one just marked Stolen goes next (once).
    if (p.hot && p.hot > (p.lastSearched || '')) return { tier: 0, due: true, hot: true };
    // 4.42 new photo fast lane: a photo that arrived in Drive (not in the first big read) is
    // searched within the hour, then again 3, 7 and 14 days after its first search.
    if (p.fresh && !p.lastSearched) return { tier: 0, due: true, fresh: true };
    // A photo the old look back (4.168, gone since the Breaking News search went) found in the paper and
    // that was never searched goes near the front.
    if (p.paper && !p.lastSearched) return { tier: 1, due: true, paper: true };
    if (p.fresh && p.firstAt) {
      const a = ageDays(p.firstAt), cp = [14, 7, 3].find(d => a >= d);
      if (a <= 30 && cp && Date.parse(p.lastSearched) < Date.parse(p.firstAt) + (cp - 0.5) * DAY) return { tier: 1, due: true, fresh: true };
    }
    const quiet = p.empty >= 10 ? 90 : p.empty >= 5 ? 30 : 0;
    if (quiet && !p.flag) return { tier: 6, due: since > quiet, quiet: true };
    if ((p.flag === 'pop' || p.stolen > 0 || p.published) && since > 7) return { tier: 3, due: true };
    const age = monthsOld(p);
    const every = age <= 3 ? 30 : age <= 12 ? 180 : 365;
    const due = !p.lastSearched || since > every;
    if (client && client.priority) return { tier: 1, due: due || (since > 7 && age <= 3) };
    return { tier: age <= 3 ? 2 : 4, due };
  }
  let QUEUE = null, QUEUE_AT = 0, HOT = [], BY_YEARS = false, FIRST = [], QUICKED = new Set(), REST_Q = [], REST_TURN = 0, SIDE = null, STAR_N = 0;
  // 2026-12-09 (team stats: a 450,000-photo library rebuilt this list about 450 times a day, 14 s
  // and over a gigabyte of memory each time, about 1.8 hours a day): a quiet change (one photo
  // was just searched, answered or dated) no longer throws the list away. next() already skips a
  // photo searched since the list was made (STALE remembers it), so the list is only made again
  // 10 minutes after the first quiet change, every hour, or at once for a loud change below.
  let QUEUE_SOFT = 0, STALE = new Set();
  const QUEUE_SOFT_MS = 10 * 60000;
  // quiet = only this page's list. Otherwise every page rebuilds its list (flags, clients or
  // folders changed).
  let LINE_N = 0;           // goes up when the list is thrown away, so one being made then is not kept
  function dropLine() { QUEUE = null; LINE_N++; }
  function queueDirty(quiet) {
    if (quiet) { if (QUEUE && !QUEUE_SOFT) QUEUE_SOFT = Date.now(); heavyTell('queueDirty', true); return; }
    dropLine(); heavyTell('resetQueue'); api.storage.local.set({ fcQueueDirty: Date.now() }).catch(() => {});
  }
  function resetQueue() { dropLine(); heavyTell('resetQueue'); }
  const queueOld = () => !QUEUE || Date.now() - QUEUE_AT > 3600000 || (QUEUE_SOFT && Date.now() - QUEUE_SOFT > QUEUE_SOFT_MS);
  // Searched at least once (a photo that could not be opened does not count).
  const searchedOnce = p => (p.searches || 0) > 0 || (!!p.lastSearched && !p.unreadable);
  // Can never be searched as it is: POOL photos, and files that would not open.
  const cantSearch = p => isPool(p.name) || !!p.unreadable;
  async function buildQueue() {
    const t0 = Date.now(), n0 = LINE_N;
    QUEUE_SOFT = 0;
    const clients = new Map((await DB.all('clients')).map(c => [c.name, c]));
    // Speed (2026-12-23): read and gone through in parts, so no PageProof tab freezes meanwhile, and
    // only the photos that can be in the line stay in memory, without their long texts (folder,
    // file info, fingerprint). A 550,000-photo library took over half a gigabyte here.
    const photos = [], breathe = breather();
    const out = [], fresh = new Map(), waitBurst = [], quicked = new Set(), restQ = [], parkQ = [];
    const k = await keep();
    // Every shoot gets a first look (big batch #1): how many photos of each shoot had a search.
    const shotIn = new Map();
    // Shoots looked at (big batch #1), for the Progress tab: shoots of searched clients with at
    // least one photo searched once.
    const allShoots = new Set(), looked = new Set();
    let nth = 0, nAll = 0;
    const turnOf = new Map();                         // client -> its last first search, last quick look, photos searched once
    await DB.each('photos', part => { nAll += part.length; for (const p of part) {
      if (p.gone) continue;
      const once = searchedOnce(p), c = clients.get(p.client), on = !!c && c.searching === true && !p.doubleOf;
      if (!once && !on) continue;
      const sk = shootKey(p);
      if (once) shotIn.set(sk, (shotIn.get(sk) || 0) + 1);
      if (!on) continue;
      const tn = turnOf.get(c.name) || { at: '', quickAt: '', n: 0 };
      if ((p.firstAt || '') > tn.at) tn.at = p.firstAt;
      if ((p.quickAt || '') > tn.quickAt) tn.quickAt = p.quickAt;
      if (once) tn.n++;
      turnOf.set(c.name, tn);
      const cant = cantSearch(p);
      if (!cant) { allShoots.add(sk); if (once) looked.add(sk); }
      if (p.stopped) continue;
      // Smart big shoots: a resting frame never joins the lines; once a year it gets a quick look.
      if (resting(p, c, k)) { if (!cant && plan(p, c).yearly) restQ.push(p.id); continue; }
      const { rel, folder, look, info, hash, thumb, th, extra, w, h, size, cam, lookV, infoV, lookFrom, lum, sharp, setN, ...slim } = p;
      slim.client = c.name;                            // one shared text instead of one per photo
      photos.push(slim);
    } });
    // Search fewer photos: the first photos of each shoot, and the photos that wait until the end.
    const few = await fewSort(photos, clients, k).catch(e => { console.warn('PageProof search fewer photos:', e); return null; });
    for (const p of photos) {
      if (!(++nth % 500)) await breathe();
      const c = clients.get(p.client);
      // Never searched yet: the "every photo once" line (4.10).
      // 4.42 bursts: a frame that looks almost the same as one already searched (with nothing found)
      // waits until every other photo has had its first search.
      if (!searchedOnce(p) && !cantSearch(p) && p.quickAt) quicked.add(p.id);
      if (few && few.parked.has(p.id)) { parkQ.push(p); continue; }
      if (!searchedOnce(p) && !cantSearch(p)) { if (p.burstWait && !(few && few.early.has(p.id))) { waitBurst.push(p); continue; } if (!fresh.has(p.client)) fresh.set(p.client, []); fresh.get(p.client).push(p); }
      const pl = plan(p, c);
      // Only photos that are due. (Photos that are not due used to sit at the end of the line,
      // so once everything due was done, quiet photos, photos searched last week and TIFF/HEIC
      // files that can never be searched were tried anyway, one after another.)
      if (!pl.due) continue;
      out.push({ id: p.id, tier: pl.tier, order: p.order || 0, last: p.lastSearched || '', ...(pl.paper ? { must: 1 } : {}), ...(p.stolen > 0 ? { st: 1 } : {}) });
    }
    // Inside each tier: never searched first, then newest folders, then searched longest ago.
    out.sort((a, b) => a.tier - b.tier || (!!a.last - !!b.last) || b.order - a.order || a.last.localeCompare(b.last));
    QUEUE = out; QUEUE_AT = t0; STALE = new Set();
    // Search pick 2 (2026-12-23): the weekly re-searches (Stolen before, Popular, Published) in a line of
    // their own, photos with a Stolen copy first, then searched longest ago. They sat behind every
    // never-searched newest photo, so they never came up (4 repeats in 2,510 searches).
    HOT = out.filter(q => q.tier === 3 && q.last).sort((a, b) => (b.st || 0) - (a.st || 0) || a.last.localeCompare(b.last)).map(q => q.id);
    const good = await goodYears(k).catch(() => null);
    BY_YEARS = !!(good && good.size);
    STAR_N = [...fresh].reduce((a, [n, l]) => a + (clients.get(n).priority ? l.length : 0), 0);   // the ★ clients' photos are the first part of FIRST
    SIDE = sideLine(fresh, clients, turnOf, shotIn, few ? few.early : undefined, good);
    FIRST = firstLine(fresh, clients, shotIn, few ? few.early : undefined, good).concat([waitBurst, parkQ].flatMap(l => l.sort((a, b) => (b.order || 0) - (a.order || 0)).map(p => p.id)));
    QUICKED = quicked; REST_Q = restQ;
    api.storage.local.set({ fcShoots: { at: Date.now(), total: allShoots.size, looked: looked.size } }).catch(() => {});
    perf('searchLine', Date.now() - t0, nAll);
    if (n0 !== LINE_N) QUEUE = null;      // something changed meanwhile: used this once, then made again
    return out;
  }
  // The never-searched line: ★ priority clients first, then the clients take turns (one photo
  // each, round and round) so no client stays at 0% while another finishes. Newest photos first
  // inside each client.
  // Random years : inside each client, 2 of every 3 first searches are its newest photos
  // and 1 comes from a randomly picked older year, so every year gets looked at from the start.
  const yearOfP = p => p.year || p.exifY || 0;
  function mixYears(list, rnd = Math.random) {
    const years = new Map();
    for (const p of list) { const y = yearOfP(p); if (!years.has(y)) years.set(y, []); years.get(y).push(p); }
    if (years.size < 2) return list;
    const used = new Set(), out = [];
    let ni = 0;
    const nextNew = () => { while (ni < list.length && used.has(list[ni].id)) ni++; return list[ni]; };
    while (out.length < list.length) {
      let p = null;
      if (out.length % 3 === 2) {
        const head = nextNew(), hy = head ? yearOfP(head) : null;
        const left = [...years.entries()].filter(([y, l]) => y !== hy && l.some(o => !used.has(o.id)));
        if (left.length) { const [, l] = left[Math.floor(rnd() * left.length)]; p = l.find(o => !used.has(o.id)); }
      }
      p = p || nextNew();
      if (!p) break;
      used.add(p.id); out.push(p);
    }
    return out;
  }
  // (4.49 follow-up): with many clients taking turns, each client's own 1-in-3 older pick
  // came too late, so a batch of 10 was all this year. Now the whole line mixes: after every 2
  // newest photos comes 1 random photo (any spot, not just the newest) from a random older year
  // of a random client. Only the first part of the line is mixed (that is what gets searched).
  function mixLine(list, rnd = Math.random, upto = 6000) {
    const head = list.slice(0, upto), rest = list.slice(upto);
    const buckets = new Map(); // client -> Map(year -> [photos])
    for (const p of head) {
      if (!buckets.has(p.client)) buckets.set(p.client, new Map());
      const ys = buckets.get(p.client), y = yearOfP(p);
      if (!ys.has(y)) ys.set(y, []);
      ys.get(y).push(p);
    }
    const used = new Set(), out = [];
    let ni = 0;
    const nextNew = () => { while (ni < head.length && used.has(head[ni].id)) ni++; return head[ni]; };
    const live = l => { while (l.length && used.has(l[l.length - 1].id)) l.pop(); return l.length > 0; };
    while (out.length < head.length) {
      let p = null;
      if (out.length % 3 === 2) {
        const nw = nextNew(), cands = [];
        for (const [c, ys] of buckets) {
          // A client's "newest" year is the year of its next newest photo; the other years are older.
          let top = null;
          for (const [y, l] of ys) if (live(l) && (top === null || y > top)) top = y;
          for (const [y, l] of ys) if (y !== top && l.length) cands.push(l);
        }
        for (let t = 0; !p && cands.length && t < 40; t++) {
          const l = cands[Math.floor(rnd() * cands.length)];
          if (!l.length) continue;
          const i = Math.floor(rnd() * l.length), q = l[i];
          l[i] = l[l.length - 1]; l.pop();
          if (!used.has(q.id)) p = q;
        }
      }
      p = p || nextNew();
      if (!p) break;
      used.add(p.id); out.push(p);
    }
    return out.concat(rest);
  }
  // Every shoot gets a first look (big batch #1, 2026-12-01). A shoot = one folder (and one day
  // in the file name when a folder holds several days). Copies usually come from a few shoots, so
  // inside each client the never-searched line first takes SHOOT_LOOK photos of every shoot that
  // has had fewer searches than that, newest shoots first, then the rest. A first search that
  // finds the same photo heats its shoot (heatShoot), so the rest of that shoot goes next.
  const SHOOT_LOOK = 2;
  function shootKey(p) { const d = p.day ? '' : dayInName(p.name); return folderOf(p.id) + '|' + (p.day || d || ''); }
  function shootFirst(list, shotIn = new Map()) {
    const seen = new Map(), first = [], rest = [];
    for (const p of list) {
      const k = shootKey(p), had = (shotIn.get(k) || 0) + (seen.get(k) || 0);
      if (had < SHOOT_LOOK) { first.push(p); seen.set(k, (seen.get(k) || 0) + 1); } else rest.push(p);
    }
    return first.concat(rest);
  }
  // ---- Search fewer photos (2026-12-21, Ben's picks 1-10): for a client it is turned on for, the first
  // 3, 5 or 8 photos of each shoot of 10 or more (spread over the different people or moments in it)
  // are searched first. If one of them has a copy, the rest of the shoot is searched like before. If
  // none has, the rest is PARKED: searched after everything else, never dropped. 1 in 10 parked shoots
  // is searched in full anyway, to check the rule still holds (Tools › Search fewer photos).
  // Saved as meta 'fewer': { k, on: { client: { k, at } }, worth: { copy id: 1 | 0 } }. Nothing is
  // written on the photos: what is parked is worked out each time the line is made.
  const FEW = { from: 10, check: 10, ks: [8, 5, 3], sure: 85 };
  async function fewer() { const f = (await meta.get('fewer')) || {}; return { k: FEW.ks.includes(+f.k) ? +f.k : 5, on: f.on || {}, worth: f.worth || {} }; }
  // k = 3, 5 or 8 (on), 0 (off).
  async function setFewer(names, k) {
    const f = await fewer();
    for (const n of [].concat(names)) { if (FEW.ks.includes(+k)) f.on[n] = { k: +k, at: (f.on[n] && f.on[n].at) || new Date().toISOString() }; else delete f.on[n]; }
    await meta.set('fewer', f); queueDirty(); backupSoon();
    return f;
  }
  async function setFewerPart(part) { const f = { ...(await fewer()), ...part }; await meta.set('fewer', f); if (part.on) queueDirty(); backupSoon(); return f; }
  // A copy that counts: answered Stolen or Licensed, or not removed and 85% or more lines up.
  const sureCopy = c => c.status === 'stolen' || c.status === 'licensed' || (c.status !== 'removed' && +c.pct >= FEW.sure);
  // Who or what a photo shows, from its file name: "06.03.26_Awards_Jane Doe_1234.jpg" and
  // "06.03.26_Awards_Jane Doe_1235.jpg" show the same. Camera names (DSC_1234) are all one group.
  function subjectOf(name) {
    let s = String(name || '').replace(/\.\w+$/, '').replace(/^\s*(\d{1,2}[._-]\d{1,2}[._-]\d{2,4}|\d{8}|\d{6})[\s._-]*/, '');
    s = s.replace(/__?[A-Z0-9]*\d{3,}.*$/, '');
    if (s.includes('_')) s = s.replace(/_[A-Za-z]+$/, '');
    return s.replace(/[\s._-]*\d+$/, '').replace(/^[ _.-]+|[ _.-]+$/g, '').toLowerCase().split(',')[0];
  }
  // One shoot for this rule. A folder whose file names have no date often holds many jobs, so there the
  // first word of the name (or a date written as 20260603) splits it too: five photos would never do
  // for a whole year of work. When in doubt the parts get smaller, and small shoots are searched in full.
  function fewKey(p) {
    const k = shootKey(p); if (!k.endsWith('|')) return k;
    const n = String(p.name || ''), d = /^\s*(\d{8}|\d{6})(?=[\s._-])/.exec(n);
    return k + (d ? d[1] : n.replace(/\.\w+$/, '').split(/[_\d]/)[0].trim().toLowerCase());
  }
  // "Search this shoot in full": every photo of it goes to the front of the line, once.
  async function fewOpen(photoId) {
    const p = await DB.get('photos', photoId); if (!p) return 0;
    const k = fewKey(p), at = new Date().toISOString(), ps = (await DB.prefix('photos', folderOf(p.id))).filter(o => !o.gone && o.client === p.client && !searchedOnce(o) && fewKey(o) === k);
    for (const o of ps) o.woke = at;
    await DB.putMany('photos', ps); queueDirty(); touch('photos');
    return ps.length;
  }
  const fewHash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  // The next `need` photos to search in a shoot: one of each subject before a second of any, and
  // evenly spread through each subject's photos. had = photos of the shoot already searched.
  // rnd (0 to 1) is only for the replay, which tries many different first photos.
  function pickFirst(ps, need, had = [], rnd = null) {
    const m = new Map();
    for (const p of ps) { const k = subjectOf(p.name); if (!m.has(k)) m.set(k, { k, ps: [], had: 0, take: 0, o: rnd ? rnd() : fewHash(k) }); m.get(k).ps.push(p); }
    for (const p of had) { const g = m.get(subjectOf(p.name)); if (g) g.had++; }
    const gs = [...m.values()].sort((a, b) => a.o - b.o);
    for (let i = Math.min(need, ps.length); i > 0; i--) {
      let g = null;
      for (const x of gs) if (x.take < x.ps.length && (!g || x.had + x.take < g.had + g.take)) g = x;
      g.take++;
    }
    const out = [];
    for (const g of gs) {
      if (!g.take) continue;
      const l = g.ps.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true })), at = rnd ? rnd() : 0.5;
      for (let j = 0; j < g.take; j++) out.push(l[Math.min(l.length - 1, Math.floor((j + at) * l.length / g.take))]);
    }
    return out;
  }
  // 1 in 10 shoots, always the same ones, is searched in full to check the rule.
  const fewCheck = key => fewHash('check|' + key) % FEW.check === 0;
  // A photo the rule leaves alone: you asked for it, or something was already found for it.
  const fewForced = p => !!(p.flag || p.retry || p.likelyHand || p.published || p.copies > 0 && !searchedOnce(p) || (p.hot && p.hot > (p.lastSearched || '')) || (p.woke && p.woke > (p.lastSearched || '')));
  // Photos of a shoot that count: they can be searched and are not resting in a look-alike set.
  const fewCounts = (p, c, k) => !(p.gone || p.doubleOf || p.stopped || cantSearch(p) || resting(p, c, k));
  // One shoot under the rule. hit = one of its searched photos has a copy.
  //   small (under 10 photos) | hit | first (its first photos still to search) | check | parked
  function fewShoot(ps, k, hit, key) {
    if (ps.length < FEW.from) return { state: 'small', early: [], parked: [] };
    if (hit) return { state: 'hit', early: [], parked: [] };
    const had = ps.filter(searchedOnce), left = ps.filter(p => !searchedOnce(p)), free = left.filter(p => !fewForced(p));
    if (had.length >= k) return fewCheck(key) ? { state: 'check', early: [], parked: [] } : { state: 'parked', early: [], parked: free };
    const early = pickFirst(free, k - had.length, had), e = new Set(early);
    return { state: 'first', early, parked: free.filter(p => !e.has(p)) };
  }
  // For the search line: which never-searched photos go first and which are parked.
  async function fewSort(photos, clients, k) {
    const f = await fewer(), early = new Set(), parked = new Set();
    if (!Object.keys(f.on).length) return null;
    const sure = new Set(), shoots = new Map();
    await DB.each('copies', part => { for (const c of part) if (f.on[c.client] && sureCopy(c)) sure.add(c.photo); });
    for (const p of photos) {
      const c = clients.get(p.client);
      if (!f.on[p.client] || !c || c.searching !== true || !fewCounts(p, c, k)) continue;
      const key = p.client + '|' + fewKey(p);
      if (!shoots.has(key)) shoots.set(key, { ps: [], hit: false });
      const s = shoots.get(key); s.ps.push(p); if (p.stolen > 0 || sure.has(p.id)) s.hit = true;
    }
    for (const [key, s] of shoots) { const r = fewShoot(s.ps, f.on[s.ps[0].client].k, s.hit, key); for (const p of r.early) early.add(p.id); for (const p of r.parked) parked.add(p.id); }
    return { early, parked };
  }
  // One client's never-searched photos in order. Smart big shoots: likely frames (edited, captioned,
  // picked...) go first.
  function clientLine(list, shotIn, early = new Set()) {
    const l = shootFirst(list.sort((a, b) => (b.order || 0) - (a.order || 0)), shotIn);
    const m = l.filter(p => likelyOf(p).length).concat(l.filter(p => !likelyOf(p).length));
    return early.size ? m.filter(p => early.has(p.id)).concat(m.filter(p => !early.has(p.id))) : m;
  }
  function firstLine(fresh, clients, shotIn, early = new Set(), good = null) {
    const turns = names => {
      const lists = names.map(n => clientLine(fresh.get(n), shotIn, early));
      const ps = [];
      for (let i = 0, any = true; any; i++) { any = false; for (const l of lists) if (i < l.length) { ps.push(l[i]); any = true; } }
      return (good && good.size ? mixGood(ps, good) : mixLine(ps)).map(p => p.id);
    };
    const names = [...fresh.keys()].sort();
    const pri = names.filter(n => clients.get(n) && clients.get(n).priority);
    return turns(pri).concat(turns(names.filter(n => !pri.includes(n))));
  }
  // Clients without a ★ (Ben 2026-12-29): the ★ clients' tens of thousands of photos all came first,
  // so a client without a ★ waited months for its first search. Now 1 in SIDE_SHARE first searches
  // goes to them, always to the client that has waited longest since its last one. The line is made
  // again every few minutes, so whose turn it is comes from the photos' own dates, not from a place
  // in the line. Only needed while both kinds of client have photos left (null otherwise).
  const SIDE_SHARE = 5;
  function sideLine(fresh, clients, turnOf, shotIn, early, good) {
    const names = [...fresh.keys()].sort(), star = n => !!(clients.get(n) && clients.get(n).priority);
    const rest = names.filter(n => !star(n));
    if (!rest.length || rest.length === names.length) return null;
    return rest.map(n => {
      const list = clientLine(fresh.get(n), shotIn, early), t = turnOf.get(n) || { at: '', quickAt: '', n: 0 };
      const ids = (good && good.size ? mixGood(list, good) : mixLine(list)).slice(0, 500).map(p => p.id);
      // The year mix repeats every 3 photos: carry on where this client's last search left it.
      const at = t.n % 3;
      if (at && at < ids.length) ids.unshift(ids.splice(at, 1)[0]);
      return { ids, at: t.at, quickAt: t.quickAt };
    });
  }
  // Picks for one call of pickLine. take() counts one first search, and gives the id of a photo of a
  // client without a ★ when it is their turn (null = the normal line). real = searched now (not a
  // look ahead or a batch), so the turn is remembered.
  async function sideTurns(quick, real) {
    const line = SIDE, key = quick ? 'fcSideTurnQ' : 'fcSideTurn', by = quick ? 'quickAt' : 'at';
    if (!line) return { take: () => null, save: () => {} };
    let n = real ? ((await api.storage.local.get(key))[key] || 0) : 0, moved = false;
    const last = new Map(line.map(c => [c, c[by]]));
    return {
      // i = how far the normal line is: once the ★ clients' part is done, everyone just takes turns.
      take(used, i) {
        if (i >= STAR_N) return null;
        moved = true;
        if (n % SIDE_SHARE !== SIDE_SHARE - 1) { n++; return null; }
        for (const c of line.slice().sort((a, b) => (last.get(a) < last.get(b) ? -1 : last.get(a) > last.get(b) ? 1 : 0))) {
          const id = c.ids.find(x => !used.has(x) && !(quick && QUICKED.has(x)));
          if (!id) continue;
          n++; last.set(c, new Date().toISOString() + String(n).padStart(6, '0'));
          if (real) c[by] = last.get(c);
          return id;
        }
        return null;
      },
      save() { if (real && moved) api.storage.local.set({ [key]: n % (SIDE_SHARE * 1000) }).catch(() => {}); },
    };
  }
  // Years that find copies (improvement pick 9, 2026-12-22). For each photo year: how many of its
  // photos had any search (a quick look counts, because quick looks take the photos in line, hit
  // or not) and how many of those have a real copy (Stolen, Licensed, or Same photo at 85% or more
  // that nobody removed). The good years are those within a quarter of the best one. A year with
  // under 50 photos looked at counts as good too, so it gets its chance.
  const YEAR_MIN = 50, YEAR_ALL = 300;
  const realCopy = c => c.status === 'stolen' || c.status === 'licensed' || (['new', 'later'].includes(c.status) && c.match === 'same' && c.pct >= 85);
  function yearRates(years) {
    const rows = Object.entries(years || {}).map(([y, [n, hit, never]]) => ({ y: +y, n, hit, never: never || 0, rate: n >= YEAR_MIN ? hit / n * 100 : null })).sort((a, b) => b.y - a.y);
    const known = rows.filter(r => r.rate != null && r.y), best = Math.max(0, ...known.map(r => r.rate));
    const enough = known.length >= 2 && best > 0 && rows.reduce((a, r) => a + r.n, 0) >= YEAR_ALL;
    for (const r of rows) r.good = enough && !!r.y && (r.rate == null || r.rate >= best * 0.75);
    return { rows, enough };
  }
  async function goodYears(k) {
    if ((k || await keep()).yearMix === 'newest') return null;
    const s = (await api.storage.local.get('fcYears')).fcYears;
    const r = yearRates(s && s.years);
    return r.enough ? new Set(r.rows.filter(x => x.good).map(x => x.y)) : null;
  }
  // The first-search line for those years: 1 newest photo, then 2 from the good years (a random
  // client and year each time, that year's photos in their usual order). Never-searched photos of
  // the other years follow after them.
  function mixGood(list, good, rnd = Math.random, upto = 6000) {
    const buckets = new Map(), used = new Set(), out = [];
    for (const p of list) { const y = yearOfP(p); if (!good.has(y)) continue; const b = p.client + '|' + y; if (!buckets.has(b)) buckets.set(b, { l: [], i: 0 }); buckets.get(b).l.push(p); }
    const live = [...buckets.values()];
    let ni = 0;
    const nextNew = () => { while (ni < list.length && used.has(list[ni].id)) ni++; return list[ni]; };
    const most = Math.min(upto, list.length);
    while (out.length < most) {
      let p = null;
      while (out.length % 3 && !p && live.length) {
        const at = Math.floor(rnd() * live.length), b = live[at];
        while (b.i < b.l.length && used.has(b.l[b.i].id)) b.i++;
        if (b.i < b.l.length) p = b.l[b.i++]; else { live[at] = live[live.length - 1]; live.pop(); }
      }
      p = p || nextNew();
      if (!p) break;
      used.add(p.id); out.push(p);
    }
    return out.concat(list.filter(p => !used.has(p.id)));
  }
  // The next n photos to search (skipping ids in "skip": already running or just done).
  // Every share-th search (1 in 3 unless changed) is a photo never searched before, until there
  // are none left. ⚑ High priority photos (and "Try again") always go first.
  // Search picks 1 and 2 (2026-12-23): when "Years that find copies" is on, EVERY first search comes from
  // that line (the other turns took the newest photo, so 74% of Google's picks were new photos). And 1
  // search in 10 goes to a photo whose weekly search is due (HOT above).
  // first = true (Daily batch set to "Never searched first"): never-searched photos first, then
  // the normal line.
  // 4.51.2 : a photo another search already has is never picked again. Two searches
  // started minutes apart (Daily batch "Next in line", then "Never searched first") both began
  // with the same photos: the first search was still checking its matches, and each page keeps
  // its own copy of the line for up to an hour, so neither knew. Now every pick leaves out
  // (1) photos in a search from the last day that are waiting, searching or being checked, and
  // (2) photos searched or quick-looked since this page made its line.
  let CLAIM = null;
  async function claimed() {
    if (CLAIM && Date.now() - CLAIM.at < 3000) return CLAIM.ids;
    const ids = new Set(), cut = Date.now() - DAY;
    // Photos a big search is still getting ready from Google Drive (its search isn't saved yet).
    try { const h = (await api.storage.local.get('fcHold')).fcHold; if (h && Date.now() - h.at < 15 * 60000) for (const id of h.ids || []) ids.add(id); } catch (e) { /* none */ }
    try {
      if (typeof RS_DB !== 'undefined') for (const j of await (RS_DB.since ? RS_DB.since('jobs', cut) : RS_DB.all('jobs'))) {
        if (!j || !Array.isArray(j.pics) || (Date.parse(j.created) || 0) < cut) continue;
        const live = !j.finished && !j.stoppedAt;
        for (const q of [...j.pics, ...(j.alike || [])]) {
          if (!q || !q.fcId || q.ingested) continue;
          const searched = q.runs && Object.values(q.runs).some(r => r && r.state === 'done');
          if (live || searched) ids.add(q.fcId);
        }
      }
    } catch (e) { /* no searches saved yet */ }
    CLAIM = { at: Date.now(), ids };
    return ids;
  }
  function claimReset() { CLAIM = null; heavyTell('claimReset'); }
  function next(n = 1, skip = new Set(), opts = {}) { return heavy('nextHere', [n, new Set(skip), opts], () => nextHere(n, skip, opts)); }
  async function nextHere(n = 1, skip = new Set(), opts = {}) {
    const used = new Set([...skip, ...STALE]);
    for (const id of await claimed()) used.add(id);
    for (const id of await laterIds()) used.add(id);   // Skipped for now (Keep searching › Now)
    const out = [];
    let stale = false, remade = false;
    for (let round = 0; round < 6 && out.length < n; round++) {
      const got = await pickLine(n - out.length, used, { ...opts, solo: n === 1 && !opts.first });
      if (!got.length) break;
      const since = new Date(QUEUE_AT || 0).toISOString();
      for (const p of got) {
        used.add(p.id);
        // Searched (or quick-looked) by another page since this line was made: skip it.
        if ((p.lastSearched || '') > since || (p.quickAt || '') > since || (p.alikeAt || '') > since) { stale = true; STALE.add(p.id); continue; }
        out.push(p); if (got.took) got.took();   // only a photo that is really searched counts as a turn
      }
      // Only photos searched since the list was made came up: make the list again, once.
      if (stale && out.length < n && round === 5 && !remade) { remade = true; QUEUE = null; round = -1; }
    }
    // A big search (Daily batch, New search) holds its photos while they are read from Drive.
    if (opts.hold && out.length) await api.storage.local.set({ fcHold: { at: Date.now(), ids: out.map(p => p.id) } }).catch(() => {});
    return out;
  }
  async function pickLine(n = 1, skip = new Set(), opts = {}) {
    const k = await keep();
    const share = [2, 3, 4].includes(k.firstShare) ? k.firstShare : 3;
    // Keep searching (one photo at a time) remembers whose turn it is between photos.
    const solo = opts.solo != null ? opts.solo : n === 1 && !opts.first;
    let turn = solo ? ((await api.storage.local.get('fcFirstTurn')).fcFirstTurn || 0) : 0;
    // The list is held in a variable of its own from here on (2026-12-23): a change elsewhere can throw
    // QUEUE away at any await, and picking from it then failed ("null, reading 'length'").
    const line = queueOld() ? await buildQueue() : QUEUE;
    const used = new Set(skip);
    let qi = 0, fi = 0;
    // 4.42 per-site lanes: Yandex and Bing's extra photos are re-searches only (photos searched
    // before, not ⚑ High, new or hot), so every first search still gets all three sites.
    // Speed-ups: the Yandex and Bing lane's quick looks. Photos never searched and never quick-
    // looked, in the same order as the first-search line (then re-searches, below).
    if (opts.quick) {
      const ids = [];
      // Google resting or off: ⚑ High priority photos (and "Try again") are not left waiting.
      if (opts.high) for (const q of line) { if (ids.length >= n || q.tier > 0) break; if (!used.has(q.id)) { ids.push(q.id); used.add(q.id); } }
      const side = await sideTurns(true, solo);
      for (let i = 0; i < FIRST.length; i++) {
        const id = FIRST[i];
        while (ids.length < n && !used.has(id) && !QUICKED.has(id)) { const o = side.take(used, i) || id; ids.push(o); used.add(o); }
        if (ids.length >= n) break;
      }
      // Smart big shoots safety net: every 4th quick look (once the never-searched are done) goes to
      // a resting frame whose yearly look is due.
      if (ids.length < n && REST_Q.length && REST_TURN++ % 4 === 0) for (const id of REST_Q) { if (ids.length >= n) break; if (!used.has(id)) { ids.push(id); used.add(id); } }
      if (ids.length) return Object.assign((await DB.getMany('photos', ids)).filter(Boolean), { took: side.save });
      opts = { ...opts, repeat: true };
    }
    if (opts.repeat) {
      const ids = [];
      for (const q of line) { if (ids.length >= n) break; if (q.tier > 0 && q.last && !used.has(q.id)) { ids.push(q.id); used.add(q.id); } }
      return (await DB.getMany('photos', ids)).filter(Boolean);
    }
    const nq = () => { while (qi < line.length && used.has(line[qi].id)) qi++; return line[qi]; };
    const nf = () => { while (fi < FIRST.length && used.has(FIRST[fi])) fi++; return FIRST[fi]; };
    let hi = 0;
    const nh = () => { while (hi < HOT.length && used.has(HOT[hi])) hi++; return HOT[hi]; };
    const hotAt = share === 2 ? 8 : 9;                 // with 1 in 2, the odd turns are the first searches
    const ids = [], side = await sideTurns(false, solo);
    while (ids.length < n) {
      const q = nq(), f = nf();
      if (!q && !f) break;
      let id;
      if (q && q.tier === 0) id = q.id;
      else if (!opts.first && turn % 10 === hotAt && nh()) { id = nh(); turn++; }
      else if (f && (opts.first || !q || turn % share === share - 1 || (BY_YEARS && !q.last && !q.must && q.tier < 5))) { id = side.take(used, fi) || f; turn++; }
      else { id = (!q.last && !q.must && side.take(used, fi)) || q.id; turn++; }
      used.add(id); ids.push(id);
    }
    if (solo && ids.length) api.storage.local.set({ fcFirstTurn: turn % 1200 }).catch(() => {});
    const got = [];
    for (const id of ids) { const p = await DB.get('photos', id); if (p) got.push(p); }
    got.took = side.save;
    return got;
  }
  // How up to date each group is ("Where the searches go").
  // Only one read of every photo runs at a time: two parts of a page asking at once share it.
  let COVER_P = null, COVER_LAST = null;
  function coverage() {
    if (COVER && Date.now() - COVER.at < 600000) return Promise.resolve(COVER.v);
    if (!COVER_P) COVER_P = coverAsk().finally(() => { COVER_P = null; });
    return COVER_P;
  }
  // 2026-11-30 (Keep searching was slow to open): Keep searching changes a photo every minute or
  // so, and each change made the next look read every photo again (seconds on a big library).
  // A page can now show the last numbers at once (kept up to a day, also across restarts) while
  // fresh ones are read in the background, at most every 90 seconds. onFresh is called when the
  // fresh numbers are in, so the page can draw them.
  // now = true (Clients and photos, 2026-12-23): never wait at all. The last numbers come back even
  // when they are old or something just changed, and null when there are none yet.
  async function coverageSoft(onFresh, now) {
    if (COVER && Date.now() - COVER.at < 600000) return COVER.v;
    let last = COVER_LAST;
    if (!last) {
      try { const s = (await api.storage.local.get('fcCoverLast')).fcCoverLast; if (s && s.v && s.v.first && (now || Date.now() - s.at < DAY)) last = COVER_LAST = s; } catch (e) { /* none kept */ }
    }
    if (!now && (!last || COVER_DIRTY)) return coverage();
    if (COVER_P || !last || COVER_DIRTY || Date.now() - last.at > 90000) coverage().then(v => { if (onFresh) onFresh(v); }).catch(() => {});
    return last ? last.v : null;
  }
  async function coverAsk() {
    COVER_DIRTY = false;
    let mine = false;
    const v = await heavy('coverRead', [], () => { mine = true; return coverRead(); });
    if (!mine) COVER = COVER_LAST = { at: Date.now(), v };
    return v;
  }
  async function coverRead() {
    COVER_DIRTY = false;
    const clients = new Map((await DB.all('clients')).map(c => [c.name, c]));
    const g = { hot: [0, 0], top: [0, 0], recent: [0, 0], year: [0, 0], older: [0, 0] };
    let quiet = 0, doubles = 0, total = 0;
    // Every photo searched at least once (4.10): per client [searched once, can be searched, can't].
    const first = { done: 0, total: 0, stopped: 0, cant: 0, pool: 0, broken: 0, week: 0, quick: 0, clients: {} };
    const weekAgo = new Date(Date.now() - 7 * DAY).toISOString();
    // Photo years (pick 9): [looked at, of those with a real copy, never searched].
    const years = {}, hitIds = new Set();
    if (inHeavy) await DB.each('copies', part => { for (const c of part) if (realCopy(c)) hitIds.add(c.photo); });
    else for (const c of await allCopies().catch(() => [])) if (realCopy(c)) hitIds.add(c.photo);
    await DB.each('photos', part => { for (const p of part) {
      if (p.gone) continue;
      if (p.doubleOf) { doubles++; continue; }
      const c = clients.get(p.client);
      if (!c || c.searching !== true) continue;
      if (p.stopped) { first.stopped++; continue; }
      // Smart big shoots: resting frames are counted apart (they have no search of their own).
      if (resting(p, c)) { first.rest = (first.rest || 0) + 1; (first.restBy = first.restBy || {})[p.client] = (first.restBy[p.client] || 0) + 1; continue; }
      total++;
      // [searched once (with Google), can be searched, can't, quick look or more (any site)]
      const fc = first.clients[p.client] = first.clients[p.client] || [0, 0, 0, 0];
      if (cantSearch(p)) { first.cant++; fc[2]++; if (isPool(p.name)) first.pool++; else first.broken++; }
      else { first.total++; fc[1]++; if (searchedOnce(p)) { first.done++; fc[0]++; } if (searchedOnce(p) || p.quickAt) { first.quick++; fc[3]++; }
        const yr = years[yearOfP(p)] = years[yearOfP(p)] || [0, 0, 0];
        if (searchedOnce(p) || p.quickAt) { yr[0]++; if (hitIds.has(p.id)) yr[1]++; }
        if (!searchedOnce(p)) yr[2]++; }
      if (p.firstAt && p.firstAt > weekAgo) first.week++;
      const since = ageDays(p.lastSearched), age = monthsOld(p);
      const k = p.flag === 'hi' ? 'top' : p.lastSearched && (p.stolen > 0 || p.flag === 'pop' || p.published) ? 'hot' : c && c.priority ? 'top' : age <= 3 ? 'recent' : age <= 12 ? 'year' : 'older';
      const ok = k === 'hot' ? since <= (p.flag ? 8 : p.empty >= 10 ? 91 : p.empty >= 5 ? 31 : 8) : k === 'top' ? since <= 7 : k === 'recent' ? since <= 30 : k === 'year' ? since <= 183 : since <= 365;
      g[k][1]++; if (ok) g[k][0]++;
      if (p.empty >= 5) quiet++;
    } });
    first.never = first.total - first.done;
    first.pri = [...clients.values()].filter(c => c.priority).map(c => c.name);
    await firstFinished(first.clients).catch(() => {});
    api.storage.local.set({ fcYears: { at: Date.now(), years } }).catch(() => {});
    COVER = COVER_LAST = { at: Date.now(), v: { groups: g, total, quiet, doubles, first } };
    api.storage.local.set({ fcCoverLast: COVER_LAST }).catch(() => {});
    // A small copy for Home, so Home never has to read every photo.
    api.storage.local.set({ fcFirst: { at: Date.now(), done: first.done, total: first.total, never: first.never, cant: first.cant, rest: first.rest || 0, week: first.week, pri: first.pri, clients: first.clients } }).catch(() => {});
    return COVER.v;
  }
  // A client just reached 100% (every photo searched at least once): a note for Home and the
  // weekly summary. New photos can take a client below 100% again; it gets a new note when it
  // gets back to 100%. The first time this runs, it only remembers where everyone is.
  async function firstFinished(per) {
    const was = (await meta.get('firstState')) || null, now = {}, notes = (await meta.get('firstNotes')) || [];
    let added = false;
    for (const [name, [d, t]] of Object.entries(per)) {
      now[name] = t > 0 && d >= t;
      if (was && now[name] && was[name] === false) { notes.unshift({ name, n: t, at: new Date().toISOString() }); added = true; }
    }
    await meta.set('firstState', now);
    if (added) { await meta.set('firstNotes', notes.slice(0, 50)); touch('firstNotes'); }
  }
  async function firstNotes() { return (await meta.get('firstNotes')) || []; }

  // ---------------------------------------------------------------- big shoots (Smart big shoots, 2026-12-03)
  // A client's big shoot (one folder, or one day inside a folder, with bigFrom+ photos) often has
  // hundreds of near-identical frames, and only about 1 in 500 is ever used. PageProof sorts each
  // big shoot into look-alike sets (frames a split second apart) and searches one LEAD frame per
  // set plus every LIKELY frame (edited, captioned, rated, cropped, renamed, in a Selects folder,
  // published). The other frames REST: no search of their own, only one quick Yandex + Bing look
  // a year. A copy found for a frame wakes its set. Nothing in Google Drive is ever changed: the
  // signs are read from the first 64 KB of each photo, the same read as the whole library check.
  const INFO_V = 1;
  const BIG_WORDS_LIKELY = ['Selects', 'Picks', 'Edited', 'Final', 'Sent', 'Delivered', 'Published'];
  const BIG_WORDS_REST = ['Outtakes', 'Rejects', 'Extras', 'Unedited'];
  const EDIT_APPS = /lightroom|photoshop|capture one|affinity|gimp|snapseed|darktable|luminar|dxo|on1 photo|pixelmator|acdsee|camera raw|capture nx|nx studio|digital photo professional|silkypix|exposure|photolab/i;
  // Camera-style file names (DSC_4093, IMG_1234, _MG_0042, DSCF1234, P1012345, Z72_1234...).
  const CAMERA_NAME = /^_?(?:IMG|DSC[FN]?|DSC|MG|DJI|GOPR|GX|PXL|MVIMG|SAM|DCIM|P\d{2,3}|[A-Z]{1,3}\d{1,2}[A-Z]?)[_-]?\d{3,}(?:[_-]\d+)?\.(?:jpe?g)$/i;
  const EDIT_NAME = /[-_ ](?:edit|edited|final|retouch(?:ed)?)(?:[-_ ]?\d+)?\.jpe?g$/i;
  // What the photographer did to a photo, from the start of its file (EXIF, XMP and IPTC):
  // { app, cap, rate, w, h, model }. Missing parts are left out.
  // "2026:11:22 14:03:11" -> milliseconds (camera clock, read as local time); 0 when unreadable.
  function exifTime(x) {
    const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(String(x || ''));
    if (!m || +m[1] < 1990) return 0;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
    return isNaN(d) ? 0 : d;
  }
  function fileInfo(buf) {
    const out = {};
    try {
      const v = new DataView(buf), n = v.byteLength;
      if (n < 12 || v.getUint16(0) !== 0xFFD8) return out;
      const txt = new TextDecoder('latin1').decode(new Uint8Array(buf));
      let o = 2;
      while (o + 4 <= n) {
        if (v.getUint8(o) !== 0xFF) break;
        const mk = v.getUint8(o + 1), len = v.getUint16(o + 2);
        if (mk === 0xDA || mk === 0xD9) break;
        if (mk === 0xE1 && o + 10 <= n && v.getUint32(o + 4) === 0x45786966) {
          const t = o + 10, le = v.getUint16(t) === 0x4949;
          const u16 = a => v.getUint16(a, le), u32 = a => v.getUint32(a, le);
          const ascii = (e) => { const c = u32(e + 4), at = c <= 4 ? e + 8 : t + u32(e + 8); if (at + c > n) return ''; let s = ''; for (let i = 0; i < c; i++) { const ch = v.getUint8(at + i); if (!ch) break; s += String.fromCharCode(ch); } return s.trim(); };
          const num = e => u16(e + 2) === 3 ? u16(e + 8) : u32(e + 8);
          const ifd = (at, fn) => { if (at + 2 > n) return; const k = u16(at); for (let i = 0; i < k; i++) { const e = at + 2 + i * 12; if (e + 12 > n) return; fn(u16(e), e); } };
          let exif = 0;
          ifd(t + u32(t + 4), (tag, e) => {
            if (tag === 0x0131) out.app = ascii(e);
            else if (tag === 0x0110) out.model = ascii(e);
            else if (tag === 0x010E) { const d = ascii(e); if (d && d.length > 3 && !/^(OLYMPUS DIGITAL CAMERA|SONY DSC|DCIM|default|untitled)/i.test(d)) out.cap = 1; }
            else if (tag === 0x4746) { const r = u16(e + 8); if (r > 0 && r <= 5) out.rate = r; }
            else if (tag === 0x8769) exif = t + u32(e + 8);
            else if (tag === 0x0132 && !out.at) out.at = exifTime(ascii(e));
          });
          // 2026-12-04: the second the camera took it (DateTimeOriginal), for look-alike sets by moment.
          if (exif) ifd(exif, (tag, e) => { if (tag === 0xA002) out.w = num(e); else if (tag === 0xA003) out.h = num(e); else if (tag === 0x9003) { const a = exifTime(ascii(e)); if (a) out.at = a; } });
        }
        o += 2 + len;
      }
      // XMP (Lightroom, Photo Mechanic, Bridge...)
      const x = txt.indexOf('http://ns.adobe.com/xap/1.0/');
      if (x >= 0) {
        const s = txt.slice(x, x + 60000);
        const r = /xmp:Rating(?:="|>)\s*(-?\d)/.exec(s); if (r && +r[1] > 0) out.rate = Math.max(out.rate || 0, +r[1]);
        const tool = /xmp:CreatorTool(?:="|>)([^"<]+)/.exec(s); if (tool && !out.app) out.app = tool[1].trim();
        if (/photoshop:History|crs:HasCrop="True"/.test(s) && !out.app) out.app = 'Adobe Camera Raw';
        if (/crs:HasCrop="True"/.test(s)) out.crop = 1;
        const d = /<dc:description>[\s\S]*?<rdf:li[^>]*>([^<]{4,})<\/rdf:li>/.exec(s), hl = /photoshop:Headline(?:="|>)([^"<]{4,})/.exec(s);
        if (d || hl) out.cap = 1;
      }
      // IPTC caption (2:120) or headline (2:105)
      for (const tag of ['\x1C\x02\x78', '\x1C\x02\x69']) { const i = txt.indexOf(tag); if (i >= 0 && i + 5 < txt.length && ((txt.charCodeAt(i + 3) << 8) | txt.charCodeAt(i + 4)) > 3) out.cap = 1; }
    } catch (e) { /* what was read stays */ }
    return out;
  }
  // Brightness (0-255) and sharpness of the camera's small preview, for "blurry, very dark or
  // washed-out frames rest first".
  function previewQuality(c) {
    const W = 96, H = Math.max(8, Math.round(96 * c.height / c.width)), s = new OffscreenCanvas(W, H), x = s.getContext('2d');
    x.drawImage(c, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H);
    let sum = 0;
    for (let i = 0; i < W * H; i++) { g[i] = (d[i * 4] * 3 + d[i * 4 + 1] * 6 + d[i * 4 + 2]) / 10; sum += g[i]; }
    let lap = 0, m = 0;
    for (let y = 1; y < H - 1; y++) for (let i = 1; i < W - 1; i++) { const k = y * W + i; lap += Math.abs(4 * g[k] - g[k - 1] - g[k + 1] - g[k - W] - g[k + W]); m++; }
    return { lum: Math.round(sum / (W * H)), sharp: Math.round((m ? lap / m : 0) * 10) / 10 };
  }
  const bigWords = (list, def) => (Array.isArray(list) && list.length ? list : def).map(w => String(w).trim().toLowerCase()).filter(Boolean);
  // The folder word (if any) in a photo's folder path that says likely or rest.
  // (Kept per folder while one list of words is in use: a folder holds hundreds of photos.)
  const FWORDS = new WeakMap();
  function folderWord(p, words) {
    const f = String(p.folder || folderOf(p.id));
    let m = FWORDS.get(words); if (!m) FWORDS.set(words, m = new Map());
    let w = m.get(f);
    if (w === undefined) {
      const parts = f.toLowerCase().split('/').map(s => s.trim());
      w = words.find(w => parts.some(s => s === w || s.split(/[^a-z0-9]+/).includes(w))) || '';
      m.set(f, w);
    }
    return w;
  }
  let KEEP_LAST = null;     // the last Keep searching settings read (plan() can't wait for them)
  // Why a photo is likely to be used (short words), or [] when nothing says so.
  const likelyOf = p => [...(p.likelyWhy || []), ...(p.published ? ['Published'] : []), ...(p.likelyHand ? ['Marked likely by you'] : [])];
  // Resting: no search of its own (only a yearly quick look). client.bigShoots: smart (default) |
  // all (search every frame) | likely (only likely frames in big shoots).
  function resting(p, client, k = KEEP_LAST || {}) {
    const mode = (client && client.bigShoots) || 'smart';
    if (mode === 'all' || p.stopped || p.gone || p.doubleOf) return false;
    if (p.copies > 0 || p.stolen > 0 || p.flag || p.retry) return false;
    if (p.likelyHand || p.published || (p.likelyWhy && p.likelyWhy.length)) return false;
    if (p.woke && p.woke > (p.lastSearched || '')) return false;
    if (p.hot && p.hot > (p.lastSearched || '')) return false;
    if (p.restHand) return true;
    if (p.restWord) return true;
    if (!p.bigSet) return false;
    if (mode === 'likely') return true;
    if (p.lead2) return false;          // an extra lead frame (Keep searching › lead frames per set)
    if (p.soft && k.softRest !== false) return true;
    if (p.keepOn && k.bigTune !== false) return false;   // safety rules (keepOnOf)
    return p.bigSet !== p.id;
  }
  // Sort every big shoot into look-alike sets, pick lead frames and work out likely frames.
  // Only photo fields that changed are written. Returns the summary kept for the Progress page.
  let SORT_P = null;
  function sortShoots(force) { if (!SORT_P) SORT_P = heavy('sortShootsNow', [force], () => sortShootsNow(force)).then(v => { if (v && v.changed) QUEUE = null; return v; }).finally(() => { SORT_P = null; }); return SORT_P; }
  // One shoot: likely frames, soft frames and look-alike sets with their lead frames. Changes the
  // frames given. Also used by the Big shoots test on photos that are not client photos.
  // Extra lead frames (2026-12-04, Big shoots test what-if, Ben's pick 14): with 2 or 3 leads per set,
  // the set (in shooting order) is cut into that many parts. The lead stays the lead of its part;
  // each other part adds its sharpest frame that isn't blurry (else its middle frame).
  function pickLeads(order, lead, n) {
    const out = [lead.id];
    n = Math.min(Math.max(1, +n || 1), order.length);
    if (n < 2) return out;
    const li = order.indexOf(lead);
    for (let k = 0; k < n; k++) {
      const a = Math.floor(k * order.length / n), b = Math.floor((k + 1) * order.length / n);
      if (li >= a && li < b) continue;
      const part = order.slice(a, b);
      const pick = part.filter(p => !p.soft && p.sharp > 0).sort((x, y) => y.sharp - x.sharp)[0] || part[part.length >> 1];
      if (pick) out.push(pick.id);
    }
    return out;
  }
  // Look-alike sets (2026-12-04, Ben's speed pick 1). In name (shooting) order, a frame joins the set
  // of the frame before when it looks almost the same as that frame AND not too far from the set's
  // first frame. strict: the 4.125 rule (Ben's 750-photo test made 511 sets, mostly 1 or 2 frames).
  // moment (default): looser looks, and frames the camera took within a minute of the one before
  // (when the file says when) join while they still look like the set. loose: looser still, 2 minutes.
  // A set never grows past 40 frames.
  // (Bits of 64 that may differ; ALIKE below is 14.)
  const SET_MODES = { strict: { last: 14, first: 20, secs: 0 }, moment: { last: 18, first: 26, secs: 60, near: 22 }, loose: { last: 22, first: 30, secs: 120, near: 26 } };
  const SET_MAX = 40;
  function groupSets(order, mode = 'moment') {
    const R = SET_MODES[mode] || SET_MODES.moment, sets = [];
    let cur = null;
    for (const p of order) {
      let ok = false;
      if (cur && p.look && cur.last.look && cur.ps.length < SET_MAX) {
        const dl = hamming(p.look, cur.last.look), df = hamming(p.look, cur.first.look);
        const at = p.info && p.info.at, bt = cur.last.info && cur.last.info.at;
        const soon = R.secs && at && bt && Math.abs(at - bt) <= R.secs * 1000;
        ok = (dl <= R.last && df <= R.first) || (soon && dl <= R.near && df <= R.first + 4);
      }
      if (ok) { cur.ps.push(p); cur.last = p; } else { cur = p.look ? { ps: [p], first: p, last: p } : null; sets.push(cur ? cur : { ps: [p] }); }
    }
    return sets;
  }
  // Safety rules (2026-12-10, after Ben's Test A on curated registered selects: Smart missed a page
  // in a 2-frame set whose rested frame was only 84% like its lead). Frames that keep being searched
  // even though they are not a lead, as { id: why }:
  //   small:   sets of 2 or 3 frames: every frame is searched (little to save, easy to miss).
  //   curated: a shoot where nearly every photo is different (as many sets as 85% of its photos):
  //            selects already picked by hand, so every photo is searched.
  //   unlike:  a frame less than 90% like its set's lead (more than 6 of 64 look bits differ).
  // Keep searching › Big shoots › 'Search more where Smart could miss' turns them off (k.bigTune).
  const TUNE = { small: 3, curated: 0.85, like: 90 };
  const likePct = (a, b) => (a && b ? Math.round((1 - hamming(a, b) / 64) * 100) : 0);
  function keepOnOf(sets, photos) {
    const out = new Map(), multi = sets.filter(s => s.ps.length > 1);
    const curated = photos >= 10 && sets.length >= photos * TUNE.curated;
    for (const s of multi) {
      for (const p of s.ps) {
        if (p === s.lead) continue;
        const why = curated ? 'curated' : s.ps.length <= TUNE.small ? 'small' : likePct(p.look, s.lead.look) < TUNE.like ? 'unlike' : '';
        if (why) out.set(p.id, why);
      }
    }
    return out;
  }
  // The lead: a frame you picked, a frame with copies, a likely frame, then the sharpest frame that
  // isn't blurry, then the middle frame.
  function pickLead(ps) {
    const mid = ps[ps.length >> 1];
    return ps.find(p => p.leadHand) || ps.find(p => p.copies > 0) || ps.find(p => likelyOf(p).length) ||
      ps.filter(p => !p.soft && p.sharp > 0).sort((a, b) => b.sharp - a.sharp)[0] || mid;
  }
  const BY_NUM = new Intl.Collator(undefined, { numeric: true });   // same order as localeCompare, made once
  function sortShoot(ps, bigFrom, wl, wr, leads = 1, setMode = 'moment', tune = true) {
    const big = ps.length >= bigFrom;
    // Signs that only mean something when few frames of the shoot have them.
    const few = f => { const c = ps.filter(f).length; return c > 0 && c < ps.length / 2; };
    const camNames = ps.filter(p => CAMERA_NAME.test(p.name || '')).length >= ps.length / 2;
    const fEdit = few(p => (p.info && p.info.app && EDIT_APPS.test(p.info.app)) || EDIT_NAME.test(p.name || ''));
    const fCap = few(p => p.info && p.info.cap), fRate = few(p => p.info && p.info.rate);
    // The camera's full size: the most common size in the shoot.
    const sizes = new Map(); for (const p of ps) if (p.info && p.info.w && p.info.h) { const s = Math.max(p.info.w, p.info.h); sizes.set(s, (sizes.get(s) || 0) + 1); }
    const full = [...sizes].sort((a, b) => b[1] - a[1])[0];
    const sharps = ps.map(p => p.sharp).filter(x => x > 0).sort((a, b) => a - b), midSharp = sharps.length >= 10 ? sharps[sharps.length >> 1] : 0;
    for (const p of ps) {
      const why = [];
      const lw = folderWord(p, wl); if (lw) why.push('Folder: ' + lw.replace(/^./, c => c.toUpperCase()));
      if (big) {
        const app = p.info && p.info.app && EDIT_APPS.test(p.info.app) ? p.info.app.replace(/\s*\(.*$/, '').slice(0, 40) : '';
        if (fEdit && (app || EDIT_NAME.test(p.name || ''))) why.push(app ? 'Edited in ' + app : 'Edited');
        if (fCap && p.info && p.info.cap) why.push('Caption written');
        if (fRate && p.info && p.info.rate) why.push('Rated ' + p.info.rate + ' ★');
        if (full && full[1] >= 5 && p.info && p.info.w && Math.max(p.info.w, p.info.h) < full[0] * 0.95) why.push('Cropped');
        if (camNames && !CAMERA_NAME.test(p.name || '')) why.push('Renamed');
      }
      if (why.length) p.likelyWhy = why; else delete p.likelyWhy;
      const rw = !lw && folderWord(p, wr); if (rw) p.restWord = rw; else delete p.restWord;
      if (big && (p.lum != null) && (p.lum < 28 || p.lum > 236 || (midSharp && p.sharp > 0 && p.sharp < midSharp * 0.4))) p.soft = 1; else delete p.soft;
    }
    const sets = [];
    if (big) {
      // Look-alike sets: in name (shooting) order, a frame joins the set when it looks almost
      // the same as the frame before AND not too far from the set's first frame.
      const order = ps.slice().sort((a, b) => BY_NUM.compare(String(a.name), String(b.name)));
      sets.push(...groupSets(order, setMode));
      for (const s of sets) {
        const lead = s.lead = pickLead(s.ps);
        const more = leads > 1 ? new Set(pickLeads(s.ps, lead, leads).slice(1)) : null;
        for (const p of s.ps) { p.bigSet = lead.id; if (p === lead) p.setN = s.ps.length; else delete p.setN; if (more && more.has(p.id)) p.lead2 = 1; else delete p.lead2; }
      }
      const on = tune ? keepOnOf(sets, ps.length) : new Map();
      for (const p of ps) { const w = on.get(p.id); if (w) p.keepOn = w; else delete p.keepOn; }
    } else for (const p of ps) { delete p.bigSet; delete p.setN; delete p.lead2; delete p.keepOn; }
    return { big, sets: big ? sets : [] };
  }
  // Speed (2026-12-23): every PageProof tab shares one browser process, so this job (in the Keep
  // searching tab) froze whatever PageProof page you were using, 2 seconds or more in one go. It now
  // takes a breath between shoots and saves a few hundred photos at a time. Only these marks are
  // written, onto the photo as it is now, so a search or an answer saved meanwhile is never undone.
  const MARKS = ['bigSet', 'setN', 'likelyWhy', 'soft', 'restWord', 'lead2', 'keepOn'];
  async function saveMarks(list) {
    for (let i = 0; i < list.length; i += 300) {
      const part = list.slice(i, i + 300);
      stale('photos');
      await tx('photos', 'readwrite', o => { for (const p of part) o.get(p.id).onsuccess = e => {
        const r = e.target.result; if (!r) return;
        for (const f of MARKS) if (p[f] === undefined) delete r[f]; else r[f] = p[f];
        o.put(r);
      }; });
      await breath();
    }
  }
  async function sortShootsNow(force) {
    const t0 = Date.now();
    const k = await keep();
    const bigFrom = [50, 100, 200].includes(+k.bigFrom) ? +k.bigFrom : 100;
    const wl = bigWords(k.likelyWords, BIG_WORDS_LIKELY), wr = bigWords(k.restWords, BIG_WORDS_REST);
    const clients = new Map((await DB.all('clients')).map(c => [c.name, c]));
    const shoots = new Map();
    let nAll = 0;
    // Only what the sorting looks at stays in memory (its marks are saved onto the full record).
    await DB.each('photos', part => { for (const q of part) {
      if (q.gone) continue;
      nAll++;
      const { rel, folder, hash, thumb, th, lastSearched, firstAt, order, year, quarter, day, extra, ...p } = q;
      if (q.day) p.day = q.day;
      if (q.lastSearched) p.lastSearched = q.lastSearched;
      const key = (p.client || '') + '|' + shootKey(p);
      if (!shoots.has(key)) shoots.set(key, []);
      shoots.get(key).push(p);
    } });
    const put = [], summary = [];
    const sig = p => JSON.stringify([p.bigSet || '', p.setN || 0, p.likelyWhy || [], p.soft || 0, p.restWord || '', p.lead2 || 0, p.keepOn || '']);
    const nLeads = [2, 3].includes(+k.bigLeads) ? +k.bigLeads : 1;
    const setMode = SET_MODES[k.bigSets] ? k.bigSets : 'moment';
    const breathe = breather();
    for (const [key, ps] of shoots) {
      await breathe();
      const before = new Map(ps.map(p => [p.id, sig(p)]));
      const { big, sets } = sortShoot(ps, bigFrom, wl, wr, nLeads, setMode, k.bigTune !== false);
      if (big) {
        let leads = 0, likely = 0, rest = 0;
        const cl = clients.get(ps[0].client);
        for (const p of ps) { if (resting(p, cl, k)) rest++; else if (likelyOf(p).length) likely++; else if (p.bigSet === p.id || p.lead2 || p.keepOn) leads++; }
        summary.push({ key, client: ps[0].client || '', folder: shootName(ps[0]), n: ps.length, sets: sets.length, leads, likely, rest, mode: (cl && cl.bigShoots) || 'smart' });
      }
      for (const p of ps) if (before.get(p.id) !== sig(p)) put.push(p);
    }
    if (put.length) { await saveMarks(put); queueDirty(); }
    summary.sort((a, b) => b.rest - a.rest);
    const v = { at: Date.now(), bigFrom, bigLeads: nLeads, bigSets: setMode, shoots: summary, rest: summary.reduce((a, s) => a + s.rest, 0), leads: summary.reduce((a, s) => a + s.leads, 0), likely: summary.reduce((a, s) => a + s.likely, 0) };
    await meta.set('bigShoots', v);
    if (put.length) touch('shoots');
    perf('sortShoots', Date.now() - t0, nAll);
    return Object.assign({}, v, { changed: put.length });
  }
  // A shoot's name for people: its folder (and day, when the folder has several days).
  function shootName(p) { const f = String(p.folder || folderOf(p.id)).replace(/\/$/, '').split('/'); const d = dayInName(p.name); const last = f[f.length - 1] || ''; return d && !last.includes(d) ? last + ' · ' + d : last; }
  // Change one photo's Big shoot marks (by hand). what: likely | rest | lead | clear
  async function setBig(ids, what) {
    const ps = (await DB.getMany('photos', ids)).filter(Boolean), was = ps.map(p => JSON.parse(JSON.stringify(p)));
    for (const p of ps) {
      if (what === 'likely') { p.likelyHand = 1; delete p.restHand; }
      else if (what === 'rest') { p.restHand = 1; delete p.likelyHand; delete p.leadHand; }
      else if (what === 'lead') { p.leadHand = 1; delete p.restHand; if (p.bigSet) for (const o of (await DB.prefix('photos', folderOf(p.id))).filter(o => o.bigSet === p.bigSet && o.leadHand && o.id !== p.id)) { delete o.leadHand; await DB.put('photos', o); } }
      else { delete p.likelyHand; delete p.restHand; delete p.leadHand; }
    }
    await DB.putMany('photos', ps); queueDirty(); touch('photos'); backupSoon(true);
    await sortShoots(true).catch(() => {});
    return async () => { await DB.putMany('photos', was); queueDirty(); touch('photos'); await sortShoots(true).catch(() => {}); };
  }
  // Wake a whole shoot (every frame searched once) or one look-alike set (lead = its lead id).
  async function wakeShoot(photoId, lead) {
    const p = await DB.get('photos', photoId);
    if (!p) return 0;
    const k = shootKey(p), at = new Date().toISOString();
    const ps = (await DB.prefix('photos', folderOf(p.id))).filter(o => !o.gone && o.client === p.client && (lead ? o.bigSet === lead : shootKey(o) === k));
    for (const o of ps) o.woke = at;
    await DB.putMany('photos', ps); queueDirty(); touch('photos');
    return ps.length;
  }
  async function setBigMode(client, mode) {
    const c = await DB.get('clients', client);
    if (!c) return;
    if (mode === 'smart') delete c.bigShoots; else c.bigShoots = mode;
    await DB.put('clients', c); backupSoon(); queueDirty(); touch('clients');
    await sortShoots(true).catch(() => {});
  }
  // ---------------------------------------------------------------- photos that could not be searched
  // Kept as a short list (newest first) so the Skipped photos page never has to read every photo.
  const SKIP_WHY = {
    type: 'This TIFF or HEIC photo is too big, or an unusual kind, for PageProof to read. It is left out of searching. Nothing in Drive is changed.',
    gone: 'The file is no longer in that Drive folder (moved, renamed or deleted).',
    blocked: 'Google Drive shows this photo, but the browser can\'t open it. Usually its folder address is longer than Windows allows (260 letters).',
    empty: 'The file is empty (0 bytes). Google Drive may still be uploading it.',
    broken: 'The file would not open as a picture. It may be damaged, or not really a photo.',
  };
  const SKIP_LABEL = { type: 'TIFF or HEIC', gone: 'Moved or deleted', blocked: 'Can\'t be reached', empty: 'Empty file', broken: 'Won\'t open' };
  async function skipped() { const l = await meta.get('skipped'); return Array.isArray(l) ? l : []; }
  // The list as the pages show it: without clients you removed (their lines come back with them).
  async function skippedShown() {
    const out = new Set((await DB.all('clients')).filter(c => c.removed).map(c => c.name)), l = await skipped();
    return out.size ? l.filter(x => !out.has(x[2])) : l;
  }
  async function noteSkip(p, kind) {
    if (!p.skip) p.wasAt = p.lastSearched || '';      // its last real search, given back by unskip
    delete p.softNo; delete p.softAt;
    p.unreadable = SKIP_WHY[kind] || SKIP_WHY.broken; p.skip = kind;
    p.lastSearched = new Date().toISOString(); delete p.retry;
    await DB.put('photos', p);
    const list = (await skipped()).filter(x => x[0] !== p.id);
    list.unshift([p.id, p.name, p.client || '', kind, p.lastSearched]);
    await meta.set('skipped', list.slice(0, 5000));
    queueDirty(true); touch('skipped');
  }
  // A skipped photo that can be searched again. Being skipped sets lastSearched, so without this a
  // photo that was never searched would count as already searched.
  function unskip(p) {
    const was = p.skip || p.unreadable;
    delete p.unreadable; delete p.skip; delete p.softNo; delete p.softAt;
    if (p.wasAt) p.lastSearched = p.wasAt;
    else if (was && (p.wasAt === '' || !p.searches)) delete p.lastSearched;
    delete p.wasAt;
  }
  // 2026-12-23: "not found" from Google Drive is not proof that a photo is gone: Drive says it for a
  // moment while it starts up, and Windows says it for addresses that are too long. So the folder is
  // listed (read only) and the photo only counts as gone when its name, or a folder on the way, is not there.
  // 'here' (it opens), 'gone', 'blocked' (listed, but the address is too long to open), 'shut' (listed,
  // won't open, address not too long) or 'soft' (no clear answer, also when the folder's list is empty).
  const LISTED = new Map();
  // True when that folder lists that name now. A list from the last 5 minutes only answers "no".
  async function isListed(dir, at, name) {
    const old = LISTED.get(at);
    if (old && Date.now() - old.at < 300000 && !old.names.has(name)) return false;
    const names = await driveLate((async () => { const g = new Set(); for await (const n of dir.keys()) g.add(n); return g; })(), DRIVE_LIST_MS, 'listing a folder');
    if (LISTED.size > 20) LISTED.clear();
    // Drive gives an empty list for a moment while it starts up: that proves nothing.
    if (!names.size) throw new Error('empty list');
    LISTED.set(at, { at: Date.now(), names });
    return names.has(name);
  }
  async function whereIs(p) {
    try {
      const parts = p.rel.split('/');
      let dir, at = p.extra ? '+' + p.client : '';
      if (p.extra) { const x = (await extraHandles()).find(e => e.client === p.client); dir = x && x.h; parts.shift(); }
      else dir = await rootHandle();
      if (!dir) return 'soft';
      for (let i = 0; i < parts.length; i++) {
        const name = parts[i];
        try {
          if (i === parts.length - 1) { await driveLate(dir.getFileHandle(name).then(h => h.getFile()), DRIVE_FILE_MS, 'opening a photo'); return 'here'; }
          dir = await driveLate(dir.getDirectoryHandle(name), DRIVE_DIR_MS, 'opening a folder'); at += '/' + name;
        } catch (e) {
          if (!e || e.name !== 'NotFoundError') return 'soft';
          if (!p.extra && await driveLate(doorFile(p.rel), DRIVE_FILE_MS, 'opening a photo')) return 'here';
          if (!(await isListed(dir, at, name))) return 'gone';
          return String((await drive()).label || '').length + 1 + p.rel.length > 240 ? 'blocked' : 'shut';
        }
      }
    } catch (e) { /* the folder can't be listed right now */ }
    return 'soft';
  }
  // Every work day the photos skipped as "moved or deleted" (or that could not be opened) are looked
  // for again. The ones that are there go back to the line. About a minute at a time; a longer list
  // carries on in the next round (i = where it stopped).
  // 2026-12-24: the reason is put right too. Photos skipped before 4.174.5 all said "moved or deleted",
  // also the ones Drive still lists (still = how many of those there are).
  async function goneLook(ms = 60000) {
    const t0 = Date.now(), m = (await meta.get('goneLook')) || {}, start = m.i || 0;
    const rows = (await skipped()).filter(x => x[3] === 'gone' || x[3] === 'blocked').sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const back = [], kinds = new Map(); let still = 0;
    let i = start;
    for (; i < rows.length && Date.now() - t0 < ms; i++) {
      const p = await DB.get('photos', rows[i][0]);
      if (!p || p.gone || !p.skip) continue;
      const w = await whereIs(p), kind = w === 'gone' ? 'gone' : w === 'blocked' || w === 'shut' ? 'blocked' : '';
      if (kind === 'blocked') still++;
      if (w !== 'here' && (!kind || kind === p.skip)) continue;
      const q = await DB.get('photos', p.id);
      if (!q || (q.skip !== 'gone' && q.skip !== 'blocked')) continue;
      if (kind) { q.skip = kind; q.unreadable = SKIP_WHY[kind]; await DB.put('photos', q); kinds.set(q.id, kind); continue; }
      unskip(q); await DB.put('photos', q); back.push(q.id);
    }
    if (kinds.size) { await meta.set('skipped', (await skipped()).map(x => kinds.has(x[0]) ? [x[0], x[1], x[2], kinds.get(x[0]), x[4]] : x)); touch('skipped'); }
    const more = i < rows.length, out = { at: new Date().toISOString(), i: more ? i - back.length : 0, seen: (start ? m.seen || 0 : 0) + i - start, back: (start ? m.back || 0 : 0) + back.length, still: (start ? m.still || 0 : 0) + still };
    if (back.length) { await clearSkip(back); queueDirty(); touch('photos'); if (typeof PP_STATS !== 'undefined') PP_STATS.add('drive.skipBack', back.length); }
    await meta.set('goneLook', out);
    return { ...out, more };
  }
  async function clearSkip(ids) {
    const drop = new Set(ids);
    const list = await skipped();
    if (list.some(x => drop.has(x[0]))) { await meta.set('skipped', list.filter(x => !drop.has(x[0]))); touch('skipped'); }
  }
  // "Take off this list": the rows leave the list only. The photos and Drive are not touched.
  // Returns the rows taken off, so Undo can put them back with skipPutBack.
  async function skipTakeOff(ids) {
    const drop = new Set(ids), list = await skipped();
    const gone = list.filter(x => drop.has(x[0]));
    if (gone.length) { await meta.set('skipped', list.filter(x => !drop.has(x[0]))); touch('skipped'); }
    return gone;
  }
  async function skipPutBack(rows) {
    const have = new Set((await skipped()).map(x => x[0]));
    const list = [...(await skipped()), ...rows.filter(x => !have.has(x[0]))].sort((a, b) => String(b[4]).localeCompare(String(a[4])));
    await meta.set('skipped', list.slice(0, 5000)); touch('skipped');
  }
  // Once: TIFF and HEIC photos skipped before PageProof could read them go back to the line.
  async function rawOnce() {
    if (await meta.get('rawRead')) return 0;
    await meta.set('rawRead', 1);
    const ids = (await skipped()).filter(x => x[3] === 'type').map(x => x[0]);
    return ids.length ? retrySkipped(ids) : 0;
  }
  // "Try again": the photos go to the front of the line.
  async function retrySkipped(ids) {
    const all = await skipped();
    const want = ids ? all.filter(x => ids.includes(x[0])) : all.filter(x => x[3] !== 'type');
    const got = (await DB.getMany('photos', want.map(x => x[0]))).filter(Boolean);
    for (const p of got) { unskip(p); p.retry = 1; }
    await DB.putMany('photos', got);
    await clearSkip(want.map(x => x[0]));
    queueDirty();
    return got.length;
  }
  // Open one photo from Drive, ready to search. Never throws: { error, soft } when it can't.
  // soft = nothing wrong with the photo (Drive can't be reached): it is simply tried again later.
  // The date the camera wrote (EXIF DateTimeOriginal looks like 2026:11:22 14:03:11).
  function exifDate(bytes) {
    let t = '';
    for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    const m = /((?:19|20)\d\d):(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) [0-2]\d:[0-5]\d:[0-5]\d/.exec(t);
    if (!m) return null;
    const y = +m[1];
    return y > new Date().getFullYear() ? null : { y, m: +m[2], d: +m[3] };
  }
  // Another frame of the same burst: same folder, looks almost the same, searched with nothing found.
  const folderOf = id => String(id).slice(0, String(id).lastIndexOf('/') + 1);
  // How alike two frames' "look" fingerprints must be (of 64 bits): 10 before the speed-ups,
  // now 14, because a waiting frame is also checked against its twin's finds (alikeFrames).
  const ALIKE = 14;
  // Speed-ups (pick): look-alike frames share one search. Before a photo's search, up to
  // 6 never-searched photos next to it in the same folder are opened; those that look almost
  // the same (and the ones already waiting behind it) come along: every link the search finds
  // is checked against them too, and they wait for their own search until every other photo had
  // its first search. Returns up to 3 ready pictures (with fcId), for RS_JOB.create's alike.
  async function alikeFrames(p, look) {
    if (!look) return [];
    const dir = folderOf(p.id);
    const all = (await DB.prefix('photos', dir)).filter(o => folderOf(o.id) === dir && !o.gone).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const at = all.findIndex(o => o.id === p.id);
    const near = all.filter((o, i) => o.id !== p.id && Math.abs(i - at) <= 3 && !searchedOnce(o) && !cantSearch(o) && !o.doubleOf && (!o.burstWait || o.burstWait === p.id))
      .sort((a, b) => (a.burstWait === p.id ? 0 : 1) - (b.burstWait === p.id ? 0 : 1));
    const out = [];
    for (const o of near) {
      if (out.length >= 3) break;
      try {
        const file = await fileFor(o);
        if (!o.look || o.lookV !== LOOK_V) { o.look = await lookHash(file); o.lookV = LOOK_V; await DB.put('photos', o); }
        if (o.burstWait !== p.id && hamming(o.look, look) > ALIKE) continue;
        const pic = await RS_JOB.prepare(file, { fcId: o.id, folderKey: o.rel });
        if (!pic || pic.error) continue;
        if (o.burstWait !== p.id) { o.burstWait = p.id; o.burstChecked = 1; await DB.put('photos', o); queueDirty(true); }
        out.push(pic);
      } catch (e) { /* not readable now: it gets its own search */ }
    }
    if (out.length && typeof PP_STATS !== 'undefined') PP_STATS.add('keep.alike.n', out.length);
    return out;
  }
  async function burstSibling(p) {
    if (!p.look) return null;
    const dir = folderOf(p.id);
    for (const o of await DB.prefix('photos', dir)) {
      if (o.id === p.id || o.gone || !o.look || folderOf(o.id) !== dir || !searchedOnce(o) || o.copies || o.stolen) continue;
      if (hamming(o.look, p.look) <= ALIKE && (!o.w || !p.w || Math.abs(o.w / o.h - p.w / p.h) < 0.2)) return o;
    }
    return null;
  }
  async function camRead(p, file) {
    p.camTried = 1;
    if (!p.year) p.exifTried = 1;
    try {
      const d = exifDate(new Uint8Array(await driveLate(file.slice(0, 131072).arrayBuffer(), DRIVE_DIR_MS, 'reading the camera date')));
      if (d) {
        p.cam = d.y + '-' + String(d.m).padStart(2, '0') + '-' + String(d.d).padStart(2, '0');
        if (!p.year && !p.exifY) { p.exifY = d.y; p.exifQ = Math.ceil(d.m / 3); p.order = newness(p); }
      }
    } catch (e) { /* no date */ }
  }
  // The camera date of one photo, read now if it never was (the copy panel asks). '' when none.
  async function camDate(p) {
    if (!p) return '';
    if (p.camTried) return p.cam || '';
    try {
      const file = await fileFor(p);
      await camRead(p, file);
      const fresh = await DB.get('photos', p.id);
      if (fresh) { Object.assign(fresh, { camTried: 1, cam: p.cam, exifTried: p.exifTried, exifY: p.exifY, exifQ: p.exifQ, order: p.order }); if (!p.cam) delete fresh.cam; await DB.put('photos', fresh); }
    } catch (e) { p.camTried = 0; return ''; /* Drive not reachable: asked again next time the panel opens */ }
    return p.cam || '';
  }
  async function readPhoto(p, opts = {}) {
    const t0 = Date.now();
    const raw = /\.(tiff?|heic|heif)$/i.test(p.name || '');   // read in memory by pp-rawpic.js (read only)
    let file;
    try { file = await fileFor(p); }
    catch (e) {
      if (e && e.name === 'NotFoundError' && (await driveState(true)) === 'granted') {
        // One "not found" is not enough (see whereIs): asked again a moment later, then the folder is listed.
        await new Promise(r => setTimeout(r, 1500));
        let at = await whereIs(p);
        if (at === 'here') file = await fileFor(p).catch(() => null);
        // In the folder's list but it would not open on 3 different tries: it stops taking turns.
        // (An hour apart at least, so one bad moment of Drive's is not 3 tries.)
        else if (at === 'shut' && Date.now() - (p.softAt || 0) > 3600000) { p.softAt = Date.now(); p.softNo = (p.softNo || 0) + 1; if (p.softNo >= 3) at = 'blocked'; else await DB.put('photos', p); }
        if (at === 'gone' || at === 'blocked') { await noteSkip(p, at); return { error: SKIP_WHY[at] }; }
      }
      if (!file && typeof PP_STATS !== 'undefined') PP_STATS.add('drive.openFailed');
      if (!file) return { error: 'Google Drive could not be reached for this photo.', soft: true };
    }
    if (!file.size) { await noteSkip(p, 'empty'); return { error: SKIP_WHY.empty }; }
    let pic;
    // The photo's bytes come from Drive too: a photo Drive starts handing over and then stalls on
    // is let go after 3 minutes (tried again later), so Keep searching never waits on it forever.
    try { pic = await driveLate(RS_JOB.prepare(file, { fcId: p.id, folderKey: p.rel }), 180000, 'reading a photo'); }
    catch (e) {
      if (e && e.name === 'TimeoutError') { if (typeof PP_STATS !== 'undefined') PP_STATS.add('drive.openFailed'); return { error: 'Google Drive could not be reached for this photo.', soft: true }; }
      pic = { error: String(e && e.message || e) };
    }
    if (pic.error) { const k = raw ? 'type' : 'broken'; await noteSkip(p, k); return { error: SKIP_WHY[k] }; }
    if (p.unreadable || p.skip || p.softNo) { unskip(p); await DB.put('photos', p); await clearSkip([p.id]); }
    // 4.42: a photo whose folders give no year gets its date from the camera (EXIF), once.
    // Next round pick 4: the full camera date (p.cam, YYYY-MM-DD) is read once for every photo, so a
    // copy posted before the photo was taken can be flagged.
    if (!p.camTried || (!p.year && !p.exifY && !p.exifTried)) {
      await camRead(p, file);
      await DB.put('photos', p); queueDirty(true);
    }
    // 4.42 bursts: a frame that looks almost the same as one from the same folder that was
    // already searched and found nothing waits until every other photo has had its first search.
    if (opts.burst && !searchedOnce(p) && !p.burstWait && !p.burstChecked && pic.blob) {
      p.burstChecked = 1;
      try {
        if (!p.look || p.lookV !== LOOK_V) { p.look = await lookHash(pic.blob); p.lookV = LOOK_V; }
        const sib = await burstSibling(p);
        if (sib) { p.burstWait = sib.id; await DB.put('photos', p); queueDirty(true); if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.burstWait'); perf('openPhoto', Date.now() - t0, Math.round(file.size / 1024)); return { error: 'Looks the same as ' + sib.name + ' (same burst), which found nothing. It waits until every other photo has had its first search.', burst: true, soft: true }; }
      } catch (e) { /* search it */ }
      await DB.put('photos', p);
    }
    perf('openPhoto', Date.now() - t0, Math.round(file.size / 1024));
    return pic;
  }

  // ---------------------------------------------------------------- are the search sites working?
  // Each search site keeps a tally: how many photos in a row came back with nothing at all, or
  // with no answer. Past the limit the site is treated as broken (its page has probably changed):
  // it rests for 6 hours, you are told, and the empty results of that run are not held against
  // the photos (a photo with 5 empty searches is otherwise searched only monthly).
  const ENGINE_LIMIT = { google: 10, yandex: 30, bing: 30 }, FAIL_LIMIT = 8, FAIL_WARN = 3, UNREAD_LIMIT = 2, WORD_LIMIT = 3, ENGINE_REST = 6 * 3600000;
  const ENGINE_NAME = { google: 'Google Lens', yandex: 'Yandex', bing: 'Bing' };
  async function engines() { return (await api.storage.local.get('fcEngines')).fcEngines || {}; }
  // results: { google: 12, yandex: 0, bing: -1 } = links read off each site (-1 = no answer).
  // emptied = this photo's search found no copies at all (so its "empty" count went up).
  // whys: { google: 'The results page never appeared (stuck on …)' }, what went wrong for each failed site.
  // 2026-12-10 (Ben: Google Lens failed on a coworker's new Chrome all day and only the 8th failure
  // said anything): FAIL_WARN failures in a row (or every try so far on this computer) put a
  // "needs a look" on Home and Health with the reason, long before the site is rested.
  async function engineResults(results, photoId, emptied, whys = {}) {
    const all = await engines(), now = Date.now();
    const anyAnswer = Object.values(results).some(n => n >= 0);
    const broke = [];
    for (const [e, n] of Object.entries(results)) {
      const h = all[e] = { zeros: 0, fails: 0, ids: [], ...(all[e] || {}) };
      h.last = now;
      if (n > 0) { all[e] = { ok: now, zeros: 0, fails: 0, unread: 0, word: 0, ids: [], last: now, tries: (h.tries || 0) + 1 }; continue; }
      h.tries = (h.tries || 0) + 1;
      if (n < 0 && whys[e]) { h.lastWhy = String(whys[e]).slice(0, 200); h.lastWhyAt = now; }
      // 4.111 (pick 1): -2 = the page showed results PageProof could not read (the site changed
      // its page). 2 in a row is enough to say so; nothing is held against the photos.
      if (n === -2) { h.unread = (h.unread || 0) + 1; h.zeros = 0; h.fails = 0; }
      // 2026-12-10: -4 = Bing did a word search instead of a picture search (a Bing test on that
      // computer). 3 in a row rests it; nothing is held against the photos.
      else if (n === -4) { h.word = (h.word || 0) + 1; h.zeros = 0; h.fails = 0; h.unread = 0; }
      else if (n === 0) { h.zeros++; h.fails = 0; h.unread = 0; if (emptied && photoId) h.ids = [...h.ids, photoId].slice(-40); }
      // No answer only counts when another site did answer, or the computer says it is online
      // (otherwise it is the internet connection, not the site).
      else if (anyAnswer || (globalThis.navigator && navigator.onLine)) h.fails++;
      const why = (h.word || 0) >= WORD_LIMIT ? 'word' : (h.unread || 0) >= UNREAD_LIMIT ? 'unread' : h.zeros >= (ENGINE_LIMIT[e] || 30) ? 'zeros' : h.fails >= FAIL_LIMIT ? 'fails' : '';
      // The early warning: once, at the 3rd failure in a row (2nd if it never worked here).
      if (!why && n === -1 && !(h.until > now) && (h.fails === FAIL_WARN || (!h.ok && h.fails === 2))) {
        if (typeof PP_STATS !== 'undefined') PP_STATS.add('eng.' + e + '.warn');
        try { if (api.notifications) api.notifications.create('fcEngineWarn:' + e, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: ENGINE_NAME[e] + ' needs a look', message: (h.ok ? 'It failed ' + h.fails + ' photos in a row.' : 'It has not worked once on this computer (' + h.fails + ' tries).') + (h.lastWhy ? ' Last time: ' + h.lastWhy + '.' : '') + ' See Settings › Health.', priority: 1 }); } catch (err) { /* Home and Health say it too */ }
      }
      if (why && !(h.until > now)) {
        h.until = now + ENGINE_REST; h.brokenAt = now; h.why = why;
        if (typeof PP_STATS !== 'undefined') { PP_STATS.add('eng.' + e + '.broke'); PP_STATS.add('eng.' + e + '.restMin', Math.round(ENGINE_REST / 60000)); PP_STATS.pause(e, why === 'zeros' ? 'zeros' : why === 'unread' ? 'unread' : why === 'word' ? 'word' : 'noAnswer', { ms: ENGINE_REST, n: why === 'zeros' ? h.zeros : why === 'unread' ? h.unread : why === 'word' ? h.word : h.fails }); }
        broke.push([e, h.ids.slice(), why === 'zeros' ? h.zeros : why === 'unread' ? h.unread : why === 'word' ? h.word : h.fails, why]);
        h.word = 0;
        h.ids = [];
      }
    }
    await api.storage.local.set({ fcEngines: all });
    for (const [e, ids, n, why] of broke) {
      // Take back the "found nothing" marks of that run.
      const ps = (await DB.getMany('photos', [...new Set(ids)])).filter(p => p && p.empty > 0);
      for (const p of ps) p.empty--;
      await DB.putMany('photos', ps);
      queueDirty();
      try {
        api.notifications.create('fcEngine:' + e, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: ENGINE_NAME[e] + (why === 'unread' ? ' changed its page' : why === 'word' ? ' did word searches, not picture searches' : ' may have stopped working'),
          message: why === 'word' ? 'On this computer ' + ENGINE_NAME[e] + ' searched for words it guessed from the photo instead of the photo itself, ' + n + ' photos in a row, so it found no copies. PageProof rests it for 6 hours. Deleting bing.com\'s saved data in Chrome (Settings › Privacy › Site data) usually ends this.' : why === 'unread' ? 'It showed results that PageProof could not read, ' + n + ' photos in a row. PageProof rests it for 6 hours. A copy of the page is in Documents › PageProof › problems: tell Claude, who can fix it from that.' : (why === 'zeros' ? 'It found nothing at all for ' + n + ' photos in a row.' : 'It gave no answer for ' + n + ' photos in a row.') + ' PageProof is resting it for 6 hours. Those empty results are not counted against your photos.', priority: 1 });
      } catch (err) { /* no notifications here */ }
    }
    return broke.map(b => b[0]);
  }
  // 4.125 (Ben, 2026-12-03): why a search site is resting, in plain words, and when that began.
  // Every rest used to say "are you a robot?", even when Google had only sent blank pages.
  // st = storage with fcRestWhy and fcRestAt; until = when the rest ends.
  function restWords(e, until, st) {
    const why = ((st || {}).fcRestWhy || {})[e] || 'robot';
    const at = ((st || {}).fcRestAt || {})[e] || (why === 'blank' || why === 'nomatch' ? 0 : until - 3600000);
    const when = at ? ' at ' + new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
    if (why === 'blank') return 'Sent blank pages' + when + ' (busy, not a robot check)';
    if (why === 'nomatch') return 'Said "no matches" for several different photos in a row' + when + ' (busy, not a robot check)';
    if (why === 'robotCredit') return 'Asked "are you a robot?"' + when + ' in a Credit search';
    if (why === 'robotNews') return 'Asked "are you a robot?"' + when + ' in the Breaking News search';
    return 'Asked "are you a robot?"' + when;
  }
  // 4.127 (Ben, 2026-12-03): Google TEXT searches (Breaking News, Credit search: "name" site:...
  // with a date) get Google's robot page much sooner than Google Lens does, and a robot page on a
  // text search used to rest Google Lens for an hour too, though Lens kept working. Now a text
  // search's robot check only rests text searches (fcTextRest), longer each time it happens again
  // the same day (1 h, 2 h, 4 h, at most 8 h). A robot check on a Lens page still rests both.
  // PageProof never tries to get past a robot check either way.
  const TEXT_REST = [3600000, 2 * 3600000, 4 * 3600000, 8 * 3600000];
  async function textResting(eng) {
    const st = await api.storage.local.get(['fcTextRest', 'fcRest']).catch(() => ({}));
    const t = ((st.fcTextRest || {})[eng] || {}).until || 0, l = (st.fcRest || {})[eng] || 0;
    const until = Math.max(t, l);
    return until > Date.now() ? until : 0;
  }
  async function restText(eng, where) {
    const st = await api.storage.local.get('fcTextRest').catch(() => ({}));
    const all = st.fcTextRest || {}, old = all[eng] || {}, now = Date.now();
    if ((old.until || 0) > now) return old.until;                       // already resting: one strike
    const strikes = old.at && now - old.at < 24 * 3600000 ? (old.n || 0) + 1 : 1;
    const ms = TEXT_REST[Math.min(strikes, TEXT_REST.length) - 1];
    all[eng] = { until: now + ms, at: now, n: strikes, where };
    await api.storage.local.set({ fcTextRest: all });
    return all[eng].until;
  }
  // The words for a text-search rest: "Google text searches rest until 2:31 PM (robot check in Breaking News, 2nd today)".
  async function textRestWords(eng) {
    const all = ((await api.storage.local.get('fcTextRest').catch(() => ({}))).fcTextRest || {}), v = all[eng];
    if (!v || !(v.until > Date.now())) return '';
    const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const W = { news: 'Breaking News', credit: 'Credit search', video: 'Credit search (video clients)' };
    return 'Asked "are you a robot?" at ' + clock(v.at) + (W[v.where] ? ' in the ' + W[v.where] + ' search' : '') + '. ' + (ENGINE_NAME[eng] === 'Google Lens' ? 'Google' : ENGINE_NAME[eng] || eng) + ' text searches rest until ' + clock(v.until) + (v.n > 1 ? ' (robot check number ' + v.n + ' today, so a longer rest)' : '');
  }

  // 4.126 (Ben's picks 1-5, 2026-12-03): catching up after a rest. A photo searched while a
  // search site rested (robot check, blank pages, or "looks broken") without that site OWES it a
  // search: { photoId: { e: ['google'], at } } in storage fcOwed (newest 5,000). Keep searching
  // gives owed photos every other turn on that site once the rest is over (runner.js).
  let oweChain = Promise.resolve();
  // 2026-12-21 (the stats of Dec 16 and 17): Bing refuses some photos every time. A catch-up search
  // on Bing alone that was refused was never counted, so the same photos stood first in line again
  // every hour and took every other turn (149 of Bing's 155 refusals in one day). Now each site a
  // photo owes keeps its tries: after a refusal it waits 2 hours, then a day, then a week, and
  // after the 4th the site is let go. The photo's next normal search asks that site again.
  const OWE_WAIT = [2 * 3600000, 24 * 3600000, 7 * 24 * 3600000];
  function oweTry(v, e, now) {
    const n = ((v.n || {})[e] || 0) + 1;
    v.n = { ...v.n, [e]: n };
    if (n > OWE_WAIT.length) return false;             // let go
    v.w = { ...v.w, [e]: now + OWE_WAIT[n - 1] };
    return true;
  }
  // A catch-up search that got nothing at all: tried = the sites that refused it or never answered.
  // add = the ones of those that are kept for later even when the photo owed nothing before.
  function oweFail(id, tried, add = []) {
    const run = async () => {
      const ix = (await api.storage.local.get('fcOwed')).fcOwed || {}, now = Date.now();
      const more = add.filter(e => !((ix[id] || {}).e || []).includes(e));
      if (more.length) {
        const p = await DB.get('photos', id).catch(() => null);
        if (p) { p.owe = [...new Set([...(p.owe || []), ...more])]; await DB.put('photos', p); ix[id] = { at: now, ...(ix[id] || {}), e: p.owe }; }
      }
      const v = ix[id];
      if (!v) return;
      const left = (v.e || []).filter(e => !tried.includes(e) || oweTry(v, e, now));
      const gone = left.length < (v.e || []).length;
      if (left.length) v.e = left; else delete ix[id];
      if (gone) {
        if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.catch.letGo');
        const p = await DB.get('photos', id).catch(() => null);
        if (p) { if (left.length) p.owe = left; else delete p.owe; await DB.put('photos', p); }
      }
      await api.storage.local.set({ fcOwed: ix });
    };
    return (oweChain = oweChain.then(run, run).catch(e => console.warn('PageProof catch-up list:', e)));
  }
  // 2026-12-15: `more` = sites that had a one-off hiccup with this photo (Bing turned it down, a
  // server error page): owed too, so the photo gets its search there on a later turn.
  // `tried` = the ones of those that did answer and refused: they wait before the next try.
  function oweUpdate(p, done, quick, more, tried) {
    const run = async () => {
      const st = await api.storage.local.get(['rsSettings', 'fcRest', 'fcOwed']);
      const on = { google: true, yandex: true, bing: true, ...(((st.rsSettings || {}).engines) || {}) };
      const rest = st.fcRest || {}, broken = await brokenEngines(), now = Date.now();
      const owe = new Set((p.owe || []).filter(e => on[e]));
      for (const e of done) owe.delete(e);
      for (const e of more || []) if (on[e] && !done.includes(e)) owe.add(e);
      for (const e of OWE_ENGINES) if (on[e] && !done.includes(e) && !(quick && e === 'google') && ((rest[e] || 0) > now || broken[e])) owe.add(e);
      const ix = st.fcOwed || {}, had = ix[p.id];
      const v = { at: (had && had.at) || now, n: { ...((had && had.n) || {}) }, w: { ...((had && had.w) || {}) } };
      for (const e of tried || []) if (owe.has(e) && !oweTry(v, e, now)) owe.delete(e);
      for (const k of ['n', 'w']) { for (const e of Object.keys(v[k])) if (!owe.has(e)) delete v[k][e]; if (!Object.keys(v[k]).length) delete v[k]; }
      if (owe.size) { p.owe = [...owe]; ix[p.id] = { ...v, e: p.owe }; } else { delete p.owe; delete ix[p.id]; }
      if (!had && !owe.size) return;
      const ids = Object.keys(ix);
      if (ids.length > 5000) for (const id of ids.sort((a, b) => ix[a].at - ix[b].at).slice(0, ids.length - 5000)) delete ix[id];
      await api.storage.local.set({ fcOwed: ix });
    };
    return (oweChain = oweChain.then(run, run).catch(e => console.warn('PageProof catch-up list:', e)));
  }
  const OWE_ENGINES = ['google', 'yandex', 'bing'];
  // How many photos each site owes: { google: 12, yandex: 0, bing: 3 }.
  async function owedCounts() {
    const ix = (await api.storage.local.get('fcOwed')).fcOwed || {}, n = { google: 0, yandex: 0, bing: 0 };
    for (const v of Object.values(ix)) for (const e of v.e || []) if (e in n) n[e]++;
    return n;
  }
  // Photos that wait before a site is asked about them again (it turned them down, hiccuped, or had
  // no matches). Keep searching leaves them out of that site's normal line until then.
  async function owedWaiting(e) {
    const ix = (await api.storage.local.get('fcOwed')).fcOwed || {}, now = Date.now();
    return Object.keys(ix).filter(id => (ix[id].e || []).includes(e) && ((ix[id].w || {})[e] || 0) > now);
  }
  // The oldest owed photo for any of these sites (not in skip): { p, engines } or null.
  async function owedNext(engines, skip = new Set()) {
    const ix = (await api.storage.local.get('fcOwed')).fcOwed || {};
    // Bug check 4 (2026-12-07): "Skip for now" photos and clients whose searching was turned off
    // were still searched here (the normal line leaves them out). They wait now; nothing is lost.
    const later = new Set(await laterIds().catch(() => []));
    const now = Date.now(), ready = id => (ix[id].e || []).filter(e => engines.includes(e) && !(((ix[id].w || {})[e] || 0) > now));
    const ids = Object.keys(ix).filter(id => !skip.has(id) && !later.has(id) && ready(id).length).sort((a, b) => ix[a].at - ix[b].at);
    let gone = false;
    const on = new Map();
    for (const id of ids.slice(0, 40)) {
      const p = await DB.get('photos', id).catch(() => null);
      if (!p || p.gone || p.movedTo || p.unreadable || p.stopped) { delete ix[id]; gone = true; continue; }
      if (!on.has(p.client)) on.set(p.client, ((await DB.get('clients', p.client).catch(() => null)) || {}).searching === true);
      if (!on.get(p.client)) continue;
      if (gone) await api.storage.local.set({ fcOwed: ix });
      return { p, engines: ready(id) };
    }
    if (gone) await api.storage.local.set({ fcOwed: ix });
    return null;
  }
  // 2026-12-10: sites that are failing but not resting yet: FAIL_WARN failures in a row, or a site
  // that has never given results on this computer and failed twice. { google: { fails, never, why, at } }
  async function engineWarnings() {
    const now = Date.now(), out = {};
    for (const [e, h] of Object.entries(await engines())) {
      if (!h || h.until > now) continue;
      const f = h.fails || 0, never = !h.ok;
      if (f >= FAIL_WARN || (never && f >= 2)) out[e] = { fails: f, never, why: h.lastWhy || '', at: h.lastWhyAt || h.last || 0 };
    }
    return out;
  }
  async function brokenEngines() {
    const now = Date.now();
    return Object.fromEntries(Object.entries(await engines()).filter(([, h]) => h.until > now).map(([e, h]) => [e, h.until]));
  }
  // "Try it now": the very next photo tests the site again.
  async function retryEngine(e) {
    const all = await engines();
    if (all[e]) { delete all[e].until; all[e].zeros = Math.max(0, (ENGINE_LIMIT[e] || 30) - 1) * (all[e].why === 'zeros' ? 1 : 0); all[e].fails = all[e].why === 'fails' ? FAIL_LIMIT - 1 : 0; all[e].unread = all[e].why === 'unread' ? UNREAD_LIMIT - 1 : 0; all[e].word = all[e].why === 'word' ? WORD_LIMIT - 1 : 0; await api.storage.local.set({ fcEngines: all }); }
  }

  // ---------------------------------------------------------------- how long things take
  // The last time and the slowest time of a few jobs, for "Is everything working?" and
  // "Copy details for support". Numbers only: never a file name or a client's name.
  let perfBuf = null, perfT = null;
  function perf(name, ms, n) {
    if (typeof PP_STATS !== 'undefined') PP_STATS.time('drive.' + name, ms);
    perfBuf = perfBuf || {};
    const pb = perfBuf[name] || { max: 0, runs: 0 };
    perfBuf[name] = { ms: Math.round(ms), n: n == null ? undefined : n, max: Math.max(pb.max, Math.round(ms)), runs: pb.runs + 1 };
    clearTimeout(perfT);
    perfT = setTimeout(async () => {
      const buf = perfBuf; perfBuf = null;
      try {
        const all = (await api.storage.local.get('fcPerf')).fcPerf || {};
        // Counted for this version on its own too (2026-12-23): the support details then show what an update changed.
        const ver = api.runtime.getManifest().version;
        for (const [k, v] of Object.entries(buf)) { const o = all[k] || { max: 0, runs: 0 }; const same = o.ver === ver; all[k] = { ms: v.ms, n: v.n, at: Date.now(), max: Math.max(o.max || 0, v.max), runs: (o.runs || 0) + v.runs, ver, vRuns: (same ? o.vRuns : 0) + v.runs, vMax: Math.max(same ? o.vMax : 0, v.max) }; }
        await api.storage.local.set({ fcPerf: all });
      } catch (e) { /* not important */ }
    }, 1500);
  }
  // A freeze of 0.2 seconds or more: how long, on which page, and the steps behind it (2026-12-24).
  // Every PageProof tab shares one line of work, so the Keep searching and search tabs count too.
  let froze = null;
  function freezeWatch(where, always) {
    const note = e => {
      if (e.duration < 200 || (!always && document.visibilityState !== 'visible')) return;
      if (always) perf('tabFroze', e.duration); else perf('pageFroze', e.duration);
      // A page inside this one (New search, All searches in the big page) has steps of its own.
      let S = PP_STEP, from = e.startTime, sub = '';
      if (e.name && e.name !== 'self') {
        sub = ' (' + e.name + ')';
        try { for (const f of document.querySelectorAll('iframe')) { const w = f.contentWindow; if (w && w.ppSteps) { S = w.ppSteps; from = e.startTime + performance.timeOrigin - w.performance.timeOrigin; sub = ' (the page inside it)'; } } } catch (x) { /* not ours to read */ }
      }
      const one = { at: Date.now(), ms: Math.round(e.duration), where: where() + sub, open: Math.round(e.startTime / 1000), v: api.runtime.getManifest().version, steps: S.during(from, from + e.duration).slice(0, 3) };
      if (froze) { froze.push(one); return; }
      froze = [one];
      setTimeout(async () => {
        const add = froze; froze = null;
        try { const old = (await api.storage.local.get('ppFreezes')).ppFreezes || []; await api.storage.local.set({ ppFreezes: [...add.reverse(), ...old].slice(0, 15) }); } catch (x) { /* not important */ }
      }, 1200);
    };
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) note(e); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* Firefox has no such list */ }
  }
  const timed = async (name, fn, count) => { const t0 = Date.now(); const r = await fn(); perf(name, Date.now() - t0, count ? count(r) : undefined); return r; };

  // ---------------------------------------------------------------- photos from a search
  // A photo you searched that is not in Drive (dragged in, pasted) is kept by its fingerprint.
  // Its client: a client's name in the file name, else "Client unknown" until you set it once.
  async function photoForPic(pic) {
    if (pic.fcId) { const p = await DB.get('photos', pic.fcId); if (p) return p; }
    const same = pic.hash ? await DB.by('photos', 'hash', pic.hash) : [];
    if (same.length) return same.find(p => !p.gone) || same[0];
    const id = 'h:' + pic.hash;
    const old = await DB.get('photos', id);
    if (old) return old;
    const names = (await DB.all('clients')).map(c => c.name).sort((a, b) => b.length - a.length);
    const low = pic.name.toLowerCase();
    const client = names.find(n => n.length > 2 && low.includes(n.toLowerCase())) || '';
    const p = { id, client, name: pic.name, rel: '', folder: '', year: yearOf(pic.name), quarter: 0, day: dayOf(pic.name), flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, added: Date.now(), uploaded: true };
    p.order = newness(p);
    return p;
  }

  // ---------------------------------------------------------------- copies found
  // A copy is one link for one photo. status: new · later (Check later) · stolen · licensed · removed
  // (skip keeps it new, but puts it at the back of the review line).
  // online: up · gone · back
  const SOCIAL = /(^|\.)(facebook|fb|instagram|twitter|x|threads|tiktok|pinterest|reddit|tumblr|linkedin|vk|weibo|youtube|flickr|snapchat|telegram|t)\.(com|net|me|org|ru)$/;
  const CDN_SOCIAL = /(fbcdn\.net|cdninstagram\.com|twimg\.com|pinimg\.com|redd\.it|tiktokcdn|vkuserphoto|sinaimg)/;
  const SHOP = /(^|\.)(etsy|amazon|ebay|redbubble|teepublic|zazzle|aliexpress|temu|shein|walmart|society6|cafepress|spreadshirt|teespring|printful|shopify|mercari|poshmark|depop|wish)\./;
  const BAD_END = /\.(xyz|top|shop|online|site|buzz|click|icu|cyou|rest|monster|lol|cfd|sbs|bond|live|fun|space|store|vip|win|loan|work|info|biz|pw|tk|ml|ga|cf|gq)$/;
  // Country-code endings (.fr, .lt, .com.tr ...). Endings that many sites use outside their country
  // (.io, .co, .tv, .me, .ai, .fm, .ly ...) are left out on purpose: they don't say where a site is.
  const SHOWN_START = ['United States', 'Puerto Rico'];   // 4.24: countries shown in Copies found to start
  const COUNTRY = { ru: 'Russia', su: 'Russia', cn: 'China', vn: 'Vietnam', in: 'India', id: 'Indonesia', tr: 'Turkey', br: 'Brazil', uk: 'United Kingdom', gb: 'United Kingdom', ca: 'Canada', au: 'Australia', de: 'Germany', fr: 'France', it: 'Italy', es: 'Spain', nl: 'Netherlands',
    pl: 'Poland', ua: 'Ukraine', jp: 'Japan', kr: 'South Korea', mx: 'Mexico', ar: 'Argentina', ph: 'Philippines', pk: 'Pakistan', bd: 'Bangladesh', ng: 'Nigeria', za: 'South Africa', ir: 'Iran', th: 'Thailand', my: 'Malaysia', sg: 'Singapore',
    hk: 'Hong Kong', tw: 'Taiwan', ie: 'Ireland', nz: 'New Zealand', se: 'Sweden', no: 'Norway', dk: 'Denmark', fi: 'Finland', be: 'Belgium', ch: 'Switzerland', at: 'Austria', pt: 'Portugal', gr: 'Greece', cz: 'Czechia', ro: 'Romania',
    hu: 'Hungary', il: 'Israel', ae: 'United Arab Emirates', sa: 'Saudi Arabia', eg: 'Egypt', cl: 'Chile', pe: 'Peru', by: 'Belarus', kz: 'Kazakhstan', rs: 'Serbia', bg: 'Bulgaria', hr: 'Croatia', sk: 'Slovakia', lt: 'Lithuania', lv: 'Latvia', ee: 'Estonia', us: 'United States',
    si: 'Slovenia', ba: 'Bosnia and Herzegovina', mk: 'North Macedonia', al: 'Albania', md: 'Moldova', ge: 'Georgia', am: 'Armenia', az: 'Azerbaijan', uz: 'Uzbekistan', kg: 'Kyrgyzstan', tj: 'Tajikistan', tm: 'Turkmenistan',
    mn: 'Mongolia', lu: 'Luxembourg', is: 'Iceland', mt: 'Malta', cy: 'Cyprus', mc: 'Monaco', li: 'Liechtenstein', ad: 'Andorra', sm: 'San Marino', ve: 'Venezuela', ec: 'Ecuador', bo: 'Bolivia', py: 'Paraguay', uy: 'Uruguay',
    cr: 'Costa Rica', pa: 'Panama', gt: 'Guatemala', hn: 'Honduras', sv: 'El Salvador', ni: 'Nicaragua', do: 'Dominican Republic', cu: 'Cuba', jm: 'Jamaica', pr: 'Puerto Rico', tt: 'Trinidad and Tobago',
    ma: 'Morocco', dz: 'Algeria', tn: 'Tunisia', ke: 'Kenya', gh: 'Ghana', et: 'Ethiopia', tz: 'Tanzania', ug: 'Uganda', zw: 'Zimbabwe', zm: 'Zambia', sn: 'Senegal', ci: 'Ivory Coast', cm: 'Cameroon', ao: 'Angola', mz: 'Mozambique', na: 'Namibia', bw: 'Botswana', rw: 'Rwanda',
    qa: 'Qatar', kw: 'Kuwait', bh: 'Bahrain', om: 'Oman', jo: 'Jordan', lb: 'Lebanon', iq: 'Iraq', sy: 'Syria', ye: 'Yemen', af: 'Afghanistan', np: 'Nepal', lk: 'Sri Lanka', mm: 'Myanmar', kh: 'Cambodia', mo: 'Macau', kp: 'North Korea' };
  // Speed check round 3: the same few thousand site names are asked about on every redraw, so
  // each answer is kept (the list is emptied when it grows very large).
  const BASE = new Map();
  const baseOf = site => {
    const k = String(site || ''); let b = BASE.get(k);
    if (b === undefined) { if (BASE.size > 50000) BASE.clear(); b = k.split('.').slice(/\.(co|com|net|org|gov|edu|ac|ltd|plc|me|or|ne|go)\.[a-z]{2}$/.test(k) ? -3 : -2).join('.'); BASE.set(k, b); }
    return b;
  };
  // Speed (2026-12-23): asked for every copy, several times on every redraw. Kept per site.
  const CTRY = new Map();
  function countryOf(site) {
    const k = String(site || ''); let c = CTRY.get(k);
    if (c === undefined) { if (CTRY.size > 50000) CTRY.clear(); c = countryOf1(k); CTRY.set(k, c); }
    return c;
  }
  function countryOf1(site) { const end = String(site || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '').split('.').pop(); return COUNTRY[end] || ''; }
  // 2026-12-03 (Ben): only the web address ending (.au, .co.uk, .de ...) hides a website copy.
  // A country read from the site's own page (its language or address) is shown as a fact but
  // never hides a copy. Sites on the "We can pursue" list (a foreign site with a US company you can
  // go after, like dailymail.co.uk) always show, whatever their ending.
  function pursueKey(v) {
    let s = String(v || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').split(/[/?#\s]/)[0].replace(/:\d+$/, '').replace(/\.$/, '').replace(/^www\d*\./, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return '';
    return baseOf(s);
  }
  function canPursue(site, list) {
    if (!list || !list.length) return false;
    const s = String(site || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, ''), b = pursueKey(s);
    return list.some(x => x && (x === b || s === x || s.endsWith('.' + x)));
  }
  // The country (from the ending) that keeps this site's copies out of view, or '' if they show.
  function countryHides(site, shown, pursue) {
    const ct = countryOf(site);
    if (!ct || (shown || SHOWN_START).includes(ct) || canPursue(site, pursue)) return '';
    return ct;
  }
  // 4.56.1: most copies are on .com / .net / odd endings that don't say a country, so Country said
  // "Not known" for nearly everything. The site's own page usually says it: its address in the
  // site's data, its locale (og:locale "tr_TR", <html lang="bg-BG">), or a language spoken in just
  // one country (Bulgarian, Turkish ...). English, Spanish, French, German, Portuguese, Arabic,
  // Russian, Chinese, Dutch and other many-country languages never count on their own.
  const LANG_COUNTRY = { bg: 'bg', tr: 'tr', el: 'gr', cs: 'cz', sk: 'sk', pl: 'pl', hu: 'hu', ro: 'ro', uk: 'ua', it: 'it', ja: 'jp', ko: 'kr', vi: 'vn', th: 'th', id: 'id', ms: 'my',
    he: 'il', iw: 'il', fa: 'ir', hr: 'hr', sr: 'rs', sl: 'si', lt: 'lt', lv: 'lv', et: 'ee', fi: 'fi', sv: 'se', da: 'dk', no: 'no', nb: 'no', nn: 'no', is: 'is', ka: 'ge', hy: 'am',
    az: 'az', kk: 'kz', uz: 'uz', mn: 'mn', bn: 'bd', ur: 'pk', hi: 'in', mr: 'in', te: 'in', gu: 'in', kn: 'in', ml: 'in', tl: 'ph', fil: 'ph', sq: 'al', mk: 'mk', bs: 'ba', be: 'by', km: 'kh', my: 'mm', ne: 'np', si: 'lk', am: 'et', sw: 'ke' };
  const NAME_CODE = {}; for (const [k, v] of Object.entries(COUNTRY)) if (!NAME_CODE[v.toLowerCase()]) NAME_CODE[v.toLowerCase()] = k;
  Object.assign(NAME_CODE, { usa: 'us', 'united states of america': 'us', uk: 'uk', 'great britain': 'uk', england: 'uk', 'türkiye': 'tr', turkiye: 'tr', 'czech republic': 'cz', 'republic of korea': 'kr', korea: 'kr', 'россия': 'ru', 'россия ': 'ru', 'българия': 'bg' });
  function codeName(code) { code = String(code || '').toLowerCase(); return COUNTRY[code === 'gb' ? 'uk' : code] || ''; }
  // Reads one page (text only, nothing runs). Returns { country, how } or null.
  function countryFromDoc(doc) {
    if (!doc) return null;
    for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
      let hit = '';
      const walk = o => {
        if (hit || !o || typeof o !== 'object') return;
        if (Array.isArray(o)) return o.forEach(walk);
        const a = o.address;
        // Only the site's own organisation counts (not a shop or place the article is about).
        if (a && typeof a === 'object' && /Organization|Corporation/.test([].concat(o['@type'] || []).join(' '))) { const v = a.addressCountry && (a.addressCountry.name || a.addressCountry); if (typeof v === 'string') hit = v.length === 2 ? codeName(v) : codeName(NAME_CODE[v.trim().toLowerCase()]); }
        if (o.publisher) walk(o.publisher);
        if (o['@graph']) walk(o['@graph']);
      };
      try { walk(JSON.parse(s.textContent)); } catch (e) { /* not valid */ }
      if (hit) return { country: hit, how: 'the address in the site\'s own data' };
    }
    const og = doc.querySelector('meta[property="og:locale"]');
    const tags = [og && og.getAttribute('content'), doc.documentElement && doc.documentElement.getAttribute('lang'), (doc.querySelector('meta[http-equiv="content-language" i]') || {}).content].filter(Boolean);
    for (const t of tags) {
      const m = /^([a-z]{2,3})[-_]([a-z]{2})$/i.exec(String(t).trim());
      // en-US is WordPress's default, used by sites all over the world, so it doesn't say anything.
      if (m && codeName(m[2]) && !(/^en$/i.test(m[1]) && /^us$/i.test(m[2]))) return { country: codeName(m[2]), how: 'the site\'s language setting (' + String(t).trim() + ')' };
    }
    for (const t of tags) {
      const l = String(t).trim().toLowerCase().split(/[-_]/)[0];
      if (LANG_COUNTRY[l]) return { country: codeName(LANG_COUNTRY[l]), how: 'the language of the site (' + l + ')' };
    }
    return null;
  }
  // Fills in the country for sites whose ending doesn't say it, reading the copy's page (or the
  // home page). The answer is kept with the site's facts (cc: '' = looked, nothing found).
  async function siteCountry(site, pageUrl) {
    const old = await DB.get('sites', site);
    if (old && old.cc !== undefined) return old.cc;
    let res = null;
    for (const url of [pageUrl, 'https://' + site + '/']) {
      if (!url || !/^https?:/.test(url) || res) continue;
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
        const r = globalThis.PP_PACE ? await PP_PACE.fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal }, 0) : await fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal });
        clearTimeout(t);
        if (!r || !r.ok || !/html/i.test(r.headers.get('content-type') || 'html')) continue;
        const html = (await r.text()).slice(0, 2e6);
        res = countryFromDoc(new DOMParser().parseFromString(ppInertHtml(html).replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/gi, ''), 'text/html'));
      } catch (e) { /* not reachable */ }
    }
    const f = (await DB.get('sites', site)) || { site, at: new Date().toISOString(), names: [], emails: [], phones: [], social: [], ids: [], pages: [], clues: [], partial: true };
    f.cc = res ? res.country : ''; f.ccHow = res ? res.how : '';
    await DB.put('sites', f);
    return f.cc;
  }
  // A few sites at a time; returns how many got a country.
  async function fillCountries(copies, max = 12) {
    const seen = new Set(), todo = [];
    for (const c of copies) {
      if (c.status === 'removed' || seen.has(c.site) || countryOf(c.site) || useOf(c) === 'social') continue;
      seen.add(c.site); todo.push(c);
    }
    const have = new Map((await DB.getMany('sites', todo.map(c => c.site))).filter(Boolean).map(f => [f.site, f]));
    const list = todo.filter(c => !have.has(c.site) || have.get(c.site).cc === undefined).slice(0, max);
    let n = 0, i = 0;
    await Promise.all([0, 1, 2, 3].map(async () => { while (i < list.length) { const c = list[i++]; if (await siteCountry(c.site, c.url).catch(() => '')) n++; } }));
    return { found: n, left: Math.max(0, todo.filter(c => !have.has(c.site) || have.get(c.site).cc === undefined).length - list.length) };
  }
  // 2026-12-10 (Ben): "Embed" tag. A picture on cloud hosting or an image service the site pays for
  // (CloudFront, S3, imgix, Cloudinary, wp.com, Google storage ...) is the site's own copy, not an
  // embed. Matched on the picture's main address only, so cdn.nypost.com still counts as nypost.com.
  const HOSTING = /(^|\.)(cloudfront\.net|akamaized\.net|akamaihd\.net|akamai\.net|akamaitechnologies\.com|edgesuite\.net|edgekey\.net|fastly\.net|fastlylb\.net|fastly\.com|cloudflare\.com|imagedelivery\.net|r2\.dev|cloudflarestorage\.com|cloudinary\.com|imgix\.net|imagekit\.io|sirv\.com|twic\.pics|wp\.com|wordpress\.com|squarespace-cdn\.com|squarespace\.com|wixstatic\.com|wix\.com|shopify\.com|shopifycdn\.com|ggpht\.com|googleusercontent\.com|googleapis\.com|gstatic\.com|blogspot\.com|blogger\.com|amazonaws\.com|media-amazon\.com|ssl-images-amazon\.com|azureedge\.net|azurefd\.net|windows\.net|digitaloceanspaces\.com|backblazeb2\.com|b-cdn\.net|bunnycdn\.com|kxcdn\.com|cdn77\.org|stackpathcdn\.com|stackpathdns\.com|jsdelivr\.net|githubusercontent\.com|github\.io|netlify\.app|vercel\.app|pages\.dev|firebasestorage\.app|appspot\.com|arcpublishing\.com|brightspotcdn\.com|ctfassets\.net|sanity\.io|storyblok\.com|prismic\.io|ghost\.io|hubspotusercontent[\w-]*\.net|hubspot\.net|wsimg\.com|weebly\.com|website-files\.com|webflow\.com|jimcdn\.com|zyrosite\.com|hostinger\.com|wpenginepowered\.com|wpengine\.com|kinsta\.cloud|pantheonsite\.io|typepad\.com|tumblr\.com|imgur\.com|ibb\.co|imgbb\.com|postimg\.cc|imageshack\.com|photobucket\.com|staticflickr\.com|flickr\.com|smugmug\.com|miro\.medium\.com|substackcdn\.com|gannett-cdn\.com|tegna-media\.com|ytimg\.com|vimeocdn\.com|libsyn\.com|imgbox\.com|weserv\.nl|statically\.io)$/;
  // Where the picture really comes from: wp.com's photo service (i0.wp.com/nypost.com/...) passes
  // another site's picture through, so the address inside it counts.
  function picHost(c) {
    const ix = c.img && /^https?:/.test(c.img) ? urlOf(c.img) : null;
    if (!ix) return '';
    const h = ix.host.replace(/^www\./, '').toLowerCase();
    const m = /^i\d\.wp\.com$/.test(h) && /^\/([a-z0-9-]+(\.[a-z0-9-]+)+)\//i.exec(ix.pathname);
    return m ? m[1].replace(/^www\./, '').toLowerCase() : h;
  }
  // The picture lives on the site's own servers or hosting: same main address, cloud hosting or an
  // image service, or a picture address with the site's own name in it (nyt.com for nytimes.com,
  // bostonglobe-prod.cdn.arcpublishing.com for bostonglobe.com).
  function ownHosting(ih, site) {
    if (!ih) return false;
    const b = baseOf(ih), sb = baseOf(site);
    if (b === sb || HOSTING.test(b) || HOSTING.test(ih) || /cdn$/.test(b.split('.')[0])) return true;
    const L = sb.split('.')[0], P = b.split('.')[0];
    return (L.length >= 4 && ih.includes(L)) || (P.length >= 3 && L.startsWith(P)) || (L.length >= 3 && P.startsWith(L));
  }
  function useOf(c) {
    const site = c.site || '';
    const ix = c.img && /^https?:/.test(c.img) ? urlOf(c.img) : null, ih = ix ? ix.host.replace(/^www\./, '') : '';
    // 4.9: social = the page itself is on a social site. A website showing an Instagram or X post
    // stays a website copy (Websites tab); its embedded post's account is read from its page.
    if (typeof PP_SOCIAL !== 'undefined' ? PP_SOCIAL.isSocial(site) : SOCIAL.test(site)) return 'social';
    if (CDN_SOCIAL.test(ih) && typeof PP_SOCIAL === 'undefined') return 'social';
    if (SHOP.test(site) || /\/(products?|shop|store|item|listing|buy)\//i.test(c.url || '') || /\.shop$|\.store$/.test(site)) return 'shop';
    if (!ih) return 'unknown';
    if (ownHosting(picHost(c), site.replace(/^www\./, '').toLowerCase())) return 'copied';
    return 'embedded';
  }
  // The other website the picture is pulled from ('nypost.com'), or '' when it isn't an embed.
  const embedFrom = c => c.use === 'embedded' || (!c.use && useOf(c) === 'embedded') ? baseOf(picHost(c)) : '';
  const USE = { copied: ['Copied onto their site', 'They saved the photo on their own server.'], embedded: ['Embed', 'Their page shows the photo straight from another website (hotlinked or embedded).'],
    social: ['Social post', 'Posted on Facebook, Instagram, X or a similar site.'], shop: ['Shop or ad', 'A shop page, product listing or ad. Commercial use.'], unknown: ['Not known', 'The search site didn\'t say where the photo file lives.'] };
  // Signs a site may be a copycat or fly-by-night. Only things PageProof can actually see.
  function riskOf(c, facts) {
    const why = [], site = c.site || '';
    if (BAD_END.test(site)) why.push('Ends in .' + site.split('.').pop());
    // 4.92 ("used too often"): real outlets like news18.com or a station's 1027 name are fine.
    if ((site.match(/-/g) || []).length >= 3 || /\d{5,}/.test(site.replace(/\.[a-z]+$/, ''))) why.push('Odd name');
    if (/(viral|trend|buzz|news24|daily24|wallpaper|free-?photo|hdwall|clip-?art)/.test(site)) why.push('Name used by copycat sites');
    if (facts && facts.created && ageDays(facts.created) < 365) why.push('Site is ' + Math.max(1, Math.round(ageDays(facts.created) / 30)) + ' months old');
    if (facts && facts.domainHidden) why.push('Owner hidden');
    const strong = why.filter(w => /Ends in|months old|copycat/.test(w)).length;
    // 4.92: most owner records are private now (privacy laws), big newspapers too, so a hidden
    // owner only adds to another sign and never makes a site yellow on its own.
    const counted = why.filter(w => w !== 'Owner hidden').length;
    return { level: strong >= 1 && why.length >= 2 ? 'sus' : counted ? 'watch' : 'ok', why };
  }
  // 4.92: the signs in a few words, for the row tag ("Worth a look: new site, .xyz ending").
  const riskShort = why => (why || []).map(w => /^Ends in (\S+)/.test(w) ? w.replace(/^Ends in (\S+)/, '$1 ending') : /months old/.test(w) ? 'new site' : w === 'Odd name' ? 'odd name' : /copycat/.test(w) ? 'copycat name' : w === 'Owner hidden' ? 'owner hidden' : w.toLowerCase()).join(', ');
  // 4.24: spam blog farms. Throwaway sites with a made-up name (serecoun.blog, adfomusto.blog) that
  // put each copy on a random-looking address of their own (ass4c61.serecoun.blog). Only signs
  // PageProof can see in the links; nothing is answered by itself. Returns Map copy id -> reasons.
  const SPAM_END = /\.(blog|xyz|top|shop|online|site|buzz|click|icu|cyou|rest|monster|lol|cfd|sbs|bond|live|fun|space|store|vip|win|loan|work|info|biz|pw|tk|ml|ga|cf|gq|life|world|today|club|website|pics|homes|beauty|hair|quest|autos|boats|mom|skin|makeup|cam|bar|uno|press|digital|ink|wiki|link|asia|mobi|cc|ws|fit|forum|yoga|help|best|guru|lat|run|kim|men|party|review|stream|download|racing|date|faith|trade|science|accountant|cricket|gdn|fyi|email|ltd|baby|bet|casa|charity|cooking|dog|horse|lifestyle|motorcycles|rocks|sale|shopping|tattoo|wang|ren|beer|blue|pink|red|black|vin|wine)$/;
  // Endings used almost only by spam and throwaway sites (dewwyt.run, fw65mw.fit): a copy there counts as
  // spam on its own. Endings real sites also use (.blog, .xyz, .top, .live, .info ...) still need a second sign.
  const JUNK_END = /\.(cfd|sbs|icu|cyou|bond|rest|monster|lol|autos|boats|mom|quest|hair|skin|makeup|beauty|yoga|motorcycles|pics|homes|run|fit|forum|click|buzz|lat|kim|men|party|review|stream|download|racing|date|faith|trade|science|accountant|cricket|gdn|wang|ren|bar|uno|cam|tk|ml|ga|cf|gq)$/;
  // Big blog and website hosts: everyone there gets their own sub-address, so these are never a farm.
  const BLOG_HOSTS = /(^|\.)(wordpress\.com|blogspot\.[a-z.]+|blogger\.com|tumblr\.com|medium\.com|substack\.com|wixsite\.com|weebly\.com|github\.io|netlify\.app|vercel\.app|pages\.dev|squarespace\.com|webflow\.io|jimdofree\.com|jimdosite\.com|over-blog\.com|livejournal\.com|ghost\.io|typepad\.com|home\.blog|art\.blog|travel\.blog|food\.blog|music\.blog|photo\.blog|business\.blog|news\.blog|fashion\.blog|data\.blog|video\.blog|car\.blog|game\.blog|design\.blog|family\.blog|school\.blog|health\.blog|film\.blog|sport\.blog|tech\.blog)$/;
  // A random-looking name part: letters and numbers mixed up (ass4c61, kl77lfl, vemv18u0g), or a long
  // run of letters with no vowels (xkqztr). "news24" or "blog2" (number only at the end) don't count.
  function randomLabel(l) {
    l = String(l || '').toLowerCase();
    if (!/^[a-z0-9]{5,24}$/.test(l)) return false;
    const flips = (l.match(/[a-z](?=\d)|\d(?=[a-z])/g) || []).length;
    if (/\d/.test(l) && /[a-z]/.test(l) && flips >= 2) return true;
    return l.length >= 6 && /[bcdfghjklmnpqrstvwxz]{5,}/.test(l);
  }
  // the name part may be several words joined by - (uqumo2us-amphtml): any random-looking piece counts.
  const randomPiece = l => String(l || '').split(/[-.]/).some(randomLabel);
  // "amphtml" in the address is a mark of one spam network (uqumo2us-amphtml.beauty-glam.makeup,
  // talkcorner.forum/amphtml/...). Real news sites use /amp/, not amphtml.
  const AMPHTML = /(^|[-.])amphtml([-.]|$)/;
  // Speed check round 5: each copy's address was read apart three times on every read of the list
  // (spam check, home page check, amphtml check). It is read apart once and kept.
  const URLS = new Map();
  const urlOf = u => {
    const k = String(u == null ? '' : u);
    let x = URLS.get(k);
    if (x === undefined) { if (URLS.size > 60000) URLS.clear(); try { const v = new URL(k); x = { host: v.hostname, pathname: v.pathname, search: v.search }; } catch (e) { x = null; } URLS.set(k, x); }
    return x;
  };
  const ampPath = u => { const x = urlOf(u); return !!x && /(^|\/)amphtml(\/|$)/i.test(x.pathname); };
  // Keyword-stuffed search pages (radioalacalle.com/kay+proctor+onlyfans+nude): a made-up page per
  // search, named by 3+ words joined with + right in the address. Real articles use - between words.
  // 4+ words on their own, or 3+ words with adult words or a throwaway ending (a shop's red+wedding+dress search stays clear).
  const PLUS_PAGE = /(^|\/)[^/?#.]+(\+[^/?#+.]+){2,}\/?$/, PLUS_LONG = /(^|\/)[^/?#.]+(\+[^/?#+.]+){3,}\/?$/;
  const ADULT = /(^|[^a-z])(onlyfans|nudes?|naked|porn\w*|xxx|nsfw|sex|leaked?|topless|hentai|camgirl|escort)([^a-z]|$)/i;
  const urlBits = u => { const x = urlOf(u); if (!x) return { path: '', all: '' }; if (!x.bits) { try { x.bits = { path: decodeURIComponent(x.pathname), all: decodeURIComponent(x.pathname + ' ' + x.search) }; } catch (e) { x.bits = { path: '', all: '' }; } } return x.bits; };
  // Sites that no longer exist (mrtechmi.com: the address leads nowhere). (2026-11-25): check
  // each website once when its copy is found, never again. Asks a public name lookup (Google's DNS)
  // whether the site's name still exists; "no such name" means gone. A failed lookup is tried next time.
  let GONE = null, GONE_BUSY = false;
  try { api.storage.onChanged.addListener(ch => { if (ch.ppGoneSites) GONE = ch.ppGoneSites.newValue || {}; }); } catch (e) { /* no storage events here */ }
  async function goneLoad() {
    if (!GONE) { try { GONE = (await api.storage.local.get('ppGoneSites')).ppGoneSites || {}; } catch (e) { GONE = {}; } }
    return GONE;
  }
  const goneHost = c => String(c.site || '').toLowerCase().replace(/^www\./, '');
  async function nameExists(host) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch('https://dns.google/resolve?type=A&name=' + encodeURIComponent(host), { credentials: 'omit', signal: ctl.signal });
      if (!r.ok) return null;
      const j = await r.json();
      return j.Status === 3 ? false : j.Status === 0 ? true : null;     // 3 = no such name
    } catch (e) { return null; } finally { clearTimeout(t); }
  }
  // Looks up up to 40 not-yet-checked websites of new copies, 4 at a time. Returns how many turned out gone.
  async function checkGone(copies) {
    if (GONE_BUSY) return 0;
    GONE_BUSY = true;
    try {
      const m = { ...(await goneLoad()) };
      const hosts = [...new Set(copies.filter(c => c.status === 'new' && c.use !== 'social' && /^https?:/i.test(c.url || '')).map(goneHost))]
        .filter(h => h && h.includes('.') && !(h in m) && !BLOG_HOSTS.test(h) && !(typeof PP_SOCIAL !== 'undefined' ? PP_SOCIAL.isSocial(h) : SOCIAL.test(h))).slice(0, 40);
      if (!hosts.length) return 0;
      let gone = 0, i = 0, changed = false;
      const one = async () => { while (i < hosts.length) { const h = hosts[i++], ok = await nameExists(h); if (ok === null) continue; m[h] = ok ? 1 : 0; changed = true; if (!ok) gone++; } };
      await Promise.all([one(), one(), one(), one()]);
      if (changed) { GONE = m; await api.storage.local.set({ ppGoneSites: m }); }
      return gone;
    } finally { GONE_BUSY = false; }
  }
  const GONE_WHY = 'Site no longer exists (its address leads nowhere)';
  // 2026-12-02: their page answered "not found" (404 / 410) or is a "Page not found" page
  // (Copies found reads each new website copy's page once: fc-found.js pageSweep).
  const PAGE_GONE_WHY = 'Their page is gone (it answers "Page not found")';
  // 2026-12-16 (Ben's picks 1-3 after kanotie.com): adult signs on their page, a page that only shows
  // a "Checking your browser" screen (photo from another site), and sites on the adult or gambling
  // lists (badsites.js) are hidden with the spam blogs too. The first reason says which.
  const ADULT_WHY = 'Adult site (signs on their page)', WALL_WHY = 'Their page only shows a "Checking your browser" screen';
  const LIST_ADULT_WHY = 'On a public list of adult sites', LIST_GAMBLE_WHY = 'On a public list of gambling or dating sites';
  const badOf = c => c.bad !== undefined ? c.bad : (typeof PP_BAD !== 'undefined' ? PP_BAD.of(c.site) : null);
  // 2026-12-10: X posts whose account was suspended, or that were deleted (fc-found.js xSweep).
  const X_SUSP_WHY = 'The X account was suspended', X_DEL_WHY = 'The X post was deleted';
  const homeOnly = u => { const x = urlOf(u); return !!x && /^\/?(index\.(html?|php))?$/i.test(x.pathname) && !x.search; };
  // Speed check (2026-12-01): worked out once per list of copies (pages ask several times per
  // redraw with the same list), again when the list or the gone-sites answers change.
  const SPAM_MEMO = new WeakMap();
  function spamMarks(copies) {
    const m = copies && typeof copies === 'object' ? SPAM_MEMO.get(copies) : null;
    if (m && m.gone === GONE && m.n === copies.length) return m.out;
    const it = spamMarks1(copies); let step = it.next(); while (!step.done) step = it.next();
    const out = step.value;
    if (copies && typeof copies === 'object') SPAM_MEMO.set(copies, { gone: GONE, n: copies.length, out });
    return out;
  }
  // The same marks, worked out with pauses, so a tab that opens doesn't freeze for it (2026-12-23).
  // Two parts of a page asking at once share the work. A list that changed meanwhile is done again.
  const SPAM_BUSY = new WeakMap();
  async function spamReady(copies) {
    const m = SPAM_MEMO.get(copies);
    if (m && m.gone === GONE && m.n === copies.length) return m.out;
    if (!SPAM_BUSY.has(copies)) SPAM_BUSY.set(copies, (async () => {
      const gone = GONE, n = copies.length, breathe = breather(12, 'checking copies for spam'), it = spamMarks1(copies);
      let step; while (!(step = it.next()).done) await breathe();
      if (gone === GONE && n === copies.length) SPAM_MEMO.set(copies, { gone, n, out: step.value });
    })().finally(() => SPAM_BUSY.delete(copies)));
    await SPAM_BUSY.get(copies);
    return spamMarks(copies);
  }
  // Which copies are hidden, worked out with pauses: hiddenCopy then only looks the answer up.
  async function hiddenReady(copies, list) {
    const breathe = breather(12, 'checking copies for hidden sites');
    for (let i = 0; i < copies.length; i++) { hiddenCopy(copies[i], list); if (i % 50 === 49) await breathe(); }
  }
  function* spamMarks1(copies) {   // stops every 50 copies, for spamReady
    const out = new Map(), subs = new Map();
    const parts = c => {
      const site = String(c.site || '').toLowerCase().replace(/^www\./, ''), base = baseOf(site);
      return { site, base, sub: site.length > base.length ? site.slice(0, site.length - base.length - 1) : '' };
    };
    const skip = (c, p) => !p.site || BLOG_HOSTS.test(p.site) || c.use === 'social' || (typeof PP_SOCIAL !== 'undefined' ? PP_SOCIAL.isSocial(p.site) : SOCIAL.test(p.site));
    // Speed (2026-12-17): each copy's site is taken apart once per pass over the list, not twice,
    // and each made-up-addresses answer is worked out once per site, not once per copy.
    const ps = new Array(copies.length), sk = new Array(copies.length), farms = new Map();
    for (let i = 0; i < copies.length; i++) {
      if (i % 50 === 49) yield;
      const c = copies[i], p = ps[i] = parts(c);
      if ((sk[i] = skip(c, p)) || !p.sub) continue;
      if (!subs.has(p.base)) subs.set(p.base, new Set());
      subs.get(p.base).add(p.sub);
    }
    const randomFarmOf = base => {
      let r = farms.get(base);
      if (r === undefined) { r = [...subs.get(base)].filter(x => randomPiece(x.split('.')[0])).length >= 2; farms.set(base, r); }
      return r;
    };
    for (let i = 0; i < copies.length; i++) {
      const c = copies[i];
      if (i % 50 === 49) yield;
      if (c.backIn) continue;      // Set aside (Pixmole picks): you brought it back, so it stays in New
      if (c.pageGone && c.status !== 'stolen') { out.set(c.id, [PAGE_GONE_WHY]); continue; }
      if (c.xGone && c.status !== 'stolen') { out.set(c.id, [c.xGone.k === 'suspended' ? X_SUSP_WHY : X_DEL_WHY]); continue; }
      const p = ps[i];
      if (sk[i]) continue;
      if (c.status !== 'stolen') {
        if (c.pageAdult && c.pageAdult.length) { out.set(c.id, [ADULT_WHY, ...c.pageAdult]); continue; }
        const bad = badOf(c);
        if (bad && (bad.kind === 'adult' || bad.kind === 'gamble')) { out.set(c.id, [bad.kind === 'adult' ? LIST_ADULT_WHY : LIST_GAMBLE_WHY]); continue; }
        if (c.pageWall) { out.set(c.id, [WALL_WHY]); continue; }
      }
      const first = p.sub.split('.')[0], rnd = !!first && randomPiece(first);
      const cheap = SPAM_END.test(p.base), home = homeOnly(c.url), farm = (subs.get(p.base) || new Set()).size;
      const randomFarm = farm >= 3 && randomFarmOf(p.base);
      // the site name itself made up, on a throwaway ending (fw65mw.fit). Stricter than for the
      // sub-address: no vowels at all, or letters and numbers switching 3+ times (k9dog, mp3juice don't count).
      const baseName = p.base.split('.')[0];
      const rndBase = cheap && randomLabel(baseName) && (!/[aeiouy]/.test(baseName) || (baseName.match(/[a-z](?=\d)|\d(?=[a-z])/g) || []).length >= 3);
      const amp = AMPHTML.test(p.sub), ampP = ampPath(c.url);
      const gone = !!GONE && GONE[goneHost(c)] === 0;
      if (gone) { out.set(c.id, [GONE_WHY]); continue; }
      const ub = urlBits(c.url), adult = ADULT.test(ub.path.replace(/[-_+/]/g, ' '));
      const plus = PLUS_LONG.test(ub.path) || (PLUS_PAGE.test(ub.path) && (adult || cheap || rnd));
      if (!(rnd && (cheap || home || farm >= 3)) && !(randomFarm && (cheap || home)) && !rndBase && !(amp && (rnd || cheap)) && !(ampP && cheap) && !plus && !(adult && (cheap || rnd)) && !JUNK_END.test(p.base)) continue;
      const why = [];
      if (plus) why.push('Search-words page (' + ub.path.replace(/^\/+|\/+$/g, '').split('/').pop().slice(0, 50) + '), not an article');
      if (adult) why.push('Adult words in the address');
      if (rnd) why.push('Random-looking address (' + first + ')');
      if (rndBase) why.push('Made-up site name (' + baseName + ')');
      if (amp || ampP) why.push('"amphtml" in the address, a spam network mark');
      if (JUNK_END.test(p.base)) why.push('Ending .' + p.base.split('.').pop() + ' is used almost only by spam sites');
      else if (cheap) why.push('Throwaway ending .' + p.base.split('.').pop());
      if (farm >= 3) why.push(p.base + ' shows up under ' + farm + ' different made-up addresses');
      if (home) why.push('Only the home page, no article');
      out.set(c.id, why);
    }
    return out;
  }
  async function copiesOf(photoId) { return DB.by('copies', 'photo', photoId); }
  // 2026-11-30: parts of a page asking at the same moment share one read, and the last list read is
  // kept (COPIES_LAST) for allCopiesSoft below.
  let COPIES_P = null, COPIES_P_GEN = -1, COPIES_LAST = null;
  async function allCopies() {
    if (COPIES) return COPIES;
    if (COPIES_P && COPIES_P_GEN === COPIES_GEN) return COPIES_P;
    const gen = COPIES_P_GEN = COPIES_GEN;
    const p = COPIES_P = (async () => {
      const t0 = Date.now(), base = COPY_BASE && COPY_DIRTY && t0 - COPY_BASE.at < COPY_FULL ? COPY_BASE : null, read = { since: new Set() };
      COPY_READS.add(read);
      try {
        const list = base ? await patchCopies(base.list, [...COPY_DIRTY]) : await DB.all('copies');
        // Changes that came in while reading stay marked for the next look.
        if (read.since && COPIES_P === p) { COPY_BASE = { at: base ? base.at : t0, list }; COPY_DIRTY = read.since; }
        if (gen === COPIES_GEN) COPIES = COPIES_LAST = list;      // nothing changed while reading
        perf(base ? 'readSomeCopies' : 'readCopies', Date.now() - t0, base ? undefined : list.length);
        return list;
      } finally { COPY_READS.delete(read); }
    })();
    p.finally(() => { if (COPIES_P === p) COPIES_P = null; }).catch(() => {});
    return p;
  }
  // The list with only these copies read again: a new list, in the same order as a full read (by id).
  async function patchCopies(list, ids) {
    if (!ids.length) return list.slice();
    const now = await DB.getMany('copies', ids), fresh = new Map(ids.map((id, i) => [id, now[i]])), out = [];
    for (const c of list) { if (!fresh.has(c.id)) { out.push(c); continue; } const f = fresh.get(c.id); if (f) out.push(f); fresh.delete(c.id); }
    const add = [...fresh.values()].filter(Boolean);
    if (add.length) { out.push(...add); out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); }
    return out;
  }
  // For counts that can be a minute old (Keep searching's Watching row, the rule suggestions):
  // the last list at once, with a fresh read started in the background.
  async function allCopiesSoft() {
    if (COPIES || !COPIES_LAST) return allCopies();
    allCopies().catch(() => {});
    return COPIES_LAST;
  }
  // 4.8.2: the "new copies" number (menu, toolbar dot, side panel) counts only the new copies
  // Copies found shows: copies on hidden sites or from hidden countries stay out of it. Before,
  // it counted every new copy in the store, so hidden ones kept the number up after "All caught up".
  // 4.23.1: the hidden list is read once and kept until it changes (a long list made every page slow).
  let HID = null, HID_GEN = 0;
  // Speed (2026-12-16): the Stolen before links list (tens of thousands of links) is kept here
  // until it changes. Before, every page draw read the whole list from the browser again.
  let SBL = null, SBL_GEN = 0;
  try { api.storage.onChanged.addListener(ch => { if (ch.rsHidden) { HID = null; HID_GEN++; } if (ch.rsStolen) { SBL = null; SBL_GEN++; } }); } catch (e) { /* no storage events here */ }
  // 4.24: also leaves out website copies from countries not shown, and government accounts
  // (unless Show government is on), the same as Copies found.
  // The two numbers (new copies, stolen copies waiting for a capture). Bug and speed check
  // (2026-12-01): working them out reads every copy found, which took about a second with 5,000
  // copies, so the pop-up opened blank for a moment each time. They are kept and used again
  // until something changes (a copy, a hidden site, a saved pack, a Show switch), like Home does.
  // The background works them out again 2 seconds after each change (with the toolbar tooltip),
  // so the pop-up nearly always finds them ready.
  // "To capture" is now counted the same way as Home's "waiting for a capture" (a page whose pack
  // was saved from another capture of it is left out); it used to count more than Home.
  async function popNums() {
    const got = await api.storage.local.get(['fcChanged', 'rsHidden', 'log', 'fcShownCountries', 'fcPursueSites', 'ppShowGov', 'ppShowReposts', 'ppShowPerson', 'fcSpam', 'ppPopNums', 'fcHtOut']);
    const log = got.log || [], hid = got.rsHidden || [];
    const key = JSON.stringify(['p1', (got.fcChanged && got.fcChanged.at) || 0, hid.length, log.length, log.reduce((n, e) => n + ((e.saves || []).length), 0), got.fcShownCountries || '', got.fcPursueSites || '', !!got.ppShowGov, !!got.ppShowReposts, !!got.ppShowPerson, got.fcSpam || '', (got.fcHtOut && got.fcHtOut.at) || 0, new Date().toDateString()]);
    const c = got.ppPopNums;
    if (c && c.key === key && Date.now() - c.at < 30 * 60000) return c;
    let nNew = 0, nStolen = 0;
    try { nNew = await countNew(); } catch (e) { /* nothing found yet */ }
    try {
      const saved = new Set();
      for (const e of log) if (e.saves && e.saves.some(x => x.at)) saved.add(pageKey(e.url));
      nStolen = (await allCopies()).filter(c => c.status === 'stolen' && !c.packAt && !hiddenCopy(c, hid) && ![c.url, ...(c.alts || []), c.rp && c.rp.post].filter(Boolean).some(u => saved.has(pageKey(u)))).length;
    } catch (e) { /* none */ }
    const out = { key, at: Date.now(), nNew, nStolen };
    await api.storage.local.set({ ppPopNums: out }).catch(() => {});
    return out;
  }
  // The page keys of the Stolen before links list (kept until the list changes).
  // Speed (2026-12-16): with 50,000 links, working out every link's page key took about half a
  // second each time a PageProof page opened (and again in the background). The keys are now also
  // kept in the browser's database (meta 'stolenKeys') next to a fingerprint of the list and of the
  // page key rule itself, so a page that opens only reads them. A changed list, or a changed rule
  // after an update, has another fingerprint and is worked out afresh.
  let SB = { list: null, sig: '', arr: [], keys: new Set() }, SBP = null;
  function listSig(list) {                       // (joined first: one tight loop over one text is about ten times quicker)
    const text = list.join('\n');
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  let PK_RULE = '';
  const pkRule = () => PK_RULE || (PK_RULE = listSig([String(pageKey1), String(TRACK), typeof RS_UTIL !== 'undefined' ? String(RS_UTIL.TRACK_TAG) : '']));
  // The page key of every link of the list, in the list's order.
  async function stolenKeys(list) {
    if (!Array.isArray(list) || !list.length) return [];
    if (SB.list === list && SB.arr.length === list.length) return SB.arr;
    if (SBP && SBP.list === list) return SBP.p;
    const p = (async () => {
      const sig = list.length + ':' + listSig(list) + ':' + pkRule();
      if (SB.sig === sig) { SB.list = list; return SB.arr; }
      let rec = await meta.get('stolenKeys').catch(() => null);
      if (!rec || rec.sig !== sig || !Array.isArray(rec.keys) || rec.keys.length !== list.length) {
        rec = { sig, keys: list.map(pageKey1) };
        meta.set('stolenKeys', rec).catch(() => {});
      }
      SB = { list, sig, arr: rec.keys, keys: new Set(rec.keys) };
      return SB.arr;
    })();
    SBP = { list, p };
    try { return await p; } finally { if (SBP && SBP.p === p) SBP = null; }
  }
  async function stolenPages(list) {
    if (!Array.isArray(list) || !list.length) return new Set();
    await stolenKeys(list);
    return SB.keys;
  }
  // 2026-12-28 (Ben: "Are you not able to just immediately know that should be rejected?"): a search
  // site listed a social post, and the picture it gave for the post is plainly another one. Such a copy
  // goes straight to Set aside ("Different picture"), never to New, and PageProof does not open the post
  // to look for your photo behind that picture (Ben's choice: none of about 850 of them was ever Stolen,
  // and opening them used up the page limits). Bring back puts it in New and has the post checked.
  // Never a copy you answered or added.
  const POSTCHK_V = 2;             // the post check's version (ui/fc-found.js)
  const coverOut = c => !!c && !!c.cover && c.status === 'new' && c.use === 'social' && !c.backIn && !c.rescued
    && !/by hand/.test(c.by || '') && !/^https?:/i.test(c.img || '') && !(c.postChk && c.postChk.v === POSTCHK_V);
  async function countNew() { return (await newShown()).length; }
  // Check-up fix 2 (2026-11-29): the new copies Copies found shows, as a list, so Home counts the very same ones.
  async function newShown() {
    const gH = HID_GEN, gS = SBL_GEN, hadH = HID, hadS = SBL;
    const st = await api.storage.local.get(['fcShownCountries', 'fcPursueSites', 'ppShowGov', 'ppShowReposts', 'ppShowPerson', 'fcHtOut', ...(hadH ? [] : ['rsHidden']), ...(hadS ? [] : ['rsStolen'])]);
    // (kept only when the list did not change while it was being read)
    const stolen = hadS || st.rsStolen || [], hid = hadH || st.rsHidden || [];
    if (!hadS && gS === SBL_GEN) SBL = stolen;
    if (!hadH && gH === HID_GEN) HID = hid;
    const known = await stolenPages(stolen);
    const hidden = hid, shown = Array.isArray(st.fcShownCountries) ? st.fcShownCountries : SHOWN_START, pursue = Array.isArray(st.fcPursueSites) ? st.fcPursueSites : [];
    const every = await allCopies(), fresh = every.filter(c => c.status === 'new');
    // 4.24: spam blog copies are hidden on Copies found until you show them, so they don't count here.
    await goneLoad();
    if (typeof PP_BAD !== 'undefined') await PP_BAD.prepare(fresh.map(c => c.site)).catch(() => {});   // 2026-12-16: list sites hide (pick 3)
    const spam = await spamReady(every);
    let info = {}, mine = {}, links = new Map();
    const kinds = typeof PP_SOCIAL !== 'undefined' && PP_SOCIAL.kindOf;
    if ((!st.ppShowGov || !st.ppShowPerson) && fresh.some(c => c.acct)) {
      info = (await meta.get('acctInfo').catch(() => null)) || {};
      mine = (await meta.get('acctType').catch(() => null)) || {};
      for (const g of ((await meta.get('acctLinks').catch(() => null)) || [])) for (const k of g) links.set(k, g[0]);
    }
    // Picks 2026-12-17 (1): New copies hidden by a tag on Copies found (Hide tags) don't count either.
    const tagHid = new Set((st.fcHtOut && st.fcHtOut.ids) || []);
    const keeps = c => {
      if (spam.has(c.id) || hiddenCopy(c, hidden) || tagHid.has(c.id) || coverOut(c)) return false;
      // 2026-12-03: a page on the Stolen before links list was already pursued (Copies found hides it too).
      if (known.size && [c.url, c.orig, ...(c.alts || [])].some(u => u && known.has(pageKey(u)))) return false;
      // 4.32: reposts and shares of someone else's post are hidden until you show them.
      if (!st.ppShowReposts && c.rp && c.rp.state === 'repost' && !c.backIn) return false;
      if (c.use !== 'social' && countryHides(c.site, shown, pursue)) return false;
      if (!c.acct) return true;
      const i = info[c.acct.key];
      // 4.35: government and personal accounts, worked out the same way as Copies found. Details
      // that could hold the viewer's own data (X before 4.24, Meta/TikTok before 4.30.1) are not used.
      const stale = i && i.ok && ((/^(x|twitter)\.com$/.test(c.acct.plat || '') && !i.v) || (/^(instagram\.com|facebook\.com|threads\.net|threads\.com|tiktok\.com)$/.test(c.acct.plat || '') && (i.v || 0) < 4));
      const t = kinds ? (kinds(c.acct, stale ? null : i, c.title, mine[links.get(c.acct.key) || c.acct.key]) || {}).type : i && i.v && !stale && i.type;
      if (t === 'Government' && !st.ppShowGov) return false;
      if (t === 'Person' && !st.ppShowPerson) return false;
      return true;
    };
    const out = [], breathe = breather(12, 'counting new copies');
    for (let i = 0; i < fresh.length; i++) { if (i % 50 === 49) await breathe(); if (keeps(fresh[i])) out.push(fresh[i]); }
    return out;
  }
  // Is this copy on a hidden site, or posted by a hidden account? (4.9: an Instagram /p/ link has
  // no account in it, so "Hide this account" is matched against the account PageProof found.)
  // Speed check round 3: Copies found, Home and Keep searching ask this for every copy on every
  // redraw, and each answer read the link apart again. Answers are now kept per list (a list that
  // changes, even in place, gets a fresh set of answers).
  const HIDMEMO = new WeakMap();
  const hiddenKey = c => (c.site || '') + '\n' + (c.url || '') + '\n' + ((c.acct && c.acct.key) || '');
  // Answers worked out earlier for this very list (kept with the copies' tags, fc-found.js).
  function hiddenPrime(rows, list) {
    if (list.length) hiddenCopy({ site: 'pageproof.invalid', url: '' }, list);
    const m = HIDMEMO.get(list); if (m) for (const [k, r] of rows) if (!m.a.has(k)) m.a.set(k, r);
  }
  function hiddenCopy(c, list) {
    if (typeof RS_SITE === 'undefined') return false;
    // 4.15 (idea 11): copies you marked Stolen are never hidden by a hidden site or account.
    if (c && c.status === 'stolen') return false;
    list = list || (typeof RS_LISTS !== 'undefined' ? RS_LISTS.hidden : []);
    let m = HIDMEMO.get(list);
    if (!m || m.n !== list.length || m.last !== list[list.length - 1]) { m = { n: list.length, last: list[list.length - 1], a: new Map(), o: new WeakMap() }; HIDMEMO.set(list, m); }
    // Speed (2026-12-23): the same copy asked again (up to 20 times per redraw) is answered without
    // building its text key, as long as its site, link and account are the same.
    const ak = (c.acct && c.acct.key) || '', was = m.o.get(c);
    if (was && was.s === c.site && was.u === c.url && was.k === ak) return was.r;
    const key = hiddenKey(c);
    let r = m.a.get(key);
    if (r === undefined) { if (m.a.size > 100000) m.a.clear(); r = hiddenCopy1(c, list); m.a.set(key, r); }
    m.o.set(c, { s: c.site, u: c.url, k: ak, r });
    return r;
  }
  function hiddenCopy1(c, list) {
    // Forums (Reddit...) are never pursued, so their copies never show.
    if (typeof RS_FORUM !== 'undefined' && RS_FORUM.is(c.site, c.url)) return true;
    if (RS_SITE.entryFor(c.site, c.url, list)) return true;
    const k = c.acct && c.acct.key;
    return !!k && (RS_SITE.has(list, k) || RS_SITE.has(list, RS_SITE.tidy(k)));
  }
  // Is this account approved (for every client, or for this copy's client)?
  function acctApproved(acct, client) {
    if (!acct || !acct.key) return '';
    try { if (RS_LISTS.allowed.includes(acct.key)) return 'all'; } catch (e) { /* lists not loaded */ }
    if (client && (client.licensedAcc || []).includes(acct.key)) return 'client';
    return '';
  }
  // Approve one account (4.9): like Approve site, but only that account's posts.
  async function approveAccount(acct, client, alsoId) {
    let had = false;
    if (client) {
      const c = (await DB.get('clients', client)) || { name: client, searching: null, priority: false, photos: 0 };
      const s = new Set(c.licensedAcc || []); had = s.has(acct.key); s.add(acct.key); c.licensedAcc = [...s];
      await DB.put('clients', c); backupSoon();
    } else { await RS_LISTS.load(); had = RS_LISTS.allowed.includes(acct.key); await RS_LISTS.add('allowed', acct.key); }
    const ids = (await DB.by('copies', 'status', 'new')).filter(c => c.acct && c.acct.key === acct.key && (!client || c.client === client)).map(c => c.id);
    if (alsoId && !ids.includes(alsoId)) ids.push(alsoId);
    const undoAns = ids.length ? await answer(ids, 'licensed', { auto: client ? 'Approved account for this client' : 'Approved account for every client' }) : null;
    touch('approved');
    return async () => {
      if (undoAns) await undoAns();
      if (!had) {
        if (client) { const c = await DB.get('clients', client); if (c) { c.licensedAcc = (c.licensedAcc || []).filter(k => k !== acct.key); await DB.put('clients', c); backupSoon(); } }
        else { await RS_LISTS.load(); await RS_LISTS.remove('allowed', acct.key); }
      }
      touch('approved');
    };
  }
  // Save the account found for a copy (and, when you typed it, keep it for the backup too).
  async function setAcct(id, acct, post) {
    const c = await DB.get('copies', id);
    if (!c) return null;
    const before = { acct: c.acct, post: c.post, acctTry: c.acctTry };
    if (acct) c.acct = acct; else if (acct === null) delete c.acct;
    if (post) c.post = { ...(c.post || {}), ...post };
    c.acctTry = Date.now();
    // An account you already approved: its copy is licensed straight away.
    if (c.acct && c.status === 'new') {
      const cl = c.client ? await DB.get('clients', c.client) : null;
      const ok = acctApproved(c.acct, cl);
      if (ok) { c.status = 'licensed'; c.answered = new Date().toISOString(); c.auto = ok === 'all' ? 'Approved account for every client' : 'Approved account for this client'; }
    }
    await DB.put('copies', c);
    if (acct && (acct.from === 'you' || acct.from === 'browser')) {
      const m = (await meta.get('acctKept')) || {};
      m[c.key || c.url] = { key: acct.key, handle: acct.handle, url: acct.url, plat: acct.plat, from: acct.from };
      await meta.set('acctKept', m); backupSoon();
    }
    touch('acct');
    return async () => { const x = await DB.get('copies', id); if (!x) return; for (const k of Object.keys(before)) { if (before[k] === undefined) delete x[k]; else x[k] = before[k]; } await DB.put('copies', x); touch('acct'); };
  }
  // Is this website in your finds? Read from a small list (site -> how many copies), so the
  // toolbar menu and side panel never have to read every copy.
  async function siteFinds(site) {
    const ix = (await api.storage.local.get('fcSiteIx')).fcSiteIx;
    if (ix) { const e = ix[site]; return e ? { n: e[0], stolen: !!e[1], first: e[2] } : null; }
    const here = (await allCopies()).filter(c => c.site === site && c.status !== 'removed');
    siteIndexSoon();
    return here.length ? { n: here.length, stolen: here.some(c => c.status === 'stolen'), first: here[0].id } : null;
  }
  let siteIxT = null;
  function siteIndexSoon() { clearTimeout(siteIxT); siteIxT = setTimeout(() => writeSiteIndex().catch(() => {}), 4000); }
  async function writeSiteIndex(all) {
    const ix = {};
    for (const c of all || await allCopies()) {
      if (c.status === 'removed' || !c.site) continue;
      const e = ix[c.site] || (ix[c.site] = [0, 0, c.id]);
      e[0]++; if (c.status === 'stolen') e[1] = 1;
    }
    // Written only when it changed (every write wakes every open PageProof page).
    if (JSON.stringify((await api.storage.local.get('fcSiteIx')).fcSiteIx) !== JSON.stringify(ix)) await api.storage.local.set({ fcSiteIx: ix });
  }

  // Add what one photo's search found. links = the search's links for that photo, with their
  // match result (verdict 'same' or 'maybe'). by = 'Keep searching' | 'the daily batch' | 'a search'.
  // opts.engines: the search sites that really searched this photo. A photo's first search
  // without Google (Yandex and Bing's quick-look lane, or Google resting) is a "quick look": its
  // copies are added, but it still counts as never searched until Google has searched it too
  // (unless Google is switched off). opts.shared: a look-alike frame checked against another
  // frame's search: its copies are added, it gets its own search later.
  async function ingest(pic, links, by, opts = {}) {
    const p = await photoForPic(pic);
    p.hash = p.hash || pic.hash; p.w = p.w || pic.w; p.h = p.h || pic.h; p.size = p.size || pic.size;
    if ((!p.look || p.lookV !== LOOK_V) && pic.blob) { try { p.look = await lookHash(pic.blob); p.lookV = LOOK_V; } catch (e) { /* skip */ } }
    const now = new Date().toISOString();
    const client = p.client ? await DB.get('clients', p.client) : null;
    const lic = new Set((client && client.licensed) || []);
    const old = new Map((await copiesOf(p.id)).map(c => [c.id, c]));
    const out = [];
    let fresh = 0;
    const aside = !!(opts.shared || opts.theirs);      // not a search of this photo itself
    const oldList = [...old.values()];
    for (let l of links) {
      l = cleanLink(l);
      // A link from a forum (Reddit...) is dropped: the team never pursues forums.
      if (typeof RS_FORUM !== 'undefined' && RS_FORUM.is(l.site, l.url)) continue;
      const id = p.id + '|' + l.key;
      // The same page under another address (phone version, tracking bits) is that copy (4.14).
      let c = old.get(id);
      if (!c) {
        c = samePage(oldList.concat(out.filter(x => !old.has(x.id))), l.url);
        if (c) { addAlt(c, l.url); if (out.includes(c)) continue; }
      }
      const other = c && c.key !== l.key;      // found under another address: keep the copy's own
      // A small picture that is too big to keep is left out (cutting it short would break it).
      const th = String(l.thumb || '');
      const base = { url: other ? c.url : l.url, key: other ? c.key : l.key, pk: pageKey(other ? c.url : l.url), site: other ? c.site : l.site, title: l.title || '', thumb: th.length <= 60000 ? th : '', img: l.img || '', engines: l.engines || [], exact: !!l.exact,
        pct: l.pct, inl: l.inl, tiles: l.tiles, str: l.str, mid: l.mid, match: l.verdict, w: l.w, h: l.h, from: l.from || '', onPage: l.onPage || '', cover: l.cover ? 1 : 0, coverImg: l.cover ? l.coverImg || '' : '', cut: l.cut || undefined, scr: l.scr ? 1 : undefined, sky: l.sky ? 1 : undefined, inset: l.inset ? 1 : undefined, cov: typeof l.cov === 'number' ? l.cov : undefined };
      if (l.orig && !other) base.orig = l.orig;                 // the address the search site gave (tracking tags and all)
      if (c) {
        if (!base.thumb && c.thumb) base.thumb = c.thumb;
        if (!base.thumb && !c.thumb && c.th) delete base.thumb;      // its preview is already kept
        if (!base.img && c.img) base.img = c.img;
        // 2026-12-28: this search only saw the post's other picture. What is already known stays: the
        // photo was found inside the post, or an earlier search matched a picture of it.
        if (l.cover && ((c.postChk && c.postChk.state === 'seen') || (!c.cover && ['same', 'maybe'].includes(c.match))))
          for (const k of ['thumb', 'img', 'pct', 'inl', 'tiles', 'str', 'mid', 'match', 'w', 'h', 'from', 'onPage', 'cover', 'coverImg', 'cut', 'scr', 'sky', 'inset', 'cov']) delete base[k];
        Object.assign(c, base, { lastSeen: now, times: (c.times || 1) + 1 });
        out.push(c);
      } else {
        const n = { id, photo: p.id, client: p.client || '', ...base, firstSeen: now, lastSeen: now, times: 1, by, status: 'new', online: 'up' };
        if (opts.theirs) n.via = { id: opts.theirs.id, site: opts.theirs.site };   // found with a stolen version (search pick 3)
        else if (l.crop) n.crop = l.crop;       // found by a second try: which kind (1 = the older close crop)
        if ((lic.has(baseOf(l.site)) || lic.has(l.site)) && !RS_LISTS.wholeSocial(baseOf(l.site))) { n.status = 'licensed'; n.auto = 'Approved site for this client'; }
        else if (approvedForAll(l.site)) { n.status = 'licensed'; n.auto = 'Approved site for every client'; }
        n.country = countryOf(l.site); n.use = useOf(n);
        if (n.use === 'social' && typeof PP_SOCIAL !== 'undefined') {
          const a = PP_SOCIAL.fromUrl(n.url);
          if (a) { n.acct = { ...a, from: 'link', sure: 'sure' }; if (n.status === 'new') { const ok = acctApproved(n.acct, client); if (ok) { n.status = 'licensed'; n.auto = ok === 'all' ? 'Approved account for every client' : 'Approved account for this client'; } } }
        }
        out.push(n); if (!coverOut(n)) fresh++;      // (a plainly different picture is no find)
      }
    }
    const newPics = out.map(splitPic).filter(Boolean);
    await pics.putMany(newPics);
    await DB.putMany('copies', out);
    // Their copy of the photo is kept the moment it is found (not for sites already approved).
    keepSoon(out.filter(c => c.times === 1 && c.status === 'new'));
    if (out.some(c => c.status === 'new' && c.match === 'maybe')) try { await foldFrames([folderOf(p.id)]); } catch (e) { console.warn('PageProof: one row per post', e); }
    const all = await copiesOf(p.id);
    const firstTime = !searchedOnce(p);
    let gOn = true;
    if (opts.engines) try { gOn = (((await api.storage.local.get('rsSettings')).rsSettings || {}).engines || {}).google !== false; } catch (e) { /* default on */ }
    const quick = !aside && !!opts.engines && firstTime && gOn && !opts.engines.includes('google');
    if (opts.shared) {
      // A look-alike frame: a copy of it turned up in its twin's search, so it goes next.
      p.alikeAt = now;
      if (fresh > 0) { delete p.burstWait; p.hot = now; }
    } else if (opts.theirs) {
      // Searched with a thief's version: this photo's own searches and dates stay as they were.
      if (fresh > 0) await wakeBurst(p).catch(() => {});
    } else if (quick) {
      p.quickAt = now; p.quickN = (p.quickN || 0) + 1;
      delete p.retry;
      // The quick look found a copy: Google searches it next.
      if (fresh > 0) { p.hot = now; await wakeBurst(p).catch(() => {}); }
    } else {
      // What Google really searched, per photo year (search pick 1). Photos you or a find sent first are left out.
      if (['keep', 'fifty'].includes(opts.kind) && (opts.engines || []).includes('google') && !(p.flag === 'hi' || p.hot || p.woke || p.fresh || p.paper)) dayLog(firstTime ? { yr: yearOfP(p) } : { re: 1 }).catch(() => {});
      if (firstTime) p.firstAt = now;            // its first search ever (the "every photo once" count)
      // Big batch #1: a first search that finds the same photo heats its shoot (the rest goes next).
      if (firstTime && out.some(c => c.match === 'same' && c.times === 1 && c.status === 'new')) {
        try { const hm = await heatShoot([p.id]); if (hm.length && typeof PP_STATS !== 'undefined') PP_STATS.add('keep.shootHeat'); } catch (e) { /* the shoot waits its turn */ }
      }
      p.searches = (p.searches || 0) + 1;
      p.lastSearched = now;
      delete p.retry;
      p.empty = links.length ? 0 : (p.empty || 0) + 1;
      // A hot shoot photo has had its turn.
      if (p.hot) delete p.hot;
      // 4.42 bursts: this frame found copies, so the frames that waited behind it go now.
      if (fresh > 0) await wakeBurst(p).catch(() => {});
    }
    if (opts.engines && !aside) await oweUpdate(p, opts.engines, quick, opts.owe, opts.oweTried);
    if (opts.crop) { p.cropAt = now; if (typeof PP_STATS !== 'undefined' && opts.crop.found) { PP_STATS.add('keep.crop.found'); PP_STATS.add('keep.try.' + (opts.crop.kind || 'mid') + '.found'); } cropNote(opts.crop.kind || 'mid', opts.crop.fail ? 'fail' : opts.crop.found ? 'found' : 'none').catch(() => {}); }
    // Smart big shoots: found on a site where this client sells (their paper, agency, own site):
    // the frame is Published, searched every 7 days and never rests.
    if (!p.published && all.some(c => c.status === 'licensed' && /for this client/.test(c.auto || ''))) p.published = now;
    // A new copy of a frame in a look-alike set wakes the set: each frame gets one search, so the
    // exact frame that was copied is found.
    if (fresh > 0 && p.bigSet && !aside) { try { await DB.put('photos', p); const nw = await wakeShoot(p.id, p.bigSet); const me = await DB.get('photos', p.id); if (me && me.woke) p.woke = p.lastSearched && p.lastSearched < me.woke ? p.lastSearched : me.woke; /* this frame was just searched: only the rest of its set goes */ if (nw > 1 && typeof PP_STATS !== 'undefined') PP_STATS.add('keep.bigWake'); } catch (e) { /* the set waits its turn */ } }
    p.copies = all.filter(c => c.status !== 'removed').length;
    p.stolen = all.filter(c => c.status === 'stolen').length;
    if (all.length && pic.thumb && !p.thumb && !p.th) { p.thumb = pic.thumb; const pr = splitPic(p); if (pr) await pics.putMany([pr]); }
    await DB.put('photos', p);
    if (client) await clientPut(client.name, c => c && { ...c, lastSearched: now });
    // Keep today's tally for the side panel and Home.
    await tallyLock(async () => {
      const day = new Date().toDateString();
      const t = (await api.storage.local.get('fcToday')).fcToday || {};
      const today = t.day === day ? t : { day, searched: 0, found: 0 };
      if (quick) today.quick = (today.quick || 0) + 1; else if (!aside) today.searched++;
      today.found += fresh;
      // Calm look (Keep searching, Now tab): how many photos each search site searched today, and
      // the last few searches with what they found.
      if (opts.engines && !opts.shared) { today.eng = today.eng || {}; for (const e of opts.engines) today.eng[e] = (today.eng[e] || 0) + 1; }
      const set = { fcToday: today, fcLastSearch: Date.now() };
      if (!opts.shared) try {
        const th = String(pic.thumb || '');
        const rec = ((await api.storage.local.get('fcRecent')).fcRecent || []).filter(r => r && r.at);
        rec.unshift({ at: Date.now(), id: p.id, name: p.name || pic.name || '', client: p.client || '', eng: opts.engines || [], fresh, links: links.length, quick: quick ? 1 : 0, by, thumb: th.length <= 24000 ? th : '', ...(opts.crop ? { crop: opts.crop.found, kind: opts.crop.kind || 'mid' } : {}), ...(opts.theirs ? { their: opts.theirs.site } : {}) });
        set.fcRecent = rec.slice(0, 10);   // Home shows ten
        // Keep searching › Now (two lane boxes): the last photo each lane finished, kept apart, so
        // Google's last result still shows after many quick looks have filled Last searches.
        const ln = (opts.engines || []).includes('google') ? 'g' : 'f';
        const last = (await api.storage.local.get('fcLastLane')).fcLastLane || {};
        last[ln] = { at: rec[0].at, id: p.id, name: rec[0].name, client: rec[0].client, fresh, links: links.length, ...(opts.crop ? { crop: opts.crop.found } : {}) };
        set.fcLastLane = last;
      } catch (e) { /* the list is only for show */ }
      await api.storage.local.set(set);
    });
    if (!aside) await dayLog(quick ? { quick: 1, found: fresh } : { full: 1, first: firstTime ? 1 : 0, found: fresh });
    await logWeek({ searched: quick || aside ? 0 : 1, found: fresh, first: firstTime && !quick && !aside ? 1 : 0, client: p.client || '' });
    queueDirty(true); backupCopiesSoon(); touch('copies');
    return { photo: p, fresh };
  }
  // ---------------------------------------------------------------- their version (search pick 3, 2026-12-23)
  // When you mark a copy Stolen, their picture (cropped, with their headline or colours) is searched
  // once on each search site too: sites that copied from them may match it better than the client's
  // photo. Every find is still checked against the client's own photo. On the copy: verE { google: at }
  // = the sites it was searched on, verTry / verTryAt = tries, verNo = why it is not searched
  // ('nopic' their picture is gone, 'same' the same file was searched already, 'tries' gave up).
  // fcTheir = { tried, found }. Older Stolen copies get their turn as well.
  const THEIR_WAIT = 2 * 3600000, THEIR_TRIES = 4;
  let THEIR = null;
  const theirDue = (c, engines) => c.status === 'stolen' && !c.verNo && Date.now() - (c.verTryAt || 0) > THEIR_WAIT && engines.some(e => !(c.verE || {})[e]);
  async function theirNext(engines, skip = new Set()) {
    if (!engines.length) return null;
    if (!THEIR || Date.now() - THEIR.at > 10 * 60000) THEIR = { at: Date.now(), ids: (await allCopies()).filter(c => c.status === 'stolen' && !c.verNo).sort((a, b) => String(b.answered || '').localeCompare(String(a.answered || ''))).map(c => c.id) };
    for (const id of THEIR.ids) {
      const c = await DB.get('copies', id);
      if (!c || !theirDue(c, engines) || skip.has(c.photo)) continue;
      const p = await DB.get('photos', c.photo), cl = p && p.client ? await DB.get('clients', p.client) : null;
      if (!p || p.gone || p.stopped || isPool(p.name) || (cl && cl.searching !== true)) continue;
      const no = async why => { c.verNo = why; await DB.put('copies', c); };
      const has = (await kept.get(id).catch(() => null)) || ((await keepOriginal(c)) ? await kept.get(id).catch(() => null) : null);
      if (!has || !has.blob) { await no('nopic'); continue; }
      let twin = false;
      for (const o of await copiesOf(p.id)) if (o.id !== id && (o.verE || o.verTryAt)) { const k = await kept.get(o.id).catch(() => null); if (k && k.sha && k.sha === has.sha) { twin = true; break; } }
      if (twin) { await no('same'); continue; }
      if ((c.verTry || 0) >= THEIR_TRIES) { await no('tries'); continue; }
      let blob;
      try { blob = await plainJpeg(has.blob); } catch (e) { await no('nopic'); continue; }
      return { photo: p, copy: c, site: c.site, blob, engines: engines.filter(e => !(c.verE || {})[e]) };
    }
    return null;
  }
  // The search sites get a fresh JPEG drawn from their picture, at most 2000 pixels.
  async function plainJpeg(blob) {
    const b = await createImageBitmap(blob), f = Math.min(1, 2000 / Math.max(b.width, b.height));
    if (Math.min(b.width, b.height) < 100) { b.close && b.close(); throw new Error('too small'); }
    const c = new OffscreenCanvas(Math.round(b.width * f), Math.round(b.height * f)), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close && b.close();
    return c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  }
  // wait = the client's photo could not be read just now: not a try, only a later turn.
  async function theirStarted(id, wait) { const c = await DB.get('copies', id); if (!c) return; if (!wait) c.verTry = (c.verTry || 0) + 1; c.verTryAt = Date.now(); await DB.put('copies', c); }
  async function theirDone(id, engines, fresh) {
    const c = await DB.get('copies', id); if (!c || !engines.length) return;
    const first = !c.verE, now = Date.now();
    c.verE = { ...(c.verE || {}), ...Object.fromEntries(engines.map(e => [e, now])) }; c.verN = (c.verN || 0) + fresh; delete c.verTry; delete c.verTryAt;
    await DB.put('copies', c);
    await tallyLock(async () => { const t = (await api.storage.local.get('fcTheir')).fcTheir || {}; await api.storage.local.set({ fcTheir: { ...t, tried: (t.tried || 0) + (first ? 1 : 0), found: (t.found || 0) + fresh } }); });
    if (typeof PP_STATS !== 'undefined') { if (first) PP_STATS.add('keep.their.tried'); if (fresh) PP_STATS.add('keep.their.found', fresh); }
  }
  // Add ONE link to the copies of a photo by hand (a link the checker threw out that you say is
  // a copy). Unlike ingest(), it doesn't count as a search.
  async function rescue(pic, l, by) {
    l = cleanLink(l);
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('ans.rescued');
    const p = await photoForPic(pic);
    const id = p.id + '|' + l.key, now = new Date().toISOString();
    if (await DB.get('copies', id)) return;
    const same = samePage(await copiesOf(p.id), l.url);
    if (same) { addAlt(same, l.url); await DB.put('copies', same); touch('copies'); return; }
    const n = { id, photo: p.id, client: p.client || '', url: l.url, ...(l.orig ? { orig: l.orig } : {}), key: l.key, pk: pageKey(l.url), site: l.site, title: l.title || '', thumb: String(l.thumb || '').slice(0, 60000), img: l.img || '',
      engines: l.engines || [], exact: !!l.exact, pct: l.pct, inl: l.inl, tiles: l.tiles, str: l.str, mid: l.mid, match: l.verdict || 'maybe', w: l.w, h: l.h,
      firstSeen: now, lastSeen: now, times: 1, by: (by || 'a search') + ' (added by hand)', status: 'new', online: 'up' };
    n.country = countryOf(l.site); n.use = useOf(n);
    const np = splitPic(n);
    if (np) await pics.putMany([np]);
    await DB.put('copies', n);
    // 4.47: a link the checker threw out that you say is a copy goes into your own checker test set.
    if (typeof PP_CTESTS !== 'undefined') PP_CTESTS.keep({ ...n, match: 'no' }, 'copy', pic && pic.blob);
    p.copies = (await copiesOf(p.id)).filter(c => c.status !== 'removed').length;
    if (pic.thumb && !p.thumb && !p.th) { p.thumb = pic.thumb; const pr = splitPic(p); if (pr) await pics.putMany([pr]); }
    await DB.put('photos', p);
    queueDirty(true); backupCopiesSoon(); touch('copies');
  }
  // ---------------------------------------------------------------- same page, other address (4.14)
  // Search sites often give one page under several addresses: the phone version (m.), the AMP
  // version, share and tracking bits on the end. pageKey() is the same for all of them, so they
  // show as ONE copy: you answer once, and one use is never counted as three. The copy keeps its
  // first address; the others are listed in c.alts. (The copy's own key, RS_UTIL.key, is left as
  // it was, so nothing already saved changes its name.)
  const TRACK = /^(utm_|fbclid|gclid|dclid|msclkid|igsh|mc_cid|mc_eid|_ga|_gl|ocid|cmpid|cmp$|smid|share$|shared$|s$|ref$|ref_src|ref_url|src$|source$|via$|si$|spm$|xtor|ito$|ns_|taid$|mbid$|output$|outputtype$|amp$|__twitter_impression|ncid$|soc_src|soc_trk|feature$)/i;
  // Speed check round 3: All evidence, Home and the pop-up ask this for every copy and capture,
  // so each answer is kept (the list is emptied when it grows very large).
  const PKEY = new Map();
  function pageKey(url) {
    const s = String(url == null ? '' : url);
    let k = PKEY.get(s);
    if (k === undefined) { if (PKEY.size > 60000) PKEY.clear(); k = pageKey1(url); PKEY.set(s, k); }
    return k;
  }
  function pageKey1(url) {
    try {
      let s = String(url == null ? '' : url).trim();
      if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && /^[^\s/]+\.[a-z]{2,}(\/|$|\?)/i.test(s)) s = 'https://' + s;    // typed without https://
      const u = new URL(s);
      const host = u.hostname.toLowerCase().replace(/^(www\d?|m|mobile|amp)\./, '').replace(/\.cdn\.ampproject\.org$/, '');
      const path = u.pathname.replace(/\/(index\.html?|amp\.html?)$/i, '/').replace(/\/amp\/?$/i, '/').replace(/^\/amp\//i, '/').replace(/\.amp(\.html?)?$/i, '$1').replace(/\/+$/, '');
      const q = [...u.searchParams.entries()].filter(([k]) => !TRACK.test(k) && !(typeof RS_UTIL !== 'undefined' && RS_UTIL.TRACK_TAG.test(k))).sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
      return (host + path + (q.length ? '?' + q.map(([k, v]) => k + '=' + v).join('&') : '')).toLowerCase();
    } catch (e) { return String(url || '').toLowerCase(); }
  }
  // The copy in `list` that is the same page as `url`, if there is one.
  function samePage(list, url) {
    const k = pageKey(url);
    return list.find(c => (c.pk || pageKey(c.url)) === k) || null;
  }
  function addAlt(c, url) {
    if (!url || url === c.url) return;
    c.alts = c.alts || [];
    if (!c.alts.includes(url) && c.alts.length < 20) c.alts.push(url);
  }
  // One time (4.14): fold copies already saved that are the same page. The answered one is kept
  // (or the oldest one if none is answered); a group with two different answers is left alone.
  const RANK = { stolen: 4, licensed: 3, removed: 2, later: 1, new: 1 };
  // Fold the copies in `all` that are the same page of the same photo into one row. strict: a
  // group with two different answers is left alone (4.14). Not strict (2026-12-03 clean-up): the
  // strongest answer wins (Stolen, then Licensed, then Removed), only a group with both Stolen
  // and Licensed is left alone. The other rows' addresses go into the kept row's alts.
  async function foldSamePages(all, strict) {
    const groups = new Map();
    for (const c of all) {
      const g = c.photo + '|' + pageKey(c.url);
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(c);
    }
    const keep = [], drop = [], photos = new Set();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const answered = new Set(list.filter(c => c.status !== 'new').map(c => c.status));
      if (strict ? answered.size > 1 : (answered.has('stolen') && answered.has('licensed'))) continue;
      list.sort((a, b) => (RANK[b.status] || 0) - (RANK[a.status] || 0) || String(a.firstSeen).localeCompare(String(b.firstSeen)));
      const k = list[0];
      k.pk = pageKey(k.url);
      for (const o of list.slice(1)) {
        addAlt(k, o.url); for (const u of o.alts || []) addAlt(k, u);
        if (!k.orig && o.orig) k.orig = o.orig;
        k.times = (k.times || 1) + (o.times || 1);
        if (String(o.lastSeen) > String(k.lastSeen)) k.lastSeen = o.lastSeen;
        if (String(o.firstSeen || '~') < String(k.firstSeen || '~')) k.firstSeen = o.firstSeen;
        if (!k.thumb && !k.th && o.thumb) k.thumb = o.thumb;
        drop.push(o.id);
      }
      keep.push(k); photos.add(k.photo);
    }
    return { keep, drop, photos };
  }
  async function mergeSamePages() {
    if (await meta.get('pageMerge')) return 0;
    return navigator.locks.request('pp-page-merge', async () => {
      if (await meta.get('pageMerge')) return 0;
      const { keep, drop, photos } = await foldSamePages(await allCopies(), true);
      if (keep.length) await DB.putMany('copies', keep);
      if (drop.length) { await DB.delMany('copies', drop); await recount(photos); backupCopiesSoon(); touch('copies'); }
      await meta.set('pageMerge', new Date().toISOString());
      return drop.length;
    });
  }
  // The tracking tags a search site adds (?utm_source=yasmartcamera, yclid, gclid ...) come off a
  // link before it is saved (RS_UTIL.clean). The address the search site gave is kept as orig.
  function cleanLink(l) {
    if (!l || typeof RS_UTIL === 'undefined' || !RS_UTIL.clean) return l;
    const u = RS_UTIL.clean(l.url);
    return u === l.url ? l : { ...l, url: u, orig: l.orig || l.url };
  }
  // One time (2026-12-03, Ben: "Retroactively do it too"): every copy already saved gets its
  // tracking tags taken off (the old address is kept as orig, shown as Link as found), then copies
  // that are now the same page of the same photo become one row. Any answer is kept: Stolen wins,
  // then Licensed, then Removed. A page answered both Stolen and Licensed is left as two rows.
  // Returns { cleaned, merged }.
  async function cleanAddresses() {
    if (await meta.get('urlClean')) return { cleaned: 0, merged: 0 };
    return navigator.locks.request('pp-page-merge', async () => {
      if (await meta.get('urlClean')) return { cleaned: 0, merged: 0 };
      const all = await allCopies(), changed = new Map();
      let cleaned = 0;
      for (const c of all) {
        const u = typeof RS_UTIL !== 'undefined' ? RS_UTIL.clean(c.url) : c.url;
        if (u && u !== c.url) { if (!c.orig) c.orig = c.url; c.url = u; changed.set(c.id, c); cleaned++; }
        if (c.alts && c.alts.length) {
          const a = [...new Set(c.alts.map(x => RS_UTIL.clean(x)))].filter(x => x && x !== c.url);
          if (a.length !== c.alts.length || a.some((x, i) => x !== c.alts[i])) { if (a.length) c.alts = a; else delete c.alts; changed.set(c.id, c); }
        }
        const pk = pageKey(c.url);
        if (c.pk !== pk) { c.pk = pk; changed.set(c.id, c); }
      }
      const { keep, drop, photos } = await foldSamePages(all, false);
      for (const k of keep) changed.set(k.id, k);
      for (const id of drop) changed.delete(id);
      if (changed.size) await DB.putMany('copies', [...changed.values()]);
      if (drop.length) { await DB.delMany('copies', drop); await recount(photos); }
      if (changed.size || drop.length) { backupCopiesSoon(); touch('copies'); }
      await meta.set('urlClean', new Date().toISOString());
      return { cleaned, merged: drop.length };
    });
  }
  // One time (4.2.2): the photo check could shrink their picture to a dot and compare it over a
  // couple of tiny squares, which showed different photos as "100% lines up". Copies it let in
  // that way (fewer than 12 matching squares) and that nobody has answered yet go to Removed,
  // where "Put back" still works. Copies you added by hand or already answered are left alone.
  async function dropDotMatches() {
    if (await meta.get('dotFix')) return 0;
    return navigator.locks.request('pp-dot-fix', async () => {
      if (await meta.get('dotFix')) return 0;
      const now = new Date().toISOString(), bad = [], photos = new Set();
      for (const c of await allCopies()) {
        if (c.status !== 'new' || typeof c.tiles !== 'number' || c.tiles >= 12 || /by hand/.test(c.by || '')) continue;
        c.status = 'removed'; c.answered = now; c.removedBy = 'checker'; bad.push(c); photos.add(c.photo);
      }
      if (bad.length) { await DB.putMany('copies', bad); await recount(photos); backupCopiesSoon(); touch('copies'); }
      await meta.set('dotFix', now);
      return bad.length;
    });
  }
  // 4.121 (Ben, 2026-12-03): one Instagram post showed as 4 rows, matched to 4 frames of one
  // shoot (near-duplicate shots). Maybe copies of ONE page for several frames of the same shoot
  // (same folder, same day) become one row: the best match is kept (a Same if there is one, else
  // the highest %), the others move to Removed with foldedInto, and the kept row lists them in
  // frames. Same matches always keep their own rows (a story can really use 3 frames).
  const foldRank = c => (c.match === 'same' ? 1000 : 0) + (c.pct || 0);
  async function foldFrames(folders) {
    const now = new Date().toISOString(), put = [], photos = new Set();
    for (const f of folders) {
      if (!f) continue;
      const ph = new Map((await DB.prefix('photos', f)).map(p => [p.id, p]));
      const groups = new Map();
      for (const c of await DB.prefix('copies', f)) {
        if (c.status !== 'new' || c.foldedInto || !ph.has(c.photo) || folderOf(c.photo) !== f) continue;   // put back by hand: its own row
        const g = (c.client || '') + '|' + (c.pk || pageKey(c.url)) + '|' + shootKey(ph.get(c.photo));
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(c);
      }
      for (const cs of groups.values()) {
        if (new Set(cs.map(c => c.photo)).size < 2 || !cs.some(c => c.match === 'maybe')) continue;
        cs.sort((a, b) => foldRank(b) - foldRank(a));
        const keep = cs[0], fold = cs.slice(1).filter(c => c.match === 'maybe' && c.photo !== keep.photo);
        if (!fold.length) continue;
        const fr = new Map((keep.frames || []).map(x => [x.photo, x]));
        for (const c of fold) {
          for (const x of c.frames || []) if (x.photo !== keep.photo) fr.set(x.photo, x);
          fr.set(c.photo, { photo: c.photo, pct: c.pct, id: c.id });
          delete c.frames;
          c.status = 'removed'; c.answered = now; c.removedBy = 'checker'; c.foldedInto = keep.id;
          put.push(c); photos.add(c.photo);
        }
        keep.frames = [...fr.values()].filter(x => x.photo !== keep.photo);
        put.push(keep); photos.add(keep.photo);
      }
    }
    if (put.length) { await DB.putMany('copies', put); await recount(photos); backupCopiesSoon(); touch('copies'); }
    return put.filter(c => c.foldedInto).length;
  }
  // Once: copies found before 4.121 are folded the same way.
  async function foldFramesOnce() {
    if (await meta.get('frameFold')) return 0;
    return navigator.locks.request('pp-frame-fold', async () => {
      if (await meta.get('frameFold')) return 0;
      const n = await foldFrames([...new Set((await allCopies()).filter(c => c.status === 'new' && c.match === 'maybe').map(c => folderOf(c.photo)))]);
      await meta.set('frameFold', new Date().toISOString());
      return n;
    });
  }
  // One time (4.121, 2026-12-03): copies added by the whole library check on the small fingerprint
  // alone (before the real photo check was needed) and not answered yet move to Removed. Ben saw a
  // Gorilla Glue can shown as "Maybe 76%" for a portrait. Put back still works.
  async function dropLibGuesses() {
    if (await meta.get('libGuessFix')) return 0;
    return navigator.locks.request('pp-lib-guess-fix', async () => {
      if (await meta.get('libGuessFix')) return 0;
      const now = new Date().toISOString(), bad = [], photos = new Set();
      for (const c of await allCopies()) {
        if (c.via !== 'library' || c.full || !['new', 'later'].includes(c.status)) continue;
        c.status = 'removed'; c.answered = now; c.removedBy = 'checker'; bad.push(c); photos.add(c.photo);
      }
      if (bad.length) { await DB.putMany('copies', bad); await recount(photos); backupCopiesSoon(); touch('copies'); }
      await meta.set('libGuessFix', now);
      return bad.length;
    });
  }
  // One time (2026-12-02): Rumble became a social platform. Rumble copies found before move from
  // the Websites tab to Social media, and get their channel (rumble.com/c/name) when the link shows it.
  // Video links (rumble.com/v6abc-title.html) get theirs from the account finder, like other socials.
  async function rumbleToSocial() {
    if (typeof PP_SOCIAL === 'undefined' || !PP_SOCIAL.isSocial('rumble.com')) return 0;
    if (await meta.get('rumbleSoc')) return 0;
    return navigator.locks.request('pp-rumble-soc', async () => {
      if (await meta.get('rumbleSoc')) return 0;
      const moved = [];
      for (const c of await allCopies()) {
        if (c.use === 'social' || PP_SOCIAL.listed(c.site || '') !== 'rumble.com') continue;
        c.use = 'social';
        if (!c.acct) { const a = PP_SOCIAL.fromUrl(c.url || ''); if (a) c.acct = { ...a, from: 'link', sure: 'sure' }; }
        moved.push(c);
      }
      if (moved.length) { await DB.putMany('copies', moved); backupCopiesSoon(); touch('copies'); }
      await meta.set('rumbleSoc', new Date().toISOString());
      return moved.length;
    });
  }
  // 4.31: the photo check found an unanswered copy is another photo of the same place (only
  // logos / lettering line up, or a building from a few steps away). It goes to Removed, where
  // Put back still works. Only copies still waiting for an answer, never ones added by hand.
  async function checkerRemove(id, pct, art) {
    const c = await DB.get('copies', id);
    if (!c || c.status !== 'new' || /by hand/.test(c.by || '')) return false;
    c.status = 'removed'; c.answered = new Date().toISOString(); c.removedBy = 'checker'; c.otherShot = 1; if (art) c.art = 1;
    if (typeof pct === 'number') c.pct = pct;
    await DB.put('copies', c); await recount(new Set([c.photo])); backupCopiesSoon(); touch('copies');
    return true;
  }
  // 4.14: an evidence pack was saved from a capture of this copy (Evidence › Needs a capture).
  // how: 'pack' (saved through PageProof) or 'hand' (you say it was captured another way).
  async function markCaptured(id, how = 'pack') {
    const c = await DB.get('copies', id);
    if (!c) return null;
    const before = JSON.parse(JSON.stringify(c));
    c.packAt = new Date().toISOString(); c.packHow = how;
    await DB.put('copies', c); backupCopiesSoon(); touch('copies');
    return async () => { await DB.put('copies', before); touch('copies'); };
  }
  // Mark a photo as searched with nothing found (so it moves down the line).
  async function searchedNothing(pic, by) { return ingest(pic, [], by); }

  // ---------------------------------------------------------------- your answers
  // Each change returns an "undo" that puts every touched copy back exactly as it was.
  async function wakeBurst(p) {
    const waiting = (await DB.prefix('photos', folderOf(p.id))).filter(o => o.burstWait && (o.burstWait === p.id || (p.look && o.look && hamming(o.look, p.look) <= ALIKE)));
    for (const o of waiting) { delete o.burstWait; o.hot = new Date().toISOString(); }
    if (waiting.length) { await DB.putMany('photos', waiting); queueDirty(); }
    return waiting.length;
  }
  // 4.42 hot shoots (pick): a photo marked Stolen means its shoot is being used. The other
  // photos from the same folder and day (same day in the file name when the folder has many
  // days) are searched next, once. Returns the photos it marked.
  const dayInName = n => { const m = /(\d{1,2})[._-](\d{1,2})[._-](\d{2,4})/.exec(String(n || '')); return m ? m[1] + '.' + m[2] + '.' + m[3].slice(-2) : ''; };
  async function heatShoot(photoIds) {
    const at = new Date().toISOString(), marked = [];
    for (const id of new Set(photoIds)) {
      const p = await DB.get('photos', id);
      if (!p) continue;
      const day = p.day ? '' : dayInName(p.name);
      for (const o of await DB.prefix('photos', folderOf(p.id))) {
        if (o.id === p.id || o.gone || o.doubleOf || folderOf(o.id) !== folderOf(p.id) || cantSearch(o) || o.stolen) continue;
        if (o.day !== p.day || (day && dayInName(o.name) !== day)) continue;
        if (o.lastSearched && ageDays(o.lastSearched) < 1) continue;     // searched today already
        if (marked.some(m => m.id === o.id)) continue;
        marked.push({ id: o.id, was: o.hot || null });
        o.hot = at; if (o.burstWait) { o.wasBurst = o.burstWait; delete o.burstWait; }
        await DB.put('photos', o);
        if (marked.length >= 60) break;
      }
    }
    if (marked.length) { queueDirty(); if (typeof PP_STATS !== 'undefined') PP_STATS.add('keep.hotShoot'); }
    return marked;
  }
  async function coolShoot(marked) {
    for (const m of marked) { const o = await DB.get('photos', m.id); if (!o) continue; if (m.was) o.hot = m.was; else delete o.hot; if (o.wasBurst) { o.burstWait = o.wasBurst; delete o.wasBurst; } await DB.put('photos', o); }
    if (marked.length) queueDirty();
  }
  async function answer(ids, status, extra = {}) {
    const before = [];
    const now = new Date().toISOString();
    const touchedPhotos = new Set();
    const got = (await DB.getMany('copies', [].concat(ids))).filter(Boolean);
    const names = new Map();                    // photo id -> file name (for the rejected-links list)
    const tally = {};                           // client -> how many, for the weekly summary
    let rejects = 0;
    for (const c of got) {
      before.push(JSON.parse(JSON.stringify(c)));
      // How PageProof is doing: your answers, answers changed later and copies put back.
      // 4.43: weak Maybes put away by themselves are not your answers (not counted, not learned from).
      if (typeof PP_STATS !== 'undefined' && status !== 'skip' && c.status !== status && !['weakmaybe', 'weaksocial', 'oldart'].includes(extra.removedBy)) {
        PP_STATS.add('ans.' + status);
        if (c.status === 'removed' && status === 'new') PP_STATS.add('ans.putBack' + (c.removedBy ? '.' + c.removedBy : ''));
        else if (c.status !== 'new' && c.status !== 'later') PP_STATS.add('ans.changed');
      }
      if (status === 'skip') { c.skipped = now; }
      else { c.status = status; c.answered = now; delete c.skipped; }
      // All copies review pick 13: Removed › By PageProof only counts what PageProof removed itself.
      if (!extra.removedBy) delete c.removedBy;
      Object.assign(c, extra);
      touchedPhotos.add(c.photo);
      if (status === 'removed' && !['weakmaybe', 'weaksocial', 'oldart'].includes(extra.removedBy)) {
        if (!names.has(c.photo)) { const p = await DB.get('photos', c.photo); names.set(c.photo, p ? p.name : ''); }
        try { if (!RS_REJECT.find(c.url, names.get(c.photo), '')) { RS_REJECT.items.push({ url: c.url, pic: names.get(c.photo) || '', why: '' }); RS_REJECT.noteKey(c.url, names.get(c.photo) || '', ''); rejects++; } } catch (e) { /* lists not loaded */ }
      }
      if (status === 'stolen' || status === 'licensed' || status === 'removed') tally[c.client || ''] = (tally[c.client || ''] || 0) + 1;
      // 4.47: a Same photo you removed goes into your own checker test set (on this computer only).
      // Not for big bulk removes (a whole site at once), which say little about the checker.
      // 4.52 (pick): every kind of answer is kept (Stolen and Licensed as real copies, removed
      // Same and Maybe as different pictures), so the checker can be tuned on both.
      const was = before[before.length - 1].status;
      if (got.length <= 5 && !extra.removedBy && was !== status && ['same', 'maybe'].includes(c.match) && typeof PP_CTESTS !== 'undefined') {
        if (status === 'removed') PP_CTESTS.keep(c, 'different');
        else if ((status === 'stolen' || status === 'licensed') && (was === 'new' || was === 'later')) PP_CTESTS.keep(c, 'copy');
      }
    }
    await DB.putMany('copies', got);
    if (rejects) { try { await RS_REJECT.save(); } catch (e) { /* lists not loaded */ } }
    for (const [client, n] of Object.entries(tally)) await logWeek({ [status]: n, client });
    await recount(touchedPhotos);
    backupCopiesSoon(); touch('copies');
    if (status === 'stolen') { queueDirty(); THEIR = null; }
    const hot = status === 'stolen' ? await heatShoot(before.filter(c => c.status !== 'stolen').map(c => c.photo)).catch(() => []) : [];
    const undo = async () => {
      if (hot.length) await coolShoot(hot).catch(() => {});
      await DB.putMany('copies', before);
      if (status === 'removed') {
        try {
          for (const c of before) { const k = RS_UTIL.key(c.url), pic = names.get(c.photo) || ''; RS_REJECT.items = RS_REJECT.items.filter(r => !(RS_UTIL.key(r.url) === k && (!r.pic || r.pic === pic) && !(r.why || ''))); }
          await RS_REJECT.save();
        } catch (e) { /* ignore */ }
      }
      for (const [client, n] of Object.entries(tally)) await logWeek({ [status]: -n, client });
      await recount(touchedPhotos);
      backupCopiesSoon(); touch('copies');
    };
    undo.hot = hot.length;
    return undo;
  }
  async function recount(photoIds) {
    for (const id of photoIds) {
      const p = await DB.get('photos', id);
      if (!p) continue;
      const all = await copiesOf(id);
      p.copies = all.filter(c => c.status !== 'removed').length;
      p.stolen = all.filter(c => c.status === 'stolen').length;
      await DB.put('photos', p);
    }
    queueDirty(true);
  }
  // Licensed: this site may use this client's photos. Future copies there are licensed too.
  async function licenseSite(clientName, site, on = true) {
    if (!clientName) return;
    const c = (await DB.get('clients', clientName)) || { name: clientName, searching: null, priority: false, photos: 0 };
    const s = new Set(c.licensed || []);
    if (on) s.add(baseOf(site)); else s.delete(baseOf(site));
    c.licensed = [...s];
    await DB.put('clients', c); backupSoon();
  }
  // Approved sites: allowed to use the photos. client = one client's name, or '' for every client.
  // Every copy on the site that is still New becomes Licensed (later finds too: see ingest).
  // Returns an undo.
  const approvedForAll = site => { try { return RS_LISTS.isAllowed(site, 'https://' + site + '/'); } catch (e) { return false; } };
  async function approveSite(site, client, alsoId) {
    const base = baseOf(site);
    if (RS_LISTS.wholeSocial(base)) return null;        // only accounts can be approved on a social network
    let had = false;
    if (client) {
      const c = await DB.get('clients', client);
      had = !!c && (c.licensed || []).includes(base);
      await licenseSite(client, base, true);
    } else { await RS_LISTS.load(); had = RS_LISTS.allowed.includes(base); await RS_LISTS.add('allowed', base); }
    const ids = (await DB.by('copies', 'status', 'new')).filter(c => baseOf(c.site) === base && (!client || c.client === client)).map(c => c.id);
    if (alsoId && !ids.includes(alsoId)) ids.push(alsoId);        // the copy you were looking at, whatever it said before
    const undoAns = ids.length ? await answer(ids, 'licensed', { auto: client ? 'Approved site for this client' : 'Approved site for every client' }) : null;
    touch('approved');
    return async () => {
      if (undoAns) await undoAns();
      if (!had) { if (client) await licenseSite(client, base, false); else { await RS_LISTS.load(); await RS_LISTS.remove('allowed', base); } }
      touch('approved');
    };
  }
  // Where each client sells (big batch #6): the agencies and sites that sell or show this client's
  // photos with permission. They are the client's approved sites (c.licensed), with a kind.
  // Adding one marks the copies already there Licensed (returns an undo); a search no longer
  // downloads pictures there (revsearch.js sellsHere).
  const SELL_KINDS = { agency: 'Picture agency', ownagency: 'Client\'s own agency', own: 'Client\'s own site', partner: 'Licensed partner' };
  async function sellsAdd(client, site, kind = 'agency') {
    const base = baseOf(String(site || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase());
    if (!client || !base || !/\./.test(base)) return null;
    const undo = await approveSite(base, client);
    const c = await DB.get('clients', client);
    if (c) { c.sellKind = { ...(c.sellKind || {}), [base]: SELL_KINDS[kind] ? kind : 'agency' }; await DB.put('clients', c); backupSoon(); }
    touch('clients');
    return { base, undo: async () => { await undo(); const d = await DB.get('clients', client); if (d && d.sellKind) { delete d.sellKind[base]; await DB.put('clients', d); } touch('clients'); } };
  }
  async function sellsRemove(client, base) {
    await licenseSite(client, base, false);
    const c = await DB.get('clients', client);
    if (c && c.sellKind) { delete c.sellKind[base]; await DB.put('clients', c); }
    touch('clients'); touch('approved');
  }
  async function setClientOf(photoId, clientName) {
    const p = await DB.get('photos', photoId);
    if (!p) return;
    const was = p.client;
    p.client = tidyClient(clientName);
    await DB.put('photos', p);
    const cs = await copiesOf(photoId);
    for (const c of cs) c.client = p.client;
    await DB.putMany('copies', cs);
    if (!(await DB.get('clients', p.client))) await DB.put('clients', { name: p.client, searching: null, priority: false, photos: 0, licensed: [], manual: true });
    touch('copies'); backupCopiesSoon();
    return async () => { p.client = was; await DB.put('photos', p); for (const c of cs) c.client = was; await DB.putMany('copies', cs); touch('copies'); };
  }
  async function setFlag(photoId, flag) {
    const p = await DB.get('photos', photoId);
    if (!p) return;
    p.flag = p.flag === flag ? '' : flag;
    p.flagged = new Date().toISOString();
    await DB.put('photos', p);
    queueDirty(); backupSoon(true);
    return p.flag;
  }
  // Stop searching these photos (on = true) or search them again (on = false). Gives back an
  // undo that puts every photo back the way it was.
  // 4.56 : stopping also moves the photo's unanswered copies (New and Check later) to
  // Removed, marked removedBy 'stopped' so "Search again" (or Undo) brings them back. Stolen and
  // Licensed copies stay. These are not your answers: not counted, not learned from, and not
  // put on the rejected-links list.
  async function setStopped(ids, on) {
    const was = [], copiesWas = [], touched = new Set();
    for (const id of new Set(ids)) {
      const p = await DB.get('photos', id);
      if (!p) continue;
      was.push([id, p.stopped || '']);
      if (on) p.stopped = p.stopped || new Date().toISOString(); else delete p.stopped;
      await DB.put('photos', p);
      const changed = [];
      for (const c of await copiesOf(id)) {
        if (on ? !['new', 'later'].includes(c.status) : !(c.status === 'removed' && c.removedBy === 'stopped')) continue;
        copiesWas.push(JSON.parse(JSON.stringify(c)));
        if (on) { c.stopWas = c.status; c.status = 'removed'; c.removedBy = 'stopped'; c.answered = new Date().toISOString(); }
        else { c.status = c.stopWas === 'later' ? 'later' : 'new'; delete c.removedBy; delete c.stopWas; delete c.answered; }
        changed.push(c);
      }
      if (changed.length) { await DB.putMany('copies', changed); touched.add(id); }
    }
    if (touched.size) { await recount(touched); backupCopiesSoon(); touch('copies'); }
    COVER = null; COVER_DIRTY = true; queueDirty(); backupSoon(true);
    const undo = async () => {
      for (const [id, st] of was) { const p = await DB.get('photos', id); if (!p) continue; if (st) p.stopped = st; else delete p.stopped; await DB.put('photos', p); }
      if (copiesWas.length) { await DB.putMany('copies', copiesWas); await recount(touched); backupCopiesSoon(); touch('copies'); }
      COVER = null; COVER_DIRTY = true; queueDirty(); backupSoon(true);
    };
    undo.moved = copiesWas.length;
    return undo;
  }
  // ---------------------------------------------------------------- remove a client (Ben, 2026-12-23)
  // A client you no longer want leaves Clients and photos and is not searched or read from Drive any
  // more. Nothing is deleted: its Stolen and Licensed copies, captures and photo history stay, its
  // unanswered copies (New and Check later) go to Removed marked removedBy 'client', and Put back
  // brings all of it back the way it was. The mark is on the client's record, which a folder read
  // never changes (READ_FIELDS), so a removed client can't come back by itself.
  async function clientCopies(names, on) {
    const who = new Set(names), changed = [], touched = new Set();
    for (const c of await DB.all('copies')) {
      if (!who.has(c.client) || (on ? !['new', 'later'].includes(c.status) : !(c.status === 'removed' && c.removedBy === 'client'))) continue;
      if (on) { c.stopWas = c.status; c.status = 'removed'; c.removedBy = 'client'; c.answered = new Date().toISOString(); }
      else { c.status = c.stopWas === 'later' ? 'later' : 'new'; delete c.removedBy; delete c.stopWas; delete c.answered; }
      changed.push(c); touched.add(c.photo);
    }
    if (changed.length) { await DB.putMany('copies', changed); await recount(touched); backupCopiesSoon(); touch('copies'); }
    return changed.length;
  }
  // A removed client's photos are also packed away (2026-12-23, a teammate with 550,000 photos: "when
  // I removed most large clients ... every tab loads instantly now"). Keep searching, Progress, the
  // big shoots sort and many pages go through every photo there is, so photos nobody searches slowed
  // everything down. Their records move, exactly as they are, into parts in 'meta' ("away" keys);
  // photos that have a copy stay, because Copies found and the reports need them, and so do photos
  // you marked by hand (flag, Stop searching), because the backup lists those. Each part moves in
  // one step (all of it or none of it), so closing PageProof half way loses nothing: it goes on the
  // next time (packAll). Not for a client whose folder is still read for another client.
  const awayKey = name => 'away\n' + name + '\n';
  const awayKeys = name => { const k = name ? awayKey(name) : 'away\n'; return tx('meta', 'readonly', o => o.getAllKeys(IDBKeyRange.bound(k, k + '\uffff'))); };
  const awayLock = fn => (globalThis.navigator && navigator.locks ? navigator.locks.request('pp-away', fn) : fn());
  async function packAway(name, at) {
    const keep = new Set((await allCopies()).map(c => c.photo));
    const ids = (await FCDB.use(db => new Promise((res, rej) => { const q = db.transaction('photos').objectStore('photos').index('client').getAllKeys(name); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }))).filter(id => !keep.has(id));
    let n = 0;
    for (let i = 0; i < ids.length; i += 1000) {
      const part = ids.slice(i, i + 1000);
      const more = await awayLock(async () => {
        const c = await DB.get('clients', name);
        if (!c || !c.removed || c.removed.at !== at) return false;      // put back meanwhile
        await FCDB.use(db => new Promise((res, rej) => {
          const t = db.transaction(['photos', 'meta'], 'readwrite'), o = t.objectStore('photos'), got = [];
          let left = part.length;
          for (const id of part) o.get(id).onsuccess = e => {
            const p = e.target.result;
            if (p && p.client === name && !MARKED(p)) { got.push(p); o.delete(id); }
            if (!--left && got.length) t.objectStore('meta').put(got, awayKey(name) + Date.now() + '-' + String(i).padStart(8, '0'));
          };
          t.oncomplete = () => { n += got.length; res(); }; t.onerror = t.onabort = () => rej(PP_IDB.stopped(t));
        }));
        return true;
      });
      if (!more) return n;
      await breath();
    }
    await clientPut(name, now => now && now.removed && now.removed.at === at ? { ...now, removed: { ...now.removed, pack: false } } : null);
    if (n) { COVER = null; COVER_DIRTY = true; queueDirty(); touch('photos'); }
    return n;
  }
  let PACK_P = null;
  // Every removed client still to be packed away. Also run a while after a page opens (app.js).
  // First the other way round: photos packed away for a client who is not removed (any more, by
  // restoring an older backup) go back in the list.
  function packAll() {
    if (!PACK_P) PACK_P = (async () => {
      for (const name of new Set((await awayKeys('')).map(k => k.split('\n')[1]))) await awayLock(async () => { const c = await DB.get('clients', name); if (!c || !c.removed) await unpack(name); });
      const did = new Set(), next = async () => (await DB.all('clients')).find(c => c.removed && c.removed.pack && !did.has(c.name + c.removed.at));
      for (let c; (c = await next());) { did.add(c.name + c.removed.at); await packAway(c.name, c.removed.at); }
    })().finally(() => { PACK_P = null; });
    return PACK_P;
  }
  // The photos back in the list. A record made again in the meantime only stays if it is newer.
  async function unpack(name) {
    const keys = await awayKeys(name);
    const here = new Set(keys.length ? await FCDB.use(db => new Promise((res, rej) => { const q = db.transaction('photos').objectStore('photos').index('client').getAllKeys(name); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); })) : []);
    for (const k of keys) {
      await FCDB.use(db => new Promise((res, rej) => {
        const t = db.transaction(['photos', 'meta'], 'readwrite'), o = t.objectStore('photos'), m = t.objectStore('meta');
        m.get(k).onsuccess = e => {
          for (const p of e.target.result || []) if (!here.has(p.id)) o.put(p); else o.get(p.id).onsuccess = x => { const now = x.target.result; if (!now || String(now.lastSearched || '') <= String(p.lastSearched || '')) o.put(p); };
          m.delete(k);
        };
        t.oncomplete = res; t.onerror = t.onabort = () => rej(PP_IDB.stopped(t));
      }));
      await breath();
    }
    if (keys.length) { stale('photos'); touch('photos'); }
    return keys.length;
  }
  function clientsChanged() { COVER = null; COVER_DIRTY = true; queueDirty(); backupSoon(true); touch('clients'); }
  async function removeClients(names) {
    const all = await DB.all('clients'), go = all.filter(c => names.includes(c.name) && !c.removed), who = new Set(go.map(c => c.name));
    const at = new Date().toISOString();
    let pk = await picked();
    for (const c of go) {
      // Its folder is unticked too, so Client folders says the same. Not when that folder also
      // holds a client you keep (named by a client_info.txt inside it).
      const mine = pk && !all.some(o => o.from === c.name && !o.removed && !who.has(o.name)) ? pk.filter(p => pickOf(c, p)) : [];
      if (mine.length) pk = await setPicked(pk.filter(p => !mine.includes(p)));
      await clientPut(c.name, now => now && { ...now, removed: { at, picks: mine, searching: now.searching, priority: !!now.priority, pack: !!(mine.length || (c.extra && !all.some(o => o.from === c.name && !o.removed && !who.has(o.name)))) }, searching: false, priority: false });
    }
    const moved = go.length ? await clientCopies([...who], true) : 0;
    clientsChanged();
    packAll().catch(e => console.warn('PageProof packing photos away:', e));      // carries on behind the page
    return { names: [...who], moved };
  }
  async function putBackClients(names) {
    const go = (await DB.all('clients')).filter(c => names.includes(c.name) && c.removed);
    if (!go.length) return { names: [], moved: 0 };
    const picks = go.flatMap(c => c.removed.picks || []);
    if (picks.length) await setPicked([...((await picked()) || []), ...picks]);
    for (const c of go) await awayLock(async () => {
      await unpack(c.name);
      await clientPut(c.name, now => {
        if (!now || !now.removed) return null;
        const out = { ...now, searching: now.removed.searching, priority: !!now.removed.priority };
        delete out.removed;
        return out;
      });
    });
    const moved = await clientCopies(go.map(c => c.name), false);
    clientsChanged();
    return { names: go.map(c => c.name), moved };
  }
  async function setClients(names, ch) {
    // Switched on or given a ★ from its own page after it was removed: it comes back first.
    if (ch.searching === true) await putBackClients(names);
    for (const n of names) await clientPut(n, c => c && { ...c, ...ch });
    queueDirty(); backupSoon(); touch('clients');
  }

  // ---------------------------------------------------------------- the week, for the weekly summary
  // Bug check (2026-12-01): the Monday is written as a local date. toISOString() wrote it in UTC,
  // which named the Sunday before on a computer east of London (the same date in the US).
  const weekKey = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  // Speed meter (pick): searches per day for the last 3 weeks. full = searched with
  // Google (or every site switched on), first = of those, first searches, quick = quick looks.
  // Bug check (2026-12-01): the day's and the week's tallies are read, added to and saved by
  // several pages at once (both Keep searching lanes and a big search). Two saves at the same
  // moment lost one of the counts, so "searched today" and the Weekly summary came out low. Only
  // one page at a time adds to them now.
  const tallyLock = fn => (globalThis.navigator && navigator.locks ? navigator.locks.request('pp-tally', fn) : fn());
  function dayLog(add, d = new Date()) { return tallyLock(() => dayLog1(add, d)); }
  async function dayLog1(add, d) {
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const all = (await api.storage.local.get('fcDays')).fcDays || {};
    const o = all[key] = all[key] || { full: 0, first: 0, quick: 0 };
    for (const k of ['full', 'first', 'quick', 'found', 're']) if (add[k]) o[k] = (o[k] || 0) + add[k];
    if (add.yr != null) { o.yr = o.yr || {}; o.yr[add.yr] = (o.yr[add.yr] || 0) + 1; }
    for (const k of Object.keys(all).sort().slice(0, -21)) delete all[k];
    await api.storage.local.set({ fcDays: all });
  }
  // This week's speed: the average per day over the last 7 days that had any searches.
  async function speed() {
    const all = (await api.storage.local.get('fcDays')).fcDays || {};
    const cut = new Date(Date.now() - 7 * DAY), key = cut.getFullYear() + '-' + String(cut.getMonth() + 1).padStart(2, '0') + '-' + String(cut.getDate()).padStart(2, '0');
    const days = Object.entries(all).filter(([k, v]) => k > key && (v.full || v.quick));
    const sum = f => days.reduce((a, [, v]) => a + (v[f] || 0), 0);
    const n = days.length;
    return { days: n, full: n ? sum('full') / n : 0, first: n ? sum('first') / n : 0, quick: n ? sum('quick') / n : 0, today: all[Object.keys(all).sort().pop()] || null };
  }
  function logWeek(add) { return tallyLock(() => logWeek1(add)); }
  async function logWeek1(add) {
    const k = 'week:' + weekKey();
    const w = (await meta.get(k)) || { searched: 0, found: 0, stolen: 0, licensed: 0, removed: 0, wentOffline: 0, backOnline: 0, clients: {}, offline: [], back: [] };
    for (const f of ['searched', 'found', 'first', 'stolen', 'licensed', 'removed', 'wentOffline', 'backOnline']) if (add[f]) w[f] = Math.max(0, (w[f] || 0) + add[f]);
    if (add.client !== undefined) {
      const c = w.clients[add.client || 'Client unknown'] = w.clients[add.client || 'Client unknown'] || { searched: 0, found: 0, stolen: 0 };
      if (add.searched) c.searched += add.searched; if (add.found) c.found += add.found; if (add.stolen) c.stolen = Math.max(0, c.stolen + add.stolen);
    }
    if (add.wentOffline && add.site) w.offline.push([add.site, new Date().toISOString()]);
    if (add.backOnline && add.site) w.back.push([add.site, new Date().toISOString()]);
    await meta.set(k, w);
  }
  const week = key => meta.get('week:' + (key || weekKey()));

  // ---------------------------------------------------------------- countries shown (4.24)
  // website copies show only from the countries picked here, United States and Puerto Rico
  // to start. Copies whose country isn't known always show. (Before 4.24 it was a list of
  // countries to hide, fcHiddenCountries, which is no longer used.)
  async function shownCountries() { const v = (await api.storage.local.get('fcShownCountries')).fcShownCountries; return Array.isArray(v) ? v : SHOWN_START.slice(); }
  async function setShownCountries(list) {
    list = [...new Set(list)];
    await api.storage.local.set({ fcShownCountries: list });
    try { await RS_DOCS.writeText('shown-countries.txt', '# PageProof countries shown in Copies found > Websites, one per line. Copies on sites from other countries are not shown. Sites whose country is not known always show.\n' + list.join('\n') + '\n'); } catch (e) { /* folder not set up */ }
    backupSoon();
  }

  // 2026-12-03: sites you can pursue even though their ending is a country you don't show.
  async function pursueSites() { const v = (await api.storage.local.get('fcPursueSites')).fcPursueSites; return Array.isArray(v) ? v : []; }
  async function setPursueSites(list) {
    list = [...new Set(list.map(pursueKey).filter(Boolean))].sort();
    await api.storage.local.set({ fcPursueSites: list });
    backupSoon();
    return list;
  }

  // ---------------------------------------------------------------- site facts and owners
  // Built-in groups: only the company names and sites PageProof is sure of. Anything else is
  // grouped only from facts read off the sites themselves.
  const GROUPS = {
    'Gannett (USA TODAY Network)': ['usatoday.com', 'indystar.com', 'freep.com', 'azcentral.com', 'jsonline.com', 'tennessean.com', 'desmoinesregister.com', 'cincinnati.com', 'courier-journal.com', 'democratandchronicle.com', 'lohud.com', 'northjersey.com', 'app.com', 'news-press.com', 'commercialappeal.com', 'detroitnews.com', 'palmbeachpost.com', 'statesman.com', 'dispatch.com', 'oklahoman.com'],
    'Advance Local': ['nj.com', 'silive.com', 'masslive.com', 'syracuse.com', 'pennlive.com', 'cleveland.com', 'mlive.com', 'al.com', 'oregonlive.com', 'lehighvalleylive.com'],
    'Hearst Newspapers': ['sfchronicle.com', 'houstonchronicle.com', 'chron.com', 'timesunion.com', 'ctpost.com', 'expressnews.com', 'mysanantonio.com', 'seattlepi.com', 'sfgate.com', 'nhregister.com', 'stamfordadvocate.com', 'greenwichtime.com'],
    'McClatchy': ['miamiherald.com', 'kansascity.com', 'sacbee.com', 'charlotteobserver.com', 'star-telegram.com', 'newsobserver.com', 'kentucky.com', 'thestate.com', 'fresnobee.com', 'idahostatesman.com'],
    'Lee Enterprises': ['stltoday.com', 'buffalonews.com', 'omaha.com', 'richmond.com', 'tulsaworld.com', 'madison.com'],
    'DMG Media (Daily Mail)': ['dailymail.co.uk', 'metro.co.uk', 'thisismoney.co.uk'],
    'Reach plc': ['mirror.co.uk', 'express.co.uk', 'dailystar.co.uk', 'manchestereveningnews.co.uk', 'liverpoolecho.co.uk', 'birminghammail.co.uk', 'walesonline.co.uk', 'dailyrecord.co.uk'],
    'Patch Media': ['patch.com'],
  };
  // Words many unrelated sites put after the © sign. They never count as a company name.
  const GENERIC_NAME = /^(the|all|this|our|copyright|by|blog|news|admin|home|website|web ?site|site|company|inc|llc|team|staff|editor|author|media|press|magazine|daily|online|official|wordpress|blogger|untitled|my (blog|site|website)|all rights reserved)$/i;
  const FOOTER_COMPANIES = ['Townsquare Media', 'iHeartMedia', 'Cumulus Media', 'Audacy', 'Gannett', 'Hearst', 'Advance Local', 'Nexstar', 'Sinclair', 'TEGNA', 'Gray Media', 'Gray Television', 'Patch Media', 'McClatchy', 'Lee Enterprises', 'Alden Global Capital', 'MediaNews Group', 'Tribune Publishing', 'Daily Mail', 'Reach plc', 'News Corp', 'Future plc', 'Dotdash Meredith', 'Vox Media', 'BuzzFeed', 'Bustle Digital Group', 'Penske Media', 'Condé Nast', 'Valnet', 'Salem Media', 'Beasley Media', 'Entercom', 'Graham Media', 'Scripps'];
  // Speed check round 5: asked for every site each time Copies found reads its list, so each answer is kept.
  const GROUP_MEMO = new Map();
  function groupOf(site) {
    if (GROUP_MEMO.has(site)) return GROUP_MEMO.get(site);
    if (GROUP_MEMO.size > 50000) GROUP_MEMO.clear();
    const g = groupOf1(site); GROUP_MEMO.set(site, g); return g;
  }
  function groupOf1(site) {
    for (const [g, list] of Object.entries(GROUPS)) for (const d of list) if (site === d || site.endsWith('.' + d)) return { name: g, how: site === d ? 'On PageProof\'s list of big media groups' : 'A sub-site of ' + d };
    return null;
  }
  // 2026-12-17 (Ben's entity finder picks 1-6): every company, brand mark and law firm a site's
  // own pages name, each with the sentence it came from and what it is to the site: the owner, maybe
  // the owner (a parent), a brand mark (™ / ®), their lawyer, or a service company (hosting, web
  // design / SEO, payments, ads) that works for the site but doesn't own it.
  // 2: 2026-12-21, only the words a visitor can see are read (never code), so older reads are done again.
  const ENT_V = 2;
  const CO_END = "(?:L\\.L\\.L\\.P\\.|LLLP|L\\.L\\.C\\.|LLC|PLLC|LLP|L\\.L\\.P\\.|L\\.P\\.|LP|P\\.L\\.C\\.|PLC|P\\.C\\.|P\\.A\\.|L\\.C\\.|Inc\\.?|Incorporated|Ltd\\.?|Limited|Corp\\.?|Corporation|Co\\.|Company|GmbH|Holdings|Law Group|Law Firm|& Associates|Attorneys at Law)";
  const CO_WORD = "(?:[A-Z0-9][\\w&'’.-]*|&|and|of|the|de|du)";
  const CO_RX = () => new RegExp("((?:[A-Z0-9][\\w'’.-]*)(?:,?\\s" + CO_WORD + "){0,6}?,?\\s" + CO_END + "(?:,?\\s(?:L\\.L\\.C\\.|LLC|Inc\\.?|P\\.A\\.|P\\.C\\.|Ltd\\.?|LLP|PLLC|L\\.P\\.))?)(?![\\w])", 'g');
  const LAW_END = /\b(LLP|L\.L\.P\.|PLLC|P\.C\.|P\.A\.|Law Group|Law Firm|& Associates|Attorneys at Law)$|\bLaw (Offices?|Group|Firm)\b/;
  const LAW_NEAR = /\b(attorneys?|counsel|law firm|lawyers?|legal notices?|esq\.?|abogados)\b/i;
  const LEAD_JUNK = /^(?:(?:the|by|our|this|these|that|copyright|©|all|and|or|of|from|with|between|you|your|we|us|its|their|a|an|if|in|on|at|to|for|is|are|website|site|services?|terms|privacy|policy|agreement)\s+)+/i;
  // Companies that show up on most sites' privacy pages: hosting, design, payments, ads, analytics, platforms.
  const SERVICE_COS = /^(google|alphabet|youtube|meta platforms|facebook|instagram|whatsapp|twitter|x corp|tiktok|bytedance|linkedin|microsoft|apple|amazon|amazon web services|aws|automattic|wordpress|wix|wix\.com|squarespace|shopify|godaddy|go daddy|cloudflare|akamai|fastly|bluehost|newfold|endurance|hostgator|siteground|wp engine|wpengine|liquid web|pantheon|digitalocean|linode|rackspace|hostinger|namecheap|tucows|network solutions|web\.com|ionos|1&1|weebly|vercel|netlify|stripe|paypal|square|block|braintree|authorize\.net|intuit|mailchimp|the rocket science group|constant contact|klaviyo|hubspot|salesforce|adobe|oracle|zendesk|twilio|taboola|outbrain|disqus|onetrust|cookiebot|usercentrics|vimeo|criteo|the trade desk|rubicon|magnite|pubmatic|appnexus|xandr|index exchange|openx|mediavine|raptive|adthrive|cafemedia|ezoic|sovrn|quantcast|comscore|nielsen|chartbeat|parse\.ly|hotjar|segment|amplitude|mixpanel|yahoo|verizon|oath|comcast|spotify|pinterest|snap|reddit|visa|mastercard|american express|discover|bing|yandex|gravatar|jetpack|elementor|godaddy operating company)\b/i;
  const SERVICE_NEAR = /\b(hosted|hosting|host(?:s|ing)? (?:provider|company)|powered by|designed by|design(?:ed)? and (?:developed|built)|website (?:design|by|built)|site (?:by|design)|developed by|built by|maintained by|seo|search engine optimi[sz]ation|marketing (?:agency|partner)|digital agency|processed by|payment(?:s)? (?:processor|processing|are processed)|process(?:es)? (?:your )?payments?|analytics|advertising (?:partners?|networks?)|ad (?:partners?|networks?)|third[- ]part(?:y|ies)|service providers?|vendors?|cookies? (?:set|placed) by|plug-?ins?|email (?:service|marketing)|newsletter (?:is )?(?:sent|delivered))\b/i;
  const OWNER_NEAR = /\b(?:operated|owned|run|published|managed|provided|maintained and operated|owned and operated|brought to you)\s+by\s*$/i;
  const PARENT_NEAR = /\b(?:a (?:division|subsidiary|property|brand|member|unit|service|product) of|part of(?: the)?|member of(?: the)?|family of|affiliate of|acquired by|parent company)\s*$/i;
  const BRAND_RX = /([A-Z][\w&'’-]*(?:\s(?:[A-Z][\w&'’-]*|&|of|the)){0,4})\s?(?:™|®|\(TM\)|\(R\)|\(tm\))/g;
  const TM_OF_RX = /([A-Z][\w&'’-]*(?:\s(?:[A-Z][\w&'’-]*|&|of|the)){0,4})\s?(?:™|®)?\s+(?:is|are)\s+(?:a\s+)?(?:registered\s+)?(?:trademarks?|service marks?|marks?)\s+of\s+([A-Z][^.;:()]{2,80}?)(?=[.;:()]|\s+(?:and|in)\s|$)/g;
  const BRAND_SKIP = /^(google|google play|android|youtube|facebook|instagram|whatsapp|messenger|twitter|x|tiktok|pinterest|linkedin|snapchat|apple|app store|iphone|ipad|mac|safari|chrome|firefox|microsoft|windows|amazon|alexa|kindle|wordpress|visa|mastercard|american express|discover|paypal|venmo|stripe|shopify|adobe|acrobat|flash|java|oracle|spotify|netflix|disney|the|this|our|all|copyright)$/i;
  function sentenceAt(text, i, len) {
    let a = Math.max(text.lastIndexOf('. ', i), text.lastIndexOf('! ', i), text.lastIndexOf('? ', i), text.lastIndexOf('\n', i));
    a = a < 0 || i - a > 220 ? Math.max(0, i - 160) : a + 2;
    let b = text.slice(i + len).search(/[.!?](?:\s|$)/);
    b = b < 0 || b > 220 ? Math.min(text.length, i + len + 160) : i + len + b + 1;
    return clean(text.slice(a, b)).slice(0, 320);
  }
  // "2011-2014 Twitter, Inc." and "Copyright 2026 X LLC": the years are never part of the name.
  const YEARS = "(?:19|20)\\d{2}(?:\\s*[-–—,]\\s*(?:(?:19|20)?\\d{2}|present))*";
  const LEAD_YEARS = new RegExp('^(?:(?:copyright|©|\\(c\\))\\s*)+(?:' + YEARS + ',?\\s+)?|^(?:19|20)\\d{2}\\s*[-–—,]\\s*(?:(?:19|20)?\\d{2}|present),?\\s+', 'i');
  const C_LINE = new RegExp('(?:©|\\(c\\)|\\bcopyright)\\s*(?:©|\\(c\\))?\\s*(?:' + YEARS + ',?)?\\s*(?:by\\s+)?$', 'i');
  // © lines that aren't the site's own: a photo credit, a theme, a map.
  const C_OTHER = /\b(?:photos?|images?|pictures?|video|theme|template|design|fonts?|icons?|maps?|data|courtesy)\b[^.]{0,20}$/i;
  const CO_TAIL = /[,\s]+(?:inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|company|co|plc|gmbh|pbc)\.?$/i;
  // A name that is only a big platform or the maker of shared website code ("Twitter, Inc", "jQuery
  // Foundation"), on a site that isn't theirs.
  const ONLY_SERVICE = new RegExp(SERVICE_COS.source.replace(/\\b$/, '$'), 'i');
  const CODE_MAKERS = /^(?:the )?(?:jquery|jquery foundation|js foundation|openjs foundation|dojo foundation|bootstrap|bootstrap authors|font ?awesome|fonticons)(?: and other contributors)?$/i;
  function notTheirs(n, site) {
    const b = clean(n).replace(LEAD_YEARS, '').replace(CO_TAIL, '');
    if (!ONLY_SERVICE.test(b) && !CODE_MAKERS.test(b)) return false;
    return !(site && baseOf(site).split('.')[0].replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/[^a-z0-9]/g, ''));
  }
  // Words that came out of a page's code, not off the page (saved by reads before 2026-12-21).
  const CODEY = /\/\*|\*\/|[{[,]\s*\\?"[\w@-]+\\?"\s*:|\bfunction\s*\(|\blicen[sc]ed under\b|\bgetbootstrap\b|<\/?script|!important/i;
  // A company a page only mentions isn't the site's company. It counts when it's in the footer or the
  // Terms, or its name is like the site's own.
  function coSure(e, f) {
    if (e.role !== 'company') return e.role === 'owner' || e.role === 'maybe';
    if (/footer|Terms/.test(e.src || '')) return true;
    const flat = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const own = [flat(baseOf(f.site || '').split('.')[0]), flat(f.siteName)].filter(x => x.length > 3);
    const words = clean(e.n).replace(CO_TAIL, '').replace(/^the\s+/i, '');
    const all = flat(words), first = flat(words.split(' ')[0]);
    return own.some(o => (all.length > 3 && (o.includes(all) || all.includes(o))) || (first.length > 4 && o.startsWith(first)));
  }
  // The words of a page (or its footer) as a visitor sees them: no scripts, styles or templates.
  function wordsOf(el) {
    if (!el) return '';
    const c = el.cloneNode(true);
    for (const x of c.querySelectorAll('script, style, template, svg, iframe, textarea')) x.replaceWith(' ');
    return clean(c.textContent);
  }
  const tidyCo = n => clean(n).replace(LEAD_YEARS, '').replace(LEAD_JUNK, '').replace(/^[,;:\s"“”'’-]+|[,;:\s"“”'’-]+$/g, '');
  // text: the page's words; label: which page; footer: only the footer was read (home page, the copy's page)
  function entsIn(text, label) {
    const out = [];
    const add = (n, role, why, i, len, extra) => {
      n = tidyCo(n);
      if (n.length < 4 || n.length > 90 || GENERIC_NAME.test(n) || /^(LLC|Inc|Ltd|Corp|Company|Limited|Incorporated|Holdings)\.?$/i.test(n) || !/[A-Za-z]{2}/.test(n)) return;
      const key = n.toLowerCase().replace(/[^a-z0-9]/g, '');
      const was = out.find(e => e.key === key);
      const rank = { owner: 6, maybe: 5, brand: 4, company: 3, law: 2, service: 1 };
      if (was) { if (rank[role] > rank[was.role]) Object.assign(was, { role, why, q: sentenceAt(text, i, len) }); return; }
      out.push({ key, n, role, why, src: label, q: sentenceAt(text, i, len), ...(extra || {}) });
    };
    for (const m of text.matchAll(CO_RX())) {
      const i0 = m.index + m[0].indexOf(m[1]);
      let n = tidyCo(m[1]);
      if (C_LINE.test(text.slice(Math.max(0, i0 - 30), i0).replace(/\s*[-–—,]\s*$/, ' '))) n = n.replace(/^(?:19|20)\d{2},?\s+/, '');   // "© 2026 X LLC"
      const at = m[1].indexOf(n), i = i0 + Math.max(0, at);
      const before = text.slice(Math.max(0, i - 120), i), around = text.slice(Math.max(0, i - 160), i + n.length + 120);
      const after = text.slice(i0 + m[1].length, i0 + m[1].length + 60);
      const cl = C_LINE.exec(before.replace(/\s*[-–—]\s*$/, ' '));
      const bare = n.replace(/,?\s+\S+$/, '');
      let role = 'company', why = 'Company named';
      if (LAW_END.test(n) && (/Law|Attorneys/.test(n) || LAW_NEAR.test(around))) { role = 'law'; why = 'A law firm'; }
      else if (SERVICE_COS.test(bare) || SERVICE_COS.test(n)) { role = 'service'; why = 'A big service company'; }
      else if (cl && !C_OTHER.test(before.slice(0, cl.index))) { role = 'owner'; why = 'In the site\'s © line'; }
      else if (OWNER_NEAR.test(before)) { role = 'owner'; why = 'Runs the site'; }
      else if (/^\s*\(\s*(?:the\s+)?["“]?(?:we|us|our|company)\b/i.test(after) || /^,?\s+(?:a|an)\s+[A-Z][a-z]+(?:\s[A-Z][a-z]+)?\s+(?:limited liability company|corporation|company|LLC)/.test(after)) { role = 'owner'; why = 'Calls itself "we"'; }
      else if (PARENT_NEAR.test(before)) { role = 'maybe'; why = 'Maybe the owner (a parent company)'; }
      else if (SERVICE_NEAR.test(text.slice(Math.max(0, i - 90), i + n.length + 60))) { role = 'service'; why = 'Works for the site (hosting, design, payments, ads)'; }
      else if (LAW_NEAR.test(before.slice(-60))) { role = 'law'; why = 'A law firm'; }
      add(n, role, why, i, n.length);
    }
    for (const m of text.matchAll(/\b(?:d\/b\/a|dba|doing business as|trading as)\s+["“]?([A-Z][\w&'’ .-]{2,50}?)["”]?(?=[,.;)]|\s+(?:and|or)\b)/g)) add(m[1], 'brand', 'Trades as', m.index, m[0].length, { mark: 'dba' });
    for (const m of text.matchAll(TM_OF_RX)) {
      const b = tidyCo(m[1]), o = tidyCo(m[2]);
      if (b && !BRAND_SKIP.test(b)) add(b + (/™|®/.test(m[0]) ? '' : ''), 'brand', 'A trademark', m.index, m[0].length, { mark: /®/.test(m[0]) ? '®' : '™' });
      if (o && !SERVICE_COS.test(o) && !BRAND_SKIP.test(b)) add(o, 'maybe', 'Owns the trademark', m.index, m[0].length);
    }
    for (const m of text.matchAll(BRAND_RX)) {
      const b = tidyCo(m[1]);
      if (!b || BRAND_SKIP.test(b) || SERVICE_COS.test(b)) continue;
      add(b, 'brand', 'A brand mark', m.index, m[0].length, { mark: /®|\(R\)/.test(m[0]) ? '®' : '™' });
    }
    return out;
  }
  const ENT_ORDER = { owner: 0, maybe: 1, company: 2, brand: 3, law: 4, service: 5 };
  // The company to show for a site: the one you settled on in Find the company, else the owner it names.
  function siteCompany(f, manual) {
    if (manual && manual.entity) return { n: manual.entity, why: 'You checked it in Find the company', src: 'Find the company' };
    if (!f) return null;
    if (f.fbInfo && f.fbInfo.company) return { n: f.fbInfo.company, why: 'Confirmed Page owner on their Facebook page', src: 'Facebook Page transparency' };
    const e = (f.ents || []).filter(x => coSure(x, f)).sort((a, b) => ENT_ORDER[a.role] - ENT_ORDER[b.role])[0];
    if (e) return { n: e.n, why: e.why, src: e.src, q: e.q };
    if (f.registrant && /\b(LLC|Inc|Ltd|Corp|Corporation|Company|Co\.)\b/.test(f.registrant)) return { n: f.registrant, why: 'Owner of the domain', src: 'Domain records' };
    // 2026-12-23: last, the company Google pays the site's ad money to (never above what the site itself says).
    const ad = siteAdName(f);
    return ad && ad.co ? { n: ad.n, why: ad.why, src: ad.src, ad: true } : null;
  }
  // 2026-12-23 (Ben's pick): the one name Google's public list of ad sellers shows for the site's own ad
  // account (adowners.js). Only a publisher's account: an ad company that sells ads for many sites
  // (INTERMEDIARY, BOTH) works for the site. The number on the site's pages counts before the ones in
  // its ads.txt file, and two different names = no single answer (Find the company lists them all).
  const AD_CO = /\b(LLC|L\.L\.C\.?|Inc\.?|Incorporated|Ltd\.?|Limited|Corp\.?|Corporation|Co\.?|Company|LLP|PLLC|PLC|L\.?P\.?|P\.?C\.?|GmbH|AG|S\.?A\.?|SAS|SARL|S\.?R\.?L\.?|S\.?L\.?|B\.?V\.?|AB|ApS|Oy|Pty|Pvt|Group|Holdings|Media|Publishing|Publications|Network|Broadcasting|Enterprises|Newspapers?)$/i;
  function siteAdName(f) {
    const a = ((f && f.ads) || []).filter(x => x.n && x.t === 'P' && !SERVICE_COS.test(x.n) && !notTheirs(x.n, f.site));
    for (const how of ['page', 'ads.txt']) {
      const xs = a.filter(x => x.how === how); if (!xs.length) continue;
      if (new Set(xs.map(x => x.n.toLowerCase())).size > 1) return null;
      return { n: xs[0].n, id: xs[0].id, how, co: AD_CO.test(xs[0].n.trim()), why: 'Google pays the site\'s ad money to this account name', src: 'Google\'s list of ad sellers, ' + xs[0].id };
    }
    return null;
  }
  // The site's ads.txt file, on its own, for a site that was read before 2026-12-23. One small text file.
  async function fetchAdsTxt(home) {
    if (typeof PP_ADS === 'undefined') return null;
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      const o = { credentials: 'omit', redirect: 'follow', signal: ctl.signal };
      try {
        const r = globalThis.PP_PACE ? await PP_PACE.fetch(home + 'ads.txt', o, 0) : await fetch(home + 'ads.txt', o);
        if (!r || (r.status >= 500 || r.status === 429)) return null;
        const at = new Date().toISOString();
        if (!r.ok) return { at, ids: [], owner: '' };
        const text = (await r.text()).slice(0, 2e6);
        return { at, ...(/^\s*</.test(text) ? { ids: [], owner: '' } : PP_ADS.readTxt(text)) };   // a page instead of the file = no file
      } finally { clearTimeout(t); }
    } catch (e) { return null; }
  }
  const lookHome = site => (globalThis.PP_LOOKUP_HOME || (s2 => 'https://' + s2))(site) + '/';     // tests point it at a local server
  async function readAdsTxt(site) {
    if (typeof PP_ADS === 'undefined' || !(await facts(site))) return null;
    const x = await fetchAdsTxt(lookHome(site));
    const g = await facts(site); if (!g) return null;
    g.adTxt = x || { at: new Date().toISOString(), ids: [], owner: '', fail: 1 };       // could not be read: not asked again and again
    await PP_ADS.fill(g).catch(() => {});
    await DB.put('sites', g);
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('job.adstxt.' + (x ? 'ok' : 'fail'));
    return g;
  }
  // 2026-12-21: names saved from a page's code ("Company: 2011-2014 Twitter, Inc.", the licence note inside
  // Bootstrap) are taken out of a saved read. Returns true when something was wrong.
  function cleanFacts(f) {
    if (!f || (f.ev || 0) >= ENT_V) return false;
    const had = f.ents || [], bad = new Set(), same = n => clean(n).toLowerCase();
    f.ents = had.filter(e => { if (!CODEY.test(e.q || '')) return true; bad.add(same(e.n)); return false; });
    for (const e of f.ents) if (e.role === 'company' && !coSure(e, f)) bad.add(same(e.n));
    const wrong = n => n !== f.registrant && n !== f.fbCompany && (f.nameFrom || {})[n] !== 'Added by you' && (bad.has(same(n)) || notTheirs(n, f.site));
    const names = (f.names || []).filter(n => !wrong(n)), n0 = (f.names || []).length;
    const c0 = (f.clues || []).length;
    f.clues = (f.clues || []).filter(c => c.kind !== 'doc' || !wrong(clean(c.value).replace(/^“©\s*|”$/g, '')));
    f.names = names;
    return f.ents.length !== had.length || names.length !== n0 || f.clues.length !== c0;
  }
  // Once per computer: every saved site is put right straight away (they are also read again, slowly).
  async function fixSiteNames() {
    if (await meta.get('siteNameFix')) return 0;
    let n = 0;
    for (const f of await DB.all('sites')) if (cleanFacts(f)) { await DB.put('sites', f); n++; }
    await meta.set('siteNameFix', new Date().toISOString());
    return n;
  }
  async function facts(site) { const f = await DB.get('sites', site); return f && !f.partial ? f : null; }
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  // Read the site: home page, the copy's page, and its About / Contact / Privacy pages.
  // Everything is read as text with DOMParser (nothing from the site is run).
  async function lookup(site, pageUrl) {
    const t0 = Date.now();
    try { return await lookupNow(site, pageUrl); } finally { if (typeof PP_STATS !== 'undefined') { PP_STATS.add('job.owner.n'); PP_STATS.time('job.owner', Date.now() - t0); } }
  }
  async function lookupNow(site, pageUrl) {
    const f = { site, at: new Date().toISOString(), names: [], emails: [], phones: [], social: [], ids: [], pages: [], clues: [], ents: [], ev: ENT_V };
    const seen = new Set();
    const read = async (url, label) => {
      if (seen.has(url) || f.pages.length >= 8) return null;
      seen.add(url);
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
        const r = globalThis.PP_PACE ? await PP_PACE.fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal }, 0) : await fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal });
        clearTimeout(t);
        if (!r || !r.ok || !/html/i.test(r.headers.get('content-type') || 'html')) return null;
        const html = (await r.text()).slice(0, 3e6);
        f.pages.push({ url: r.url || url, label });
        // Nothing in it ever runs, but the browser still logs a red "inline event handler" error for every
        // onclick= / onload= on their page. Renaming those first keeps the Errors list clean.
        return { html, doc: new DOMParser().parseFromString(ppInertHtml(html), 'text/html'), url: r.url || url, label };
      } catch (e) { return null; }
    };
    const addClue = (kind, title, value, src) => { if (value && !f.clues.some(c => c.kind === kind && c.value === value)) f.clues.push({ kind, title, value, src }); };
    const scrape = pg => {
      if (!pg) return;
      const { html, doc, label } = pg;
      for (const m of html.matchAll(/\b(G-[A-Z0-9]{8,12}|UA-\d{4,10}-\d{1,3}|GTM-[A-Z0-9]{5,8}|ca-pub-\d{10,20}|pub-\d{14,20})\b/g)) if (!f.ids.includes(m[1])) f.ids.push(m[1]);
      for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) {
        try {
          const walk = o => {
            if (!o || typeof o !== 'object') return;
            if (Array.isArray(o)) return o.forEach(walk);
            const ty = [].concat(o['@type'] || []).join(' ');
            if (/Organization|NewsMediaOrganization|Corporation|LocalBusiness/.test(ty) && o.name) {
              const n = clean(typeof o.name === 'string' ? o.name : '');
              if (n && !f.names.includes(n)) f.names.push(n);
              const a = o.address; if (a && typeof a === 'object' && !f.address) f.address = clean([a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry && (a.addressCountry.name || a.addressCountry)].filter(x => typeof x === 'string').join(', '));
              addClue('doc', 'Named in the site\'s own data', n, label);
            }
            if (o.publisher) walk(o.publisher);
            if (o['@graph']) walk(o['@graph']);
          };
          walk(JSON.parse(s.textContent));
        } catch (e) { /* not valid */ }
      }
      const text = wordsOf(doc.body);
      for (const m of text.matchAll(/(?:©|\(c\)|copyright)\s*(?:(?:19|20)\d{2}\s*(?:[-–]\s*(?:19|20)?\d{2,4})?\s*,?\s*)?([A-Z][A-Za-z0-9&.,' -]{2,70}?)(?=\s*(?:\.|\||All rights|$|Powered|Privacy|Terms|·|-\s))/g)) {
        const n = clean(m[1]).replace(/[.,\s-]+$/, '');
        if (n.length > 2 && !GENERIC_NAME.test(n) && !notTheirs(n, site) && !C_OTHER.test(text.slice(Math.max(0, m.index - 40), m.index)) && !f.names.includes(n)) { f.names.push(n); addClue('doc', 'Company name in the footer', '“© ' + n + '”', label); }
      }
      for (const co of FOOTER_COMPANIES) if (text.includes(co) && !f.names.includes(co) && /(©|copyright|owned|operated|part of|a division|member of|network)/i.test(text.slice(Math.max(0, text.indexOf(co) - 200), text.indexOf(co) + 200))) { f.names.push(co); addClue('doc', 'Company named on the site', co, label); }
      for (const a of doc.querySelectorAll('a[href]')) {
        const href = a.getAttribute('href') || '';
        if (/^mailto:/i.test(href)) { const e = clean(href.slice(7).split('?')[0]); if (e && !f.emails.includes(e) && f.emails.length < 6) f.emails.push(e); }
        else if (/^tel:/i.test(href)) { const p = clean(href.slice(4)); if (p && !f.phones.includes(p) && f.phones.length < 4) f.phones.push(p); }
        else if (/^https?:\/\/(www\.)?(facebook|instagram|twitter|x|linkedin|youtube|tiktok|threads)\.(com|net)\/[A-Za-z0-9_.\-/]+/i.test(href)) {
          const u = href.split(/[?#]/)[0].replace(/\/$/, '');
          if (!/\/(sharer|share|intent|dialog|plugins|tr)\b/.test(u) && !f.social.includes(u) && f.social.length < 8) f.social.push(u);
        }
      }
      // 5a, then the entity finder (2026-12-17): Terms, Privacy, About and Contact pages are read whole;
      // the home page and the copy's page only in their footer (an article names lots of companies).
      {
        const legal = /Terms|Privacy|About|Contact/.test(label);
        const foot = legal ? null : doc.querySelector('footer, [role="contentinfo"], #footer, .footer, .site-footer');
        const words = legal ? text : foot ? wordsOf(foot) : '';
        if (words) for (const e of entsIn(words, label + (legal ? '' : ' footer'))) {
          const was = f.ents.find(x => x.key === e.key);
          if (was) { if (ENT_ORDER[e.role] < ENT_ORDER[was.role]) Object.assign(was, e); continue; }
          if (f.ents.length < 30) f.ents.push(e);
        }
      }
      const og = doc.querySelector('meta[property="og:site_name"]');
      if (og && og.content && !f.siteName) f.siteName = clean(og.content).slice(0, 80);
      return doc;
    };
    const home = lookHome(site);
    const hp = await read(home, 'Home page');
    const doc = scrape(hp);
    let lastPage = null;
    if (pageUrl && /^https?:/.test(pageUrl)) lastPage = scrape(await read(pageUrl, 'The page with the copy'));
    // About, contact and privacy pages: the links the home page itself gives, else the usual names.
    const want = { about: /about|who-we-are|our-story|company/i, contact: /contact|impressum|imprint/i, privacy: /privacy/i, terms: /terms|conditions|\btos\b|legal/i };
    const LABEL = { about: 'About page', contact: 'Contact page', privacy: 'Privacy policy', terms: 'Terms of service' };
    for (const [k, re] of Object.entries(want)) {
      let url = '';
      if (doc) for (const a of doc.querySelectorAll('a[href]')) {
        // A short link or a plain address, never a headline ("What we know about ...") or a dated article.
        try { const u = new URL(a.getAttribute('href'), hp.url), t = clean(a.textContent), last = u.pathname.replace(/\/+$/, '').split('/').pop();
          if (/\/(19|20)\d{2}\//.test(u.pathname) || !((t.length <= 40 && re.test(t)) || (last.length <= 40 && re.test(last)))) continue;
          if (u.hostname.replace(/^www\./, '') === site.replace(/^www\./, '') || u.hostname.endsWith('.' + baseOf(site))) { url = u.href; break; } } catch (e) { /* bad link */ }
      }
      if (!url) url = home + (k === 'about' ? 'about' : k === 'contact' ? 'contact' : k === 'terms' ? 'terms' : 'privacy-policy');
      const pg = await read(url, LABEL[k]);
      if (pg) { f[k] = pg.url; scrape(pg); }
    }
    f.ents.sort((a, b) => ENT_ORDER[a.role] - ENT_ORDER[b.role]);
    // Only names that point at the owner join Site owners (a privacy page's plain company names are often vendors).
    for (const e of f.ents) if (e.role === 'owner' || e.role === 'maybe' || e.role === 'brand' || (coSure(e, f) && !/Privacy/.test(e.src))) {
      if (!f.names.includes(e.n)) f.names.push(e.n);
      (f.nameFrom = f.nameFrom || {})[e.n] = f.nameFrom[e.n] || e.src;
      if (e.role === 'owner' || e.role === 'maybe') addClue('doc', e.why + ' (' + e.src + ')', e.n, e.src);
    }
    { const prev = await DB.get('sites', site); if (prev && prev.fbInfo) { f.fbInfo = prev.fbInfo; f.fbCompany = prev.fbCompany; } }
    if (f.emails.length || f.phones.length) addClue('mail', 'Contact details', [...f.emails, ...f.phones].join(' · '), 'Links on the site');
    if (f.address) addClue('doc', 'Address', f.address, 'The site\'s own data');
    if (f.social.length) addClue('owner', 'Social accounts', f.social.join(' · '), 'Links on the site');
    // 2026-12-23: whose Google ad account is it? Its number is on the pages (f.ids) or in the site's ads.txt.
    // Only when the site answered at all.
    if (f.pages.length) f.adTxt = await fetchAdsTxt(home) || undefined;
    if (!f.adTxt) { const prev = await DB.get('sites', site); if (prev && prev.adTxt) f.adTxt = prev.adTxt; else delete f.adTxt; }
    if (typeof PP_ADS !== 'undefined') await PP_ADS.fill(f).catch(() => {});
    // Domain records (RDAP, the official replacement for WHOIS).
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch('https://rdap.org/domain/' + encodeURIComponent(baseOf(site)), { signal: ctl.signal, credentials: 'omit', headers: { Accept: 'application/rdap+json, application/json' } });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        const ev = a => ((j.events || []).find(e => e.eventAction === a) || {}).eventDate || '';
        f.created = ev('registration');
        const role = (ents, want2) => { for (const e of ents || []) { if ((e.roles || []).includes(want2)) return e; const i = role(e.entities, want2); if (i) return i; } return null; };
        const vc = e => { const v = e && e.vcardArray && e.vcardArray[1]; const o = {}; for (const x of v || []) { if ((x[0] === 'fn' || x[0] === 'org') && !o.name) o.name = String(x[3]); } return o; };
        const reg = role(j.entities, 'registrar'), own = role(j.entities, 'registrant');
        f.registrar = reg ? vc(reg).name || '' : '';
        const on = own ? vc(own).name || '' : '';
        f.domainHidden = !on || /privacy|redacted|proxy|protect|withheld|domains by proxy|whoisguard|not disclosed/i.test(on);
        if (on && !f.domainHidden) { f.registrant = on; if (!f.names.includes(on)) f.names.push(on); }
        const age = f.created ? ageDays(f.created) : null;
        addClue('globe', 'Domain', [f.created ? 'Registered ' + new Date(f.created).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + (age < 365 ? ' (' + Math.max(1, Math.round(age / 30)) + ' months ago)' : '') : '', f.registrar ? 'with ' + f.registrar : '', f.domainHidden ? 'Owner hidden by a privacy service.' : on ? 'Owner: ' + on : ''].filter(Boolean).join(' '), 'Domain records');
      }
    } catch (e) { /* no record */ }
    f.group = groupOf(site);
    { const prev = await DB.get('sites', site); const g = countryFromDoc(doc) || (lastPage && countryFromDoc(lastPage));
      if (g) { f.cc = g.country; f.ccHow = g.how; } else if (prev && prev.cc !== undefined) { f.cc = prev.cc; f.ccHow = prev.ccHow; } else f.cc = ''; }
    await DB.put('sites', f);
    return f;
  }
  // 2026-12-17 (entity finder pick 7): the site's own Facebook page, read by itself: its Page
  // transparency names the confirmed owner, an address, where the managers are and when it was made.
  // Opens in a quiet tab of your own browser (needs Facebook logged in), paced like other Facebook reads.
  async function readSiteFacebook(site, force) {
    if (typeof PP_SOCIAL === 'undefined' || !PP_SOCIAL.readProfile) return null;
    const f = await facts(site); if (!f) return null;
    const fb = (f.social || []).find(u => /facebook\.com\/(?!sharer|share|dialog|plugins|tr\b)/i.test(u));
    if (!fb) return null;
    if (!force && f.fbAt && Date.now() - Date.parse(f.fbAt) < (f.fbInfo && f.fbInfo.ok ? 90 : 7) * 864e5) return f.fbInfo || null;
    const acct = PP_SOCIAL.fromUrl(fb); if (!acct) return null;
    PP_SOCIAL.halt.on = false;
    const pages = await PP_SOCIAL.readProfile(acct);
    if (PP_SOCIAL.halt.on) return null;
    const pf = PP_SOCIAL.profileFacts(acct, pages) || {};
    const g = await facts(site) || f;
    g.fbAt = new Date().toISOString();
    g.fbInfo = { ok: !!pf.ok, url: fb, company: pf.company || '', address: pf.address || '', country: pf.country || '', created: pf.created || '', oldNames: pf.oldNames || [], at: g.fbAt };
    if (pf.company) { g.fbCompany = pf.company; if (!(g.names || []).includes(pf.company)) g.names = [...(g.names || []), pf.company]; (g.nameFrom = g.nameFrom || {})[pf.company] = 'Facebook Page transparency'; }
    await DB.put('sites', g);
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('job.sitefb.' + (pf.ok ? 'ok' : 'fail'));
    return g.fbInfo;
  }
  // Put sites that share an owner together. Only real signs count: a built-in media group, the
  // same company in the footer / privacy page / domain record, the same Analytics or ad ID, or
  // sub-sites of one domain.
  async function owners(sites) {
    const allFacts = new Map((await DB.all('sites')).map(f => [f.site, f]));
    const parent = new Map();
    const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
    const how = new Map();
    const note = (s, t) => { if (!how.has(s)) how.set(s, new Set()); how.get(s).add(t); };
    const keyOf = new Map();
    for (const s of sites) parent.set(s, s);
    const claim = (s, key, t) => { if (keyOf.has(key)) { join(s, keyOf.get(key)); note(s, t); note(keyOf.get(key), t); } else keyOf.set(key, s); };
    const NAMES = new Map();
    for (const s of sites) {
      const g = groupOf(s);
      if (g) { claim(s, 'g:' + g.name, g.how); NAMES.set('g:' + g.name, g.name); note(s, g.how); }
      const b = baseOf(s);
      if (b !== s) claim(s, 'b:' + b, 'Sub-sites of ' + b);
      else claim(s, 'b:' + b, 'Sub-sites of ' + b);
      const f = allFacts.get(s);
      if (!f) continue;
      for (const id of f.ids || []) claim(s, 'id:' + id.replace(/^ca-pub-|^pub-/, 'pub-'), /^G-|^UA-|^GTM-/.test(id) ? 'Same Google Analytics ID' : 'Same ad account');
      for (const n of f.names || []) { const k = 'n:' + n.toLowerCase().replace(/[,.]|\b(inc|llc|ltd|plc|corp|co|limited|company|gmbh|the)\b/g, '').replace(/\s+/g, ' ').trim(); if (k.length > 4 && !GENERIC_NAME.test(k.slice(2))) { claim(s, k, 'Same company named on their sites'); if (!NAMES.has(k)) NAMES.set(k, n); } }
    }
    const groups = new Map();
    for (const s of sites) { const r = find(s); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(s); }
    const out = [];
    for (const list of groups.values()) {
      const hows = new Set(); for (const s of list) for (const t of how.get(s) || []) hows.add(t);
      // A name: the built-in group, else the company named most often, else the main domain.
      let name = '', kind = '';
      for (const s of list) { const g = groupOf(s); if (g) { name = g.name; kind = 'Media group'; break; } }
      if (!name) {
        const count = new Map();
        for (const s of list) for (const n of (allFacts.get(s) || {}).names || []) count.set(n, (count.get(n) || 0) + 1);
        const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
        if (best && (list.length > 1 || hows.size)) { name = best[0]; kind = list.length > 1 ? 'Owns several sites' : 'Company'; }
      }
      const real = list.length > 1 || !!name;
      out.push({ key: list.slice().sort()[0], name: name || (list.length > 1 ? baseOf(list[0]) : ''), kind: kind || (list.length > 1 ? 'Sub-sites of one domain' : ''), sites: list, how: [...hows], real });
    }
    return out;
  }

  // What to show about a site's owner on a copy and in its evidence report.
  async function ownerFor(site) {
    const f = await facts(site);
    const g = groupOf(site);
    const clues = f ? f.clues || [] : [];
    const name = g ? g.name : f && f.names && f.names[0] || '';
    if (!name && !clues.length) return null;
    return { name, kind: g ? 'Media group' : '', how: g ? [g.how] : [], clues };
  }
  // The full place of a photo in Drive, as you'd type it in File Explorer (or Finder on a Mac:
  // the path keeps the / or \\ the typed top folder uses).
  async function pathOf(p) {
    if (!p || !p.rel) return '';
    const sep = (typeof PP_OS !== 'undefined' && PP_OS.mac) ? ' / ' : ' \\ ';
    if (p.extra) return '(folder you added for ' + p.client + ')' + sep + p.rel.split('/').slice(1).join(sep);
    const d = await drive(), lab = d.label || OS_PHOTOS();
    return typeof PP_OS !== 'undefined' ? PP_OS.join(lab, p.rel) : lab.replace(/[\\/]+$/, '') + '\\' + p.rel.replace(/\//g, '\\');
  }
  // Evidence reports made, for the Evidence library.
  // Big batch #15: who signed a report's timestamps (and the zip they are in).
  async function stampReport(id, stamps, zip) {
    if (!id) return;
    const list = (await api.storage.local.get('fcReports')).fcReports || [];
    for (let i = list.length - 1; i >= 0; i--) if (list[i].id === id) { list[i].stamps = stamps; list[i].stampZip = zip; list[i].stampAt = new Date().toISOString(); break; }
    await api.storage.local.set({ fcReports: list });
  }
  async function logReport(r) {
    const list = (await api.storage.local.get('fcReports')).fcReports || [];
    list.push({ ...r, at: new Date().toISOString() });
    // Second check-up (pick 3): every report is kept. The list used to stop at 2,000, so older
    // reports fell out of All evidence, the Weekly summary and a claim's "report made" step.
    await api.storage.local.set({ fcReports: list });
  }

  // ---------------------------------------------------------------- text copies in Documents\PageProof
  // found-copies.txt: one line per copy. pageproof-settings.json: everything you set.
  let copiesT = null, settingsT = null;
  // The Keep searching tab asks for this after every photo: there at most once a minute. After your own
  // answer (the other pages) it is written 5 seconds later, as before.
  let copiesAt = 0;
  const MINUTE_TAB = typeof location !== 'undefined' && /\/runner\.html$/.test(location.pathname);
  function backupCopiesSoon() { clearTimeout(copiesT); copiesT = setTimeout(() => { copiesAt = Date.now(); writeCopies(); }, Math.max(5000, MINUTE_TAB ? copiesAt + 60000 - Date.now() : 0)); }
  async function writeCopies() {
    try {
      const all = await allCopies();
      writeSiteIndex(all).catch(() => {});
      if ((await RS_DOCS.state()) !== 'granted') return;
      // A Drive photo's id is its path. Only photos searched from the computer need looking up.
      const up = [...new Set(all.map(c => c.photo).filter(id => !String(id).startsWith('d:')))];
      const upNames = new Map((await DB.getMany('photos', up)).map((p, i) => [up[i], p && p.name]));
      const nameOf = c => (String(c.photo).startsWith('d:') ? String(c.photo).slice(2).replace(/^\+/, '') : upNames.get(c.photo) || c.photoName || c.photo);
      const lines = all.map(c => [c.status, c.online, c.client || '', nameOf(c), c.url, c.pct == null ? '' : c.pct, (c.firstSeen || '').slice(0, 10), (c.lastSeen || '').slice(0, 10), c.photo, /^https?:/i.test(c.img || '') ? c.img : ''].map(v => String(v).replace(/[\t\r\n]+/g, ' ')).join('\t'));
      if (!(await keepOlder('found-copies.txt', lines.length, t => t.split('\n').filter(l => l && !l.startsWith('#')).length, 50))) return;
      await RS_DOCS.writeText('found-copies.txt', '# PageProof copies found, one per line (tab separated):\n# status\tonline\tclient\tphoto\tpage\tlines up %\tfirst seen\tlast seen\tphoto id\ttheir picture\n' + lines.join('\n') + '\n');
    } catch (e) { /* folder not set up */ }
  }
  // Bring copies back from found-copies.txt after a reinstall.
  async function restoreCopies() {
    if ((await DB.count('copies')) > 0) return 0;
    const t = await RS_DOCS.readText('found-copies.txt');
    if (!t) return 0;
    const acctKept = await meta.get('acctKept');
    const out = [];
    for (const line of t.split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const [status, online, client, photoName, url, pct, first, last, photo, img] = line.split('\t');
      if (!/^https?:\/\//.test(url || '') || !photo) continue;
      const key = RS_UTIL.key(url);
      out.push({ id: photo + '|' + key, photo, client, url, key, site: RS_SITE.of(url), title: '', thumb: '', img: /^https?:\/\//.test(img || '') ? img : '', engines: [], pct: pct === '' ? null : +pct, match: 'same', firstSeen: first, lastSeen: last, times: 1, status: status || 'new', online: online || 'up', restored: true, photoName });
      const r = out[out.length - 1]; r.country = countryOf(r.site); r.use = useOf(r);
      // 4.9: the account comes back from the link, or from the accounts you typed or found in your browser.
      const kept = (acctKept || {})[key];
      const a = kept ? { ...kept, sure: 'sure' } : (r.use === 'social' && typeof PP_SOCIAL !== 'undefined' ? PP_SOCIAL.fromUrl(url) : null);
      if (a) r.acct = kept ? a : { ...a, from: 'link', sure: 'sure' };
    }
    await DB.putMany('copies', out);
    siteIndexSoon();
    return out.length;
  }
  // flags = true when a photo's flag (or "not a double") changed: only then is every photo read
  // again for the backup. Otherwise the list of flagged photos from last time is reused.
  let flagsDirty = false;
  function backupSoon(flags) { if (flags) flagsDirty = true; clearTimeout(settingsT); settingsT = setTimeout(writeSettings, 3000); }
  const MARKED = p => p.flag || p.notDouble || p.stopped || p.likelyHand || p.restHand || p.leadHand;
  async function flagList() {
    let list = flagsDirty ? null : await meta.get('flagsBackup');
    if (!Array.isArray(list)) {
      flagsDirty = false;
      list = (await DB.allThat('photos', MARKED)).map(p => [p.id, p.flag || '', p.notDouble ? 1 : 0, p.stopped ? 1 : 0, p.likelyHand ? 'l' : p.restHand ? 'r' : p.leadHand ? 'd' : '']);
      await meta.set('flagsBackup', list);
    }
    return list;
  }
  // 4.39 (pick): which photos were searched, and when, so a restore or a new computer
  // carries on instead of searching every photo again. [id, last searched, searches, empty
  // searches, first searched]. Rebuilt at most every 6 hours (it reads every photo).
  async function histList() {
    const c = await meta.get('histBackup');
    if (c && Array.isArray(c.list) && Date.now() - c.at < 6 * 3600000) return c.list;
    const line = p => [p.id, p.lastSearched, p.searches || 0, p.empty || 0, p.firstAt || ''], had = p => p.lastSearched && !p.unreadable;
    const list = (await DB.allThat('photos', had)).map(line);
    // Photos of removed clients, packed away: their history is in the backup too.
    for (const k of await awayKeys('')) { for (const p of (await meta.get(k)) || []) if (had(p)) list.push(line(p)); await breath(); }
    await meta.set('histBackup', { at: Date.now(), list });
    return list;
  }
  // Video search: the clients you typed in, and every page you answered (pp-video.js).
  async function videoSnap() {
    const list = ((await meta.get('vidCfg')) || {}).clients || [], ans = {}, np = Object.values((await meta.get('creditAns')) || {});
    if (!list.length && !np.length) return null;
    for (const c of list) ans[c.id] = Object.values(((await meta.get('vidRes:' + c.id)) || {}).items || {}).filter(x => x.st !== 'new').map(x => ({ k: x.k, url: x.url, site: x.site, title: x.title, kind: x.kind, net: x.net || '', who: x.who || '', post: x.post || '', ...(x.fp ? { fp: x.fp } : {}), ...(x.via ? { via: x.via } : {}), ...(x.rep ? { rep: x.rep } : {}), ...(x.lp ? { lp: x.lp, lw: x.lw } : {}), st: x.st, at: x.at, ansAt: x.ansAt || 0 }));
    return { clients: list.map(({ pend, lastRun, ...c }) => c), ans, ...(np.length ? { np } : {}) };
  }
  async function videoBack(v) {
    const s = (x, n = 200) => String(x == null ? '' : x).slice(0, n), web = u => /^https?:\/\//.test(u || '') ? s(u, 2000) : '', strs = (l, n) => (Array.isArray(l) ? l : []).filter(x => typeof x === 'string').map(x => s(x, 80)).slice(0, n);
    const out = [];
    for (const c of Array.isArray(v.clients) ? v.clients : []) {
      if (!c || typeof c.id !== 'string' || !/^v[a-z0-9]{4,24}$/.test(c.id) || typeof c.name !== 'string') continue;
      const acc = {}; for (const n of ['ig', 'tt', 'fb', 'yt', 'x']) acc[n] = ((c.acc || {})[n] || []).filter(a => a && typeof a.h === 'string').map(a => ({ h: s(a.h, 60), url: web(a.url) })).slice(0, 30);
      out.push({ id: c.id, name: s(c.name, 80), names: strs(c.names, 20), acc, not: strs(c.not, 30), ok: strs(c.ok, 200), off: strs(c.off, 8), notAcc: strs(c.notAcc, 200), every: ['week', 'three'].includes(c.every) ? c.every : 'off', ...(c.shelf === 'off' ? { shelf: 'off' } : {}), everyAt: +c.everyAt || 0, added: +c.added || Date.now(), last: +c.last || 0 });
      const items = {}; for (const x of (v.ans || {})[c.id] || []) if (x && typeof x.k === 'string' && web(x.url) && ['stolen', 'licensed', 'removed'].includes(x.st)) items[s(x.k, 2000)] = { k: s(x.k, 2000), url: web(x.url), site: s(x.site), title: s(x.title), kind: ['embed', 'same', 'own', 'credit', 'maybe', 'name', 'unread'].includes(x.kind) ? x.kind : 'name', net: s(x.net, 4), who: s(x.who), ...Object.fromEntries(['post', 'fp', 'lp', 'via'].filter(q => web(x[q])).map(q => [q, web(x[q])])), ...(x.lw ? { lw: s(x.lw, 60) } : {}), ...(+x.rep ? { rep: +x.rep } : {}), st: x.st, at: +x.at || 0, ansAt: +x.ansAt || 0 };
      const had = (await meta.get('vidRes:' + c.id)) || { items: {}, seen: {}, runs: [] };
      await meta.set('vidRes:' + c.id, { ...had, items: { ...had.items, ...items } });
    }
    const np = {}; for (const x of Array.isArray(v.np) ? v.np : []) if (x && typeof x.k === 'string' && web(x.url) && typeof x.client === 'string' && ['new', 'stolen', 'licensed', 'removed'].includes(x.st)) np[s(x.client, 120) + '\n' + s(x.k, 2000)] = { k: s(x.k, 2000), client: s(x.client, 120), url: web(x.url), site: s(x.site), title: s(x.title), words: s(x.words), st: x.st, at: +x.at || 0, ansAt: +x.ansAt || 0, ...(web(x.fp) ? { fp: web(x.fp) } : {}) };
    if (Object.keys(np).length) await meta.set('creditAns', { ...((await meta.get('creditAns')) || {}), ...np });
    const now = ((await meta.get('vidCfg')) || {}).clients || [];
    await meta.set('vidCfg', { clients: [...out, ...now.filter(c => !out.some(x => x.id === c.id))] });
  }
  async function settingsSnapshot() {
    const st = await api.storage.local.get(['lastCase', 'ppTheme', 'rsSettings', 'fcKeep', 'fcDrive', 'fcShownCountries', 'fcPursueSites', 'ppShowGov', 'ppShowPerson', 'ppHw', 'ppSocialSites']);
    const clients = await DB.all('clients');
    const flags = await flagList();
    const regs = Object.fromEntries(Object.entries((await meta.get('regs')) || {}).filter(([, v]) => v.manual || v.dateManual));
    return { app: 'PageProof', version: api.runtime.getManifest().version, saved: new Date().toISOString(), name: (st.lastCase || {}).collector || '', theme: st.ppTheme || 'light',
      search: st.rsSettings || null, keep: st.fcKeep || null, drive: st.fcDrive || null, shownCountries: Array.isArray(st.fcShownCountries) ? st.fcShownCountries : SHOWN_START, pursueSites: Array.isArray(st.fcPursueSites) ? st.fcPursueSites : [], showGov: !!st.ppShowGov, showPerson: !!st.ppShowPerson, hardware: st.ppHw ? { ...st.ppHw, threads: (globalThis.navigator || {}).hardwareConcurrency || 0 } : null,
      clients: clients.map(c => ({ name: c.name, searching: c.searching, priority: !!c.priority, licensed: c.licensed || [], licensedAcc: c.licensedAcc || [], ...(c.removed ? { removed: c.removed } : {}) })), flags, regs, picked: await picked(), unpicked: await unpicked(), forced: await forced(), hist: await histList(), alias: (await meta.get('photoAlias')) || {},
      socialSites: st.ppSocialSites || {}, accounts: (await meta.get('acctKept')) || {}, acctLinks: (await meta.get('acctLinks')) || [], acctType: (await meta.get('acctType')) || {},
      // New tools (picks): the company cards, credit search wordings and the watch list you set.
      entities: (await meta.get('entities')) || {}, claims: (await meta.get('claims')) || {}, creditCfg: (await meta.get('creditCfg')) || null, video: await videoSnap(),
      watch: Object.values(((await meta.get('watch')) || {}).items || {}).filter(i => i.by === 'hand' || i.off).map(i => ({ key: i.key, kind: i.kind, base: i.base || '', url: i.url || '', label: i.label || '', plat: i.plat || '', by: i.by, off: !!i.off })),
      watchStolenList: ((await meta.get('watch')) || {}).list === true, fewer: (await meta.get('fewer')) || null };
  }
  // (2026-12-23) "Saved" is only noted when the file was really written: Health said the backup was
  // fine while the folder was not allowed or did not answer.
  async function writeSettings() {
    try {
      const j = await settingsSnapshot();
      if (!(await keepOlder('pageproof-settings.json', j.clients.length, t => (JSON.parse(t).clients || []).length, 1))) return;
      if (await RS_DOCS.writeText('pageproof-settings.json', JSON.stringify(j, null, 1))) await api.storage.local.set({ ppBackupAt: new Date().toISOString() });
    } catch (e) { /* folder not set up */ }
  }
  // Stability (2026-12-23): after a reinstall or a wiped browser, PageProof starts empty while the
  // backup in Documents still holds everything. The first small save wrote over it, before anyone had
  // brought it back. Now, when a file holds far more than what is about to be written (and this
  // browser did not write it itself), it is first kept as "... before <day>". False = not safe to write now.
  async function keepOlder(name, n, count, least) {
    const key = 'ppWrote:' + name, was = (await api.storage.local.get(key))[key];
    if (was == null || n < was / 2) {
      const t = await RS_DOCS.readText(name);
      if (t === undefined) return false;             // can't look just now: the next save tries again
      let old = 0; try { old = t ? count(t) : 0; } catch (e) { old = 0; }
      if (old >= least && n < old / 2) {
        const dot = name.lastIndexOf('.');
        if (!(await RS_DOCS.writeText(name.slice(0, dot) + ' before ' + RS_UTIL.today() + name.slice(dot), t))) return false;
      }
    }
    if (was !== n) await api.storage.local.set({ [key]: n });
    return true;
  }
  async function readBackup() {
    try { const t = await RS_DOCS.readText('pageproof-settings.json'); const j = t && JSON.parse(t); return j && j.app === 'PageProof' ? j : null; } catch (e) { return null; }
  }
  async function restore(j) {
    const str = v => (typeof v === 'string' ? v.slice(0, 200) : '');
    const set = {};
    if (j.name) { const lc = (await api.storage.local.get('lastCase')).lastCase || {}; set.lastCase = { ...lc, collector: str(j.name) }; }
    if (j.theme === 'dark' || j.theme === 'light') set.ppTheme = j.theme;
    if (j.search && typeof j.search === 'object') {
      const e = j.search.engines && typeof j.search.engines === 'object' ? j.search.engines : {};
      set.rsSettings = { engines: { google: e.google !== false, yandex: e.yandex !== false, bing: e.bing !== false }, speed: ['careful', 'normal', 'quick'].includes(j.search.speed) ? j.search.speed : 'normal' };
    }
    if (j.keep && typeof j.keep === 'object') {
      const k = j.keep, hr = v => (Number.isInteger(v) && v >= 0 && v <= 23 ? v : null);
      set.fcKeep = { ...KEEP_DEFAULT, on: false, pace: PACE[k.pace] ? k.pace : KEEP_DEFAULT.pace, hours: k.hours === 'all' ? 'all' : 'work', from: hr(k.from) ?? KEEP_DEFAULT.from, to: hr(k.to) ?? KEEP_DEFAULT.to,
        weekdays: k.weekdays !== false, fiftyTime: /^\d\d:\d\d$/.test(k.fiftyTime || '') ? k.fiftyTime : KEEP_DEFAULT.fiftyTime, fiftyAuto: k.fiftyAuto === true, perDay: [10, 25, 50, 75, 100].includes(k.perDay) ? k.perDay : 50,
        firstShare: [2, 3, 4].includes(k.firstShare) ? k.firstShare : 3, fiftyWhich: k.fiftyWhich === 'first' ? 'first' : 'next', ...Object.fromEntries(['quietPages', 'crop', 'their'].filter(x => k[x] === false).map(x => [x, false])), ...(k.yearMix === 'newest' ? { yearMix: 'newest' } : {}), goal: /^\d{4}-\d{2}-\d{2}$/.test(k.goal || '') ? k.goal : '' };
    }
    if (j.drive && typeof j.drive === 'object') set.fcDrive = { label: str(j.drive.label) || OS_PHOTOS(), done: false };
    if (Array.isArray(j.shownCountries)) set.fcShownCountries = j.shownCountries.map(str).filter(Boolean);
    if (Array.isArray(j.pursueSites)) set.fcPursueSites = [...new Set(j.pursueSites.map(str).map(pursueKey).filter(Boolean))];
    if (typeof j.showGov === 'boolean') set.ppShowGov = j.showGov;
    if (typeof j.showPerson === 'boolean') set.ppShowPerson = j.showPerson;
    if (j.socialSites && typeof j.socialSites === 'object') set.ppSocialSites = Object.fromEntries(Object.entries(j.socialSites).filter(([k, v]) => typeof k === 'string' && (v === 'social' || v === 'web')).map(([k, v]) => [k.slice(0, 200), v]));
    // A speed level picked by hand belongs to the computer it was picked on (2026-11-30: team
    // PCs differ a lot). Settings brought over from another computer, or from a backup made before
    // this note, keep "Let PageProof decide", so each PC still sizes itself.
    if (j.hardware && typeof j.hardware === 'object') {
      const same = j.hardware.threads && j.hardware.threads === ((globalThis.navigator || {}).hardwareConcurrency || -1);
      set.ppHw = { choice: same && ['auto', 'Light', 'Normal', 'Strong'].includes(j.hardware.choice) ? j.hardware.choice : 'auto' };
    }
    await api.storage.local.set(set);
    if (Array.isArray(j.clients)) await DB.putMany('clients', j.clients.filter(c => c && typeof c.name === 'string').map(c => ({ name: tidyClient(c.name), searching: c.searching === true ? true : c.searching === false ? false : null, priority: !!c.priority, licensed: Array.isArray(c.licensed) ? c.licensed.map(str) : [], licensedAcc: Array.isArray(c.licensedAcc) ? c.licensedAcc.map(str) : [], photos: 0,
      ...(c.removed && typeof c.removed === 'object' ? { removed: { at: str(c.removed.at), picks: Array.isArray(c.removed.picks) ? c.removed.picks.filter(x => typeof x === 'string').map(x => x.slice(0, 2000)) : [], searching: c.removed.searching === true ? true : c.removed.searching === false ? false : null, priority: !!c.removed.priority, pack: !!(Array.isArray(c.removed.picks) && c.removed.picks.length) } } : {}) })));
    if (j.accounts && typeof j.accounts === 'object') { const a = {}; for (const [k, v] of Object.entries(j.accounts)) if (v && typeof v.key === 'string') a[str(k)] = { key: str(v.key), handle: str(v.handle), url: /^https?:\/\//.test(v.url || '') ? str(v.url) : '', plat: str(v.plat), from: v.from === 'browser' ? 'browser' : 'you' }; await meta.set('acctKept', a); }
    if (j.acctType && typeof j.acctType === 'object') { const TY = ['Business', 'Creator', 'Organisation', 'Government', 'News or media', 'Fan page', 'Group', 'Person']; await meta.set('acctType', Object.fromEntries(Object.entries(j.acctType).filter(([k, v]) => typeof k === 'string' && TY.includes(v)).map(([k, v]) => [str(k), v]))); }
    // 4.63: claim steps (sent to legal, closed, checked, skipped) per copy.
    if (j.claims && typeof j.claims === 'object') { const C = {}; for (const [k, v] of Object.entries(j.claims)) if (v && typeof v === 'object') C[str(k)] = Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string').map(([f, x]) => [str(f), str(x)])); await meta.set('claims', C); }
    if (j.entities && typeof j.entities === 'object') { const E = {}; for (const [k, v] of Object.entries(j.entities)) if (v && typeof v === 'object') E[str(k)] = Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string').map(([f, x]) => [str(f), str(x)])); await meta.set('entities', E); }
    if (j.creditCfg && typeof j.creditCfg === 'object') { const cl = {}; for (const [k, v] of Object.entries(j.creditCfg.clients || {})) if (v && typeof v === 'object') cl[str(k)] = { on: v.on !== false, words: Array.isArray(v.words) ? v.words.filter(w => typeof w === 'string').map(str).slice(0, 8) : [] }; await meta.set('creditCfg', { on: j.creditCfg.on !== false, every: Number.isInteger(j.creditCfg.every) && j.creditCfg.every >= 5 ? j.creditCfg.every : 15, clients: cl, weekly: j.creditCfg.weekly === true, usual: Array.isArray(j.creditCfg.usual) ? j.creditCfg.usual.filter(w => typeof w === 'string').map(str).slice(0, 8) : [] }); }
    if (j.video && typeof j.video === 'object') await videoBack(j.video);
    if (Array.isArray(j.watch)) { const items = {}; for (const i of j.watch) if (i && typeof i.key === 'string' && /^[as]:/.test(i.key)) items[str(i.key)] = { key: str(i.key), kind: i.kind === 'acct' ? 'acct' : 'site', base: str(i.base), url: /^https?:\/\//.test(i.url || '') ? str(i.url) : '', label: str(i.label), plat: str(i.plat), by: i.by === 'hand' ? 'hand' : 'auto', off: !!i.off }; await meta.set('watch', { items, ...(j.watchStolenList === true ? { list: true } : {}) }); }
    // Search fewer photos: who it is on for, and which waiting copies you called worth it.
    if (j.fewer && typeof j.fewer === 'object') {
      const on = {}, worth = {};
      for (const [k, v] of Object.entries(j.fewer.on || {})) if (v && FEW.ks.includes(+v.k)) on[str(k)] = { k: +v.k, at: /^\d{4}-\d\d-\d\dT/.test(v.at || '') ? str(v.at) : new Date().toISOString() };
      for (const [k, v] of Object.entries(j.fewer.worth || {})) if (v === 1 || v === 0) worth[k.slice(0, 2000)] = v;
      await meta.set('fewer', { k: FEW.ks.includes(+j.fewer.k) ? +j.fewer.k : 5, on, worth }); queueDirty();
    }
    if (Array.isArray(j.acctLinks)) await meta.set('acctLinks', j.acctLinks.filter(Array.isArray).map(g => g.filter(k => typeof k === 'string').map(str)).filter(g => g.length > 1));
    if (Array.isArray(j.forced)) await meta.set('forced', j.forced.filter(r => typeof r === 'string' && r && !r.split('/').includes('..')).map(r => r.slice(0, 1000)));
    if (Array.isArray(j.unpicked)) await meta.set('unpicked', j.unpicked.filter(r => typeof r === 'string' && r && !r.split('/').includes('..')).map(r => r.slice(0, 1000)));
    if (Array.isArray(j.picked)) await meta.set('picked', j.picked.filter(r => typeof r === 'string' && r && !r.split('/').includes('..')).map(r => r.slice(0, 1000)));
    if (Array.isArray(j.flags)) await meta.set('pendingFlags', j.flags.filter(f => Array.isArray(f) && typeof f[0] === 'string').map(f => [f[0].slice(0, 2000), ['hi', 'pop'].includes(f[1]) ? f[1] : '', f[2] ? 1 : 0, f[3] ? 1 : 0]));
    if (Array.isArray(j.hist)) {
      const iso = v => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? v.slice(0, 30) : '');
      const n = v => (Number.isFinite(v) && v >= 0 ? Math.min(v, 1e6) : 0);
      await meta.set('pendingHist', j.hist.filter(h => Array.isArray(h) && typeof h[0] === 'string' && iso(h[1])).map(h => [h[0].slice(0, 2000), iso(h[1]), n(h[2]), n(h[3]), iso(h[4])]));
    }
    if (j.alias && typeof j.alias === 'object') { const a = (await meta.get('photoAlias')) || {}; for (const [k, v] of Object.entries(j.alias)) if (typeof k === 'string' && typeof v === 'string') a[k.slice(0, 2000)] = v.slice(0, 2000); await meta.set('photoAlias', a); }
    if (j.regs && typeof j.regs === 'object') { const regs = (await meta.get('regs')) || {}; for (const [k, v] of Object.entries(j.regs)) if (v && typeof v === 'object') regs[str(k)] = !v.manual ? { ...(regs[str(k)] || {}), ...(v.date ? { date: str(v.date), dateFrom: 'Typed in by you', dateManual: true } : {}) } : { va: str(v.va), app: str(v.app), ...(v.date ? { date: str(v.date) } : {}), ...(v.dateManual ? { dateFrom: 'Typed in by you', dateManual: true } : {}), from: 'Typed in by you for this folder', manual: true }; await meta.set('regs', regs); }
    await restoreCopies();
    await applyPendingFlags().catch(() => {});
  }
  // Flags restored from a backup are put back on the photos once the folders are read again.
  async function applyPendingFlags() {
    const alias = (await meta.get('photoAlias')) || {};
    const list = await meta.get('pendingFlags');
    if (list && list.length) {
      const left = [];
      for (const [id, flag, nd, st, bg] of list) { const p = await DB.get('photos', alias[id] || id); if (p) { p.flag = flag; if (nd) p.notDouble = true; if (st && !p.stopped) p.stopped = new Date().toISOString(); if (bg === 'l') p.likelyHand = 1; else if (bg === 'r') p.restHand = 1; else if (bg === 'd') p.leadHand = 1; await DB.put('photos', p); } else left.push([id, flag, nd, st, bg]); }
      await meta.set('pendingFlags', left);
      if (left.length !== list.length) backupSoon(true);
    }
    // 4.39: search history from a backup. The newer of the two dates wins, so a photo searched
    // here since the backup keeps its own date.
    const hist = await meta.get('pendingHist');
    if (hist && hist.length) {
      const left = [], put = [];
      const recs = await DB.getMany('photos', hist.map(h => alias[h[0]] || h[0]));
      hist.forEach((h, i) => {
        const p = recs[i];
        if (!p) { left.push(h); return; }
        if ((h[1] || '') > (p.lastSearched || '')) { p.lastSearched = h[1]; p.empty = h[3]; }
        p.searches = Math.max(p.searches || 0, h[2] || 0);
        if (h[4] && (!p.firstAt || h[4] < p.firstAt)) p.firstAt = h[4];
        put.push(p);
      });
      await DB.putMany('photos', put);
      await meta.set('pendingHist', left);
      if (put.length) { queueDirty(); COVER = null; COVER_DIRTY = true; }
    }
  }

  return { backupSoon, missingAgain, stillTicked, newWork, newWorkFirst, newWorkRead, doorUse, doorState, doorAllow, pickDoor, dropDoor, goneLook, whereIs, packAll, dirsOf, moveDirs, removeClients, putBackClients, skippedShown, starPicks, starChange, TRY_KINDS, tryKinds, tryShares, tryBroken, searchWords, theirNext, theirStarted, theirDone, yearOfP, FEW, fewer, setFewer, setFewerPart, sureCopy, fewKey, fewOpen, subjectOf, pickFirst, fewCheck, fewCounts, fewShoot, stolenKeys, gHeld, paceUp, sortShoot, pickLeads, groupSets, pickLead, keepOnOf, likePct, TUNE, SET_MODES, exifTime, previewRead, previewCanvas, bigWords, ALIKE, hamming, fileInfo, previewQuality, resting, likelyOf, sortShoots, setBig, wakeShoot, setBigMode, shootName, BIG_WORDS_LIKELY, BIG_WORDS_REST, INFO_V, CAMERA_NAME, stampReport, SELL_KINDS, sellsAdd, sellsRemove, lookOfBitmap, exifPreview, previewLook, plainLook, libTodo, libStep, libFullStep, libFullTodo, LIB_FULL_DAY, libLooks, libMatch, LIB_CLOSE, shootKey, shootFirst, SHOOT_LOOK, pauseEnd, pauseFor, resume, pauseMore, pauseCheck, pauseWords, PAUSE_CHOICES, skipForNow, laterIds, skipTakeOff, skipPutBack, rawOnce, claimed, claimReset, SET_ASIDE, DB, meta, touch, pics, dropDotMatches, dropLibGuesses, foldFrames, foldFramesOnce, rumbleToSocial, checkerRemove, pageKey, mergeSamePages, cleanAddresses, cleanLink, markCaptured, kept, pages, keepOriginal, keepSoon, pruneKept, thumbOf, setThumb, movePics, skipped, retrySkipped, readPhoto, camDate, SKIP_LABEL, SKIP_WHY, engines, engineResults, engineWarnings, FAIL_WARN, brokenEngines, retryEngine, restWords, textResting, restText, textRestWords, owedCounts, owedWaiting, owedNext, oweFail, oweUpdate, ENGINE_NAME, perf, timed, countNew, popNums, siteFinds, driveStateSoft, driveWhyHere: () => whyHere, allowLog, keep, setKeep, inHours, quietOK, PACE, drive, setDrive, driveState, allowDrive, pickRoot, keepsPicks, pickExtra, rootHandle, extraHandles, fileFor, tidyClient,
    storedLike,
    regIn, regDateIn, regDateMaybe, withoutRegDate, regsAlong, regFor, setReg, setRegDate, scan, quickClients, clientFolders, joinYearClients, mergeClient, idOnly, YEAR_ONLY, dirAt, subfolders, folderInfo, picked, unpicked, forced, setPicked, pickInside, SCAN, applyPendingFlags, missingPicks, unreadFolders, movedNote, followMoves, dropConfirm, dropHeldList, goalPlan, workMinutes, exifDate, heatShoot, coolShoot, burstSibling, wakeBurst, lookHash, findDoubles, notCopies, lookOfPixels, findDoublesHere, doublesStep, doublesOf, doublesQuick, doublesAll, doublesWarm, doublesDrop, plan, next, nextHere, sortShootsNow, coverRead, libTodoRead, libFullRead, libLooksMake, heavyRests, heavyLive: () => !!HEAVY, buildQueue, queueDirty, resetQueue, queueMade: () => QUEUE_AT, coverage, coverageSoft, allCopiesSoft,
    coverOut, POSTCHK_V, photoForPic, ingest, rescue, searchedNothing, copiesOf, allCopies, answer, licenseSite, approveSite, approveAccount, acctApproved, setAcct, hiddenCopy, hiddenKey, hiddenPrime, hiddenReady, spamReady, breather, breath, heavy, freezeWatch, newShown, setClientOf, setFlag, setStopped, setClients, logWeek, week, weekKey, firstNotes, searchedOnce, dayLog, speed, ladder, LADDER, FLADDER, cropTurn, alikeFrames, mixYears, mixLine, mixGood, yearRates, goodYears, pauseSay, useState, AWAY_SEC,
    isPool, shownCountries, setShownCountries, SHOWN_START, pursueSites, setPursueSites, pursueKey, canPursue, countryHides, ownerFor, pathOf, logReport, USE, useOf, embedFrom, picHost, ownHosting, riskOf, riskShort, spamMarks, goneLoad, checkGone, GONE_WHY, PAGE_GONE_WHY, ADULT_WHY, WALL_WHY, LIST_ADULT_WHY, LIST_GAMBLE_WHY, X_SUSP_WHY, X_DEL_WHY, randomLabel, countryOf, COUNTRY, countryFromDoc, siteCountry, fillCountries, baseOf, groupOf, facts, lookup, owners, entsIn, siteCompany, siteAdName, readAdsTxt, coSure, cleanFacts, fixSiteNames, readSiteFacebook, ENT_V,
    countDrive, otherKind, backupCopiesSoon, writeSettings, writeCopies, readBackup, restore, restoreCopies, settingsSnapshot, monthsOld, newness, yearOf, quarterOf, dayOf };
})();
