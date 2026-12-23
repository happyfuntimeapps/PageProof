// 2026-12-23 (Ben: "I only want 2"): the name Google pays a site's ad money to, from Google's public
// list of ad sellers. Made-up list, sites and names only; the real list (107 MB) is never downloaded here.
const { start } = require('./h.js');
process.env.NP = 4; process.env.NC = 6;
const { seed } = require('./seed.js');
const http = require('http');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const acct = (id, t, name, domain) => `{\n    "seller_id": "${id}",\n    ${name ? `"name": ${JSON.stringify(name)},\n    ` : '"is_confidential": 1,\n    '}${domain ? `"domain": "${domain}",\n    ` : ''}"seller_type": "${t}"\n  }`;
const HEAD = '{\n  "contact_email": "a@example.com",\n  "identifiers": [{\n    "name": "TAG-ID",\n    "value": "f08c47fec0942fa0"\n  }],\n  "sellers": [';
const N = { viral: 'pub-1111111111111111', person: 'pub-2222222222222222', hidden: 'pub-3333333333333333', agency: 'pub-4444444444444444', two: 'pub-5555555555555555', txt: 'pub-6666666666666666', resell: 'pub-7777777777777777', late: 'pub-8888888888888888' };
function listText(extra = 300) {
  const xs = [acct(N.viral, 'PUBLISHER', 'Example Viral Media LLC'), acct(N.person, 'PUBLISHER', 'Jordan "JJ" Sample | {Blog}'), acct(N.hidden, 'PUBLISHER'), acct(N.agency, 'INTERMEDIARY', 'Many Sites Ads Inc', 'manysites.example'), acct(N.two, 'PUBLISHER', 'Second Name Ltd'), acct(N.txt, 'PUBLISHER', 'Harbor Example Publishing', 'harbor.example'), acct(N.resell, 'PUBLISHER', 'Wrong Reseller LLC'), acct(N.late, 'PUBLISHER', 'Late Example Corp')];
  for (let i = 0; i < extra; i++) xs.push(acct('pub-9' + String(i).padStart(15, '0'), 'PUBLISHER', i % 3 ? '' : 'Filler ' + i));
  return HEAD + xs.join(', ') + ']\n}';
}
const ad = id => `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-${id}"></script>`;
const PAGES = {
  '/viral/': `<html><body><h1>Viral</h1>${ad(N.viral)}</body></html>`,
  '/viral/ads.txt': `# our ads\nGoogle.com, ${N.viral}, DIRECT, f08c47fec0942fa0\ngoogle.com, ${N.resell}, RESELLER, f08c47fec0942fa0\ngoogle.com, ${N.two}, DIRECT\nOWNERDOMAIN=viral-owner.example\n`,
  '/txt/': '<html><body><h1>No number on the page</h1></body></html>',
  '/txt/ads.txt': `google.com, ${N.txt}, DIRECT, f08c47fec0942fa0 # main\ngoogle.com, ${N.resell}, RESELLER, f08c47fec0942fa0\nother.example, 12, DIRECT\n`,
  '/named/': `<html><body>${ad(N.viral)}<footer>© 2026 Real Owner Example Inc. All Rights Reserved.</footer></body></html>`,
  '/named/ads.txt': '<html><body>This page does not exist</body></html>',
};
(async () => {
  const asked = [];
  const srv = http.createServer((q, r) => { const p = q.url.split('?')[0]; asked.push(p); const b = PAGES[p]; r.writeHead(b ? 200 : 404, { 'content-type': /\.txt$/.test(p) && !/^</.test(b || '') ? 'text/plain' : 'text/html' }); r.end(b || 'not found'); }).listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port;
  const { ctx, url } = await start();
  await ctx.route('https://rdap.org/**', r => r.fulfill({ status: 404, body: '' }));
  let answer = { status: 200, body: listText() }, listAsked = 0;
  await ctx.route('https://storage.googleapis.com/adx-rtb-dictionaries/**', r => { listAsked++; r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, ...answer }); });
  await ctx.addInitScript(() => { globalThis.PP_ADS_MIN = 50; });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);

  // The reader: pieces that end anywhere, odd letters in names, private accounts left out
  const r = await page.evaluate(({ t, N }) => {
    const sizes = [1, 7, 64, 1000, t.length], outs = sizes.map(z => { const R = PP_ADS.reader(); for (let i = 0; i < t.length; i += z) R.add(t.slice(i, i + z)); return R.done(); });
    const o = outs[0], cut = PP_ADS.reader(); cut.add(t.slice(0, t.length - 40));
    const every = o.text.split('\n').every(l => { const x = PP_ADS.find(o.text, l.split('\t')[0]); return x && x.n === l.split('\t')[2]; });
    return { same: outs.every(x => x.text === o.text && x.n === o.n && x.all === o.all && x.whole), n: o.n, all: o.all, every, p: PP_ADS.find(o.text, N.person), ag: PP_ADS.find(o.text, N.agency), no: [N.hidden, 'pub-0', 'pub-99999999999999999', ''].map(x => PP_ADS.find(o.text, x)), cut: cut.done().whole, empty: PP_ADS.find('', 'pub-1') };
  }, { t: listText(), N });
  ok(r.same && r.all === 308 && r.n === 107, 'the list reads the same whatever size its pieces come in: ' + r.n + ' names of ' + r.all);
  ok(r.every && r.no.every(x => x === null) && r.empty === null, 'every named account is found again, private and unknown numbers give nothing');
  ok(r.p.n === 'Jordan "JJ" Sample {Blog}' && r.p.t === 'P' && r.ag.t === 'I' && r.ag.d === 'manysites.example', 'quotes and brackets in a name are fine, an ad company is told apart: ' + JSON.stringify([r.p, r.ag]));
  ok(r.cut === false, 'a list that was cut off is noticed');
  const tx = await page.evaluate(t => PP_ADS.readTxt(t), PAGES['/viral/ads.txt']);
  ok(tx.ids.join() === [N.viral, N.two].join() && tx.owner === 'viral-owner.example', 'ads.txt: only the site\'s own (DIRECT) Google numbers count: ' + JSON.stringify(tx));

  // Before any list: nothing is said. Then sites already read get names without being read again.
  const a = await page.evaluate(async b => {
    globalThis.PP_LOOKUP_HOME = s => b + '/' + s.split('-')[0];
    const none = await PP_ADS.refresh();                        // no site with an ad number yet
    const v = await FC.lookup('viral-example.com', ''), t = await FC.lookup('txt-example.com', ''), n = await FC.lookup('named-example.com', '');
    return { none, v, t, n };
  }, base);
  ok(a.none.none && listAsked === 0, 'no download while no site has an ad number');
  ok(!a.v.ads && a.v.adTxt.ids.length === 2 && a.t.adTxt.ids.join() === N.txt && a.n.adTxt.ids.length === 0, 'reading a site also reads its ads.txt (a web page in its place counts as none)');
  ok(!a.t.ids.length && !a.v.ids.some(x => x.includes(N.two)), 'numbers from ads.txt never join the IDs that group sites');
  await page.evaluate(() => { state.who = null; }); await page.goto(url('app.html#who?site=viral-example.com')); await page.waitForTimeout(1800);
  ok(/Download the list now/.test(await page.evaluate(() => (document.getElementById('whoAds') || {}).innerText || '')), 'Find the company offers the download when there is no list yet');
  asked.length = 0;
  await page.click('#whoAds [data-act="adsnow"]'); await page.waitForTimeout(2500);
  const b = await page.evaluate(async () => { const f = async s => FC.facts(s); return { i: await PP_ADS.info(), v: await f('viral-example.com'), t: await f('txt-example.com'), n: await f('named-example.com'), k: await PP_ADS.counts() }; });
  ok(listAsked === 1 && asked.length === 0 && b.i.n === 107 && b.i.all === 308 && !b.i.err, 'one press downloads the list; no site is visited again');
  const co = await page.evaluate(async () => { const o = {}; for (const s of ['viral', 'txt', 'named']) o[s] = FC.siteCompany(await FC.facts(s + '-example.com')); return o; });
  ok(co.viral && co.viral.n === 'Example Viral Media LLC' && co.viral.ad, 'the number on the page counts before the other one in ads.txt: ' + JSON.stringify(co.viral));
  ok(co.txt && co.txt.n === 'Harbor Example Publishing' && co.txt.ad, 'a number only in ads.txt gives a name too');
  ok(co.named && co.named.n === 'Real Owner Example Inc.' && !co.named.ad, 'a company the site itself names always comes first');
  ok(![b.v, b.t].some(f => (f.names || []).some(n => /Viral Media|Harbor Example/.test(n)) || (f.clues || []).some(c => /Viral Media|Harbor Example/.test(c.value))), 'the name never joins the owner names or the evidence report\'s clues');
  ok(b.k.ids === 3 && b.k.names === 3 && b.k.only === 2, 'counts: ' + JSON.stringify(b.k));

  // Who does not get a name
  const w = await page.evaluate(async N => {
    const F = async (ids, txt) => { const f = { site: 'x-example.com', ids, adTxt: { ids: txt || [] } }; await PP_ADS.fill(f); const s = FC.siteAdName(f), c = FC.siteCompany(f); return [s && s.n, c && c.n]; };
    return { person: await F(['ca-' + N.person]), hidden: await F([N.hidden]), agency: await F([N.agency]), two: await F([N.viral, N.two]), same: await F(['ca-' + N.viral, N.viral]), agencyAndOwn: await F([N.agency, N.viral]), manual: FC.siteCompany({ site: 'x', ads: [{ n: 'Example Viral Media LLC', t: 'P', how: 'page' }] }, { entity: 'Mine LLC' }).n };
  }, N);
  ok(w.person[0] === 'Jordan "JJ" Sample {Blog}' && w.person[1] === null, 'a person\'s name is a lead but never "the company": ' + JSON.stringify(w.person));
  ok(!w.hidden[0] && !w.agency[0] && !w.two[0], 'a private account, an ad company and two different names give no single name');
  ok(w.same[0] === 'Example Viral Media LLC' && w.agencyAndOwn[0] === 'Example Viral Media LLC' && w.manual === 'Mine LLC', 'the same number twice is one name, an ad company next to it is ignored, your own answer wins');

  // The card, and its button
  const card = await page.evaluate(() => document.getElementById('whoAds').innerText);
  ok(/Example Viral Media LLC/.test(card) && /Second Name Ltd/.test(card) && /2 different names\. The one whose number is on its pages comes first/.test(card) && /Use as the company/.test(card) && /Check if it is active/.test(card) && !/Wrong Reseller/.test(card), 'Find the company lists who gets the ad money: ' + card.replace(/\s+/g, ' ').slice(0, 200));
  if (process.env.SHOT) { await page.setViewportSize({ width: 1440, height: 1000 }); await page.evaluate(() => document.getElementById('whoAds').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT + '-who.png' }); }
  await page.click('#whoAds [data-act="entuse"]'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => document.querySelector('#entCard [data-v="viral-example.com|entity"]').value === 'Example Viral Media LLC'), 'Use as the company fills the company card');

  // The tag on a copy's row, and the Archive URL line of the portal card
  const id = await page.evaluate(async () => {
    const all = (await FC.DB.all('copies')).filter(x => x.status === 'new'), xs = all.slice(0, 2);
    const sites = ['txt-example.com', 'person-example.com'];
    await FC.DB.put('sites', { site: 'person-example.com', at: new Date().toISOString(), names: [], ids: ['ca-pub-2222222222222222'], pages: [], clues: [], ents: [], ev: FC.ENT_V, ads: [{ id: 'pub-2222222222222222', how: 'page', t: 'P', n: 'Jordan Sample', d: '' }], adsOf: (await PP_ADS.info()).date });
    for (let i = 0; i < 2; i++) { const c = xs[i]; Object.assign(c, { match: 'same', pct: 92, site: sites[i], url: 'https://' + sites[i] + '/a', key: sites[i] + '/a', ia: { at: new Date().toISOString(), url: 'https://web.archive.org/web/2026/https://' + sites[i] + '/a' } }); await FC.DB.put('copies', c); }
    return xs[0].id;
  });
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(4500);
  const tags = await page.evaluate(() => [...document.querySelectorAll('.tag')].map(t => t.textContent.trim()).filter(t => /^Ads paid to/.test(t)));
  ok(tags.includes('Ads paid to: Harbor Example Publishing') && tags.includes('Ads paid to: Jordan Sample'), 'rows say "Ads paid to: …", not "Company: …": ' + tags.join(' / '));
  await page.click('.fltb'); await page.waitForTimeout(500);
  const qf = await page.$('.fwin .frw:has([data-v="co"])');
  ok(!!qf && /Company named\s*1/.test(await qf.innerText()), 'Company named counts the company, not the person');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-found.png' });
  const arch = await page.evaluate(async id => { const c = FCD.copies.find(x => x.id === id), p = FCD.photos.get(c.photo); return [(await ntPortalValues(c, p, null)).archive, (await ntPortalValues({ ...c, ia: null }, p, null)).archive]; }, id);
  ok(/^https:\/\/web\.archive\.org\/web\/2026/.test(arch[0]) && arch[1] === '', 'the portal card\'s Archive URL is the Internet Archive copy when there is one');

  // Settings and Stats
  await page.goto(url('app.html#hidden')); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => document.getElementById('sxLists').innerText);
  ok(/Google's list of ad sellers/.test(st) && /107 account names/.test(st) && /4 of your sites show Google ads, 4 got a name/.test(st), 'Settings › Site lists shows it with counts');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-set.png' });
  await page.goto(url('app.html#stats')); await page.waitForTimeout(2500);
  ok(await page.evaluate(() => /Names from Google ads/.test(document.body.innerText)), 'Stats has the card');
  if (process.env.SHOT) { await page.evaluate(() => document.getElementById('ssAds').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT + '-stats.png' }); }

  // Checks and balances: a bad download never replaces the good list, and says so
  const bad = async (ans, force = true) => { answer = ans; return page.evaluate(async f => ({ r: await PP_ADS.refresh(f), i: await PP_ADS.info(), lvl: ((await PP_SELF.schedules()).find(s => s.id === 'adlist') || {}).lvl }), force); };
  const fr = await bad(answer, false);
  ok(fr.r.fresh && fr.lvl !== 'bad' && fr.lvl !== 'warn', 'a list less than a week old is not downloaded again');
  const e1 = await bad({ status: 500, body: 'no' }), e2 = await bad({ status: 200, body: listText().slice(0, 5000) }), e3 = await bad({ status: 200, body: listText(3) });
  ok(/answered 500/.test(e1.r.err) && /half way/.test(e2.r.err) && /looked wrong/.test(e3.r.err) && e3.i.n === 107 && e3.i.fails === 3, 'a failed, cut off or far too small list is refused and the last good one kept: ' + [e1.r.err, e2.r.err, e3.r.err].join(' | '));
  ok(e1.lvl === 'warn' && e3.lvl === 'bad', 'Health turns yellow after one failure and red after three: ' + [e1.lvl, e2.lvl, e3.lvl].join(', '));
  ok(await page.evaluate(async N => { const f = { site: 'y', ids: [N.viral] }; await PP_ADS.fill(f); return f.ads[0].n; }, N) === 'Example Viral Media LLC', 'names still come from the good list');
  const back = await bad({ status: 200, body: listText() });
  ok(!back.r.err && !back.i.err && back.i.fails === 0 && back.lvl !== 'bad', 'the next good download clears the warning');

  // Keep searching: the ads.txt of a site read before this, one at a time
  const old = await page.evaluate(async b => {
    globalThis.PP_LOOKUP_HOME = s => b + '/' + s.split('-')[0];
    const f = await FC.facts('txt-example.com'); delete f.adTxt; f.ads = []; f.names = ['Kept']; await FC.DB.put('sites', f);
    const g = await FC.readAdsTxt('txt-example.com');
    globalThis.PP_LOOKUP_HOME = () => 'http://127.0.0.1:1';
    const f2 = await FC.facts('named-example.com'); delete f2.adTxt; await FC.DB.put('sites', f2);
    const h = await FC.readAdsTxt('named-example.com');
    return { g, h };
  }, base);
  ok(old.g.ads[0].n === 'Harbor Example Publishing' && old.g.names.join() === 'Kept' && old.g.pages.length, 'an older site only gets its ads.txt read, the rest stays');
  ok(old.h.adTxt.fail && old.h.ads[0].n === 'Example Viral Media LLC', 'a file that can\'t be read is noted, so it is not asked again and again');

  // The Keep searching tab does both by itself: the weekly list, and an older site's ads.txt
  await page.evaluate(async () => { const f = await FC.facts('txt-example.com'); delete f.adTxt; f.ads = []; delete f.adsOf; await FC.DB.put('sites', f); await PP_ADS.setInfo({ date: '', tried: 0, ended: 0 }); });
  const run = await ctx.newPage(); await run.addInitScript(() => { window.close = () => {}; }); await run.goto(url('runner.html')); await run.waitForTimeout(1500);
  const n0 = listAsked;
  const auto = await run.evaluate(async b => {
    globalThis.PP_LOOKUP_HOME = s => b + '/' + s.split('-')[0];
    const m = { ...((await FC.meta.get('chores')) || {}), full: Date.now(), quick: Date.now(), watch: Date.now(), weak: Date.now(), owner: Date.now(), cc: Date.now(), ads: 0, adtxt: 0 };
    await FC.meta.set('chores', m); FC.quietOK = async () => ({ ok: false, why: 'paused' }); await chores(); await new Promise(r => setTimeout(r, 800));
    const paused = (await PP_ADS.info()).date;
    FC.quietOK = async () => ({ ok: true }); await chores(); const robot = (await PP_ADS.info()).tried;      // the automatic checks never download the real list
    globalThis.PP_ADS_TEST = true; await chores(); await new Promise(r => setTimeout(r, 2500));
    const f = await FC.facts('txt-example.com');
    return { paused, robot, i: await PP_ADS.info(), txt: (f.adTxt || {}).ids, ch: await FC.meta.get('chores') };
  }, base);
  ok(!auto.paused && !auto.robot, 'nothing is downloaded while Keep searching is paused');
  ok(listAsked === n0 + 1 && auto.i.date && auto.i.n === 107 && auto.txt && auto.txt.join() === N.txt && auto.ch.ads && auto.ch.adtxt, 'the Keep searching tab downloads the list and reads an older site\'s ads.txt by itself');

  await ctx.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
