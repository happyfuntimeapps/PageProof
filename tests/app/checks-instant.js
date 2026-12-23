// 4.97: Stolen, Licensed, Remove and Stop searching this photo show at once, even when saving
// is slow (a big library). Saving is made slow on purpose here (2.5 seconds per answer, and
// reading the copies takes 1.5 seconds), so anything that waited for the save would be late.
// Undo still works, a failed save puts the copy back, and in the copy window "Stop searching
// this photo" moves on to the next match.
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 80;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  const slow = () => page.evaluate(() => {
    const ans = FC.answer, all = FC.allCopies, stop = FC.setStopped;
    window.__fail = false;
    FC.answer = async (...a) => { await new Promise(r => setTimeout(r, 2500)); if (window.__fail) throw new Error('pretend disk error'); return ans(...a); };
    FC.setStopped = async (...a) => { await new Promise(r => setTimeout(r, 2500)); return stop(...a); };
    FC.allCopies = async (...a) => { await new Promise(r => setTimeout(r, 1500)); return all(...a); };
    new MutationObserver(() => { const b = document.querySelector('dialog[open] #gateStolen'); if (b) b.click(); }).observe(document.body, { childList: true, subtree: true });
  });
  await page.goto(url('app.html#found')); await page.waitForTimeout(1800);
  await slow();
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.frow[data-act="openrow"]')].map(r => r.dataset.v));
  const sel = id => `.frow[data-v="${id.replace(/"/g, '\\"')}"]`;
  const dbStatus = id => page.evaluate(async id => (await FC.DB.get('copies', id)).status, id);

  // 1. Row buttons: the row leaves within a moment, the save lands later.
  for (const ans of ['licensed', 'removed']) {
    const id = (await rows()).find(v => true);
    await page.evaluate(s => document.querySelector(s).click(), `${sel(id)} button[data-act="rowans"][data-v^="${ans}|"]`);
    await page.waitForTimeout(250);
    ok(!(await page.evaluate(s => !!document.querySelector(s), sel(id))), `Row ${ans}: row gone within 250 ms`);
    ok(await dbStatus(id) === 'new', `Row ${ans}: not saved yet (the save is still running behind)`);
    await page.waitForTimeout(3200);
    ok(await dbStatus(id) === ans, `Row ${ans}: saved a moment later`);
    ok(!(await page.evaluate(s => !!document.querySelector(s), sel(id))), `Row ${ans}: row stays gone after the fresh list is read`);
  }

  // 2. Details panel: Licensed opens the next copy at once.
  const first = (await rows())[0];
  await page.evaluate(id => { state.open = id; return render(true); }, first); await page.waitForTimeout(2000);
  await page.evaluate(() => document.querySelector('#drawer [data-act="dverdict"][data-v="licensed"]').click());
  await page.waitForTimeout(300);
  const nowOpen = await page.evaluate(() => state.open);
  ok(nowOpen && nowOpen !== first, 'Panel Licensed: the next copy is open within 300 ms');
  ok(/marked licensed/.test(await page.textContent('body')), 'Panel Licensed: the toast shows at once');
  // Undo pressed before the save is done waits for it, then puts it back.
  await page.evaluate(() => undoLast());
  await page.waitForTimeout(5500);
  ok(await dbStatus(first) === 'new', 'Undo pressed while saving: the copy is back to New');
  await page.evaluate(() => { state.open = ''; return render(true); }); await page.waitForTimeout(2500);

  // 3. A failed save puts the copy back and says so.
  const bad = (await rows())[0];
  await page.evaluate(() => { window.__fail = true; });
  await page.evaluate(s => document.querySelector(s).click(), `${sel(bad)} button[data-act="rowans"][data-v^="removed|"]`);
  await page.waitForTimeout(250);
  ok(!(await page.evaluate(s => !!document.querySelector(s), sel(bad))), 'Failing save: the row still leaves at once');
  await page.waitForTimeout(5000);
  ok(await page.evaluate(s => !!document.querySelector(s), sel(bad)), 'Failing save: the row comes back');
  ok(/could not be saved/.test(await page.textContent('body')), 'Failing save: a note says it could not be saved');
  ok(await page.evaluate(id => FCD.copies.find(c => c.id === id).status === 'new', bad), 'Failing save: the copy is New again in memory');
  await page.evaluate(() => { window.__fail = false; });

  // 4. The copy window: answers move on at once, Stop searching moves to the next match.
  await page.goto(url('app.html#found?start=1')); await page.waitForTimeout(2500);
  await slow();
  const cur = () => page.evaluate(() => state.open);
  const a = await cur();
  await page.evaluate(() => document.querySelector('#drawer .dfoot [data-v="licensed"]').click());
  await page.waitForTimeout(300);
  ok(await cur() !== a, 'The window, Licensed: the next copy shows within 300 ms');
  await page.waitForTimeout(3500);
  const b = await cur();
  const photoOf = id => page.evaluate(id => FCD.copies.find(c => c.id === id).photo, id);
  const bPhoto = await photoOf(b);
  await page.evaluate(() => { ACTS.stopphoto(); });
  await page.waitForTimeout(600);
  await page.locator('dialog.stopask .stopok').check(); await page.locator('dialog.stopask .stopgo').click();
  await page.waitForTimeout(400);
  const c2 = await cur();
  ok(c2 && c2 !== b && await photoOf(c2) !== bPhoto, 'The window, Stop searching: the next match (of another photo) shows at once');
  const t0 = Date.now();
  await page.waitForFunction(() => HIST.length && HIST[HIST.length - 1].real, null, { timeout: 30000 }).catch(() => {});
  const s = await page.evaluate(async ({ id, ph }) => ({ stopped: !!(await FC.DB.get('photos', ph)).stopped, st: (await FC.DB.get('copies', id)).status }), { id: b, ph: bPhoto });
  ok(s.stopped && s.st === 'removed', 'The window, Stop searching: saved (photo stopped, its match Removed)');
  await page.waitForTimeout(1500);
  ok(await cur() === c2, 'The window: the next match stays on screen after the fresh read');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
