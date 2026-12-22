// Google's blank results pages (4.106, Ben 2026-12-02): when Google limits an internet connection it
// sends its results page with an empty list (or a lone "Continue" page). That is "Google is
// limiting", never "found nothing": the search tab says rsLimited, Google rests an hour and the
// photo is not marked empty.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SRC = fs.readFileSync(path.join(__dirname, '../../extension/rsearch.js'), 'utf8');
const RV = fs.readFileSync(path.join(__dirname, '../../extension/revsearch.js'), 'utf8');
const piece = (start, end) => { const a = SRC.indexOf(start), b = SRC.indexOf(end, a); if (a < 0 || b < 0) throw new Error('missing ' + start); return SRC.slice(a, b); };
const code = 'const engine = "google";\n' + piece('  const OWN =', '\n', 0) + '\n' + piece('  const realUrl =', '  const sizeIn') + piece('  const clean =', '\n') + '\n' + piece('  function googleBlank()', '  // ---------- handing the picture over') + '\nwindow.__blank = googleBlank; window.__lost = googleLostPic; window.__diag = googleDiag; window.__tab = googleTab;';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const test = async html => { await page.setContent(html); await page.addScriptTag({ content: code }); return page.evaluate(() => window.__blank()); };
  ok(await test('<a href="https://www.google.com/x">All</a><div id="search"><div id="rso"></div></div><footer>Help</footer>'), 'an empty results list on Google is a blank page');
  ok(await test('<p>Before you continue</p><button>Continue</button>'), 'a page with only a Continue button is a blank page');
  ok(!(await test('<div id="search"><div id="rso"><a href="https://example.com/p">Example</a></div></div>')), 'a page with a real result is not blank');
  ok(!(await test('<div id="search"><div id="rso"><div>No matches for your search</div></div></div>')), 'Google saying "no matches" in its list is a real answer, not blank');
  ok(!(await test('<div id="search"><div id="rso"><a href="https://example.com/p">Example</a></div></div><button>Continue</button>')), 'a Continue button next to real results is ignored');
  // 2026-12-17: Google's "Image not found" page has an empty list too, but it is not limiting.
  const LOST = '<a href="https://www.google.com/x">All</a><a href="https://www.google.com/y">Visual matches</a><div id="search"></div><div><h2>Image not found</h2><p>The image you\u2019re searching with is no longer available. Try again.</p></div>';
  ok(!(await test(LOST)), 'Google\'s "Image not found" page is not a blank (limiting) page');
  ok(await page.evaluate(() => window.__lost()), 'it is recognised as Google losing the picture');
  await test('<a href="https://www.google.com/x">All</a><div id="search"><div id="rso"></div></div>');
  ok(!(await page.evaluate(() => window.__lost())), 'a really blank page is not mistaken for it');
  await test('<div id="search"><div id="rso"><a href="https://example.com/p">Image not found in the archive</a></div></div>');
  ok(!(await page.evaluate(() => window.__lost())), 'a result that only has those words in its title is not mistaken for it');
  // 4.106.3: tab links and the support snapshot.
  await page.setContent('<a href="https://www.google.com/search?vsrid=abc&udm=48&lns_mode=un&extra=1">Exact matches</a><a href="https://www.google.com/search?vsrid=abc&udm=26&lns_mode=un&extra=1">Visual matches</a><div id="rso"></div>');
  await page.addScriptTag({ content: code });
  const tabs = await page.evaluate(() => [window.__tab('48'), window.__tab('26'), window.__tab('50')]);
  ok(/udm=48/.test(tabs[0]) && /extra=1/.test(tabs[0]), "Exact matches is opened through Google's own tab link");
  ok(/udm=26/.test(tabs[1]) && /extra=1/.test(tabs[1]), "Visual matches is opened through Google's own tab link");
  ok(/udm=50/.test(tabs[2]), 'with no tab link the address is built by hand');
  const d = await page.evaluate(() => window.__diag());
  ok(d.links === 2 && d.outside === 0 && d.rso === 0 && 'top' in d && 'udm' in d, 'the support snapshot counts links and the empty list');
  await browser.close();
  // Wiring: the tab reports it, the search page rests Google and never counts it as empty.
  ok(/if \(diag && \(googleBlank\(\) \|\| googleNoMatch\(\)\)\) \{[\s\S]{0,700}?if \(googleBlank\(\)\) return send\(\{ type: 'rsLimited'/.test(SRC), 'readResults sends rsLimited for a Google page that is still blank on a second look');
  ok(/msg\.type === 'rsLimited'\) blankPage\(t, msg\);/.test(RV), 'the search page handles rsLimited');
  // 2026-12-17: one blank page never rests Google; only a second one in a row does.
  {
    const src = RV.slice(RV.indexOf('const BLANK_PAIR'), RV.indexOf('async function onLimited'));
    let store = {}, now = 1e12; const log = [];
    const api = { storage: { local: { get: async k => ({ [k]: store[k] && JSON.parse(JSON.stringify(store[k])) }), set: async o => { Object.assign(store, JSON.parse(JSON.stringify(o))); } } } };
    const mk = new Function('api', 'saveDiag', 'PP_STATS', 'saveProblemPage', 'finishTask', 'onLimited', 'ENGINES', 'job', 'Date', src + '; return { blankPage, blankClear };');
    const FakeDate = { now: () => now };
    const f = mk(api, (e, k) => log.push('diag:' + k), { add: k => log.push('stat:' + k), restLog: () => log.push('restLog') }, () => log.push('page'), (t, st, why) => log.push('finish:' + st + ':' + why), () => log.push('LIMITED'), { google: { short: 'Google Lens' } }, { kind: 'keep' }, FakeDate);
    const task = () => ({ engine: 'google', p: { runs: { google: {} } } });
    const run = async () => { log.length = 0; const t = task(); await f.blankPage(t, { diag: { path: '/search' }, page: '<html></html>' }); return { log: log.join(' | '), hiccup: !!t.p.runs.google.hiccup }; };
    let r = await run();
    ok(!/LIMITED|restLog/.test(r.log) && /finish:fail:/.test(r.log) && r.hiccup && /page/.test(r.log) && /blank once/.test(r.log), 'the first blank page does not rest Google: the photo is searched again later and the page is saved');
    now += 90000; r = await run();
    ok(/LIMITED/.test(r.log) && /restLog/.test(r.log) && !/finish:/.test(r.log), 'a second blank page in a row is Google limiting, as before');
    now += 90000; r = await run();
    ok(!/LIMITED/.test(r.log), 'after that rest the count starts again');
    f.blankClear('google'); await new Promise(x => setTimeout(x, 20));
    now += 90000; r = await run();
    ok(!/LIMITED/.test(r.log), 'a search with results in between starts the count again');
    now += 31 * 60000; r = await run();
    ok(!/LIMITED/.test(r.log), 'two blank pages more than 30 minutes apart are not "in a row"');
    now += 60000; r = await run();
    ok(/LIMITED/.test(r.log), 'and the next one right after does rest Google');
    ok(/if \(\(msg\.links \|\| \[\]\)\.length && t\.engine === 'google'\) blankClear\(t\.engine\);/.test(RV), 'a Google search that gave links clears the count');
    ok(/type: 'rsLimited', diag: \{ \.\.\.diag, again: true \}, page: pageCopy\(\)/.test(SRC), 'the blank page itself is sent along for the problems folder');
  }
  const on = RV.slice(RV.indexOf('async function onLimited'), RV.indexOf('function captchaCleared'));
  ok(/finishTask\(t, 'skip'/.test(on) && !/finishTask\(t, 'done'/.test(on), 'a blank page finishes as skipped (not done), so it is not "nothing found"');
  ok(/fcRest/.test(on) && /set\(\{ fcSoftAt: ra/.test(on) && !/fcRobotAt: ra/.test(on) && /fcRestWhy/.test(on), 'Google rests and the speed ladder steps down');
  ok(/saveDiag\(t\.engine, msg\.unreadable \? 'unreadable' : 'empty', msg\.diag\)/.test(RV) && /saveDiag\(t\.engine, 'blank', d\)/.test(RV), 'empty and blank Google pages are kept for Copy details for support');
  ok(/fcEngineDiag/.test(fs.readFileSync(path.join(__dirname, '../../extension/ui/fc-health.js'), 'utf8')), 'Copy details for support lists them');
  ok(/if \(diag && googleLostPic\(\)\) return send\(\{ type: 'rsFail', hiccup: true/.test(SRC) && SRC.indexOf('if (diag && googleLostPic())') < SRC.indexOf('if (diag && (googleBlank()'), 'the "Image not found" page is reported as a one-off hiccup (searched again later), before the blank page check');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
