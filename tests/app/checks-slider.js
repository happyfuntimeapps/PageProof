// 2026-12-01 (Ben: the slider in the picture comparison was laggy and didn't keep hold of the
// click). The Slide view in the copy panel follows the mouse anywhere on
// the picture, keep hold off the picture, and a background redraw waits until the button comes up.
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 120;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.goto(url('app.html#found')); await page.waitForTimeout(1500);
  const id = await page.evaluate(() => FCD.copies.find(c => c.status === 'new').id);
  await page.evaluate(id => { state.dView = 'slide'; state.open = id; return render(true); }, id); await page.waitForTimeout(1500);
  const box = await page.locator('.dslide').boundingBox();
  const cut = () => page.evaluate(() => parseFloat(document.querySelector('.dslide').style.getPropertyValue('--cut')));
  await page.evaluate(() => { document.querySelector('.dslide').dataset.mark = 'first'; });
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(100);
  ok(Math.abs(await cut() - 30) < 2, 'Pressing on the picture moves the slider there (' + await cut() + '%)');
  // a background redraw while the button is held
  await page.evaluate(() => renderAuto()); await page.waitForTimeout(600);
  ok(await page.evaluate(() => document.querySelector('.dslide').dataset.mark === 'first'), 'A background redraw waits while the slider is held');
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 5 }); await page.waitForTimeout(100);
  ok(Math.abs(await cut() - 70) < 2, 'Dragging follows the mouse (' + await cut() + '%)');
  await page.mouse.move(box.x - 300, box.y - 200, { steps: 5 }); await page.waitForTimeout(100);
  ok(await cut() === 0, 'Off the picture it still holds on (0%)');
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height + 150, { steps: 5 }); await page.waitForTimeout(100);
  ok(Math.abs(await cut() - 55) < 2, 'Coming back still holds on (' + await cut() + '%)');
  await page.mouse.up(); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => !document.querySelector('.dslide').dataset.mark && Math.abs(state.slide - 55) < 2), 'After letting go the waiting redraw runs and keeps the place');
  ok(Math.abs(await cut() - 55) < 2, 'The redrawn slider stays where it was left');
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
