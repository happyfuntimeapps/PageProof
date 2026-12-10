// 2026-12-04: a social post made BEFORE your client's photo was taken can't hold it.
// Google listed two Instagram posts for a photo, but both went up months before the photo's date
// (in its file name): Google had matched one of the account's newer posts in "More posts" under
// them. Such posts go to Set aside by themselves (never deleted; Bring back sticks).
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

  // The date inside an Instagram post link.
  const d = await page.evaluate(() => ({ a: PP_POSTDATE.fromLink('https://www.instagram.com/p/Dbl7QdlyABq/'), b: PP_POSTDATE.fromLink('https://www.instagram.com/reel/DTI3J2zFEsR/?igsh=x'), c: PP_POSTDATE.fromLink('https://www.instagram.com/someone/') }));
  ok(d.a && new Date(d.a.ms).toISOString().startsWith('2026-08-03') && d.a.site === 'Instagram', 'Instagram post link gives its date (' + (d.a && new Date(d.a.ms).toISOString()) + ')');
  ok(d.b && new Date(d.b.ms).toISOString().startsWith('2026-01-05'), 'Instagram reel link gives its date (' + (d.b && new Date(d.b.ms).toISOString()) + ')');
  ok(!d.c, 'An account page link has no date');

  const res = await page.evaluate(async () => {
    const p = (await FC.allCopies())[0].photo;
    const photo = await FC.DB.get('photos', p);
    photo.name = '9.29.26_Game_Test.jpg'; await FC.DB.put('photos', photo);
    const day = n => new Date(Date.now() - n * 864e5).toISOString();
    const mk = (id, u, extra) => ({ id, photo: p, client: photo.client || '', url: u, key: RS_UTIL.key(u), site: RS_SITE.of(u), title: '', thumb: '', img: '', engines: ['google'], pct: 89, tiles: 40, match: 'maybe', w: 800, h: 600, firstSeen: day(0), lastSeen: day(0), times: 1, by: "today's 50", status: 'new', online: 'up', ...extra });
    const xs = [
      mk('early', 'https://www.instagram.com/p/Dbl7QdlyABq/'),                 // Aug 3 2026, before the photo
      mk('later', 'https://www.instagram.com/p/DefntoTgDA5/'),                 // Oct 15 2026, after the photo
      mk('earlyseen', 'https://www.instagram.com/p/DTI3J2zFEsR/'),             // before, but its own picture matches
      mk('oldchk', 'https://www.instagram.com/p/DTI3J2zFEsR/', { postChk: { v: 2, state: 'notSeen', at: day(1) } }),   // checked before this version
      mk('back', 'https://www.instagram.com/p/DTI3J2zFEsR/', { postChk: { v: 2, state: 'notSeen', at: day(1) }, backIn: 1 }),
      mk('realpic', 'https://www.instagram.com/p/DTI3J2zFEsR/', { img: 'https://scontent.example/real.jpg', postChk: { v: 2, state: 'notSeen', at: day(1) } }),
    ];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = FC.useOf(c); }
    await FC.DB.putMany('copies', xs);
    FCD = null; await loadFC();
    const toData = bl => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(bl); });
    const draw = seedN => { let s = seedN; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const cv = new OffscreenCanvas(800, 600), g = cv.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 800, 600); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${rnd() * 360},70%,${25 + rnd() * 50}%)`; g.fillRect(rnd() * 800, rnd() * 600, 8 + rnd() * 50, 8 + rnd() * 50); } return cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); };
    const ours = await draw(7);
    window.ourBlob = async () => ours;
    window.__pics = { same: await toData(ours), other: await toData(await draw(99)) };
    window.postInBrowser = async () => null;       // signed out: the post's other pictures can't be read
    PP_CHECKS.readPage = async c => ({ ok: true, at: new Date().toISOString(), url: c.url, sells: {}, ads: [], soc: {}, type: 'article', pic: /DTI3J2zFEsR/.test(c.url) ? __pics.same : __pics.other });
    const out = {};
    for (const id of ['early', 'later', 'earlyseen']) { const c = FCD.copies.find(x => x.id === id); const r = await postCheck(c); out[id] = { state: r && r.state }; }
    out.swept = await earlySweep();
    for (const id of ['early', 'later', 'earlyseen', 'oldchk', 'back', 'realpic']) { const cc = await FC.DB.get('copies', id); out[id] = { ...(out[id] || {}), status: cc.status, by: cc.removedBy || '', early: !!cc.early }; }
    const e = FCD.copies.find(x => x.id === 'early');
    out.why = NOT_IN_POST(e); out.tag = notInPost(e);
    out.aside = typeof PP_ASIDE !== 'undefined' && PP_ASIDE.asideOf ? (PP_ASIDE.asideOf(await FC.DB.get('copies', 'early')) || {}).text : '';
    return out;
  });
  ok(res.early.status === 'removed' && res.early.by === 'postcheck' && res.early.early, 'Post made before the photo was taken: set aside by itself (' + JSON.stringify(res.early) + ')');
  // 2026-12-10 (Ben): a preview-only post whose own picture is different is now set aside as a weak social match.
  ok(res.later.status === 'removed' && res.later.by === 'weaksocial' && !res.later.early, 'Post made after the photo, own picture different, not readable signed in: set aside as a weak social match, not as an early post (' + JSON.stringify(res.later) + ')');
  ok(res.earlyseen.status === 'new', 'Post whose own picture matches is never set aside, whatever its date (' + JSON.stringify(res.earlyseen) + ')');
  ok(res.oldchk.status === 'removed' && res.oldchk.early && res.swept === 1, 'A copy checked before this version is set aside by the sweep (' + JSON.stringify(res.oldchk) + ', swept ' + res.swept + ')');
  ok(res.back.status === 'new', 'A copy you brought back stays (' + JSON.stringify(res.back) + ')');
  ok(res.realpic.status === 'new', 'A match made on their real picture is never set aside this way (' + JSON.stringify(res.realpic) + ')');
  ok(res.tag && /went up on Aug 3, 2026, before your client's photo was taken \(Sep 29, 2026/.test(res.why) && /set it aside/.test(res.why), 'The reason says both dates (' + res.why.slice(0, 160) + ')');
  if (res.aside !== '') ok(/before your client's photo was taken/.test(res.aside || ''), 'Set aside says why (' + res.aside + ')');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
