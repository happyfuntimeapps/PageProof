// Why a search site rests (4.125, Ben 2026-12-03): the Search sites card said "Asked are you a
// robot?" for every Google rest. Now each rest keeps its reason and start time, a blank page gets
// a second look and a short 20-minute test rest, and robot words in a text-search page only count
// when the page has no results.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
const STORE = X('fc-store.js'), RV = X('revsearch.js'), RS = X('rsearch.js'), W = X('fc-watch.js'), NEWS = X('pp-news.js');

// FC.restWords, run on its own.
const a = STORE.indexOf('  function restWords('), b = STORE.indexOf('\n  }\n', a) + 4;
const box = {}; vm.runInNewContext(STORE.slice(a, b) + '\nthis.restWords = restWords;', box);
const until = Date.now() + 3600000;
ok(/^Asked "are you a robot\?" at /.test(box.restWords('google', until, {})), 'an old rest with no reason still reads as a robot check');
ok(/^Sent blank pages at .*not a robot check/.test(box.restWords('google', until, { fcRestWhy: { google: 'blank' }, fcRestAt: { google: Date.now() } })), 'a blank-page rest says so, not "robot"');
ok(/Breaking News/.test(box.restWords('google', until, { fcRestWhy: { google: 'robotNews' } })), 'a Breaking News robot check says where it happened');
ok(/Credit search/.test(box.restWords('google', until, { fcRestWhy: { google: 'robotCredit' } })), 'a Credit search robot check says where it happened');
ok(/retryEngine, restWords,/.test(STORE), 'FC.restWords is shared');
for (const f of ['ui/fc-keep.js', 'ui/pp-home.js', 'ui/fc-health.js']) {
  const s = X(f);
  ok(/FC\.restWords\(/.test(s) && /fcRestAt/.test(s) && !/- 3600000\)/.test(s), f + ' words the rest from its real reason and start time');
}

// Every place that rests a site keeps the reason.
const on = RV.slice(RV.indexOf('async function onCaptcha'), RV.indexOf('function captchaCleared'));
ok(/rwhy\[t\.engine\] = 'robot'; rat\[t\.engine\] = Date\.now\(\)/.test(on), 'a Lens robot check keeps its reason and time');
ok(/LIMIT_TEST = 20 \* 60000/.test(on) && /ms = Date\.now\(\) - \(ba\[t\.engine\] \|\| 0\) < LIMIT_AGAIN \? LIMIT_REST : LIMIT_TEST/.test(on), 'a first blank page rests 20 minutes, a second within 2 hours rests an hour');
ok(/FC\.restText\(eng, 'credit'\)/.test(W), 'Credit search keeps its reason (its own text-search rest, 4.127)');
ok(/FC\.restText\('google', 'news'\)/.test(NEWS) && /PP_STATS\.pause\('google', 'robot'/.test(NEWS), 'Breaking News keeps its reason and logs the pause');

// Google robot check in the Lens tab: only Google's real /sorry page or captcha box.
ok(/form\[action\*="\/sorry\/"\]/.test(RS) && !/form\[action\*="sorry"\]/.test(RS), 'Lens robot check needs the real /sorry/ form');

// The rest log (Ben: "add more details and stats"): what PageProof saw each time.
const ST = X('pp-stats.js'), REP = X('pp-report.js'), HL = X('ui/fc-health.js');
ok(/async function restLog\(/.test(ST) && /ppRestLog: list\.slice\(-20\)/.test(ST), 'the last 20 rests are kept');
ok((RS.match(/type: 'rsCaptcha', seen: robotSeen\(\)/g) || []).length === 4, 'every Lens robot check sends what the page looked like');
ok(/rsCaptcha'\) \{ if \(!t\.captcha\) PP_STATS\.restLog\(/.test(RV) && /async function blankPage\(t, msg\) \{[\s\S]{0,1500}?PP_STATS\.restLog\(\{ src: t\.engine, why: 'blank'/.test(RV), 'robot checks and blank pages are logged');
ok(/restLog\(\{ src: eng, why: 'robot', where: 'credit'/.test(W) && /restLog\(\{ src: 'google', why: 'robot', where: 'news'/.test(NEWS), 'Credit search and Breaking News robot checks are logged');
ok(/Why search sites rested/.test(REP) && /rests: m\.rests/.test(REP) && /Why search sites rested/.test(HL), 'the stats file and Copy details for support list them');
{
  const s2 = ST.slice(ST.indexOf('  function restLine('), ST.indexOf('  return { restLog'));
  const bx = {}; vm.runInNewContext(s2 + '\nthis.f = restLine;', bx);
  const line = bx.f({ at: Date.now(), src: 'google', why: 'robot', where: 'news', how: 'page', sorry: true, path: '/sorry/index', top: 'Our systems have detected unusual traffic' });
  ok(/google · robot check \(Google \/sorry\/ page\) · in Breaking News · \/sorry\/index · "Our systems/.test(line), 'a rest log line reads plainly: ' + line);
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const fnA = W.indexOf('  async function readResultsInTab('), fnB = W.indexOf('  async function engineResting(');
  const code = W.slice(fnA, fnB) + '\nwindow.__read = readResultsInTab;';
  const read = async html => { await page.setContent(html); await page.addScriptTag({ content: code }); return page.evaluate(() => window.__read('bing')); };
  const r1 = await read('<ol id="b_results"><li class="b_algo"><h2><a href="https://news.example.com/a">How a captcha stops unusual traffic</a></h2></li></ol>');
  ok(!r1.robot && r1.links.length === 1, 'a result that talks about captchas is a result, not a robot check');
  const r2 = await read('<p>Our systems have detected unusual traffic from your computer network.</p>');
  ok(r2.robot && r2.how === 'words', 'a page with no results and robot words is a robot check');
  const r3 = await read('<form id="captcha-form"></form>');
  ok(r3.robot && r3.how === 'page', 'Google\'s captcha form is a robot check');
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
