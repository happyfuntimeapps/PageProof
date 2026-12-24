const { start } = require('./h.js');
process.env.NP = 6000; process.env.NC = 1500;
const { seed } = require('./seed.js');
let fails = 0;
const chromeClear = p => p.evaluate(async () => { const f = (await chrome.storage.local.get('fcPerf')).fcPerf || {}; delete f.openCopy; await chrome.storage.local.set({ fcPerf: f }); });
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// Slow tabs while Keep searching runs (2026-12-23). The jobs that read every photo run in a worker beside
// the page (heavy-worker.js) and must give the same answers there. A changed copy is read again on its
// own, and the list must equal a full read. The moving line at the top always stops, and a tab
// in the background doesn't redraw itself.
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.goto(url('app.html#found')); await page.reload(); await page.bringToFront();
  await page.waitForSelector('.frow.crow');

  // 1. The same answers beside the page and on it.
  const same = await page.evaluate(async () => {
    const ps = await FC.DB.all('photos');
    ps.slice(0, 900).forEach((p, i) => { p.look = ((i * 2654435761) >>> 0).toString(16).padStart(8, '0') + ((i * 40503 + 77777) >>> 0).toString(16).padStart(8, '5'); p.lookV = 2; });
    await FC.DB.putMany('photos', ps.slice(0, 900));
    const run = async from => {
      globalThis.PP_HEAVY_FROM = from;
      const o = {};
      await FC.meta.del('libLookList');
      await FC.libLooksMake();
      const s = await FC.sortShoots(true); delete s.at; delete s.changed; o.sort = JSON.stringify(s);
      FC.queueDirty(); await new Promise(r => setTimeout(r, 200));
      o.cover = JSON.stringify(await FC.coverage());
      o.again = JSON.stringify((await FC.next(20, new Set(), { repeat: true })).map(p => p.id));
      o.next = (await FC.next(12, new Set(), { solo: false })).length;
      const L = await FC.libLooks(); o.looks = L.n + ' ' + L.id(0) + ' ' + L.id(L.n - 1) + ' ' + L.a[5];
      o.hit = JSON.stringify(await FC.libMatch(ps[40].look, 'nobody'));
      o.doubles = await FC.findDoubles();
      return o;
    };
    const here = await run(Infinity), live0 = FC.heavyLive(), beside = await run(0);
    return { here, beside, live0, live1: FC.heavyLive() };
  });
  ok(!same.live0 && same.live1, 'a small library works on the page, a big one beside it');
  for (const k of Object.keys(same.here)) ok(same.here[k] === same.beside[k], 'the same answer beside the page: ' + k + ' (' + String(same.beside[k]).slice(0, 60) + ')');

  // 2. The search line there hears about changes: skipped photos, a searched photo, a changed client.
  const line = await page.evaluate(async () => {
    const [a] = await FC.next(1, new Set(), { solo: false }), [b] = await FC.next(1, new Set([a.id]), { solo: false });
    const none = await FC.next(3, new Set(), { solo: false });
    for (const c of await FC.DB.all('clients')) { c.searching = false; await FC.DB.put('clients', c); }
    FC.queueDirty(); await new Promise(r => setTimeout(r, 300));
    const off = await FC.next(3, new Set(), { solo: false });
    for (const c of await FC.DB.all('clients')) { c.searching = true; await FC.DB.put('clients', c); }
    FC.queueDirty(); await new Promise(r => setTimeout(r, 300));
    return { ab: a.id !== b.id, none: none.length, off: off.length, on: (await FC.next(3, new Set(), { solo: false })).length };
  });
  ok(line.ab && line.none === 3 && line.off === 0 && line.on === 3, 'the search line beside the page follows every change (' + JSON.stringify(line) + ')');
  // A worker that can't run: the page does the job.
  const p3 = await ctx.newPage();
  await p3.addInitScript(() => { globalThis.Worker = function () { throw new Error('no workers today'); }; globalThis.PP_HEAVY_FROM = 0; });
  await p3.goto(url('app.html#help')); await p3.waitForTimeout(500);
  ok((await p3.evaluate(async () => (await FC.next(3, new Set(), { solo: false })).length)) === 3, 'without the worker the page does the job itself');

  // 3. Changed copies are read on their own, and the list equals a full read, in both tabs.
  for (const p of [page, p3]) await p.evaluate(async () => { await FC.allCopies(); globalThis.FULL = 0; const a = FC.DB.all; FC.DB.all = s => { if (s === 'copies') FULL++; return a(s); }; });
  const w = await page.evaluate(async () => {
    const l = await FC.allCopies(), a = { ...l[3], title: 'changed here' }, n = { ...l[5], id: l[5].id + '-new', title: 'added' };
    await FC.DB.put('copies', a); await FC.DB.putMany('copies', [n]); await FC.DB.del('copies', l[9].id); await FC.touch('copies');
    // One more while the list is being read.
    const p = FC.allCopies(); await FC.DB.put('copies', { ...l[20], title: 'while reading' }); await p; await FC.touch('copies');
    return { a: a.id, n: n.id, d: l[9].id };
  });
  await page.waitForTimeout(500);
  for (const [p, name] of [[page, 'this tab'], [p3, 'another tab']]) {
    const r = await p.evaluate(async w => {
      const mine = await FC.allCopies(), full = FULL, real = await FC.DB.allThat('copies', () => true);
      const key = c => c.id + '|' + (c.title || '') + '|' + (c.lastSeen || '');
      return { full, same: mine.length === real.length && mine.every((c, i) => key(c) === key(real[i])), a: mine.find(c => c.id === w.a).title, n: mine.some(c => c.id === w.n), d: mine.some(c => c.id === w.d) };
    }, w);
    ok(r.full === 0 && r.same && r.a === 'changed here' && r.n && !r.d, name + ' reads only the changed copies and has the right list (' + JSON.stringify(r) + ')');
  }
  const whole = await p3.evaluate(async () => { const f = FULL; await chrome.storage.local.set({ fcChanged: { what: 'restore', at: Date.now() } }); await new Promise(r => setTimeout(r, 300)); await FC.allCopies(); return FULL - f; });
  ok(whole === 1, 'after a restore every copy is read again');

  // 4. The line at the top stops, also when a background redraw takes over from a click.
  const bar = await page.evaluate(async () => {
    const real = V.found; const slow = async (...a) => { await new Promise(r => setTimeout(r, 500)); return real(...a); };
    V.found = Object.assign(slow, real);
    render(true); await new Promise(r => setTimeout(r, 300));
    const on = document.body.classList.contains('ppbusy');
    renderAuto(); await RENDER_P; await new Promise(r => setTimeout(r, 900));
    V.found = real;
    return { on, left: document.body.classList.contains('ppbusy') };
  });
  ok(bar.on && !bar.left, 'the loading line shows for a slow click and always stops (' + JSON.stringify(bar) + ')');

  // 5. No redraw for nothing: a tab in the background, or a searched photo with no new copy.
  const quiet = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); await wait(4000);
    let n = 0; const d = render1; render1 = (...a) => { n++; return d(...a); };
    await FC.touch('copies'); await wait(2500); const nothing = n;
    PP_AUTO_MS = 0; let hid = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hid });
    const c = (await FC.allCopies())[2]; await FC.DB.put('copies', { ...c }); await FC.touch('copies'); await wait(4000); const hidden = n;
    hid = false; document.dispatchEvent(new Event('visibilitychange')); await wait(800);
    render1 = d; delete document.hidden;
    return { nothing, hidden, back: n };
  });
  ok(quiet.nothing === 0, 'All copies is not drawn again when a search found nothing new');
  ok(quiet.hidden === 0 && quiet.back === 1, 'a tab in the background waits, and redraws once when you come back (' + JSON.stringify(quiet) + ')');

  // 5b. A client's photos page opens with the list it has, and the fresh one follows.
  const ph = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    location.hash = 'photos'; for (let i = 0; i < 50 && !(state.shown === 'photos' && PH && PH.list.length); i++) await wait(100);
    const p = PH.list[0], n = PH.list.length; await FC.DB.put('photos', { ...p, name: 'renamed-just-now.jpg' }); await FC.touch('photos'); await wait(300);
    const kept = !!PH && PH.list.length === n && PH.list.find(x => x.id === p.id).name === p.name;
    for (let i = 0; i < 80 && PH.list.find(x => x.id === p.id).name === p.name; i++) await wait(100);
    return { n, kept, fresh: PH.list.find(x => x.id === p.id).name };
  });
  ok(ph.kept && ph.fresh === 'renamed-just-now.jpg', 'a change elsewhere keeps the photos page as it is until the fresh list is in (' + JSON.stringify(ph) + ')');

  // 5c. The search line thrown away while a photo is being picked from it (2026-12-23). Keep searching
  // failed with "Cannot read properties of null (reading 'length')" and lost that turn.
  const race = await page.evaluate(async () => {
    globalThis.PP_HEAVY_FROM = Infinity;
    const L = chrome.storage.local, get = L.get, o = { errs: [], empty: 0, hit: 0 };
    // Thrown away at the moments the pick waits: whose turn it is, and while the line is being made.
    for (const key of ['fcFirstTurn', 'bnSoon', 'fcKeep']) for (const opts of [{}, { repeat: true }, { quick: true, high: true }]) {
      FC.resetQueue(); if (key === 'fcFirstTurn') await FC.next(1);
      L.get = function (k, ...r) { const v = get.call(L, k, ...r); return JSON.stringify(k || '').includes(key) && v && v.then ? v.then(x => { o.hit++; FC.resetQueue(); return x; }) : v; };
      try { if (!(await FC.next(1, new Set(), opts)).length && !opts.repeat) o.empty++; } catch (e) { o.errs.push(key + ': ' + e.message); }
      L.get = get;
    }
    // And at any other moment.
    for (let i = 0; i < 60; i++) { if (i % 5 === 0) FC.resetQueue(); const t = setTimeout(() => FC.resetQueue(), i % 12); try { if (!(await FC.next(1)).length) o.empty++; } catch (e) { o.errs.push(e.message); } clearTimeout(t); }
    return o;
  });
  ok(race.hit >= 3 && !race.errs.length && !race.empty, 'a photo is still picked when the search line is thrown away meanwhile (' + JSON.stringify(race).slice(0, 300) + ')');

  // 5d. A tab that opens works out spam marks and hidden copies with pauses: same answers, and the
  // support details say how often something happened on this version.
  const marks = await page.evaluate(async () => {
    const list = (await FC.DB.all('copies')).map((c, i) => i % 9 ? c : { ...c, site: 'xq' + (i % 5) + 'zkw7.farm' + (i % 3) + '.fit', url: 'https://xq' + (i % 5) + 'zkw7.farm' + (i % 3) + '.fit/' });
    const text = m => JSON.stringify([...m]), a = list.slice(), b = list.slice();
    const [m1, m2] = await Promise.all([FC.spamReady(a), FC.spamReady(a)]), whole = FC.spamMarks(b);
    await FC.hiddenReady(a, RS_LISTS.hidden);
    const got = new Set((await FC.newShown()).map(c => c.id)), again = (await FC.newShown()).length;
    FC.perf('pageFroze', 321); await new Promise(r => setTimeout(r, 2000));
    const line = (await supportDetails()).split('\n').find(x => x.includes('PageProof page frozen')) || '';
    await chrome.storage.local.set({ fcPerf: { pageFroze: { ms: 5, max: 900, runs: 40, at: Date.now(), ver: '1.0.0', vRuns: 40, vMax: 900 } } });
    const old = (await supportDetails()).split('\n').find(x => x.includes('PageProof page frozen')) || '';
    FC.perf('pageFroze', 250); await new Promise(r => setTimeout(r, 2000));
    const p = (await chrome.storage.local.get('fcPerf')).fcPerf.pageFroze;
    return { n: whole.size, same: text(m1) === text(whole) && m1 === m2, shown: got.size, again, line, old, p };
  });
  ok(marks.n > 100 && marks.same && marks.shown > 0 && marks.shown === marks.again, 'spam marks worked out with pauses are the same (' + marks.n + ' marked, ' + marks.shown + ' new shown)');
  ok(/on this version: \d+, slowest/.test(marks.line) && /none on this version yet/.test(marks.old) && marks.p.runs === 41 && marks.p.vRuns === 1 && marks.p.vMax === 250 && marks.p.max === 900, 'the support details count this version on its own (' + marks.line.trim() + ')');

  // 5e. Search fewer photos: the numbers worked out beside the page are the same as on it.
  const fewer = await page.evaluate(async () => {
    globalThis.PP_HEAVY_FROM = 0;
    const run = async f => { const v = await f(); delete v.at; delete v.ms; return JSON.stringify(v); };
    const asked = []; const post = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...r) { if (m && m.t === 'do') asked.push(m.fn); return post.call(this, m, ...r); };
    const here = await run(PP_FEWER.scanNow), n0 = asked.length, beside = await run(PP_FEWER.scan); Worker.prototype.postMessage = post;
    return { same: here === beside, n0, asked, played: JSON.parse(here).all[FC.FEW.ks[0]].shoots };
  });
  ok(fewer.same && fewer.n0 === 0 && fewer.asked.includes('fewerScan') && fewer.played > 0, 'the Search fewer photos numbers are the same beside the page (' + JSON.stringify(fewer) + ')');

  // 5f. Tabs that open again after an update wait their turn while nobody looks at them.
  const hid = await ctx.newPage();
  await hid.addInitScript(() => { window.__hid = true; Object.defineProperty(document, 'hidden', { get: () => window.__hid }); });
  await hid.goto(url('app.html?back=1&n=5#help')); await hid.waitForTimeout(1500);
  const waits = await hid.evaluate(() => RENDER_N);
  await hid.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); });
  const shown = await hid.waitForFunction(() => state.shown === 'help', null, { timeout: 5000 }).then(() => true, () => false);
  await hid.evaluate(() => { window.__hid = true; }); await hid.goto(url('app.html?back=1&n=0#help'));
  const alone = await hid.waitForFunction(() => state.shown === 'help', null, { timeout: 12000 }).then(() => true, () => false);
  await hid.close(); await page.bringToFront();
  ok(waits === 0 && shown && alone, 'a tab opened again after an update waits its turn, starts at once when you look, and starts by itself (' + JSON.stringify({ waits, shown, alone }) + ')');

  // 5g. The long lists made with pauses are the same as in one go (2026-12-24, freezes on a big library).
  const lists = await page.evaluate(async () => {
    const links = Array.from({ length: 3000 }, (_, i) => (i % 5 ? 'https://www.site' + i % 700 + '.com/p/' + i : 'https://www.instagram.com/user' + i % 90 + '/p/abc' + i + '/'));
    const was = RS_STOLEN.items, txt = m => JSON.stringify(m instanceof Map ? [...m] : [...m]);
    const text = RS_STOLEN.text(links) + '# note\nnot a link\nsite1.com/a, https://site2.com/b\n', hid = '# note\nwww.a.com\nb.com/x\nA.com\n';
    const parse = JSON.stringify(await RS_STOLEN.parseSlow(text)) === JSON.stringify(RS_STOLEN.parse(text)) && JSON.stringify(await RS_LISTS.parseSlow(hid)) === JSON.stringify(RS_LISTS.parse(hid));
    RS_STOLEN.items = links; RS_STOLEN._ix = null; const a = RS_STOLEN.index(); RS_STOLEN._ix = null; const b = await RS_STOLEN.indexReady();
    const index = a !== b && ['pages', 'sites', 'accts'].every(k => txt(a[k]) === txt(b[k]));
    RS_STOLEN._ix = null; const p = RS_STOLEN.indexReady(); RS_STOLEN.items = links.slice(0, 10); const late = (await p).pages.size;
    RS_STOLEN.items = was; RS_STOLEN._ix = null;
    const c = (await FC.DB.all('clients'))[0].name, ids = l => l.map(x => x.id).sort().join();
    const x = await FC.DB.photosOf(c, 50), y = await FC.DB.by('photos', 'client', c);
    return { parse, index, late, n: x.length, photos: ids(x) === ids(y) };
  });
  ok(lists.parse && lists.index && lists.late === 10 && lists.n > 50 && lists.photos, 'long lists read with pauses are the same as in one go (' + JSON.stringify(lists) + ')');

  // 5h. Opening a copy never reads all of that client's photos, still shows the doubles, and is timed.
  await page.evaluate(() => { location.hash = '#found'; }); await page.waitForSelector('.crow'); await page.waitForTimeout(800);
  const pop = await page.evaluate(async () => {
    globalThis.PP_HEAVY_FROM = 0;
    const on = new Set([...document.querySelectorAll('.crow')].map(r => r.dataset.v)), c = FCD.copies.find(x => on.has(x.id) && x.photo), p = await FC.DB.get('photos', c.photo);
    const [q] = (await FC.DB.photosOf(p.client)).filter(x => x.id !== p.id && !x.doubleOf);
    p.doubleOf = null; q.doubleOf = p.id; await FC.DB.putMany('photos', [p, q]); FC.doublesDrop();
    let whole = 0; const of = FC.DB.photosOf, by = FC.DB.by;
    FC.DB.photosOf = (...a) => { whole++; return of(...a); }; FC.DB.by = (s, ...a) => { if (s === 'photos') whole++; return by(s, ...a); };
    FCD_STALE = true;   // Keep searching just saved something: the window opens from the list on screen all the same
    ACTS.openrow(c.id); await RENDER_P;
    const open = !!document.querySelector('#drawer');
    for (let i = 0; i < 60 && !/versions of this photo/.test((document.querySelector('#drawer') || {}).innerHTML || ''); i++) await new Promise(r => setTimeout(r, 100));
    const doubles = /You have 2 versions of this photo/.test((document.querySelector('#drawer') || {}).innerHTML || '');
    FC.DB.photosOf = of; FC.DB.by = by;
    const same = (await FC.doublesQuick(q)).map(x => x.id).sort().join() === (await FC.doublesOf(q)).map(x => x.id).sort().join();
    for (let i = 0; i < 60 && !((await chrome.storage.local.get('fcPerf')).fcPerf || {}).openCopy; i++) await new Promise(r => setTimeout(r, 100));
    return { open, doubles, whole, same, line: /Open a copy \(the compare window\): last/.test(await supportDetails()) };
  });
  ok(pop.open && pop.doubles && pop.whole === 0 && pop.same && pop.line, 'a copy opens without reading all the photos of its client, shows its doubles and is timed (' + JSON.stringify(pop) + ')');

  // 5i. A freeze is written down with the step behind it, and the support details name it.
  const froze = await page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 300));
    PP_STEP('a test step'); const t = performance.now(); while (performance.now() - t < 400) { /* busy on purpose */ } PP_STEP('after');
    let l = ''; for (let i = 0; i < 60 && !l; i++) { await new Promise(r => setTimeout(r, 100)); l = (await supportDetails()).split('\n').find(x => /a test step \d+ ms/.test(x)) || ''; }
    return l;
  });
  ok(/a test step [3-9]\d\d ms/.test(froze), 'the support details name the step that froze PageProof (' + froze.trim() + ')');
  const names = await page.evaluate(() => {   // in one go, so no background job of the page adds a step in between
    const wait = ms => { const t0 = performance.now(); while (performance.now() - t0 < ms) { /* busy on purpose */ } }, t = performance.now();
    PP_STEP('one'); wait(150); const a = performance.now(); wait(60); const b = performance.now(); PP_STEP('two'); wait(30);
    return [PP_STEP.during(a, b - 20)[0][0], PP_STEP.during(a, performance.now()).map(x => x[0]), PP_STEP.during(t - 1e6, t - 9e5)[0][0]];
  });
  ok(/^after "one" \(\d+ ms before\)$/.test(names[0]) && names[1].includes('just before "two"') && names[2] === 'the tab starting', 'a freeze nothing named says what ran right before or after it (' + JSON.stringify(names) + ')');

  // 5j. The first open of All copies in a new tab uses the tags kept from the last full read: the same
  // list, an answer given meanwhile is right, and the full read follows by itself (2026-12-24).
  await page.evaluate(async () => { globalThis.PP_READY_FROM = 0; state.open = ''; clearTimeout(FCR_T); FCR_T = 1; FCD_STALE = true; await loadFC(); await readySave(); });
  const flip = await page.evaluate(async () => { const c = FCD.copies.find(x => x.status === 'new' && !isSoc(x)); const o = await FC.DB.get('copies', c.id); o.status = 'licensed'; await FC.DB.put('copies', o); return c.id; });
  const tab = await ctx.newPage();
  await tab.addInitScript(() => { globalThis.PP_READY_FROM = 0; });
  tab.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await tab.goto(url('app.html#help')); await tab.bringToFront(); await tab.waitForFunction(() => typeof state !== 'undefined' && state.shown === 'help' && !FCD);
  const kept = await tab.evaluate(async id => {
    let full = 0; const own = RS_STOLEN.indexReady; RS_STOLEN.indexReady = (...a) => { full++; return own(...a); };
    location.hash = '#found'; for (let i = 0; i < 100 && !document.querySelector('.frow.crow'); i++) await new Promise(r => setTimeout(r, 50));
    const pick = d => new Map(d.copies.map(c => [c.id, JSON.stringify(FCR_KEYS.concat('status', 'photoName', 'clientName').map(k => c[k] ?? null)) + siteHidden(c)]));
    const first = !!FCD.kept, before = full, a = pick(FCD), rows = document.querySelectorAll('.frow.crow').length, status = FCD.copies.find(c => c.id === id).status;
    const soc = FCD.accts.size, own1 = FCD.ownerOf.size;
    for (let i = 0; i < 100 && FCD.kept; i++) await new Promise(r => setTimeout(r, 100));
    const b = pick(FCD); let off = 0, eg = ''; for (const [k, v] of b) if (a.get(k) !== v) { off++; eg = eg || [a.get(k), v].join(' // ').slice(0, 500); }
    return { first, before, after: full, rows, status, n: a.size, m: b.size, off, eg, soc: soc === FCD.accts.size, owners: own1 === FCD.ownerOf.size, kept: !!FCD.kept };
  }, flip);
  ok(kept.first && kept.before === 0 && kept.after > 0 && !kept.kept && kept.rows > 0 && kept.status === 'licensed' && kept.n === kept.m && kept.off <= 1 && kept.soc && kept.owners, 'a new tab shows All copies from the kept tags, then checks them (' + JSON.stringify(kept) + ')');

  // 5j2. Site owners opens from the kept tags too, Keep searching never waits for new progress numbers,
  // the mouse over the menu starts no full read, and an unchanged removed list is not saved again.
  const tab2 = await ctx.newPage();
  await tab2.addInitScript(() => { globalThis.PP_READY_FROM = 0; });
  tab2.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.evaluate(async () => {   // dated file names, so the damages have something to work out
    const ps = await FC.DB.getMany('photos', [...new Set(FCD.copies.map(c => c.photo))].slice(0, 200));
    await FC.DB.putMany('photos', ps.filter(Boolean).map((p, i) => ({ ...p, name: (1 + i % 12) + '.' + (1 + i % 28) + '.2' + (3 + i % 3) + ' ' + p.name })));
    clearTimeout(FCR_T); FCR_T = 1; FCD_STALE = true; await loadFC(); await readySave();
  });
  await tab2.goto(url('app.html#help')); await tab2.bringToFront(); await tab2.waitForFunction(() => typeof state !== 'undefined' && state.shown === 'help' && !FCD);
  const quick = await tab2.evaluate(async () => {
    const until = async f => { for (let i = 0; i < 150 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); };
    let full = 0; const own = RS_STOLEN.indexReady; RS_STOLEN.indexReady = (...a) => { full++; return own(...a); };
    warmFC(); await until(() => FCD); const warm = !!FCD.kept && full === 0;
    location.hash = '#owners'; await until(() => state.shown === 'owners'); const owners = !!FCD.kept && full === 0, a = [...FCD.ownerOf.keys()].sort().join();
    await until(() => !FCD.kept); const same = a === [...FCD.ownerOf.keys()].sort().join() && full > 0;
    // every copy's damages, worked out once per photo and folder, equal the slow way
    const regs = (await FC.meta.get('regs')) || {}; let dmg = 0, n = 0;
    for (const c of FCD.copies) { const p = FCD.photos.get(c.photo), pub = PP_CHECKS.pubDate(p); if (pub) n++; if (JSON.stringify(c.dmg) !== JSON.stringify(pub ? PP_CHECKS.damages(pub, regSync(p, regs), undefined, pdOf(c)) : null)) dmg++; }
    // progress numbers that never come back do not hold up the page
    await FC.coverage(); await FC.setKeep({}); const p = (await FC.DB.get('photos', [...FCD.photos.keys()][0])); await FC.DB.put('photos', p);
    location.hash = '#keep'; const keep = await until(() => state.shown === 'keep');
    const L = await healthLights();
    return { warm, owners, same, dmg, n, keep, lights: L.length, sign: L.filter(x => /^Signed in/.test(x[1])).length === SIGNIN.length, runs: L.some(x => /^Runs by itself/.test(x[1])), stats: L.some(x => x[1] === 'Stats') };
  });
  ok(quick.warm && quick.owners && quick.same && quick.dmg === 0 && quick.n > 0, 'Site owners opens from the kept tags, then reads in full, with the same damages (' + JSON.stringify(quick) + ')');
  ok(quick.keep && quick.lights > 15 && quick.sign && quick.runs && quick.stats, 'Keep searching opens, and every Health line is still there');
  const rej = await tab2.evaluate(async () => {
    const st = RS_DOCS.state, rt = RS_DOCS.readText; let writes = 0;
    const seen = c => { if (c.rsRejected) writes++; }; chrome.storage.onChanged.addListener(seen);
    const list = [{ url: 'https://a.example/1', pic: '' }, { url: 'https://b.example/2', pic: 'https://b.example/p.jpg', why: 'nomatch' }];
    let text = RS_REJECT.text(list); const set = chrome.storage.local.set; let sets = 0;
    api.storage.local.set = (o, ...r) => { if (o.rsRejected) sets++; return set.call(chrome.storage.local, o, ...r); };
    RS_DOCS.state = async () => 'granted'; RS_DOCS.readText = async () => text;
    await RS_REJECT.load(); const first = sets; await RS_REJECT.load(); await RS_REJECT.load(); const again = sets - first;
    text = RS_REJECT.text(list.slice(0, 1)); await RS_REJECT.load(); const changed = sets - first - again, n = RS_REJECT.items.length;
    RS_DOCS.state = st; RS_DOCS.readText = rt; api.storage.local.set = set.bind(chrome.storage.local); chrome.storage.onChanged.removeListener(seen);
    return { first, again, changed, n };
  });
  ok(rej.first === 1 && rej.again === 0 && rej.changed === 1 && rej.n === 1, 'the removed list is only saved again when it changed (' + JSON.stringify(rej) + ')');
  // 5j3. One date format for all damages, saved searches read a few at a time, Home shows its last numbers
  // while new ones are counted, and Health doesn't wait for Google Drive (2026-12-24).
  const fast = await tab2.evaluate(async () => {
    let made = 0; const own = Date.prototype.toLocaleDateString; Date.prototype.toLocaleDateString = function (...a) { made++; return own.apply(this, a); };
    const day = new Date(2021, 4, 9), r = PP_CHECKS.damages({ date: day }, { va: 'VA 1', date: '2021-06-01' }); Date.prototype.toLocaleDateString = own;
    const same = r.text.includes(new Date(2021, 5, 1).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })) && PP_CHECKS.fmt(day) === day.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) && PP_CHECKS.fmt(new Date(NaN)) === 'Invalid Date';
    for (const k of await RS_DB.keys('jobs')) await RS_DB.del('jobs', k);
    const t0 = Date.now(), mk = (id, i, kind) => RS_DB.put('jobs', id, { id, kind, created: new Date(t0 - i * 6e4).toISOString(), pics: [{}], selftest: i === 0 });
    for (let i = 0; i < 23; i++) await mk('rs' + (t0 - i * 6e4) + 'abc', i, i % 4 ? 'keep' : 'new');
    const ids = l => l.map(j => j.id).join(), slow = async (n, f) => ids((await RS_DB.all('jobs')).filter(f).sort((a, b) => b.created.localeCompare(a.created)).slice(0, n));
    const isNew = j => j.kind === 'new', real = j => !j.selftest;
    const all = ids(await RS_DB.list('jobs')) === ids(await RS_DB.all('jobs'));
    const a = ids(await RS_DB.recentJobs(3, isNew)) === await slow(3, isNew), b = ids(await RS_DB.recentJobs(9, real)) === await slow(9, real);
    await mk('old-name', 2.5, 'new'); const c = ids(await RS_DB.recentJobs(3, isNew)) === await slow(3, isNew);
    return { made, same, all, a, b, c };
  });
  ok(fast.made === 0 && fast.same && fast.all && fast.a && fast.b && fast.c, 'damages use one date format, and saved searches read in parts are the same ones (' + JSON.stringify(fast) + ')');
  const soft = await tab2.evaluate(async () => {
    const until = async f => { for (let i = 0; i < 100 && !f(); i++) await new Promise(r => setTimeout(r, 50)); return !!f(); };
    location.hash = '#help'; await until(() => state.shown === 'help'); await homeSum();
    const kept = (await chrome.storage.local.get('ppHomeSum')).ppHomeSum; await chrome.storage.local.set({ ppHomeSum: { ...kept, key: 'older', nNew: kept.nNew + 7 } });
    const own = FC.newShown; let go; const gate = new Promise(r => { go = r; }); FC.newShown = async (...a) => { await gate; return own(...a); };
    state.draw = { auto: false, keep: false }; const first = (await homeSumSoft()).nNew - kept.nNew;
    go(); await new Promise(r => setTimeout(r, 600)); FC.newShown = own; const then = (await homeSumSoft()).nNew - kept.nNew;
    const ask = FC.driveStateSoft; FC.driveStateSoft = () => new Promise(() => {}); const t = performance.now();
    const d = await healthDrive(true), quick = performance.now() - t < 1500 && d === await FC.driveState(false); FC.driveStateSoft = ask;
    return { first, then, quick };
  });
  ok(soft.first === 7 && soft.then === 0 && soft.quick, 'Home shows the last numbers, then the new ones, and Health does not wait for Google Drive (' + JSON.stringify(soft) + ')');
  await tab2.close(); await tab.bringToFront();

  // 5k. A real mouse click on a copy is timed, and a slow page says where its time went.
  await chromeClear(tab); await tab.locator('.frow.crow .cinfo, .frow.crow').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await tab.waitForSelector('#drawer', { timeout: 5000 }).catch(() => {});
  const real = await tab.evaluate(async () => {
    for (let i = 0; i < 60 && !((await chrome.storage.local.get('fcPerf')).fcPerf || {}).openCopy; i++) await new Promise(r => setTimeout(r, 100));
    PP_LAPS.start(); await new Promise(r => setTimeout(r, 60)); PP_LAPS.lap('a slow part'); await ppSlowOpen(900, PP_LAPS.end('the rest'));
    const d = (await supportDetails()).split('\n');
    return { open: !!document.querySelector('#drawer'), line: d.find(x => /Open a copy \(the compare window\)/.test(x)) || '', slow: d.find(x => /a slow part \d+ ms/.test(x)) || '' };
  });
  ok(real.open && real.line && /900 ms · All copies/.test(real.slow), 'a clicked copy is timed, and a slow page says where the time went (' + JSON.stringify(real) + ')');
  await tab.close(); await page.bringToFront();

  // 6. Pictures shrunk beside the page come out the same.
  const pic = await page.evaluate(async () => {
    const c = new OffscreenCanvas(1500, 900), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 1500, 900); g.addColorStop(0, '#123'); g.addColorStop(0.5, '#fa3'); g.addColorStop(1, '#28f'); x.fillStyle = g; x.fillRect(0, 0, 1500, 900); x.fillStyle = '#fff'; x.fillRect(200, 100, 300, 500);
    const blob = await c.convertToBlob({ type: 'image/png' }), w = new Worker('pic-worker.js');
    const ask = b => new Promise(r => { w.onmessage = e => r(e.data); w.postMessage({ id: 1, blob: b, max: 640 }); });
    const r = await ask(blob), bad = await ask(new Blob(['not a picture'])); w.terminate();
    return { w: r.w, h: r.h, bw: r.bmp.width, same: FC.lookOfPixels(r.px) === FC.lookOfBitmap(r.bmp), bad: !!bad.bad };
  });
  ok(pic.w === 1500 && pic.h === 900 && pic.bw === 640 && pic.same && pic.bad, 'a found picture shrunk beside the page is the same picture (' + JSON.stringify(pic) + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
