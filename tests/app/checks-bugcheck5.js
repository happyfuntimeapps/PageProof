// Bug check 5 (2026-12-16), each of these failed before the fix:
//  1. the update bar on a Mac named the Windows update file (Update-PageProof.cmd),
//  2. the questions after pressing Stolen opened with the keys on Cancel, so Enter cancelled,
//  3. a spreadsheet saved in the evening was named for tomorrow (the day in UTC),
//  4. a left-over "internet is down" note held all quiet work when Keep searching's tab was closed,
//  5. Schedules went red for the hourly Drive read while the internet was down,
//  6. a photo marked as another client's was never searched again after that client's copy was gone.
const H = require('./h.js'); H.stolenAsk = true; const { start } = H;
process.env.NP = 300; process.env.NC = 120;
const { seed } = require('./seed.js');
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // New York time, so "8:30 in the evening" is already tomorrow in UTC.
  const { ctx, url } = await start({ userAgent: MAC_UA, timezoneId: 'America/New_York' });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.evaluate(async () => { const k = {}; for (const c of await FC.allCopies()) k[FC.baseOf(c.site)] = 'company'; await FC.meta.set('siteKinds', k); });

  // 1. the update bar on a Mac
  ok(await page.evaluate(() => PP_OS.mac && PP_UPBAR.FILE === 'Update-PageProof.command'), 'the update bar on a Mac names Update-PageProof.command');

  // 2. the Stolen questions: the keys start on the make-it button (or Yes), never on Cancel
  await page.goto(url('app.html#found')); await page.waitForTimeout(1800);
  const id = await page.locator('.frow[data-act="openrow"]').first().getAttribute('data-v');
  await page.evaluate(id => ACTS.openrow(id), id); await page.waitForTimeout(900);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(900);
  const foc = await page.evaluate(() => { const a = document.activeElement; return a ? a.id || a.textContent : ''; });
  ok(foc === 'stGo' || foc === 'stYes', 'the Stolen questions open with the keys on "' + foc + '", not on Cancel');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  ok(await page.evaluate(async id => (await FC.DB.get('copies', id)).status, id) === 'new', 'Esc still cancels');

  // 3. file names carry the day here
  await page.evaluate(() => {
    const R = Date, FAKE = new R('2026-12-16T20:30:00-05:00').getTime();
    globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(FAKE); } static now() { return FAKE; } };
  });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }).catch(() => null), page.evaluate(() => { ACTS.exportstolen(); })]);
  ok(dl && /_2026-12-16\.csv$/.test(dl.suggestedFilename()), 'a spreadsheet saved at 8:30 PM is named for today (' + (dl && dl.suggestedFilename()) + ')');

  // 4. a left-over "internet is down" note
  await page.goto(url('app.html#help')); await page.reload(); await page.waitForTimeout(1200);   // a fresh page (the real clock again)
  await page.evaluate(async () => { ppNetMemo = { at: 0, down: false }; await FC.setKeep({ on: true, hours: 'all' }); await api.storage.local.set({ fcPause: null, ppNet: { down: true, since: Date.now() - 3600000 } }); });
  let q = await page.evaluate(async () => ({ q: await FC.quietOK(), net: (await api.storage.local.get('ppNet')).ppNet }));
  ok(q.q.ok && !q.net.down, 'a left-over "internet is down" note is looked at again: quiet work carries on');
  // Two parts of a page ask at the same moment while saving is slow: nobody gets an answer before the note is right.
  q = await page.evaluate(async () => {
    ppNetMemo = { at: 0, down: false }; await api.storage.local.set({ ppNet: { down: true, since: Date.now() - 3600000 } });
    const L = api.storage.local, set = L.set; L.set = async o => { await new Promise(r => setTimeout(r, 400)); return set.call(L, o); };
    try { const first = FC.quietOK(); await new Promise(r => setTimeout(r, 200)); const second = await FC.quietOK(), net = (await L.get('ppNet')).ppNet; await first; return { ok: second.ok, down: net.down }; } finally { L.set = set; }
  });
  ok(q.ok && !q.down, 'two looks at once share one answer, and the note is right before anyone gets it');
  H.netDown = true;
  q = await page.evaluate(async () => { ppNetMemo = { at: 0, down: false }; await api.storage.local.set({ ppNet: { down: true, since: Date.now() - 3600000 } }); return FC.quietOK(); });
  ok(!q.ok && q.why === 'nonet', 'quiet work still waits while the internet really is down');
  H.netDown = false;

  // 5. Schedules while the internet is down
  const sch = await page.evaluate(async () => {
    await FC.meta.set('chores', { quick: Date.now() - 9 * 3600000, full: Date.now(), watch: Date.now() });
    await api.storage.local.set({ fcStatus: { beat: Date.now(), state: 'nonet' } });
    const a = (await PP_SELF.schedules()).find(s => s.id === 'drive').lvl;
    await api.storage.local.set({ fcStatus: { beat: Date.now(), state: 'running' } });
    const b = (await PP_SELF.schedules()).find(s => s.id === 'drive').lvl;
    return [a, b];
  });
  ok(sch[0] === 'ok' && sch[1] === 'bad', 'the hourly Drive read is not called late while the internet is down (down: ' + sch[0] + ', up: ' + sch[1] + ')');

  // 6. photos in two clients' folders: the owner's copy is gone
  const xd = await page.evaluate(async () => {
    const ps = (await FC.DB.all('photos')).filter(p => p.look);
    const a = ps[0], b = ps.find(p => p.client !== a.client), c = ps.find(p => p.client !== a.client && p !== b), d = ps.find(p => p.client === c.client && p !== c);
    a.notOurs = b.client; a.notOursKey = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;         // b is still there: stays
    c.notOurs = 'Someone Else'; c.notOursKey = c.id + '|d:Someone Else/Registered images/gone.jpg';   // the other copy is gone: freed
    await FC.DB.putMany('photos', [a, c]);
    await FC.crossDoubles();
    const [a2, c2] = [await FC.DB.get('photos', a.id), await FC.DB.get('photos', c.id)];
    return { kept: a2.notOurs === b.client, freed: !c2.notOurs && !c2.notOursKey, plan: !FC.plan(c2, { name: c2.client, searching: true }).notOurs, d: !!d };
  });
  ok(xd.kept, 'a photo marked as another client\'s stays left out while that client\'s copy is there');
  ok(xd.freed && xd.plan, 'once that client\'s copy is gone, the photo is searched again');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
