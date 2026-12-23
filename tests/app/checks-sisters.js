// Sister sites (one owner) in All copies. Since 2026-12-23 the usual order is Ben's: stolen before, best
// matches, A to Z, and each site's box names its owner. With a sort picked in View, copies on sister
// sites of one client still sit one under the other (2026-12-03).
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1600, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(3000);
  // Pick the client list with the most sure web copies on different sites, and make its first and
  // last site sister sites of one pretend owner.
  const pick = await page.evaluate(async () => {
    const ls = [...document.querySelectorAll('.clist')].filter(l => l.dataset.for !== 'weak' && l.dataset.for.startsWith('cc:'));
    let best = null;
    for (const l of ls) {
      const cs = [...l.querySelectorAll('.frow')].map(r => FCD.copies.find(x => x.id === r.dataset.v)).filter(c => c && c.match !== 'maybe' && !/instagram|facebook|tiktok|x\.com|youtube|linkedin|threads|reddit|tumblr|flickr|vk\.com|bsky/.test(c.site));
      const sites = [...new Set(cs.map(c => FC.baseOf(c.site)))];
      if (sites.length >= 3 && (!best || sites.length > best.sites.length)) best = { k: l.dataset.for, sites };
    }
    if (!best) return null;
    const a = best.sites[0], b = best.sites[best.sites.length - 1];
    const full = s => [...new Set(FCD.copies.filter(c => FC.baseOf(c.site) === s).map(c => c.site))];
    const o = { key: 'tst-owner', name: 'Test Media Group', real: true, kind: 'Company', how: [], sites: [...full(a), ...full(b)] };
    for (const s of o.sites) FCD.ownerOf.set(s, o);
    state.fz = null; state.fSort = 'pct'; await render(true);
    return { k: best.k, a, b };
  });
  ok(!!pick, 'Found a client with copies on 3+ different sites to try it on');
  if (pick) {
    await page.waitForTimeout(800);
    const r = await page.evaluate(p => {
      const l = [...document.querySelectorAll('.clist')].find(x => x.dataset.for === p.k);
      const boxes = [...l.querySelectorAll('.sbox')], name = b => { const c = FCD.copies.find(x => x.id === b.querySelector('.frow').dataset.v); return FC.baseOf(c.site); };
      const seq = boxes.map(name);
      const firstA = seq.indexOf(p.a), firstB = seq.indexOf(p.b), lastA = seq.lastIndexOf(p.a);
      const between = seq.slice(Math.min(lastA, seq.lastIndexOf(p.b)) + 1, Math.max(firstA, firstB));
      const owner = b => (b.querySelector('.sbt small') || {}).textContent || '';
      const order = boxes.map(b => [...b.querySelectorAll('.frow')].map(x => (FCD.copies.find(c => c.id === x.dataset.v) || {}).match === 'maybe' ? 'm' : 's').join(''));
      return { firstA, firstB, between, owners: [owner(boxes[firstA]), owner(boxes[firstB])], order };
    }, pick);
    ok(r.firstA >= 0 && r.firstB >= 0 && r.between.length === 0, 'The two sister sites sit right after each other (' + pick.a + ', ' + pick.b + ')');
    ok(r.owners.every(t => /Owner: Test Media Group/.test(t)), 'Both boxes name the owner: ' + r.owners.join(' | '));
    ok(!/m.*s/.test(r.order), 'Sure copies still come before Maybes');
  }
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
