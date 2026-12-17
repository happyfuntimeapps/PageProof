const { start } = require('./h.js');
process.env.NP = 600; process.env.NC = 400;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// Speed round 2, 2026-12-17.
// 1. The whole photo library is read a few thousand photos at a time (FC.DB.each / allThat), so
//    the progress numbers no longer freeze the page. The answers must be the very same.
// 2. A change note says whether a copy changed (c: 1) or not (c: 0). Other open pages keep their
//    copies list on "not", and still read it again on "changed" and on any note without the mark.
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.goto(url('app.html#home')); await page.reload(); await page.waitForTimeout(2000);

  const parts = await page.evaluate(async () => {
    const all = await FC.DB.all('photos'), ids = all.map(p => p.id).join('\n');
    const read = async size => { const got = [], sizes = []; await FC.DB.each('photos', part => { sizes.push(part.length); for (const p of part) got.push(p.id); }, size); return { same: got.join('\n') === ids, sizes }; };
    const a = await read(7), b = await read(all.length), c = await read(all.length + 5), d = await read(all.length / 2);
    const that = await FC.DB.allThat('photos', p => !p.gone && p.client === all[0].client), want = all.filter(p => !p.gone && p.client === all[0].client);
    const copies = []; await FC.DB.each('copies', part => { for (const x of part) copies.push(x.id); }, 33);
    const clients = []; await FC.DB.each('clients', part => { for (const x of part) clients.push(x.name); }, 1);
    return { n: all.length, a: a.same, aMax: Math.max(...a.sizes), aParts: a.sizes.length, b: b.same, c: c.same, cParts: c.sizes.length, d: d.same,
      that: that.map(p => p.id).join() === want.map(p => p.id).join(), thatN: that.length,
      copies: copies.join() === (await FC.DB.all('copies')).map(x => x.id).join(), clients: clients.join() === (await FC.DB.all('clients')).map(x => x.name).join() };
  });
  ok(parts.n >= 600 && parts.a && parts.aMax === 7 && parts.aParts >= Math.floor(parts.n / 7), 'reading the photos 7 at a time gives every photo once, in the same order (' + parts.n + ' photos, ' + parts.aParts + ' parts)');
  ok(parts.b && parts.d, 'a part size that fits the library exactly loses or repeats nothing');
  ok(parts.c && parts.cParts === 1, 'a library smaller than one part is read in one go');
  ok(parts.that && parts.thatN > 0, 'allThat keeps the same photos as reading everything and filtering (' + parts.thatN + ')');
  ok(parts.copies && parts.clients, 'copies and clients can be read in parts too');

  const cov = await page.evaluate(async () => {
    const strip = o => JSON.stringify(o, (k, v) => (k === 'at' || k === 'ms' ? undefined : v));
    const real = FC.DB.each, one = strip(await FC.coverage());
    let calls = 0; FC.DB.each = (s, fn, size) => real(s, part => { calls++; return fn(part); }, 50);
    await chrome.storage.local.set({ fcQueueDirty: Date.now() }); await new Promise(r => setTimeout(r, 200));
    const small = strip(await FC.coverage());
    FC.DB.each = real;
    return { same: one === small, len: one.length, calls };
  });
  ok(cov.same && cov.len > 50 && cov.calls >= 12, 'the progress numbers are the same whatever the part size (' + cov.calls + ' parts)');

  // ---- change notes
  const b = await ctx.newPage();
  b.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await b.goto(url('app.html#help')); await b.waitForTimeout(1200);
  await b.evaluate(async () => { window.L1 = await FC.allCopies(); });
  const note = () => page.evaluate(() => new Promise(r => { const f = ch => { if (ch.fcChanged) { chrome.storage.onChanged.removeListener(f); r(ch.fcChanged.newValue); } }; chrome.storage.onChanged.addListener(f); }));
  const settle = () => b.waitForTimeout(400);

  // (the seed saved copies a moment ago: wait until that is more than 10 seconds back)
  await page.waitForTimeout(10500);
  let n = note(); await page.evaluate(async () => { const p = (await FC.DB.all('photos'))[0]; p.lastSearched = Date.now(); await FC.DB.put('photos', p); FC.touch('photos'); });
  ok((await n).c === 0, 'a note after only a photo was saved says no copy changed');
  await settle();
  ok(await b.evaluate(async () => (await FC.allCopies()) === window.L1), 'the other page keeps its copies list on that note');

  n = note(); await page.evaluate(async () => { const c = (await FC.DB.all('copies'))[0]; c.title = 'Changed just now'; await FC.DB.put('copies', c); FC.touch('copies'); });
  ok((await n).c === 1, 'a note after a copy was saved says a copy changed');
  await settle();
  const got = await b.evaluate(async () => { const l = await FC.allCopies(); const fresh = l !== window.L1; window.L2 = l; return { fresh, title: l.some(c => c.title === 'Changed just now') }; });
  ok(got.fresh && got.title, 'the other page reads the copies again and sees the change');

  n = note(); await page.evaluate(() => FC.touch('photos'));
  ok((await n).c === 1, 'a note a few seconds after a copy was saved still says a copy changed');
  await settle();
  await b.evaluate(async () => { window.L3 = await FC.allCopies(); });

  await page.evaluate(() => chrome.storage.local.set({ fcChanged: { what: 'restore', at: Date.now() } }));
  await settle();
  ok(await b.evaluate(async () => (await FC.allCopies()) !== window.L3), 'a note without the mark (a restore, the team lists) makes pages read the copies again, as before');

  // the page that saved the copy itself never keeps an old list
  const own = await page.evaluate(async () => { const l1 = await FC.allCopies(); const c = { ...l1[1], title: 'Mine' }; await FC.DB.put('copies', c); const l2 = await FC.allCopies(); return l2 !== l1 && l2.some(x => x.title === 'Mine'); });
  ok(own, 'the page that saved a copy reads its own change at once');

  // the menu number is the same from a kept list and from a fresh read
  await page.waitForTimeout(10500);
  const num = await b.evaluate(async () => {
    const a = await FC.countNew(), l = await FC.allCopies();
    await chrome.storage.local.set({ fcChanged: { what: 'photos', at: Date.now(), c: 0 } }); await new Promise(r => setTimeout(r, 300));
    const kept = (await FC.allCopies()) === l, b2 = await FC.countNew();
    await chrome.storage.local.set({ fcChanged: { what: 'x', at: Date.now() } }); await new Promise(r => setTimeout(r, 300));
    const c = await FC.countNew();
    return { a, b2, c, kept };
  });
  ok(num.kept && num.a === num.b2 && num.a === num.c && num.a > 0, 'the new copies number is the same from the kept list and from a fresh read (' + num.a + ')');

  // spam marks: the same answers for a list with made-up farm addresses, asked twice
  const spam = await b.evaluate(async () => {
    const base = (await FC.allCopies())[0];
    const mk = (s, path, i) => ({ ...base, id: 'zz' + i, site: s, url: 'https://' + s + path, status: 'new', use: 'web', acct: undefined, backIn: undefined, pageGone: undefined, xGone: undefined, pageAdult: undefined, pageWall: undefined, bad: null });
    const list = ['a1b2c3.site.xyz', 'k9x8z7.site.xyz', 'q1w2e3.site.xyz', 'news.site.xyz', 'www.plain.com'].map((s, i) => mk(s, '/', i));
    list.push(mk('www.radio-example.com', '/red+wedding+dress+shop+sale', 9));
    const m = FC.spamMarks(list);
    return { n: m.size, farm: (m.get('zz0') || []).join(' | '), news: m.has('zz3'), plain: m.has('zz4'), plus: (m.get('zz9') || []).join(' | ') };
  });
  ok(spam.n >= 4 && /site\.xyz shows up under 4 different made-up addresses/.test(spam.farm) && !spam.plain && /Search-words page/.test(spam.plus), 'spam blog farms and search-words pages are still marked, a plain site is not (' + spam.n + ' marked)');

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})();
