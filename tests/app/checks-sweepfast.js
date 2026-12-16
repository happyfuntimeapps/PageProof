// All copies slow after 4.152 (2026-12-16): the page sweep waits until the page has been open a
// while, a copy the first sweep already lined up is not lined up again (no client photo is opened
// from Google Drive for it), and the sweep's page reads don't make the whole list be read again.
const { start } = require('./h.js');
const { seed } = require('./seed.js');
process.env.NP = process.env.NP || '3000'; process.env.NC = process.env.NC || '600';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  await ctx.addInitScript(() => { globalThis.PP_SWEEP_ON = true; });
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1300);
  await seed(app);
  await app.goto(url('app.html#found')); await app.reload(); await app.waitForSelector('.frow', { timeout: 60000 });
  await app.waitForTimeout(1500);
  const w = await app.evaluate(() => ({ busy: PAGESWEEP_BUSY, waiting: !!PAGESWEEP_T }));
  ok(!w.busy && w.waiting, 'opening All copies does not start reading pages; the sweep waits (' + JSON.stringify(w) + ')');
  const r = await app.evaluate(async () => {
    clearTimeout(PAGESWEEP_T); PAGESWEEP_T = 0;
    const p = (await FC.allCopies())[0].photo, photo = await FC.DB.get('photos', p);
    const day = new Date().toISOString();
    const mk = (id, extra) => ({ id, photo: p, client: photo.client || '', url: 'https://copier.example/' + id, key: 'k' + id, site: 'copier.example', title: '', thumb: '', img: 'https://bigpaper.example/pic-' + id + '.jpg', engines: ['yandex'], pct: 100, tiles: 40, match: 'same', w: 800, h: 600, firstSeen: day, lastSeen: day, times: 1, by: 'Keep searching', status: 'new', online: 'up', ...extra });
    const xs = [mk('s1', { pgChk: 1, pf: { ok: true, gone: false, pics: ['https://bigpaper.example/pic-s1.jpg'] } }), mk('s2', {})];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = FC.useOf(c); }
    await FC.DB.putMany('copies', xs);
    let opened = 0;
    window.ourBlob = async () => { opened++; throw new Error('no photo in this check'); };
    PP_CHECKS.readPage = async c => ({ ok: true, gone: false, adult: [], wall: false, imgFound: false, pics: [c.img] });
    FCD_STALE = true; await loadFC(); FCD_STALE = false;
    const one = await pageSweep(FCD.copies.filter(c => c.id === 's1'), FCD.photos);
    const after1 = opened, stale = FCD_STALE;
    await pageSweep(FCD.copies.filter(c => c.id === 's2'), FCD.photos);
    return { one, after1, after2: opened, stale, s1: (await FC.DB.get('copies', 's1')).pgChk, s2: (await FC.DB.get('copies', 's2')).pgChk };
  });
  ok(r.after1 === 0 && r.s1 === 2, 'a copy the first sweep already checked is read for adult signs only: your photo is not opened again (' + JSON.stringify(r) + ')');
  ok(r.after2 === 1, 'a copy never checked is still lined up with your photo');
  ok(r.stale === false, 'the sweep\'s page reads do not make the whole list be read again');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
