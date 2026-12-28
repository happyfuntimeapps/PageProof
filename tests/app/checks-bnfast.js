// Breaking News is faster (Ben, 2026-12-28: "far too slow to be useful for us"). Clients are ready
// one by one, a closed page's search is carried on, and days next to each other share one Google
// search. The same articles must still be found. Made-up names and sites only.
const { start } = require('./h.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const D = new Date(), pad = n => String(n).padStart(2, '0');
  const ago = n => { const d = new Date(D.getFullYear(), D.getMonth(), D.getDate() - n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const slashed = d => d.replace(/-/g, '/');
  // The pretend paper: { path: { day, by (credit), dated (the page says its day) } }
  const ARTS = {}, art = (day, slug, by, o = {}) => { ARTS[(o.plain ? '/news/' : '/' + slashed(day) + '/') + slug + '/'] = { day, by, ...o }; };
  for (const [i, who] of [[1, 'Ann One'], [2, 'Bo Two'], [3, 'Ann One'], [3, 'Cy Three'], [1, 'Cy Three']]) art(ago(i), who.replace(' ', '-').toLowerCase(), who);
  for (let i = 1; i <= 3; i++) for (let k = 0; k < 14; k++) art(ago(i), 'dee-' + k, 'Dee Four');     // more than 30 in 3 days
  art(ago(2), 'eve', 'Eve Five', { plain: true, dated: false });                                       // no day anywhere
  let base = '', qs = [];
  const srv = http.createServer((q, r) => {
    const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/search') {
      const qq = u.searchParams.get('q'), d = u.searchParams.get('d'), s = +u.searchParams.get('s') || 0, [f, t] = d.split('..');
      qs.push({ q: qq, d, s, at: Date.now() });
      const hit = Object.entries(ARTS).filter(([, a]) => qq.includes('"' + a.by + '"') && a.day >= f && a.day <= (t || f)).map(([p]) => p);
      const pg = hit.slice(s, s + 10);
      return send('text/html', `<html><body><div id="search">${pg.map(p => `<a href="${base}${p}"><h3>x</h3><cite>bay-news.example</cite></a>`).join('')}</div>${hit.length > s + 10 ? '<a id="pnnext" href="#">Next</a>' : ''}</body></html>`);
    }
    const a = ARTS[u.pathname];
    if (a) return send('text/html', `<html><head><title>Story ${u.pathname}</title>${a.dated === false ? '' : `<meta property="article:published_time" content="${a.day}T09:30:00-05:00">`}</head><body><h1>Story</h1><figure><img src="${base}/img${u.pathname}p.jpg"><figcaption>${a.by} for Bay News</figcaption></figure>${'<p>words</p>'.repeat(600)}</body></html>`);
    if (/^\/img/.test(u.pathname)) { r.writeHead(200, { 'content-type': 'image/jpeg' }); return r.end(Buffer.from([0xff, 0xd8, 0xff, 0xd9])); }
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + srv.address().port;
  await ctx.addInitScript(base => { globalThis.PP_NEWS_URL = (q, d, s) => base + '/search?q=' + encodeURIComponent(q) + '&d=' + d + '&s=' + (s || 0); }, base);
  const open = async (p, gap = 0) => { const page = await ctx.newPage(); if (gap) await page.addInitScript(g => { globalThis.PP_NEWS_GAP = g; }, gap); page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); }); await page.goto(url(p)); await page.waitForTimeout(700); return page; };
  let page = await open('app.html#help', 2500);
  const setup = names => page.evaluate(async names => {
    const v = chrome.runtime.getManifest().version;
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: v, ppReconnectVer: v, ppCheckup: { ver: v, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true }, fcRest: {}, fcTextRest: {} });
    await PP_NEWS.setCfg({ auto: false, clients: Object.fromEntries(names.map(n => [n, { on: true, sites: ['bay-news.example'], words: [], added: Date.now() }])) });
  }, names);
  const wipe = () => page.evaluate(async () => { for (const d of (await FC.meta.get('bnDays')) || []) await FC.DB.del('meta', 'bnDay:' + d); await FC.meta.set('bnDays', []); });
  const Y = ago(1);

  // ---- 1. clients are ready one by one, the one in the paper lately first; answers stay
  await setup(['Ann One', 'Bo Two', 'Cy Three']);
  const one = await page.evaluate(async ({ Y, B }) => {
    await PP_NEWS.putDay({ day: B, done: true, gV: 1, clients: { 'Cy Three': { sites: ['bay-news.example'], gMiss: [], arts: [{ url: 'https://bay-news.example/x', key: 'bay-news.example/x', pics: [{ img: 'x', status: 'new' }], status: 'look' }] } }, left: [], entered: {} });
    const p = PP_NEWS.runDay(Y, { by: 'you' });
    let d = null; for (let i = 0; i < 60 && !(d && (d.clients['Cy Three'].arts.length)); i++) { await new Promise(r => setTimeout(r, 100)); d = await PP_NEWS.getDay(Y); }
    const cls = await PP_NEWS.clients(), mid = { going: !PP_NEWS.live().end, wait: PP_NEWS.pendingOf(d), done: d.done, rows: PP_NEWS.rowsOf(d, cls).map(x => x.client + ':' + x.statuses[0]) };
    // Answered while it searches, then one answer and one Entered taken back.
    const art = d.clients['Cy Three'].arts[0]; art.status = 'skip'; await PP_NEWS.putDay(d);
    await PP_NEWS.markEntered(Y, 'Cy Three|' + art.key);
    for (let i = 0; i < 60 && PP_NEWS.live().ready < 2; i++) await new Promise(r => setTimeout(r, 100));
    const d2 = await PP_NEWS.getDay(Y), kept = d2.clients['Cy Three'].arts[0].status + (d2.entered['Cy Three|' + art.key] ? ' entered' : '');
    d2.clients['Cy Three'].arts[0].status = 'look'; await PP_NEWS.putDay(d2); await PP_NEWS.markEntered(Y, 'Cy Three|' + art.key, false);
    await p; const d3 = await PP_NEWS.getDay(Y);
    return { mid, kept, back: d3.clients['Cy Three'].arts[0].status + (d3.entered['Cy Three|' + art.key] ? ' entered' : ''), done: PP_NEWS.dayDone(d3), rows: PP_NEWS.rowsOf(d3, cls).map(x => x.client + ':' + x.statuses[0]) };
  }, { Y, B: ago(9) });
  ok(/Cy Three/.test(qs[0].q), 'the client in the paper lately is searched first: ' + qs.map(x => x.q).join(' | '));
  ok(one.mid.going && !one.mid.done && one.mid.rows.join() === 'Cy Three:new' && one.mid.wait.join() === 'Ann One,Bo Two', 'the first client is ready while the others are still searched, and those get no No Image Found row yet: ' + JSON.stringify(one.mid));
  ok(one.kept === 'skip entered' && one.back === 'look', 'answers given, and taken back, while it searches stay: ' + one.kept + ' / ' + one.back);
  ok(one.done && one.rows.join() === 'Ann One:new,Bo Two:none,Cy Three:new', 'at the end the day is done with every row: ' + one.rows.join());

  // ---- 2. searched again: a page closed part way leaves a finished day finished
  await page.evaluate(Y => { PP_NEWS.runDay(Y, { by: 'you' }); }, Y);
  await page.waitForFunction(() => PP_NEWS.live() && PP_NEWS.live().ready >= 1, null, { timeout: 15000 });
  await page.close(); page = await open('app.html#help', 2500);
  const re = await page.evaluate(async Y => ({ done: PP_NEWS.dayDone(await PP_NEWS.getDay(Y)), active: await PP_NEWS.runActive(), rows: PP_NEWS.rowsOf(await PP_NEWS.getDay(Y), await PP_NEWS.clients()).length }), Y);
  ok(re.done && !re.active && re.rows === 3, 'Search again cut off by closing the page: the day stays finished with its 3 rows: ' + JSON.stringify(re));

  // ---- 3. a closed page's search is carried on by the next page
  await wipe(); qs = [];
  await page.evaluate(Y => { PP_NEWS.runDay(Y, { by: 'you' }); }, Y);
  await page.waitForFunction(() => PP_NEWS.live() && PP_NEWS.live().ready >= 1, null, { timeout: 15000 });
  await page.close(); page = await open('app.html#bn', 2500);
  for (let i = 0; i < 60 && !(await page.evaluate(async Y => PP_NEWS.dayDone(await PP_NEWS.getDay(Y)), Y)); i++) await page.waitForTimeout(500);
  await page.waitForTimeout(800);
  const on = await page.evaluate(async Y => { const d = await PP_NEWS.getDay(Y); return { done: PP_NEWS.dayDone(d), rows: PP_NEWS.rowsOf(d, await PP_NEWS.clients()).map(x => x.client + ':' + x.statuses[0]), shown: document.querySelectorAll('.bnart').length }; }, Y);
  ok(on.done && on.rows.join() === 'Ann One:new,Bo Two:none,Cy Three:new', 'the next page carried it on by itself to the end: ' + JSON.stringify(on));
  ok(qs.length <= 4 && qs.filter(x => x.q === qs[0].q).length === 1, 'the client already searched was not searched twice: ' + qs.map(x => x.q).join(' | '));
  const gaps = qs.slice(1).map((x, i) => x.at - qs[i].at);
  ok(gaps.every(g => g >= 2200), 'the wait between Google searches holds across the two pages: ' + gaps.join(', ') + ' ms (at least 2500 from page to page)');
  ok(on.shown === 2, 'the page shows the articles without a refresh: ' + on.shown);

  // ---- 4. three days in one search give the same as day by day
  await page.close(); page = await open('app.html#help');
  const days = [ago(3), ago(2), ago(1)];
  const both = async names => {
    await setup(names); const out = [];
    for (const how of ['day by day', 'together']) {
      await wipe(); qs = [];
      const rows = await page.evaluate(async ({ days, how }) => {
        if (how === 'together') await PP_NEWS.runDays(days, { by: 'you' }); else for (const d of days) await PP_NEWS.runDay(d, { by: 'you' });
        const o = []; for (const x of days) { const d = await PP_NEWS.getDay(x); o.push([x, PP_NEWS.dayDone(d), ...PP_NEWS.rowsOf(d, await PP_NEWS.clients()).map(r => r.client + ' ' + r.statuses[0] + ' ' + r.url.replace(/^http:\/\/[^/]+/, '')).sort()]); }
        return o;
      }, { days, how });
      out.push({ rows: JSON.stringify(rows), n: rows.reduce((a, r) => a + r.length - 2, 0), qs: qs.length, first: qs[0].d });
    }
    return out;
  };
  const [a, b] = await both(['Ann One', 'Bo Two', 'Cy Three']);
  ok(a.rows === b.rows && b.n === 9, '3 days together give the very same rows as day by day: ' + b.rows);
  ok(a.qs === 9 && b.qs === 3 && b.first === days[0] + '..' + days[2], 'with 3 Google searches in place of 9');
  const [c, d] = await both(['Dee Four']);
  ok(c.rows === d.rows && d.n === 42, 'a client with more articles than one search shows is searched day by day after all, same 42 articles: ' + c.n + ' / ' + d.n + ', ' + c.qs + ' / ' + d.qs + ' searches');
  const [e, f] = await both(['Eve Five']);
  ok(e.rows === f.rows && /Eve Five new/.test(f.rows), 'an article that does not say its day is put on the right day by searching day by day: ' + f.rows);
  const g = await page.evaluate(() => [PP_NEWS.groupDays(['2026-12-24', '2026-12-27', '2026-12-25', '2026-12-26', '2026-12-29']), PP_NEWS.groupDays(['2026-12-31', '2027-01-01'])]);
  ok(JSON.stringify(g) === '[[["2026-12-24","2026-12-25","2026-12-26"],["2026-12-27"],["2026-12-29"]],[["2026-12-31","2027-01-01"]]]', 'only days next to each other share a search, at most 3: ' + JSON.stringify(g));
  if (process.env.BNF_SHOT) {
    await setup(['Ann One', 'Bo Two', 'Cy Three']); await wipe(); await page.close(); page = await open('app.html#bn', 6000);
    await page.evaluate(days => { PP_NEWS.runDays(days, { by: 'you', range: { from: days[0], to: days[2], i: 1, k: 3, n: 5 } }); setTimeout(() => render(true), 300); }, days);
    await page.waitForTimeout(5000); await page.screenshot({ path: process.env.BNF_SHOT });
  }
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
