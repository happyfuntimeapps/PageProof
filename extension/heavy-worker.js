// The big library jobs (2026-12-23, Ben: "still very slow tab load tabs"). Every PageProof tab shares
// one browser process and one main thread, so while Keep searching read all the photos (which one is
// next, look-alike sets, the progress numbers) a click in any other PageProof tab had to wait
// seconds for its turn. This file runs those jobs beside the pages, on a thread of its own, with
// memory of its own that is given back when it closes.
//
// It loads the very same fc-store.js the pages use, so there is only one version of every rule. The
// browser gives a worker the database but not its settings store, so reads and saves of settings
// are passed to the page that started it (heavyStart in fc-store.js).
globalThis.PP_HEAVY_IN = true;
const ASK = new Map(), HEARS = [];
let askN = 0;
const ask = (fn, arg) => new Promise((res, rej) => { const id = ++askN; ASK.set(id, [res, rej]); postMessage({ t: 'store', id, fn, arg }); });
const noEvent = { addListener() {}, removeListener() {} };
let MANIFEST = { version: '0' };
globalThis.chrome = {
  storage: { local: { get: k => ask('get', k), set: v => ask('set', v), remove: k => ask('remove', k) }, onChanged: { addListener: f => HEARS.push(f), removeListener() {} } },
  runtime: { getManifest: () => MANIFEST, getURL: p => new URL(p, location.href).href, sendMessage: async () => null, onMessage: noEvent },
};
importScripts('db.js', 'rs-store.js', 'ui/hardware.js', 'pp-stats.js', 'fc-store.js', 'pp-fewer-core.js');
FC.fewerScan = () => PP_FEWER.scanNow();
FC.heavyRests(true);
onmessage = async e => {
  const m = e.data;
  if (m.t === 're') { const p = ASK.get(m.id); if (!p) return; ASK.delete(m.id); if (m.err) p[1](new Error(m.err)); else p[0](m.v); return; }
  if (m.t === 'start') { MANIFEST = m.manifest; return; }
  if (m.t === 'changed') { for (const f of HEARS) try { f(m.ch, 'local'); } catch (x) { /* that listener only */ } return; }
  if (m.t === 'tell') { try { FC[m.fn](...m.args); } catch (x) { /* only a hint */ } return; }
  if (m.t !== 'do') return;
  try { postMessage({ t: 'done', id: m.id, v: await FC[m.fn](...m.args) }); }
  catch (x) { postMessage({ t: 'done', id: m.id, err: String(x && x.message || x) }); }
};
