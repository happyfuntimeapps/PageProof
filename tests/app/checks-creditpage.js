// The new Credit search page (Ben's picks 1 to 12, 2026-12-30): the same story answered together,
// clients searched one after another, the card from the side, and answers on photo clients' pages
// that are kept and are in the backup. Finding and reading pages is in checks-video.js.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start(), page = await ctx.newPage(); await page.setViewportSize({ width: 1700, height: 950 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  const id = await page.evaluate(async () => {
    const D = 864e5, now = Date.now();
    await FC.DB.put('clients', { name: 'Harbor Photo', photos: 10 });
    const c = await PP_VIDEO.add('Skyline Storm'); await PP_VIDEO.add('Bay Cook'); const id = c.id || (await PP_VIDEO.clients()).find(q => q.name === 'Skyline Storm').id;
    const items = {}, put = (k, o) => { items[k] = { k, url: 'https://' + k, site: k.split('/')[0], st: 'new', kind: 'credit', at: now, pub: now - 3 * D, src: ['bing:names:0'], ...o }; };
    put('a-news.example/tornado', { title: 'Tornado rips the roof off a school in Pier County | A News' });
    put('b-news.example/tornado', { title: 'Tornado rips the roof off a school in Pier County | B Daily' });
    put('c-news.example/other', { title: 'A different story about the harbor today' });
    // days left: a TikTok address holds the day it was posted
    const tt = d => 'https://www.tiktok.com/@skystorm/video/' + (BigInt(Math.floor((now - d * D) / 1000)) << 32n);
    put('e-news.example/new', { title: 'Hail', kind: 'embed', net: 'tt', post: tt(5) }); put('f-news.example/old', { title: 'Flood', kind: 'embed', net: 'tt', post: tt(70) });
    await FC.meta.set('vidRes:' + id, { items });
    const s = await PP_WATCH.creditState(); s.nomatch.push({ url: 'https://d-news.example/1', title: 'Pier opens again', client: 'Harbor Photo', words: '"Photo: Harbor Photo"', at: new Date().toISOString() }); await FC.meta.set('creditState', s);
    return id;
  });
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(800); };
  await go('credit'); await page.waitForSelector('#csDetail');
  let u = await page.evaluate(() => ({ n: document.querySelectorAll('#csList .cs-li').length, g: [...document.querySelectorAll('[data-act="csgrp"]')].map(b => b.textContent.trim()), all: document.querySelector('#csChips .cs-ch i').textContent }));
  ok(u.n === 6 && u.g.join() === 'Answer both' && u.all === '6', 'video and photo clients in one list; the same story on two sites is one group ' + JSON.stringify(u));

  u = await page.evaluate(() => [...document.querySelectorAll('.cs-li')].slice(0, 3).map(e => e.dataset.v.split('|')[1][0] + (/(\d+) days left/.exec(e.innerText) || [])[1]).join());
  ok(/^f(19|2[0-3]),e8[4-8],/.test(u), 'the page with the fewest days left comes first, pages without a date after them: ' + u);
  await page.evaluate(async id => { await PP_VIDEO.answer(id, ['e-news.example/new', 'f-news.example/old'], 'licensed'); await render(true); }, id); await page.waitForTimeout(400);

  // Scrolled far down a long list, the open page's buttons and the answers stay in view (Ben, 2026-12-31)
  await page.evaluate(async id => { const r = await PP_VIDEO.results(id); for (let i = 0; i < 30; i++) r.items['z' + i + '.example/x'] = { ...r.items['c-news.example/other'], k: 'z' + i + '.example/x', url: 'https://z' + i + '.example/x', site: 'z' + i + '.example', title: 'Extra ' + i }; await FC.meta.set('vidRes:' + id, r); await render(true); }, id);
  for (const [w, h] of [[2539, 1287], [1536, 730]]) {
    await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(400);
    u = await page.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(); return [scrollY > 1000, q('.cs-bar').top >= q('.top').bottom, q('.cs-anss').bottom <= innerHeight, document.elementFromPoint(q('.cs-bar a.btn').x + 9, q('.cs-bar a.btn').y + 9).closest('a.btn') !== null]; });
    ok(u.every(Boolean), 'the buttons and the answers stay in view when the list is scrolled down, at ' + w + ' ' + u.join());
  }
  await page.setViewportSize({ width: 1700, height: 950 }); await page.evaluate(async id => { scrollTo(0, 0); const r = await PP_VIDEO.results(id); for (const k of Object.keys(r.items)) if (k[0] === 'z') delete r.items[k]; await FC.meta.set('vidRes:' + id, r); await render(true); }, id); await page.waitForTimeout(400);

  // The same story, answered together, and taken back together
  await page.click('[data-act="csgrp"]'); await page.waitForSelector('#rowMenu'); await page.click('#rowMenu [data-s="licensed"]'); await page.waitForTimeout(600);
  const st = () => page.evaluate(async id => Object.values((await PP_VIDEO.results(id)).items).filter(x => !/^[ef]/.test(x.site)).map(x => x.site[0] + ':' + x.st).sort().join(), id);
  ok(await st() === 'a:licensed,b:licensed,c:new', 'one answer for both: ' + await st());
  await page.click('#toast button'); await page.waitForTimeout(600); ok(await st() === 'a:new,b:new,c:new', 'Undo takes both back');

  // A photo client's page: the answer is kept, and it is in the backup
  await page.evaluate(() => [...document.querySelectorAll('.cs-li')].find(r => /Pier opens/.test(r.innerText)).click()); await page.waitForTimeout(400);
  await page.keyboard.press('r'); await page.waitForTimeout(600);
  u = await page.evaluate(async () => { const a = (await PP_WATCH.noPhoto()).map(x => x.st).join(), snap = await FC.settingsSnapshot(); await FC.meta.set('creditAns', {}); const gone = (await PP_WATCH.noPhoto()).map(x => x.st).join(); await FC.restore(JSON.parse(JSON.stringify(snap))); return [a, gone, (await PP_WATCH.noPhoto()).map(x => x.st).join()]; });
  ok(u.join() === 'removed,new,removed' || u.join() === 'removed,,removed', 'the key R answers a photo client\'s page, and a backup brings the answer back ' + u.join());

  // The card from the side
  await page.click('.cs-ch >> text=Skyline Storm'); await page.waitForTimeout(400); await page.click('[data-act="cscard"]'); await page.waitForSelector('#csCard #vsCard'); await page.waitForTimeout(500);
  u = await page.evaluate(() => { const r = document.getElementById('csCard').getBoundingClientRect(); return [Math.round(innerWidth - r.right) <= 24, r.height > innerHeight * .8, r.width < innerWidth * .6, document.documentElement.scrollWidth <= innerWidth]; });
  ok(u.every(Boolean), 'the client card is at the right side, over the page ' + u.join()); await page.keyboard.press('s'); await page.waitForTimeout(300);
  ok(await st() === 'a:new,b:new,c:new', 'the answer keys do nothing while the card is open'); await page.keyboard.press('Escape'); await page.waitForTimeout(400); ok(!await page.$('#csCard'), 'Escape closes it');

  // All answered: who to search next, one after another
  for (let i = 0; i < 3; i++) { await page.keyboard.press('r'); await page.waitForTimeout(500); }
  await page.waitForSelector('#csDone');
  ok(/All answered/.test(await page.innerText('#csDone')) && await page.evaluate(() => document.querySelectorAll('.cs .btn.primary').length === 1 && document.querySelector('#csDone [data-act="csqueue"]').disabled), 'when all is answered the page offers who to search next, and nothing is ticked for you');
  await page.evaluate(() => { window.RAN = []; PP_VIDEO.start = async (i, o) => { const c = await PP_VIDEO.client(i); window.RAN.push(c.name + ' ' + o.when); return {}; }; PP_WATCH.creditRun = async (c, p, o) => { window.RAN.push(c + ' ' + o.when + ' ' + o.words.length); return {}; }; });
  for (const n of ['Bay Cook', 'Harbor Photo']) { await page.click(`#csDone label:has-text("${n}") input`); await page.waitForTimeout(400); }
  ok(/Search 2 clients/.test(await page.innerText('#csDone [data-act="csqueue"]')) && await page.evaluate(() => document.querySelectorAll('.cs .btn.primary').length === 1), 'two ticked, still one blue button');
  await page.click('#csDone [data-act="csqueue"]'); for (let i = 0; i < 40 && await page.evaluate(() => window.RAN.length) < 2; i++) await page.waitForTimeout(200);
  u = await page.evaluate(async () => [window.RAN.join('|'), ((await chrome.storage.local.get('csQueue')).csQueue || []).length]);
  ok(u[0] === 'Bay Cook m2|Harbor Photo m2 3' && !u[1], 'the ticked clients are searched one after the other: ' + u.join(' / '));

  // Adding a client is one form, and weekly searches of photo and video clients are on one page (Ben, 2026-12-31)
  await page.click('#csAdd'); await page.waitForSelector('#csNew'); await page.click('#csNew .btn.primary'); await page.waitForTimeout(200);
  ok(/Type their name/.test(await page.innerText('#cne-name')), 'the form asks for the name');
  await page.fill('#cn-name', 'Gale Motion'); await page.fill('#cn-names', 'Gale M, Motion Desk'); await page.fill('#cn-ig', '@gale.motion, https://www.tiktok.com/@galelive'); await page.fill('#cn-x', 'not a handle');
  await page.click('#csNew .btn.primary'); await page.waitForSelector('#cne-x:not([hidden])');
  u = await page.evaluate(async () => [(await PP_VIDEO.clients()).some(c => c.name === 'Gale Motion'), document.getElementById('cn-ig').value.length > 20, document.getElementById('cne-ig').hidden]);
  ok(!u[0] && u[1] && u[2], 'a wrong handle is marked under its own box, nothing typed is lost, and nothing is added yet ' + u.join());
  await page.fill('#cn-x', 'galemotion'); await page.click('#csNew [data-act="csnewsave"]:not(.primary)'); await page.waitForFunction(() => !document.getElementById('csNew'));
  u = await page.evaluate(async () => { const c = (await PP_VIDEO.clients()).find(q => q.name === 'Gale Motion'); return [c.names.join('+'), c.acc.ig[0].h, c.acc.tt[0].h, c.acc.x[0].h, c.every, VS.cl === c.id]; });
  ok(u.join() === 'Gale Motion+Gale M+Motion Desk,gale.motion,galelive,galemotion,week,true', 'the client is added with everything at once: ' + u.join());
  await page.click('[data-act="csfind"]'); await page.fill('#vsNewClient', 'Nobody Yet'); await page.click('#csNone button'); await page.waitForSelector('#csNew');
  ok(await page.inputValue('#cn-name') === 'Nobody Yet', 'a name that is not found can be added from the find box'); await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('csNew'));
  await page.click('#csWeekly'); await page.waitForSelector('#weekVideo');
  const wk = () => page.evaluate(async () => (await PP_VIDEO.clients()).map(c => c.name[0] + ':' + c.every).sort().join());
  u = await page.evaluate(() => [document.querySelectorAll('#weekVideo .ccr').length, document.querySelectorAll('#creditClients .ccr').length]); ok(u.join() === '3,1', 'video and photo clients are on the one page ' + u.join());
  await page.click('#weekVideo .ccr[data-name="bay cook"] .switch input'); await page.waitForTimeout(500); await page.selectOption('#weekVideo .ccr[data-name="bay cook"] select', 'three'); await page.waitForTimeout(500);
  ok(await wk() === 'B:three,G:week,S:off', 'a video client is turned on there, every 3 days ' + await wk());
  await page.click('[data-act="cswkall"][data-v="video|1"]'); await page.waitForTimeout(600); const a1 = await wk(); await page.click('#toast button'); await page.waitForTimeout(600);
  ok(a1 === 'B:three,G:week,S:week' && await wk() === 'B:three,G:week,S:off', 'all on at once, and Undo puts each one back ' + a1);
  await page.fill('#creditQ', 'harbor'); ok(await page.evaluate(() => [...document.querySelectorAll('.cclist .ccr')].filter(r => !r.hidden).length) === 1, 'the find box looks in both lists'); await page.fill('#creditQ', '');
  await page.click('#wkVideo [data-act="csnew"]'); await page.waitForSelector('#csNew'); await page.fill('#cn-name', 'Mill Road'); await page.click('#csNew [data-act="csnewsave"]:not(.primary)'); await page.waitForSelector('#weekVideo .ccr[data-name="mill road"]');
  ok(await page.evaluate(() => state.shown) === 'credit', 'a client added there shows there straight away');
  await page.evaluate(() => { window.RAN = []; }); await page.click('#weekVideo .ccr[data-name="mill road"] [data-act="cswknow"]'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => window.RAN.join() + location.hash) === 'Mill Road m2#credit', 'Search now there searches that client');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
