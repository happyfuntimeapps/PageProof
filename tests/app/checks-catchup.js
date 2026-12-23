// Catching up after a rest (4.126, Ben's picks 1-5, 2026-12-03): a photo searched while a search
// site rested owes that site a search. Keep searching gives owed photos every other turn on that
// site, big searches go back in the line once the rest is over, and the Search sites card and
// Health say how many are left.
const fs = require('fs');
const path = require('path');
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 6;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
const RUN = X('runner.js'), RV = X('revsearch.js');
// Wiring that needs a real search to see.
ok(/if \(!lane && !S\.lastCatchG\) \{ owed = await catchUp\(\['google'\]\)/.test(RUN) && /if \(lane\) S\.lastCatchG = !!owed;/.test(RUN), 'Google catch-up takes every other turn');
ok(/if \(!lane && S\.lastCatchG\) \{ owed = await catchUp/.test(RUN), 'when nothing else is due, catch-up takes the turn');
ok(/if \(!lane && !S\.lastCatchF\) \{ owed = await catchUp\(fastE\)/.test(RUN), 'Yandex and Bing catch up too');
ok(/const engines = their \? their\.engines : owed \? owed\.engines :/.test(RUN), 'a catch-up search only uses the sites the photo owes');
ok(/rememberRestRetry\(t\.engine\);\n    giveUp\(t\.engine\);/.test(RV) && /rememberRestRetry\(t\.engine\);\n  giveUp\(t\.engine\);/.test(RV), 'a big search remembers a site that was rested (robot check or blank page)');
ok(/await restRetryDue\(\)/.test(RUN) && /run\.state = 'wait'; delete run\.why; p\.ingested = false;/.test(RUN) && /job\.restRetry \|\| 0\) >= \(job\.bigTest \|\| job\.fewer \? 20 : 3\)/.test(RUN) && /job\.stoppedAt/.test(RUN), 'the pinned tab sends it back once the rest is over (at most 3 times, 20 for a Big shoots test or a client test, never after Stop)');
ok(/p\.runs\[e\]\.state = 'wait'; p\.ingested = false;/.test(RV), 'Search the rest adds the new finds of photos already added');
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  const r = await page.evaluate(async () => {
    const all = (await FC.DB.all('photos')).filter(p => !p.gone && !p.movedTo && !p.stopped);
    const [a, b, c] = all;
    const pic = p => ({ fcId: p.id, name: p.name, hash: p.hash });
    // Searched once before, with every site.
    for (const p of [a, b, c]) await FC.ingest(pic(p), [], 'Keep searching', { engines: ['google', 'yandex', 'bing'] });
    const none = await FC.owedCounts();
    // Google rests: a and b are searched again on Yandex and Bing only.
    await api.storage.local.set({ fcRest: { google: Date.now() + 3600000 } });
    await FC.ingest(pic(a), [], 'Keep searching', { engines: ['yandex', 'bing'] });
    await FC.ingest(pic(b), [], 'the daily batch', { engines: ['yandex', 'bing'] });
    await api.storage.local.set({ fcRest: {} });
    // c is searched on Yandex and Bing only while Google is NOT resting (the normal quick lane): owes nothing.
    await FC.ingest(pic(c), [], 'Keep searching', { engines: ['yandex', 'bing'] });
    const owed = await FC.owedCounts();
    const first = await FC.owedNext(['google']);
    const notYB = await FC.owedNext(['yandex', 'bing']);
    const skipA = await FC.owedNext(['google'], new Set([a.id]));
    // a gets its Google search: no longer owed.
    await FC.ingest(pic(a), [], 'Keep searching', { engines: ['google'] });
    const after = await FC.owedCounts();
    const pa = await FC.DB.get('photos', a.id);
    return { none, owed, first: first && first.p.id === a.id && first.engines.join(), notYB, skipA: skipA && skipA.p.id === b.id, after, paOwe: pa.owe || null };
  });
  ok(r.none.google === 0 && r.none.yandex === 0, 'a full search owes nothing');
  ok(r.owed.google === 2 && r.owed.yandex === 0 && r.owed.bing === 0, 'two photos searched while Google rested owe Google (not the normal Yandex/Bing lane) ' + JSON.stringify(r.owed));
  ok(r.first === 'google', 'the oldest owed photo comes first, for Google only');
  ok(r.notYB === null, 'Yandex and Bing owe nothing here');
  ok(r.skipA, 'a photo already being searched is passed over');
  ok(r.after.google === 1 && r.paOwe === null, 'once Google searches it, the photo owes nothing');
  // Pick 4: the Search sites card and Health say it.
  await page.evaluate(async () => { await api.storage.local.set({ fcKeep: { ...(await FC.keep()), on: true } }); });
  await page.goto(url('app.html#keep')); await page.waitForTimeout(1800);
  ok(/Catching up: 1 photo missed while it rested/.test(await page.textContent('body')), 'the Search sites card says Google is catching up');
  await page.goto(url('app.html#health')); await page.waitForTimeout(1800);
  ok(/Catching up after rests/.test(await page.textContent('body')) && /Google Lens 1 photos were searched while that site rested/.test(await page.textContent('body')), 'Health lists what is left to catch up');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
