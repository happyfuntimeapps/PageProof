// Breaking News: search a date range (Ben, 2026-12-03). "Sometimes we have to search multiple days
// at a time due to being out a couple days or holidays or vacations." From / To: each day is
// searched one after another and saved as its own day (its own portal rows), days already done
// are left alone, and the searched days count for the 7-day check-in alert, while days nobody
// searched don't make a client look quiet. Made-up names and sites only.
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
  // A pretend Google and news site: one article a day, a credited photo on 2 days ago only.
  let base = '';
  const srv = http.createServer((q, r) => {
    const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/search') { const [f, t] = u.searchParams.get('d').split('..'), dd = Array.from({ length: 90 }, (_, i) => ago(i)).filter(x => x >= f && x <= (t || f)); return send('text/html', `<html><body><div id="search">${dd.map(d => `<a href="${base}/a/${d}/story/"><h3>story ${d}</h3></a>`).join('')}</div></body></html>`); }
    const m = /^\/a\/(\d{4}-\d\d-\d\d)\/story\/$/.exec(u.pathname);
    if (m) { const cap = m[1] === ago(2) ? 'Gus Away for Bay News' : 'Wire photo'; return send('text/html', `<html><head><title>Story of ${m[1]}</title><meta property="article:published_time" content="${m[1]}T09:30:00-05:00"></head><body><h1>Story of ${m[1]}</h1><figure><img src="${base}/img/p.jpg"><figcaption>${cap}</figcaption></figure><p>Gus Away was there.</p></body></html>`); }
    if (u.pathname === '/img/p.jpg') { r.writeHead(200, { 'content-type': 'image/jpeg' }); return r.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9])); }
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + srv.address().port;

  const r = await page.evaluate(async ({ base, A }) => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true } });
    globalThis.PP_NEWS_URL = (q, d, s) => base + '/search?q=' + encodeURIComponent(q) + '&d=' + d + '&s=' + (s || 0);
    const N = PP_NEWS, out = {};
    await N.setCfg({ auto: false, clients: { 'Gus Away': { on: true, sites: ['bay-news.example'], words: [], added: Date.now() - 40 * N.DAY } } });
    // Found 12 days ago, then searched every day up to 6 days ago, then away (5 days nobody searched).
    await N.putDay({ day: A[12], done: true, clients: { 'Gus Away': { arts: [{ url: 'https://bay-news.example/x', key: 'bay-news.example/x', title: 'x', pics: [{ img: 'x', status: 'new' }], status: 'look' }] } }, left: [], entered: {} });
    for (let i = 11; i >= 6; i--) await N.putDay({ day: A[i], done: true, clients: { 'Gus Away': { arts: [] } }, left: [], entered: {} });
    let Q = await N.quiet();
    out.before = Q.rows[0];
    // The range box's days: the 5 missed days to search, the done ones left alone.
    const G = await N.rangeDays(A[8], A[1]);
    out.todo = G.todo; out.doneDays = G.days.filter(x => x.done).length;
    const G2 = await N.rangeDays(A[8], A[1], { again: true });
    out.again = G2.todo.length;
    const G3 = await N.rangeDays(A[1], A[8]);
    out.swapped = G3.from === A[8] && G3.to === A[1];
    const G4 = await N.rangeDays(A[0], A[0]);
    out.noToday = G4.to === A[1] && G4.clipped;
    const G5 = await N.rangeDays(A[80], A[1]);
    out.cap = G5.days.length === N.RANGE_MAX && G5.clipped;
    // Search the 5 missed days (only 3 here, to keep it quick): 3 to 1 days ago.
    const ran = await N.runRange(A[3], A[1], { by: 'you' });
    out.ran = { ran: ran.ran, found: ran.found, why: ran.why, left: ran.left };
    out.days = {};
    for (const i of [3, 2, 1]) { const d = await N.getDay(A[i]); out.days[i] = d && { done: d.done, arts: (d.clients['Gus Away'] || {}).arts.length, rows: N.rowsOf(d, await N.clients()).map(x => x.statuses[0]) }; }
    // Running it again leaves the done days alone.
    const again = await N.runRange(A[3], A[1], { by: 'you' });
    out.second = again.ran.length;
    Q = await N.quiet();
    out.after = Q.rows[0];
    return out;
  }, { base, A: Array.from({ length: 90 }, (_, i) => ago(i)) });
  ok(r.before && !r.before.quiet && r.before.behind && r.before.unsearched === 5 && r.before.missFrom === ago(5) && r.before.missTo === ago(1), '12 days with nothing, but 5 of them nobody searched: not "time to check in", "search those days" instead: ' + JSON.stringify(r.before));
  ok(JSON.stringify(r.todo) === JSON.stringify([ago(5), ago(4), ago(3), ago(2), ago(1)]) && r.doneDays === 3, 'range 8 to 1 days ago: the 5 missed days to search, the 3 done days left alone: ' + JSON.stringify(r.todo));
  ok(r.again === 8, 'tick "search again too": all 8 days');
  ok(r.swapped && r.noToday && r.cap, 'From after To is swapped, today is never searched (only up to yesterday), and a range is at most 31 days');
  ok(JSON.stringify(r.ran.ran) === JSON.stringify([ago(3), ago(2), ago(1)]) && r.ran.why === '' && r.ran.left.length === 0, 'the range is searched oldest first, one day after another: ' + JSON.stringify(r.ran));
  ok(r.days[3] && r.days[3].done && r.days[2].done && r.days[1].done, 'each day is saved as its own searched day');
  ok(r.days[2].arts === 1 && r.days[2].rows[0] === 'new' && r.days[3].rows[0] === 'none' && r.days[1].rows[0] === 'none', 'each day has its own portal rows (the find on its day, No Image Found on the others): ' + JSON.stringify(r.days));
  ok(r.second === 0, 'searching the same range again leaves the done days alone');
  ok(r.after && r.after.last === ago(2) && !r.after.quiet && r.after.unsearched === 0, 'the range\'s find counts as the last photo found, and its days count as searched: ' + JSON.stringify(r.after));

  // ---- the page: the box, from the Past days button
  await page.goto(url('app.html#bn?tab=past')); await page.waitForTimeout(1500);
  ok(await page.$('[data-act="bnrange"]') !== null, 'Past days has a Search a date range button');
  await page.click('.bncmd [data-act="bnrange"]'); await page.waitForTimeout(800);
  const box = await page.evaluate(() => { const b = document.getElementById('bnRange'); return b ? { t: b.textContent.replace(/\s+/g, ' '), from: b.querySelector('#bnRFrom').value, to: b.querySelector('#bnRTo').value, go: b.querySelector('#bnRGo').textContent.trim() } : null; });
  ok(box && box.from === ago(5) && box.to === ago(4) && /2 days to search/.test(box.t) && /Search 2 days/.test(box.go), 'the box opens with the days not searched yet: ' + JSON.stringify(box && { from: box.from, to: box.to, go: box.go }));
  if (process.env.BNR_SHOT) await page.screenshot({ path: process.env.BNR_SHOT + '/box.png' });
  await page.fill('#bnRFrom', ago(9)); await page.dispatchEvent('#bnRFrom', 'change'); await page.waitForTimeout(800);
  const box2 = await page.evaluate(() => document.getElementById('bnRange').textContent.replace(/\s+/g, ' '));
  ok(/2 days to search/.test(box2) && /4 days already searched, left alone/.test(box2), 'changing From updates the count (done days left alone): ' + box2.slice(0, 300));
  await page.evaluate(base => { globalThis.PP_NEWS_URL = (q, d, s) => base + '/search?q=' + encodeURIComponent(q) + '&d=' + d + '&s=' + (s || 0); }, base);
  await page.click('#bnRGo');
  await page.waitForFunction(() => /#bn\?tab=past/.test(location.hash), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(1000);
  const fin = await page.evaluate(async A => ({ d5: !!((await PP_NEWS.getDay(A[5])) || {}).done, d4: !!((await PP_NEWS.getDay(A[4])) || {}).done, toast: (document.querySelector('.toast, #toast, .ktoast') || {}).textContent || '' }), Array.from({ length: 10 }, (_, i) => ago(i)));
  ok(fin.d5 && fin.d4, 'Search 2 days from the box searches both days and comes back to Past days: ' + JSON.stringify(fin));

  // ---- Home: several days not searched opens the box with them
  await page.evaluate(async A => { for (const day of [A[1], A[2]]) await FC.DB.del('meta', 'bnDay:' + day); await FC.meta.set('bnDays', ((await FC.meta.get('bnDays')) || []).filter(d => d !== A[1] && d !== A[2])); }, Array.from({ length: 10 }, (_, i) => ago(i)));
  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  const home = await page.evaluate(() => { const a = [...document.querySelectorAll('#homeJobs a')].find(x => /range=/.test(x.getAttribute('href') || '')); return a ? { href: a.getAttribute('href'), t: a.textContent.trim() } : null; });
  ok(home && home.href === '#bn?range=' + ago(2) + '_' + ago(1) && /Search 2 days/.test(home.t), 'Home: 2 days not searched, one button to search them both: ' + JSON.stringify(home));
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
