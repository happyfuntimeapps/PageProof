const { start } = require('./h.js');
process.env.NP = 6000; process.env.NC = 1500;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// Speed, 2026-12-23 (Ben: moving around and the status buttons). Every PageProof tab shares one
// process, so a long job in one tab froze the others; and every answer read and drew the whole
// list three times. This counts the work (not the seconds, which differ per computer).
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.goto(url('app.html#found')); await page.reload();
  await page.bringToFront();
  await page.waitForSelector('.frow.crow'); await page.waitForTimeout(2500);

  // 1. Quick answers: one fresh read at the end, not one per answer, and the answers stay.
  await page.evaluate(() => {
    window.N = { read: 0, draw: 0 };
    const r = readFC; readFC = (...a) => { N.read++; return r(...a); };
    const d = render1; render1 = (...a) => { N.draw++; return d(...a); };
  });
  const ids = [];
  for (let i = 0; i < 4; i++) {
    const b = page.locator('.crow .btn[data-act="rowans"][data-v^="removed|"]').nth(1);
    ids.push((await b.getAttribute('data-v')).slice(8));
    await b.click(); await page.waitForTimeout(450);
  }
  const mid = await page.evaluate(ids => ({ ...N, left: ids.filter(id => view.querySelector(`.crow[data-v="${CSS.escape(id)}"]`)).length }), ids);
  ok(mid.read === 0, 'while you are answering, the copies are not read again (' + mid.read + ' reads)');
  ok(mid.left === 0, 'every answered row left the list at once');
  await page.waitForTimeout(5000);
  const end = await page.evaluate(async ids => ({ ...N, st: (await FC.DB.getMany('copies', ids)).map(c => c.status), mem: ids.map(id => FCD.copies.find(c => c.id === id).status), stale: FCD_STALE, left: ids.filter(id => view.querySelector(`.crow[data-v="${CSS.escape(id)}"]`)).length }), ids);
  ok(end.read >= 1 && end.read <= 2, 'one fresh read follows when you stop (' + end.read + ')');
  ok(end.draw <= 8, 'four answers draw the list 8 times at most (' + end.draw + ', it was 12 or more)');
  ok(end.st.every(s => s === 'removed') && end.mem.every(s => s === 'removed') && !end.stale && end.left === 0, 'the answers are saved, the fresh list has them, and no row came back');

  // 2. The panel: a second answer right after the first still only draws the panel.
  await page.locator('.crow[data-act="openrow"]').nth(2).click(); await page.waitForSelector('#drawer');
  await page.keyboard.press('n'); await page.waitForTimeout(250);
  const fast = await page.evaluate(async () => { const p = panelFast(); if (p) await p; return { fast: !!p, stale: FCD_STALE }; });
  ok(fast.fast, 'the panel can be drawn on its own straight after an answer');
  await page.waitForTimeout(3500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);

  // 3. Rows off screen are skipped, and the jump rail still lands on the client's heading.
  const cv = await page.evaluate(() => getComputedStyle(view.querySelector('.clist>.crow')).contentVisibility);
  ok(cv === 'auto', 'rows that are not on screen are not measured or painted (' + cv + ')');
  const marks = page.locator('#glRail .glr-m');
  if (await marks.count()) {
    const m = marks.last(), k = await m.getAttribute('data-k');
    await m.evaluate(e => e.click()); await page.waitForTimeout(2500);
    const at = await page.evaluate(k => { const h = view.querySelector(`.ghead.chead[data-v="${CSS.escape(k)}"]`).getBoundingClientRect().top, th = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 64; return { h, th, end: scrollY + innerHeight >= document.documentElement.scrollHeight - 4 }; }, k);
    ok(Math.abs(at.h - at.th - 8) < 12 || (at.end && at.h > 0 && at.h < 900), 'the jump rail lands on the heading you pressed (' + Math.round(at.h) + ')');
  } else ok(false, 'the jump rail shows');

  // 4. Sorting big shoots writes only its own marks: a search saved meanwhile stays.
  const marksOk = await page.evaluate(async () => {
    const all = await FC.DB.all('photos'), p = all.find(x => x.order && !x.thumb);
    for (const x of all) if (x.folder === p.folder) x.restWord = 'old';      // a mark that has to go
    await FC.DB.putMany('photos', all.filter(x => x.folder === p.folder));
    const run = FC.sortShoots(true);
    // While it runs, a search is saved on the same photo.
    const now = await FC.DB.get('photos', p.id); now.lastSearched = '2026-12-23T00:00:00.000Z'; now.searches = 7; await FC.DB.put('photos', now);
    await run;
    const r = await FC.DB.get('photos', p.id);
    return { s: r.searches, l: r.lastSearched, w: r.restWord || '' };
  });
  ok(marksOk.s === 7 && marksOk.l.startsWith('2026-12-23') && marksOk.w === '', 'a search saved while big shoots are sorted is kept, and the old mark is gone ' + JSON.stringify(marksOk));

  // 5. The long jobs take breaths: another PageProof tab keeps getting its turn.
  const p2 = await ctx.newPage(); await p2.goto(url('app.html#help')); await p2.waitForTimeout(1000); await page.bringToFront();
  await page.evaluate(() => { window.T = 0; window.GO = true; (async () => { while (GO) { await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); T++; } })(); });
  const turns = await p2.evaluate(async () => { FC.resetQueue && FC.resetQueue(); await FC.sortShoots(true); await FC.next(1); return true; });
  const t = await page.evaluate(() => { GO = false; return T; });
  ok(turns && t > 20, 'another tab got its turn ' + t + ' times while big shoots were sorted and the next photo worked out');

  // 6. The new numbers reach the support details.
  await page.waitForTimeout(1800);
  const perf = await page.evaluate(async () => Object.keys((await chrome.storage.local.get('fcPerf')).fcPerf || {}));
  ok(['answerShown', 'openAllCopies'].every(k => perf.includes(k)), 'how quick answers and pages are is counted (' + perf.join(', ') + ')');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
