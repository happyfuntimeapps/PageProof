// Bing's word search (2026-12-10, a teammate's PC Dec 7-9): Bing turned the picture search into
// a WORD search of a caption it guessed: ordinary web results and pictures found by those words,
// no "Pages with this image" list. PageProof called that "Bing changed its page" and rested Bing.
// Now: it is spotted, Bing's Visual Matches tab is tried once, and if that is a word search too,
// it is told plainly (3 in a row rests Bing, with the fix in the notice). Made-up pages only.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension/' + f), 'utf8');
const SRC = X('rsearch.js'), RV = X('revsearch.js'), ST = X('fc-store.js'), HL = X('ui/fc-health.js'), APP = X('app.js'), REP = X('pp-report.js');
// The content script with a hook to its inner parts (it stops itself: no reply to its hello).
const HOOK = SRC.replace('  if (!engine) return;\n', '  if (!engine) return;\n  window.__T = () => ({ words: bingWords(), links: bingLinks(), ok: bingPageOk(), refused: bingRefused(), err: serverError() });\n');
ok(HOOK !== SRC, 'the test can reach the reader');

const b64 = s => Buffer.from(s).toString('base64');
const ck = u => `https://www.bing.com/ck/a?!&&p=x&u=a1${b64(u)}&ntb=1`;
// A word-search page: web results + pictures whose details only say "search for these words".
const WORDS = `<ol id="b_results">
  <li class="b_algo"><h2><a href="${ck('https://news.example.com/story')}">A story about a red car</a></h2></li>
  <li class="b_algo"><h2><a href="https://shop.example.org/red-car">Red car for sale</a></h2></li></ol>
  <div class="iacfmit"><a m='{"ns":"x","k":"1","url":"/images/search?q=red+car&amp;id=1"}' href="/images/search?q=red+car"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>
    <div class="iacf_info"><a href="${ck('https://pics.example.net/a')}">Red car</a><a class="iacf_dm" href="https://pics.example.net/a">pics.example.net</a></div></div>
  <div><a href="/search?q=red+car&vsa=2">Visual Matches</a><a href="/search?q=red+car&vsa=3">Pages with this image</a></div>`;
