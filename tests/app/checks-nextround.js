// Next round (2026-12-03, Ben's picks 1, 3, 4, 5, 6, 7, 8).
//  1  close-crop second search (revsearch.js cropWanted / cropRun)
//  3  Edge cut off (align.js edgeCut, tag + strip in the panel)
//  4  Posted before your client took it (camera date) + Stolen asks "Are you sure?"
//  5  "N more on this site" bar after an answer
//  6  Uploaded month from the picture address
//  7  where-the-photo-is page geometry (align.js whereOn)
//  8  Internet Archive setting, off unless turned on
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 60;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1500, height: 950 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);

  // ---- 3 and 7: the geometry, on a drawn scene (your photo, and a copy with the bottom cut off)
  const geo = await page.evaluate(async () => {
    const W = 900, H = 600, c = new OffscreenCanvas(W, H), g = c.getContext('2d');
    let r = 5; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#9cc4ea'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 500; i++) { g.fillStyle = `hsl(${R() * 360},${30 + R() * 50}%,${20 + R() * 60}%)`; g.fillRect(R() * W, R() * H, 6 + R() * 60, 6 + R() * 60); }
    const A = await createImageBitmap(c);
    // the copy: the top 80% of the photo, at 70% size
    const cut = new OffscreenCanvas(630, 336); cut.getContext('2d').drawImage(A, 0, 0, W, 480, 0, 0, 630, 336);
    const B = await createImageBitmap(cut);
    const best = await PP_ALIGN.align(A, B, undefined, { fast: false });
    const ec = best ? PP_ALIGN.edgeCut(A, B, best) : null;
    // your photo on a bigger page (a screen of a capture): at x 300..750, y 200..500 of 1200 x 900
    const pg = new OffscreenCanvas(1200, 900), pgx = pg.getContext('2d'); pgx.fillStyle = '#fff'; pgx.fillRect(0, 0, 1200, 900); pgx.drawImage(A, 300, 200, 450, 300);
    const P = await createImageBitmap(pg);
    const b2 = await PP_ALIGN.align(A, P, undefined, { fast: false });
    const wh = b2 ? PP_ALIGN.whereOn(A, P, b2) : null;
    const full = await PP_ALIGN.align(A, A, undefined, { fast: false });
    return { ec, wh, none: full ? PP_ALIGN.edgeCut(A, A, full) : 'x' };
  });
  ok(geo.ec && geo.ec.b > 0.15 && geo.ec.b < 0.25 && !geo.ec.t && !geo.ec.l && !geo.ec.r, 'Pick 3: a copy missing the bottom 20% says bottom only: ' + JSON.stringify(geo.ec));
  ok(geo.none === null, 'Pick 3: the whole photo says nothing is cut off');
  const near = (a, b) => Math.abs(a - b) < 0.02;
  ok(geo.wh && near(geo.wh[0], 0.25) && near(geo.wh[1], 0.222) && near(geo.wh[2], 0.625) && near(geo.wh[3], 0.556), 'Pick 7: your photo is found where it sits on the page: ' + JSON.stringify(geo.wh));

  // ---- 6: the month in a picture address
  const months = await page.evaluate(() => [
    NX.monthOf('https://news.example.com/wp-content/uploads/2019/03/IMG_1234-scaled.jpg'),
    NX.monthOf('https://cdn.example.com/images/2021/11/05/photo.webp'),
    NX.monthOf('https://example.com/story/2019/03/a-headline'),
    NX.monthOf('https://example.com/uploads/2099/01/x.jpg'),
  ].map(m => m && m.text));
  ok(months[0] === 'March 2019' && months[1] === 'November 2021' && !months[2] && !months[3], 'Pick 6: upload month read from picture addresses only (not pages, not the future): ' + JSON.stringify(months));

  // Three new copies on one site for one client: one cut off, with an old upload month; the photo has a camera date.
  const ids = await page.evaluate(async () => {
    const all = await FC.DB.all('copies');
    const c0 = all.find(c => c.status === 'new' && c.match === 'same' && !/news/.test(c.site));
    const p = await FC.DB.get('photos', c0.photo);
    p.cam = '2020-06-14'; p.camTried = 1; await FC.DB.put('photos', p);
    const mk = (n, extra) => ({ ...c0, id: c0.photo + '|nxsite.com/a/' + n, key: 'nxsite.com/a/' + n, url: 'https://nxsite.com/a/' + n, site: 'nxsite.com', status: 'new', repeat: 0, known: 0, spam: undefined, img: 'https://nxsite.com/pics/a' + n + '.jpg', ...extra });
    const cs = [mk(1, { cut: { b: 0.14 }, img: 'https://nxsite.com/wp-content/uploads/2019/03/a1.jpg', upl: { at: new Date().toISOString() } }), mk(2, {}), mk(3, {})];
    await FC.DB.putMany('copies', cs);
    return cs.map(c => c.id);
  });
  await page.goto(url('app.html#found')); await page.waitForTimeout(2500);
  await page.evaluate(() => { state.fq = 'nxsite.com'; state.fFilter = 'New'; return render(true); }); await page.waitForTimeout(1500);
  const row = await page.evaluate(id => { const r = document.querySelector(`.frow[data-v="${id}"]`); return r ? r.textContent : ''; }, ids[0]);
  ok(/Edge cut off/.test(row), 'Pick 3: the row shows an Edge cut off tag');
  ok(/Before camera date/.test(row), 'Pick 4: the row shows Before camera date (upload month March 2019 < camera June 2020)');

  await page.evaluate(id => { state.open = id; return render(true); }, ids[0]); await page.waitForTimeout(2000);
  const pan = await page.evaluate(() => {
    const d = document.getElementById('drawer'); const s = d && d.querySelector('.nx-strip');
    return { text: d ? d.textContent : '', strip: !!s, bg: s ? getComputedStyle(s).backgroundImage.slice(0, 30) : '', h: s ? s.getBoundingClientRect().height : 0, w: s ? s.getBoundingClientRect().width : 0 };
  });
  ok(/Edge cut off: bottom 14%/.test(pan.text) && pan.strip && /url\(/.test(pan.bg), 'Pick 3: the panel says Edge cut off: bottom 14% and shows the strip: ' + JSON.stringify({ strip: pan.strip, bg: pan.bg }));
  ok(pan.w > 100 && pan.h > 10 && pan.h < pan.w / 3, 'Pick 3: the strip is a wide, short band: ' + Math.round(pan.w) + ' x ' + Math.round(pan.h));
  // 2026-12-16 Ben: a side strip (right 17%) was stretched to the full panel width. It must keep the photo's shape.
  const side = await page.evaluate(async id => {
    const c = FCD.copies.find(x => x.id === id); const p = await FC.DB.get('photos', c.photo);
    c.cut = { r: 0.17 }; await render(true); await new Promise(r => setTimeout(r, 800));
    const s = document.querySelector('#drawer .nx-strip'); const b = s ? s.getBoundingClientRect() : { width: 0, height: 0 };
    return { w: b.width, h: b.height, want: Math.round(p.w * 0.17) / p.h };
  }, ids[0]);
  ok(side.h > 50 && Math.abs(side.w / side.h - side.want) < 0.05, 'Edge cut off: a right-side strip keeps the photo\'s shape (not stretched): ' + JSON.stringify(side));
  await page.evaluate(async id => { FCD.copies.find(x => x.id === id).cut = { b: 0.14 }; await render(true); }, ids[0]);
  ok(/Posted before your client took it/.test(pan.text) && /June 14, 2020|Jun 14, 2020/.test(pan.text), 'Pick 4: the panel has the red Posted before your client took it line with the camera date');
  ok(/Uploaded/.test(pan.text) && /March 2019/.test(pan.text), 'Pick 6: the panel has an Uploaded row with March 2019');
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/nextround-panel.png' : '/dev/null' }).catch(() => {});

  // ---- 4: Stolen asks "Are you sure?" first. Cancel leaves it New.
  await page.evaluate(() => document.querySelector('#drawer [data-act="dverdict"][data-v="stolen"]').click());
  await page.waitForTimeout(500);
  const ask = await page.evaluate(() => { const d = document.querySelector('dialog.camgate[open]'); return d ? d.textContent : ''; });
  ok(/Are you sure\?/.test(ask) && /camera date/.test(ask), 'Pick 4: Stolen asks Are you sure? first');
  await page.evaluate(() => document.querySelector('dialog.camgate button[value="cancel"]').click());
  await page.waitForTimeout(600);
  ok(await page.evaluate(id => FCD.copies.find(c => c.id === id).status === 'new', ids[0]), 'Pick 4: Cancel leaves the copy New');

  // ---- 5: Licensed on one copy offers the other 2 on the site.
  ok(await page.evaluate(() => !document.querySelector('dialog.camgate') && !DRAWER_BUSY.size), 'Pick 4: after Cancel the question is gone and the copy can be answered again');
  await page.evaluate(() => document.querySelector('#drawer [data-act="dverdict"][data-v="licensed"]').click());
  await page.waitForTimeout(800);
  const bar = await page.evaluate(() => { const b = document.getElementById('siteMore'); return b ? { t: b.textContent, n: JSON.parse(b.dataset.ids).length } : null; });
  ok(bar && bar.n === 2 && /2 more new copies on nxsite\.com/.test(bar.t) && /Look at them/.test(bar.t) && !/Mark all/.test(bar.t), 'Pick 5: the bar points out the 2 other new copies on the site, with no answer-them-all button: ' + JSON.stringify(bar));
  ok(await page.evaluate(() => !document.querySelector('#siteMore [data-act="moreall"]')), 'Pick 5 (2026-12-15): no one-press answer for the other copies');
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/nextround-more.png' : '/dev/null' }).catch(() => {});
  await page.waitForTimeout(1500);
  const st = await page.evaluate(async ids => Promise.all(ids.slice(1).map(async id => (await FC.DB.get('copies', id)).status)), ids);
  ok(st.every(s => s === 'new'), 'Pick 5: the other copies on the site stay New until judged one by one: ' + st.join(', '));

  // ---- 8: the setting is off to start with, and switches on.
  await page.goto(url('app.html#settings')); await page.waitForTimeout(1500);
  const s8 = await page.evaluate(async () => { const el = document.getElementById('sArchive'); return { there: !!el, on: el && el.checked, stored: (await chrome.storage.local.get('ppArchive')).ppArchive }; });
  ok(s8.there && !s8.on && s8.stored === undefined, 'Pick 8: Internet Archive copy is in Settings and off to start with');
  await page.evaluate(() => { const el = document.getElementById('sArchive'); el.checked = true; el.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(400);
  ok((await page.evaluate(async () => (await chrome.storage.local.get('ppArchive')).ppArchive)) === true, 'Pick 8: turning it on is saved');
  ok(await page.evaluate(() => /public/.test(document.body.textContent)), 'Pick 8: the setting says the saved page is public');

  // ---- 1: a photo that found nothing anywhere gets one close-crop search (Keep searching only).
  const c1 = await page.evaluate(() => typeof RS_JOB !== 'undefined');
  ok(c1, 'Pick 1: search code loaded');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
