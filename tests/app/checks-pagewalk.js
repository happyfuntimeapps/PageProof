// Page walk (picks 1, 3-10): Home client lines, menu headings, How it works folds, same frame for
// frame pages, client page shared tags + no "All done null", Health list + menu number,
// All copies Roomy / Compact, Keep searching Turn on button, the zoom lens.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '30';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const go = async (r, ms = 2200) => { await page.goto(url('app.html#' + r)); await page.reload(); await page.waitForTimeout(ms); };

  // 1 Home: one slim line per client
  await go('home', 3000);
  // 2026-12-10 Home redesign (Ben): the Clients board left Home; the clients with the most new
  // copies sit in a small table in Answer new copies, and every client is on the Clients page.
  ok(!(await page.$('#hBoard')) && await page.locator('#homeClients .hwtbl tbody tr').count() > 0, 'Home: no Clients board, a small client table instead');

  // 3 menu headings
  await go('found', 3000);
  const heads = await page.$$eval('.side .subs .subh', s => s.map(x => x.textContent));
  ok(heads.join('|') === 'Answer|Find more|Look up', 'Copies found menu headings: ' + heads.join(' | '));

  // 4 Roomy / Compact
  const h1 = await page.evaluate(() => { const r = document.querySelector('.cbody .crow:not(.calmhdr)'); return r ? r.getBoundingClientRect().height : 0; });
  await page.click('[data-dd="view"] summary'); await page.click('[data-dd="view"] [data-act="fdense"][data-v="1"]'); await page.waitForTimeout(1200);   // Roomy / Compact live in the View window (Columns before)
  const d = await page.evaluate(async () => { const r = document.querySelector('.cbody .crow:not(.calmhdr)'); return { h: r ? r.getBoundingClientRect().height : 0, dense: !!document.querySelector('.cbody.dense'), name: (e => !!e && getComputedStyle(e).display !== 'none' && !!e.textContent.trim())(document.querySelector('.cbody.dense .srows .fl .dname')), why: document.querySelectorAll('.cbody.dense .mwhy').length, saved: (await chrome.storage.local.get('fcDense')).fcDense }; });
  ok(d.dense && d.name && d.why === 0 && d.saved === true && d.h < h1, `Compact: smaller rows (${Math.round(h1)} -> ${Math.round(d.h)} px), file name beside the address, no Why Maybe line, remembered`);
  await go('found', 2500);
  ok(await page.locator('.cbody.dense').count() === 1, 'Compact stays after reopening');
  await page.click('[data-dd="view"] summary'); await page.click('[data-dd="view"] [data-act="fdense"][data-v="0"]'); await page.waitForTimeout(1000);   // Roomy / Compact live in the View window (Columns before)
  ok(await page.locator('.cbody.dense').count() === 0, 'Roomy brings the big rows back');

  // 7 How it works folds after the first visit
  await go('credit?tab=clients', 2500);
  const c1 = await page.evaluate(() => ({ card: !!document.getElementById('creditHow'), line: !!document.querySelector('.howline[data-how="credit"]') }));
  await go('credit?tab=clients', 2500);
  const c2 = await page.evaluate(() => ({ card: !!document.getElementById('creditHow'), line: !!document.querySelector('.howline[data-how="credit"]') }));
  ok(c1.card && !c1.line && !c2.card && c2.line, 'Credit search: How it works shows the first time, then folds to one line');
  await page.click('.howline[data-how="credit"] [data-act="howshow"]'); await page.waitForTimeout(800);
  ok(await page.locator('#creditHow').count() === 1, 'Show opens the card again');

  // 9 client page: no "All done null", shared tags once
  await page.evaluate(async () => { const c = (await FC.DB.all('clients'))[0]; state.phClient = c.name; });
  await page.evaluate(() => { location.hash = 'photos'; }); await page.waitForTimeout(2500);
  const ph = await page.evaluate(() => ({ txt: document.getElementById('view').innerText, cards: [...document.querySelectorAll('.clgrp')].map(g => ({ head: !!g.querySelector('.clgh .rgc'), chips: g.querySelectorAll('.pcard .rgc').length })) }));
  ok(!/null/.test(ph.txt), 'Client page never says "null"');
  ok(ph.cards.length > 0 && ph.cards.every(g => g.head), 'Every folder line carries its number');

  // 10 Health list + menu number
  await go('health', 3000);
  const hl = await page.evaluate(() => ({ n: +((document.querySelector('.sx-tabwarn') || {}).textContent || 0), rows: document.querySelectorAll('#sxHealthBar .sx-barrow').length, nav: ((document.querySelector('.side a[href="#health"] .sx-navdot') || {}).dataset || {}).n }));
  ok(hl.n < 2 || hl.rows === hl.n, `Health: every problem on its own line (${hl.rows} of ${hl.n})`);
  ok(!hl.n || hl.nav === String(hl.n), 'Settings menu shows the number: ' + hl.nav);

  // 6 Keep searching off
  await page.evaluate(async () => { await FC.setKeep({ on: false }); });
  await go('keep', 2800);
  ok(await page.locator('#keepGo [data-act="keepturnon"]').count() === 1, 'Keep searching off: a big Turn on button');
  ok(await page.locator('#keepTiles .kt2.kzero').count() >= 1, 'Empty tiles step back while it is off');
  await page.click('[data-act="keepturnon"]'); await page.waitForTimeout(1500);
  ok(await page.evaluate(async () => (await FC.keep()).on === true), 'The button turns Keep searching on');
  await page.evaluate(async () => { await FC.setKeep({ on: false }); });

  // 5 zoom lens
  await go('found?start=1', 3500);
  const at = await page.evaluate(() => { const p = document.querySelector('#drawer .pair > .frame > img'); if (!p) return null; const r = p.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (at) {
    await page.mouse.move(at.x, at.y); await page.waitForTimeout(300);
    const L = await page.evaluate(() => [...document.querySelectorAll('#drawer .pair .loupe')].filter(l => !l.hidden).map(l => l.lastChild.textContent));
    ok(L.length === 2 && L.every(x => x === '3×'), 'The copy window: a 3x lens on both pictures');
    await page.mouse.wheel(0, -100); await page.waitForTimeout(200);
    ok(await page.evaluate(() => PP_LOUPE.state.z === 4), 'Scrolling zooms more');
    await page.keyboard.down('z'); await page.mouse.move(5, 5); await page.waitForTimeout(200);
    ok(await page.evaluate(() => [...document.querySelectorAll('.loupe')].filter(l => !l.hidden).length === 2), 'Holding Z keeps the lens when you move away');
    await page.keyboard.up('z'); await page.mouse.move(6, 6); await page.waitForTimeout(200);
    ok(await page.evaluate(() => [...document.querySelectorAll('.loupe')].filter(l => !l.hidden).length === 0), 'Letting go hides it');
  } else ok(false, 'The copy window shows two pictures');

  // 8 same frame: the New search frame's cards line up with All copies
  await go('search', 3000);
  const fx = await page.evaluate(() => { const f = document.querySelector('#view iframe.tool'); return f ? getComputedStyle(f).paddingLeft : 'none'; });
  ok(fx === '0px', 'Frame pages have no extra 16 px inside the frame: ' + fx);

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All page walk checks passed');
  process.exit(fails ? 1 : 0);
})();