// Bing's usual page: "Pages with this image" plus Visual matches carrying their pictures.
const NORMAL = `<div class="vs-ema"><a href="https://copy.example.com/page">A page with this picture</a></div>
  <div class="iacfmit"><a m='{"t":"Seen here","url":"/images/search?view=detailv2&amp;mediaurl=https%3A%2F%2Fimg.example.com%2Fp.jpg&amp;expw=800&amp;exph=600"}' href="/images/search?mediaurl=https%3A%2F%2Fimg.example.com%2Fp.jpg"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></a>
    <div class="iacf_info"><a href="${ck('https://site.example.com/post')}">Seen here</a><a class="iacf_dm" href="https://site.example.com/post">site.example.com</a></div></div>
  <li class="b_algo"><h2><a href="https://other.example.com/">Related page</a></h2></li>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let body = '';
  await page.route('**/*', r => r.request().url().startsWith('https://www.bing.com/search') ? r.fulfill({ body: '<html><body>' + body + '</body></html>', contentType: 'text/html' }) : r.abort());
  const look = async (html, q) => {
    body = html;
    await page.goto('https://www.bing.com/search?' + q);
    await page.evaluate(() => { window.chrome = { runtime: { sendMessage: async () => null, getURL: x => x } }; });
    await page.addScriptTag({ content: HOOK });
    return page.evaluate(() => window.__T());
  };
  const w = await look(WORDS, 'q=red+car&bcid=AB12&FORM=SBIIRP&vsa=3');
  ok(w.words === true, 'a word-search page is spotted');
  ok(w.links.length === 0, 'and nothing on it is read as a match (no web results, no pictures found by words): ' + w.links.length);
  const n = await look(NORMAL, 'q=imgurl&bcid=CD34&view=detailv2&vsa=3');
  ok(n.words === false, 'Bing\'s usual page is not taken for a word search');
  ok(n.links.length === 2 && n.links[0].url === 'https://copy.example.com/page', 'its "Pages with this image" link is read');
  ok(n.links[1] && n.links[1].url === 'https://site.example.com/post' && n.links[1].img === 'https://img.example.com/p.jpg', 'a Visual match gives the site\'s own page (not the title link that goes back to Bing) and its picture');
  ok(!n.links.some(l => /other\.example/.test(l.url)), 'web results below are still left out');
  // 2026-12-15 (Ben's problem pages): Bing turned the picture down ("Unable to process this
  // search") and showed a word search under it. That is one photo refused, not a changed page.
  const rf = await look('<div id="bcid-err-msg" class="errmsg">Unable to process this search. Please try a different image or keywords.</div>' + WORDS, 'q=Visual+Search&bcid=EF56&FORM=SBIIRP&vsa=2');
  ok(rf.refused === true, 'Bing\'s "Unable to process this search" is spotted');
  ok(w.refused === false && n.refused === false, 'and a usual page or a plain word search is not taken for it');
  const ge = await look('<p><b>502.</b> <ins>That’s an error.</ins></p><p>The server encountered a temporary error and could not complete your request.</p>', 'q=x&bcid=GH78');
  ok(ge.err === true && n.err === false, 'a "502. That\'s an error." page is a short server hiccup, a results page is not');
  await browser.close();
  ok(/refused: true/.test(SRC) && SRC.indexOf('refused: true') < SRC.indexOf('unreadable: true'), 'a refused photo is told before the "page changed" check (Bing is not rested for it)');
  ok(/if \(msg\.refused\)/.test(RV) && /r\.refused \|\| r\.hiccup \? -3/.test(RV) && /!p\.runs\[e\]\.refused && !p\.runs\[e\]\.hiccup/.test(RV), 'a refused photo or a server hiccup counts nothing against the search site');
  ok(/owe: job\.engines\.filter\(e => p\.runs\[e\]\.refused \|\| p\.runs\[e\]\.hiccup \|\| /.test(RV) && /for \(const e of more \|\| \[\]\)/.test(ST), 'and the photo is owed a search on that site (it is searched there again later)');

  // The steps around it (read from the code).
  ok(/engine === 'bing' && bingWords\(\)/.test(SRC) && /sessionStorage\.setItem\('ppBingVsa2', bc\); u\.searchParams\.set\('vsa', '2'\)/.test(SRC), 'a word search goes to Bing\'s Visual Matches tab once for this picture');
  ok(/searchParams\.get\('vsa'\) === '2' && sessionStorage\.getItem\('ppBingVsa2'\) === u\.searchParams\.get\('bcid'\)/.test(SRC), 'and that tab is read there (not sent straight back to "Pages with this image")');
  ok(/wordSearch: true/.test(SRC) && SRC.indexOf('wordSearch: true') < SRC.indexOf('unreadable: true'), 'still words: told as a word search, before the "page changed" check (no problem copy saved)');
  ok(/if \(msg\.wordSearch\) \{\s*PP_STATS\.add\('eng\.' \+ t\.engine \+ '\.word'\)/.test(RV) && /did a word search instead of a picture search/.test(RV), 'the search counts it and says it plainly');
  ok(/r\.word \? -4/.test(RV) && /p\.runs\[e\]\.word \? -4/.test(RV), 'it reaches the site health check as its own kind of answer');
  // The health check: 3 word searches in a row rest Bing, and the notice says why and what helps.
  {
    const a = ST.indexOf('  async function engineResults('), b2 = ST.indexOf('\n  }\n', a);
    ok(a > 0 && b2 > a, 'the site health check is found');
    const store = {};
    const notes = [];
    const box = {
      api: { storage: { local: { get: async () => ({ fcEngines: store.e }), set: async o => { store.e = o.fcEngines; } } },
        notifications: { create: (id, o) => notes.push(o) }, runtime: { getURL: x => x } },
      engines: async () => store.e || {}, DB: { getMany: async () => [], putMany: async () => {} }, queueDirty: () => {}, navigator: { onLine: true },
      ENGINE_NAME: { bing: 'Bing' }, ENGINE_LIMIT: {}, ENGINE_REST: 6 * 3600e3, FAIL_LIMIT: 8, UNREAD_LIMIT: 2, WORD_LIMIT: 3, PP_STATS: { add() {}, pause() {} },
    };
    const fn = ST.slice(a, b2 + 4);
    try {
      vm.runInNewContext(fn + '\nthis.f = engineResults;', box);
    } catch (e) { ok(false, 'the health check runs: ' + e.message); }
    const go = async () => box.f && box.f({ bing: -4 }, 'p1', false);
    return Promise.resolve().then(go).then(go).then(async () => {
      ok(!(store.e && store.e.bing && store.e.bing.until), '2 word searches: Bing carries on');
      await go();
      ok(store.e && store.e.bing && store.e.bing.why === 'word' && store.e.bing.until > Date.now(), '3 in a row: Bing rests, marked as word searches');
      ok(notes.length === 1 && /word searches, not picture searches/.test(notes[0].title) && /bing\.com's saved data/.test(notes[0].message), 'the notice says why and what usually ends it');
    });
  }
})().then(() => {
  ok(/why === 'word'\) L\.push/.test(HL) && /why === 'word' \? 'did word searches, not picture searches'/.test(APP), 'Health and Home say it in the same words');
  ok(/word: 'Did word searches instead of picture searches, rested'/.test(REP), 'the stats file names the rest');
  ok(/all\[e\]\.word = all\[e\]\.why === 'word' \? WORD_LIMIT - 1 : 0/.test(ST), '"Try it now" gives Bing one more chance, as for the other rests');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
}).catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
