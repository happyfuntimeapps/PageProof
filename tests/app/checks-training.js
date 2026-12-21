// Big batch pick 32 (2026-12-01): the Training round. A Settings switch (off by default). When on,
// Tools shows it: 20 made-up copies, then where your answers differ from the trainer's and why.
// Nothing real changes. The word is "trainer", never "team lead".
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#tools')); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !document.getElementById('trTool')), 'Off by default: Tools has no training round');
  await page.goto(url('app.html#backups')); await page.waitForSelector('#sxTrain');
  await page.click('#sxTrain [data-act="trainon"]'); await page.waitForTimeout(600);
  ok(await page.evaluate(async () => (await chrome.storage.local.get('ppTraining')).ppTraining === true), 'The switch in Settings › Backups and team turns it on');
  await page.goto(url('app.html#tools')); await page.waitForSelector('#trTool');
  const before = await page.evaluate(async () => JSON.stringify((await FC.DB.all('copies')).map(c => c.status)));
  await page.click('#trTool'); await page.waitForSelector('#trCard');
  ok(await page.evaluate(() => /Copy 1 of 20/.test(document.getElementById('trCard').textContent) && document.querySelectorAll('#trCard img').length === 2 && document.querySelectorAll('[data-act="trainans"]').length === 4), 'Copy 1 of 20: two pictures and four answers');
  // Answer Stolen to everything.
  for (let i = 0; i < 20; i++) { await page.click('[data-act="trainans"][data-v="stolen"]'); await page.waitForTimeout(60); }
  await page.waitForSelector('#trDone');
  const d = await page.evaluate(() => ({ t: document.getElementById('trDone').textContent, rows: document.querySelectorAll('#trDone .trd').length }));
  ok(/You matched the trainer on 9 of 20/.test(d.t) && d.rows === 11, 'Results: matched the trainer on 9 of 20, the 11 differences listed (' + d.rows + ')');
  ok(/Trainer: Licensed/.test(d.t) && /Forums are never pursued/.test(d.t) && !/team lead/i.test(d.t), 'Each difference says the trainer\'s answer and why');
  const after = await page.evaluate(async () => JSON.stringify((await FC.DB.all('copies')).map(c => c.status)));
  ok(before === after, 'Nothing real changed');
  await page.goto(url('app.html#backups')); await page.waitForSelector('#sxTrain');
  await page.click('#sxTrain [data-act="trainon"]'); await page.waitForTimeout(600);
  await page.goto(url('app.html#tools')); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !document.getElementById('trTool')), 'Turned off again, it leaves Tools');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
