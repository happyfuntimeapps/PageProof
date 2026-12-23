// Search fewer photos (Ben's picks 1-10, 2026-12-21): the numbers behind Tools › Search fewer photos
// (ui/pp-fewer.js), also used by the pinned search tab (runner.html) to stop a client test by itself.
// The question it answers: if only the first 3, 5 or 8 photos of each shoot were searched, and the rest
// only when one of those has a copy, how many searches would be put off and how many copies would wait?
// The answer comes from searches that were already done, so nothing new is searched for it: every shoot
// with 10 or more searched photos is replayed many times with different first photos.
// The rule itself (which photos go first, which are parked) is in fc-store.js (fewShoot, fewSort).
const PP_FEWER = (() => {
  const REPS = 60, BOOT = 400, GOOD = 0.85, LITTLE = 0.8, ENOUGH = 15, MISS_LIST = 60;
  const T_SHOOTS = 10, T_RUN = 15, T_FULL = 8, WEEK = 7 * 86400000;
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pct = x => Math.round(x * 100);
  const nameOf = key => { const f = String(key).split('|'), day = f.pop(), dir = f.pop() || ''; const last = dir.replace(/^d:/, '').replace(/\/$/, '').split('/').pop() || 'Shoot'; return day && !last.includes(day) ? last + ' · ' + day : last; };

  // One shoot replayed REPS times: how often one of its first k photos has a copy.
  // s = { ps: [searched photos], pg: Map(photo id -> [pages]), total: photos in the whole shoot }
  function chance(s, k, rnd) {
    if (!s.pg.size) return 0;
    let hit = 0;
    for (let i = 0; i < REPS; i++) if (FC.pickFirst(s.ps, k, [], rnd).some(p => s.pg.has(p.id))) hit++;
    return hit / REPS;
  }
  // The share of a shoot's copies that would be found now. When only part of the shoot was searched (15
  // of 400 photos), counting inside those 15 flatters the rule: a photo with a copy is one of the first 5
  // far more often there than in the real 400. So each copy is found now if its own photo is one of the
  // first k of the WHOLE shoot, or else if the first k picked from the other searched photos find one.
  function foundNow(s, k, rnd, h) {
    if (!s.pg.size) return 0;
    if (!(s.total > s.ps.length)) return h;
    const own = Math.min(1, k / s.total), ids = [...s.pg.keys()].map(id => [rnd(), id]).sort((a, b) => a[0] - b[0]).slice(0, 12).map(x => x[1]);
    const reps = Math.max(8, Math.ceil(REPS / ids.length));
    let sum = 0, w = 0;
    for (const id of ids) {
      const rest = s.ps.filter(p => p.id !== id), n = s.pg.get(id).length;
      let hit = 0;
      if (s.pg.size > 1) for (let i = 0; i < reps; i++) if (FC.pickFirst(rest, k, [], rnd).some(p => s.pg.has(p.id))) hit++;
      sum += n * (own + (1 - own) * hit / reps); w += n;
    }
    return sum / w;
  }
  // Both for one shoot, worked out once (the same shoot counts for everyone and for its client).
  function replay(s, k) {
    const m = s.memo || (s.memo = {});
    if (!m[k]) { const rnd = rng(7 + k + s.ps.length), h = chance(s, k, rnd); m[k] = { h, now: foundNow(s, k, rnd, h) }; }
    return m[k];
  }
  const pagesOf = s => new Set([...s.pg.values()].flat()).size;
  // The numbers for a group of shoots with the first k photos searched first. A shoot counts for its
  // whole size, also when only part of it was searched. bySize = the shoots were drawn by size (a
  // client test: a shoot twice as big is picked twice as often), so there each one counts the same.
  function numbers(shoots, k, bySize = false) {
    const rnd = rng(7 + k), S = shoots.map(s => { const seen = s.ps.length, n = Math.max(s.total || 0, seen), { h, now } = replay(s, k), p = s.pages != null ? s.pages : pagesOf(s); return { seen, n, p, h, w: bySize ? p : p * n / seen, v: bySize ? 1 : n, need: Math.min(k, n) / n, now }; });
    const sum = f => S.reduce((a, s) => a + f(s), 0);
    const all = sum(s => s.seen), pages = sum(s => s.p), size = sum(s => s.v), P = sum(s => s.w);
    const rest = sum(s => s.v * (1 - s.need)), hitRest = sum(s => s.v * (1 - s.need) * s.h), searches = sum(s => s.v * s.need) + hitRest, found = sum(s => s.w * s.now);
    // How far the answer could be off: the same sum over shoots drawn at random, 400 times.
    const sh = [];
    if (pages) for (let b = 0; b < BOOT; b++) { let p = 0, f = 0; for (let i = 0; i < S.length; i++) { const s = S[Math.floor(rnd() * S.length)]; p += s.w; f += s.w * s.now; } if (p) sh.push(f / p); }
    sh.sort((a, b) => a - b);
    const lo = sh.length ? sh[Math.floor(sh.length * 0.05)] : 0, hi = sh.length ? sh[Math.floor(sh.length * 0.95)] : 0;
    const s = size ? searches / size : 1, f = P ? found / P : 0;
    return { k, shoots: S.length, all, pages, searches: Math.round(s * all), found: Math.round(f * pages), s, f, lo, hi,
      open: rest ? hitRest / rest : 0, per1: searches ? found / searches * 100 : 0, per2: size - searches > 0.5 ? (P - found) / (size - searches) * 100 : 0 };
  }
  // How sure: 0 can't tell, 1 not sure yet, 2 fairly sure, 3 very sure.
  const sureOf = n => (n.shoots < 3 || n.pages < ENOUGH ? 0 : n.shoots >= 20 && n.hi - n.lo <= 0.12 ? 3 : n.shoots >= T_FULL && n.hi - n.lo <= 0.3 ? 2 : 1);
  // In plain words, is it right for this client? few | little | good | careful | no
  function verdict(by, k) {
    const n = by[k];
    if (!n || n.shoots < 3 || n.pages < ENOUGH) return 'few';
    if (n.s > LITTLE) return 'little';                         // nearly everything is searched now anyway
    if (n.f >= GOOD) return 'good';
    const up = FC.FEW.ks.filter(x => x > k).sort((a, b) => a - b).find(x => by[x].f >= GOOD && by[x].s <= LITTLE);
    return up ? 'careful' : 'no';
  }
  // The replays of all shoots took half a second in one go and froze every PageProof tab (2026-12-23).
  // Here they are done with pauses, and numbers() then only looks them up.
  async function warm(shoots) {
    const breathe = FC.breather();
    for (const s of shoots) for (const k of FC.FEW.ks) { replay(s, k); await breathe(); }
  }
  const setAll = shoots => Object.fromEntries(FC.FEW.ks.map(k => [k, numbers(shoots, k)]));

  // Everything the page shows, from the photos and copies saved on this computer.
  // It reads every photo, so on a big library it runs beside the page (heavy-worker.js).
  let RUN = null;
  function scan() { if (!RUN) RUN = FC.heavy('fewerScan', [], scanNow).finally(() => { RUN = null; }); return RUN; }
  async function scanNow() {
    const t0 = Date.now(), few = await FC.fewer(), keep = await FC.keep(), DB = FC.DB;
    const clients = new Map((await DB.all('clients')).map(c => [c.name, c]));
    const cop = new Map();                                     // photo -> its copies that count
    await DB.each('copies', part => { for (const c of part) if (FC.sureCopy(c)) { if (!cop.has(c.photo)) cop.set(c.photo, []); cop.get(c.photo).push({ id: c.id, url: c.url, site: c.site, pk: c.pk || FC.pageKey(c.url), st: c.status, pct: c.pct, at: c.firstSeen || '' }); } });
    const shoots = new Map(), C = new Map();
    let week = 0;
    const ago = new Date(Date.now() - WEEK).toISOString();
    await DB.each('photos', part => { for (const p of part) {
      const c = clients.get(p.client);
      if (!c || !FC.fewCounts(p, c, keep)) continue;
      if (p.firstAt && p.firstAt > ago) week++;
      if (!C.has(p.client)) C.set(p.client, { name: p.client, searching: c.searching === true, never: 0, photos: 0, big: 0, bigNever: 0 });
      const o = C.get(p.client), was = FC.searchedOnce(p); o.photos++; if (!was) o.never++;
      const key = p.client + '|' + FC.fewKey(p);
      if (!shoots.has(key)) shoots.set(key, { key, client: p.client, ps: [], hit: false });
      const s = shoots.get(key);
      // Only what the sums need stays in memory (a big library has hundreds of thousands of photos).
      s.ps.push({ id: p.id, name: p.name, searches: p.searches || 0, lastSearched: p.lastSearched || '', firstAt: p.firstAt || p.lastSearched || '', flag: p.flag, retry: p.retry, likelyHand: p.likelyHand, published: p.published, copies: p.copies, hot: p.hot, woke: p.woke });
      if (p.stolen > 0 || (was && cop.has(p.id))) s.hit = true;
    } });
    // 1. The replay: shoots with 10 or more photos that were searched.
    const played = [];
    for (const s of shoots.values()) {
      let ps = s.ps.filter(FC.searchedOnce);
      if (s.ps.length >= FC.FEW.from) { const o = C.get(s.client); o.big++; o.bigNever += s.ps.length - ps.length; }
      // Once it is on, mostly shoots with a copy get searched in full, which would make the rule look
      // better than it is. So only searches from before that count here; the 1 in 10 check does the rest.
      if (few.on[s.client]) ps = ps.filter(p => p.firstAt < few.on[s.client].at);
      if (ps.length < FC.FEW.from) continue;
      const pg = new Map(); for (const p of ps) if (cop.has(p.id)) pg.set(p.id, cop.get(p.id).map(c => c.pk));
      const r = { key: s.key, client: s.client, ps, pg, total: s.ps.length }; r.pages = pagesOf(r); played.push(r);
    }
    // One shoot with a huge share of all copies would decide the answer by itself: left out, and said.
    let out = null;
    const sum = played.reduce((a, s) => a + s.pages, 0), top = played.reduce((a, s) => (!a || s.pages > a.pages ? s : a), null);
    if (played.length >= 8 && top.pages >= 20 && top.pages > sum * 0.25) out = top;
    const use = played.filter(s => s !== out); await warm(use);
    const all = setAll(use);
    // 2. Per client.
    const rows = [], breathe = FC.breather();
    for (const o of C.values()) {
      const mine = use.filter(s => s.client === o.name);
      rows.push({ ...o, by: setAll(mine) }); await breathe();
    }
    // 3. The first pass through every photo: how many searches with each setting (searched clients).
    const pass = { never: 0, week }; for (const k of FC.FEW.ks) pass[k] = 0;
    const now = { on: 0, parked: 0, shoots: 0, hit: 0, first: 0, check: 0, list: [] }, checks = [];
    for (const s of shoots.values()) {
      const o = C.get(s.client); if (!o.searching) continue;
      const had = s.ps.filter(FC.searchedOnce).length, left = s.ps.length - had;
      pass.never += left;
      for (const k of FC.FEW.ks) {
        if (s.ps.length < FC.FEW.from || s.hit) { pass[k] += left; continue; }
        const need = Math.min(left, Math.max(0, k - had)), open = need ? all[k].open : 0;
        pass[k] += need + (left - need) * (open + (1 - open) / FC.FEW.check);
      }
      // 4. Where it is on: what is parked now, and the shoots searched in full to check it.
      const on = few.on[s.client]; if (!on) continue;
      const r = FC.fewShoot(s.ps, on.k, s.hit, s.key);
      if (r.state === 'small') continue;
      if (r.state !== 'parked') now[r.state]++; else if (r.parked.length) { now.shoots++; now.parked += r.parked.length; }
      if (r.state === 'parked' && r.parked.length) now.list.push({ id: s.ps[0].id, client: s.client, name: nameOf(s.key), n: r.parked.length });
      if (FC.fewCheck(s.key) && !left && s.ps.length > on.k) {
        const o2 = s.ps.slice().sort((a, b) => a.firstAt.localeCompare(b.firstAt)), end = o2[o2.length - 1].firstAt;
        if (end >= on.at) {
          const early = new Set(o2.slice(0, on.k).map(p => p.id)), a = new Set(), b = new Set();
          for (const p of o2) for (const c of cop.get(p.id) || []) (early.has(p.id) ? a : b).add(c.pk);
          if (!a.size) checks.push({ client: s.client, end, missed: b.size });
        }
      }
    }
    for (const k of FC.FEW.ks) pass[k] = Math.round(pass[k]);
    now.on = Object.keys(few.on).length; now.list.sort((a, b) => b.n - a.n); now.list = now.list.slice(0, 40);
    // Copies found for the clients it is on for, week by week, next to what the checks missed.
    const weeks = new Map(), wk = iso => { const d = new Date(iso); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
    const W = (t, c) => { const k = t + '|' + c; if (!weeks.has(k)) weeks.set(k, { at: t, client: c, checked: 0, missed: 0, found: 0 }); return weeks.get(k); };
    for (const c of checks) { const w = W(wk(c.end), c.client); w.checked++; w.missed += c.missed; }
    if (checks.length) for (const s of shoots.values()) { const on = few.on[s.client]; if (on) for (const p of s.ps) for (const c of cop.get(p.id) || []) if (c.at >= on.at) W(wk(c.at), s.client).found++; }
    // 5. The copies that would have had to wait, per setting.
    const wait = {};
    for (const k of FC.FEW.ks) {
      const l = [];
      for (const s of use) {
        if (!s.pages) continue;
        const w = 1 - replay(s, k).now; if (w < 0.25) continue;
        const seen = new Set();
        for (const p of s.ps) for (const c of cop.get(p.id) || []) if (!seen.has(c.pk)) { seen.add(c.pk); l.push({ id: c.id, photo: p.id, client: s.client, shoot: nameOf(s.key), site: c.site, url: c.url, st: c.st, w }); }
      }
      wait[k] = { n: all[k].pages - all[k].found, list: l.sort((a, b) => b.w - a.w || a.site.localeCompare(b.site)).slice(0, MISS_LIST) };
    }
    const v = { v: 2, at: Date.now(), ms: Date.now() - t0, all, rows, pass, now, weeks: [...weeks.values()].sort((a, b) => b.at - a.at).slice(0, 60), wait, out: out ? { photos: out.ps.length, pages: out.pages } : null };
    await FC.meta.set('fewerScan', v);
    return v;
  }
  async function last() { const v = await FC.meta.get('fewerScan').catch(() => null); return v && v.v === 2 ? v : null; }
  // What the checks say, all weeks of one client or of everyone together: the share of copies still
  // found on time. 1 in 10 parked shoots is checked, so each missed copy stands for about 10.
  function still(w) { const on = Math.max(0, w.found - w.missed); return on + w.missed ? on / (on + w.missed * FC.FEW.check) : null; }

  // ---------------------------------------------------------------- "Test this client"
  // PageProof picks 10 shoots and up to 15 photos spread over each, and searches them all like any other
  // search: the copies go to Copies found. A bigger shoot is picked more often, so the 10 stand for all
  // the photos. "Add 10 more shoots" goes on with the same test. Saved as meta 'fewerTests':
  // { client: { v: 2, shoots: [{ key, name, size, ids }], jobs, ready, state, why } }.
  const fid = c => 'fewer:' + c;
  async function tests() { return (await FC.meta.get('fewerTests').catch(() => null)) || {}; }
  async function test(client) { return (await tests())[client] || null; }
  async function putTest(t) { const l = await tests(); l[t.client] = t; await FC.meta.set('fewerTests', l); return t; }
  async function dropTest(client) { const l = await tests(), t = l[client]; if (t) await stopTest(t); delete l[client]; await FC.meta.set('fewerTests', l); }
  async function plan(client, skip = [], rnd = Math.random) {
    const cl = await FC.DB.get('clients', client), keep = await FC.keep(), by = new Map();
    if (!cl) return null;
    for (const p of await FC.DB.allThat('photos', p => p.client === client && FC.fewCounts(p, cl, keep))) { const k = FC.fewKey(p); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
    const big = [...by].filter(([, ps]) => ps.length >= FC.FEW.from).map(([key, ps]) => ({ key, ps, left: ps.filter(p => !FC.searchedOnce(p)).length }));
    // Shoots with the most left to learn first; bigger ones have more chance (weighted draw).
    const free = big.filter(s => !skip.includes(s.key)), fresh = free.filter(s => s.left >= FC.FEW.from);
    const pick = (fresh.length >= T_SHOOTS ? fresh : free.filter(s => s.left)).map(s => ({ ...s, o: Math.log(rnd() || 1e-9) / s.ps.length })).sort((a, b) => b.o - a.o).slice(0, T_SHOOTS);
    const shoots = pick.map(s => {
      // Drawn by chance from the whole shoot. (Not evenly spaced: then two photos of one short moment are
      // never both picked, and the answer comes out too low.)
      const run = s.ps.map(p => [rnd(), p]).sort((a, b) => a[0] - b[0]).slice(0, T_RUN).map(x => x[1]);
      const first = FC.pickFirst(run, 8).map(p => p.id), f = new Set(first);
      return { key: s.key, name: nameOf(client + '|' + s.key), size: s.ps.length, ids: [...first, ...run.map(p => p.id).filter(id => !f.has(id))] };
    });
    const had = new Set(pick.flatMap(s => s.ps.filter(FC.searchedOnce).map(p => p.id))), n = shoots.reduce((a, s) => a + s.ids.length, 0), todo = shoots.reduce((a, s) => a + s.ids.filter(id => !had.has(id)).length, 0);
    const rate = (await FC.meta.get('bigTestRate').catch(() => 0)) || BT_RATE;
    return { client, shoots, n, todo, big: big.length, ms: todo * rate };
  }
  // Where a test is: every photo's state, and the answer so far for the first k photos.
  async function testState(t, k = 5) {
    const ps = new Map((await FC.DB.getMany('photos', t.shoots.flatMap(s => s.ids))).filter(Boolean).map(p => [p.id, p]));
    const shoots = [], played = [];
    let n = 0, of = 0;
    for (const s of t.shoots) {
      const can = s.ids.map(id => ps.get(id)).filter(p => p && !p.unreadable && !p.gone), first = new Set(FC.pickFirst(can, k).map(p => p.id)), pg = new Map();
      for (const p of can) if (p.copies > 0) { const l = (await FC.copiesOf(p.id)).filter(FC.sureCopy).map(c => c.pk || FC.pageKey(c.url)); if (l.length) pg.set(p.id, l); }
      const done = can.filter(FC.searchedOnce); n += done.length; of += can.length;
      const cells = can.map(p => ({ first: first.has(p.id), done: FC.searchedOnce(p), copy: pg.has(p.id) })).sort((a, b) => b.first - a.first);
      const all = [...pg.values()].flat(), hit = can.some(p => first.has(p.id) && pg.has(p.id)), fin = done.length === can.length;
      shoots.push({ name: s.name, size: s.size || can.length, cells, fin, n: done.length, hit, pages: new Set(all).size });
      if (done.length >= Math.min(can.length, FC.FEW.from) && done.length) { const dn = new Set(done.map(p => p.id)); played.push({ ps: done, total: s.size, pg: new Map([...pg].filter(([id]) => dn.has(id))) }); }
    }
    const num = numbers(played, k, true), sure = sureOf(num), full = shoots.filter(s => s.fin).length;
    return { client: t.client, t, k, n, of, shoots, num, sure, all: of > 0 && n >= of, clear: full >= T_FULL && sure >= 2 && (num.lo >= GOOD || num.hi < 0.7) };
  }
  // The answer in one sentence.
  function testLine(r, end) {
    const m = r.num;
    if (!r.n) return 'No photo has been searched yet.';
    if (!m.pages) return (end ? 'No copies were found in ' : 'So far: no copies in ') + r.n + ' photos.' + (end ? ' For this client there was nothing to miss.' : '');
    return (end ? '' : 'So far: ') + 'searching ' + r.k + ' photos of each shoot first ' + (end ? 'finds' : 'would find') + ' about ' + pct(m.f) + '% of the copies with ' + pct(m.s) + '% of the searches.';
  }
  // Is the test done, or is its answer clear already? Then it stops by itself. now = it ended just now.
  async function testCheck(client) {
    const t = await test(client); if (!t) return null;
    const r = await testState(t, (await FC.fewer()).k);
    if (t.state !== 'running') return { t, r, now: false };
    // A search waiting for a resting site (a robot check) is not over: it carries on after the rest.
    const later = ((await api.storage.local.get('fcRestRetry')).fcRestRetry || []).map(x => x.job);
    const live = (await Promise.all((t.jobs || []).map(id => RS_DB.get('jobs', id).catch(() => null)))).some(j => j && !j.stoppedAt && (!j.finished || later.includes(j.id)));
    if (!r.all && !r.clear && live) return { t, r, now: false };
    t.why = r.all ? 'all' : r.clear ? 'clear' : 'ended'; await stopTest(t);
    return { t, r, now: true };
  }
  async function stopTest(t) {
    await PP_BIGTEST.stopJobs({ jobs: { 1: t.jobs || [], 2: [] } });
    await PP_BIGTEST.setFirst(fid(t.client), false);
    t.state = 'done'; t.done = new Date().toISOString(); await putTest(t);
  }
  // Go on with a finished test: 10 other shoots on top of what was searched already.
  async function more(client) {
    const t = await test(client); if (!t || t.state !== 'done') return null;
    // Photos the test never got to (it was stopped, or its answer was clear) are left out of it now, and
    // so is a shoot it hardly started.
    const was = new Set((await FC.DB.getMany('photos', t.shoots.flatMap(s => s.ids))).filter(o => o && FC.searchedOnce(o)).map(o => o.id));
    const kept = t.shoots.map(s => ({ ...s, ids: s.ids.filter(id => was.has(id)) })).filter(s => s.ids.length >= FC.FEW.from);
    const p = await plan(client, kept.map(s => s.key)); if (!p || !p.shoots.length) return null;
    t.shoots = kept;
    t.ready = t.shoots.map((s, i) => i); t.jobs = []; t.shoots.push(...p.shoots); t.state = 'preparing'; t.why = '';
    return putTest(t);
  }
  // Get the photos of a test ready from Google Drive and put one search per shoot in the line. The
  // searching of the first shoot starts while the next ones still get ready.
  async function run(t, onStep = () => {}, stop = () => false) {
    t.state = 'preparing'; t.jobs = t.jobs || []; t.ready = t.ready || []; await putTest(t);
    await PP_BIGTEST.setFirst(fid(t.client), true);
    const speed = await PP_BIGTEST.pace();
    for (let i = 0; i < t.shoots.length; i++) {
      if (t.ready.includes(i)) continue;
      const pics = [];
      for (const p of (await FC.DB.getMany('photos', t.shoots[i].ids)).filter(p => p && !FC.searchedOnce(p) && !p.unreadable)) {
        if (stop()) return false;
        const pic = await FC.readPhoto(p); if (!pic.error) pics.push(pic); else if (pic.soft) throw new Error('Google Drive can\'t be read right now. Press Carry on to try again.');
        onStep();
      }
      if (stop()) return false;
      if (pics.length) {
        const job = await RS_JOB.create(pics, { kind: 'new', speed });
        if (!job) throw new Error('No search site is ticked. Tick at least one in Settings › Searching.');
        job.fewer = { client: t.client, i }; job.speed = speed;
        await RS_DB.put('jobs', job.id, job); t.jobs.push(job.id);
        await RS_JOB.open(job, { quiet: true });
      }
      t.ready.push(i); await putTest(t);
    }
    t.state = 'running'; await putTest(t);
    return true;
  }
  return { GOOD, numbers, sureOf, verdict, setAll, scan, last, still, tests, test, putTest, dropTest, plan, more, testState, testLine, testCheck, stopTest, run, fid, nameOf, pct, scanNow };
})();
