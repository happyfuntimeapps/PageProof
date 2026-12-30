// One Credit search page for photo and video clients (Ben, 2026-12-30): any client by hand from one box,
// photo clients that are switched off too, and both kinds side by side in "Is it working?".
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start(), page = await ctx.newPage(); await page.setViewportSize({ width: 1700, height: 950 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  await page.evaluate(async () => {
    for (const [name, x] of [['Harbor Photo', {}], ['Pier Pictures', { searching: false }], ['Gone Client', { removed: 1 }]]) await FC.DB.put('clients', { name, photos: 10, ...x });
    await PP_VIDEO.add('Skyline Storm');
    const s = await PP_WATCH.creditState(); s.done['Harbor Photo\n"Photo: Harbor Photo"'] = 1; s.nomatch.push({ url: 'https://news.example/1', title: 'Kept', client: 'Harbor Photo', words: '"x"', at: new Date().toISOString() }); await FC.meta.set('creditState', s);
    window.RAN = []; PP_WATCH.creditRun = async (c, p, o) => { window.RAN.push([c, o]); return {}; };
  });
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(700); };
  await go('credit'); await page.waitForSelector('#vsAsk');
  let u = await page.evaluate(() => ({ menu: [...document.querySelectorAll('#side a')].map(a => a.textContent.trim()).filter(t => /search$/i.test(t)).join(), opts: [...document.querySelectorAll('#vsClient optgroup')].map(g => g.label + ':' + [...g.children].map(o => o.textContent)).join('|'), when: document.getElementById('vsWhen').value, blue: document.querySelectorAll('.cs .btn.primary').length, ov: document.documentElement.scrollWidth - innerWidth }));
  ok(!/Video search/.test(u.menu) && u.opts === 'Video clients:Skyline Storm|Photo clients:Harbor Photo,Pier Pictures', 'one box has every client, photo clients left out of the weekly search too ' + JSON.stringify(u));
  ok(u.when === 'm2' && u.blue === 1 && u.ov <= 0, 'the past 2 months, one blue button ' + JSON.stringify(u));
  ok(/Harbor Photo/.test(await page.innerText('#csList')) && await page.evaluate(async () => (await PP_WATCH.creditState()).done['Harbor Photo\n"Photo: Harbor Photo"'] === 1), 'what Credit search had before is still there, on the same page as the video clients');
  // the client card of a photo client: which wordings the next search uses
  await page.selectOption('#vsClient', 'p:Pier Pictures'); await page.waitForTimeout(500); await page.click('[data-act="cscard"]'); await page.waitForSelector('#csCard');
  u = await page.evaluate(() => ({ words: document.querySelectorAll('#csCard .cpw input:checked').length, all: document.querySelectorAll('#csCard .cpw input').length, first: document.querySelector('#csCard .cpw b').textContent, t: document.querySelector('#csCard').innerText }));
  ok(u.words === 3 && u.all === 4 && u.first === 'Photo: Pier Pictures' && /Photo client/.test(u.t), 'their wordings are ticked, just the name is not ' + JSON.stringify([u.words, u.all, u.first]));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-photo.png' });
  await page.click('#csCard [data-act="creditskip"] >> nth=1'); await page.waitForTimeout(400); await page.click('#csCard [data-act="creditsolo"]'); await page.waitForTimeout(400);
  await page.click('#csCard [data-act="cscardx"]'); await page.waitForTimeout(400); ok(!await page.$('#csCard'), 'the card closes');
  await page.fill('#vsExtra', 'dock (fire)'); await page.selectOption('#vsWhen', 'm3'); await page.waitForTimeout(300); await page.click('#vsGo'); await page.waitForTimeout(600);
  u = await page.evaluate(() => JSON.stringify(window.RAN));
  ok(u === JSON.stringify([['Pier Pictures', { words: ['"Photo: Pier Pictures"', '"Credit: Pier Pictures"', '"Pier Pictures"'], extra: 'dock fire', when: 'm3' }]]), 'Search now takes exactly what is picked: ' + u);
  await page.selectOption('#vsClient', { label: 'Skyline Storm' }); await page.waitForTimeout(500);
  ok(await page.evaluate(() => location.hash === '#credit' && document.querySelector('.cs-ch.on').textContent.includes('Skyline Storm')), 'a video client is picked in the same box, on the same page');
  for (const h of ['credit?tab=stats', 'video?tab=stats']) { await go(h); await page.waitForSelector('#crBoth'); await page.waitForTimeout(500); u = await page.innerText('#crBoth'); ok(/Photo clients, by hand/.test(u) && /Photo clients, by itself/.test(u) && /Video clients/.test(u), h + ' has both kinds side by side'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + (/video/.test(h) ? '-vstats' : '-stats') + '.png' }); }
  await page.setViewportSize({ width: 420, height: 900 });
  for (const h of ['credit', 'credit?tab=stats', 'video']) { await go(h); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), h + ' fits a narrow window'); if (process.env.SHOT && h === 'credit') await page.screenshot({ path: process.env.SHOT + '-420.png' }); }
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
