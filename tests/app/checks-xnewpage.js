// Account types on X (2026-12, Ben: "is the account type bot still working? some are gold checks
// on X"). X's new web page has no data-testid marks, so the old reader found nothing and every X
// account came out "Not known". These checks read a pretend X profile drawn like the new page,
// turn it into facts, and check the gold check = Business rule and the Account type numbers.
// Pretend accounts only; the real x.com is never asked (the page is served by the check).
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const prof = (name, handle, icon, cat, place, web, fol) => `<!doctype html><html><head><title>${name} (@${handle}) / X</title></head><body><main>
<div><div><div><a href="/${handle}/photo"><img alt="@${handle}" src="data:,"></a></div><div><span><h1 dir="auto">${name}</h1>${icon ? `<div><span aria-label="Verified account" role="button"><svg viewBox="0 0 24 24" aria-label="Verified account"><use href="#icon-verified-${icon}-color"></use></svg></span></div>` : ''}</span><span><span dir="ltr">@${handle}</span></span></div></div>
<div dir="auto"><span>Bio of ${name}</span></div>
<div>${cat ? `<div><svg data-icon="icon-briefcase"></svg><button type="button">${cat}</button></div>` : ''}${place ? `<div><svg data-icon="icon-location-pin"></svg><div>${place}</div></div>` : ''}${web ? `<div><svg data-icon="icon-link"></svg><a href="https://t.co/abc">${web}</a></div>` : ''}<div><svg data-icon="icon-calendar"></svg><a href="/${handle}/about">Joined May 2007</a></div></div>
<div><a href="/${handle}/following"><div><span>840</span> <span>Following</span></div></a><a href="/${handle}/verified_followers"><div><span>${fol}</span> <span>Followers</span></div></a></div></div>
</main></body></html>`;
const PAGES = {
  examplepaper: prof('The Example Paper', 'examplepaper', 'business', 'Media &amp; News', 'London', 'examplepaper.example', '1.7M'),
  harborgoods: prof('Harbor Goods', 'harborgoods', 'business', '', 'Boston, MA', 'harborgoods.example', '22K'),
  patexample: prof('Pat Example', 'patexample', 'premium', '', '', '', '830'),
  cityhall: prof('Example City Hall', 'cityhall', 'government', '', '', '', '5,100'),
};
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1400, height: 900 } });
  await ctx.route('https://x.com/**', r => { const h = new URL(r.request().url()).pathname.split('/')[1]; return PAGES[h] ? r.fulfill({ contentType: 'text/html', body: PAGES[h] }) : r.fulfill({ status: 404, body: '' }); });
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 900)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1200);
  const reader = await app.evaluate(() => PP_SOCIAL.readProfileInTab.toString());
  const read = {};
  const xp = await ctx.newPage();
  for (const h of Object.keys(PAGES)) {
    await xp.goto('https://x.com/' + h);
    read[h] = await xp.evaluate(src => (0, eval)('(' + src + ')')(''), reader);
  }
  const f = await app.evaluate(read => {
    const out = {};
    for (const [h, page] of Object.entries(read)) out[h] = PP_SOCIAL.profileFacts(PP_SOCIAL.fromUrl('https://x.com/' + h), [{ kind: 'profile', ...page }]);
    // Read before (v 6): a gold check that was saved as Organisation is worked out again.
    const old = { ok: true, v: 6, verified: 'gold', type: 'Organisation', typeSure: 'sure', name: 'Harbor Goods', category: '' };
    out.old = PP_SOCIAL.kindOf(PP_SOCIAL.fromUrl('https://x.com/harborgoods'), old);
    return out;
  }, read);
  const p = f.examplepaper, b = f.harborgoods, u = f.patexample, g = f.cityhall;
  ok(read.examplepaper.x && read.examplepaper.x.name === 'The Example Paper' && read.examplepaper.x.check === 'gold' && read.examplepaper.x.category === 'Media & News', 'New X page: name, gold check and category are read (' + JSON.stringify(read.examplepaper.x).slice(0, 200) + ')');
  ok(p.verified === 'gold' && p.followers === 1700000 && p.type === 'News or media', 'Gold check with a news category = News or media, followers read (' + [p.verified, p.followers, p.type].join(' / ') + ')');
  ok(b.verified === 'gold' && b.type === 'Business' && b.typeSure === 'sure' && b.website === 'https://harborgoods.example' && b.country === 'United States', 'Gold check, no category = Business; website and country from the new page (' + [b.verified, b.type, b.website, b.country].join(' / ') + ')');
  ok(u.verified === 'paid' && u.type !== 'Business' && u.followers === 830, 'Blue (paid) check is not a business sign (' + [u.verified, u.type, u.followers].join(' / ') + ')');
  ok(g.verified === 'grey' && g.type === 'Government', 'Grey check = Government (' + [g.verified, g.type].join(' / ') + ')');
  ok(p.v === 7 && f.old && f.old.type === 'Business', 'Gold-check accounts read before are Business now, without reading them again (' + (f.old && f.old.type) + ')');
  // The early warning: X profiles that load but show no name or followers, most of the time.
  const warn = await app.evaluate(() => {
    const k = PP_REPORT.lastDays(1)[0];
    const st = { days: { [k]: { c: { 'rd.profile.x.n': 6, 'rd.profile.x.blank': 6, 'rd.profile.instagram.n': 6, 'rd.profile.instagram.blank': 1 } } } };
    return PP_REPORT.alerts(st, {}).map(a => a[1]);
  });
  ok(warn.some(a => /Account details came back blank on X \(6 of 6/.test(a)) && !warn.some(a => /on Instagram/.test(a)), 'Early warning: X profiles coming back blank shows on Home and Is everything working; Instagram reading fine does not (' + warn.join(' | ') + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
