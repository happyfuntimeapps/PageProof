// Big batch pick 8 (2026-12-01): the Maybe pile as a picture grid, since 2026-12-23 on the New tab of
// All copies (One at a time is gone; its old address opens the first new copy in its window). 18 Maybes at
// once; click (or press 1-9) the real copies; one button removes the rest; Undo works.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '80';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const n = await page.evaluate(async () => {
    const cs = (await FC.DB.all('copies')).filter(c => c.status === 'new');
    cs.forEach((c, i) => { c.match = i < 25 ? 'maybe' : 'same'; if (i < 25) c.pct = 40 + i; });
    await FC.DB.putMany('copies', cs);
    return cs.filter(c => c.match === 'maybe').length;
  });
  await page.goto(url('app.html#found')); await page.waitForTimeout(2000);
  const inList = await page.evaluate(() => LIST.length);
  ok(new RegExp('Maybe pile ' + (await page.evaluate(() => FCD.copies.filter(c => c.status === 'new' && c.match === 'maybe' && !isSoc(c) && visible(c) && !ruleHidden(c)).length))).test((await page.textContent('.pileb')).replace(/\s+/g, ' ')), 'The New tab has a Maybe pile button with how many');
  await page.click('.pileb'); await page.waitForSelector('.mgc');
  let g = await page.evaluate(() => ({ cards: document.querySelectorAll('.mgc').length, head: document.querySelector('.mgbar').textContent, imgs: document.querySelectorAll('.mgc img').length }));
  const g0head = g.head;
  ok(g.cards === 18 && g.imgs === 36 && /Maybe pile · 18 of/.test(g.head), 'One screen of 18 pairs (yours and theirs): ' + g.head.replace(/\s+/g, ' ').slice(0, 60));
  if (process.env.SHOT) { await page.click('.mgc >> nth=4'); await page.screenshot({ path: process.env.SHOT }); await page.click('.mgc >> nth=4'); }
  await page.click('.mgc >> nth=0'); await page.keyboard.press('3'); await page.waitForTimeout(300);
  g = await page.evaluate(() => ({ on: [...document.querySelectorAll('.mgc.on')].map(b => b.dataset.v), btn: document.querySelector('[data-act="mgdone"]').textContent }));
  ok(g.on.length === 2 && /2 are copies · remove the other 16/.test(g.btn), 'Click and number keys pick copies: ' + g.btn);
  const ids = await page.evaluate(() => [...document.querySelectorAll('.mgc')].map(b => b.dataset.v));
  await page.click('[data-act="mgdone"]'); await page.waitForTimeout(1500);
  let r = await page.evaluate(async ids => { const cs = await Promise.all(ids.map(id => FC.DB.get('copies', id))); return { keep: cs.filter(c => c.status === 'new' && c.match === 'same').map(c => c.id), rm: cs.filter(c => c.status === 'removed').length, next: document.querySelectorAll('.mgc').length }; }, ids);
  ok(r.keep.length === 2 && r.keep.every(id => g.on.includes(id)) && r.rm === 16, 'The picked 2 become Same photo (still New), the other 16 are Removed');
  const total = +(/18 of (\d+)/.exec(g0head) || [0, 0])[1];
  ok(r.next === Math.min(18, total - 18), 'The next page shows the Maybes left (' + r.next + ' of ' + (total - 18) + ')');
  await page.keyboard.press('u'); await page.waitForTimeout(1200); await page.keyboard.press('u'); await page.waitForTimeout(1500);
  r = await page.evaluate(async ids => { const cs = await Promise.all(ids.map(id => FC.DB.get('copies', id))); return { maybeNew: cs.filter(c => c.status === 'new' && c.match === 'maybe').length }; }, ids);
  ok(r.maybeNew === 18, 'Undo twice puts all 18 back as New Maybes (' + r.maybeNew + ')');
  // Back to the list, other tabs have no pile, and the old address of One at a time.
  await page.click('.pileb'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => !document.querySelector('.mgc') && LIST.length) === inList, 'Back to the list shows the rows again');
  await page.click('.pileb'); await page.waitForTimeout(500);
  await page.click('.ansbar [data-v="Stolen"]'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => !document.querySelector('.mgc') && !document.querySelector('.pileb')), 'Stolen has no Maybe pile');
  await page.goto(url('app.html#review')); await page.waitForTimeout(2000);
  ok(await page.evaluate(() => location.hash === '#found' && state.fFilter === 'New' && !!document.querySelector('#drawer .cpwin') && state.open === LIST[0]), 'The old One at a time address opens the first new copy in its window');
  // Only social media has new copies: Start goes to that tab.
  await page.evaluate(async () => { const cs = (await FC.DB.all('copies')).filter(c => c.status === 'new'); cs.forEach((c, i) => { if (i < 3) return; c.status = 'licensed'; }); await FC.DB.putMany('copies', cs);
    const x = cs.slice(0, 3).map((c, i) => { const n = Object.assign({}, c, { id: c.photo + '|instagram.com/acct' + i + '/p/POST' + i, url: `https://www.instagram.com/acct${i}/p/POST${i}/`, key: 'instagram.com/acct' + i + '/p/POST' + i, site: 'instagram.com', country: '' }); n.use = FC.useOf(n); return n; });
    cs.slice(0, 3).forEach(c => { c.status = 'licensed'; }); await FC.DB.putMany('copies', cs.slice(0, 3).concat(x)); });
  await page.goto(url('app.html#home')); await page.goto(url('app.html#found?start=1')); await page.reload(); await page.waitForTimeout(2000);
  ok(await page.evaluate(() => state.fTab === 'social' && !!state.open), 'Start goes to Social media when only that tab has new copies');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
