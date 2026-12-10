// Seeing search site changes coming (Ben 2026-12-02, picks 1, 3, 4, 5 after Google's coded links):
//  1. a results page full of pictures that PageProof reads nothing from = "changed its page"
//     (not "found nothing"); after 2 photos in a row that site rests and Ben gets a notice
//  3. a daily check: a famous test photo (the Earth from space) goes to every search site
//  4. the page that could not be read is saved to Documents › PageProof › problems for Claude
//  5. the same for Google, Yandex and Bing
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '../../extension/rsearch.js'), 'utf8');
const RUN = fs.readFileSync(path.join(__dirname, '../../extension/runner.js'), 'utf8');
const piece = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing ' + a); return SRC.slice(i, j); };
(async () => {
  // ---- 1 + 5: a page full of results that gives no links is "unreadable" on every site
  {
    const code = piece('  const bigEnough', '\n') + '\n' + piece('  function resultsLookFull()', '  // ---------- handing the picture over');
    const b = await chromium.launch();
    const p = await b.newPage();
    const pics = n => Array.from({ length: n }, (_, i) => `<a href="/x${i}"><img width="200" height="150" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a><a href="/y${i}">more</a>`).join('');
    const PAGES = {
      google: `<div id="search"><div id="rso">${pics(12)}</div></div>`,
      yandex: `<main><div class="CbirSites">${pics(10)}</div></main>`,
      bing: `<main>${pics(9)}</main>`,
      empty: `<div id="search"><div id="rso">${pics(2)}</div></div>`,
    };
    const look = async (engine, page) => { await p.setContent(PAGES[page]); return p.evaluate(([c, engine]) => (new Function('engine', c + '\nreturn resultsLookFull();'))(engine), [code, engine]); };
    ok(await look('google', 'google') && await look('yandex', 'yandex') && await look('bing', 'bing'), 'A results page full of pictures and links counts as "results are there" on Google, Yandex and Bing');
    ok(!await look('google', 'empty'), 'A nearly empty page does not (that stays "found nothing" or "limiting")');
    ok(/!links\.length && resultsLookFull\(\)\) return send\(\{ type: 'rsResults', links, pageUrl: location\.href, unreadable: true/.test(SRC) && /page: pageCopy\(\)/.test(SRC), 'With no links read off such a page, the search tab says "unreadable" and hands over a copy of the page');
    await b.close();
  }
  const { ctx, url } = await start();
  const rs = await ctx.newPage();
  rs.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await rs.goto(url('revsearch.html?job=none')); await rs.waitForTimeout(800);
  // ---- 1 + 4: what the results window does with an unreadable page
  const r = await rs.evaluate(async () => {
    R.running = true;                                  // keep this page open (autoDone)
    const p = { i: 0, links: [], runs: { bing: { state: 'go' }, yandex: { state: 'done', count: 4 } } };
    job = { id: 'tu', kind: 'keep', auto: true, engines: ['bing', 'yandex'], pics: [p] };
    const t = { engine: 'bing', tabId: 99001, p, done() {} };
    R.tasks.set(99001, t);
    let saved = null; window.__realSave = saveProblemPage;
    saveProblemPage = (e, html) => { saved = [e, html]; };
    onResults(t, { type: 'rsResults', links: [], pageUrl: 'https://www.bing.com/images/search?q=x', unreadable: true, page: '<html>copy</html>', diag: { at: 1 } });
    const run = p.runs.bing;
    // Twice in a row = Bing has changed its page.
    await FC.engineResults({ bing: -2 }, null, false);
    const once = ((await chrome.storage.local.get('fcEngines')).fcEngines.bing || {});
    const broke = await FC.engineResults({ bing: -2 }, null, false);
    const after = (await chrome.storage.local.get('fcEngines')).fcEngines.bing;
    const broken = await FC.brokenEngines();
    await FC.engineResults({ bing: 7 }, null, false);
    const healed = (await chrome.storage.local.get('fcEngines')).fcEngines.bing;
    return { state: run.state, unread: run.unread, why: run.why, saved, once: { unread: once.unread, until: once.until || 0 }, after: { why: after.why, until: after.until > Date.now() }, broken: !!broken.bing, broke, healed: { unread: healed.unread, until: healed.until || 0 } };
  });
  ok(r.state === 'fail' && r.unread && /could not read: its page has changed/.test(r.why), 'Results it could not read: that site\'s search is marked "page changed", not "found nothing"');
  ok(r.saved && r.saved[0] === 'bing' && r.saved[1] === '<html>copy</html>', 'The page that could not be read goes to the problems folder');
  ok(r.once.unread === 1 && !r.once.until, 'One unreadable page alone does not rest the site');
  ok(r.after.why === 'unread' && r.after.until && r.broken, 'Two photos in a row: the site rests (why "unread"), so its time isn\'t wasted');
  ok(!r.healed.until && r.healed.unread === 0, 'As soon as it gives results again it is back');
  // the problems file itself
  const pr = await rs.evaluate(async () => {
    const files = {};
    const dir = { name: 'problems', async getDirectoryHandle() { return dir; }, async getFileHandle(n) { files[n] = files[n] || ''; return { async createWritable() { return { async write(x) { files[n] = typeof x === 'string' ? x : await new Response(x).text(); }, async close() {} }; } }; }, async removeEntry(n) { delete files[n]; }, async *entries() { for (const n of Object.keys(files)) yield [n, { kind: 'file' }]; } };
    RS_DOCS.dir = async () => dir; RS_DOCS.state = async () => 'granted';
    await chrome.storage.local.remove('ppProblemAt');
    await window.__realSave('google', '<html><head><script>bad()</script></head><body><img src=x onerror="bad()"><p>g</p></body></html>');
    await window.__realSave('google', '<html>g2</html>');            // within 3 hours: not again
    return files;
  }).catch(e => ({ err: String(e) }));
  ok(Object.keys(pr).length === 1 && /^google-page-\d{4}-\d\d-\d\d-\d{4}\.html$/.test(Object.keys(pr)[0]) && /<p>g<\/p>/.test(Object.values(pr)[0]) && !/<script|\sonerror=/.test(Object.values(pr)[0]) && /script-src 'none'/.test(Object.values(pr)[0]), 'Saved as problems\\google-page-<date>.html, at most once every 3 hours per site, with its code taken out ' + JSON.stringify(Object.keys(pr)));

  // ---- 3: the daily check
  ok(/Apollo_17\.jpg\/500px-/.test(RUN) && /330px-/.test(RUN), 'The daily check uses a famous public-domain photo (the Earth from space), with a smaller copy if the first will not load');
  ok(/if \(!activeJobs\(\)\.length && await selfTestDue\(\)\)/.test(RUN) && RUN.indexOf('selfTestDue()') < RUN.indexOf("restingNow.length === on.length && !S.jobs.length) return status('resting'"), 'It runs before the first photo of the day, as soon as no search site is busy (a photo still finishing does not hold it back)');
  const d = await rs.evaluate(async () => {
    await chrome.storage.local.set({ ppSelfTest: { day: new Date().toDateString(), job: 'st' } });
    await chrome.storage.local.remove(['fcEngines']);
    const p = { i: 0, links: [], runs: { google: { state: 'done', count: 0 }, yandex: { state: 'done', count: 52 }, bing: { state: 'skip', why: 'robot check' } } };
    job = { id: 'st', kind: 'keep', auto: true, selftest: true, engines: ['google', 'yandex', 'bing'], pics: [p] };
    const notes = [];
    chrome.notifications.create = (id, o) => { notes.push([id, o.title, o.message]); };
    maybeIngest(p);
    await new Promise(r => setTimeout(r, 600));
    const st = (await chrome.storage.local.get('ppSelfTest')).ppSelfTest;
    const eng = (await chrome.storage.local.get('fcEngines')).fcEngines || {};
    return { res: st.res, at: !!st.at, ingested: p.ingested, notes, gz: (eng.google || {}).zeros, yok: !!(eng.yandex || {}).ok, bing: eng.bing || null };
  });
  ok(d.res && d.res.google === 0 && d.res.yandex === 52 && d.res.bing === -3 && d.at && d.ingested, 'Each site\'s count is kept (Google 0, Yandex 52, Bing resting after a robot check) ' + JSON.stringify(d.res));
  ok(d.notes.length === 1 && /Google Lens needs a look|Google needs a look/.test(d.notes[0][1]) && /found nothing/.test(d.notes[0][2]) && !/Bing/.test(d.notes[0][2]), 'A site that finds nothing for the test photo is reported straight away (a resting one is not) ' + JSON.stringify(d.notes));
  ok(d.gz === 1 && d.yok && !d.bing, 'The result counts toward "has this site changed?" (a robot check does not)');
  // 2026-12-10: "gave no answer" is tried again 30 minutes later before any notice; not in the browser's first 5 minutes
  ok(/SELFTEST_WARMUP = 5 \* 60000/.test(RUN) && /ppStartedAt/.test(RUN), 'The daily check waits 5 minutes after the browser starts');
  const r2 = await rs.evaluate(async () => {
    const keep = (await chrome.storage.local.get('ppSelfTest')).ppSelfTest, keepJob = job;
    await chrome.storage.local.set({ ppSelfTest: { day: new Date().toDateString(), job: 'st' } });
    const notes = [];
    chrome.notifications.create = (id, o) => { notes.push([id, o.title, o.message]); };
    const run = async () => {
      const p = { i: 0, w: 500, h: 500, links: [], runs: { yandex: { state: 'fail', why: 'No answer from the page. <b>' } } };
      job = { id: 'st', kind: 'keep', auto: true, selftest: true, engines: ['yandex'], pics: [p] };
      maybeIngest(p); await new Promise(r => setTimeout(r, 600));
      return (await chrome.storage.local.get('ppSelfTest')).ppSelfTest;
    };
    const a = await run(); const n1 = notes.length;
    await chrome.storage.local.set({ ppSelfTest: { ...a, day: new Date().toDateString(), tryAt: 0 } });   // what the runner does when it starts the second try
    const b = await run();
    await chrome.storage.local.set({ ppSelfTest: keep }); job = keepJob;
    return { a, b, n1, notes };
  });
  ok(r2.n1 === 0 && r2.a.day === '' && r2.a.tryAt > Date.now() + 25 * 60000 && (r2.a.retryEngines || []).join() === 'yandex', 'A site that gives no answer is tried again 30 minutes later, without a notice ' + JSON.stringify(r2.a));
  ok(r2.notes.length === 1 && /Yandex needs a look/.test(r2.notes[0][1]) && /twice/.test(r2.notes[0][2]) && r2.b.res.yandex === -1 && /No answer/.test(r2.b.why.yandex) && !/</.test(r2.b.why.yandex), 'No answer again: then it is reported, with what went wrong kept for Health ' + JSON.stringify(r2.b));
  // nothing from the daily check shows as one of your searches
  const n = await rs.evaluate(async () => { await saveJob(true); return (await RS_DB.all('jobs')).filter(j => j.selftest).length; });
  ok(n >= 1, 'The daily check is saved like a search');
  await rs.close();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#health')); await page.waitForTimeout(2200);
  const txt = (await page.textContent('body')).replace(/\s+/g, ' ');
  ok(/Daily check/.test(txt) && /found nothing/.test(txt) && /52 results/.test(txt), 'Settings › Health shows the daily check and what each site gave');
  await page.goto(url('revsearch.html#past')); await page.waitForTimeout(1500);
  const past = await page.evaluate(() => (typeof renderPast === 'function' ? renderPast().then(() => document.body.textContent) : ''));
  ok(!/Daily check/.test(past || ''), 'All searches does not list the daily check');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'all passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
