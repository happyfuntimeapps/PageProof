// The calm look, step 10: Home. Number-first tiles, no Start row, jobs and Most copied photos on
// one level, the Clients board, chips for clients and sites, the folded "While you were away"
// line, the waiting-for-a-capture warning, and the photo panel from a most copied photo.
const { start } = require('./h.js'); const { seed } = require('./seed.js');
process.env.NP = process.env.NP || '2000'; process.env.NC = process.env.NC || '30';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  // The seed has Stolen copies waiting for a capture. One copy answered today, 5 hours away from Home.
  await page.evaluate(async () => {
    const c = (await FC.DB.all('copies')).find(x => !x.status || x.status === 'new');
    c.status = 'licensed'; c.answered = new Date().toISOString();
    // Two photos that were copied more than once (the seed has one copy per photo).
    const nw = (await FC.DB.all('copies')).filter(x => x.status === 'new' && x.id !== c.id).slice(0, 5);
    nw.forEach((x, i) => { x.photo = i < 3 ? nw[0].photo : nw[3].photo; });
    await FC.DB.putMany('copies', [c, ...nw]); FC.touch('copies');
    await chrome.storage.local.set({ ppTheme: 'light', ppLastHome: Date.now() - 5 * 3600000, ppSince: null, ppHomeSum: null });
  });
  await page.goto(url('app.html#home')); await page.waitForSelector('#mostCopied .toprow', { timeout: 60000 }); await page.waitForTimeout(2500);
  const T = async sel => ((await page.locator(sel).first().textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();

  // 2026-12-10 Home redesign (Ben's picks): one slim numbers line, Needs you / Answer new copies /
  // Daily routine on the left, Most copied photos on the right. The capture reminder, While you were
  // away and the Clients board are off Home.
  const tiles = await page.$$eval('#homeTiles .hsi', t => t.map(x => ({ first: (x.querySelector('.hn') || {}).textContent || '', txt: x.textContent.replace(/\s+/g, ' ').trim() })));
  ok(tiles.length === 2 && tiles.every(t => /^[\d,.…%]+$/.test(t.first.trim())), 'one numbers line with two numbers: ' + tiles.map(t => t.first.trim()).join(' | '));
  ok(/photos searched today/.test(tiles[0] && tiles[0].txt), 'first: photos searched today');
  ok(/every photo searched once/.test(tiles[1] && tiles[1].txt) && !!(await page.$('#homeFirstTile .hsbar')), 'then every photo searched once, with its bar');
  ok(await page.evaluate(() => document.getElementById('homeTiles').getBoundingClientRect().height) < 90, 'the numbers line is slim');
  ok(!(await page.$('.hstart, #homeStart, #homeFirst, #homeByClient, .htile')), 'the Start row, the old cards and the big tiles are gone');
  ok(!/Keep searching is running/.test(await T('#homeJobs')), 'no "Keep searching is running" line when all is well');
  const lv = await page.evaluate(() => { const c = document.querySelectorAll('.hlevel2 > .hcol'), b = document.querySelector('#mostCopied'); if (c.length < 2 || !b) return null; const ra = c[0].getBoundingClientRect(), rb = c[1].getBoundingClientRect(); return { top: Math.abs(ra.top - rb.top), side: rb.left >= ra.right - 1, inRight: c[1].contains(b) }; });
  ok(lv && lv.top < 3 && lv.side && lv.inRight, 'the work column and Most copied photos start on the same level, side by side');
  ok(!(await page.$('#jobCapture')) && !(await page.$('#jobSince')) && !(await page.$('#hBoard')), 'no capture reminder, no While you were away, no Clients board on Home');
  const wk = await page.evaluate(() => { const w = document.getElementById('homeWork'); return w && { txt: w.textContent.replace(/\s+/g, ' '), rows: w.querySelectorAll('.hwtbl tbody tr').length, links: [...w.querySelectorAll('.hwtbl a')].every(a => /^#found\?/.test(a.getAttribute('href') || '')), start: !!w.querySelector('a[href="#found?start=1"]') }; });
  ok(wk && /Copies waiting for your answer/.test(wk.txt) && wk.start && wk.rows > 0 && wk.rows <= 4 && wk.links, 'Answer new copies: one card with Start and the clients with the most (' + (wk && wk.rows) + ')');
  ok(!/\d+ new cop(y|ies) to answer/.test(wk ? wk.txt : ''), 'no copy count in the work card title');
  const rh = await page.$$eval('#mostCopied .toprow', r => Math.max(...r.map(x => x.getBoundingClientRect().height)));
  ok(rh < 90, 'most copied rows sit at their own height, no big gaps (' + Math.round(rh) + ' px)');

  // Most copied photos open a panel.
  const rows = await page.$$eval('#mostCopied .toprow', r => r.map(x => x.tagName + ':' + x.dataset.act));
  ok(rows.length > 0 && rows.every(x => x === 'BUTTON:homephoto'), 'each most copied photo is a button (' + rows.length + ')');
  await page.click('#mostCopied .toprow'); await page.waitForSelector('#hPhoto');
  const pn = await page.evaluate(() => { const p = document.getElementById('hPhoto'); return { nums: p.querySelectorAll('.hpnums > *').length, list: p.querySelectorAll('.hplist > *').length, txt: p.textContent.replace(/\s+/g, ' ').slice(0, 160), sel: document.querySelectorAll('#mostCopied .toprow.hsel').length, right: Math.round(document.documentElement.clientWidth - p.getBoundingClientRect().right) }; });
  ok(pn.nums === 4 && pn.list > 0 && pn.list <= 5 && pn.sel === 1 && pn.right <= 1, 'the photo panel opens on the right with four numbers and its newest copies: ' + [pn.nums, pn.list, pn.sel, pn.right].join(' ') + pn.txt.slice(0, 90));
  await page.keyboard.press('Escape'); await page.waitForTimeout(900);
  ok(!(await page.$('#hPhoto')), 'Escape closes the panel');
  await page.click('#mostCopied .toprow'); await page.waitForSelector('#hPhoto');
  await page.click('#hPhoto .hx'); await page.waitForTimeout(900);
  ok(!(await page.$('#hPhoto')), 'the ✕ closes it too');
  await page.click('#mostCopied .toprow'); await page.waitForSelector('#hPhoto');
  await page.mouse.click(300, 600); await page.waitForTimeout(900);
  ok(!(await page.$('#hPhoto')), 'and so does a click beside it');

  // 1000 px wide: nothing sticks out, the two columns stack.
  await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(700);
  const nar = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, wide: [...document.querySelectorAll('.hnew *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length }));
  ok(nar.over <= 0 && nar.wide === 0, `at 1000 px wide nothing sticks out (${nar.over}, ${nar.wide})`);

  // Dark.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => chrome.storage.local.set({ ppTheme: 'dark' })); await page.reload(); await page.waitForSelector('#mostCopied .toprow', { timeout: 60000 });
  await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
  const d = await page.evaluate(() => ({ card: getComputedStyle(document.querySelector('#homeTiles')).backgroundColor, ink: getComputedStyle(document.querySelector('#homeTiles .hn')).color }));
  ok(/* calm grey or the glass look's dark glass */ (x => x === 'rgb(43, 43, 43)' || (x.match(/\d+/g) || []).slice(0, 3).every(v => +v < 64))(d.card) && +d.ink.match(/\d+/)[0] > 220, `Dark: grey numbers line and light numbers (${d.card}, ${d.ink})`);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
