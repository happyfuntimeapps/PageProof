// Breaking News and Google's robot check (Ben's screenshot, 2026-12-04): a day where Google asked
// "are you a robot?" showed "done" and every client got a "No Image Found" row ready for the
// portal, though Google never searched most of them. Now: a client Google did not search gets no
// row and the day stays unfinished; Google already resting uses up no try; the next run finishes
// only the clients still to do; clients on the same site share one search; " - Ben" endings are
// left out of the search; days saved before the fix are read the safe way. Made-up names only.
const { start } = require('./h.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const D = new Date(), pad = n => String(n).padStart(2, '0');
  const ago = n => { const d = new Date(D.getFullYear(), D.getMonth(), D.getDate() - n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const Y = ago(1), OLD = ago(3);
  let base = '', robot = 1e9;
  const qs = [];
  const srv = http.createServer((q, r) => {
    const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/search') {
      const qq = u.searchParams.get('q'); qs.push(qq);
      if (/Gil Seven/.test(qq)) return send('text/html', `<html><body><div id="search"><a href="${base}/a/blocked/"><h3>blocked</h3></a></div></body></html>`);
      if (robot > 0 && /Fay Six/.test(qq) && robot--) return send('text/html', '<html><body>Our systems have detected unusual traffic from your computer network.</body></html>');
      return send('text/html', `<html><body><div id="search"><a href="${base}/a/story/"><h3>story</h3></a></div></body></html>`);
    }
    if (u.pathname === '/a/story/') return send('text/html', `<html><head><title>Story</title><meta property="article:published_time" content="${Y}T09:30:00-05:00"></head><body><h1>Story</h1><figure><img src="${base}/img/p.jpg"><figcaption>Wire photo</figcaption></figure></body></html>`);
    if (u.pathname === '/img/p.jpg') { r.writeHead(200, { 'content-type': 'image/jpeg' }); return r.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9])); }
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + srv.address().port;

  const nm = await page.evaluate(() => [PP_NEWS.searchName('Michael Nigro - Ben'), PP_NEWS.searchName('Richard Harbus -Ben'), PP_NEWS.searchName('Helayne Seidman - Jessica'), PP_NEWS.searchName('Mary Smith-Jones'), PP_NEWS.lastOf(PP_NEWS.searchName('Robert Sabo - Ben'))]);
  ok(nm.join('|') === 'Michael Nigro|Richard Harbus|Helayne Seidman|Mary Smith-Jones|Sabo', 'the " - Ben" ending is left out of the Google search and the last name: ' + nm.join(' · '));

  await page.evaluate(async base => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true }, fcRest: {}, fcTextRest: {} });
    globalThis.PP_NEWS_URL = (q, d, s) => base + '/search?q=' + encodeURIComponent(q) + '&d=' + d + '&s=' + (s || 0);
    const cl = sites => ({ on: true, sites, words: [], added: Date.now() - 40 * PP_NEWS.DAY });
    await PP_NEWS.setCfg({ auto: false, clients: { 'Ann One - Ben': cl(['bay-news.example']), 'Bo Two': cl(['bay-news.example']), 'Cy Three': cl(['other-paper.example']), 'Dee Four': cl(['bay-news.example']), 'Eve Five': cl(['bay-news.example']), 'Fay Six': cl(['bay-news.example']) } });
  }, base);

  // ---- a robot check part way: the clients Google did not search are not "No Image Found"
  const a = await page.evaluate(async Y => {
    const r = await PP_NEWS.runDay(Y, { by: 'auto' });
    const d = await PP_NEWS.getDay(Y), rows = PP_NEWS.rowsOf(d, await PP_NEWS.clients());
    return { robot: !!r.robot, done: d.done, dayDone: PP_NEWS.dayDone(d), wait: PP_NEWS.pendingOf(d), rows: rows.map(x => x.client + ':' + x.statuses.join()), tries: d.gTries, retry: d.retryAt - Date.now(), alarm: (await chrome.storage.local.get('bnRetry')).bnRetry, miss: await PP_NEWS.missing(), auto: await PP_NEWS.missing(new Date(), true) };
  }, Y);
  ok(qs[0] === '"Ann One" BAY-NEWS' && qs[4] === '"Fay Six" BAY-NEWS', 'one Google search per client, like by hand (4.138), without " - Ben": ' + JSON.stringify(qs));
  ok(a.robot && qs.length === 5, 'Google stops at the robot check, the other site is not searched: ' + qs.length + ' searches');
  ok(!a.done && !a.dayDone && a.wait.join() === 'Cy Three,Fay Six', 'the day is NOT done, 2 clients are still to search: ' + JSON.stringify(a.wait));
  ok(a.rows.length === 4 && !a.rows.some(x => /Cy Three|Fay Six/.test(x)) && a.rows.every(x => /:none$/.test(x)), 'No Image Found rows only for the 4 clients Google really searched: ' + a.rows.join(', '));
  ok(a.tries === 1 && a.retry > 3500000 && a.alarm && a.alarm.day === Y, 'one try used, it searches again by itself after the rest: ' + JSON.stringify({ tries: a.tries, mins: Math.round(a.retry / 60000) }));
  ok(a.miss.includes(Y) && !a.auto.includes(Y), 'the day shows as to do, but opening a page does not start it again while Google rests');

  // ---- Google already resting: nothing searched, no try used
  const b = await page.evaluate(async Y => { const r = await PP_NEWS.runDay(Y, { by: 'you' }); const d = await PP_NEWS.getDay(Y); return { why: r.why, tries: d.gTries, wait: PP_NEWS.pendingOf(d).length }; }, Y);
  ok(b.why === 'resting' && b.tries === 1 && b.wait === 2 && qs.length === 5, 'Search again while Google rests searches nothing and uses up no try: ' + JSON.stringify(b));

  // ---- the page says so
  await page.goto(url('app.html#bn?day=' + Y)); await page.waitForTimeout(2500);
  const ui = await page.evaluate(() => { const t = document.body.innerText; return { part: /partly searched/.test(t), notYet: /2 clients are not searched yet/.test(t), row: (t.match(/Not searched yet: Google was resting/g) || []).length, done7: !!document.querySelector('.bnday.now.ok') }; });
  ok(ui.part && ui.notYet && ui.row === 2 && !ui.done7, 'the day card says partly searched, 2 clients not searched yet, their rows say so, the 7-day box is not green: ' + JSON.stringify(ui));

  const btn = await page.evaluate(() => !!document.querySelector('[data-act="bntry"]'));
  ok(btn, 'while Google rests, the day card has a Try anyway button');

  // ---- Try anyway (Ben, 2026-12-04): searches while Google rests; a robot check opens in a tab
  // in front of you, and once Google shows results there the search carries on. Only the 2
  // clients still to do are searched.
  robot = 1;
  const c = await page.evaluate(async Y => {
    const d0 = await PP_NEWS.getDay(Y); d0.entered = { 'Bo Two|none': 1 }; await PP_NEWS.putDay(d0);
    const before = await FC.textResting('google');
    let shown = 0; const o = chrome.tabs.create; chrome.tabs.create = function (x) { if (x && x.active) shown++; return o.apply(this, arguments); };
    const r = await PP_NEWS.runDay(Y, { by: 'you', force: true });
    chrome.tabs.create = o;
    const d = await PP_NEWS.getDay(Y), rows = PP_NEWS.rowsOf(d, await PP_NEWS.clients());
    return { before: !!before, after: await FC.textResting('google'), shown, robot: !!r.robot, done: PP_NEWS.dayDone(d), rows: rows.length, tries: d.gTries, kept: !!d.entered['Bo Two|none'], clients: Object.keys(d.clients).length };
  }, Y);
  ok(c.before && c.shown === 1 && !c.robot && !c.after, 'Try anyway searched though Google rested, showed the robot check in a tab, and the rest ended once it was answered: ' + JSON.stringify(c));
  ok(qs.length === 8 && qs.slice(5).filter(x => /Fay Six/.test(x)).length === 2 && qs.slice(5).some(x => /Cy Three/.test(x)), 'only the clients still to do were searched (Fay twice: the hidden try and the tab you answered): ' + JSON.stringify(qs.slice(5)));
  ok(c.done && c.rows === 6 && c.tries === 0 && c.kept && c.clients === 6, 'then the day is done with all 6 rows, and Entered marks are kept: ' + JSON.stringify(c));

  // ---- Try anyway, and you close the robot tab: it stops as before, nothing marked searched
  robot = 1e9;
  const e = await page.evaluate(async Y => {
    await PP_NEWS.putDay({ day: Y, done: false, gV: 1, clients: { 'Fay Six': { sites: ['bay-news.example'], arts: [], google: 0, gMiss: ['bay-news.example'] } }, left: [], entered: {} });
    const o = chrome.tabs.create; chrome.tabs.create = async function (x) { const t = await o.apply(this, arguments); if (x && x.active) setTimeout(() => chrome.tabs.remove(t.id), 800); return t; };
    const r = await PP_NEWS.runDay(Y, { by: 'you', force: true });
    chrome.tabs.create = o;
    const d = await PP_NEWS.getDay(Y);
    return { robot: !!r.robot, wait: PP_NEWS.pendingOf(d), rest: !!(await FC.textResting('google')), fayRow: PP_NEWS.rowsOf(d, []).some(x => x.client === 'Fay Six') };
  }, Y);
  ok(e.robot && e.wait.includes('Fay Six') && e.rest && !e.fayRow, 'closing the robot tab stops it: the client stays not searched and Google rests again: ' + JSON.stringify(e));

  // ---- a day saved before this fix (done after 3 robot checks): read the safe way
  const L = await page.evaluate(async OLD => {
    await PP_NEWS.putDay({ day: OLD, done: true, robot: true, gTries: 3, gGaveUp: true, clients: { 'Bo Two': { sites: ['bay-news.example'], arts: [], google: 0 }, 'Dee Four': { sites: ['bay-news.example'], arts: [], google: 4 } }, left: [], entered: {} });
    const d = await PP_NEWS.getDay(OLD);
    return { done: PP_NEWS.dayDone(d), wait: PP_NEWS.pendingOf(d), rows: PP_NEWS.rowsOf(d, []).map(x => x.client), auto: (await PP_NEWS.missing(new Date(), true)).includes(OLD) };
  }, OLD);
  ok(!L.done && L.wait.join() === 'Bo Two' && L.rows.join() === 'Dee Four' && L.auto, 'an old day that was marked done after robot checks: the client Google never answered for is to do again, no row for it: ' + JSON.stringify(L));

  // ---- 4.138: an article Google listed that cannot be opened: "check by hand", never No Image Found
  robot = 0;
  const g = await page.evaluate(async D5 => {
    await chrome.storage.local.set({ fcRest: {}, fcTextRest: {} });
    await PP_NEWS.updClient('Gil Seven', x => { x.on = true; x.sites = ['gil-news.example']; x.words = []; x.added = Date.now() - 40 * PP_NEWS.DAY; });
    await PP_NEWS.runDay(D5, { by: 'you' });
    const d = await PP_NEWS.getDay(D5), rows = PP_NEWS.rowsOf(d, await PP_NEWS.clients()), x = d.clients['Gil Seven'];
    return { unread: (x.unread || []).length, row: rows.some(r => r.client === 'Gil Seven'), listedAnn: (d.clients['Ann One - Ben'].listed || []).length, googleAnn: d.clients['Ann One - Ben'].google };
  }, ago(5));
  ok(g.unread === 1 && !g.row, 'an article Google listed that could not be opened makes "check by hand", not a No Image Found row: ' + JSON.stringify(g));
  ok(g.listedAnn === 1 && g.googleAnn === 1, 'what Google listed for each client is kept, to compare with a by-hand search');
  await page.goto(url('app.html#bn?day=' + ago(5))); await page.reload(); await page.waitForTimeout(2500);
  const gv = await page.evaluate(() => { const t = document.body.innerText; return { hand: /Check by hand:/.test(t), listed: /Google listed 1 link/.test(t) }; });
  ok(gv.hand && gv.listed, 'the day shows Check by hand and how many links Google listed: ' + JSON.stringify(gv));

  // ---- a search whose page was refreshed (Ben, 2026-12-04: "stuck at 4%"): no endless "Searching now"
  const st = await page.evaluate(async Y => {
    await PP_NEWS.putDay({ day: Y, done: false, gV: 1, clients: { 'Fay Six': { sites: ['bay-news.example'], arts: [], google: 0, gMiss: ['bay-news.example'] } }, left: [], entered: {}, retryAt: Date.now() + 3600000 });
    await chrome.storage.local.set({ bnRun: { day: Y, start: Date.now() - 600000, beat: Date.now() - 300000, by: 'you', clients: 6, step: 'google', gDone: 1, gTotal: 7, read: 0, total: 0, found: 0, now: 'Google: x', end: 0 } });
    return 1;
  }, Y);
  await page.goto(url('app.html#bn?day=' + Y)); await page.reload(); await page.waitForTimeout(2500);
  const sv = await page.evaluate(() => { const t = document.body.innerText; return { live: /Searching now/.test(t), stopped: /The last search stopped part way/.test(t), btn: !!document.querySelector('[data-act="bntry"]:not([disabled])') }; });
  ok(st && !sv.live && sv.stopped && sv.btn, 'a search stopped by a page refresh says so, with Try anyway, instead of "Searching now" at 4%: ' + JSON.stringify(sv));
  // ---- the wait between Google searches is shown on the search card
  const wv = await page.evaluate(() => { const box = document.createElement('div'); box.innerHTML = bnRunCard({ day: PP_NEWS.yesterday(), clients: 6, step: 'google', gDone: 1, gTotal: 7, read: 0, total: 0, found: 0, beat: Date.now(), waitUntil: Date.now() + 61000, now: 'Google: x' }); return box.textContent; });
  ok(/Next Google search in 61 s/.test(wv), 'the search card counts down to the next Google search: ' + (wv.match(/Next Google search in \d+ s/) || [''])[0]);

  // ---- Keep searching (Ben, 2026-12-04): Google's robot check shows in front of you when you are at the PC
  const RV = require('fs').readFileSync(require('path').join(__dirname, '../../extension/revsearch.js'), 'utf8');
  ok(/if \(job\.auto && !job\.bigTest && !t\.asked && await youAreHere\(\)\)/.test(RV) && /api\.idle\.queryState\(120/.test(RV) && /AUTO_ASK_MS = 5 \* 60000/.test(RV) && /restAfterRobot\(t, true\)/.test(RV), 'Keep searching shows the robot check when you used the PC in the last 2 minutes, and rests as before if not answered in 5 minutes or you are away');
  ok(/if \(job\.auto \? t\.engine !== 'bing' : !BG\) \{ show\(\);/.test(RV), 'the robot tab comes to the front for Keep searching (never for Bing)');
  ok(/function captchaCleared[\s\S]{0,600}hideSearchWindow\(t\.tabId\)/.test(RV) && /state: 'minimized'/.test(RV.slice(RV.indexOf('async function hideSearchWindow'))), 'after you answer the robot check, the searching window is minimized again and your window gets the focus back');

  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
