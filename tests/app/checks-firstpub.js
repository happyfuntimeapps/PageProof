// First publication on every Credit search result (Ben, 2026-12-30): the client's own post behind the
// page, with a link to open it, and a way to find or change it. Made-up names and sites only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  await page.evaluate(async () => { const V = chrome.runtime.getManifest().version; await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true } }); });
  let r = await page.evaluate(async () => {
    const c = { names: ['Skyline Storm'], acc: { x: [{ h: 'skystorm' }], ig: [{ h: 'skyline.storm' }] }, not: [] };
    const rd = h => PP_VIDEO.readPage('<html><body>' + h + '</body></html>', 'https://news.example/a', c, async () => null);
    const a = await rd('<p>Video by Skyline Storm. <a href="https://twitter.com/skystorm/status/1900000000000000001?s=20">post</a></p>');
    const b = await rd('<p>Video by Skyline Storm. <a href="https://x.com/somebody/status/1900000000000000002">post</a></p>');
    return [a.lp, a.lw, b.lp || ''];
  });
  ok(r[0] === 'https://x.com/skystorm/status/1900000000000000001' && r[1] === '@skystorm' && !r[2], 'a link on the page to the client\'s own post is kept, one to somebody else\'s is not');
  await page.evaluate(async () => {
    const D = 864e5, now = Date.now(), sf = ms => String((BigInt(Math.round(ms) - 1288834974657)) << 22n);
    const mk = (site, o) => ({ k: site + '/a', url: 'https://' + site + '/a', site, title: site, quote: 'by Skyline', kind: 'credit', at: now, pub: now - 5 * D, st: 'new', src: [], ...o });
    const l = [mk('embed.com', { kind: 'embed', net: 'x', who: '@skystorm', post: 'https://x.com/skystorm/status/' + sf(now - 40 * D) }), mk('pic.com', { kind: 'same', pics: { 'v1:cover': { v: 'same', pct: 97, img: '', t: null, k: 'cover' } } }), mk('credit.com'), mk('un.com', { un: 'ig', up: 'https://www.instagram.com/p/AbCdE/' })];
    const c = await PP_VIDEO.add('Skyline Storm');
    await PP_VIDEO.edit(c.id, q => { q.acc.x = [{ h: 'skystorm', url: 'https://x.com/skystorm' }]; });
    await FC.meta.set('vidRes:' + c.id, { items: Object.fromEntries(l.map(x => [x.k, x])), seen: {}, runs: [] });
    const v = (id, d, t) => ({ id, net: 'ig', post: 'Post' + id, url: 'https://www.instagram.com/reel/Post' + id + '/', title: t, pub: now - d * D, at: now, len: 9, stills: [], who: 'skyline.storm' });
    const real = PP_CLIPS.list; PP_CLIPS.list = async id => (id === c.id ? [v('v1', 6, 'Hail'), v('v2', 30, 'Older'), v('v3', 1, 'After')] : real(id));
  });
  const go = () => page.evaluate(async () => { location.hash = '#video?tab=results'; await render(true); });
  await go(); await page.waitForSelector('#csDetail');
  const row = async s => { await page.click(`.cs-li[data-v$="|${s}/a"]`); await page.waitForFunction(k => document.getElementById('csDetail').dataset.k === k, s + '/a'); await page.waitForTimeout(150); return page.evaluate(x => { const f = document.getElementById('csFirst'), b = f.querySelector('a.btn'); return { t: f.innerText.replace(/\s+/g, ' '), h: b ? b.href : '', w: f.innerText, li: document.querySelector(`.cs-li[data-v$="|${x}/a"]`).innerText }; }, s); };
  r = await row('embed.com');
  ok(/First publication Posted on X by @skystorm on/.test(r.t) && /embedded on their page/.test(r.t) && /days left/.test(r.li) && /x\.com\/skystorm\/status/.test(r.h) && /3 months is up/.test(r.w) && /days left/.test(r.w), 'an embedded post is the first publication, with its link, its date and the 3 months: ' + r.t);
  r = await row('pic.com');
  ok(/Instagram by @skyline\.storm/.test(r.t) && /whose picture found/.test(r.t) && /reel\/Postv1/.test(r.h) && /3 months is up/.test(r.w), 'a page found by a picture shows the video that picture came from: ' + r.t);
  r = await row('credit.com');
  ok(/Not known yet/.test(r.t) && !r.h && /Date not known/.test(r.li), 'nothing is guessed: not known is said, with Find it');
  ok(/Open the embedded post/.test((await row('un.com')).t), 'an embedded post without a name can be opened');
  await row('credit.com'); await page.click('#csFirst [data-act="vsfp"]'); await page.waitForSelector('.vs-fped');
  r = await page.evaluate(() => [...document.querySelectorAll('.vs-fpl .vs-m')].map(e => e.textContent).join());
  ok(r === 'Hail,Older,After', 'Find it lists their videos, posted closest before the page first: ' + r);
 
  await page.click('.vs-fpl [data-act="vsfpput"]'); await page.waitForTimeout(600);
  r = await row('credit.com'); ok(/reel\/Postv1/.test(r.h) && /Put in by you/.test(r.t), 'Use this saves it');   // read once: Undo shows for 6 seconds
  await page.click('#toast button'); await page.waitForTimeout(600);
  ok(/Not known yet/.test((await row('credit.com')).t), 'Undo takes it off');
  await row('embed.com'); await page.click('#csDetail [data-act="vsmenu"]'); await page.waitForSelector('#rowMenu');
  ok(/Change the first publication/.test(await page.evaluate(() => document.getElementById('rowMenu').innerText)) && /Copy the first publication link/.test(await page.evaluate(() => document.getElementById('rowMenu').innerText)), 'the row menu changes it and copies its link');
  await page.click('#rowMenu [data-act="vsfp"]'); await page.waitForSelector('#vsFpUrl');
  await page.fill('#vsFpUrl', 'tiktok.com/@skystorm/video/7300000000000000001?x=1'); await page.click('.vs-fped .btn.primary'); await page.waitForTimeout(600);
  ok((await row('embed.com')).h === 'https://www.tiktok.com/@skystorm/video/7300000000000000001', 'a pasted link replaces it, without tracking');
  ok(await page.evaluate(async () => (await PP_VIDEO.statLines(30)).some(l => /First publication known 1, put in by hand 1, not known 2/.test(l))), 'the stats count it');
  r = await page.evaluate(async () => { const id = (await PP_VIDEO.clients())[0].id; await PP_VIDEO.answer(id, ['embed.com/a'], 'stolen'); const j = JSON.parse(JSON.stringify(await FC.settingsSnapshot())); await FC.meta.del('vidRes:' + id); await FC.restore(j); return ((await PP_VIDEO.results(id)).items['embed.com/a'] || {}).fp; });
  ok(/7300000000000000001/.test(r || ''), 'the backup keeps it');
  await page.evaluate(() => { VS.st = 'stolen'; VS.sel = ''; return render(true); }); await page.click('#csDetail [data-act="vsmenu"]'); await page.click('#rowMenu [data-act="vsfp"]'); await page.waitForSelector('.vs-fped');   // the backup holds answered pages only
  for (const w of [1700, 1100, 420]) { await page.setViewportSize({ width: w, height: 950 }); await page.waitForTimeout(250); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits ' + w); }
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
