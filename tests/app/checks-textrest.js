// Google text searches rest on their own (4.127, Ben 2026-12-03): a robot check in the Breaking
// News or Credit search (Google text search) no longer stops Google Lens. Repeat checks the same
// day rest longer. A Lens robot check rests 30 minutes first, longer when it asks again. A Lens
// rest still stops the text searches. PageProof never tries to get past a robot check.
const fs = require('fs');
const path = require('path');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
const RV = X('revsearch.js'), W = X('fc-watch.js');
ok(/const ROBOT_REST = \[30 \* 60000, 3600000, 2 \* 3600000, 4 \* 3600000\]/.test(RV) && /ms = ROBOT_REST\[Math\.min\(n, ROBOT_REST\.length\) - 1\]/.test(RV), 'a Lens robot check rests 30 minutes first, then 1, 2, 4 hours the same day');
ok(!/r\[eng\] = Date\.now\(\) \+ 3600000/.test(W), 'Credit search no longer rests Google Lens');
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    await api.storage.local.set({ fcRest: {}, fcTextRest: {} });
    const free = await FC.textResting('google');
    const u1 = await FC.restText('google', 'news');
    const again = await FC.restText('google', 'news');        // already resting: same strike
    const lens = ((await api.storage.local.get('fcRest')).fcRest || {}).google || 0;
    // The rest is over; it asks again the same day: 2 hours.
    const t = (await api.storage.local.get('fcTextRest')).fcTextRest; t.google.until = Date.now() - 1000; await api.storage.local.set({ fcTextRest: t });
    const u2 = await FC.restText('google', 'credit');
    const words = await FC.textRestWords('google');
    // A Lens rest also stops text searches.
    await api.storage.local.set({ fcTextRest: {}, fcRest: { google: Date.now() + 600000 } });
    const byLens = await FC.textResting('google');
    await api.storage.local.set({ fcRest: {}, fcTextRest: {} });
    return { free, h1: Math.round((u1 - Date.now()) / 60000), same: again === u1, lens, h2: Math.round((u2 - Date.now()) / 60000), words, byLens: byLens > Date.now() };
  });
  ok(!r.free, 'nothing rests at first');
  ok(r.h1 >= 59 && r.h1 <= 60 && r.same && !r.lens, 'a text-search robot check rests text searches an hour, and NOT Google Lens: ' + JSON.stringify(r));
  ok(r.h2 >= 119 && r.h2 <= 120, 'a second one the same day rests 2 hours');
  ok(/Credit search/.test(r.words) && /text searches rest until/.test(r.words) && /number 2 today/.test(r.words), 'the words say where and that it is a longer rest: ' + r.words);
  ok(r.byLens, 'while Google Lens rests, text searches wait too');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
