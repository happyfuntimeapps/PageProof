// 2026-12-17 (Ben's screenshot): rows showed through the see-through top bar while scrolling All
// copies, and a 1px strip peeked between the bar and the sticky column titles. The bar is solid
// and --top-h follows the bar's real height.
process.env.NP = process.env.NP || '200'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1560, height: 800 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(3000);
  for (const theme of ['light', 'dark']) {
    await page.evaluate(t => { document.documentElement.dataset.theme = t; window.scrollTo(0, 900); }, theme); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const t = document.querySelector('.top'), h = document.querySelector('.calmhdr');
      const bg = getComputedStyle(t).backgroundColor; const a = /rgba\(.*,\s*([\d.]+)\)/.exec(bg);
      return { alpha: a ? +a[1] : 1, bar: t.getBoundingClientRect().bottom, hdr: h ? h.getBoundingClientRect().top : -1 }; });
    ok(r.alpha === 1, theme + ': the top bar is solid (alpha ' + r.alpha + ')');
    ok(r.hdr >= 0 && r.hdr <= r.bar + 0.5 && r.hdr >= r.bar - 1, theme + ': column titles sit right under the bar (bar ends ' + r.bar + ', titles start ' + r.hdr + ')');
  }
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
