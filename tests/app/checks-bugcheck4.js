// Bug check 4 (2026-12-07):
//  2. Catching up after a search site's rest leaves out "Skip for now" photos and clients whose
//     searching is turned off, like the normal line does.
// Made-up names only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);

  // ---- 2. Catching up: Skip for now and switched-off clients wait
  const o = await page.evaluate(async () => {
    await FC.DB.putMany('clients', [{ name: 'Dana Example', searching: true }, { name: 'Lee Sample', searching: false }]);
    await FC.DB.putMany('photos', [
      { id: 'd:Dana Example/a.jpg', client: 'Dana Example', name: 'a.jpg' },
      { id: 'd:Dana Example/b.jpg', client: 'Dana Example', name: 'b.jpg' },
      { id: 'd:Lee Sample/c.jpg', client: 'Lee Sample', name: 'c.jpg' }]);
    const t = Date.now() - 3600000;
    await chrome.storage.local.set({ fcOwed: { 'd:Dana Example/a.jpg': { e: ['google'], at: t + 2 }, 'd:Dana Example/b.jpg': { e: ['google'], at: t + 3 }, 'd:Lee Sample/c.jpg': { e: ['google'], at: t + 1 } } });
    await FC.skipForNow('d:Dana Example/a.jpg');
    const n = await FC.owedNext(['google']);
    return { id: n && n.p.id, kept: Object.keys((await chrome.storage.local.get('fcOwed')).fcOwed).length };
  });
  ok(o.id === 'd:Dana Example/b.jpg', 'catching up skips a Skip for now photo and a client that is switched off ' + JSON.stringify(o));
  ok(o.kept === 3, 'they stay owed for later');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
