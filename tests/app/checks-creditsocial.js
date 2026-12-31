// Credit search: Websites and Social media apart, Hide and Approve on the account, who posted it, reposts,
// and taking back a whole network that was approved by mistake (Ben, 2026-12-31).
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start(), page = await ctx.newPage(); await page.setViewportSize({ width: 1700, height: 950 });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  const id = await page.evaluate(async () => {
    const n = Date.now(), D = 864e5, V = chrome.runtime.getManifest().version; await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V });
    const c = await PP_VIDEO.add('Skyline Storm'); await PP_VIDEO.edit(c.id, q => { q.acc.x = [{ h: 'skystorm', url: 'https://x.com/skystorm' }]; q.acc.yt = [{ h: 'SkylineTV', url: 'https://www.youtube.com/@SkylineTV', cid: 'UCaaaaaaaaaaaaaaaaaaaaaa' }]; });
    const items = {}, put = (u, title, o) => { const k = PP_VIDEO.linkKey(u); items[k] = { k, url: u, site: PP_VIDEO.hostOf(u), title, kind: 'maybe', tk: 'social', at: n, pub: n - D, st: 'new', src: ['google:pics:0'], ...o }; return k; };
    put('https://a-news.example/one', 'Storm tears the roof off a school', { kind: 'credit', tk: 'credit' }); put('https://b-news.example/two', 'The harbor after the storm', { kind: 'credit', tk: 'credit' });
    put('https://x.com/robcaster/status/1990000000000000001', 'Rob Caster on X: "What a night, video @skystorm" / X');
    put('https://x.com/robcaster/status/1990000000000000002', 'Rob Caster on X: "Look at this"');
    put('https://x.com/haber/status/1990000000000000003', 'Haber Aero on X: "wow"');
    put('https://x.com/search?q=storm', 'storm - Search / X');
    put('https://www.youtube.com/SkylineTVOld', 'SKYLINE TV - YouTube');
    put('https://www.facebook.com/reel/123456789', 'The crew relayed a warning today');
    put('https://www.facebook.com/stormclips/videos/5', 'Storm clips', { st: 'licensed', ansAt: n - 5000 }); put('https://www.youtube.com/watch?v=abcdefghijk', 'Night storm', { st: 'licensed', ansAt: n - 9000 }); put('https://www.youtube.com/watch?v=abcdefghijl', 'Night storm 2', { st: 'licensed', ansAt: n - 8999 });
    put('https://www.instagram.com/p/One/', 'Marked by hand', { st: 'licensed', ansAt: n - 90000 });
    // 500 ms apart by hand, and two together from "Answer both": never a whole network
    for (const [i, t] of [[1, 5000], [2, 4500], [3, 3000], [4, 3000]]) put('https://www.tiktok.com/@own' + i + '/video/' + i, 'By hand ' + i, { st: 'licensed', ansAt: n - t });
    put('https://www.youtube.com/watch?v=abcdefghiHH', 'By hand on YouTube', { st: 'licensed', ansAt: n - 60000 });
    await PP_VIDEO.edit(c.id, q => { q.ok = ['youtube.com']; });      // typed into the client card before this version
    await FC.meta.set('vidRes:' + c.id, { items, seen: {}, runs: [] });
    // facebook.com approved for every client by mistake; one copy in All copies went with it
    await FC.DB.put('clients', { name: 'Harbor Photo', photos: 3, licensed: ['tiktok.com', 'agency.example'] });
    await FC.DB.put('copies', { id: 'c1', url: 'https://www.facebook.com/other/posts/9', site: 'facebook.com', photo: 'p1', client: 'Harbor Photo', status: 'licensed', auto: 'Approved site for every client', answered: new Date().toISOString(), use: 'social' });
    await FC.DB.put('copies', { id: 'c2', url: 'https://agency.example/9', site: 'agency.example', photo: 'p1', client: 'Harbor Photo', status: 'licensed', auto: 'Approved site for this client', answered: new Date().toISOString(), use: 'page' });
    await RS_LISTS.load(); RS_LISTS.allowed.push('facebook.com', 'partner.example'); await RS_LISTS.save();
    return c.id;
  });
  const st = () => page.evaluate(async id => Object.values((await PP_VIDEO.results(id)).items).filter(x => x.st === 'licensed').map(x => x.site[0] + (x.url.match(/.$/) || [''])[0]).sort().join(), id);
  const list = () => page.evaluate(() => [...document.querySelectorAll('#csList .cs-li')].map(e => e.innerText.replace(/\s+/g, ' ')));
  await page.evaluate(() => { location.hash = '#credit'; }); await page.waitForSelector('#csDetail');
  const tabs = () => page.evaluate(() => [...document.querySelectorAll('#csSoc button')].map(b => b.innerText.replace(/\s+/g, ' ')).join('|'));
  ok(await tabs() === 'Websites 2|Social media 5' && (await list()).length === 2, 'websites and social media stand apart, search pages are not counted: ' + await tabs());

  // ---- a whole network approved by mistake
  let t = await page.innerText('#csWhole'); ok(/facebook\.com/.test(t) && /youtube\.com/.test(t) && /1 copy in All copies and 2 pages/.test(t), 'the mistake is shown, with how much it marked: ' + t.replace(/\s+/g, ' '));
  await page.click('[data-act="cswhole"]'); await page.waitForFunction(() => !document.getElementById('csWhole'));
  let u = await page.evaluate(async () => [(await FC.DB.get('copies', 'c1')).status, (await FC.DB.get('copies', 'c2')).status, RS_LISTS.allowed.join('+'), (await FC.DB.get('clients', 'Harbor Photo')).licensed.join('+')].join());
  ok(u === 'new,licensed,partner.example,agency.example' && await st() === 'f5,i/,t1,t2,t3,t4,yH', 'only what the network approval marked goes back; quick answers by hand, group answers and real approvals stay: ' + u + ' ' + await st());
  await page.click('#toast button'); await page.waitForSelector('#csWhole'); ok(await st() === 'f5,i/,t1,t2,t3,t4,yH,yk,yl', 'Undo works'); await page.click('[data-act="cswhole"]'); await page.waitForFunction(() => !document.getElementById('csWhole'));
  u = await page.evaluate(async () => { await RS_LISTS.add('allowed', 'x.com'); const r = [RS_LISTS.allowed.includes('x.com'), await FC.approveSite('x.com', '')]; await RS_LISTS.add('allowed', 'x.com/someone'); r.push(RS_LISTS.isAllowed('x.com', 'https://x.com/someone/status/1'), RS_LISTS.isAllowed('x.com', 'https://x.com/other/status/1')); await RS_LISTS.remove('allowed', 'x.com/someone'); return r.join(); });
  ok(u === 'false,,true,false', 'a whole network can not be approved any more, an account can: ' + u);

  u = await page.evaluate(async id => { VS.cl = id; const i = document.createElement('input'); i.dataset.vsadd = 'ok'; i.value = 'facebook.com'; document.body.prepend(i); await ACTS.vsput('ok'); i.remove(); return JSON.stringify((await PP_VIDEO.client(id)).ok); }, id);
  ok(u === '[]' && await st() === 'f5,i/,t1,t2,t3,t4,yH', 'the client card does not take a whole network either: ' + u);

  // ---- who posted it
  await page.click('#csSoc [data-v="social"]'); await page.waitForTimeout(500); let l = await list();
  ok(l.some(x => /Rob Caster @robcaster on X, names your client/.test(x)) && l.some(x => /Haber Aero @haber on X/.test(x)), 'each post leads with who posted it: ' + l.filter(x => / on X/.test(x)).length);
  await page.evaluate(() => { PP_SOCIAL.xWho = async u => /3$/.test(u) ? { state: 'ok', acct: { ...PP_SOCIAL.fromUrl('https://x.com/haber'), name: 'Haber Aero' }, orig: PP_SOCIAL.fromUrl('https://x.com/skystorm'), origPost: 'https://x.com/skystorm/status/1', cap: 'wow' } : { state: 'ok', acct: { ...PP_SOCIAL.fromUrl('https://x.com/robcaster'), name: 'Rob Caster' }, cap: '' };
  });
  u = await page.evaluate(async id => { const it = Object.values((await PP_VIDEO.results(id)).items); for (const x of it.filter(x => /status/.test(x.url))) await PP_VIDEO.lookAcct(id, x.k);
    const yt = it.find(x => /SkylineTVOld/.test(x.url)); await PP_VIDEO.saveAcct(id, yt.k, { ...PP_SOCIAL.fromUrl('https://www.youtube.com/@SkylineTVOld'), cid: 'UCaaaaaaaaaaaaaaaaaaaaaa' });
    const r = await PP_VIDEO.results(id), S = await PP_VIDEO.sift(await PP_VIDEO.client(id), r.items); await render(true); return ['haber', 'search', 'SkylineTVOld', 'robcaster'].map(w => (S.get(it.find(x => x.url.includes(w)).k) || {}).out || '-').join(); }, id);
  ok(u === 'repost,list,own,-', 'a repost, a search page and the client\'s own channel are left out by themselves, and can be shown: ' + u);
  await page.click('[data-rest="out"] button'); await page.waitForTimeout(400); l = await list(); ok(l.some(x => /repost of @skystorm/.test(x)) && l.some(x => /search page/.test(x)), 'Show lists them with the reason');
  await page.click('.cs-li:has-text("Search / X")'); await page.waitForTimeout(400); ok(/no one account/.test(await page.innerText('#csBy')) && !await page.$('.cs-bar [data-act="cshide"]'), 'a search page has no Hide or Approve');

  // ---- the account buttons
  await page.click('.cs-li:has-text("Look at this")'); await page.waitForTimeout(400);
  t = await page.innerText('.cs-bar'); ok(/Hide @robcaster/.test(t) && /Approve @robcaster/.test(t) && /Posted by Rob Caster @robcaster/.test(await page.innerText('#csBy')), 'the buttons name the account');
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-1.png' }); await page.setViewportSize({ width: 420, height: 900 }); await page.waitForTimeout(300); await page.screenshot({ path: process.env.SHOT + '-2.png' }); await page.setViewportSize({ width: 1700, height: 950 }); }
  await page.click('.cs-bar [data-act="cshide"]'); await page.waitForTimeout(700);
  u = await page.evaluate(() => [RS_LISTS.hidden.join(), document.querySelectorAll('#csList > .cs-li').length].join()); l = await tabs(); ok(/x\.com\/robcaster/.test(u) && /Social media 3/.test(l), 'Hide hides that account only, both its posts leave: ' + u + ' ' + l);
  await page.click('#toast button'); await page.waitForTimeout(600); ok(await tabs() === 'Websites 2|Social media 5', 'Undo brings them back ' + await tabs());
  await page.click('.cs-li:has-text("Look at this")'); await page.waitForTimeout(300); await page.click('.cs-bar [data-act="csok"]'); await page.click('#rowMenu [data-v^="one|"]'); await page.waitForTimeout(700);
  u = await page.evaluate(async id => { const c = await PP_VIDEO.client(id); return [c.okAcc.map(a => a.key).join(), RS_LISTS.allowed.join(), Object.values((await PP_VIDEO.results(id)).items).filter(x => /robcaster/.test(x.url) && x.st === 'licensed').length, !!(await FC.DB.get('clients', c.name))].join(); }, id);
  ok(u === 'x.com/robcaster,partner.example,2,false', 'Approve for one client keeps the account on the client card only: ' + u);

  // ---- no account in the link: put in by hand
  await page.click('.cs-li:has-text("crew relayed")'); await page.waitForTimeout(400); ok(/Find the account/.test(await page.innerText('.cs-bar')) && !/Approve/.test(await page.innerText('.cs-bar')), 'without an account there is a way to find it, and no whole network to approve');
  await page.click('.cs-bar [data-act="csacset"]'); await page.fill('#csAcIn', 'https://x.com/wrong'); await page.press('#csAcIn', 'Enter'); await page.waitForTimeout(300); ok(!!await page.$('#csAcIn'), 'an account of another network is not taken');
  await page.fill('#csAcIn', 'stormclips'); await page.press('#csAcIn', 'Enter'); await page.waitForTimeout(700); ok(/Hide stormclips/.test(await page.innerText('.cs-bar')) && /Posted by stormclips/.test(await page.innerText('#csBy')), 'put in by hand, the buttons work on it');
  await page.setViewportSize({ width: 420, height: 900 }); await page.waitForTimeout(300); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nothing runs off a narrow window');
  ok(!errs.length, 'no errors ' + errs.join(' | '));
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
