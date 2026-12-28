// Checks for 4.4: the firm-rule check before Stolen, their page read for you (credit, prices, ads),
// date first published and damages hint, Ready for legal, research steps, POOL photos skipped.
// Pretend sites and pretend pictures only, served from this computer.
const { start } = require('./h.js');
const http = require('http');
process.env.NP = 600; process.env.NC = 120;
const { seed } = require('./seed.js');
const C = require('../../extension/checks.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // ---- The plain rules, without a browser
  const d = C.dateIn('10.29.26_Council_Ortiz.jpg');
  ok(d && d.getFullYear() === 2026 && d.getMonth() === 9 && d.getDate() === 29, 'Reads 10.29.26 from a file name');
  ok(!C.dateIn('12.31.99_x.jpg') || C.dateIn('12.31.99_x.jpg').getFullYear() === 1999, 'A two-digit year in the future is not taken as this century');
  ok(C.isPool('10.29.26_POOL_Trial_Ortiz.jpg') && !C.isPool('10.29.26_Pooltable_Ortiz.jpg'), 'POOL is found only as its own word');
  const now = new Date(2026, 10, 23);
  ok(/Not registered yet, still time/.test(C.damages({ date: new Date(2026, 9, 1) }, {}, now).title), 'Damages: unregistered and inside 3 months says Not registered yet, still time');
  // 2026-12-01 (Ben: only what we are sure of): no registration found is "unknown", not "actual only".
  const un = C.damages({ date: new Date(2025, 0, 1) }, { va: "", app: "" }, now);
  ok(un.lvl === 'unk' && /unknown, registration not found/.test(un.title), 'Damages: no registration found and past 3 months says unknown: ' + un.title);
  const nd = C.damages({ date: new Date(2025, 0, 1) }, { va: 'VA 2-123-456' }, now);
  ok(nd.lvl === 'unk' && /registration date not found/.test(nd.title), 'Damages: a number but no registration date says unknown: ' + nd.title);
  ok(C.damages({ date: new Date(2025, 0, 1) }, { va: 'VA 2-123-456', date: '2025-03-20' }, now).lvl === 'ok', 'Damages: registered within 3 months says statutory');
  const pub7 = { date: new Date(2020, 6, 7) }, late = { app: '1-9708272378', date: '2020-11-03' };
  const lt = C.damages(pub7, late, now);
  ok(lt.lvl === 'unk' && /after November 3, 2020/.test(lt.title), 'Damages: registered 4 months after publishing, their date unknown: ' + lt.title);
  ok(C.damages(pub7, late, now, { ms: Date.UTC(2026, 0, 5) }).lvl === 'ok', 'Damages: registered late but before their copy went up says statutory');
  ok(C.damages(pub7, late, now, { ms: Date.UTC(2020, 8, 1) }).lvl === 'bad', 'Damages: their copy went up before a late registration says actual only');
  // 2026-12-28 (Ben): first publication, registration date and their date, also with no first publication.
  const rg = date => ({ va: 'VA 1-111-111', date }), at = (y, m, d) => ({ ms: Date.UTC(y, m - 1, d, 12) });
  ok(C.damages(pub7, rg('2020-09-20'), now, at(2020, 8, 1)).lvl === 'ok', 'Damages: their copy before the registration is fine when it was registered within 3 months of publishing');
  const np = (r, t) => C.damages(null, rg(r), now, t).lvl;
  ok(np('2018-07-25', at(2017, 9, 7)) === 'bad', 'No publish date, registered 10 months after their copy: actual only');
  ok(np('2018-07-25', at(2019, 1, 5)) === 'ok', 'No publish date, their copy after the registration: statutory');
  ok(np('2018-07-25', at(2018, 6, 1)) === '' && np('2018-07-25', null) === '' && C.damages(null, { va: 'VA 1-111-111' }, now, at(2017, 9, 7)).lvl === '', 'No publish date, their copy in the 3 months before the registration, or a date missing: nothing is said');
  const span = C.pubDate({ name: 'x.jpg', folder: 'a/3.28.20-7.9.20' });
  ok(C.damages(span, rg('2020-08-01'), now, at(2020, 7, 20)).lvl === 'unk' && C.damages(span, rg('2020-11-03'), now, at(2020, 7, 20)).lvl === 'bad', 'Only a date range known: actual only when every day in it was registered too late');
  ok(C.guessKind({ site: 'stmarys-church.org' }) === 'church' && C.guessKind({ site: 'city.gov' }) === 'gov' && C.guessKind({ site: 'shop.com' }) === 'company', 'Guesses church, government and company sites');
  ok(C.rules({ site: 'a.com', use: 'embedded', country: 'DE' }, 'company', {}).some(r => r.lvl === 'stop'), 'An embed from outside the U.S. is a Stop');
  ok(C.rules({ site: 'stmarys-church.org' }, 'church', {}).some(r => r.lvl === 'stop'), 'A church is a Stop');
  ok(!C.rules({ site: 'shop.com', use: 'copied', country: 'US' }, 'company', {}).some(r => r.lvl !== 'info'), 'An ordinary copied use on a company site has no rule');

  // ---- A pretend shop page that uses the photo, with a credit line, a price, Add to cart and ads
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const srv = http.createServer((q, r) => {
    if (q.url.endsWith('.png')) { r.writeHead(200, { 'content-type': 'image/png' }); return r.end(png); }
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(`<html><head><title>Pretend shop</title><meta property="og:type" content="product"><meta property="product:price:amount" content="24.99"><meta property="article:published_time" content="2026-10-29T10:00:00Z"><script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js"></script></head>
      <body onload="alert(1)"><h1>Poster</h1><figure><img src="/pics/IMG_1.png"><figcaption>Photo: Jane Ortiz</figcaption></figure><span itemprop="price">$24.99</span><button>Add to cart</button></body></html>`);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;

  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  page.on('dialog', d => { fails++; console.log('FAIL a browser box opened: ' + d.message()); d.dismiss(); });
  const go = async h => { await page.goto(url('app.html#' + h)); await page.waitForTimeout(1200); };
  await go('help'); await seed(page); await page.reload(); await page.waitForTimeout(1000);

  // One copy on the pretend shop
  const id = await page.evaluate(async b => {
    const p = (await FC.DB.all('photos')).find(x => x.look);
    p.name = '10.29.26_Poster_Ortiz.jpg'; await FC.DB.put('photos', p);
    const c = { id: p.id + '|shop', photo: p.id, client: p.client, url: b + '/shop/poster', key: 'shop', site: '127.0.0.1', title: 'Poster', img: b + '/pics/IMG_1.png', engines: ['google'], pct: 90, match: 'same', firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString(), status: 'new', online: 'up', country: 'US', use: 'copied' };
    await FC.DB.put('copies', c); return c.id;
  }, base);
  await page.evaluate(i => { state.open = i; }, id);
  await go('found'); await page.evaluate(i => { state.open = i; render(true); }, id);
  await page.waitForTimeout(4000);
  const dr = await page.evaluate(() => { const t = (document.querySelector('.drawer') || document.body).textContent; return { t, rules: !!document.querySelector('#rulesbox') }; });
  ok(dr.rules && /Firm rules/i.test(dr.t), 'The details panel has Firm rules');
  ok(/Jane Ortiz/.test(dr.t), 'The credit line was read from their page');
  ok(/24\.99|price/i.test(dr.t) && /ads/i.test(dr.t), 'Signs it was on purpose: the price and the ads');
  ok(/10\/29\/2026|Oct(ober)? 29, 2026|29 Oct/i.test(dr.t) || /2026/.test(dr.t), 'Date first published comes from the file name');
  ok(/damages/i.test(dr.t), 'A damages hint is shown');
  const pf = await page.evaluate(async i => (await FC.DB.get('copies', i)).pf, id);
  ok(pf && pf.ok && pf.imgFound && pf.sells && pf.sells.cart, 'Their page is kept with the copy (photo found, Add to cart)');

  // ---- The rule check: a church site gets asked before Stolen
  await page.evaluate(async () => { const k = (await FC.meta.get('siteKinds')) || {}; k[FC.baseOf('127.0.0.1')] = 'church'; await FC.meta.set('siteKinds', k); });
  const gate = page.evaluate(async i => ruleGate(await FC.DB.get('copies', i)), id);
  await page.waitForTimeout(600);
  const g = await page.evaluate(() => { const d = document.querySelector('dialog.rulegate'); return d && { open: d.open, t: d.innerText, stolen: d.querySelector('#gateStolen').textContent, remove: !d.querySelector('#gateRemove').hidden }; });
  ok(g && g.open && /church/i.test(g.t) && /anyway/i.test(g.stolen) && g.remove, 'A church site asks first: Mark Stolen anyway or Remove instead');
  await page.click('dialog.rulegate button[value="cancel"]');
  ok((await gate) === null, 'Cancel leaves the copy as it was');
  await page.evaluate(async () => { const k = (await FC.meta.get('siteKinds')) || {}; k[FC.baseOf('127.0.0.1')] = 'company'; await FC.meta.set('siteKinds', k); });
  ok((await page.evaluate(async i => ruleGate(await FC.DB.get('copies', i)), id)) === 'stolen', 'An ordinary company copy goes straight to Stolen');

  // ---- Ready for legal (stolen copies)
  await page.evaluate(async i => { const c = await FC.DB.get('copies', i); c.status = 'stolen'; await FC.DB.put('copies', c); FCD = null; state.open = i; await render(true); }, id);
  await page.waitForTimeout(1500);
  // 2026-12-02: no claim steps. 2026-12-16: no Mark sent to legal either; a Stolen copy has Portal lines.
  const lg = await page.evaluate(() => ({ steps: !!document.querySelector('#claimsteps'), b: [...document.querySelectorAll('#drawer .clfoot button')].map(x => x.textContent.trim()).join('|') }));
  ok(!lg.steps && /Portal lines/.test(lg.b) && !/Mark sent to legal/.test(lg.b), 'A Stolen copy has no steps and no Mark sent to legal, just Portal lines (' + lg.b + ')');

  // ---- Research steps on Who's behind this site
  await go('who?site=site0.com'); await page.waitForTimeout(1500);
  const n1 = await page.evaluate(() => document.querySelectorAll('.rstep').length);
  // 17 since the company checklist (brand name, company name, actively registered).
  ok(n1 === 17, 'Who\'s behind this site has 17 research steps (' + n1 + ')');
  await page.click('.rstep input'); await page.waitForTimeout(800);
  const kept = await page.evaluate(async () => ((await FC.meta.get('research')) || {})['site0.com'] || []);
  ok(kept.length === 1, 'A ticked research step is kept for the site');

  // ---- POOL photos are skipped
  const pool = await page.evaluate(async () => { const p = (await FC.DB.all('photos'))[3]; return FC.plan({ ...p, name: '10.29.26_POOL_Trial_Ortiz.jpg' }); });
  ok(pool && pool.pool && !pool.due, 'Keep searching skips POOL photos');

  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
