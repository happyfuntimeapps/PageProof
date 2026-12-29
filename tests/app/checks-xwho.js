// Checks for 2026-12-29 (Ben: x.com/twitter/status/... was listed under @twitter and opened as another
// account's post): each X post is asked once who really posted it (X's public oEmbed answer). The real
// account and link are shown, reposts are tagged with the original post, answers and typed accounts
// stay, and a hidden "x.com/twitter" never hides other people's posts. Pretend answers only.
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 20;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const B = '21370719549518', asked = [];
  const ans = (id, who, name, by, byName, byId) => JSON.stringify({ url: `https://x.com/${who}/status/${id}`, author_name: name, author_url: 'https://x.com/' + who,
    html: `<blockquote class="twitter-tweet"><p lang="en" dir="ltr">Big night <a href="https://t.co/abc">https://t.co/abc</a></p>&mdash; ${byName} (@${by}) <a href="https://x.com/${by}/status/${byId}?ref_src=twsrc%5Etfw">December 27, 2026</a></blockquote>\n\n` });
  await ctx.route(/^https:\/\/cdn\.syndication\.twimg\.com\//, r => r.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"Forbidden."}' }));
  await ctx.route(/^https:\/\/publish\.(twitter|x)\.com\//, r => {
    const id = (/status\/(\d+)/.exec(decodeURIComponent(r.request().url())) || [])[1] || '', n = id.slice(B.length); asked.push(n);
    const json = b => r.fulfill({ status: 200, contentType: 'application/json', body: b });
    if (n === '1009') return r.fulfill({ status: 404, body: '' });
    if (['1001', '1002', '1003', '1007'].includes(n)) return json(ans(id, 'SampleFans', 'Sample Fans', 'Jane_Sample', 'Jane Sample', '2137070264101810266'));   // a repost
    return json(ans(id, 'RealPoster', 'Real Poster', 'RealPoster', 'Real Poster', id));      // their own post
  });
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1200);
  await seed(app); await app.reload(); await app.waitForTimeout(1000);
  const r = await app.evaluate(async B => {
    const p = (await FC.allCopies())[0].photo, day = new Date(Date.now() - 864e5).toISOString();
    const tw = { key: 'x.com/twitter', handle: '@twitter', url: 'https://x.com/twitter', kind: 'account', plat: 'x.com', from: 'link', sure: 'sure' };
    const mk = (n, name, extra = {}) => ({ id: 'w' + n, photo: p, client: '', url: `https://x.com/${name}/status/${B}${1000 + n}`, key: 'kw' + n, site: 'x.com', use: 'social', title: '', thumb: '', img: '', engines: ['google'], pct: 99, tiles: 40, match: 'maybe', firstSeen: day, lastSeen: day, times: 1, by: 'Keep searching', status: 'new', online: 'up', acct: name === 'twitter' ? tw : { ...tw, key: 'x.com/' + name.toLowerCase(), handle: '@' + name, url: 'https://x.com/' + name }, ...extra });
    const xs = [mk(1, 'twitter'), mk(2, 'twitter', { status: 'stolen' }), mk(3, 'SampleFans'), mk(4, 'twitter'), mk(5, 'RealPoster'), mk(6, 'twitter', { acct: { ...tw, key: 'x.com/typed', handle: '@typed', from: 'you' } }), mk(7, 'twitter', { status: 'licensed' }), mk(8, 'twitter', { status: 'removed' }), mk(9, 'twitter')];
    await FC.DB.putMany('copies', xs);
    globalThis.PP_SWEEP_ON = true;
    const mine = async () => (await FC.allCopies()).filter(c => /^w\d$/.test(c.id));
    const out = { n: await xWhoSweep(await mine()) };
    for (const c of await mine()) out[c.id] = [c.status, c.acct ? c.acct.key : '-', c.rp ? c.rp.state : '-', c.rp && c.rp.orig ? c.rp.orig.key : '-', linkOf(c).replace(B, ''), c.url === xs.find(x => x.id === c.id).url].join(' ');
    out.again = await xWhoSweep(await mine());
    const all = await mine(), by = id => all.find(c => c.id === id);
    out.origPost = by('w1').rp.origPost;
    out.hide = ['w1', 'w2', 'w4', 'w7'].map(id => !passAcct(by(id))).join(',');
    out.tag = [rpTags(by('w1')), rpTags(by('w4'))].map(t => t.replace(/<[^>]+>/g, '')).join('|');
    out.none = [PP_SOCIAL.fromUrl('https://x.com/twitter/status/12345'), PP_SOCIAL.fromUrl('https://x.com/twitter'), PP_SOCIAL.fromUrl('https://x.com/abc/status/12345')].map(a => a ? a.key : '-').join(',');
    out.list = [RS_SITE.entryFor('x.com', 'https://x.com/twitter/status/12345', ['x.com/twitter']), RS_SITE.entryFor('x.com', 'https://x.com/twitter', ['x.com/twitter']), RS_SITE.entryFor('x.com', 'https://x.com/abc/status/1', ['x.com/abc'])].map(x => x || '-').join(',');
    await loadFC();
    state.fCols = state.fCols || {};
    const c4 = FCD.copies.find(c => c.id === 'w4'), d = document.createElement('div'); d.innerHTML = copyRow(c4);
    out.row = [...d.querySelectorAll('a.curl')].map(a => a.href.replace(B, '') + ' ' + a.textContent.trim().replace(B, '')).join('|');
    return out;
  }, B);
  const is = (id, want) => ok(r[id] === want, `${id}: ${r[id]}`);
  is('w1', 'new x.com/samplefans repost x.com/jane_sample https://x.com/SampleFans/status/1001 true');
  is('w2', 'stolen x.com/samplefans repost x.com/jane_sample https://x.com/SampleFans/status/1002 true');
  is('w3', 'new x.com/samplefans repost x.com/jane_sample https://x.com/SampleFans/status/1003 true');
  is('w4', 'new x.com/realposter own - https://x.com/RealPoster/status/1004 true');
  is('w5', 'new x.com/realposter - - https://x.com/RealPoster/status/1005 true');
  ok(/^new x\.com\/typed /.test(r.w6), 'an account typed by hand stays (' + r.w6 + ')');
  ok(/^licensed x\.com\/samplefans repost/.test(r.w7), 'a Licensed answer stays (' + r.w7 + ')');
  ok(/^removed x\.com\/twitter - /.test(r.w8) && !asked.includes('1008'), 'Removed copies are not asked about');
  ok(/^new - - /.test(r.w9), 'no answer from X: no account instead of @twitter (' + r.w9 + ')');
  ok(r.again === 0, 'nothing is asked twice (' + r.again + ')');
  ok(r.origPost === 'https://x.com/Jane_Sample/status/2137070264101810266', 'a repost points to the original post (' + r.origPost + ')');
  ok(r.hide === 'true,false,false,false', 'only a New repost is hidden, never an answered one (' + r.hide + ')');
  ok(r.tag === 'Repost of @Jane_Sample|', 'tags: ' + r.tag);
  ok(r.none === '-,x.com/twitter,x.com/abc', 'the stand-in name is no account, others are (' + r.none + ')');
  ok(r.list === '-,x.com/twitter,x.com/abc', 'hiding @twitter hides no other posts (' + r.list + ')');
  ok(r.row === 'https://x.com/RealPoster/status/1004 x.com/RealPoster/status/1004', 'the row shows and opens the real link (' + r.row + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
