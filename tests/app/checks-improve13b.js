// Improvement picks of 2026-12-22, part 2 (copies):
// 5. "Could not check": Google's exact matches whose page would not open wait in their own tab;
// 6. a page that turned the background reader away is opened once in a quiet tab (3 a day per site,
//    40 a day, closed and left alone when the site asks "are you a robot?");
// 7. the country of X accounts marked Stolen; 8. "You removed ... before" tags; 13. why removed (1-5).
// Made-up photos, accounts and sites only.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '80';
const fs = require('fs'), path = require('path');
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1536, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  const open = async h => { await page.goto(url('app.html#help')); await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForSelector('.ansbar, .kctl'); await page.waitForTimeout(700); };
  const text = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);

  // ---- 5: the list
  const pid = await page.evaluate(async () => {
    const p = (await FC.DB.all('photos')).find(x => x.thumb && x.client === 'Client A Media');
    const L = (site, cw, extra = {}) => ({ url: `https://${site}/story`, key: site + '/story', site, title: 'A story on ' + site, thumb: p.thumb, img: `https://${site}/a.jpg`, engines: ['google'], cw, ...extra });
    await PP_CANT.add(p, [L('blocked-news.test', 'blocked'), L('quiet-news.test', 'rest'), L('x.com', 'signin')], []);
    await PP_CANT.add(p, [L('blocked-news.test', 'noanswer'), L('later-found.test', 'nopics')], []);   // the same page twice = one line
    await PP_CANT.add(p, [], [{ key: 'later-found.test/story' }]);                                    // checked after all: leaves the list
    return p.id;
  });
  await open('found?filter=New');
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.ansbar button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  ok(/^Could not check\s*2$/.test(tabs.find(t => /^Could/.test(t)) || '') && tabs.findIndex(t => /^Set aside/.test(t)) === tabs.findIndex(t => /^Could/.test(t)) + 1, '"Could not check" sits behind More with its count, before Set aside: ' + tabs.join(' | '));
  await page.evaluate(() => document.querySelector('.ansbar [data-v="Could not check"]').click()); await page.waitForSelector('.cantrow');
  let rows = await page.evaluate(() => [...document.querySelectorAll('.cantrow')].map(r => r.textContent.replace(/\s+/g, ' ')));
  ok(rows.length === 2 && rows.some(r => /blocked-news\.test/.test(r) && /did not answer/.test(r)) && rows.every(r => /Google said exact/.test(r) && /It is a copy/.test(r) && /Not a copy/.test(r)), 'Each line says why it could not be checked, with two answers');
  ok(!/Nothing matches/.test(await page.evaluate(() => document.querySelector('.cbody').textContent)), 'No "Nothing matches" under the list');
  const press = async (site, act) => { await page.evaluate(([s, a]) => [...document.querySelectorAll('.cantrow')].find(r => r.textContent.includes(s)).querySelector(`[data-act="${a}"]`).click(), [site, act]); await page.waitForTimeout(900); };
  const undo = async () => { await page.evaluate(() => [...document.querySelectorAll('#toast button')].find(b => /Undo/.test(b.textContent)).click()); await page.waitForTimeout(900); };
  const now = () => page.evaluate(async id => { const c = await FC.DB.get('copies', id + '|blocked-news.test/story'); return { c: c && c.status, n: (await PP_CANT.list()).length, no: (await RS_REJECT.find('https://blocked-news.test/story', (await FC.DB.get('photos', id)).name, 'nomatch')) ? 1 : 0 }; }, pid);
  await press('blocked-news', 'cantyes');
  let s = await now(); ok(s.c === 'new' && s.n === 2, '"It is a copy" puts it in New for you to answer, and off this list: ' + JSON.stringify(s));
  await undo(); s = await now(); ok(!s.c && s.n === 3, 'Undo puts it back on the list: ' + JSON.stringify(s));
  await press('blocked-news', 'cantno'); s = await now(); ok(!s.c && s.n === 2 && s.no === 1, '"Not a copy" takes it off for good: ' + JSON.stringify(s));
  await undo(); s = await now(); ok(s.n === 3 && s.no === 0, 'Undo works there too: ' + JSON.stringify(s));
  const RV = X('revsearch.js');
  ok(/const cant = p\.links\.filter\(l => l\.gx && verdict\(l\) === 'cant'/.test(RV) && /PP_CANT\.add\(r\.photo, cant, links\)/.test(RV), 'Only Google exact matches that could not be compared are put on the list');

  // ---- 13: why removed
  await open('found?filter=New');
  const first = await page.evaluate(() => { const r = document.querySelector('.frow[data-act="openrow"]'); r.click(); return r.dataset.v; });
  await page.waitForSelector('.drawer'); await page.waitForTimeout(400);
  await page.keyboard.press('n'); await page.waitForTimeout(500);
  const why = await page.evaluate(() => [...document.querySelectorAll('#toast .twhy button')].map(b => b.textContent));
  ok(why.join('|') === '1They have a license|2Not our photo|3Embed or repost|4Too small a use|5Page is gone' && /skip it/.test(await text('#toast .twhy')), 'After Remove the note asks why, with five short reasons: ' + why.join(' | '));
  await page.keyboard.press('2'); await page.waitForTimeout(900);
  let c1 = await page.evaluate(id => FC.DB.get('copies', id), first);
  ok(c1.status === 'removed' && c1.rmWhy === 'notours', 'Key 2 saves "Not our photo" and changes nothing else: ' + c1.status + ', ' + c1.rmWhy);
  await page.waitForTimeout(1500);
  ok(await page.evaluate(async () => { const S = await PP_STATS.all(); return JSON.stringify(S).includes('rm.why.notours'); }), 'It is counted');
  await page.waitForTimeout(300);
  const second = await page.evaluate(() => state.open);
  await page.keyboard.press('2'); await page.waitForTimeout(300);
  ok((await page.evaluate(id => FC.DB.get('copies', id), second)).status === 'new', 'When nothing asks, the number keys do nothing');
  await open('found?filter=Removed');
  ok(/Your reasons ?Not our photo 1/.test(await text('#rmWhy')), 'The Removed tab counts your reasons: ' + await text('#rmWhy'));
  const back = await page.evaluate(async id => { await FC.answer([id], 'new'); return FC.DB.get('copies', id); }, first);
  ok(back.status === 'new' && !back.rmWhy, 'Put back: the reason goes with the old answer');

  // ---- 8: you removed this before
  const tag = await page.evaluate(async () => {
    const all = await FC.DB.all('copies'), t = all.find(c => c.status === 'new'), mk = (n, u, st, o = {}) => ({ ...t, id: 'tagtest' + n, photo: 'ph' + n, url: u, key: u.slice(8), pk: undefined, site: u.split('/')[2], status: st, acct: undefined, removedBy: undefined, ...o });
    const cs = [
      mk(1, 'https://one-page.test/a', 'removed'), mk(2, 'https://one-page.test/a', 'removed'), mk(3, 'https://one-page.test/a', 'new'),
      mk(4, 'https://auto.test/a', 'removed', { removedBy: 'weak' }), mk(5, 'https://auto.test/a', 'new'),
      ...[6, 7, 8].map(n => mk(n, 'https://often.test/p' + n, 'removed')), mk(9, 'https://often.test/p9', 'new'),
      ...[10, 11, 12].map(n => mk(n, 'https://mixed.test/p' + n, 'removed')), mk(13, 'https://mixed.test/p13', 'stolen'), mk(14, 'https://mixed.test/p14', 'new'),
    ];
    const was = FCD.copies; FCD.copies = cs;
    const out = [2, 4, 8, 13].map(i => rmBefore(cs[i])); FCD.copies = was; return out;
  });
  ok(tag[0] === 'You removed 2 other photos on this page', 'Same page: ' + tag[0]);
  ok(tag[1] === '', 'What PageProof put away by itself never counts');
  ok(tag[2] === 'You removed 3 of 3 copies on this site', 'Same site: ' + tag[2]);
  ok(tag[3] === '', 'No tag when one copy of that site is Stolen');

  // ---- 7: country of X accounts marked Stolen
  const xa = await page.evaluate(() => {
    const a = { plat: 'x.com', key: 'x.com/made_up_acct_1', handle: '@made_up_acct_1', url: 'https://x.com/made_up_acct_1' };
    const n = PP_SOCIAL.profilePages(a).map(p => p.url), y = PP_SOCIAL.profilePages(a, { xAbout: true }).map(p => p.url);
    const f = PP_SOCIAL.profileFacts(a, [{ kind: 'profile', title: 'Made Up (@made_up_acct_1) / X', text: 'Made Up @made_up_acct_1 Joined March 2015 100 Followers', links: [], buttons: [] },
      { kind: 'transparency', text: 'Trending in Japan\nAccount based in\nJapan\nAbout this account\nMade Up\n@made_up_acct_1\nDate joined\nMarch 2015\nAccount based in\nUnited States\nConnected via\nWeb', links: [], buttons: [] }]);
    const st = { acct: a, copies: [{ status: 'stolen' }] }, nw = { acct: a, copies: [{ status: 'new' }] }, wk = new Date(Date.now() - 2 * 864e5).toISOString();
    return { n, y, country: f.country, due: [xAboutDue(st, { ok: true }), xAboutDue(nw, { ok: true }), xAboutDue(st, { ok: true, xAboutTry: wk }), xAboutDue(st, { ok: true, xAboutAt: wk })] };
  });
  ok(!xa.n.some(u => /about$/.test(u)) && xa.y.includes('https://x.com/made_up_acct_1/about'), 'The "About this account" page is one extra page, only when asked for');
  ok(xa.country === 'United States', 'The country comes from that block only: ' + xa.country);
  ok(xa.due.join() === 'true,false,false,false', 'Read for Stolen accounts only, once, and tried again after a week at the earliest: ' + xa.due.join());

  // ---- 6: the quiet tab
  await open('keep?tab=settings');
  ok(/up to 40 a day/.test(await text('#keepQuiet')) && /are you a robot/.test(await text('#keepQuiet')), 'Keep searching Settings has the switch, and says what it does');
  await page.evaluate(() => document.querySelector('#keepQuiet input').click()); await page.waitForTimeout(500);
  ok(await page.evaluate(async () => (await FC.keep()).quietPages === false), 'It can be turned off');
  await page.evaluate(async () => { await FC.meta.set('cantList', []); await FC.setKeep({ quietPages: true, on: true, hours: 'all' }); });
  const made = await page.evaluate(async id => {
    // A made-up photo with details in it, and a page picture that is the same photo, smaller.
    const draw = (seed, w, h) => { const c = new OffscreenCanvas(600, 400), x = c.getContext('2d'); let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${r() * 360},70%,${30 + r() * 50}%)`; x.fillRect(r() * 600, r() * 400, 5 + r() * 60, 5 + r() * 60); } const d = new OffscreenCanvas(w, h); d.getContext('2d').drawImage(c, 0, 0, w, h); return d.convertToBlob({ type: 'image/jpeg', quality: .9 }); };
    const b64 = async b => { let t = ''; for (const v of new Uint8Array(await b.arrayBuffer())) t += String.fromCharCode(v); return btoa(t); };
    const p = await FC.DB.get('photos', id), parts = p.rel.split('/');
    let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Photos');
    for (const x of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(x, { create: true });
    const w = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable(); await w.write(await draw(7, 600, 400)); await w.close();
    return { same: await b64(await draw(7, 420, 280)), other: await b64(await draw(99, 420, 280)) };
  }, pid);
  const html = pic => `<!doctype html><title>A story</title><article><h1>A story</h1><p>${'Made-up words. '.repeat(20)}</p><img src="/${pic}.jpg" width="420" height="280"></article>`;
  const hits = {};
  await ctx.route(/^https:\/\/[a-z0-9-]+\.test\//, r => {
    const u = new URL(r.request().url()); hits[u.hostname] = (hits[u.hostname] || 0) + (r.request().resourceType() === 'document' ? 1 : 0);
    if (/\.jpg$/.test(u.pathname)) return r.fulfill({ contentType: 'image/jpeg', body: Buffer.from(u.pathname === '/same.jpg' ? made.same : made.other, 'base64') });
    if (u.hostname === 'robot-news.test') return r.fulfill({ status: 403, contentType: 'text/html', body: '<!doctype html><title>Just a moment...</title><p>Verify you are human by completing the action below.</p>' });
    r.fulfill({ contentType: 'text/html', body: html(u.hostname === 'other-news.test' ? 'other' : 'same') });
  });
  const run = await ctx.newPage();
  run.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await run.addInitScript(() => { globalThis.PP_CANT_GAP = 0; globalThis.PP_CANT_WAIT = 200; });
  await run.goto(url('runner.html')); await run.waitForTimeout(1500);
  const q = await run.evaluate(async id => {
    const p = await FC.DB.get('photos', id), L = (site, n = 1) => ({ url: `https://${site}/story${n}`, key: `${site}/story${n}`, site, title: 'A story', thumb: '', img: '', engines: ['google'], cw: 'blocked' });
    const only = async links => { await FC.meta.set('cantList', []); await PP_CANT.add(p, links); for (let i = 0; i < 40; i++) { const r = await PP_CANT.step(); if (r) return r; await new Promise(z => setTimeout(z, 100)); } return null; };
    // A tab that starts empty, so the test browser can answer for the made-up websites.
    PP_SOCIAL.openQuiet = async u => {
      if (!(await PP_PACE.turn(u))) { const e = new Error('paced'); e.paced = true; throw e; }
      const t = await chrome.tabs.create({ url: 'about:blank', active: false }); await new Promise(z => setTimeout(z, 500));
      await chrome.tabs.update(t.id, { url: u });
      for (let i = 0; i < 60; i++) { await new Promise(z => setTimeout(z, 100)); const x = await chrome.tabs.get(t.id); if (x.status === 'complete' && x.url === u) break; }
      return t;
    };
    const out = {};
    out.robot = await only([L('robot-news.test')]); out.robotList = (await PP_CANT.list()).map(x => x.why).join();
    out.again = await PP_CANT.next(await PP_CANT.dayState()); await FC.meta.set('cantList', []);
    await PP_CANT.add(p, [L('robot-news.test', 2)]); out.sameSite = await PP_CANT.next(await PP_CANT.dayState());
    out.rest = !!PP_PACE.resting('https://robot-news.test/');
    out.other = await only([L('other-news.test')]); out.otherList = (await PP_CANT.list()).length;
    out.same = await only([L('same-news.test')]); out.sameList = (await PP_CANT.list()).length;
    const c = await FC.DB.get('copies', id + '|same-news.test/story1'); out.copy = c && { status: c.status, match: c.match, onPage: c.onPage, pct: c.pct };
    const st = await PP_CANT.dayState(); out.day = [st.n, st.sites['same-news.test'], st.off['robot-news.test']];
    await chrome.storage.local.set({ ppQuietPages: { ...st, sites: { 'same-news.test': 3 } } }); await FC.meta.set('cantList', []); await PP_CANT.add(p, [L('same-news.test', 2)]);
    out.siteFull = await PP_CANT.step();
    await chrome.storage.local.set({ ppQuietPages: { ...st, n: 40, sites: {} } }); out.dayFull = await PP_CANT.step();
    await chrome.storage.local.set({ ppQuietPages: { ...st, n: 0, sites: {} } });
    await chrome.storage.local.set({ fcPause: Date.now() }); out.paused = await PP_CANT.step(); await chrome.storage.local.remove('fcPause');
    await FC.setKeep({ quietPages: false }); out.off = await PP_CANT.step();
    return out;
  }, pid);
  ok(q.robot && q.robot.state === 'robot' && q.robotList === 'robot' && hits['robot-news.test'] === 1, 'A robot check: the tab closes, nothing is tried again, and the list says so');
  ok(q.again === null && q.sameSite === null && q.rest, 'That website is left alone for the rest of the day');
  ok(q.other && q.other.state === 'none' && q.otherList === 0, 'A page with a different photo: off the list, no copy');
  ok(q.same && q.same.state === 'seen' && q.sameList === 0 && q.copy && q.copy.status === 'new' && q.copy.onPage === 'seen', 'A page with the photo: a new copy that waits for your answer ' + JSON.stringify(q.copy));
  ok(q.day.join() === '3,1,1' && !q.siteFull && !q.dayFull, '3 pages a day per website and 40 a day at most: ' + q.day.join());
  ok(!q.paused && !q.off, 'Nothing opens while you paused, or with the switch off');
  ok(!ctx.pages().some(p => /\.test\//.test(p.url())), 'Every quiet tab is closed again');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All improvement (copies) checks passed');
  process.exit(fails ? 1 : 0);
})();
