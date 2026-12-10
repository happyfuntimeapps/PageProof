// 2026-12-10 (Ben: right after an update some copy pictures in Copies found showed a broken
// picture until the page was refreshed). A stored preview that comes up broken is read again
// from the picture store, a picture store that can't be read for a moment is tried again
// (no fall back to the site's own, often blocked, address), and a redraw that keeps a row does
// not keep its broken picture.
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 80;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1400, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.evaluate(async () => { await FC.DB.del('meta', 'picsMoved'); await FC.movePics(); });
  await page.goto(url('app.html#found')); await page.waitForTimeout(1500);
  const good = s => /^(data:image\/jpe|blob:)/.test(s);
  const state0 = await page.evaluate(() => { const i = [...document.querySelectorAll('.crow img.thumb')]; return { n: i.length, pid: i.filter(x => x.dataset.pid).length }; });
  ok(state0.n > 0 && state0.pid === state0.n, `Every copy picture knows which stored picture it is (${state0.pid} of ${state0.n})`);

  // 1. A dead short address (like one left over from before an update) is read again.
  await page.evaluate(() => {
    const img = document.querySelector('.crow img.thumb');
    const u = URL.createObjectURL(new Blob(['x'], { type: 'image/jpeg' })); URL.revokeObjectURL(u);
    img.id = 'bad1'; img.src = u;
  });
  await page.waitForTimeout(1500);
  let r = await page.evaluate(() => { const i = document.getElementById('bad1'); return { src: i.src.slice(0, 20), w: i.naturalWidth }; });
  ok(good(r.src) && r.w > 0, `A broken copy picture loads again by itself (${r.src}, ${r.w}px wide)`);

  // 2. A redraw that keeps the row does not keep a broken picture.
  await page.evaluate(() => { const i = document.querySelectorAll('.crow img.thumb')[1]; i.id = 'bad2'; i.src = 'blob:chrome-extension://gone/0'; });
  await page.waitForTimeout(50);
  await page.evaluate(() => render(true)); await page.waitForTimeout(1500);
  r = await page.evaluate(() => { const i = document.getElementById('bad2'); return i ? { src: i.src.slice(0, 20), w: i.naturalWidth } : null; });
  ok(r && good(r.src) && r.w > 0, `After a redraw the kept row shows its picture again (${r && r.src})`);

  // 3. The picture store can't be read for a moment: the pictures wait and load, never the site's address.
  await page.evaluate(() => { location.reload(); }).catch(() => {});
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const real = FC.pics.getMany; let n = 0;
    FC.pics.getMany = async ids => { if (n++ < 2) throw new Error('busy'); return real.call(FC.pics, ids); };
  });
  await page.evaluate(() => render(false)); await page.waitForTimeout(6000);
  r = await page.evaluate(() => { const i = [...document.querySelectorAll('.crow img.thumb')]; return { n: i.length, real: i.filter(x => /^(data:image\/jpe|blob:)/.test(x.src)).length, waiting: document.querySelectorAll('img[data-th]').length, http: i.filter(x => /^https?:/.test(x.src)).length }; });
  console.log(JSON.stringify(r));
  ok(r.n > 0 && r.real === r.n && r.waiting === 0 && r.http === 0, `When the picture store is busy the pictures wait and then load (${r.real} of ${r.n})`);

  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
