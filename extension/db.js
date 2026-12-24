// One of the browser's built-in databases (IndexedDB), opened once and kept open.
// Stability (2026-12-23): the browser can drop an open database by itself (the disk was full for a
// moment, the computer slept, the browser tidied up). The dropped connection was kept, so every
// read and save after it failed until that tab was reloaded, and one failed opening was never tried
// again. Now a dropped or failed connection is forgotten and the next read opens a new one.
const PP_IDB = (name, version, upgrade) => {
  let p = null;
  const me = {
    open() {
      if (p) return p;
      const mine = p = new Promise((resolve, reject) => {
        const drop = () => { if (p === mine) p = null; };
        const req = indexedDB.open(name, version);
        req.onupgradeneeded = () => upgrade(req.result);
        req.onsuccess = () => {
          const db = req.result;
          db.onclose = drop;
          db.onversionchange = () => { drop(); db.close(); };
          resolve(db);
        };
        req.onerror = () => { drop(); reject(req.error); };
      });
      return mine;
    },
    // One read or save. fn gets the open database. If the connection turns out to be gone, nothing
    // was read or saved yet, so it is simply done once more with a new connection.
    async use(fn) {
      const c = me.open();
      try { return await fn(await c); } catch (e) {
        if (!e || e.name !== 'InvalidStateError') throw e;
        if (p === c) p = null;
        return fn(await me.open());
      }
    },
  };
  return me;
};
// What PageProof is doing right now, in a few words (2026-12-24): when a page freezes, the support
// details can then name the step behind it. The browser doesn't tell an extension which code ran.
// Only names written in the code go in here, never a client, a photo or a site.
const PP_STEP = (() => {
  const L = [];
  const step = name => { L.push([performance.now(), name]); if (L.length > 600) L.splice(0, 300); };
  // The steps between two moments, longest first: [[name, ms]...]. Time before the first step of that
  // stretch belongs to the step before it, unless that was over 50 ms earlier: then its neighbours are named.
  step.during = (from, to) => {
    const m = new Map(), add = (n, ms) => { if (ms > 0) m.set(n, (m.get(n) || 0) + ms); };
    let at = from, name = '', last = '', ago = 0;
    for (const [t, n] of L) {
      if (t > to) break;
      if (t <= from) { last = n; name = from - t <= 50 ? n : ''; ago = from - t; continue; }
      add(name || 'just before "' + n + '"', t - at); at = t; name = n;
    }
    // Nothing said what was running: the last thing that did, and how long before (2026-12-24).
    add(name || (last ? 'after "' + last + '" (' + (ago < 1000 ? Math.round(ago) + ' ms' : Math.round(ago / 1000) + ' s') + ' before)' : 'the tab starting'), to - at);
    return [...m].map(([n, ms]) => [n, Math.round(ms)]).sort((a, b) => b[1] - a[1]);
  };
  return step;
})();
globalThis.ppSteps = PP_STEP;
PP_STEP('loading PageProof\u2019s files');
// Where the time went while a page opened (2026-12-24, All copies took 4 seconds and nothing said on
// what): lap('reading x') gives the time since the lap before it to 'reading x'. Only the page being
// opened counts; the slowest opens are written in the support details (ppShown in app.js).
const PP_LAPS = {
  m: null, at: 0,
  start() { this.m = new Map(); this.at = performance.now(); },
  lap(name) { if (!this.m) return; const t = performance.now(); this.m.set(name, (this.m.get(name) || 0) + t - this.at); this.at = t; },
  end(name) { this.lap(name); const m = this.m; this.m = null; return m ? [...m].map(([n, ms]) => [n, Math.round(ms)]).filter(x => x[1] >= 20).sort((a, b) => b[1] - a[1]).slice(0, 8) : []; },
};
// What a save that the browser stopped is reported as. (A full disk stops a save WITHOUT an error
// event: code that only listened for errors waited forever.)
PP_IDB.stopped = t => t.error || new Error('The browser could not save (is the disk full?)');

// Changes the evidence log, one change at a time (2026-12-23): two pages saving in the same moment (a
// row of captures, or a pack saved while a capture finishes) could lose one line of it.
const PP_LOG = fn => {
  const S = (globalThis.browser || globalThis.chrome).storage.local;
  const go = async () => { const { log = [] } = await S.get('log'); const out = fn(log) || log; await S.set({ log: out }); };
  return globalThis.navigator && navigator.locks ? navigator.locks.request('pp-log', go) : go();
};

// Small helper for saving captures in the browser's built-in database (IndexedDB).
// Used by both the background script and the viewer page.
const PP_DB = {
  _db: PP_IDB('pageproof', 1, db => db.createObjectStore('captures', { keyPath: 'id' })),
  open: () => PP_DB._db.open(),
  run(mode, fn) {
    return PP_DB._db.use(db => new Promise((resolve, reject) => {
      const tx = db.transaction('captures', mode);
      const req = fn(tx.objectStore('captures'));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = tx.onabort = () => reject(PP_IDB.stopped(tx));
    }));
  },
  put(rec) { return PP_DB.run('readwrite', s => s.put(rec)); },
  get(id) { return PP_DB.run('readonly', s => s.get(id)); },
  keys() { return PP_DB.run('readonly', s => s.getAllKeys()); },
  del(id) { return PP_DB.run('readwrite', s => s.delete(id)); },
  // 4.14: a small picture of the top of a capture, for the Evidence library cards. Kept as
  // 'thumb-<capture id>' (about 15 KB), so it stays after the capture itself is cleared.
  async makeThumb(rec) {
    const t = rec && rec.main && rec.main.tiles && rec.main.tiles[0];
    if (!t) return null;
    const bmp = await createImageBitmap(await (await fetch(t.src)).blob());
    const w = 360, h = Math.round(w * Math.min(0.75, bmp.height / bmp.width));
    const c = new OffscreenCanvas(w, h);
    c.getContext('2d').drawImage(bmp, 0, 0, bmp.width, Math.round(bmp.width * h / w), 0, 0, w, h);
    const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.72 });
    const src = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    const out = { id: 'thumb-' + rec.id, src, at: Date.now() };
    await PP_DB.put(out);
    return out;
  }
};
