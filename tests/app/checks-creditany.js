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
  await go('credit'); await page.waitForSelector('#creditAsk');
  let u = await page.evaluate(() => ({ menu: [...document.querySelectorAll('#side a')].map(a => a.textContent.trim()).filter(t => /search$/i.test(t)).join(), opts: [...document.querySelectorAll('#creditClient optgroup')].map(g => g.label + ':' + [...g.children].map(o => o.textContent)).join('|'), when: document.getElementById('creditWhen').value, words: document.querySelectorAll('.cr-words input:checked').length, all: document.querySelectorAll('.cr-words input').length, tabs: [...document.querySelectorAll('.utabs button')].map(b => b.textContent.trim()).join(), blue: document.querySelectorAll('.crn .btn.primary').length, ov: document.documentElement.scrollWidth - innerWidth }));
  ok(!/Video search/.test(u.menu) && u.opts === 'Video clients:Skyline Storm|Photo clients:Harbor Photo,Pier Pictures', 'one box has every client, photo clients left out of the weekly search too ' + JSON.stringify(u));
  ok(u.when === 'm2' && u.words === 3 && u.all === 4 && u.blue === 1 && u.ov <= 0, 'the past 2 months, their wordings ticked, just the name not ticked, one blue button');
  u = await page.evaluate(() => [document.getElementById('creditClient').value, document.querySelector('.cr-words .mono').textContent, parseFloat(getComputedStyle(document.getElementById('creditAsk')).paddingLeft)]);
  ok(u[0] === 'p:Harbor Photo' && u[1] === '"Photo: Harbor Photo"' && u[2] >= 16, 'the wordings are those of the client in the box, in a proper card ' + u.join(' | '));
  await page.mouse.move(900, 600); await page.waitForTimeout(300);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-photo.png', fullPage: true });
  await page.selectOption('#creditClient', 'p:Pier Pictures'); await page.waitForTimeout(500);
  await page.click('.cr-words label:nth-child(2) input'); await page.waitForTimeout(400); await page.click('.cr-words [data-act="creditsolo"]'); await page.waitForTimeout(400);
  await page.fill('#creditExtra', 'dock (fire)'); await page.selectOption('#creditWhen', 'm3'); await page.click('#creditGo'); await page.waitForTimeout(600);
  u = await page.evaluate(() => JSON.stringify(window.RAN));
  ok(u === JSON.stringify([['Pier Pictures', { words: ['"Photo: Pier Pictures"', '"Credit: Pier Pictures"', '"Pier Pictures"'], extra: 'dock fire', when: 'm3' }]]), 'Search now takes exactly what is picked: ' + u);
  const vid = await page.evaluate(async () => (await PP_VIDEO.clients())[0].id);
  await page.selectOption('#creditClient', vid); await page.waitForSelector('#vsAsk');
  u = await page.evaluate(() => [location.hash, document.querySelector('.cr-half .on').textContent, document.querySelector('.head').innerText.replace(/\s+/g, ' '), !!document.querySelector('#side [href="#credit"].on, #side .on[href="#credit"], #side a.on')].join('|'));
  ok(/^#video\|Video clients\|.*Credit search/.test(u), 'picking a video client goes to the video clients\' side of the same page: ' + u);
  await page.selectOption('#vsClient', 'p:Harbor Photo'); await page.waitForSelector('#creditAsk');
  ok(await page.evaluate(() => document.getElementById('creditClient').value) === 'p:Harbor Photo', 'and back again');
  await go('credit?tab=nophoto'); ok(/Kept/.test(await page.innerText('#creditNoPhoto')) && await page.evaluate(async () => (await PP_WATCH.creditState()).done['Harbor Photo\n"Photo: Harbor Photo"'] === 1), 'what Credit search had before is still there');
  for (const h of ['credit?tab=stats', 'video?tab=stats']) { await go(h); await page.waitForSelector('#crBoth'); await page.waitForTimeout(500); u = await page.innerText('#crBoth'); ok(/Photo clients, by hand/.test(u) && /Photo clients, by itself/.test(u) && /Video clients/.test(u), h + ' has both kinds side by side'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + (/video/.test(h) ? '-vstats' : '-stats') + '.png' }); }
  await page.setViewportSize({ width: 420, height: 900 });
  for (const h of ['credit', 'credit?tab=stats', 'video']) { await go(h); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), h + ' fits a narrow window'); if (process.env.SHOT && h === 'credit') await page.screenshot({ path: process.env.SHOT + '-420.png' }); }
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
