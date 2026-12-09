// Team stats check (2026-12-09), from three teammates' 7-day stats files:
//  1. The "next photo" line is not made again after every searched photo (a 450,000-photo
//     library spent about 14 s and over 1 GB each time, ~450 times a day). A quiet change keeps
//     the line; photos searched since are still skipped; a loud change still makes it again.
//  2. The stats file no longer blanks digits inside numbers when a client folder is a number.
//  3. "The browser is shutting down" is not a red "could not save" alarm.
// Made-up names only.
const { start } = require('./h.js');
process.env.NP = 40; process.env.NC = 3;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);

  // ---- 1. the line
  const q = await page.evaluate(async () => {
    const out = {};
    FC.resetQueue(); await FC.buildQueue();
    const made = FC.queueMade();
    const [a] = await FC.next(1);
    // a was searched (and dated, answered): quiet changes
    const later = new Date(Date.now() + 2000).toISOString();
    const pa = await FC.DB.get('photos', a.id); pa.lastSearched = later; pa.searches = (pa.searches || 0) + 1; await FC.DB.put('photos', pa);
    FC.queueDirty(true); FC.queueDirty(true); FC.claimReset();
    const [b] = await FC.next(1);
    out.kept = FC.queueMade() === made; out.differs = !!b && b.id !== a.id;
    // a loud change (a flag, a client) makes the line again
    await new Promise(r => setTimeout(r, 5));
    FC.queueDirty(); FC.claimReset();
    await FC.next(1);
    out.remadeLoud = FC.queueMade() !== made;
    // nearly every photo searched since the line was made: the one left is still found
    FC.resetQueue(); await FC.buildQueue();
    const all = (await FC.DB.all('photos')).filter(p => !p.gone);
    const keep = all.find(p => p.client === 'Client A Media');
    const soon = new Date(Date.now() + 3000).toISOString();
    for (const p of all) if (p.id !== keep.id) { p.lastSearched = soon; p.searches = 1; p.flag = ''; } else { delete p.lastSearched; p.searches = 0; p.flag = ''; }
    await FC.DB.putMany('photos', all); FC.queueDirty(true); FC.claimReset();
    const [c] = await FC.next(1);
    out.left = c ? c.id === keep.id : 'none';
    return out;
  });
  ok(q.kept, 'a quiet change keeps the line (no rebuild after each searched photo) ' + JSON.stringify(q));
  ok(q.differs, 'the photo just searched is not picked again');
  ok(q.remadeLoud, 'a loud change still makes the line again');
  ok(q.left === true, 'with every other photo searched since, the photo left is still found');

  // ---- 2. scrub
  const s = await page.evaluate(async () => {
    await FC.DB.putMany('clients', [{ name: '143', searching: true }, { name: 'Pat Sample', searching: true }]);
    return PP_REPORT.scrub('Chrome 143 · {"all":2271433,"n":143} · Pat Sample photos · PatSampleX');
  });
  ok(/Chrome 143/.test(s) && /2271433/.test(s), 'a client folder named with a number never blanks digits in numbers ' + s);
  ok(/\[name\] photos/.test(s) && /PatSampleX/.test(s), 'a client name is blanked as a whole word only');
  ok(!/"n":\[name\]/.test(s), 'the full numbers stay readable');

  // ---- 3. browser shutting down
  const g = await page.evaluate(async () => {
    await PP_GUARD.clearFail();
    await PP_GUARD.saveFailed(new Error('The browser is shutting down.'));
    const a = await PP_GUARD.lastFail();
    await PP_GUARD.saveFailed(new Error('QUOTA_BYTES quota exceeded'));
    const b = await PP_GUARD.lastFail();
    await PP_GUARD.clearFail();
    return { a, b: !!b };
  });
  ok(g.a === null, 'a save refused while the browser closes is no red alarm ' + JSON.stringify(g));
  ok(g.b, 'a real failed save still is');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
