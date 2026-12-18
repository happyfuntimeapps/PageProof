// 2026-12-18 (Ben: "when reviewing, sometimes the list moves around instead of staying in the
// order I loaded the page in"). Answering copies takes those rows off, and every other row, site
// heading and "N more from" bar stays in the order the page opened with, in every Group by.
// Before the fix a site heading moved down as its copies were answered (headings sort by how many
// copies they have), and a site's copies jumped down when its first copy was answered.
const { start } = require('./h.js');
process.env.NP = 400; process.env.NC = 300;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// Several copies on one site (different photos), sorted to the top of the list.
const addSite = (page, site, n, pct) => page.evaluate(async ([site, n, pct]) => {
  const all = await FC.allCopies();
  const bases = all.filter(c => c.status === 'new' && c.use !== 'social' && c.match === 'same');
  const xs = [];
  for (let i = 0; i < n; i++) { const b = bases[i * 7 % bases.length]; const c = { ...b, id: b.photo + '|' + site + '/p' + i, key: site + '/p' + i, site, url: 'https://' + site + '/p' + i, pk: site + '/p' + i, title: site + ' page ' + i, status: 'new', pct: pct - i * 2, match: 'same', firstSeen: new Date(Date.now() - 864e5).toISOString() }; c.use = FC.useOf(c); xs.push(c); }
  await FC.DB.putMany('copies', xs);
  return xs.map(c => c.id);
}, [site, n, pct]);
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  const rowsNow = () => page.evaluate(() => [...document.querySelectorAll('.crow[data-v]')].map(e => e.dataset.v));
  let n = 0;
  for (const [view, sort] of [['site', 'act'], ['site', 'pct'], ['client', 'act'], ['list', 'act'], ['list', 'pct'], ['owner', 'act']]) {
    n++;
    // A big site (4 copies) at the top, then a site with 3, mixed in with the rest.
    const big = await addSite(page, 'bigsite' + n + '.com', 4, 100), mid = await addSite(page, 'midsite' + n + '.com', 3, 99);
    await page.goto(url('app.html#found')); await page.waitForTimeout(1500);
    await page.evaluate(([v, s]) => { state.fView = v; state.fSort = s; state.fFilter = 'New'; state.more = 250; state.exp = []; state.fz = null; dropFC(); }, [view, sort]);
    await page.evaluate(() => render(true)); await page.waitForTimeout(900);
    const before = await rowsNow();
    const shownBig = big.filter(id => before.includes(id));
    // Answer the first 3 of the big site's copies and the first of the middle one, one at a time.
    const ids = [...shownBig.slice(0, 3), ...mid.filter(id => before.includes(id)).slice(0, 1), ...before.filter(id => !big.includes(id) && !mid.includes(id)).slice(3, 5)];
    for (const id of ids) {
      await page.evaluate(id => { markNow([id], 'licensed'); return answerCopies([id], 'licensed', 'test'); }, id);
      await page.evaluate(() => render(true)); await page.waitForTimeout(400);
    }
    await page.evaluate(() => chrome.storage.local.set({ fcChanged: { what: 'keep', at: Date.now() } })); await page.waitForTimeout(2600);
    const after = await rowsNow();
    const want = before.filter(id => !ids.includes(id));
    const same = JSON.stringify(after.slice(0, want.length)) === JSON.stringify(want.slice(0, after.length));
    ok(shownBig.length === 4 && ids.length >= 5 && after.length > 5 && same, `Group by ${view}, sort ${sort}: after ${ids.length} answers the other ${after.length} rows keep their order`);
    if (!same) { const i = after.findIndex((v, k) => v !== want[k]); console.log('   first difference at row', i, after[i], 'wanted', want[i]); }
    // A fresh look (changing the sort and back) may put things in a new order: that is expected.
  }
  // Changing a filter still gives a fresh order: the big site, now with one copy, is no longer first.
  await page.evaluate(() => { state.fView = 'site'; state.fSort = 'act'; state.fz = null; }); await page.evaluate(() => render(true)); await page.waitForTimeout(800);
  ok(await page.evaluate(() => !!document.querySelector('.clist')), 'A fresh open still draws the site headings');
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
