// 2026-12-29: 1 in 5 first searches goes to clients without a ★, the longest-waiting client first,
// also when the search line is made again every few searches. ★ clients used to take every turn.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  const r = await page.evaluate(async () => {
    const L = [['Alder', 1, 150], ['Birch', 1, 150], ['Cedar', 0, 1], ['Dogwood', 0, 40], ['Elm', 0, 60], ['Fir', 0, 60]];
    const run = async (n, { years, quick } = {}) => {
      for (const p of await FC.DB.all('photos')) await FC.DB.del('photos', p.id);
      for (const c of await FC.DB.all('clients')) await FC.DB.del('clients', c.name);
      await FC.DB.putMany('clients', L.map(([name, star, photos]) => ({ name, searching: true, priority: !!star, photos, licensed: [] })));
      const ps = [];
      for (const [c, , k] of L) for (let i = 0; i < k; i++) ps.push({ id: 'd:' + c + '/' + i + '.jpg', client: c, name: c + '_' + i + '.jpg', year: 2016 + i % 6, quarter: 1, order: 2016 + i % 6, searches: 0, empty: 0 });
      await FC.DB.putMany('photos', ps);
      await chrome.storage.local.remove(['fcFirstTurn', 'fcSideTurn', 'fcSideTurnQ', 'fcYears']);
      if (years) await chrome.storage.local.set({ fcYears: { at: Date.now(), years: { 2017: [400, 40, 50], 2020: [400, 38, 50], 2021: [400, 4, 50] } } });
      FC.resetQueue();
      const side = [], opts = quick ? { quick: true } : {};
      for (let i = 0; i < n; i++) {
        if (i % 3 === 0) FC.resetQueue();                                     // the line is made again all the time
        if (i % 7 === 0) await FC.next(4, new Set(), { ...opts });            // a look ahead must not use up a turn
        const [p] = await FC.next(1, new Set(), opts), now = new Date().toISOString();
        if (!L.find(l => l[0] === p.client)[1]) side.push(p.client);
        const o = await FC.DB.get('photos', p.id);
        if (quick) o.quickAt = now; else { o.searches = 1; o.lastSearched = o.firstAt = now; }
        await FC.DB.put('photos', o);
      }
      return side;
    };
    const out = { plain: await run(40), years: await run(40, { years: true }), quick: await run(40, { quick: true }) };
    out.need = Object.fromEntries(firstClientRows({ pri: ['S'], clients: { S: [0, 1000, 0], Tiny: [0, 1, 0], Mid: [0, 100, 0], Big: [0, 5000, 0] } }).map(x => [x.name, x.need]));
    return out;
  });
  console.log(JSON.stringify(r));
  for (const k of ['plain', 'years', 'quick']) {
    const c = {}; for (const x of r[k]) c[x] = (c[x] || 0) + 1;
    ok(r[k].length === 8, k + ': 8 of 40 first searches go to clients without a star');
    ok(r[k].slice(0, 4).sort().join() === 'Cedar,Dogwood,Elm,Fir', k + ': each of them gets one before any gets a second, the one-photo client too');
    ok(c.Cedar === 1 && [c.Dogwood, c.Elm, c.Fir].every(n => n >= 2 && n <= 3), k + ': even turns after that');
  }
  ok(r.need.S === 1250 && r.need.Tiny === 15 && r.need.Mid === 201 * 5 && r.need.Big === 6101, 'Done by counts with the 1 in 5');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
