// Team stats picks (2026-12-09, Ben):
//  1. "Google said exact: read their page" is switched off (71 tries in a week, nothing found).
//  2. A social media Maybe under 90% is quietly thrown out, counted as "Social media Maybe with a
//     low score"; a website Maybe, a high social Maybe, a post waiting for its post check and a
//     link you said is a copy are kept.
// Pretend sites only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await page.goto(url('revsearch.html?job=none')); await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    job = { id: 't', pics: [{ i: 0, name: 'ours.jpg', links: [] }], engines: ['google'] };
    const base = { pic: 0, from: 'image', inl: 40, tiles: 20, str: 0.85, mid: 0.9, n: 100, wall: 0, sv: SCORE_VERSION, engines: ['google'] };
    const mk = (u, pct, extra = {}) => ({ ...base, url: u, key: u, site: new URL(u).hostname, pct, ...extra });
    // find a Maybe score the checker gives (the rules may move; the test follows them)
    let low = null, high = null;
    for (let p = 50; p <= 100; p++) { const v = PP_VERDICT.score(mk('https://news.example/a', p)); if (v === 'maybe') { if (p < 90 && low == null) low = p; if (p >= 90) high = p; } }
    const out = { low, high, exactOff: EXACT_PAGE_ON === false };
    if (low == null) return out;
    out.socialLow = verdict(mk('https://www.instagram.com/p/abc123/', low));
    out.newsLow = verdict(mk('https://news.example/story', low));
    // a Maybe of 90% or more: weaker details, high percentage
    let hi = null;
    for (const inl of [6, 8, 10, 12, 15, 20, 25, 30]) for (const tiles of [6, 8, 12, 16, 20]) for (const str of [0.5, 0.6, 0.7, 0.8]) for (const mid of [0.3, 0.5, 0.7, 0.9]) {
      if (hi) break; const l = mk('https://news.example/b', 95, { inl, tiles, str, mid }); if (PP_VERDICT.score(l) === 'maybe') hi = { inl, tiles, str, mid };
    }
    out.hi = hi;
    out.socialHigh = hi ? verdict(mk('https://www.instagram.com/p/abc124/', 95, hi)) : 'none';
    out.rescued = verdict(mk('https://www.instagram.com/p/abc125/', low, { rescued: true }));
    const st = []; const was = PP_STATS.add; PP_STATS.add = (k, n) => st.push(k + ':' + (n == null ? 1 : n));
    const p = { links: [mk('https://www.instagram.com/p/abc126/', low)] };
    try { statPhoto(p, 0); } finally { PP_STATS.add = was; }
    out.stat = st.filter(k => k.startsWith('drop.')).join(',');
    return out;
  });
  ok(r.exactOff, '"Google said exact: read their page" is switched off');
  ok(r.low != null, 'a Maybe score under 90 exists ' + JSON.stringify(r));
  ok(r.socialLow === 'no', 'a social media Maybe under 90% is thrown out');
  ok(r.newsLow === 'maybe', 'a website Maybe under 90% is kept');
  ok(r.socialHigh === 'maybe', 'a social media Maybe of 90% or more is kept');
  ok(r.rescued === 'maybe', 'a link you said is a copy is kept');
  ok(r.stat === 'drop.socialMaybe:1' && /\['socialMaybe', 'Social media Maybe with a low score'\]/.test(require('fs').readFileSync(require('path').resolve(__dirname, '../../extension/pp-report.js'), 'utf8')), 'it is counted as "Social media Maybe with a low score" ' + r.stat);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
