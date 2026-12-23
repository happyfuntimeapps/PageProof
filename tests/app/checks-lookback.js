// Look back for photos that were in the paper (Ben's search pick 5, 2026-12-23): month by month in the
// Breaking News clients' papers, matched by fingerprint, tagged Published, searched next. Made-up
// names and a local pretend Google and newspaper only.
const { start } = require('./h.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const pics = await page.evaluate(async () => {
    const V = chrome.runtime.getManifest().version;
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Photos', done: true } });
    const mk = async seed => { const c = new OffscreenCanvas(640, 480), x = c.getContext('2d'); let s = seed; for (let i = 0; i < 640; i += 8) for (let j = 0; j < 480; j += 8) { s = (s * 16807) % 2147483647; x.fillStyle = `rgb(${s % 256},${(s >> 8) % 256},${(s >> 4) % 256})`; x.fillRect(i, j, 8, 8); } const g = x.createLinearGradient(0, 0, seed % 2 ? 640 : 0, 480); g.addColorStop(0, `hsla(${seed * 40} 80% 20% / .8)`); g.addColorStop(1, `hsla(${seed * 90} 80% 80% / .8)`); x.fillStyle = g; x.fillRect(0, 0, 640, 480); x.fillStyle = '#fff'; x.fillRect((seed * 97) % 400, (seed * 53) % 300, 200, 150); return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); };
    const ours = await mk(7), late = await mk(12);
    await FC.DB.put('clients', { name: 'Dana Example', searching: true, priority: false, licensed: [], photos: 2 });
    const P = (name, o) => ({ id: 'd:Dana Example/' + name, client: 'Dana Example', name, rel: 'Dana Example/' + name, folder: 'Dana Example', year: 2024, quarter: 1, day: 0, flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, at: new Date().toISOString(), order: 1, ...o });
    await FC.DB.putMany('photos', [P('03.04.24_Parade_Example.jpg', { look: await FC.lookHash(ours) }), P('03.05.24_Fire_Example.jpg', {})]);
    FC.touch('photos');
    await PP_NEWS.addClient('Dana Example'); await PP_NEWS.updClient('Dana Example', x => { x.sites = ['harbor-news.example']; });
    const c = await PP_NEWS.cfg(); c.auto = false; await PP_NEWS.setCfg(c);
    await FC.setKeep({ on: true, hours: 'all', weekdays: false });
    return { ours: [...new Uint8Array(await ours.arrayBuffer())], late: [...new Uint8Array(await late.arrayBuffer())] };
  });
  let base = '', mode = '';
  const asked = [];
  const srv = http.createServer((q, r) => {
    const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); }, u = q.url;
    if (u.startsWith('/search')) {
      asked.push(decodeURIComponent((/d=([^&]*)/.exec(u) || [])[1] || ''));
      if (mode === 'robot') return send('text/html', '<html><body>Our systems have detected unusual traffic from your computer network.</body></html>');
      return send('text/html', `<html><body><div id="search">${asked.length === 1 ? `<a href="${base}/story-one/"><h3>One</h3></a> <a href="${base}/story-two/"><h3>Two</h3></a>` : ''}</div></body></html>`);
    }
    const art = f => send('text/html', `<html><head><title>Story</title><meta property="article:published_time" content="2024-03-05T09:30:00-05:00"></head><body><h1>Story</h1>${f}<p>${'Story text. '.repeat(600)}</p></body></html>`);
    const fig = (n, cap) => `<figure><img src="${base}/img/${n}.jpg"><figcaption>${cap}</figcaption></figure>`;
    if (u === '/story-one/') return art(fig('ours', 'The parade. Dana Example for Harbor News') + fig('late', 'Someone else. Getty Images'));
    if (u === '/story-two/') return art(fig('late', 'The fire. Dana Example for Harbor News'));
    if (u.startsWith('/img/')) return send('image/jpeg', Buffer.from(pics[u.slice(5, -4)]));
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port;
  const hooks = () => page.evaluate(b => { globalThis.PP_NEWS_URL = (q, d, s) => b + '/search?q=' + encodeURIComponent(q) + '&d=' + encodeURIComponent(d) + '&s=' + (s || 0); globalThis.PP_BACK_GAP = 0; }, base);

  const real = await page.evaluate(() => [PP_NEWS.googleUrl('"A B" NEWS', '2024-03-05', 0), PP_NEWS.googleUrl('"A B" NEWS', '2024-02-01..2024-02-29', 10)].map(decodeURIComponent));
  ok(/cd_min:3\/5\/2024,cd_max:3\/5\/2024$/.test(real[0]) && /cd_min:2\/1\/2024,cd_max:2\/29\/2024&start=10$/.test(real[1]), 'One Google search covers one day or one whole month ' + JSON.stringify(real));
  await hooks();
  const plan = await page.evaluate(() => { const s = { from: '2026-02', done: {} }, now = new Date(2026, 1, 1, 9), c = { auto: true, time: '07:00' }; return { m: PP_BACK.months(s), r: [PP_BACK.range('2026-01', now), PP_BACK.range('2026-02', now), PP_BACK.range('2026-02', new Date(2026, 1, 10))], near: [5, 6, 8, 9].map(h => PP_BACK.nearMorning(c, new Date(2026, 1, 1, h, 30))) }; });
  ok(plan.m.length === 36 && plan.m[0] === '2026-02' && plan.m[35] === '2023-03' && plan.r.join() === '2026-01-01..2026-01-31,,2026-02-01..2026-02-09' && plan.near.join() === 'false,true,true,false', 'The months go back 3 years, never today, never near the morning search ' + JSON.stringify([plan.r, plan.near]));

  const step = () => page.evaluate(() => PP_BACK.step(new Date(new Date().setHours(15, 0, 0, 0))));
  const st = () => page.evaluate(() => PP_BACK.state());
  const first = [await step(), await step()], s1 = await st();
  const ph = await page.evaluate(async () => ({ a: await FC.DB.get('photos', 'd:Dana Example/03.04.24_Parade_Example.jpg'), b: await FC.DB.get('photos', 'd:Dana Example/03.05.24_Fire_Example.jpg'), next: (await FC.next(1, new Set()))[0].name }));
  ok(first[0].state === 'searched' && first[0].links === 2 && first[1].state === 'read' && s1.read === 2, 'It searches one month, then reads its articles ' + JSON.stringify(first));
  ok(ph.a.published && ph.a.paper && ph.a.paper.day === '2024-03-05' && s1.tagged === 1 && s1.fresh === 1 && /Parade/.test(ph.next), 'The photo that was in the paper is tagged Published and is searched next ' + JSON.stringify([ph.a.paper, ph.next]));
  ok(!ph.b.published && s1.open.length === 1 && s1.open[0].look.length === 16, 'A picture that matches nothing yet is kept as a fingerprint only, someone else\'s picture not at all ' + s1.open.length);
  // PageProof reads the second photo later: the kept fingerprint finds it
  const later = await page.evaluate(async () => {
    const s = await PP_BACK.state(), p = await FC.DB.get('photos', 'd:Dana Example/03.05.24_Fire_Example.jpg'); p.look = s.open[0].look; await FC.DB.put('photos', p); PP_WATCH.dropLooks();
    const r = await PP_BACK.step(new Date(new Date().setHours(15, 0, 0, 0)));
    return { r, pub: !!(await FC.DB.get('photos', p.id)).published, open: (await PP_BACK.state()).open.length };
  });
  ok(later.r.state === 'again' && later.pub && later.open === 0, 'A photo read later still gets its tag ' + JSON.stringify(later));

  // up to 10 months a day, then it waits for tomorrow
  const more = []; for (let i = 0; i < 24; i++) { const r = await step(); more.push(r ? r.state : '-'); }
  const s2 = await st();
  ok(asked.length === 10 && s2.day.n === 10 && more.slice(-3).join('') === '---' && Object.keys(s2.done).length === 10, 'At most 10 searches a day ' + JSON.stringify([asked.length, s2.day.n, Object.keys(s2.done).length]));
  await page.evaluate(async () => { const s = await FC.meta.get('bnBack'); s.day = {}; await FC.meta.set('bnBack', s); });
  mode = 'robot';
  const rb = [await step(), await step()], s3 = await st();
  ok(rb[0].state === 'robot' && rb[1] === null && s3.day.stop === 1 && Object.keys(s3.done).length === 10, 'A robot check stops it for the day, and the month is searched again later ' + JSON.stringify(rb));
  await page.evaluate(async () => { const s = await FC.meta.get('bnBack'); s.day = {}; await FC.meta.set('bnBack', s); await chrome.storage.local.remove('fcTextRest'); await chrome.storage.local.set({ fcPause: Date.now() }); });
  const n = asked.length; ok((await step()) === null && asked.length === n, 'Pause stops it too');
  await page.evaluate(() => chrome.storage.local.remove('fcPause'));

  await page.goto(url('app.html#news')); await page.waitForTimeout(400);
  const route = await page.evaluate(() => Object.keys(V).filter(k => /news|bn/i.test(k)));
  await page.goto(url('app.html#' + (route[0] || 'news'))); await page.reload(); await page.waitForTimeout(1800);
  const card = await page.evaluate(() => { const e = document.getElementById('bnBack'); return e ? { t: e.textContent.replace(/\s+/g, ' '), d: e.querySelectorAll('.bnbm i.d').length, all: e.querySelectorAll('.bnbm i').length, wide: document.documentElement.scrollWidth <= innerWidth } : null; });
  ok(card && /10 of 36 months done/.test(card.t) && /2 articles read/.test(card.t) && /2 photos tagged Published/.test(card.t) && card.d === 10 && card.all === 36 && card.wide, 'The Breaking News page shows how far it is ' + JSON.stringify(card));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/lookback.png' });
  await page.click('[data-act="bnback"]'); await page.waitForTimeout(600);
  await hooks();
  ok(!(await st()).on && (await step()) === null && /Resume/.test(await page.evaluate(() => document.getElementById('bnBack').textContent)), 'Its own Pause button stops it');
  srv.close(); await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
