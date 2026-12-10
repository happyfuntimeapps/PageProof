// Breaking News found 1 of a client's 6 articles (Ben, 2026-12-10). Google had listed all 6, but
// after the first coded link or two, Google answers the rest with a "Verifying your request,
// you'll be able to continue in a few seconds" page naming the next link and the wait. Those were
// dropped. Now: the wait page is followed, only results showing the news site are worked out,
// and the next results page is read when there is one and this page still showed the site.
// Made-up names only.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const BG = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
const W = fs.readFileSync(path.join(__dirname, '../../extension/fc-watch.js'), 'utf8');
const N = fs.readFileSync(path.join(__dirname, '../../extension/pp-news.js'), 'utf8');
(async () => {
  // ---- 1. the coded-link lookup in plain Node, with a pretend Google that shows wait pages
  const from = BG.indexOf('const GOTO_WAIT = new Map()'), to = BG.indexOf("api.runtime.onMessage.addListener((msg, sender, sendResponse) => {\n  if (!msg || msg.type !== 'rsGoto'");
  ok(from > 0 && to > from, 'found the coded-link code in the background');
  let redirect = null, asked = 0, firsts = 0;
  const api = { webRequest: { onBeforeRedirect: { addListener: f => { redirect = f; } } } };
  const wait = code => `<!doctype html><html><head><title>Google</title></head><body>Verifying your request<script>(function(){var eid='';var delayMillis=${200 + asked * 20};var redirectUrl='/goto?url\\x3dNEXT${code}\\x26gsessionid\\x3dabc';var autoContinueMillis=3000;})();</script></body></html>`;
  const fakeFetch = (u, o) => {
    asked++;
    return new Promise((res, rej) => {
      o.signal.addEventListener('abort', () => rej(new Error('aborted')));
      const code = new URL(u).searchParams.get('url');
      // The first two coded links redirect at once; every later one gets a wait page first.
      if (code.startsWith('NEXT') || firsts++ < 2) return setTimeout(() => redirect({ requestId: 'r' + asked, url: u, redirectUrl: 'https://news.example/' + code.replace(/^NEXT/, '') }), 20);
      setTimeout(() => res({ ok: true, redirected: false, url: u, text: async () => wait(code) }), 20);
    });
  };
  const mod = new Function('api', 'fetch', BG.slice(from, to) + '\nreturn { gotoOne, gotoMany };')(api, fakeFetch);
  const list = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map(c => 'https://www.google.com/goto?url=' + c + '&gsessionid=abc');
  const t0 = Date.now();
  const got = await mod.gotoMany(list, true);
  ok(Object.keys(got).length === 6, 'all 6 coded links are worked out, also the 4 Google answered with a wait page: ' + JSON.stringify(got));
  ok(got[list[5]] === 'https://news.example/A6', 'the link after the wait page goes to the right article');
  ok(Date.now() - t0 < 5000, 'the waits run side by side (' + (Date.now() - t0) + ' ms)');
  firsts = 0;
  const one = await mod.gotoOne('https://www.google.com/goto?url=B1');
  ok(one === 'https://news.example/B1', 'a plain redirect still works as before');

  // ---- 2. reading a results page: only links showing the news site are asked about
  const res = (n, cite) => `<div class="g"><a href="https://www.google.com/goto?url=C${n}&gsessionid=x"><h3>Headline ${n}</h3><cite>${cite}</cite></a></div>`;
  const PAGE = `<div id="search"><div id="rso">${res(1, 'https://news.example › 2026/12/09 › one')}${res(2, '13.9K+ likes')}${res(3, 'https://news.example › 2026/12/09 › three')}${res(4, 'https://other.example › x')}</div><a id="pnnext" href="/search?start=10">Next</a></div>`;
  const fn = W.slice(W.indexOf('  async function readResultsInTab(eng, o)'), W.indexOf('  // 4.127: text searches rest on their own'));
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.route('**/*', r => r.request().url().startsWith('https://www.google.com/search') ? r.fulfill({ body: PAGE, contentType: 'text/html' }) : r.abort());
  await p.goto('https://www.google.com/search?q=x');
  const out = await p.evaluate(async src => {
    const sent = [];
    globalThis.chrome = { runtime: { sendMessage: async m => { sent.push(m); return Object.fromEntries(m.urls.map(u => [u, 'https://news.example/' + new URL(u).searchParams.get('url')])); } } };
    const f = new Function(src.replace('async function readResultsInTab', 'return async function'))();
    const r = await f('google', { host: 'news.example' });
    return { r, sent };
  }, fn);
  ok(out.sent.length === 1 && out.sent[0].urls.length === 2 && out.sent[0].long === true, 'only the 2 results showing the news site are sent to be worked out, with the longer time allowed: ' + JSON.stringify(out.sent));
  ok(out.r.links.length === 2 && out.r.links.every(l => /^https:\/\/news\.example\/C[13]$/.test(l.url)), 'and those 2 come back as the articles: ' + JSON.stringify(out.r.links));
  ok(out.r.n === 4 && out.r.onHost === 2 && out.r.more === true, 'the page says 4 results, 2 on the site, and a next page: ' + JSON.stringify({ n: out.r.n, onHost: out.r.onHost, more: out.r.more }));
  await b.close();

  // ---- 3. Breaking News uses it
  ok(/args: \['google', \{ host: site \}\]/.test(N) && /150000/.test(N), 'Breaking News reads Google with its news site and waits up to 150 seconds for the page');
  ok(/res\.more === false \|\| res\.onHost === 0/.test(N) && !/if \(\(res\.links \|\| \[\]\)\.length < 10\) break;/.test(N), 'the next results page is read while Google has one and the site still shows (no longer stops at fewer than 10 worked-out links)');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
