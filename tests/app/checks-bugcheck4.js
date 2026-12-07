// Bug check 4 (2026-12-07):
//  1. A Breaking News day finished after a robot check keeps the earlier run's "Check by hand"
//     articles (and Google's listed articles), so that client never gets a wrong No Image Found row.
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

  // ---- 1. Breaking News: Check by hand survives finishing the day
  const b = await page.evaluate(() => {
    const art = 'https://news.example/2026/12/01/story-one/';
    const cur = { day: '2026-12-01', entered: {}, left: [], clients: {
      'Pat Sample': { sites: ['news.example', 'other.example'], arts: [], google: 3, gMiss: ['other.example'], unread: [{ url: art, title: 'Story one' }], listed: [{ url: 'https://news.example/x/', title: 'X' }] } } };
    // The run that finished the day searched only other.example and opened nothing new for her.
    const d = { day: '2026-12-01', entered: {}, left: [], clients: { 'Pat Sample': { sites: ['news.example', 'other.example'], arts: [], google: 3, gMiss: [], sugg: [] } } };
    PP_NEWS.keepReview(d, cur);
    const rows = PP_NEWS.rowsOf(d, []);
    // A later run that did open the article: it is no longer "Check by hand".
    const d2 = { day: '2026-12-01', entered: {}, left: [], clients: { 'Pat Sample': { sites: ['news.example'], arts: [], google: 3, gMiss: [], sugg: [], listed: [{ url: art + '?utm_source=x', title: 'Story one' }] } } };
    PP_NEWS.keepReview(d2, cur);
    return { unread: (d.clients['Pat Sample'].unread || []).length, listed: (d.clients['Pat Sample'].listed || []).length, none: rows.some(r => r.statuses.includes('none')), unread2: (d2.clients['Pat Sample'].unread || []).length };
  });
  ok(b.unread === 1 && b.listed === 1, 'finishing the day keeps the earlier Check by hand and listed articles ' + JSON.stringify(b));
  ok(!b.none, 'so that client gets no No Image Found row');
  ok(b.unread2 === 0, 'an article read later is no longer Check by hand');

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
