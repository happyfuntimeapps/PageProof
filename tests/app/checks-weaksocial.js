// 2026-12-10 (Ben): weak social media matches are weeded out. Google only gives a small preview of
// a Facebook or Instagram post, so such a Maybe is put aside by itself (Set aside, Bring back) when
// the post's own picture is a different photo (even if the post can't be opened signed in, e.g. a
// Facebook group), when the post is dated before the camera date, or when it is under 90% and the
// post never showed the photo. A post whose own picture lines up well becomes Same photo.
// Pretend copies only; the post pages are stubbed (the network is never used).
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 60;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 900)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1300);
  await seed(page); await page.reload(); await page.waitForTimeout(1000);
  await page.evaluate(() => api.storage.local.set({ ppAcctRead: false }));

  const res = await page.evaluate(async () => {
    const p = (await FC.allCopies())[0].photo;
    const photo = await FC.DB.get('photos', p);
    photo.cam = '2026-10-29'; await FC.DB.put('photos', photo);
    const day = n => new Date(Date.now() - n * 864e5).toISOString();
    const pc = state => ({ v: POSTCHK_V, state, at: day(1) });
    const mk = (id, u, extra) => ({ id, photo: p, client: photo.client || '', url: u, key: RS_UTIL.key(u + id), site: RS_SITE.of(u), title: '', thumb: '', img: '', from: 'preview', engines: ['google'], pct: 93, tiles: 40, match: 'maybe', w: 800, h: 600, firstSeen: day(0), lastSeen: day(0), times: 1, by: "today's 50", status: 'new', online: 'up', ...extra });
    const xs = [
      mk('group', 'https://www.facebook.com/groups/somegroup/posts/1234567890/'),             // post check: own picture differs, group not readable
      mk('match', 'https://www.instagram.com/p/DefntoTgDA5/', { pct: 91 }),                   // post check: own picture is the photo
      mk('unread', 'https://www.facebook.com/groups/othergroup/posts/987654321/'),            // post can't be read at all
      mk('old', 'https://www.facebook.com/groups/g3/posts/111/', { postChk: pc('notSeen') }), // checked before this version
      mk('low', 'https://www.facebook.com/groups/g7/posts/555/', { pct: 73, postChk: pc('unknown') }),
      mk('high', 'https://www.facebook.com/groups/g8/posts/666/', { pct: 100, postChk: pc('unknown') }),
      mk('early', 'https://www.facebook.com/groups/g4/posts/222/', { postChk: pc('unknown'), post: { date: '2025-05-17T12:00:00Z' } }),
      mk('back', 'https://www.facebook.com/groups/g5/posts/333/', { postChk: pc('notSeen'), backIn: 1 }),
      mk('stolen', 'https://www.facebook.com/groups/g6/posts/444/', { postChk: pc('notSeen'), status: 'stolen' }),
      mk('realpic', 'https://www.instagram.com/p/DefntoTgDA8/', { img: 'https://scontent.example/real.jpg', from: 'image', postChk: pc('notSeen') }),
      mk('site', 'https://example-news.com/story', { pct: 60, postChk: pc('notSeen') }),
    ];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = FC.useOf(c); }
    await FC.DB.putMany('copies', xs);
    FCD = null; await loadFC();
    const toData = bl => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(bl); });
    const draw = seedN => { let s = seedN; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const cv = new OffscreenCanvas(800, 600), g = cv.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 800, 600); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${rnd() * 360},70%,${25 + rnd() * 50}%)`; g.fillRect(rnd() * 800, rnd() * 600, 8 + rnd() * 50, 8 + rnd() * 50); } return cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); };
    const ours = await draw(7);
    window.ourBlob = async () => ours;
    window.__pics = { same: await toData(ours), other: await toData(await draw(99)) };
    window.postInBrowser = async () => null;       // a group you are not in: nothing readable signed in
    PP_CHECKS.readPage = async c => ({ ok: true, at: new Date().toISOString(), url: c.url, sells: {}, ads: [], soc: {}, type: 'article', pic: /unread/.test(c.id) || /othergroup/.test(c.url) ? '' : /instagram/.test(c.url) ? __pics.same : __pics.other });
    const out = {};
    out.whyBefore = ppMaybeWhy(FCD.copies.find(x => x.id === 'group'));
    for (const id of ['group', 'match', 'unread']) { const c = FCD.copies.find(x => x.id === id); const r = await postCheck(c); out[id] = { state: r && r.state }; }
    out.swept = await weakSocSweep();
    for (const c of xs) { const cc = await FC.DB.get('copies', c.id); out[c.id] = { ...(out[c.id] || {}), status: cc.status, by: cc.removedBy || '', why: cc.weakSoc || '', match: cc.match }; }
    out.aside = PP_ASIDE && PP_ASIDE.asideOf ? (PP_ASIDE.asideOf(await FC.DB.get('copies', 'group')) || {}) : {};
    out.whyUnread = ppMaybeWhy(await FC.DB.get('copies', 'unread'));
    return out;
  });
  const j = x => JSON.stringify(x);
  ok(/checking the post's own picture next/.test(res.whyBefore), 'Before the post check, Why Maybe says the post is checked next (' + res.whyBefore + ')');
  ok(res.group.status === 'removed' && res.group.by === 'weaksocial' && res.group.why === 'post', 'Facebook group post whose own picture is a different photo: set aside even though it could not be opened signed in (' + j(res.group) + ')');
  ok(res.match.status === 'new' && res.match.match === 'same', 'Post whose own picture lines up well: stays and becomes Same photo (' + j(res.match) + ')');
  ok(res.unread.status === 'new' && res.unread.match === 'maybe', 'A 93% post that could not be read at all stays a Maybe for a person (' + j(res.unread) + ')');
  ok(/could not be read/.test(res.whyUnread), 'Its Why Maybe says the post could not be read (' + res.whyUnread + ')');
  ok(res.old.status === 'removed' && res.old.why === 'post', 'A copy checked before this version is set aside by the sweep (' + j(res.old) + ')');
  ok(res.low.status === 'removed' && res.low.why === 'low', 'A 73% preview-only social Maybe the post never confirmed is set aside (' + j(res.low) + ')');
  ok(res.high.status === 'new', 'A 100% preview-only Maybe whose post could not be read stays (' + j(res.high) + ')');
  ok(res.early.status === 'removed' && res.early.why === 'date', 'A post dated before the camera date is set aside (' + j(res.early) + ')');
  ok(res.back.status === 'new', 'A copy you brought back stays (' + j(res.back) + ')');
  ok(res.stolen.status === 'stolen', 'A Stolen copy is never touched (' + j(res.stolen) + ')');
  ok(res.realpic.status === 'new', 'A match made on their real picture is never set aside this way (' + j(res.realpic) + ')');
  ok(res.site.status === 'new', 'Website copies are not touched (' + j(res.site) + ')');
  ok(res.aside.label === 'Weak social match' && /different photo/.test(res.aside.text || ''), 'Set aside says why (' + j(res.aside) + ')');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
