// Video search (Ben's picks 1 to 8, 2026-12-30): names and handles bundled under one video client and
// joined into a few searches, embedded posts read from the page's code, results sorted by how sure they
// are, what was missed, a robot check never counted as "nothing found", and the weekly repeat.
// Made-up names and pages only, on a local server.
const http = require('http');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const DAY10 = new Date(Date.now() - 10 * 864e5).toISOString();
const pad = '<p>' + 'Rain fell over the bay all night and the harbor stayed closed. '.repeat(12) + '</p>';
const doc = (title, body) => `<html><head><title>${title}</title><meta property="og:title" content="${title}"><meta property="og:image" content="/pic.png"><meta property="article:published_time" content="${DAY10}"></head><body>${body}${pad}</body></html>`;
const PAGES = {
  '/ig': doc('Waterspout rips past pier', '<blockquote class="instagram-media" data-instgrm-permalink="https://www.instagram.com/reel/AbC123/?utm_source=ig_embed"><a href="https://www.instagram.com/reel/AbC123/">A post shared by Skyline Storm (@skyline.storm)</a></blockquote>'),
  '/tt': doc('Hail shreds car lot', '<script>window.d={"html":"<blockquote class=\\"tiktok-embed\\" cite=\\"https:\\/\\/www.tiktok.com\\/@skylinelive\\/video\\/7300000000000000001\\"><\\/blockquote>"}</script>'),
  '/old': doc('Old story', '<p>Video by Dana Skyline.</p>').replace(DAY10, new Date(Date.now() - 80 * 864e5).toISOString()),
  '/other-ig': doc('Someone else', '<blockquote class="instagram-media" data-instgrm-permalink="https://www.instagram.com/p/Zzz/"><a>A post shared by Bay Cook (@skyline.storm.food)</a></blockquote>'),
  '/own': doc('Night storm downtown', '<video src="/v.mp4"></video><p>Video: Dana Skyline / Instagram</p>'),
  '/credit': doc('Five wild clips', '<p>The clip, courtesy of Skyline Storm Media, was seen widely.</p>'),
  '/name': doc('Interview with a chaser', '<p>We met Dana Skyline at a diner to talk about weather.</p>'),
  '/windows': doc('New windows', '<p>Skyline Storm Media and Skyline Storm Windows are not the same.</p>'),
  '/fresh': doc('Clip', '<p>Video by Dana Skyline.</p>'), '/boats': doc('Clip', '<p>Wow.</p>'),
  '/nothing': doc('Boats', '<p>Nothing about them.</p>'),
};
(async () => {
  const hits = []; let robot = false, blank = false, refuse = true;
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x'), P = u.pathname;
    const send = (c, b, t = 'text/html') => { s.writeHead(c, { 'content-type': t }); s.end(b); };
    if (P === '/s') {
      const e = u.searchParams.get('e'), g = u.searchParams.get('q'), p = +u.searchParams.get('p');
      hits.push([e, g, p]);
      if (e === 'google' && robot) return send(200, '<form id="captcha-form"></form>');
      if (blank) return send(200, '<div>A new kind of page</div>');
      const li = l => l.map(x => e === 'bing' ? `<li class="b_algo"><h2><a href="${base}${x}">T ${x}</a></h2></li>` : `<div><a href="${base}${x}"><h3>T ${x}</h3></a></div>`).join('');
      const l = p ? ['/page2'] : /@/.test(g) ? ['/ig', '/tt', '/other-ig', '/blocked', '/old'] : ['/own', '/credit', '/name', '/windows', '/nothing', '/missing', '/ig?utm_source=x'];
      return send(200, e === 'bing' ? `<ol id="b_results">${li(l)}</ol>` : `<div id="search">${li(l)}</div>${p ? '' : '<a id="pnnext" href="#">Next</a>'}`);
    }
    if (P === '/pic.png') return send(200, '', 'image/png');
    if (P === '/blocked') return refuse ? send(500, 'no') : send(200, PAGES['/credit']);
    if (P === '/page2') return send(200, PAGES['/name']);
    return PAGES[P] ? send(200, PAGES[P]) : send(404, 'gone');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, url } = await start();
  await ctx.addInitScript(b => { globalThis.PP_VIDEO_GAP = 0; globalThis.PP_VIDEO_URL = (q, e, w, p) => b + '/s?e=' + e + '&w=' + w + '&p=' + (p || 0) + '&q=' + encodeURIComponent(q); }, base);
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  await page.evaluate(async () => { const V = chrome.runtime.getManifest().version; await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Photos', done: true } }); });

  // ---- 1, 2 the page and the client card
  await page.goto(url('app.html#video')); await page.waitForSelector('#vsEmpty');
  ok(await page.evaluate(() => { const t = document.getElementById('side').textContent; return /Credit search/.test(t) && !/Video search/.test(t); }), 'Credit search is the one menu item for photo and video clients, and an empty page asks for the first client');
  await page.click('#vsEmpty [data-act="csnew"]'); await page.fill('#cn-name', 'Skyline Storm Media'); await page.press('#cn-name', 'Enter'); await page.waitForSelector('#vsAsk'); await page.click('[data-act="cscard"]');
  await page.waitForSelector('#vsCard');
  const put = async (k, v) => { await page.fill(`[data-vsadd="${k}"]`, v); await page.press(`[data-vsadd="${k}"]`, 'Enter'); await page.waitForTimeout(350); };
  await put('names', 'Dana Skyline'); await put('ig', '@skyline.storm, https://www.tiktok.com/@skylinelive/video/123'); await put('fb', 'skylinestormmedia'); await put('not', 'Skyline Storm Windows');
  let c = await page.evaluate(async () => (await PP_VIDEO.clients())[0]);
  ok(c.names.join() === 'Skyline Storm Media,Dana Skyline' && c.acc.ig[0].h === 'skyline.storm' && c.acc.tt[0].h === 'skylinelive' && c.acc.fb[0].h === 'skylinestormmedia', 'several names and handles on one card; a TikTok link typed under Instagram goes to TikTok ' + JSON.stringify(c.acc));
  await page.click('[data-act="vsfind"]'); await page.waitForSelector('#vsFind');
  ok(await page.evaluate(() => { const t = document.getElementById('vsFind').innerText; return /YouTube\s*@skylinelive/.test(t) && !/TikTok\s*@skylinelive/.test(t); }), 'Look for more accounts lists the same handle on the networks not on the card yet');

  // ---- 3 the searches
  const pl = await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0], many = { ...c, acc: { ...c.acc, x: Array.from({ length: 40 }, (_, i) => ({ h: 'storm' + i })) } }; return { p: PP_VIDEO.plan(c, 'pier'), many: PP_VIDEO.plan(many).find(g => g.g === 'handles').qs, g: (() => { const f = globalThis.PP_VIDEO_URL; globalThis.PP_VIDEO_URL = null; const u = [PP_VIDEO.searchUrl('"a"', 'google', 'm', 1), PP_VIDEO.searchUrl('"a"', 'bing', 'm', 0), PP_VIDEO.searchUrl('"a"', 'google', 'm2', 0), PP_VIDEO.searchUrl('"a"', 'bing', 'm2', 0)]; globalThis.PP_VIDEO_URL = f; return u; })() }; });
  ok(pl.p.length === 4 && pl.p.every(g => g.qs.length === 1) && pl.p[0].qs[0] === '("Skyline Storm Media" OR "Dana Skyline") pier' && /"@skyline\.storm" OR "@skylinelive" OR "@skylinestormmedia"/.test(pl.p[1].qs[0]), 'everything joins into 4 searches, extra words on the end: ' + pl.p.map(g => g.qs[0]).join(' | '));
  ok(pl.many.length === 2 && pl.many.every(q => q.split(/\s+/).filter(w => w !== 'OR').length <= 26) && (pl.many.join().match(/@storm\d+"/g) || []).length === 40, 'a long list is cut into more searches (Google reads 32 words), and no handle is lost');
  ok(/tbs=qdr:m&start=10$/.test(pl.g[0]) && /site%3Atiktok\.com/.test(pl.g[0]) && /ez3/.test(decodeURIComponent(pl.g[1])), 'past month and the second page are asked for, social media left out');

  const dd = decodeURIComponent(pl.g[2]).match(/cdr:1,cd_min:([\d/]+),cd_max:([\d/]+)/), be = decodeURIComponent(pl.g[3]).match(/ez5_(\d+)_(\d+)/);
  ok(dd && Math.round((new Date(dd[2]) - new Date(dd[1])) / 864e5) === 61 && be && be[2] - be[1] === 61, 'the past 2 months go to Google and Bing as dates ' + (dd || []).slice(1));

  // ---- 5 the embedded post
  const em = await page.evaluate(async P => {
    const c = (await PP_VIDEO.clients())[0]; c.acc.x = [{ h: 'skystorm' }]; c.acc.yt = [{ h: 'SkylineTV' }];
    const rd = async (h, who) => { const r = await PP_VIDEO.readPage(h, 'https://news.example/a', c, async () => who || null); return [r.kind, r.net || '', r.who || '', r.un || ''].join(); };
    return { ig: await rd(P['/ig']), tt: await rd(P['/tt']), other: await rd(P['/other-ig']),
      x: await rd('<blockquote class="twitter-tweet"><p>Look</p>&mdash; Sky (@skystorm) <a href="https://twitter.com/skystorm/status/12345?ref_src=x">Dec</a></blockquote>'),
      fb: await rd('<iframe src="https://www.facebook.com/plugins/video.php?height=300&amp;href=https%3A%2F%2Fwww.facebook.com%2Fskylinestormmedia%2Fvideos%2F9988776655%2F&amp;show_text=0"></iframe>'),
      yt: await rd('<iframe src="https://www.youtube.com/embed/abcdefghijk?rel=0"></iframe>', { h: 'skylinetv', name: 'x' }), ytNo: await rd('<iframe src="https://www.youtube.com/embed/abcdefghijk"></iframe>', { h: 'else', name: 'Else' }),
      igFrame: await rd('<iframe src="https://www.instagram.com/p/Qq1/embed/"></iframe><p>Footage from Dana Skyline.</p>'),
      dot: await rd('<p>Thanks to @skyline.storm.food for lunch</p>'), dot2: await rd('<p>Shot by @skyline.storm. More soon.</p>'), part: await rd('<p>The Dana Skylines band</p>') };
  }, PAGES);
  ok(em.ig === 'embed,ig,@skyline.storm,' && em.tt === 'embed,tt,@skylinelive,' && em.x === 'embed,x,@skystorm,' && em.fb === 'embed,fb,@skylinestormmedia,' && em.yt === 'embed,yt,@SkylineTV,', 'the client\'s own post is recognised in the code of all five networks ' + JSON.stringify(em));
  ok(em.other === 'none,,,' && em.ytNo === 'none,,,' && em.dot === 'none,,,' && em.part === 'none,,,' && em.dot2 === 'credit,,,', 'someone else\'s post, a longer handle or a longer name is not theirs');
  ok(em.igFrame === 'credit,,,ig', 'an embed that does not show its account is said so, never called certain');

  // ---- 4, 6, 7 a search. The pages were published 10 days ago, one 80 days ago.
  await page.goto(url('app.html#video')); await page.waitForSelector('#vsGo'); await page.keyboard.press('Escape'); await page.waitForSelector('#csCard', { state: 'detached' });
  ok(await page.evaluate(() => document.querySelectorAll('.cs .btn.primary').length === 1), 'one blue button');
  await page.click('[data-act="cscard"]'); await page.waitForSelector('#csCard #vsPlan');
  ok(await page.evaluate(() => /2 names and 3 handles, joined into 4 searches/.test(document.getElementById('vsCard').innerText) && document.querySelectorAll('#vsPlan input:checked').length === 4), 'the client card shows the exact searches');
  await page.keyboard.press('Escape'); await page.waitForSelector('#csCard', { state: 'detached' });
  await page.click('#vsGo');
  await page.waitForFunction(async () => { const c = (await PP_VIDEO.clients())[0]; return c.lastRun && !(await PP_VIDEO.isLive()); }, null, { timeout: 90000 }); await page.waitForSelector('[data-act="csmiss"]', { timeout: 90000 }); await page.waitForTimeout(2200);
  await page.click('[data-act="csmiss"]'); await page.waitForSelector('#vsMissed');
  let r = await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0]; return { c, items: Object.values((await PP_VIDEO.results(c.id)).items).map(x => x.kind + ' ' + new URL(x.url).pathname).sort(), t: document.getElementById('vsMissed').innerText }; });
  ok(r.items.join() === 'credit /credit,credit /old,embed /ig,embed /tt,name /name,own /own,unread /blocked', 'pages are sorted into embedded, own copy, credited, name only and would not open: ' + r.items.join());
  ok(hits.length === 8 && new Set(hits.map(h => h[0] + h[1])).size === 8 && r.c.last > 0 && !r.c.pend, '4 searches on each site, once each; the page both sites listed is read once');
  ok(/Bing: 4 of 4 searches done/.test(r.t) && /Google: 4 of 4/.test(r.t) && /1 page would not open/.test(r.t) && /1 page was left out by your "Leave out" words/.test(r.t) && /2 pages did not name them once opened/.test(r.t) && /1 page no longer exists/.test(r.t) && /had more than the first page/.test(r.t), 'Was anything missed? adds up: ' + r.t.replace(/\s+/g, ' '));

  await page.click('[data-act="csmiss"]'); await page.waitForSelector('#csDetail');
  const list = () => page.evaluate(() => [...document.querySelectorAll('#csList > .cs-li, #csList .cs-grp .cs-li')].map(e => e.dataset.v.split('127.0.0.1/')[1]).join());
  let u = await page.evaluate(() => ({ rest: [...document.querySelectorAll('.cs-rest')].map(x => x.dataset.rest).join(), n: document.querySelector('.utabs .on').textContent, at: document.getElementById('csAt').textContent, ov: document.documentElement.scrollWidth - innerWidth }));
  const l1 = (await list()).split(',');
  ok(l1.length === 4 && ['ig', 'tt', 'own', 'credit'].every(k => l1.includes(k)) && u.rest === 'name,unread,late' && /4/.test(u.n) && u.at === '1 of 4' && u.ov <= 0, 'pages to answer in one list, the first one open; name only, would not open and older ones wait behind one line each ' + JSON.stringify([l1, u]));
  let w = await page.evaluate(() => [document.querySelector('[data-rest="late"]').innerText, [...document.querySelectorAll('.cs-li .cs-dl')].map(e => e.textContent).join()]);
  ok(/1 older page not shown/.test(w[0]) && w[1] === 'Date not known,Date not known,Date not known,3 months passed', 'only pages from the past 2 months show; one whose 3 months are over comes last: ' + w[1]);
  await page.click('[data-act="csflt"]'); await page.click('#csFlt [data-act="cspub"][data-v="any"]'); await page.waitForTimeout(400);
  ok((await list()).split(',').includes('old') && !(await page.evaluate(() => document.querySelector('[data-rest="late"]'))), 'Any time in Filter brings the older one');
  await page.click('[data-act="csclear"]'); await page.waitForTimeout(400); await page.click('[data-act="csflt"]'); await page.waitForTimeout(400);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-results.png', fullPage: true }); }
  // ---- pick 3: the keys, and the next page opening by itself
  const open = () => page.evaluate(() => (document.getElementById('csDetail') || { dataset: {} }).dataset.k);
  const li = k => `#csList .cs-li[data-v$="127.0.0.1/${k}"]`;
  await page.click(li('ig')); await page.waitForFunction(() => /ig$/.test(document.getElementById('csDetail').dataset.k)); await page.keyboard.press('s'); await page.waitForSelector('#csSteps');
  ok(/ig$/.test(await open()) && await page.evaluate(() => /Marked Stolen/.test(document.getElementById('csSteps').innerText) && !!document.querySelector('#csSteps [data-act="vscap"]') && !!document.querySelector('#csSteps [data-act="vsreport"]')), 'S marks it Stolen and its next steps show in place: capture and evidence report');
  const nx = await page.evaluate(() => csNext(VS.sel)); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500);
  ok(nx.endsWith(await open()) && !(await list()).split(',').includes('ig'), 'the arrow goes to the next page, and the Stolen one leaves the list');
  await page.click(li('credit')); await page.waitForTimeout(400); const nx2 = await page.evaluate(() => csNext(VS.sel)); await page.keyboard.press('r'); await page.waitForTimeout(600);
  ok(nx2.endsWith(await open()), 'after Remove the next page opens by itself');
  u = await page.evaluate(async () => Object.values((await PP_VIDEO.results((await PP_VIDEO.clients())[0].id)).items).map(x => x.st).sort().join());
  ok(u === 'new,new,new,new,new,removed,stolen', 'Stolen and Remove are saved, nothing else is answered by itself');
  await page.click('#toast button'); await page.waitForTimeout(500);
  ok(/credit$/.test(await open()) && (await list()).split(',').includes('credit'), 'Undo puts the page back');
  await page.focus('#vsExtra'); await page.keyboard.type('slr'); await page.waitForTimeout(200);
  ok(await page.evaluate(async () => { const v = document.getElementById('vsExtra').value; VS.extra = ''; document.getElementById('vsExtra').value = ''; return v === 'slr' && Object.values((await PP_VIDEO.results((await PP_VIDEO.clients())[0].id)).items).filter(x => x.st === 'stolen').length === 1; }), 'typing in a box answers nothing');
  await page.click('[data-act="vsst"][data-v="stolen"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.querySelectorAll('.cs-li').length === 1 && /2 steps left/.test(document.querySelector('.cs-li').innerText)), 'the Stolen tab says how many steps are left');
  await page.evaluate(async () => { const x = Object.values((await PP_VIDEO.results(VS.cl)).items).find(q => q.st === 'stolen'); await chrome.storage.local.set({ log: [{ url: x.url, time: new Date().toISOString(), id: 'PP-1', saves: [{ at: new Date().toISOString() }] }] }); await render(true); });
  ok(await page.evaluate(() => /1 step left/.test(document.querySelector('.cs-li').innerText)), 'a saved capture ticks its step by itself');

  // ---- answered pages stay out, the next pages are read when asked
  hits.length = 0;
  await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0]; await PP_VIDEO.nextPages(c.id); });
  ok(hits.length === 4 && hits.every(h => h[0] === 'google' && h[2] === 1), 'Read the next pages asks only the site that had more, page 2');

  // ---- 7 a robot check: not finished, carried on later from the same place
  hits.length = 0; robot = true;
  r = await page.evaluate(async () => { const id = (await PP_VIDEO.clients())[0].id; const was = (await PP_VIDEO.client(id)).last; await PP_VIDEO.start(id, {}); const c = await PP_VIDEO.client(id); return { c, same: c.last === was, left: c.lastRun.left }; });
  ok(r.c.pend && r.c.pend.auto && r.same && hits.filter(h => h[0] === 'google').length === 1 && hits.filter(h => h[0] === 'bing').length === 4 && r.left.answered === 1, 'a robot check stops Google after one page, Bing carries on, and the search counts as not finished; the Stolen page is left out ' + JSON.stringify(r.left));
  await page.goto(url('app.html#video')); await page.reload(); await page.waitForSelector('#csChips'); await page.click('.cs-ch[data-v^="v"]'); await page.waitForSelector('#vsMissed');
  ok(/Not finished|Carry on now/.test(await page.evaluate(() => document.getElementById('vsMissed').innerText)), 'and the page says Not finished');
  ok(await page.evaluate(async () => { const b = await PP_VIDEO.step(); return b === false || !!(await PP_VIDEO.clients())[0].pend; }), 'it waits while Google rests');
  robot = false; hits.length = 0;
  await page.evaluate(async () => { await chrome.storage.local.set({ fcTextRest: {} }); await PP_VIDEO.step(); });
  c = await page.evaluate(async () => (await PP_VIDEO.clients())[0]);
  ok(hits.length === 4 && hits.every(h => h[0] === 'google') && !c.pend, 'after the rest it carries on with only the searches still to do');

  // ---- a page of results that can't be read is an alarm, not "nothing found"
  blank = true;
  r = await page.evaluate(async () => { const id = (await PP_VIDEO.clients())[0].id; await PP_VIDEO.start(id, {}); return { c: await PP_VIDEO.client(id), al: (await PP_VIDEO.alerts({ c: {} })).map(a => a[1]) }; });
  ok(r.c.lastRun.why === 'odd' && r.c.lastRun.tasks.every(t => t.done === 0) && r.al.length === 2, 'results that cannot be read are never "nothing found", and Health says so: ' + r.al.join(' | '));
  blank = false;

  // ---- 8 the repeat, and the page that would not open is tried in a quiet tab
  refuse = false; hits.length = 0;
  r = await page.evaluate(async () => {
    const id = (await PP_VIDEO.clients())[0].id, D = 864e5;
    await PP_VIDEO.edit(id, c => { delete c.pend; c.every = 'week'; c.last = c.lastTry = Date.now() - 3 * D; }); const early = PP_VIDEO.nextAt(await PP_VIDEO.client(id)) > Date.now();
    await PP_VIDEO.edit(id, c => { c.last = c.lastTry = Date.now() - 8 * D; }); await PP_VIDEO.step(); const c = await PP_VIDEO.client(id);
    return { early, by: c.lastRun.by, next: PP_VIDEO.nextAt(c) > Date.now() + 6 * D, left: c.lastRun.left, got: c.lastRun.got };
  });
  ok(r.early && r.by === 'auto' && r.next && hits.length === 8 && r.left.answered === 1 && r.left.listed >= 3, 'weekly: not before its day, then once, and only new pages are added ' + JSON.stringify(r));
  refuse = true;
  r = await page.evaluate(async b => { const id = (await PP_VIDEO.clients())[0].id, k = '127.0.0.1/blocked'; const d = (await FC.meta.get('vidRes:' + id)); d.items[k] = { k, url: b + '/blocked', site: '127.0.0.1', kind: 'unread', st: 'new', at: Date.now(), tries: 1, bad: 1 }; await FC.meta.set('vidRes:' + id, d); return k; }, base);
  refuse = false;
  ok(await page.evaluate(async k => { await PP_VIDEO.step(); return (await PP_VIDEO.results((await PP_VIDEO.clients())[0].id)).items[k].kind; }, r) === 'credit', 'a page that would not open is read later in a quiet tab');

  // ---- is it working? (Ben, 2026-12-30)
  r = await page.evaluate(async b => {
    const id = (await PP_VIDEO.clients())[0].id, ck = async p => (await PP_VIDEO.checkPage(id, b + p)).why;
    const w = { had: await ck('/own'), listed: await ck('/fresh'), named: await ck('/boats') };
    const O = await PP_VIDEO.numbers(30), L = (await PP_VIDEO.statLines(30)).join('\n');
    return { w, hand: O.hand, st: O.by.stolen, grp: O.group, eng: O.eng, saved: O.unread.saved, runs: O.runs, help: O.help.map(h => h[0]), leak: /Skyline|skyline|127\.0/.test(L), L, src: (await PP_VIDEO.results(id)).items['127.0.0.1/ig'].src, terms: O.terms.map(t => t.term) };
  }, base);
  ok(r.w.had === 'had' && r.w.listed === 'notlisted' && r.w.named === 'notnamed' && r.hand.n === 3, 'a page found by hand says if PageProof had it, and why not ' + JSON.stringify(r.w));
  ok(r.st === 1 && ['handles', 'names', 'credit', 'embed'].every(g => r.grp[g]) && r.eng.bing.n && r.eng.google.n && r.saved === 1 && r.runs.robot === 1 && r.runs.odd === 1 && r.src.length === 8, 'every page remembers which searches listed it, and the runs add up ' + JSON.stringify([r.grp, r.eng, r.runs, r.saved, r.src.length]));
  ok(r.help.includes('pictures') && r.help.includes('wider') && !r.leak && /Would help/.test(r.L), 'What would help names only what the numbers show; the stats file has no names, handles or sites\n' + r.L);
  ok(await page.evaluate(async () => { const t = await PP_REPORT.text(await PP_REPORT.model('30')).catch(e => String(e)); return /Credit search, video clients, 30 days/.test(t) && /Search handles:/.test(t); }), 'Save stats for Claude has them too');
  await page.goto(url('app.html#video?tab=stats')); await page.reload(); await page.waitForSelector('#vsTiles');
  await page.fill('#vsChkUrl', 'https://www.instagram.com/p/abc/'); await page.press('#vsChkUrl', 'Enter'); await page.waitForSelector('#vsChkOut');
  ok(/On social media/.test(await page.evaluate(() => document.getElementById('vsChkOut').innerText)) && await page.evaluate(() => /1 of 4/.test(document.getElementById('vsTiles').innerText)), 'the page checks an address and counts it');

  // ---- the backup brings the clients and answers back
  r = await page.evaluate(async () => { const j = JSON.parse(JSON.stringify(await FC.settingsSnapshot())); const id = j.video.clients[0].id; await FC.meta.del('vidCfg'); await FC.meta.del('vidRes:' + id); await FC.restore(j); const c = (await PP_VIDEO.clients())[0]; return [c.names.length, c.acc.tt[0].h, Object.values((await PP_VIDEO.results(id)).items).map(x => x.st).join()]; }).catch(e => String(e));
  ok(JSON.stringify(r) === '[2,"skylinelive","stolen"]', 'the settings backup keeps the clients and the answers ' + JSON.stringify(r));
  for (const t of ['clients', 'results', 'stats']) for (const w of [1700, 1100, 420]) { await page.setViewportSize({ width: w, height: 950 }); await page.goto(url('app.html#video?tab=' + t)); await page.waitForTimeout(500); const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) ok(false, t + ' at ' + w + ' scrolls sideways by ' + o); if (process.env.SHOT && w !== 1100) await page.screenshot({ path: `${process.env.SHOT}-${t}-${w}.png`, fullPage: true }); }
  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
