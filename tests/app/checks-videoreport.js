// The evidence report on Credit search results, and the right page (Ben, 2026-12-30): a picture that is
// only a link to another story points to that story; a page older than the video is flagged; no report is
// made for a wrong page. Made-up names and pages only, on a local server.
const http = require('http'), fs = require('fs');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  let png = null;
  const card = (h, p) => `<div class="card"><div><img src="${p}?w=540&amp;fm=webp" srcset="${p}?w=150 150w, ${p}?w=540 540w"></div><a href="${h}"><h4>Story</h4></a></div>`;
  const REAL = '/2026/12/29/plane-search-at-the-bay-airport/abc123', pad = '<p>' + 'Words about the day. '.repeat(60) + '</p>';
  const P = {
    '/2007/05/10/old-harbor-story/x1': `<title>Old harbor story</title><h1>Old harbor story</h1>${pad}<section><h2>More</h2>${card(REAL, '/pics/plane-shot-1.png')}${card('/2026/12/29/other-news-of-the-day/zz', '/pics/other-one.png')}</section>`,
    [REAL]: `<title>Plane search at the bay airport</title><meta property="og:image" content="/pics/plane-shot-1.png?w=1200"><h1>Plane search</h1>${pad}`,
    '/2011/01/02/quiet-old-page/y2': `<title>Quiet page</title><h1>Quiet page</h1>${pad}`,
    '/embed-page-of-the-week/e1': `<title>Embed page</title><h1>Embed</h1>${pad}`,
  };
  const srv = http.createServer((q, s) => { const p = new URL(q.url, 'http://x').pathname; if (/^\/pics\//.test(p) && png) { s.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' }); return s.end(png); } s.writeHead(P[p] ? 200 : 404, { 'content-type': 'text/html' }); s.end(P[p] ? '<html><body>' + P[p] + '</body></html>' : 'gone'); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, url } = await start();
  await ctx.addInitScript(b => { globalThis.PP_VIDEO_GAP = 0; globalThis.PP_VIDEO_URL = () => b; }, base);
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  await page.evaluate(async () => { const V = chrome.runtime.getManifest().version; await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true } }); });
  png = Buffer.from(await page.evaluate(async () => { const c = new OffscreenCanvas(640, 400), x = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { x.fillStyle = `rgb(${r() * 255 | 0},${r() * 255 | 0},${r() * 255 | 0})`; x.fillRect(r() * 640, r() * 400, 20 + r() * 70, 20 + r() * 50); } const b = await c.convertToBlob({ type: 'image/png' }); let t = ''; for (const q of new Uint8Array(await b.arrayBuffer())) t += String.fromCharCode(q); return btoa(t); }), 'base64');

  // ---- whose picture is it?
  let r = await page.evaluate(([P, b]) => {
    const pic = b + '/pics/plane-shot-1.png', old = '/2007/05/10/old-harbor-story/x1', B = (h, u, p = pic) => PP_VIDEO.belongs(h, b + u, [p]);
    return { card: B(P[old], old).url, own: B(P['/2026/12/29/plane-search-at-the-bay-airport/abc123'], '/2026/12/29/plane-search-at-the-bay-airport/abc123').own, none: JSON.stringify(B(P[old], old, b + '/pics/never-there.png')),
      plain: B('<article><img src="/pics/plane-shot-1.png"><p>x</p></article>', old).own, zoom: B('<article><a href="/pics/plane-shot-1.png"><img src="/pics/plane-shot-1.png"></a></article>', old).own, both: B(P[old] + '<article><figure><img src="/pics/plane-shot-1.png"></figure><h1>x</h1></article>', old).own, away: B('<a href="https://elsewhere.com/a-long-story-of-the-day"><img src="/pics/plane-shot-1.png"></a>', old).own, day: new Date(PP_VIDEO.urlDay(b + old)).getFullYear() };
  }, [P, base]);
  ok(r.card === base + REAL && r.own === 1 && r.none === '{}', 'a picture in a card for another story belongs to that story: ' + r.card);
  ok(r.plain && r.zoom && r.both && r.away && r.day === 2007, 'the page\'s own picture stays its own (also with a link to the big picture, or in the story and a card)');

  // ---- the three kinds in Results
  await page.evaluate(async b => {
    const c = await PP_VIDEO.add('Skyline Storm'), D = 864e5, now = Date.now(), pic = { v: 'same', pct: 99, img: b + '/pics/plane-shot-1.png?w=540', t: null, k: 'cover' };
    const mk = (u, o) => { const k = PP_VIDEO.linkKey(b + u); return { k, url: b + u, site: '127.0.0.1', title: u.split('/').slice(-2)[0], kind: 'same', tk: 'none', at: now, st: 'new', src: ['google:pics:0'], pics: { 'v1:cover': { ...pic } }, ...o }; };
    const l = [mk('/2007/05/10/old-harbor-story/x1', { st: 'stolen', ansAt: now }), mk('/2011/01/02/quiet-old-page/y2'), mk('/embed-page-of-the-week/e1', { kind: 'embed', tk: 'embed', pics: undefined, net: 'x', who: '@skystorm', post: 'https://x.com/skystorm/status/2005000000000000001', quote: 'Video by &#8220;Skyline Storm&#8221;', pic: b + '/pics/plane-shot-1.png', pub: now - D, st: 'stolen', ansAt: now })];
    await FC.meta.set('vidRes:' + c.id, { items: Object.fromEntries(l.map(x => [x.k, x])), seen: {}, runs: [] });
    const blob = await (await fetch(b + '/pics/plane-shot-1.png')).blob();
    PP_CLIPS.list = async () => [{ id: 'v1', net: 'x', post: '2005000000000000000', url: 'https://x.com/skystorm/status/2005000000000000000', title: 'Plane', pub: now - 2 * D, at: now, len: 9, who: 'skystorm', stills: [{ s: 'cover', th: '', k: 'cover' }] }];
    PP_CLIPS.pics = async () => ({ cover: { b: blob, w: 640, h: 400 } }); window.NAMES = []; PP_EVIDENCE.ask = async () => '26-101'; const mk0 = PP_EVIDENCE.make; PP_EVIDENCE.make = async (...a) => { const q = await mk0(...a); window.NAMES.push({ url: a[1].url, V: a[2].video, name: q.name, size: q.blob.size, match: q.match }); let t = ''; for (const z of new Uint8Array(await q.blob.arrayBuffer())) t += String.fromCharCode(z); window.PDF = btoa(t); return q; };
    window.VST = s => { VS.st = s; };
  }, base);
  await page.evaluate(async () => { VST('new'); location.hash = '#video?tab=results'; VS.pub = 'any'; await render(true); });
  await page.waitForSelector('#csDetail');
  ok(await page.evaluate(() => /older than the video/.test(document.getElementById('csDetail').innerText) && !document.querySelector('#csDetail [data-act="vscap"]')), 'a page older than the video says so, and offers no capture');
  const sel = k => page.evaluate(async q => { const v = [...document.querySelectorAll('.cs-li')].map(e => e.dataset.v).find(z => z.endsWith(q)); await ACTS.cssel(v); }, k);
  await page.evaluate(async () => { VST('stolen'); await render(true); }); await page.waitForTimeout(1500); await sel('/x1'); await page.waitForSelector('[data-act="vsright"]', { timeout: 15000 });
  ok(await page.evaluate(() => { const w = document.querySelector('.vs-wrong'); return /only a link to another story/.test(w.innerText) && !document.querySelector('#csSteps [data-act="vsreport"]') && !document.querySelector('#csSteps [data-act="vscap"]'); }), 'a Stolen page with only a link to the story is checked by itself and says Wrong page, no report button');
  const bad = await page.evaluate(() => document.querySelector('.cs-li.on').dataset.v);
  await page.evaluate(v => ACTS.vsreport(v), bad);
  ok(await page.evaluate(() => window.NAMES.length === 0 && /no report was made. Press Use that story/.test(document.getElementById('toast').innerText)), 'no report is made for a wrong page, and it says what to press');
  // a capture of the wrong page does not count, and the way forward is the first, blue step (Ben, 2026-12-31)
  await page.evaluate(async () => { const x = (await vsItem(VS.sel))[1]; await chrome.storage.local.set({ log: [{ url: x.url, time: new Date().toISOString(), id: 'PP-1', saves: [{ at: new Date().toISOString() }] }] }); await render(true); });
  r = await page.evaluate(() => ({ first: document.querySelector('#csSteps .cs-step').innerText.replace(/\s+/g, ' '), blue: document.querySelector('#csSteps .btn.primary').textContent, t: document.getElementById('csSteps').innerText, ok: document.querySelectorAll('#csSteps .cs-step.ok').length }));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  ok(/Go to the right story/.test(r.first) && r.blue === 'Use that story' && /is of the wrong page, so it doesn't count/.test(r.t) && r.ok === 1 && /Three steps left/.test(r.t), 'Use that story is the first step, and the capture of the wrong page is not ticked ' + JSON.stringify([r.first, r.ok]));
  await page.click('#csDetail [data-act="vsmenu"]'); await page.waitForSelector('#rowMenu');
  ok(await page.evaluate(() => /Use the right story and make the report/.test(document.getElementById('rowMenu').innerText) && !document.querySelector('#rowMenu [data-act="vsreport"]')), 'the menu offers both in one go'); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click('#csSteps [data-act="vsright"]'); await page.waitForFunction(u => (e => e && e.dataset.k.endsWith(u) && /Plane search at the bay/.test(e.innerText))(document.getElementById('csDetail')), REAL, { timeout: 15000 });
  r = await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0], l = Object.values((await PP_VIDEO.results(c.id)).items).filter(x => x.via); return { n: l.length, st: l[0].st, pics: Object.keys(l[0].pics).length, day: new Date(l[0].pub).getDate(), t: document.body.innerText.includes('Wrong page') }; });
  ok(r.n === 1 && r.st === 'stolen' && r.pics === 1 && r.day === 29 && !r.t, 'Use that story moves the pictures and the answer, reads its title and date ' + JSON.stringify(r));

  ok(await page.evaluate(() => /Two steps left/.test(document.getElementById('csSteps').innerText) && !!document.querySelector('#csSteps .btn.primary[data-act="vscap"]')), 'the right story still needs its own capture');

  // ---- the report
  await page.click('#csSteps [data-act="vsreport"]'); await page.waitForFunction(() => window.NAMES.length === 1, null, { timeout: 60000 }); await page.waitForTimeout(800);
  r = await page.evaluate(async () => ({ ...window.NAMES[0], log: ((await chrome.storage.local.get('fcReports')).fcReports || []).length }));
  if (process.env.PDF) fs.writeFileSync(process.env.PDF + '1.pdf', Buffer.from(await page.evaluate(() => window.PDF), 'base64'));
  ok(r.url === base + REAL && r.size > 50000 && r.match && r.match.pct > 90 && r.V.first[0][1].t.endsWith('2005000000000000000') && r.V.rows.some(q => q[0] === 'Also seen on') && r.log === 1, 'the report names the right page, the first publication, lines the pictures up and is in Evidence: ' + r.name);
  ok(await page.evaluate(u => document.getElementById('csDetail').dataset.k.endsWith(u) && /Made .*Evidence reports/.test(document.getElementById('csSteps').innerText), REAL), 'the step shows that it was made');
  await sel('/e1'); await page.click('#csSteps [data-act="vsreport"]'); await page.waitForFunction(() => window.NAMES.length === 2, null, { timeout: 60000 });
  r = await page.evaluate(() => window.NAMES[1]);
  if (process.env.PDF) fs.writeFileSync(process.env.PDF + '2.pdf', Buffer.from(await page.evaluate(() => window.PDF), 'base64'));
  ok(r.V.verdict === 'Embedded post' && !r.match && r.V.rows.some(q => /\u201cSkyline Storm\u201d/.test(q[1].t || '')), 'an embedded post without a still gets its report too');

  // ---- the menu's one go: to the right story, then its report
  r = await page.evaluate(async b => { const c = (await PP_VIDEO.clients())[0], u = b + '/2007/05/10/old-harbor-story/x1', k = PP_VIDEO.linkKey(u), n = window.NAMES.length; await PP_VIDEO.resChange(c.id, q => { q.items = { [k]: { k, url: u, site: '127.0.0.1', kind: 'same', tk: '', st: 'stolen', at: Date.now(), pg: 1, real: b + '/2026/12/29/plane-search-at-the-bay-airport/abc123', pics: { 'v1:cover': { v: 'same', pct: 99, img: b + '/pics/plane-shot-1.png', k: 'cover' } } } }; q.seen = {}; }); await ACTS.vsrightrep(c.id + '|' + k); return [window.NAMES.length - n, window.NAMES[window.NAMES.length - 1].url]; }, base);
  ok(r[0] === 1 && r[1] === base + REAL, 'one press moves it and makes the report for the right story ' + JSON.stringify(r));

  // ---- by itself for pages still to answer
  r = await page.evaluate(async b => { const c = (await PP_VIDEO.clients())[0], u = b + '/2007/05/10/old-harbor-story/x1', k = PP_VIDEO.linkKey(u); await PP_VIDEO.resChange(c.id, q => { q.items = { [k]: { k, url: u, site: '127.0.0.1', kind: 'same', tk: '', st: 'new', at: Date.now(), need: 1, pics: { 'v1:cover': { v: 'same', pct: 99, img: b + '/pics/plane-shot-1.png', k: 'cover' } } } }; q.seen = {}; }); const how = await PP_VIDEO.onePage(c, { url: u }); const l = Object.values((await PP_VIDEO.results(c.id)).items); return [how, l.length, l[0].url, l[0].st, l[0].kind]; }, base);
  ok(r[0] === 'moved' && r[1] === 1 && r[2] === base + REAL && r[3] === 'new' && r[4] === 'same', 'a new result goes to the right story by itself ' + JSON.stringify(r));
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
