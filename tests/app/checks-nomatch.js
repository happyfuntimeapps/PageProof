// Google's "No matches for your search" page (Ben, 2026-12-22): it was read as a blank page and
// rested Google Lens, although other photos got results in between. Checks:
//  1. the page is recognised, and a really blank page still is a blank page
//  2. it never rests Google by itself; the photo is asked once more later, and the same answer then
//     counts as searched; 4 different photos in a row (nothing in between) do rest Google
//  3. a photo searched on Google only that got no answer is kept for later, not asked again at once
//  4. a close-crop try that fails doesn't lose the photo's finished Google search
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 6;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
const SRC = X('rsearch.js'), RV = X('revsearch.js'), RUN = X('runner.js');
const piece = (a, b) => { const i = SRC.indexOf(a), j = SRC.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing ' + a); return SRC.slice(i, j); };
(async () => {
  // 1: the page as PageProof saw it on Dec 22: no #rso, an empty #search, the words elsewhere.
  const b = await chromium.launch(), p = await b.newPage();
  const code = 'const engine = "google";\n' + piece('  const OWN =', '\n') + '\n' + piece('  const realUrl =', '  const sizeIn') + piece('  const clean =', '\n') + '\n' + piece('  function googleBlank()', '  // ---------- handing the picture over') + '\nwindow.__r = () => ({ blank: googleBlank(), none: googleNoMatch() });';
  const see = async html => { await p.setContent(html); await p.addScriptTag({ content: code }); return p.evaluate(() => window.__r()); };
  const TABS = '<a href="https://www.google.com/search?udm=26">All</a><a href="https://www.google.com/search?udm=48">Exact matches</a><a href="https://www.google.com/search?udm=44">Visual matches</a>';
  let r = await see(TABS + '<h1>Search Results</h1><div id="search"></div><div><div>No matches for your search</div><div>To get better results, try something else</div></div>');
  ok(r.none && !r.blank, 'Google\'s "No matches for your search" page is its own answer, not a blank page');
  r = await see(TABS + '<div id="search"><div id="rso"></div></div>');
  ok(!r.none && r.blank, 'a page with nothing on it is still a blank page');
  r = await see(TABS + '<div id="search"><div id="rso"><a href="https://example.com/a">No matches for your search, says the band</a></div></div>');
  ok(!r.none && !r.blank, 'those words in a real result\'s title are not mistaken for it');
  await b.close();
  ok(/if \(!links\.length && googleNoMatch\(\)\) return send\(\{ type: 'rsNoMatch'/.test(SRC), 'it is reported after a second look');
  ok(/msg\.type === 'rsNoMatch'\) noMatchPage\(t, msg\);/.test(RV), 'the search page handles it');

  // 2: what the search page does with it.
  {
    const src = RV.slice(RV.indexOf('const NOMATCH_ROW'), RV.indexOf('async function onLimited'));
    let store = {}, now = 1e12, log = [];
    const copy = o => o === undefined ? o : JSON.parse(JSON.stringify(o));
    const api = { storage: { local: { get: async k => ({ [k]: copy(store[k]) }), set: async o => { Object.assign(store, copy(o)); } } } };
    const mk = new Function('api', 'saveDiag', 'PP_STATS', 'finishTask', 'onLimited', 'ENGINES', 'job', 'Date', src + '; return { noMatchPage, blankClear };');
    const f = mk(api, () => {}, { add() {}, restLog: () => log.push('restLog') }, (t, st) => log.push(st), (t, k) => log.push('LIMITED ' + k), { google: { short: 'Google Lens' } }, { kind: 'keep' }, { now: () => now });
    const ask = async (id, crop) => { now += 70000; log = []; const t = { engine: 'google', crop: !!crop, p: { fcId: id, hash: 'h' + id, runs: { google: {} } } }; await f.noMatchPage(t, { diag: {} }); return { log: log.join(), run: t.p.runs.google }; };
    const good = async () => { f.blankClear('google'); await new Promise(x => setTimeout(x, 10)); };
    // Ben's afternoon: answers with results between the first five, then two in a row.
    const day = [];
    for (const id of ['a', 'b', 'c', 'd', 'e']) { day.push(await ask(id)); if (id !== 'e') await good(); }
    day.push(await ask('f'));
    ok(day.every(x => x.log === 'fail' && x.run.hiccup), 'the six pages of Dec 22 no longer rest Google (each photo is asked again later)');
    await good();
    let x = await ask('g', true);
    ok(x.log === 'done' && !x.run.hiccup, 'on a close-crop try it just means the crop found nothing');
    await good();
    x = await ask('a');
    ok(x.log === 'fail', 'the same photo again within minutes does not count yet');
    await good(); now += 2 * 3600000;
    x = await ask('a');
    ok(x.log === 'done' && x.run.count === 0 && x.run.pageOk, 'the same answer 2 hours later counts: searched, nothing found, not a fault of Google');
    await good();
    const same = []; for (let i = 0; i < 6; i++) same.push((await ask('z')).log);
    ok(same.every(l => l === 'fail'), 'one photo asked many times is one photo, never "in a row"');
    await good();
    const row = []; for (const id of ['k', 'l', 'm', 'n', 'o']) row.push((await ask(id)).log);
    ok(row.slice(0, 3).every(l => l === 'fail') && row[3] === 'restLog,LIMITED nomatch', '4 different photos in a row with nothing in between is Google holding back: it rests');
    ok(row[4] === 'restLog,LIMITED nomatch', 'the test photo after that rest getting the same answer rests it again');
  }
  ok(/owedWaiting\('google'\)/.test(RUN), 'Keep searching leaves a waiting photo out of Google\'s normal line');

  // 3 and 4: in the real extension.
  const { ctx, url } = await start();
  const app = await ctx.newPage();
  await app.goto(url('app.html#help')); await app.waitForTimeout(800); await seed(app);
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('revsearch.html?job=none')); await page.waitForTimeout(800);
  const o = await page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms));
    const [a, c] = (await FC.DB.all('photos')).filter(p => !p.gone && !p.movedTo && !p.stopped && !p.lastSearched);
    const mk = (p, run, more) => ({ i: 0, fcId: p.id, name: p.name, hash: p.hash, links: [], runs: { google: run }, ...more });
    const seen = async id => { const p = await FC.DB.get('photos', id); return { searched: p.lastSearched || '', owe: p.owe || null }; };
    const out = {};
    job = { id: 'x', kind: 'keep', engines: ['google'], pics: [] };
    const pa = mk(a, { state: 'fail', hiccup: true, why: 'no matches' }); job.pics = [pa];
    maybeIngest(pa); await wait(700);
    out.a = await seen(a.id); out.waiting = (await FC.owedWaiting('google')).includes(a.id); out.next = await FC.owedNext(['google']);
    const pc = mk(c, { state: 'fail', hiccup: true, why: 'no matches', count: 60 }, { crop: 'go' }); job.pics = [pc];
    maybeIngest(pc); await wait(1500);
    out.c = await seen(c.id); out.crun = pc.runs.google;
    return out;
  });
  ok(!o.a.searched && (o.a.owe || []).includes('google') && o.waiting, 'a photo asked on Google only, with no real answer, is kept for later');
  ok(o.next === null, 'and is not asked again right away');
  ok(!!o.c.searched && !o.c.owe && o.crun.state === 'done' && !o.crun.hiccup, 'a failed close-crop try keeps the finished Google search');
  const words = await page.evaluate(() => FC.restWords('google', Date.now() + 1e6, { fcRestWhy: { google: 'nomatch' }, fcRestAt: { google: Date.now() } }));
  ok(/^Said "no matches" for several different photos in a row at /.test(words) && /not a robot check/.test(words), 'such a rest says why: ' + words);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
