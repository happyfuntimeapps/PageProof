// Search speed picks (Ben, 2026-12-07): 1 Yandex and Bing go at their own speed on every pace,
// 2 a search site takes the next photo as soon as its own tab is done (the last photo's page
// reads carry on behind; a close-crop try asks for Google first), 3 the close-crop try runs on
// 1 in 5 empty photos, and on all of them for 30 days after one finds a copy. Made-up data only.
const { start } = require('./h.js');
process.env.NP = 20; process.env.NC = 5;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, ppHw: { choice: 'Strong' } });
  });

  // ---- 1. Yandex and Bing's own steps: only their lane moves when asked for it alone
  const f = await page.evaluate(async () => {
    await chrome.storage.local.remove(['fcLadder', 'fcRobotAt']);
    const k = await FC.keep(), H = 3600000, t0 = new Date(2026, 11, 7, 9, 0).getTime();
    await FC.ladder(k, t0);
    const a = await FC.ladder(k, t0 + H + 1000, ['f']), b = await FC.ladder(k, t0 + 2 * H + 2000, ['f']);
    await chrome.storage.local.set({ fcRobotAt: { yandex: t0 + 2 * H + 3000 } });
    const c = await FC.ladder(k, t0 + 2 * H + 4000, ['f']);
    return { a: [a.g.step, a.f.step], b: [b.g.step, b.f.step], c: [c.g.step, c.f.step], fl: FC.FLADDER };
  });
  ok(f.a.join() === '0,1' && f.b.join() === '0,2' && f.c.join() === '0,0' && f.fl.join() === '90,60,45,30', 'Yandex and Bing climb a step each calm hour on their own, Google stays put, a robot check drops them 2 steps ' + JSON.stringify(f));

  // ---- 3. close-crop turns
  const cr = await page.evaluate(async () => {
    await chrome.storage.local.remove('fcCrop');
    const r = [await FC.cropTurn({}, 0.1), await FC.cropTurn({}, 0.5), await FC.cropTurn({ crop: false }, 0.1)];
    await chrome.storage.local.set({ fcCrop: { tried: 3, found: 1, foundAt: Date.now() - 864e5 } });
    r.push(await FC.cropTurn({}, 0.9));
    await chrome.storage.local.set({ fcCrop: { tried: 3, found: 1, foundAt: Date.now() - 40 * 864e5 } });
    r.push(await FC.cropTurn({}, 0.9));
    return r;
  });
  ok(cr.join() === 'true,false,false,true,false', 'Close crop: 1 in 5, off when switched off, every empty photo for 30 days after a find ' + cr.join());

  // ---- Settings shows both rows (Steady), and their switches save
  await page.evaluate(async () => { await FC.setKeep({ pace: 'Steady' }); await chrome.storage.local.set({ fcCrop: { tried: 23, found: 0 } }); });
  await page.goto(url('app.html#keep?tab=settings')); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ f: (document.getElementById('fLadderBox') || {}).textContent || '', c: (document.getElementById('cropBox') || {}).textContent || '' }));
  ok(/Yandex and Bing speed/.test(st.f) && /1 photo every 90 s/.test(st.f) && /23 tries, 0 found a copy/.test(st.c) && /1 in 5/.test(st.c), 'Keep searching › Settings shows Yandex and Bing speed and the close-crop count ' + JSON.stringify(st).slice(0, 300));
  await page.click('[data-act="keepcrop"]'); await page.waitForTimeout(600);
  ok((await page.evaluate(async () => (await FC.keep()).crop)) === false, 'The close-crop switch turns it off');

  // ---- 2. the Keep searching tab frees a site's lane, and lends Google to a close crop only when no one has it
  await page.evaluate(async () => { await FC.setKeep({ on: true }); await chrome.storage.local.set({ fcPause: Date.now() }); });
  const r = await ctx.newPage();
  r.on('pageerror', e => { fails++; console.log('PAGEERROR runner', String(e).slice(0, 300)); });
  await r.goto(url('runner.html')); await r.waitForTimeout(2000);
  await r.evaluate(() => {
    tick = async () => {};                                 // the test drives it, no real searches
    const cur = n => ({ id: n, name: n + '.jpg', sub: '' });
    S.jobs = [{ id: 'a', engines: ['google', 'yandex', 'bing'], started: Date.now(), current: cur('a') }, { id: 'b', engines: ['yandex', 'bing'], started: Date.now(), current: cur('b') }];
  });
  const send = m => page.evaluate(msg => chrome.runtime.sendMessage(msg), m);
  await send({ type: 'fcLaneFree', job: 'b', engines: ['yandex', 'bing'] }); await r.waitForTimeout(300);
  const s1 = await r.evaluate(() => ({ act: activeJobs().map(j => j.id).join(), text: runningText('0 photos searched today') }));
  ok(s1.act === 'a' && /1 more photo is finishing/.test(s1.text), 'A photo whose sites are done only counts as finishing ' + JSON.stringify(s1));
  const ask1 = await send({ type: 'fcLaneAsk', job: 'b', engine: 'google' });
  ok(ask1 && ask1.ok === false, 'A close crop does not get Google while another photo is on Google');
  await send({ type: 'fcLaneFree', job: 'a', engines: ['google', 'yandex', 'bing'] }); await r.waitForTimeout(300);
  const lastG0 = await r.evaluate(() => S.lastG);
  const ask2 = await send({ type: 'fcLaneAsk', job: 'b', engine: 'google' });
  const s2 = await r.evaluate(() => ({ cropG: S.cropG, lastG: S.lastG }));
  const ask3 = await send({ type: 'fcLaneAsk', job: 'a', engine: 'google' });
  ok(ask2 && ask2.ok && s2.cropG === 'b' && s2.lastG > lastG0 && ask3 && !ask3.ok, 'Once Google is free, one close crop gets it, counted as a Google turn; nobody else meanwhile');
  await send({ type: 'fcLaneFree', job: 'b', engines: ['google'] }); await r.waitForTimeout(300);
  ok(await r.evaluate(() => S.cropG === null), 'The close crop hands Google back when done');
  await r.evaluate(() => { S.jobs = []; });

  // ---- 2b. the search page: a close crop left out when Google is busy (no answer = busy)
  const rs = await ctx.newPage();
  rs.on('pageerror', e => { fails++; console.log('PAGEERROR rs', String(e).slice(0, 300)); });
  await rs.goto(url('revsearch.html?job=none')); await rs.waitForTimeout(800);
  const c2 = await rs.evaluate(async () => {
    job = { id: 'zz-none', kind: 'keep', auto: true, engines: ['google'], pics: [{ i: 0, name: 'x.jpg', links: [], runs: { google: { state: 'done' } }, cropOk: true }] };
    let ingests = 0; maybeIngest = () => { ingests++; };
    await cropRun(job.pics[0]);
    return { crop: job.pics[0].crop, ingests, g: job.pics[0].runs.google.state };
  });
  const tm = await rs.evaluate(async () => {
    const n = Date.now();
    statEngine({ engine: 'google', p: { runs: { google: { count: 3 } } }, start: n - 22000, marks: [n - 20000, n - 17000, n - 12000, n - 6000], tm: { read: 7000, read1: 3000 } }, 'done');
    await PP_STATS.flush();
    const D = (await PP_STATS.all()).days[PP_STATS.dayKey()], T = k => D.t['eng.google.step.' + k];
    return { open: T('open').s, pages: T('pages').s, read: T('read').s, rest: T('rest').s, n: D.c['eng.google.step.pageN'] };
  });
  ok(Math.abs(tm.open - 2000) < 300 && Math.abs(tm.pages - 11000) < 300 && tm.read === 7000 && Math.abs(tm.rest - 2000) < 300 && tm.n === 4, 'Google step times: page opens, moving between pages, waiting and scrolling, reading ' + JSON.stringify(tm));
  ok(c2.crop === 'skip' && c2.ingests === 1 && c2.g === 'done', 'The search page leaves the close crop out when Google is not free ' + JSON.stringify(c2));

  // ---- Google: PageProof's Lens tabs are left alone while Google loads them (the early jump to Exact matches is off)
  await ctx.route(/^https:\/\/www\.google\.com\//, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>google test page</body></html>' }));
  const g = await ctx.newPage();
  await g.goto('https://www.google.com/start'); await g.waitForTimeout(300);
  await page.evaluate(async () => { const [t] = await chrome.tabs.query({ url: 'https://www.google.com/start' }); await chrome.storage.session.set({ ['rsTab:' + t.id]: 'job1' }); });
  await g.goto('https://www.google.com/search?vsrid=abc&lns_mode=un').catch(() => {}); await g.waitForTimeout(1500);
  const moved = g.url();
  const g2 = await ctx.newPage();                       // a tab that is not PageProof's: left alone
  await g2.goto('https://www.google.com/search?vsrid=abc&lns_mode=un'); await g2.waitForTimeout(1500);
  // 2026-12-10: switched off (changing the address mid-load made Google drop the search on a coworker's Chrome).
  ok(!/udm=/.test(moved) && !/udm=/.test(g2.url()), 'Lens tabs are never re-addressed while Google loads them (Google dropped the search on Chrome) (' + moved + ' | ' + g2.url() + ')');

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
