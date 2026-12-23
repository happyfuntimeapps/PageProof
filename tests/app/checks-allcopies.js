// All copies review (2026-12-03, Ben's picks 1-13 and 15): sure matches before Maybes, starred
// clients first, To send to legal with one button per row, a readable pick bar and Pick all, no
// empty claim line, one match chip, no How it's used column, the hidden countries line, quick
// filters, Roomy / Compact inside Columns, key letters and the weak Maybe count in the panel,
// Removed by you / PageProof, and the filters as one row of pill buttons.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1600, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(3000);

  // 1: inside each client, no Maybe comes before a sure copy (Best claims first).
  const order = await page.evaluate(() => [...document.querySelectorAll('.clist')].filter(l => l.dataset.for !== 'weak').map(l => [...l.querySelectorAll('.frow')].map(r => (FCD.copies.find(x => x.id === r.dataset.v) || {}).match === 'maybe' ? 'm' : 's').join('')));
  ok(order.length > 2 && order.every(o => !/m.*s/.test(o)), 'Sure copies come before Maybes in every client (' + order.slice(0, 4).join(' ') + ')');
  const wantSep = order.some(o => /sm/.test(o));
  ok((await page.locator('.maybesep').count() > 0) === wantSep, 'A quiet line says where the Maybes start' + (wantSep ? '' : ' (none needed here)'));
  // 2: starred clients first, with the two labels.
  const heads = await page.evaluate(() => [...document.querySelectorAll('.cbody > .ghead.chead, .cbody > .gsect')].map(h => h.classList.contains('gsect') ? '#' + h.textContent : (FCD.clients.get(h.dataset.v.slice(3)) || {}).priority ? '*' : '-'));
  const firstRest = heads.indexOf('-'), lastStar = heads.lastIndexOf('*');
  ok(heads[0] === '#★ Priority clients first' && lastStar >= 0 && firstRest > lastStar && heads.includes('#Everyone else, A to Z'), 'Starred clients sit at the top under their own label (' + heads.slice(0, 8).join(' ') + ')');
  // 5, 6, 9: rows.
  const row = await page.evaluate(() => { const rs = [...document.querySelectorAll('.clist .frow')]; const c = r => FCD.copies.find(x => x.id === r.dataset.v);
    return { maybeTag: rs.filter(r => c(r).match === 'maybe' && /Maybe the same/.test(r.querySelector('.l1').textContent)).length,
      maybeChip: rs.filter(r => c(r).match === 'maybe').every(r => /^Maybe/.test(r.querySelector('.cc-pct .mpill').textContent.trim())),
      sameChip: rs.filter(r => c(r).match === 'same' && c(r).pct >= 0).every(r => /^Same · \d+%$/.test(r.querySelector('.cc-pct .mpill').textContent.trim())),
      emptyClaim: rs.filter(r => { const e = r.querySelector('.cstr'); return e && !c(r).claim.why.length; }).length,
      use: document.querySelectorAll('.frow .cc-use, #colHead .cc-use').length };
  });
  ok(row.maybeTag === 0 && row.maybeChip && row.sameChip, 'One match chip: green "Same · 91%", yellow "Maybe · 62%", no separate Maybe tag');
  ok(row.emptyClaim === 0, 'No "Weak claim" line when nothing is known');
  ok(row.use === 0, 'No How it\'s used column (it can be turned on in Columns)');
  // 7, 8: hidden countries line and quick filters.
  const top = await page.evaluate(() => ({ ctry: (document.querySelector('.ctryline') || {}).textContent || '', qf: [...document.querySelectorAll('.qfrow:not(.rmby) .qf')].map(q => q.textContent.trim()) }));
  ok(/copies? from other countries (is|are) hidden/.test(top.ctry) && /Show them/.test(top.ctry), 'A line says how many copies other countries hide: ' + top.ctry.trim());
  ok(top.qf.every(t => !/ 0$/.test(t)) && !top.qf.some(t => /Copied onto their site/.test(t)), 'No quick filter at 0 and no "Copied onto their site" (' + top.qf.join(' | ') + ')');
  // 10: Roomy / Compact inside Columns, not on the toolbar.
  ok(await page.locator('.toolbar > .denseseg').count() === 0 && await page.locator('[data-dd="cols"] .denseseg button').count() === 3, 'Large / Roomy / Compact sit inside the Columns menu');
  await page.locator('[data-dd="cols"] summary').click(); await page.locator('[data-dd="cols"] [data-act="fdense"][data-v="1"]').click(); await page.waitForTimeout(800);
  ok(await page.locator('.cbody.dense').count() === 1, 'Compact from the Columns menu works');
  await page.locator('[data-dd="cols"] summary').click(); await page.locator('[data-dd="cols"] [data-act="fdense"][data-v="0"]').click(); await page.waitForTimeout(800);
  // 4: Pick all, and a pick bar with dark words on its white bar.
  await page.locator('[data-act="gpick"]').first().click(); await page.waitForTimeout(600);
  const pb = await page.evaluate(() => { const n = (GROUP_IDS.values().next().value || []).length; const b = document.querySelector('.bulk.float'); const bb = b && b.querySelector('.bb[data-v="removed"]');
    const lum = s => { const m = s.match(/\d+(\.\d+)?/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]); };
    return { n, t: b ? b.querySelector('b').textContent : '', fg: bb ? lum(getComputedStyle(bb).color) : -1, bg: b ? lum(getComputedStyle(b).backgroundColor) : -1 }; });
  ok(pb.n > 1 && pb.t === pb.n + ' picked', 'Pick all picks every copy of the client (' + pb.t + ')');
  ok(pb.fg >= 0 && Math.abs(pb.bg - pb.fg) > 100, 'The pick bar\'s words stand out from the bar (' + Math.round(pb.fg) + ' on ' + Math.round(pb.bg) + ')');
  await page.locator('[data-act="clearpick"]').click(); await page.waitForTimeout(500);
  // 11, 12: the panel.
  await page.locator('.clist .frow').first().click(); await page.waitForTimeout(1500);
  const pan = await page.evaluate(() => ({ keys: [...document.querySelectorAll('.dans .akey')].map(k => k.textContent).join(''), nav: (document.querySelector('#drawer .cp-nv .num') || {}).title || '', weak: WEAK_OUT }));
  ok(pan.keys === 'YLNC→', 'The answer buttons show their keys (' + pan.keys + ')');
  ok(pan.weak > 0 && new RegExp('then ' + pan.weak + ' weak Maybe').test(pan.nav), 'Pointing at the count in the window says where the weak Maybes are: ' + pan.nav.trim());
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  // 15: the filters are one row of pill buttons.
  await page.locator('[data-act="togglefilters"]').first().click(); await page.waitForTimeout(800);
  ok(await page.locator('.fpanel select[data-act="fsel"]').count() === 0 && await page.locator('.fpanel .fpdd [data-dd]').count() >= 8, 'Filters are pill buttons, no grey boxes');
  const cl = await page.evaluate(() => [...FCD.clients.keys()][1]);
  await page.locator('[data-dd="fClient"] summary').click(); await page.locator(`[data-dd="fClient"] .ddm button[data-v="fClient|${cl}"]`).click(); await page.waitForTimeout(1000);
  ok(await page.evaluate(n => state.fClient === n && [...document.querySelectorAll('.clist .frow')].every(r => (FCD.copies.find(x => x.id === r.dataset.v) || {}).clientName === n), cl), 'Picking a client in the Client pill shows only that client');
  await page.locator('[data-act="unfilter"][data-v="all"]').click(); await page.waitForTimeout(800);
  // 3 (changed 2026-12-16, Ben): no To send to legal tab any more; marking Stolen means it went to legal.
  ok(await page.locator('.ansbar [data-v="Not finished"]').count() === 0, 'There is no To send to legal tab');
  // 13: Removed by you / PageProof.
  await page.evaluate(async () => { const c = FCD.copies.find(x => x.status === 'new'); await FC.answer([c.id], 'removed', { removedBy: 'weakmaybe' }); dropFC(); });
  await page.locator('.ansbar [data-v="Removed"]').click(); await page.waitForTimeout(1500);
  const rb = await page.evaluate(() => [...document.querySelectorAll('.rmby .qf')].map(q => q.textContent.trim()));
  ok(rb.length === 3 && /^PageProof \d+/.test(rb[2]) && +rb[2].match(/\d+/)[0] >= 1, 'Removed by: ' + rb.join(' | '));
  await page.locator('[data-act="frmby"][data-v="pp"]').click(); await page.waitForTimeout(1000);
  ok(await page.evaluate(() => { const rs = [...document.querySelectorAll('.clist .frow')]; return rs.length > 0 && rs.every(r => (FCD.copies.find(x => x.id === r.dataset.v) || {}).removedBy); }), 'By PageProof shows only what PageProof removed');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
