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
const code = 'const engine = "google";\n' + piece('  const OWN =', '\n', 0) + '\n' + piece('  const realUrl =', '  const sizeIn') + piece('  const clean =', '\n') + '\n' + piece('  function googleBlank()', '  // ---------- handing the picture over') + '\nwindow.__blank = googleBlank; window.__diag = googleDiag; window.__tab = googleTab;';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const test = async html => { await page.setContent(html); await page.addScriptTag({ content: code }); return page.evaluate(() => window.__blank()); };
  ok(await test('<a href="https://www.google.com/x">All</a><div id="search"><div id="rso"></div></div><footer>Help</footer>'), 'an empty results list on Google is a blank page');
  ok(await test('<p>Before you continue</p><button>Continue</button>'), 'a page with only a Continue button is a blank page');
  ok(!(await test('<div id="search"><div id="rso"><a href="https://example.com/p">Example</a></div></div>')), 'a page with a real result is not blank');
  ok(!(await test('<div id="search"><div id="rso"><div>No matches for your search</div></div></div>')), 'Google saying "no matches" in its list is a real answer, not blank');
  ok(!(await test('<div id="search"><div id="rso"><a href="https://example.com/p">Example</a></div></div><button>Continue</button>')), 'a Continue button next to real results is ignored');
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
  ok(/if \(diag && googleBlank\(\)\) \{[\s\S]{0,400}?if \(googleBlank\(\)\) return send\(\{ type: 'rsLimited'/.test(SRC), 'readResults sends rsLimited for a Google page that is still blank on a second look');
  ok(/msg\.type === 'rsLimited'\) \{ saveDiag\(t\.engine, 'blank', msg\.diag\);[^\n]*onLimited\(t\); \}/.test(RV), 'the search page handles rsLimited');
  const on = RV.slice(RV.indexOf('async function onLimited'), RV.indexOf('function captchaCleared'));
  ok(/finishTask\(t, 'skip'/.test(on) && !/finishTask\(t, 'done'/.test(on), 'a blank page finishes as skipped (not done), so it is not "nothing found"');
  ok(/fcRest/.test(on) && /set\(\{ fcSoftAt: ra/.test(on) && !/fcRobotAt: ra/.test(on) && /fcRestWhy/.test(on), 'Google rests and the speed ladder steps down');
  ok(/saveDiag\(t\.engine, msg\.unreadable \? 'unreadable' : 'empty', msg\.diag\)/.test(RV) && /saveDiag\(t\.engine, 'blank', msg\.diag\)/.test(RV), 'empty and blank Google pages are kept for Copy details for support');
  ok(/fcEngineDiag/.test(fs.readFileSync(path.join(__dirname, '../../extension/ui/fc-health.js'), 'utf8')), 'Copy details for support lists them');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
