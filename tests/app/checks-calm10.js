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
  await page.goto(url('app.html#home')); await page.waitForSelector('#mostCopied .hmc', { timeout: 60000 }); await page.waitForTimeout(2500);
  const T = async sel => ((await page.locator(sel).first().textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();

  // 2026-12-28 (Ben, the elegant look): Searching now and Daily routine on top, the most copied photos as large
  // pictures, then three lists. Answer new copies, the strong claims row and the numbers strip are gone.
  const top = await page.evaluate(() => { const r = id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { s: r('homeSearch'), d: r('homeRoutine'), m: r('homeMost'), c: r('homeClients'), k: r('homeTakers'), n: r('homeNew') }; });
  ok(top.s && top.d && Math.abs(top.s.t - top.d.t) < 3 && top.d.l >= top.s.r, 'Searching and Daily routine stand side by side');
  ok(top.m && top.m.t >= top.s.b && top.c && top.k && top.n && top.c.t >= top.m.b && Math.abs(top.c.t - top.n.t) < 3 && top.k.l > top.c.r && top.n.l > top.k.r, 'then the photos, then the three lists beside each other');
  const nums = await page.evaluate(() => ({ today: document.querySelector('#homeTiles .hbig').textContent, first: document.getElementById('homeFirstTile').textContent.replace(/\s+/g, ' '), bar: !!document.querySelector('#homeFirstTile .hsbar'), week: document.getElementById('homeWeek').textContent }));
  ok(/\d+\s*photos? searched today/.test(nums.today) && /Every photo searched once/.test(nums.first) && nums.bar && /Marked Stolen/.test(nums.week), 'today\'s number, every photo searched once with its bar, and this week');
  ok(!(await page.$('#homeWork, #homeNext, #homeStrong, .hstart, .htile, #hBoard, #jobCapture, #jobSince')), 'nothing on Home asks you to answer copies, and the old cards are gone');
  const wk = await page.evaluate(() => { const w = document.getElementById('homeClients'); return { rows: w.querySelectorAll('.hwtbl tbody tr').length, links: [...w.querySelectorAll('.hwtbl a')].every(a => /^#found\?/.test(a.getAttribute('href') || '')) }; });
  ok(wk.rows > 0 && wk.rows <= 4 && wk.links, 'Clients with the most: up to 4 clients, each opening its copies (' + wk.rows + ')');

  // Most copied photos open a panel.
  const rows = await page.$$eval('#mostCopied .hmc', r => r.map(x => x.tagName + ':' + x.dataset.act));
  ok(rows.length > 0 && rows.every(x => x === 'BUTTON:homephoto'), 'each most copied photo is a button (' + rows.length + ')');
  await page.click('#mostCopied .hmc'); await page.waitForSelector('#hPhoto');
  const pn = await page.evaluate(() => { const p = document.getElementById('hPhoto'); return { nums: p.querySelectorAll('.hpnums > *').length, list: p.querySelectorAll('.hplist > *').length, txt: p.textContent.replace(/\s+/g, ' ').slice(0, 160), sel: document.querySelectorAll('#mostCopied .hmc.hsel').length, right: Math.round(document.documentElement.clientWidth - p.getBoundingClientRect().right) }; });
  ok(pn.nums === 4 && pn.list > 0 && pn.list <= 5 && pn.sel === 1 && pn.right <= 1, 'the photo panel opens on the right with four numbers and its newest copies: ' + [pn.nums, pn.list, pn.sel, pn.right].join(' ') + pn.txt.slice(0, 90));
  await page.keyboard.press('Escape'); await page.waitForTimeout(900);
  ok(!(await page.$('#hPhoto')), 'Escape closes the panel');
  await page.click('#mostCopied .hmc'); await page.waitForSelector('#hPhoto');
  await page.click('#hPhoto .hx'); await page.waitForTimeout(900);
  ok(!(await page.$('#hPhoto')), 'the ✕ closes it too');
  await page.click('#mostCopied .hmc'); await page.waitForSelector('#hPhoto');
  await page.mouse.click(300, 600); await page.waitForTimeout(900);
  ok(!(await page.$('#hPhoto')), 'and so does a click beside it');

  // 1000 px wide: nothing sticks out, the two columns stack.
  await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForTimeout(700);
  const nar = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, wide: [...document.querySelectorAll('.hnew *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length }));
  ok(nar.over <= 0 && nar.wide === 0, `at 1000 px wide nothing sticks out (${nar.over}, ${nar.wide})`);

  // Dark.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => chrome.storage.local.set({ ppTheme: 'dark' })); await page.reload(); await page.waitForSelector('#mostCopied .hmc', { timeout: 60000 });
  await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
  const d = await page.evaluate(() => ({ card: getComputedStyle(document.querySelector('#homeTiles')).backgroundColor, ink: getComputedStyle(document.querySelector('#homeTiles .hbig b')).color }));
  ok(/* calm grey or the glass look's dark glass */ (x => x === 'rgb(43, 43, 43)' || (x.match(/\d+/g) || []).slice(0, 3).every(v => +v < 64))(d.card) && +d.ink.match(/\d+/)[0] > 220, `Dark: grey numbers line and light numbers (${d.card}, ${d.ink})`);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
