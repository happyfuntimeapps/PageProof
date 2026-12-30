// Bug and speed check, round 3 (2026-12-02): today's new parts.
//  1. Google's coded links: the same link asked twice at once gets an answer both times, and the
//     whole lookup stays inside the search page's time limit.
// Made-up names only.
const fs = require('fs');
const path = require('path');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // ---- 1. the coded-link lookup, run in plain Node with a pretend Google
  const BG = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
  const from = BG.indexOf('const GOTO_WAIT = new Map()'), to = BG.indexOf("api.runtime.onMessage.addListener((msg, sender, sendResponse) => {\n  if (!msg || msg.type !== 'rsGoto'");
  ok(from > 0 && to > from, 'found the coded-link code in the background');
  let redirect = null, asked = 0, slow = false;
  const api = { webRequest: { onBeforeRedirect: { addListener: f => { redirect = f; } } } };
  const fakeFetch = (u, o) => {
    asked++;
    return new Promise((res, rej) => {
      o.signal.addEventListener('abort', () => rej(new Error('aborted')));
      if (slow) return;   // Google never answers
      setTimeout(() => redirect({ requestId: 'r' + asked, url: u, redirectUrl: 'https://site.example/' + u.split('=')[1] }), 30);
    });
  };
  const mod = new Function('api', 'fetch', BG.slice(from, to) + '\nreturn { gotoOne, gotoMany };')(api, fakeFetch);
  const u = 'https://www.google.com/goto?url=CAES1';
  const both = await Promise.race([Promise.all([mod.gotoOne(u), mod.gotoOne(u)]), new Promise(r => setTimeout(() => r('stuck'), 3000))]);
  ok(Array.isArray(both) && both[0] === 'https://site.example/CAES1' && both[1] === both[0], 'the same coded link asked twice at once: both get the answer ' + JSON.stringify(both));
  ok(asked === 1, 'and Google is asked only once (' + asked + ')');
  const many = await mod.gotoMany(['https://www.google.com/goto?url=A', 'https://www.google.com/goto?url=B', 'https://www.google.com/goto?url=A']);
  ok(Object.keys(many).length === 2 && many['https://www.google.com/goto?url=B'] === 'https://site.example/B', 'several links are worked out: ' + JSON.stringify(many));
  slow = true;
  const t0 = Date.now(); const none = await mod.gotoOne('https://www.google.com/goto?url=SLOW');
  ok(none === '' && Date.now() - t0 < 9500, 'a link Google never answers gives up after 8 seconds');
  ok(/long \? 100000 : 50000/.test(BG.slice(from, to)) && /Date\.now\(\) < until/.test(BG.slice(from, to)), 'the whole lookup stops starting new links after 50 seconds (search pages give up at 75)');

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
