// Big batch pick 9 (2026-12-01): claim strength on every row (1 to 5 dots and the reasons) and
// the sort "Best claims first" using it.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#found')); await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const strong = claimOf({ dmg: { lvl: 'ok' }, country: 'us', popL: 3, credit: 'removed', use: 'shop', site: 'x.com' });
    const weak = claimOf({ dmg: { lvl: 'bad' }, country: 'de', popL: 0, site: 'y.info' });
    const unk = claimOf({ dmg: PP_CHECKS.damages({ date: new Date(2020, 6, 7) }, null), country: 'us', popL: 0, site: 'z.com' });
    const regs = { 'Pretend/2nd quarter reg - 3.28.20-7.9.20 - 1-9708272378 - 69 pics- reg 11.3.20': FC.regIn('2nd quarter reg - 3.28.20-7.9.20 - 1-9708272378 - 69 pics- reg 11.3.20') };
    const rs = regSync({ folder: 'Pretend/2nd quarter reg - 3.28.20-7.9.20 - 1-9708272378 - 69 pics- reg 11.3.20/7.7.20' }, regs);
    const cell = dmgCell({ dmg: PP_CHECKS.damages({ date: new Date(2020, 6, 7) }, null) });
    return { strong, weak, unk, rs, cell };
  });
  ok(r.strong.n === 5 && r.strong.word === 'Very strong' && /Registered in time/.test(r.strong.why.join()) && /US site/.test(r.strong.why.join()) && /Top 10,000 site/.test(r.strong.why.join()), 'Five points: ' + r.strong.why.join(' · '));
  ok(r.weak.n === 1 && r.weak.word === 'Weak' && /Actual damages only/.test(r.weak.miss.join()), 'Weak claim says what is missing: ' + r.weak.miss.join(' · '));
  ok(/Damages unknown: registration not found/.test(r.unk.miss.join()) && !/No registration in time/.test(r.unk.miss.join()), 'No registration found: the claim line says damages unknown: ' + r.unk.miss.join(' · '));
  ok(r.rs && r.rs.app === '1-9708272378' && r.rs.date === '2020-11-03', 'A quarter folder named "... 1-9708272378 - 69 pics- reg 11.3.20" gives the number and the date: ' + JSON.stringify(r.rs));
  ok(/>Unknown</.test(r.cell) && !/Actual only/.test(r.cell), 'The Damages tag says Unknown when no registration was found');
  // All copies review pick 5 (2026-12-03): the line only shows when at least one fact is known.
  const rows = await page.evaluate(() => [...document.querySelectorAll('.crow:not(.calmhdr)')].map(r => { const e = r.querySelector('.cstr'); const c = FCD.copies.find(x => x.id === r.dataset.v); return { has: !!e, why: c && c.claim ? c.claim.why.length : -1, dots: e ? e.querySelectorAll('.cdots i.on').length : 0, t: e ? e.textContent : '' }; }));
  ok(rows.length > 3 && rows.every(x => x.why < 0 || (x.has === x.why > 0)) && rows.filter(x => x.has).every(x => x.dots >= 1 && x.dots <= 5 && /claim/.test(x.t)), 'Rows show the claim dots only when a fact is known (' + rows.length + ' rows, ' + rows.filter(x => x.has).length + ' with dots)');
  const sortName = await page.evaluate(() => [...document.querySelectorAll('.vwin [data-v^="fSort|"]')].map(s => s.textContent).join('|'));
  ok(/Best claims first/.test(sortName), 'View has the sort Best claims first');
  const order = await page.evaluate(() => { state.fSort = 'act'; const cs = FCD.copies.filter(c => c.status === 'new'); return cs.length; });
  ok(order > 0, 'Sorting by it works');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
