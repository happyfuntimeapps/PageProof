// New tools (Ben's picks, 2026-11-24): Credit search, Watching, Registrations and Find the company
// (names it goes by, the research steps, the company card and its status on copies).
// Made-up sites and names only.
const { start } = require('./h.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const day = n => new Date(Date.now() - n * 864e5).toISOString();
  // Two pictures: "ours" (the client's photo) and "other".
  const pics = await page.evaluate(async ({ d1, d10 }) => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true } });
    const mk = async seed => { const c = new OffscreenCanvas(640, 480), x = c.getContext('2d'); let s = seed; for (let i = 0; i < 640; i += 8) for (let j = 0; j < 480; j += 8) { s = (s * 16807) % 2147483647; x.fillStyle = `rgb(${s % 256},${(s >> 8) % 256},${(s >> 16) % 256})`; x.fillRect(i, j, 8, 8); } x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 480); return c.convertToBlob({ type: 'image/jpeg', quality: 0.95 }); };
    const ours = await mk(7), other = await mk(99), third = await mk(1234);
    const look = await FC.lookHash(ours), look3 = await FC.lookHash(third);
    // The files, for the real photo check (2026-12-23: a small look alone adds no copy).
    const root = await navigator.storage.getDirectory(), top = await root.getDirectoryHandle('Photos', { create: true });
    await RS_DB.put('handles', 'fcRoot', top);
    let dir = top; for (const d of ['Harbor Times', '2026', 'Q4']) dir = await dir.getDirectoryHandle(d, { create: true });
    for (const [n, b] of [['a.jpg', ours], ['c.jpg', third]]) { const wr = await (await dir.getFileHandle(n, { create: true })).createWritable(); await wr.write(b); await wr.close(); }
    await FC.DB.put('clients', { name: 'Harbor Times', searching: true, priority: false, licensed: [], photos: 3 });
    const P = (n, extra) => ({ id: 'd:Harbor Times/2026/Q4/' + n, client: 'Harbor Times', name: n, rel: 'Harbor Times/2026/Q4/' + n, folder: 'Harbor Times/2026/Q4', year: 2026, quarter: 4, flag: '', searches: 1, empty: 0, copies: 1, stolen: 0, added: 1, lastSearched: d10, ...extra });
    await FC.DB.putMany('photos', [P('a.jpg', { look }), P('b.jpg', { folder: 'Harbor Times/2026/Q3' }), P('c.jpg', { folder: 'Harbor Times/2026/Q2 VA 2-412-118', look: look3 })]);
    let i = 0;
    const C = (photo, site, extra) => { i++; const u = 'https://' + site + '/story-' + i; return { id: 'd:Harbor Times/2026/Q4/' + photo + '|' + site + '/story-' + i, photo: 'd:Harbor Times/2026/Q4/' + photo, client: 'Harbor Times', url: u, key: site + '/story-' + i, pk: site + '/story-' + i, site, title: '', thumb: '', img: '', engines: [], pct: 90, match: 'same', firstSeen: d1, lastSeen: d1, times: 1, status: 'new', online: 'up', use: 'copied', ...extra }; };
    await FC.DB.putMany('copies', [
      C('a.jpg', 'watched-example.com', { status: 'stolen', answered: d1 }), C('b.jpg', 'watched-example.com', { status: 'stolen', answered: d1 }),
      C('b.jpg', 'onestolen-example.com', { status: 'stolen', answered: d1 }), C('c.jpg', 'newsblog-example.com'),
    ]);
    await FC.meta.set('regs', { 'Harbor Times/2026/Q3': { app: '1-14100259930', from: 'Folder name' }, 'Harbor Times/2026/Q2 VA 2-412-118': { va: 'VA 2-412-118', from: 'Folder name' } });
    FC.touch('copies');
    return { ours: [...new Uint8Array(await ours.arrayBuffer())], other: [...new Uint8Array(await other.arrayBuffer())], third: [...new Uint8Array(await third.arrayBuffer())] };
  }, { d1: day(1), d10: day(10) });

  let base = '';
  const hits = [];
  const srv = http.createServer((q, r) => {
    hits.push(q.url);
    const send = (type, body) => { r.writeHead(200, { 'content-type': type }); r.end(body); };
    // a fake Google results page, and one that asks for a robot check
    // a fake Bing page: its links go through bing.com/ck/a?u=a1<base64>, and one has a trailing slash
    const b64 = u => 'a1' + Buffer.from(u).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (q.url.startsWith('/bing?q=robot')) return send('text/html', '<html><body><div id="b_captcha">Verify you are human</div></body></html>');
    if (q.url.startsWith('/bing')) return send('text/html', `<html><body><ol id="b_results"><li class="b_algo"><h2><a href="https://www.bing.com/ck/a?!&&p=x&u=${b64(base + '/credited-1/')}&ntb=1">Harbor parade story</a></h2></li><li class="b_algo"><h2><a href="${base}/credited-2#top">Another story</a></h2></li><li class="b_algo"><h2><a href="https://www.microsoft.com/x">Microsoft</a></h2></li></ol></body></html>`);
    if (q.url.startsWith('/search?q=robot')) return send('text/html', '<html><body>Our systems have detected unusual traffic from your computer network.</body></html>');
    if (q.url.startsWith('/search')) return send('text/html', `<html><body><div id="search"><a href="${base}/credited-1"><h3>Harbor parade story</h3></a><a href="${base}/credited-2"><h3>Another story</h3></a><a href="https://www.google.com/x"><h3>Google itself</h3></a></div></body></html>`);
    if (q.url === '/credited-1') return send('text/html', `<html><head><title>Parade</title><meta property="og:image" content="${base}/img/ours.jpg"></head><body>Photo: Harbor Times</body></html>`);
    if (q.url === '/credited-2') return send('text/html', `<html><head><title>Another story</title><meta property="og:image" content="${base}/img/other.jpg"></head><body>Photo: Harbor Times</body></html>`);
    // a watched site with a news feed
    if (q.url === '/') return send('text/html', `<html><head><link rel="alternate" type="application/rss+xml" href="${base}/feed.xml"></head><body>Home</body></html>`);
    if (q.url === '/feed.xml') return send('application/rss+xml', `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Watched</title>
      <item><title>New story</title><link>${base}/2026/new-story</link><media:content url="${base}/img/third.jpg" medium="image"/></item>
      <item><title>Plain story</title><link>${base}/2026/plain</link><description>No picture here</description></item></channel></rss>`);
    if (q.url === '/2026/plain') return send('text/html', `<html><head><meta property="og:image" content="${base}/img/other.jpg"></head></html>`);
    // a site to read for "Who's behind this site"
    if (q.url === '/terms') return send('text/html', '<html><body><h1>Terms</h1><p>This website is operated by Metro Daily Media LLC, a company in Ohio. Metro Daily is a brand of ours.</p><footer>© 2026 Metro Daily</footer></body></html>');
    if (q.url.startsWith('/img/')) return send('image/jpeg', Buffer.from(pics[q.url.slice(5).replace('.jpg', '')]));
    r.writeHead(404); r.end();
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + srv.address().port;

  // ---- 1 Credit search
  const cr = await page.evaluate(async base => {
    globalThis.PP_CREDIT_URL = (q, f, e) => base + (e === 'bing' ? '/bing' : '/search') + '?q=' + encodeURIComponent(q);
    const cfg = await PP_WATCH.creditCfg();
    const words = PP_WATCH.wordsFor(cfg, 'Harbor Times');
    for (let i = 0; i < 4; i++) await PP_WATCH.creditStep({ force: true, client: 'Harbor Times', words: words[0] });
    const s = await PP_WATCH.creditState();
    const found = (await FC.allCopies()).filter(c => c.via === 'credit').map(c => c.url.replace(base, '') + ' ' + c.photo.split('/').pop());
    return { words, found, nomatch: s.nomatch.map(n => n.url.replace(base, '')), queue: s.queue.length, log: s.log.length };
  }, base);
  ok(cr.words.join('|') === '"Photo: Harbor Times"|"Photo by Harbor Times"|"Credit: Harbor Times"', 'the usual wordings are made from the client name: ' + cr.words.join(' · '));
  ok(cr.found.length === 1 && cr.found[0] === '/credited-1 a.jpg', 'a credited page showing the client\'s photo goes to New, tagged credit: ' + cr.found.join(', '));
  ok(cr.nomatch.includes('/credited-2') && cr.queue === 0 && cr.log >= 1, 'a credited page with none of their photos is listed to look at by hand; Google\'s own links are skipped: ' + JSON.stringify(cr));
  const rb = await page.evaluate(async () => { await PP_WATCH.creditStep({ force: true, client: 'Harbor Times', words: 'robot' }); const r = (await chrome.storage.local.get('fcTextRest')).fcTextRest || {}; const lens = ((await chrome.storage.local.get('fcRest')).fcRest || {}).google || 0; const again = await PP_WATCH.creditStep({ client: 'Harbor Times', words: 'x' }); return { rest: ((r.google || {}).until || 0) > Date.now(), lens: lens > Date.now(), again }; });
  const bingRest = await page.evaluate(async () => (((await chrome.storage.local.get('fcTextRest')).fcTextRest || {}).bing || {}).until > Date.now());
  ok(bingRest, 'Bing\'s robot check rests Bing text searches for an hour too');
  ok(rb.rest && !rb.lens && rb.again === false, 'a robot check makes Google text searches rest for an hour (not Google Lens, 4.127), and no more credit searches run meanwhile');
  await page.evaluate(() => chrome.storage.local.set({ fcRest: {}, fcTextRest: {} }));
  await page.goto(url('app.html#credit')); await page.waitForTimeout(1500);
  await page.click('.cs-ch[data-v="p:Harbor Times"]'); await page.waitForTimeout(500);
  const cp = await page.evaluate(() => document.body.innerText);
  ok(/Credit search/.test(cp) && /Harbor Times/.test(cp) && /Credit, no photo found/.test(cp) && /Another story/.test(cp), 'the Credit search page lists the pages with no match');
  await page.goto(url('app.html#credit?tab=clients')); await page.waitForTimeout(1200);
  ok(/Last searches/.test(await page.evaluate(() => document.body.innerText)), 'the weekly page shows what it did');

  // Search now runs on the Credit search page itself, with its own progress (Ben, 2026-11-25)
  await page.evaluate(async () => { const s = await PP_WATCH.creditState(); s.seen = {}; s.done = {}; s.nomatch = []; await FC.meta.set('creditState', s); await chrome.storage.local.remove('fcCreditRun'); });
  await page.evaluate(() => render(true)); await page.waitForTimeout(800);
  hits.length = 0;
  await page.click('button[data-act="creditnow"][data-v="Harbor Times"]');
  let mid = '';
  for (let i = 0; i < 40 && !mid; i++) { await page.waitForTimeout(100); const t = await page.evaluate(() => (document.getElementById('csRun') || {}).innerText || ''); if (/Searching Harbor Times/i.test(t)) mid = t; }
  ok(/Google and Bing/i.test(mid) && /pages? opened/.test(mid) && /credit\b(?!\?tab=clients)/.test(await page.evaluate(() => location.hash)), 'Search now shows its progress at the top of the Credit search page: ' + mid.replace(/\s+/g, ' ').slice(0, 120));
  let fin = '';
  for (let i = 0; i < 160 && !fin; i++) { await page.waitForTimeout(500); const t = await page.evaluate(async () => { const r = await PP_WATCH.runInfo(); if (!r || !r.end) return ''; const b = document.querySelector('[data-act="csmiss"][aria-expanded="false"]'); if (b) b.click(); return (document.getElementById('creditLive') || {}).innerText || ''; }); if (/finished/i.test(t)) fin = t; }
  const ksTabs = await page.evaluate(async () => (await chrome.tabs.query({})).filter(t => /runner\.html/.test(t.url || '')).length);
  const c1 = hits.filter(h => /^\/credited-1\/?$/.test(h)).length, c2 = hits.filter(h => /^\/credited-2/.test(h)).length;
  ok(/Google listed 6/.test(fin) && /Bing listed 6/.test(fin) && /6 found by both \(read once\)/.test(fin), 'Google and Bing both searched; links both found (a Bing redirect, a trailing slash, a #) are merged: ' + (fin.match(/Google listed \d+/) || [''])[0]);
  ok(/finished/i.test(fin) && /3 of 3 wordings/.test(fin) && /2 of 2 new pages read/.test(fin) && /already in Copies found/.test(fin) && ksTabs === 0 && c1 === 1 && c2 === 1, 'it finishes there with counts (3 wordings, 2 pages read once each, the known copy noted), no Keep searching tab needed: ' + fin.replace(/\s+/g, ' ').slice(0, 220));

  // Any client by hand (Ben, 2026-12-30): the ticked wordings, extra words and how far back; a new copy
  // is marked as found by hand, and a narrower search does not count as the weekly one.
  const hand = await page.evaluate(async () => {
    const s = await PP_WATCH.creditState(); s.seen = {}; s.done = {}; s.nomatch = []; s.queue = []; await FC.meta.set('creditState', s); await chrome.storage.local.remove('fcCreditRun');
    for (const c of (await FC.allCopies()).filter(c => c.via === 'credit')) await FC.DB.del('copies', c.id);
    const b = await PP_WATCH.creditCfg(); b.clients['Harbor Times'] = { on: false }; await PP_WATCH.setCreditCfg(b);
    const was = globalThis.PP_CREDIT_URL, asked = []; globalThis.PP_CREDIT_URL = (q, f, e) => { asked.push(q); return was(q, f, e); };
    const w = PP_WATCH.wordsFor(b, 'Harbor Times')[0], r = await PP_WATCH.creditRun('Harbor Times', null, { words: [w, '"Harbor Times"'], extra: 'pier', when: 'm2' });
    globalThis.PP_CREDIT_URL = was; b.clients['Harbor Times'] = {}; await PP_WATCH.setCreditCfg(b);
    const N = await PP_WATCH.creditNumbers(30), st = await PP_WATCH.creditState();
    return { words: r.words, found: r.found, asked: [...new Set(asked)].join('|'), w, done: Object.keys(st.done).length, tag: (await FC.allCopies()).filter(c => c.via === 'credit').map(c => c.hand).join(), n: N.hand, log: st.log.slice(-1)[0].hand };
  });
  ok(hand.words === 2 && hand.asked === hand.w + ' pier|"Harbor Times" pier' && hand.done === 0 && hand.log === 1, 'a client that is off can be searched by hand, with the ticked wordings and extra words: ' + JSON.stringify(hand));
  ok(hand.found === 1 && hand.tag === '1' && hand.n.found === 1 && hand.n.runs >= 1 && hand.n.pages >= 1, 'its copy counts as found by hand in Is it working?');

  // Stop (calm look): the wording in hand is finished, then it ends; the pages it listed wait for later.
  await page.evaluate(async () => { const s = await PP_WATCH.creditState(); s.seen = {}; s.done = {}; s.nomatch = []; s.queue = []; await FC.meta.set('creditState', s); await chrome.storage.local.remove('fcCreditRun'); });
  const stp = await page.evaluate(async () => { const p = PP_WATCH.creditRun('Harbor Times'); for (let i = 0; i < 200 && !(PP_WATCH.live() && PP_WATCH.live().now); i++) await new Promise(r => setTimeout(r, 10)); await PP_WATCH.creditStop(); const r = await p; const s = await PP_WATCH.creditState(); return { why: r.why, wDone: r.wDone, words: r.words, read: r.read, left: r.left, q: s.queue.length, end: !!r.end }; });
  ok(stp.why === 'stopped' && stp.end && stp.wDone === 1 && stp.words === 3 && stp.read === 0 && stp.left >= 1 && stp.q === stp.left, 'Stop ends a Search now after the wording in hand; the pages it listed stay in line: ' + JSON.stringify(stp));
  const again = await page.evaluate(async () => { const p = PP_WATCH.creditRun('Harbor Times'); const r = await p; return { why: r.why, wDone: r.wDone, read: r.read }; });
  ok(again.why !== 'stopped' && again.wDone === 3 && again.read >= 1, 'the next Search now is not stopped by the old Stop: ' + JSON.stringify(again));
  const ws = await page.evaluate(async () => { const s = await PP_WATCH.creditState(); const st = PP_WATCH.wordStats(s, 30); return { keys: Object.keys(st).length, pages: Object.values(st).reduce((a, o) => a + o.pages, 0), q: [PP_WATCH.quoteWord(' Harbus/Harbor Times '), PP_WATCH.quoteWord('“Photo: {name}”'), PP_WATCH.quoteWord('  ')] }; });
  ok(ws.keys >= 1 && ws.pages >= 2 && ws.q.join('|') === '"Harbus/Harbor Times"|"Photo: {name}"|', 'each wording counts what its pages turned out to be; typed wordings get their quotes: ' + JSON.stringify(ws));
  const us = await page.evaluate(async () => { const c = await PP_WATCH.creditCfg(); c.usual = ['"Photo courtesy of {name}"']; await PP_WATCH.setCreditCfg(c); const c2 = await PP_WATCH.creditCfg(); const w = PP_WATCH.wordsFor(c2, 'Harbor Times'); c2.usual = []; await PP_WATCH.setCreditCfg(c2); return { w, back: PP_WATCH.wordsFor(await PP_WATCH.creditCfg(), 'Harbor Times').length }; });
  ok(us.w.join() === '"Photo courtesy of Harbor Times"' && us.back === 3, 'the usual wordings can be changed for every client at once, and put back: ' + us.w.join());

  // ---- 2 Watching
  const wl = await page.evaluate(async () => (await PP_WATCH.watchList()).map(x => x.key + ':' + x.stolen));
  ok(wl.length === 1 && wl[0] === 's:watched-example.com:2', 'a site with 2 Stolen copies is watched by itself (1 Stolen copy is not): ' + wl.join(', '));
  const wt = await page.evaluate(async base => {
    globalThis.PP_WATCH_HOME = () => base;
    for (let i = 0; i < 4; i++) await PP_WATCH.watchStep({ fast: true });
    const it = (await PP_WATCH.watchList())[0];
    const found = (await FC.allCopies()).filter(c => c.via === 'watch').map(c => c.url.replace(base, '') + ' ' + c.photo.split('/').pop());
    await PP_WATCH.watchNow(it.key);
    await PP_WATCH.watchStep({ fast: true });
    const it2 = (await PP_WATCH.watchList())[0];
    return { feed: it.feed.replace(base, ''), newPosts: it.newPosts, found, seen: it.seen.length, again: it2.newPosts, pend: (it2.pend || []).length };
  }, base);
  ok(wt.feed === '/feed.xml' && wt.newPosts === 2, 'the site\'s news feed is found from its home page and its new posts are read: ' + JSON.stringify(wt));
  ok(wt.found.length === 1 && wt.found[0] === '/2026/new-story c.jpg', 'a new post with any client\'s photo goes to New, tagged watch list: ' + wt.found.join(', '));
  ok(wt.again === 0 && wt.pend === 0, 'the next check reads only posts it has not seen before (none)');
  const wa = await page.evaluate(async () => { const a = await PP_WATCH.watchAdd('https://www.instagram.com/some.shop.example/'); const b = await PP_WATCH.watchAdd('another-example.com'); await PP_WATCH.watchOff('s:watched-example.com', true); return { a: a && a.key, b: b && b.key, list: (await PP_WATCH.watchList()).map(x => x.key + (x.off ? ' off' : '')) }; });
  ok(wa.a === 'a:instagram.com/some.shop.example' || /^a:/.test(wa.a || ''), 'an Instagram account can be added by hand: ' + wa.a);
  ok(wa.list.includes('s:another-example.com') && wa.list.includes('s:watched-example.com off'), 'a site can be added by hand, and a watched site switched off: ' + wa.list.join(', '));
  await page.goto(url('app.html#watching')); await page.waitForTimeout(1500);
  ok(/Watching/.test(await page.evaluate(() => document.body.innerText)) && /watched-example\.com/.test(await page.evaluate(() => document.body.innerText)), 'the Watching page lists them');

  // ---- Progress and stats for the extra searches (Ben: "We need stats for almost everything")
  const sx = await page.evaluate(async () => { await PP_STATS.flush(); const D = await ntStatsDays(1); return { c: D.c, t: Object.keys(D.t) }; });
  ok(sx.c['credit.search'] >= 3 && sx.c['credit.page'] >= 2 && sx.c['credit.none'] >= 1 && sx.c['credit.known'] >= 1 && sx.c['credit.now'] === 4 && sx.c['credit.stopped'] === 1 && sx.t.includes('credit.step') && sx.c['watch.check'] >= 1 && sx.c['watch.post'] >= 1 && sx.c['watch.pic'] >= 1,
    'Credit search and Watching count what they did and how long it took: ' + JSON.stringify(Object.fromEntries(Object.entries(sx.c).filter(([k]) => /^(credit|watch)\./.test(k)))));
  await page.evaluate(() => { location.hash = '#keep'; }); await page.waitForTimeout(2000);
  const kx = await page.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('#keepExtras .kxr')].map(a => a.title).join(' '));
  ok(/Extra searches/.test(kx) && !/Sweeps of stolen sites/.test(kx) && /Credit search/.test(kx) && /Watching/.test(kx) && /Google \d+, Bing \d+/.test(kx) && /Last search/.test(kx), 'Keep searching shows each extra search: what it is doing now and its last 7 days');
  await page.evaluate(() => { location.hash = '#stats'; }); await page.waitForTimeout(2500);
  const tx = await page.evaluate(() => document.body.innerText);
  ok(/Extra searches: are they worth it\?/i.test(tx) && /Time per copy/i.test(tx), 'How PageProof is doing has an "are they worth it?" table');
  const rep = await page.evaluate(async () => PP_REPORT.text(await PP_REPORT.model('today')));
  ok(/Extra searches/.test(rep) && /Credit search, photo clients: \d+ searches \(Google \d+, Bing \d+\)/.test(rep), 'the stats file for Claude has the extra searches too');

  // ---- 3 Registrations
  await page.goto(url('app.html#regs')); await page.waitForSelector('#regPanel', { timeout: 60000 }); await page.waitForTimeout(800);
  const rgT = () => page.$$eval('#regPanel .rgtabs button', b => b.map(x => x.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
  const rg = await rgT();
  ok(/Not registered 1/.test(rg) && /Applied, no VA yet 1/.test(rg) && /a\.jpg/.test(await page.textContent('#regPanel')), 'Registrations (inside Clients and photos): one photo with no number, one with only an application number: ' + rg);
  await page.fill('#regPanel .rgin input', 'VA 2-500-001'); await page.click('#regPanel [data-act="regsave"]'); await page.waitForTimeout(1500);
  const rg2 = await rgT();
  ok(/Not registered 0/.test(rg2) && /Registered lately 1/.test(rg2), 'typing the VA number moves it to Registered lately: ' + rg2);

  // ---- 5 Find the company
  const lk = await page.evaluate(async base => { globalThis.PP_LOOKUP_HOME = () => base; const f = await FC.lookup('newsblog-example.com', ''); return { names: f.names, from: f.nameFrom, terms: f.terms }; }, base);
  ok(lk.names.includes('Metro Daily Media LLC') && lk.from['Metro Daily Media LLC'] === 'Terms of service', 'the Terms page is read and "operated by … LLC" gives the company: ' + JSON.stringify(lk));
  await page.goto(url('app.html#who?site=newsblog-example.com')); await page.waitForTimeout(2000);
  const wh = await page.evaluate(() => document.body.innerText);
  ok(/Step 1 · Names it goes by/i.test(wh) && /Metro Daily Media LLC/.test(wh) && /Step 2 · Brand to company/i.test(wh) && /Delaware business search \(always last\)/i.test(wh) && /The company behind newsblog-example\.com/i.test(wh), 'Who\'s behind this site shows the names, the 3-step checklist and the company card' + '');
  await page.click('[data-act="entuse"][data-v*="Metro Daily Media LLC"]'); await page.waitForTimeout(800);
  await page.selectOption('select[data-v="newsblog-example.com|state"]', 'Ohio'); await page.waitForTimeout(800);
  await page.click('[data-act="entstatus"][data-v="newsblog-example.com|Seemingly viable"]'); await page.waitForTimeout(800);
  const ent = await page.evaluate(async () => (await FC.meta.get('entities'))['newsblog-example.com']);
  ok(ent && ent.entity === 'Metro Daily Media LLC' && ent.state === 'Ohio' && ent.status === 'Seemingly viable' && ent.nameType === 'Company name', 'the company card saves the entity, state and status: ' + JSON.stringify(ent));
  await page.goto(url('app.html#found?filter=All')); await page.waitForTimeout(3000);
  const fd = await page.evaluate(() => document.body.innerText);
  ok(/✓ Seemingly viable/.test(fd) && /Found by credit search/.test(fd), 'copies show the company status and how they were found');
  const legal = await page.evaluate(async () => { const c = (await FC.allCopies()).find(x => x.site === 'watched-example.com' && x.status === 'stolen'); return ppEntLegal(c); });
  ok(legal && legal[0] === false && /not found yet/.test(legal[1]), 'Ready for legal asks for the company on a site with none yet');
  await page.evaluate(async () => { const all = await FC.meta.get('entities'); all['watched-example.com'] = { status: 'Not a viable entity' }; await FC.meta.set('entities', all); await entsLoad(); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(500); await page.goto(url('app.html#found?filter=All')); await page.waitForTimeout(3000);
  const order = await page.evaluate(() => [...document.querySelectorAll('.sbox .ssn')].map(b => b.textContent));
  ok(order.length && order[order.length - 1] === 'watched-example.com', 'copies on a "Not a viable entity" site go to the bottom: ' + order.join(', '));

  // ---- 4 Legal portal card: the firm's Add Infringement form, in its order (Ben's screenshot, 2026-11-25)
  const pc = await page.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.site === 'onestolen-example.com');
    c.img = 'https://onestolen-example.com/wp-content/uploads/b.jpg'; c.engines = ['google', 'bing']; c.pf = { ok: true, ads: ['Google ads'], sells: { product: false, cart: false, price: '' } };
    await FC.DB.put('copies', c);
    await chrome.storage.local.set({ log: [{ url: c.url, time: new Date().toISOString(), captureId: 'PP-TEST1234', saves: [{ at: new Date().toISOString(), file: 'CASE-77_onestolen-example.com_2026-11-25_PP-TEST1234.zip', caseRef: 'CASE-77' }] }] });
    // 4.115: no claim steps; the portal card opens from the Stolen copy's "Portal lines" button
    FCD = null; state.open = c.id; state.portalFor = c.id; await render(true); await new Promise(r => setTimeout(r, 1200));
    const box = document.getElementById('portalcard');
    return box ? { labels: [...box.querySelectorAll('.prow .pk')].map(x => x.textContent), text: box.innerText } : null;
  });
  const want = ['Artwork', 'Discovery Date', 'Discovery Method', 'Date of Infringement', 'Infringement Type', 'Infringing Domain', 'Infringement Page URL', 'Infringer Use', 'Paid Ads', 'Sells Product', 'Archive URL', 'Agency Case #', 'Damages', 'Infringing Image Url 1', 'Note'];
  ok(pc && pc.labels.join('|') === want.join('|'), 'the portal card has the portal\'s boxes in its order: ' + (pc ? pc.labels.join(' · ') : 'no card'));
  ok(pc && /b\.jpg/.test(pc.text) && /Reverse image search \(Google Lens, Bing\)/.test(pc.text) && /onestolen-example\.com\/story-/.test(pc.text) && /Yes\s+Google ads/.test(pc.text) && /Reverse Image Search/.test(pc.text) && /\bWebsite\b/.test(pc.text) && /Cannot Determine Damages/.test(pc.text) && /CASE-77/.test(pc.text) && /uploads\/b\.jpg/.test(pc.text) && /PP-TEST1234/.test(pc.text) && /Application # 1-14100259930/.test(pc.text) && /CASE-77_onestolen/.test(pc.text),
    'it fills artwork, method, page, paid ads, case #, picture link, note, the numbers to check and the screengrab file');
  if (process.env.SHOT) await page.locator('#portalcard').screenshot({ path: process.env.SHOT });
  await page.click('#portalcard [data-act="pcopy"][data-v="page"]'); await page.waitForTimeout(400);
  const tst = await page.evaluate(() => document.body.innerText);
  ok(/Infringement Page URL copied|Copy did not work here/.test(tst), 'clicking a line copies it');

  // backup carries the new settings
  const bk = await page.evaluate(async () => { const s = await FC.settingsSnapshot(); return { e: Object.keys(s.entities || {}).length, w: (s.watch || []).length }; });
  ok(bk.e === 2 && bk.w >= 2, 'the settings backup keeps company cards and the watch list you set: ' + JSON.stringify(bk));

  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})();
