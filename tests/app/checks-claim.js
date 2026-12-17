// 2026-12-16 (Ben): pressing Stolen asks three questions before the copy moves to Stolen:
// 1 full page evidence captured? (Yes / Capture it now), 2 evidence report on the case? (Yes /
// Make the report), 3 Compare video on the case? (Yes / Make the video). Cancel leaves it in New.
// No "sent to legal" hold: no Not finished tab, no Mark sent to legal. Portal lines stays.
const H = require('./h.js'); H.stolenAsk = true; const { start } = H;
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
  await page.evaluate(async () => { const k = {}; for (const c of await FC.allCopies()) k[FC.baseOf(c.site)] = 'company'; await FC.meta.set('siteKinds', k); });
  const st = id => page.evaluate(async id => (await FC.DB.get('copies', id)).status, id);
  const ask = () => page.evaluate(() => { const d = document.querySelector('dialog.stolenask[open]'); return d ? d.textContent.replace(/\s+/g, ' ') : ''; });
  await page.goto(url('app.html#found')); await page.waitForTimeout(1800);
  ok(await page.locator('.ansbar [data-v="Not finished"]').count() === 0, 'Copies found has no Not finished / To send to legal tab');
  const id = await page.locator('.frow[data-act="openrow"]').first().getAttribute('data-v');
  await page.evaluate(id => ACTS.openrow(id), id); await page.waitForTimeout(900);
  // Cancel leaves it where it was.
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(800);
  let t = await ask();
  ok(/Step 1 of 3/.test(t) && /Is the full page evidence captured\?/.test(t) && /Capture it now/.test(t) && /Yes/.test(t), 'Stolen asks first: is the full page evidence captured? (' + t.slice(0, 90) + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  ok(!(await ask()) && await st(id) === 'new' && await page.evaluate(id => state.open === id, id), 'Esc cancels: the copy stays New and open');
  // All three Yes.
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(800);
  await page.click('dialog.stolenask #stYes'); await page.waitForTimeout(800);
  t = await ask();
  ok(/Step 2 of 3/.test(t) && /Is the evidence report on the case\?/.test(t) && /Make the report/.test(t), 'Yes moves on: is the evidence report on the case?');
  await page.click('dialog.stolenask #stBack'); await page.waitForTimeout(700);
  ok(/Step 1 of 3/.test(await ask()), 'Back goes to the first question');
  await page.click('dialog.stolenask #stYes'); await page.waitForTimeout(700);
  // Make the report: asks the case number and saves the PDF.
  await page.click('dialog.stolenask #stGo'); await page.waitForTimeout(500);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), page.click('dialog.pp-ask:not(.stolenask) [value="ok"]')]);
  ok(dl && /^PageProof_evidence_/.test(dl.suggestedFilename()), 'Make the report saves the evidence report (' + (dl && dl.suggestedFilename()) + ')');
  await page.waitForTimeout(1200);
  t = await ask();
  ok(/Saved PageProof_evidence_/.test(t) && /PageProof made a report/.test(t), 'the question shows the report was made');
  await page.click('dialog.stolenask #stYes'); await page.waitForTimeout(800);
  t = await ask();
  ok(/Step 3 of 3/.test(t) && /Is the Compare video on the case\?/.test(t) && /Make the video/.test(t), 'then: is the Compare video on the case?');
  // A video recorded on the Compare page for this copy shows as made.
  await page.evaluate(id => api.storage.local.set({ fcCmpVideos: { [id]: { at: new Date().toISOString(), file: 'x.mp4' } } }), id); await page.waitForTimeout(800);
  ok(/PageProof made the video/.test(await ask()), 'a video made on the Compare page shows here by itself');
  ok(await st(id) === 'new', 'still New until the last Yes');
  await page.click('dialog.stolenask #stYes'); await page.waitForTimeout(1800);
  ok(!(await ask()) && await st(id) === 'stolen', 'the last Yes moves it to Stolen');
  ok(await page.evaluate(id => state.open && state.open !== id, id), 'the next copy opens, like Licensed');
  ok(await page.evaluate(async id => !!(await FC.DB.get('copies', id)).packAt, id), '"Yes, captured" with no known capture takes it off Waiting for a capture');
  // Its panel: Portal lines only, no Mark sent to legal.
  await page.evaluate(id => { state.fFilter = 'Stolen'; return ACTS.openrow(id); }, id); await page.waitForTimeout(1200);
  const foot = await page.evaluate(() => [...document.querySelectorAll('.drawer .clfoot button')].map(b => b.textContent.trim()));
  ok(foot.length === 1 && /Portal lines/.test(foot[0]), 'the Stolen copy has Portal lines and no Mark sent to legal (' + foot.join(' | ') + ')');
  await page.locator('[data-act="clportal"]').click(); await page.waitForTimeout(1500);
  ok(await page.locator('#portalcard .prow').count() > 5, 'Portal lines shows the legal portal form');
  await page.click('.dfoot [data-act="dmore"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => /Change answer/.test((document.getElementById('rowMenu') || {}).textContent || '')), 'Change answer is in the ••• menu');
  await page.keyboard.press('Escape');
  // One at a time: Y asks too, then moves on there.
  await page.goto(url('app.html#review')); await page.waitForTimeout(2000);
  const s1 = await page.evaluate(() => document.querySelector('.rvsite h2').textContent);
  await page.keyboard.press('y'); await page.waitForTimeout(900);
  ok(/Step 1 of 3/.test(await ask()), 'Y in One at a time asks the same questions');
  for (let i = 0; i < 3; i++) { await page.click('dialog.stolenask #stYes'); await page.waitForTimeout(700); }
  await page.waitForTimeout(900);
  ok(await page.evaluate(s1 => location.hash.startsWith('#review') && document.querySelector('.rvsite h2').textContent !== s1, s1), 'after the three Yes it moves to the next copy there');
  // The Compare page records the video by itself and remembers it for the copy.
  const c2 = await page.evaluate(() => FCD.copies.find(x => x.status === 'new').id);
  await require('./h.js').samePic(page, c2);
  const [cmp] = await Promise.all([ctx.waitForEvent('page'), page.evaluate(id => compareCopy(FCD.copies.find(x => x.id === id), true), c2)]);
  const vdl = await cmp.waitForEvent('download', { timeout: 90000 }).catch(() => null);
  ok(vdl && /\.(mp4|webm)$/.test(vdl.suggestedFilename()), 'Make the video: Compare lines them up and saves the video by itself (' + (vdl && vdl.suggestedFilename()) + ')');
  await page.waitForTimeout(800);
  ok(await page.evaluate(async id => !!((await api.storage.local.get('fcCmpVideos')).fcCmpVideos || {})[id], c2), 'the video is remembered for that copy');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
