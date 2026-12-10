// Google Lens on a coworker's new Chrome (Ben, 2026-12-10): every Google search failed with "The
// results page never appeared", all day, and nothing warned until the 8th failure. Also Google
// renumbered its Lens tabs that day: "Visual matches" is udm=44 now and udm=26 became the "All" page
// (no result details on it). This checks:
//  1. Google's tabs are found by name: Exact matches (48) first, then Visual matches (44), never the
//     "Past hour" filter links that also carry udm=26; old Google (Visual = 26) still works
//  2. a tab left on a page that is not Google's results page finds the results address in it and goes there
//  3. a failed search says where it got stuck and hands over a copy of the page (problems folder)
//  4. the early warning: Home and Health say so at the 3rd failure in a row (2nd if it never worked),
//     with the reason, long before the 8th failure rests the site
//  5. the daily check is no longer held back by a photo that is only finishing
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 10;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '../../extension/rsearch.js'), 'utf8');
const RS = fs.readFileSync(path.join(__dirname, '../../extension/revsearch.js'), 'utf8');
const RUN = fs.readFileSync(path.join(__dirname, '../../extension/runner.js'), 'utf8');
const piece = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing ' + a); return SRC.slice(i, j); };
const code = piece('  function whereNow()', '  function pageCopy()') + piece('  function googleTab(udm)', '  // 4.111 (Ben') + piece('  async function onResultsPage()', '  const bingBox');
// Google's tab row as it was on Ben's computer on 2026-12-10 (from the real page), on the "All" page.
const tabs = (q, vis) => `<a href="https://www.google.com/search?${q}&udm=50">AI Mode</a><a href="https://www.google.com/search?${q}&udm=48">Exact matches</a>` +
  `<a href="https://www.google.com/search?${q}&udm=${vis}">Visual matches</a><a href="https://www.google.com/search?${q}&udm=26&tbs=qdr:h">Past hour</a><div id="rso"></div>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  // Runs rsearch.js's own code against a pretend address; returns what it did.
  const step = (href, html, ss, later) => p.evaluate(async ([c, href, html, ss, later]) => {
    document.body.innerHTML = html;
    const moved = [], store = new Map(Object.entries(ss || {}));
    const u = new URL(href);
    const location = { href, search: u.search, hostname: u.hostname, pathname: u.pathname, replace: h => moved.push(h), assign: h => moved.push(h) };
    const sessionStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
    const clk = { t: 1000000 };
    const Date = { now: () => clk.t };
    const f = new Function('location', 'sessionStorage', 'Date', 'engine', 'send', c + '\nreturn { r: onResultsPage(), again: () => onResultsPage() };');
    const o = f(location, sessionStorage, Date, 'google', async () => null);
    let r = await o.r;
    if (later) { clk.t += later; r = await o.again(); }
    return { r, moved, store: Object.fromEntries(store) };
  }, [code, href, html, ss, later]);
  const Q = 'vsrid=abc&lns_mode=un&hl=en';
  {
    const a = await step('https://www.google.com/search?' + Q + '&udm=26', tabs(Q, 44));
    ok(a.r === 'moved' && /udm=48/.test(a.moved[0]), 'Google\'s first page (now "All", udm=26): goes to Exact matches first');
    const e = await step('https://www.google.com/search?' + Q + '&udm=48', tabs(Q, 44));
    ok(e.r === 'read', 'Exact matches is read');
    const v = await step('https://www.google.com/search?' + Q + '&udm=26', tabs(Q, 44), { ppGoogleExact: '[]' });
    ok(v.r === 'moved' && /udm=44/.test(v.moved[0]) && !/tbs=/.test(v.moved[0]) && v.store.ppGoogleVis === '44', 'with Exact matches done, the "All" page (udm=26) is not read: it goes on to Visual matches (udm=44), never the "Past hour" link');
    const r = await step('https://www.google.com/search?' + Q + '&udm=44', tabs(Q, 44), { ppGoogleExact: '[]', ppGoogleVis: '44' });
    ok(r.r === 'read', 'Visual matches (udm=44) is read');
    const old = await step('https://www.google.com/search?' + Q + '&udm=48', tabs(Q, 26), { ppGoogleExact: '[]' });
    ok(old.r === 'moved' && /udm=26/.test(old.moved[0]) && !/tbs=/.test(old.moved[0]) && old.store.ppGoogleVis === '26', 'Google as it was before (Visual matches = udm=26) still works: the tab is found by its name');
    const loop = await step('https://www.google.com/search?' + Q + '&udm=26', tabs(Q, 44), { ppGoogleExact: '[]', ppGoogleVisHop: '2' });
    ok(loop.r === 'read', 'it moves between tabs at most twice, then reads the page it is on (never loops)');
  }
  {
    // 2: stuck on a Google page that is not the results page, with the results address in its code.
    const lens = '<script>var u="https:\\/\\/www.google.com\\/search?vsrid\\u003dZZ\\u0026lns_mode\\u003dun\\u0026gsessionid\\u003dQ";</script><p>Loading</p>';
    const early = await step('https://lens.google.com/v3/upload?ep=gisbubb', lens);
    ok(early.r === 'wait' && !early.moved.length, 'a Lens page in between is waited for first (Google usually moves on by itself)');
    const late = await step('https://lens.google.com/v3/upload?ep=gisbubb', lens, null, 13000);
    ok(late.r === 'moved' && /^https:\/\/www\.google\.com\/search\?vsrid=ZZ&lns_mode=un&gsessionid=Q&udm=48$/.test(late.moved[0]), 'after 12 seconds it finds the results address in that page and goes to Exact matches itself');
    const home = await p.evaluate(async ([c]) => { try { const location = { href: 'https://www.google.com/webhp?udm=48', search: '?udm=48', hostname: 'www.google.com', pathname: '/webhp', replace() {} }; const sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
      await (new Function('location', 'sessionStorage', 'engine', 'send', c + '\nreturn onResultsPage();'))(location, sessionStorage, 'google', async () => null); return 'no error'; } catch (e) { return String(e.message); } }, [code]);
    ok(/dropped the picture search and showed its home page \(stuck on www\.google\.com\/webhp udm=48\)/.test(home), 'Google dropping the search for its home page (the coworker\'s Chrome) is said at once, not after 40 seconds: ' + home);
    const BGS = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
    ok(!/onBeforeRequest\.addListener/.test(BGS), 'nothing changes a Lens tab\'s address while Google is still loading it (that made Google drop the search)');
    const none = await step('https://lens.google.com/v3/upload?ep=gisbubb', '<p>nothing</p>', null, 13000);
    ok(none.r === 'wait' && !none.moved.length, 'with no results address on the page it keeps waiting (and then says where it got stuck)');
  }
  await b.close();
  // 3: what a failed search hands over.
  ok(/The results page never appeared \(stuck on ' \+ whereNow\(\) \+ '\)', page: pageCopy\(\)/.test(SRC) && /type: 'rsFail', why: String\(e && e\.message \|\| e\)\.slice\(0, 200\) \+ ' \(on ' \+ whereNow\(\) \+ '\)', page: pageCopy\(\)/.test(SRC), 'a failed Google search says where it got stuck and hands over a copy of that page');
  ok(/msg\.type === 'rsFail'\) \{ if \(msg\.page\) \{ t\.pageSaved = true; saveProblemPage\(t\.engine, msg\.page\); \}/.test(RS) && /if \(!t\.pageSaved && tab && .*await failCopy\(t\.engine, t\.tabId\)/.test(RS), 'the copy goes to Documents › PageProof › problems; a tab that never answered is copied before it closes');
  // 5: the daily check.
  ok(/if \(!activeJobs\(\)\.length && await selfTestDue\(\)\)/.test(RUN), 'the daily check waits only for busy search sites, not for a photo that is finishing');
  // 4: the early warning, in the real extension.
  const { ctx, url } = await start();
  const rs = await ctx.newPage();
  rs.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await rs.goto(url('revsearch.html?job=none')); await rs.waitForTimeout(800);
  const w = await rs.evaluate(async () => {
    await chrome.storage.local.remove('fcEngines');
    const why = { google: 'The results page never appeared (stuck on lens.google.com/v3/upload)' };
    await FC.engineResults({ google: -1, yandex: 12, bing: 9 }, null, false, why);
    const one = await FC.engineWarnings();
    await FC.engineResults({ google: -1, yandex: 12, bing: 9 }, null, false, why);
    const two = await FC.engineWarnings();
    const h = (await chrome.storage.local.get('fcEngines')).fcEngines.google;
    const broken = await FC.brokenEngines();
    await FC.engineResults({ google: 40 }, null, false);
    const healed = await FC.engineWarnings();
    // A site that worked before: 2 failures are not enough, 3 are.
    await FC.engineResults({ google: -1, yandex: 3 }, null, false, why); await FC.engineResults({ google: -1, yandex: 3 }, null, false, why);
    const ok2 = await FC.engineWarnings();
    await FC.engineResults({ google: -1, yandex: 3 }, null, false, why);
    const ok3 = await FC.engineWarnings();
    return { one, two, why: h.lastWhy, tries: h.tries, broken: !!broken.google, healed, ok2, ok3 };
  });
  ok(!w.one.google && w.two.google && w.two.google.never && /lens\.google\.com/.test(w.two.google.why), 'a site that has never worked on this computer is flagged at its 2nd failure, with the reason (' + JSON.stringify(w.two.google || {}).slice(0, 120) + ')');
  ok(!w.broken && w.tries === 2, 'it is flagged long before it is rested (rest stays at 8 in a row)');
  ok(!w.healed.google, 'one search with results clears it');
  ok(!w.ok2.google && w.ok3.google && w.ok3.google.fails === 3 && !w.ok3.google.never, 'a site that worked before is flagged at the 3rd failure in a row');
  // Home and Health show it (pretend library, the 3 failures in a row from above).
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  const engNow = await rs.evaluate(async () => (await chrome.storage.local.get('fcEngines')).fcEngines);
  await app.goto(url('app.html#help')); await app.waitForTimeout(1200);
  await seed(app);
  await app.evaluate(async e => chrome.storage.local.set({ ppSeenVersion: VERSION, fcEngines: e }), engNow);
  await app.goto(url('app.html#home')); await app.reload(); await app.waitForTimeout(3000);
  const home = await app.evaluate(() => { const j = document.getElementById('jobEngineWarngoogle'); return { j: j ? j.innerText : '', inBox: !!(j && j.closest('#homeProb')) }; });
  ok(/Google Lens failed 3 photos in a row/.test(home.j) && /stuck on lens\.google\.com/.test(home.j) && home.inBox, 'Home\'s red box shows "Google Lens failed 3 photos in a row" with the reason: ' + home.j.replace(/\s+/g, ' ').slice(0, 160));
  await app.goto(url('app.html#health')); await app.waitForTimeout(2500);
  const health = await app.evaluate(() => document.body.innerText);
  ok(/Failed the last 3 photos in a row/.test(health) && /Last time: The results page never appeared/.test(health), 'Health shows the Google Lens light as failing, with the reason');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
