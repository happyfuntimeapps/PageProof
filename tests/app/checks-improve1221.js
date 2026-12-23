// Improvements of 2026-12-21, found in the stats and the saved problem pages:
// 1. a photo a search site refuses every time waits longer after each try, then that site is let go
//    (Bing was asked for the same photos every hour, forever);
// 2. X links to one picture of a post open the post itself; posts with only words, or with the
//    picture in the quoted post, are not counted as "could not read"; LinkedIn's gone pages and
//    shared articles are read right.
const fs = require('fs');
const path = require('path');
const { start } = require('./h.js');
process.env.NP = 40; process.env.NC = 4;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
const RV = X('revsearch.js'), FF = X('ui/fc-found.js'), SO = X('social.js');
ok(/if \(!p\.oweNoted && !allNoAnswer && p\.fcId && !p\.theirs\)/.test(RV) && /FC\.oweFail\(p\.fcId, tried, tried\.filter\(/.test(RV), 'a search that got nothing counts as a try, never when the internet or the PC was the trouble, or when a stolen version was searched');
ok(/oweTried: job\.engines\.filter\(e => p\.runs\[e\]\.refused \|\| p\.runs\[e\]\.hiccup\)/.test(RV), 'a refusal next to a site that did answer counts too (no internet does not)');
(async () => {
  const { ctx, url } = await start();
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(800);
  await seed(app); await app.reload(); await app.waitForTimeout(1200);
  const r = await app.evaluate(async () => {
    const H = 3600000, all = (await FC.DB.all('photos')).filter(p => !p.gone && !p.movedTo && !p.stopped);
    const [a, b] = all, pic = p => ({ fcId: p.id, name: p.name, hash: p.hash });
    const ix = async () => (await api.storage.local.get('fcOwed')).fcOwed || {};
    const back = async () => { const o = await ix(); for (const id in o) for (const e in o[id].w || {}) o[id].w[e] = Date.now() - 1; await api.storage.local.set({ fcOwed: o }); };
    const next = async () => { const n = await FC.owedNext(['bing']); return n && n.p.id; };
    const out = { waits: [] };
    // Both owe Bing a search; Bing refused a, b only waited for a rest.
    await FC.ingest(pic(a), [], 'Keep searching', { engines: ['google', 'yandex'], owe: ['bing'], oweTried: ['bing'] });
    await FC.ingest(pic(b), [], 'Keep searching', { engines: ['google', 'yandex'], owe: ['bing'] });
    out.aWaits = (await next()) === b.id;
    const h = async () => { const v = (await ix())[a.id]; return v && v.w ? Math.round((v.w.bing - Date.now()) / H) : v ? 0 : 'gone'; };
    out.waits.push(await h());
    await back(); out.aBack = (await next()) === a.id;
    for (let i = 0; i < 3; i++) { await FC.oweFail(a.id, ['bing']); out.waits.push(await h()); }
    out.owe = (await FC.DB.get('photos', a.id)).owe || null;
    out.counts = (await FC.owedCounts()).bing;
    // A photo that owes two sites keeps the other one.
    const o = await ix(); o[a.id] = { e: ['google', 'bing'], at: 1, n: { bing: 3 } }; await api.storage.local.set({ fcOwed: o });
    await FC.oweFail(a.id, ['bing']); out.left = ((await ix())[a.id] || {}).e;
    // Found nothing to do for a photo that owes nothing.
    await FC.oweFail('nobody', ['bing']); out.nobody = !(await ix()).nobody;
    // The site answers at last: tries are forgotten.
    await FC.oweFail(b.id, ['bing']); await FC.ingest(pic(b), [], 'Keep searching', { engines: ['google', 'yandex', 'bing'] });
    out.bDone = !(await ix())[b.id];
    out.addr = ['https://x.com/someone/status/55/photo/1', 'https://twitter.com/someone/status/55/video/1?s=20', 'https://x.com/someone/status/55?s=20', 'https://www.facebook.com/photo/1'].map(postAddr);
    return out;
  });
  ok(r.aWaits, 'a photo Bing just refused waits, and the next one gets its turn');
  ok(r.aBack, 'after the wait it is first in line again');
  ok(r.waits.join() === '2,24,168,gone', 'the waits: 2 hours, a day, a week, then Bing is let go (' + r.waits + ')');
  ok(r.owe === null && r.counts === 1, 'a photo let go is not counted as waiting');
  ok(r.left && r.left.join() === 'google', 'only the site that refused is let go');
  ok(r.nobody && r.bDone, 'nothing is added for a photo that owes nothing, and a real answer clears it');
  ok(r.addr.join(' ') === 'https://x.com/someone/status/55 https://twitter.com/someone/status/55 https://x.com/someone/status/55?s=20 https://www.facebook.com/photo/1', 'a link to one picture of an X post opens the post itself');
  // The readers, on made-up pages laid out like the real ones.
  const src = await app.evaluate(() => ({ no: postNoPicInTab.toString(), card: postCardOnlyInTab.toString(), pics: readPostPicsInTab.toString() }));
  const post = (inner, more = '') => `<html><body><main><article><a href="/someone/status/555">time</a><div data-testid="tweetText">A made-up post</div>${inner}</article><article><a href="/other/status/556">t</a><div data-testid="tweetPhoto"><img src="/media/reply.jpg"></div></article></main>${more}</body></html>`;
  const read = async (address, body, fn) => { const p = await ctx.newPage(); await p.route('**/*', q => q.request().url() === address ? q.fulfill({ contentType: 'text/html', body }) : q.abort()); await p.goto(address); const v = await p.evaluate('(' + fn + ')()'); await p.close(); return v; };
  const xp = 'https://x.com/someone/status/555';
  ok(await read(xp, post(''), src.no) === 'text', 'an X post with only words is known');
  ok(await read(xp, post('<div data-testid="nestedQuotePreview"><div data-testid="nestedQuotePreviewMedia"><img src="/media/q.jpg"></div></div>'), src.no) === 'quote', 'the only picture is in the quoted post');
  ok(await read(xp, post('<div data-testid="tweetPhoto"></div>'), src.no) === '', 'a picture that is still loading is never "only words"');
  ok(await read(xp, post('<span>Content warning: Nudity</span>'), src.no) === '', 'nor a picture X hides behind a warning');
  ok(await read(xp, post('<span>This image has been disabled in response to a report by the copyright owner.</span>'), src.no) === '', 'nor a picture X took down');
  ok(await read(xp, post('', '<div role="dialog"><img src="/media/big.jpg"></div>'), src.no) === '', 'nor a post under X\'s picture viewer');
  ok(await read(xp + '/photo/1', post(''), src.no) === '', 'nor a picture address');
  const li = 'https://www.linkedin.com/posts/made-up';
  ok(await read(li, '<html><body><main><div role="listitem"><p>Words</p><img src="https://media.example/dms/image/articleshare-shrink_800/x"></div></main></body></html>', src.card) === true, 'LinkedIn\'s new page: a shared article is known');
  ok(await read(li, '<html><body><main><div role="listitem"><img src="https://media.example/dms/image/feedshare-shrink_800/x"></div></main></body></html>', src.card) === false, 'LinkedIn\'s new page: a real picture is not taken for an article');
  const gone = new RegExp(/const gone = \/(.+?)\/i\.test/.exec(SO) ? /const gone = \/(.+?)\/i\.test/.exec(SO)[1] : '(?!)', 'i');
  ok(gone.test('This page doesn’t exist') && gone.test("This page doesn't exist"), 'LinkedIn\'s "This page doesn’t exist" means the profile is gone');
  ok(/if \(noPic === 'text'\) return \{ state: 'notSeen', n: 0 \}/.test(FF) && /The post has only words, no picture/.test(FF), 'a post with only words says so on the copy');
  console.log(fails ? fails + ' FAILED' : 'ALL OK');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
