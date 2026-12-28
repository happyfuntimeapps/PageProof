// 2026-12-28 (Ben's team, a Facebook group post at 0%): a social post whose picture is plainly another
// photo goes straight to Set aside, never to New, and the post is not opened. Bring back puts it in New
// and has every picture of the post checked; a match then shows the picture that matched. Pretend
// copies only; the post pages are stubbed (the network is never used).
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

  const r = await page.evaluate(async () => {
    const p = (await FC.allCopies())[0].photo, photo = await FC.DB.get('photos', p), now = new Date().toISOString();
    const before = await FC.countNew();
    const mk = (id, extra) => { const u = 'https://www.facebook.com/groups/g' + id + '/posts/1234567890/'; return { id, photo: p, client: photo.client || '', url: u, key: RS_UTIL.key(u), site: RS_SITE.of(u), title: '', thumb: '', img: '', from: 'preview', onPage: 'postOnly', engines: ['google'], pct: 0, match: 'maybe', cover: 1, coverImg: '', pk: FC.pageKey ? FC.pageKey(u) : undefined, w: 800, h: 600, firstSeen: now, lastSeen: now, times: 1, by: "today's 50", status: 'new', online: 'up', use: 'social', ...extra }; };
    const xs = ['third', 'none', 'shut', 'close', 'back', 'drive', 'race'].map(id => mk(id)).concat([mk('stolen', { status: 'stolen' }), mk('hand', { by: 'by hand' })]);
    await FC.DB.putMany('copies', xs); FC.touch('copies');
    FCD = null; await loadFC();
    const get = id => FCD.copies.find(x => x.id === id), db = id => FC.DB.get('copies', id);
    const out = { added: (await FC.countNew()) - before, vis: Object.fromEntries(xs.map(x => [x.id, visible(get(x.id))])), wait: PP_ASIDE.asideOf(await db('third')), opened: FCD.copies.filter(x => xs.some(y => y.id === x.id) && x.status === 'new' && x.id !== 'hand').filter(needsPostCheck).length };

    const toData = bl => new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(bl); });
    const draw = seedN => { let s = seedN; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const cv = new OffscreenCanvas(800, 600), g = cv.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 800, 600); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${rnd() * 360},70%,${25 + rnd() * 50}%)`; g.fillRect(rnd() * 800, rnd() * 600, 8 + rnd() * 50, 8 + rnd() * 50); } return cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); };
    const ours = await draw(7), same = await toData(ours), other = await toData(await draw(99));
    PP_CHECKS.readPage = async c => ({ ok: true, at: now, url: c.url, sells: {}, ads: [], soc: {}, type: 'article', pic: other });
    window.ppCalmFetch = u => fetch(u);
    window.postInBrowser = async c => {
      if (c.id === 'race') await FC.DB.put('copies', { ...(await db('race')), status: 'stolen' });   // answered while it is looked at
      return { third: { state: 'seen', pct: 97, inl: 300, pic: same, n: 3 }, shut: null, close: { state: 'unsure', n: 2 } }[c.id] ?? (c.id === 'shut' ? null : { state: 'notSeen', n: 2 });
    };
    window.ourBlob = async () => { throw new Error('Drive is not there'); };
    out.driveR = await postCheck(get('drive')); out.drive = await db('drive'); out.driveNew = visible(get('drive')); out.driveAgain = needsPostCheck(get('drive'));
    window.ourBlob = async () => ours;
    await PP_ASIDE.bringBack(['back', 'third']); FCD = null; await loadFC();
    out.backVis = visible(get('back')); out.backChk = needsPostCheck(get('back')) && needsPostCheck(get('third'));
    for (const id of ['third', 'none', 'shut', 'close', 'back', 'race']) { await postCheck(get(id)); const cc = await db(id); out[id] = { status: cc.status, by: cc.removedBy || '', pct: cc.pct, why: (PP_ASIDE.asideOf(cc) || {}).label || '', text: (PP_ASIDE.asideOf(cc) || {}).text || '' }; }
    out.thirdPic = (await FC.thumbOf(await db('third'))).slice(0, 15);
    FCD = null; await loadFC();
    out.thirdVis = visible(get('third')); out.thirdWhy = ppMaybeWhy(get('third')); out.shutWhy = NOT_IN_POST(get('shut'));
    // The same search again only sees the other picture: what the post check found stays.
    const t = await db('third');
    await FC.ingest({ fcId: p, name: photo.name, folder: photo.folder, rel: photo.rel }, [{ url: t.url, key: t.key, site: t.site, thumb: 'https://x.example/other.jpg', engines: ['google'], exact: true, pct: 0, verdict: 'maybe', cover: 1, from: 'preview', onPage: 'postOnly' }], 'test').catch(e => { out.ingErr = String(e); });
    const again = (await FC.allCopies()).filter(x => x.key === t.key);
    out.again = again.map(x => [x.pct, x.times, x.th ? 1 : 0, x.photo === p]);
    return out;
  });
  const j = x => JSON.stringify(x);
  ok(r.added === 1, 'Only the one added by hand counts as New, the waiting posts do not (' + r.added + ')');
  ok(!r.vis.third && r.vis.stolen && r.vis.hand, 'A waiting post is not in New; a Stolen one and one added by hand always show (' + j(r.vis) + ')');
  ok(r.wait && r.wait.label === 'Different picture', 'Set aside lists it and says why (' + j(r.wait) + ')');
  ok(r.opened === 0, 'None of those posts is opened by itself (' + r.opened + ')');
  ok(r.third.status === 'new' && r.third.pct === 97 && r.thirdVis && r.thirdPic === 'data:image/jpeg', 'Brought back, and your photo is the 3rd picture: it stays in New with the picture and number that matched (' + j(r.third) + ' ' + r.thirdPic + ')');
  ok(/inside the post/.test(r.thirdWhy), 'and says so (' + r.thirdWhy + ')');
  ok(r.none.status === 'removed' && r.none.why === 'Not in the post', 'Every picture looked at and none is the photo: set aside (' + j(r.none) + ')');
  ok(r.shut.status === 'removed' && r.shut.why === 'Post could not be checked' && /could not look at every picture/.test(r.shutWhy), 'A post that would not open: set aside, and it says it was not looked at (' + j(r.shut) + ')');
  ok(r.close.status === 'removed' && r.close.why === 'Only a little alike' && /a little like/.test(r.close.text), 'A picture that only looks a little like it: set aside, and it says so (' + j(r.close) + ')');
  ok(r.backVis && r.backChk && r.back.status === 'new', 'Bring back puts it in New, has the post checked, and the check leaves it there (' + j(r.back) + ')');
  ok(r.race.status === 'stolen', 'Marked Stolen while it was being checked: stays Stolen (' + j(r.race) + ')');
  ok(r.driveR === null && r.drive.status === 'new' && !r.drive.postChk && !r.driveNew && !r.driveAgain, 'Google Drive not there: nothing was compared, so it keeps waiting (and an open window does not ask over and over)');
  ok(r.again.length === 1 && r.again[0][0] === 97 && r.again[0][1] === 2 && r.again[0][2] === 1, 'Found again by its other picture: the match and its picture stay (' + j(r.again) + ' ' + (r.ingErr || '') + ')');

  // On the page: not under New, listed under Set aside.
  await page.goto(url('app.html#found?filter=Set%20aside')); await page.waitForTimeout(800);
  const list = await page.evaluate(async () => { switchTab('social'); state.fFilter = 'Set aside'; await render(true); await new Promise(r => setTimeout(r, 600)); return document.getElementById('main') ? document.getElementById('main').textContent : document.body.textContent; });
  ok(/Different picture/.test(list) && /Post could not be checked/.test(list), 'The Set aside tab shows both reasons');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
