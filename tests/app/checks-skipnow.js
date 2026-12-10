// Skip for now (2026-12-02, Ben): Keep searching › Now has a Skip button on the photo being
// searched. It leaves that photo out of the line for an hour (it stays due, so it comes back),
// and is not the same as Stop searching this photo (for good).
const { start } = require('./h.js');
process.env.NP = 120; process.env.NC = 20;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  const p = await page.evaluate(async () => {
    FC.resetQueue(); await FC.buildQueue();
    const [p] = await FC.next(1);
    const fake = { state: 'running', text: 'Searching one photo.', beat: Date.now() + 600000, current: { id: p.id, name: p.name, sub: (p.client || '') + ' · on Google', thumb: '' } };
    await api.storage.local.set({ fcStatus: fake, fcKeep: { ...(await FC.keep()), on: true } });
    return { id: p.id, name: p.name };
  });
  await page.goto(url('app.html#keep')); await page.waitForTimeout(1800);
  const btn = page.locator('#keepNow .klane2[data-lane="g"] [data-act="keepskip"]');
  ok(await btn.count() === 1, 'Now tab shows a Skip button on the photo being searched');
  ok(/Skip for now/.test(await btn.textContent().catch(() => '')), 'It says Skip for now');
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(800); }
  const r = await page.evaluate(async id => {
    FC.resetQueue();
    const g = (await api.storage.local.get('fcSkipLater')).fcSkipLater || {};
    const p = await FC.DB.get('photos', id);
    return { until: g[id] || 0, inLine: (await FC.next(200)).some(x => x.id === id), stopped: !!p.stopped, later: await FC.laterIds(), backLater: !(await FC.laterIds(Date.now() + 2 * 3600000)).includes(id) };
  }, p.id);
  ok(r.until > Date.now() + 50 * 60000 && r.until < Date.now() + 70 * 60000, 'Skipped for about an hour');
  ok(!r.inLine, 'Skipped photo is left out of the search line for now');
  ok(!r.stopped, 'Skipped photo is NOT stopped for good');
  ok(r.backLater, 'After the hour it is back in the line');
  ok(/Skipped for now/.test(await page.textContent('body')), 'Toast says it was skipped for now');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
