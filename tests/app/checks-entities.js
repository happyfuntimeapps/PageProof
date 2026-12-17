// 2026-12-17 (Ben's entity finder picks 1-8 + "make them a better priority or give a tag"): every
// company, ™ brand mark and law firm a site's own pages name, each with the sentence it came from;
// hosting / SEO / payment companies are service companies (never the owner); the site's own Facebook
// Page transparency read by itself; a "Company: …" tag and a "Company named" quick filter.
const { start } = require('./h.js');
process.env.NP = 4; process.env.NC = 6;
const { seed } = require('./seed.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const PAGES = {
  '/': '<html><body><h1>Harborline Daily</h1><a href="/terms">Terms</a> <a href="/privacy-policy">Privacy</a> <a href="/about">About us</a><p>Article text mentions Apple Inc. and Acme Rockets, Inc. a lot.</p><footer>© 2026 Harborline Daily. Website design and SEO by RankRise Digital LLC.</footer></body></html>',
  '/terms': '<html><body><p>This website is owned and operated by Harborline Media Group LLC, a Florida limited liability company ("we", "us"). Legal notices may be sent to our counsel, Calder &amp; Finch, PLLC, Attorneys at Law. Harborline Daily™ and the wave logo are trademarks of Harborline Media Group LLC. Google Play is a trademark of Google LLC.</p></body></html>',
  '/privacy-policy': '<html><body><p>Our servers are hosted by Bluewave Hosting, Inc. in Virginia. Payments are processed by Stripe, Inc. We use Google Analytics from Google LLC.</p></body></html>',
  '/about': '<html><body><p>Harborline Daily is part of the Bayside Holdings, P.A. family of local publications.</p></body></html>',
};
(async () => {
  const srv = http.createServer((q, r) => { const b = PAGES[q.url.split('?')[0]]; r.writeHead(b ? 200 : 404, { 'content-type': 'text/html' }); r.end(b || 'not found'); }).listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, url } = await start();
  await ctx.route('https://rdap.org/**', r => r.fulfill({ status: 404, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);

  // 1-6: what the reader finds in words
  const r = await page.evaluate(() => {
    const t = (txt, l) => Object.fromEntries(FC.entsIn(txt, l).map(e => [e.n, e.role]));
    return [
      t('This website is owned and operated by Harborline Media Group LLC, a Florida limited liability company ("we", "us").', 'Terms of service'),
      t('Acme Widgets, Inc. (the "Company") provides this site.', 'Terms of service'),
      t('Our servers are hosted by Bluewave Hosting, Inc. in Ashburn. Payments are processed by Stripe, Inc.', 'Privacy policy'),
      t('Harborline Daily is part of the Bayside Holdings, P.A. family of publications.', 'About page'),
      t('Notices go to our counsel, Calder & Finch, PLLC. Smith Law Group also represents us.', 'Terms of service'),
      t('Mountain Brew® is our coffee. Harborline Daily™ and Google Play are trademarks of their owners. Facebook® is a trademark of Meta Platforms, Inc.', 'About page'),
      FC.entsIn('This site is owned and operated by Harborline Media Group LLC.', 'Terms of service')[0].q,
    ];
  });
  ok(r[0]['Harborline Media Group LLC'] === 'owner', '"owned and operated by … LLC" is the likely owner');
  ok(r[1]['Acme Widgets, Inc.'] === 'owner', '"… Inc. (the "Company")" is the likely owner');
  ok(r[2]['Bluewave Hosting, Inc.'] === 'service' && r[2]['Stripe, Inc.'] === 'service', 'hosting and payment companies are service companies: ' + JSON.stringify(r[2]));
  ok(r[3]['Bayside Holdings, P.A.'] === 'maybe', 'a parent with a P.A. ending is found whole, as maybe the owner: ' + JSON.stringify(r[3]));
  ok(r[4]['Calder & Finch, PLLC'] === 'law' && r[4]['Smith Law Group'] === 'law', 'law firms are "their lawyer": ' + JSON.stringify(r[4]));
  ok(r[5]['Mountain Brew'] === 'brand' && r[5]['Harborline Daily'] === 'brand' && !r[5]['Facebook'] && !r[5]['Google Play'] && r[5]['Meta Platforms, Inc.'] !== 'maybe', '™ / ® names are brand marks, big platforms are left out: ' + JSON.stringify(r[5]));
  ok(/owned and operated by Harborline Media Group LLC/.test(r[6]), 'each name keeps the sentence it came from');

  // The whole site read: every name, service companies kept apart, article text not read
  const f = await page.evaluate(async b => { globalThis.PP_LOOKUP_HOME = () => b; return FC.lookup('harborline-example.com', ''); }, base);
  const roles = Object.fromEntries((f.ents || []).map(e => [e.n, e.role]));
  ok(roles['Harborline Media Group LLC'] === 'owner' && roles['Bayside Holdings, P.A.'] === 'maybe' && roles['RankRise Digital LLC'] === 'service' && roles['Calder & Finch, PLLC'] === 'law' && roles['Bluewave Hosting, Inc.'] === 'service', 'the site read keeps every name with its role: ' + JSON.stringify(roles));
  ok(!roles['Acme Rockets, Inc.'] && !roles['Apple Inc.'], 'companies in the article text itself are not read (home page: footer only)');
  ok(f.names.includes('Harborline Media Group LLC') && !f.names.includes('Bluewave Hosting, Inc.') && !f.names.includes('Calder & Finch, PLLC') && !f.names.includes('RankRise Digital LLC'), 'service companies and law firms never join the owner names (Site owners)');
  ok(f.ev === 1 && (await page.evaluate(() => FC.siteCompany({ ents: [{ n: 'Bluewave Hosting, Inc.', role: 'service' }, { n: 'X Media LLC', role: 'owner', why: 'Runs the site' }] }).n)) === 'X Media LLC', 'the company shown for a site is the owner, never a service company');

  // Find the company page
  await page.goto(url('app.html#who?site=harborline-example.com')); await page.waitForTimeout(2500);
  const wh = await page.evaluate(() => document.getElementById('whoNames').innerText);
  ok(/Likely owner/.test(wh) && /Maybe the owner/.test(wh) && /Their lawyer/.test(wh) && /Service company/.test(wh) && /brand mark/.test(wh) && /owned and operated by/.test(wh) && /greyed out and sorted last/.test(wh), 'Find the company shows each name\'s role and the sentence it came from');
  const last = await page.evaluate(() => [...document.querySelectorAll('#whoNames tr')].map(t => t.className));
  const fi = last.indexOf('entsvc');
  ok(fi > 0 && last.slice(fi, -1).every(c => c === 'entsvc'), 'service companies sort last: ' + last.join(','));
  await page.click('[data-act="whosvc"]'); await page.waitForTimeout(800);
  ok(!(await page.evaluate(() => /Bluewave Hosting/.test(document.getElementById('whoNames').innerText))), 'Hide them hides the service companies');
  ok(/Probably Harborline Media Group LLC/.test(await page.evaluate(() => document.body.innerText)), 'the page heading names the likely owner');

  // 7: the site's own Facebook page, read by itself (pretend Facebook reader)
  const fb = await page.evaluate(async () => {
    const f = await FC.facts('harborline-example.com'); f.social = ['https://www.facebook.com/harborlinedaily']; await FC.DB.put('sites', f);
    PP_SOCIAL.readProfile = async () => [{ kind: 'profile', text: 'Harborline Daily', about: '' }, { kind: 'transparency', text: 'Page transparency\nConfirmed Page owner\nHarborline Media Group LLC\n1201 Bayshore Blvd, Tampa, FL 33606\nPage created - February 14, 2016\n' }];
    const i = await FC.readSiteFacebook('harborline-example.com');
    const again = await FC.readSiteFacebook('harborline-example.com');
    return { i, again: !!again, f: await FC.facts('harborline-example.com') };
  });
  ok(fb.i && fb.i.company === 'Harborline Media Group LLC' && /Bayshore/.test(fb.i.address) && fb.f.fbAt, 'the site\'s Facebook Page transparency is read and kept: ' + JSON.stringify(fb.i));
  const fresh = await page.evaluate(async b => { globalThis.PP_LOOKUP_HOME = () => b; const f = await FC.lookup('harborline-example.com', ''); return !!(f.fbInfo && f.fbInfo.company); }, base);
  ok(fresh, 'reading the site again keeps what Facebook said');

  // 8: Instagram "About this account" only for Stolen accounts
  const ig = await page.evaluate(() => ({ plain: PP_SOCIAL.profilePages({ url: 'https://www.instagram.com/x/', plat: 'instagram.com' })[0].click || '', stolen: PP_SOCIAL.profilePages({ url: 'https://www.instagram.com/x/', plat: 'instagram.com' }, { igAbout: true })[0].click, fb: PP_SOCIAL.profilePages({ url: 'https://www.facebook.com/x', plat: 'facebook.com', key: 'facebook.com/x' }, { igAbout: true })[0].click || '' }));
  ok(ig.plain === '' && ig.stolen === 'ig-about' && ig.fb === '', 'Instagram "About this account" is opened only when asked (Stolen accounts): ' + JSON.stringify(ig));

  // Tag + quick filter in Copies found
  const cc = await page.evaluate(async () => { const all = await FC.DB.all('copies'); const c = all.find(x => x.status === 'new' && x.match !== 'maybe' && !PP_SOCIAL.isSocial(x.site)) || all.find(x => x.status === 'new'); c.match = 'same'; c.pct = 92; c.site = 'harborline-example.com'; c.url = 'https://harborline-example.com/a'; await FC.DB.put('copies', c); return c; });
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(5000);
  const tx = await page.evaluate(() => document.body.innerText);
  if (process.env.DBG) { console.log(await page.evaluate(id => { const e = document.querySelector('.frow[data-v="' + CSS.escape(id) + '"]'); return e ? e.outerHTML.slice(0, 1500) : 'no row'; }, cc.id)); }
  ok(/Company: Harborline Media Group LLC/.test(tx), 'the copy\'s row has a Company: tag');
  const qf = await page.$('.qf[data-v="co"]');
  ok(!!qf && /Company named\s*1/.test(await qf.innerText()), 'a Company named quick filter counts it');
  if (qf) { await qf.click(); await page.waitForTimeout(1500); }
  const rows = await page.evaluate(() => [...document.querySelectorAll('.frow')].filter(e => e.offsetParent && /Company:/.test(e.innerText)).length);
  ok(rows >= 1 && /Company named/.test(await page.evaluate(() => document.body.innerText)), 'the filter shows the copy with a company');

  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
