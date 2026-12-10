// Bug and speed check, round 3 (2026-12-02): today's new parts.
//  1. Google's coded links: the same link asked twice at once gets an answer both times, and the
//     whole lookup stays inside the search page's time limit.
//  2. Breaking News "Search again" keeps your answers, Entered marks and articles found before.
//  3. Breaking News pictures saved as JPEG: see-through parts are white, not black.
//  4. Breaking News recycled hint reads only that client's photos.
// Made-up names only.
const { start } = require('./h.js');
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
  ok(/long \? 100000 : 50000/.test(BG.slice(from, to)) && /Date\.now\(\) < until/.test(BG.slice(from, to)), 'the whole lookup stops starting new links after 50 seconds (search pages give up at 75; Breaking News 100)');

  // ---- 2-4 in the app
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const day = '2026-11-28';
    const pic = (img, status, file) => ({ img, cap: 'Dana Example', desc: 'A parade', pool: false, status, file });
    const art = (key, pics, extra = {}) => ({ url: 'https://news.example/' + key, key: 'news.example/' + key, title: key, site: 'news.example', pub: day, via: ['google'], pics, subject: 'Parade', status: 'look', ...extra });
    // What is saved now: you answered, saved and entered things.
    const cur = { day, entered: { 'Dana Example|news.example/a': 1, 'Lee Sample|none': 2 }, left: [{ url: 'https://news.example/old', title: 'old', pub: '2026-11-20', clients: ['Dana Example'] }],
      clients: {
        'Dana Example': { sites: ['news.example'], arts: [
          art('a', [pic('https://img.example/1.jpg', 'rec', '11.28.26_MyName_Example.jpg'), pic('https://img.example/2.jpg', 'no', '11.28.26_Parade2_Example.jpg')], { status: 'seen', saved: 1, savedAt: 5 }),
          art('b', [pic('https://img.example/3.jpg', 'new', '11.28.26_Other_Example.jpg')], { status: 'skip' })], google: 2, list: 0, sugg: ['D. Example'] },
        'Lee Sample': { sites: ['news.example'], arts: [], google: 0, list: 0, sugg: [] } } };
    // The new search found article a again (fresh answers) and a new article c, but not b.
    const d = { day, entered: {}, left: [], clients: { 'Dana Example': { sites: ['news.example'], arts: [
      art('a', [pic('https://img.example/1.jpg', 'new', '11.28.26_Parade_Example.jpg'), pic('https://img.example/2.jpg', 'new', '11.28.26_Parade2_Example.jpg')]),
      art('c', [pic('https://img.example/9.jpg', 'new', '11.28.26_New_Example.jpg')])], google: 2, list: 1, sugg: [] } } };
    PP_NEWS.keepReview(d, cur, '');
    const A = d.clients['Dana Example'].arts;
    const a = A.find(x => x.key === 'news.example/a'), b = A.find(x => x.key === 'news.example/b'), c = A.find(x => x.key === 'news.example/c');
    // 3. JPEG of a see-through PNG
    const cv = new OffscreenCanvas(20, 20); cv.getContext('2d').clearRect(0, 0, 20, 20); const png = await cv.convertToBlob({ type: 'image/png' });
    const jpg = await bnJpeg(png);
    const bm = await createImageBitmap(jpg); const c2 = new OffscreenCanvas(20, 20), x2 = c2.getContext('2d'); x2.drawImage(bm, 0, 0);
    const px = [...x2.getImageData(10, 10, 1, 1).data];
    return { a, b: !!b && b.status, c: !!c && c.status, entered: d.entered, lee: !!d.clients['Lee Sample'], left: d.left.length, sugg: d.clients['Dana Example'].sugg, jpgType: jpg.type, px };
  });
  ok(r.a && r.a.status === 'seen' && r.a.saved === 1 && r.a.pics[0].status === 'rec' && r.a.pics[0].file === '11.28.26_MyName_Example.jpg' && r.a.pics[1].status === 'no', 'Search again keeps your answers, file names and Saved on an article found again');
  ok(r.b === 'skip', 'an article found before but not this time is kept (with its answer)');
  ok(r.c === 'look', 'a new article is added as usual');
  ok(r.entered['Dana Example|news.example/a'] === 1 && r.entered['Lee Sample|none'] === 2, 'Entered marks made while it ran are kept');
  ok(r.lee && r.left === 1 && r.sugg.length === 1, 'clients not searched this time, left-out articles and new wordings stay');
  ok(r.jpgType === 'image/jpeg' && r.px[0] > 240 && r.px[1] > 240 && r.px[2] > 240, 'a see-through picture is saved as a JPEG with white behind it ' + JSON.stringify(r.px));

  // 5. Ben: the news sites' own lists are off (Google only)
  const off = await page.evaluate(async () => {
    await PP_NEWS.addClient('Pat Sample'); await PP_NEWS.updClient('Pat Sample', x => { x.sites = ['nowhere.example']; });
    const seen = [];
    globalThis.PP_NEWS_HOME = () => { seen.push('list'); return 'http://127.0.0.1:9'; };
    globalThis.PP_NEWS_URL = () => 'http://127.0.0.1:9/search';
    const r = await PP_NEWS.runDay('2026-11-27', { by: 'you' });
    return { lists: (await PP_NEWS.cfg()).lists, seen: seen.length, gTotal: r.gTotal, why: r.why };
  });
  ok(off.lists === false && off.seen === 0 && off.gTotal === 1, 'Breaking News reads Google only: no news site list of the day ' + JSON.stringify(off));

  const N = fs.readFileSync(path.join(__dirname, '../../extension/pp-news.js'), 'utf8');
  ok(/clientLooks\(client\)/.test(N) && !/PP_WATCH\.looks\(\)/.test(N) && /DB\.by\('photos', 'client', client\)/.test(N), 'the recycled hint reads only that client\'s photos');
  ok(/late\(api\.scripting\.executeScript/.test(N), 'reading a Google tab for Breaking News has a time limit');
  const F = fs.readFileSync(path.join(__dirname, '../../extension/bnfill.js'), 'utf8');
  ok(/convertToBlob\(\{ type: 'image\/jpeg'/.test(F), 'the portal fill box attaches real JPEG files');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
