// Bug and speed check (2026-12-01): bugs found in the big bug, code and speed check.
//  1. A Google Drive question that is never answered no longer freezes PageProof: reading the
//     folders finishes (the stuck folder is noted as "Drive did not answer"), a photo that won't
//     open is let go with a soft "tried again later", and a folder that won't open is let go too.
//  2. The Weekly summary counts an evidence report made on Sunday evening (US time, already Monday
//     in UTC) in its own week, and a week starts on the local Monday.
//  3. The pop-up's "To capture" counts the same copies as Home's waiting-for-a-capture warning
//     (a Stolen copy whose page has a pack saved from another capture is left out), and the
//     pop-up's numbers are kept until something changes, so it opens at once.
//  4. Searches finishing at the same moment in several pages all count in the day's and the
//     week's tallies (two saves at once used to lose one).
//  6. Third speed round: remembered hidden-site, page and site answers match, and redraws use short picture addresses.
//  7. Fourth speed round: the library's looks are kept for every search page, and saved items are read by name.
//  8. Fifth speed round: kept address answers give the same spam, home-page and use answers.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start({ timezoneId: 'America/New_York' });
  await ctx.addInitScript(() => { globalThis.PP_DRIVE_MS = 1500; });
  const page = await ctx.newPage();
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);

  // 1. Drive questions that never get an answer.
  const r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const ph = await root.getDirectoryHandle('Photos');
    const cl = await ph.getDirectoryHandle('Client A Media');
    const reg = await cl.getDirectoryHandle('Registered images');
    const y = await reg.getDirectoryHandle('2024', { create: true });
    await y.getDirectoryHandle('Stuck shoot', { create: true });
    const ok1 = await y.getDirectoryHandle('Fine shoot', { create: true });
    const fh = await ok1.getFileHandle('IMG_fine.jpg', { create: true });
    const c = new OffscreenCanvas(64, 48); c.getContext('2d').fillRect(0, 0, 30, 30);
    const w = await fh.createWritable(); await w.write(await c.convertToBlob({ type: 'image/jpeg' })); await w.close();
    await FC.setPicked(['Client A Media']);
    const proto = Object.getPrototypeOf(y), orig = proto.entries, origDir = proto.getDirectoryHandle;
    const never = new Promise(() => {});
    proto.entries = function () { if (this.name === 'Stuck shoot') return { [Symbol.asyncIterator]() { return { next: () => never }; } }; return orig.call(this); };
    const t0 = Date.now();
    const res = await FC.scan({ full: true });
    const scanMs = Date.now() - t0;
    proto.entries = orig;
    const un = await FC.unreadFolders();
    const photos = await FC.DB.prefix('photos', 'd:Client A Media/');
    const fine = photos.find(p => p.name === 'IMG_fine.jpg');
    // A photo whose folder never opens.
    proto.getDirectoryHandle = function (n, o) { if (n === 'Fine shoot') return never; return origDir.call(this, n, o); };
    const t1 = Date.now();
    const pic = fine ? await FC.readPhoto(fine) : { error: 'no photo' };
    const readMs = Date.now() - t1;
    // The folder tree in setup (one folder that never opens).
    const t2 = Date.now();
    let sub = null; try { await FC.subfolders('Client A Media/Registered images/2024/Fine shoot/x'); } catch (e) { sub = e.name; }
    const subMs = Date.now() - t2;
    proto.getDirectoryHandle = origDir;
    const again = fine ? await FC.readPhoto(fine) : { error: 'no photo' };
    return { res, scanMs, un, found: !!fine, pic, readMs, sub, subMs, again: !again.error };
  });
  ok(r.res && !r.res.busy && r.scanMs < 20000 && r.found, 'Reading the folders finishes when Drive never answers for one folder, and the other folders\' photos are read (' + r.scanMs + ' ms, ' + JSON.stringify(r.res) + ')');
  ok(r.un.some(u => /Stuck shoot$/.test(u.rel) && u.why === 'other'), 'The folder Drive did not answer for is noted (' + JSON.stringify(r.un) + ')');
  ok(r.pic && r.pic.soft && /could not be reached/.test(r.pic.error) && r.readMs < 10000, 'A photo Drive never hands over is let go and tried again later (' + r.readMs + ' ms, ' + JSON.stringify(r.pic) + ')');
  ok(r.sub === 'TimeoutError' && r.subMs < 10000, 'A folder that never opens is let go too (' + r.sub + ', ' + r.subMs + ' ms)');
  ok(r.again, 'Once Drive answers again the same photo opens');
  const busy = await page.evaluate(async () => (await FC.scan({ full: false })).busy || false);
  ok(!busy, 'A new read of the folders can start afterwards (not stuck "busy")');

  // 2. The Weekly summary and the week's Monday.
  const wk = await page.evaluate(async () => {
    const mon = FC.weekKey(new Date(2026, 10, 30, 12)), sunEve = FC.weekKey(new Date(2026, 11, 6, 22, 30)), nextMon = FC.weekKey(new Date(2026, 11, 7, 0, 30));
    // A report made on Sunday Dec 6 at 9:30 PM New York time = Monday Dec 7 02:30 UTC.
    const at = new Date(2026, 11, 6, 21, 30).toISOString();
    const before = (await chrome.storage.local.get('fcReports')).fcReports || [];
    await chrome.storage.local.set({ fcReports: [...before, { url: 'https://example-news.com/a', site: 'example-news.com', client: 'Client A Media', photo: 'IMG.jpg', caseNo: 'C-1', at }] });
    const D = await wkAll('2026-11-30'), N = await wkAll('2026-12-07');
    return { mon, sunEve, nextMon, at, inWeek: D.reps.length, nextWeek: N.reps.length };
  });
  ok(wk.mon === '2026-11-30' && wk.sunEve === '2026-11-30' && wk.nextMon === '2026-12-07', 'A week starts on the local Monday (' + [wk.mon, wk.sunEve, wk.nextMon].join(', ') + ')');
  ok(wk.inWeek === 1 && wk.nextWeek === 0, 'A report made on Sunday evening (' + wk.at + ' in UTC) counts in its own week, not the next (' + wk.inWeek + ' / ' + wk.nextWeek + ')');

  // 3. The pop-up's To capture number.
  const cap = await page.evaluate(async () => {
    const all = await FC.allCopies();
    const stolen = all.filter(c => c.status === 'stolen' && !c.packAt);
    // One Stolen copy has its page's pack saved from another capture (a capture of the same page).
    const log = (await chrome.storage.local.get('log')).log || [];
    log.push({ id: 'cap-x', time: new Date().toISOString(), url: stolen[1].url, title: 'x', saves: [{ at: new Date().toISOString(), file: 'x.zip' }] });
    await chrome.storage.local.set({ log });
    FC.touch('copies');
    await new Promise(r => setTimeout(r, 300));
    const home = (await needsCapture()).up.length;
    const pop = await FC.popNums();
    return { raw: stolen.length, home, pop: pop.nStolen };
  });
  ok(cap.pop === cap.home && cap.pop < cap.raw, 'To capture matches Home\'s waiting-for-a-capture count (' + cap.pop + ' = ' + cap.home + ', of ' + cap.raw + ' Stolen copies with no pack)');
  const pop = await ctx.newPage();
  const errs = []; pop.on('pageerror', e => errs.push(String(e)));
  await pop.goto(url('popup.html')); await pop.waitForSelector('#nums');
  const t0 = Date.now();
  await pop.reload(); await pop.waitForSelector('#nums');
  const ms = Date.now() - t0;
  const rows = await pop.evaluate(() => [...document.querySelectorAll('#nums .nrow')].map(b => b.dataset.go + '=' + b.querySelector('b').textContent));
  ok(rows[1] === 'library?filter=Waiting%20for%20a%20capture=' + cap.pop.toLocaleString('en-US') && !errs.length, 'The pop-up shows that number (' + rows.join(', ') + ')' + errs.join(' '));
  const kept = await pop.evaluate(async () => !!(await chrome.storage.local.get('ppPopNums')).ppPopNums);
  ok(kept && ms < 3000, 'The pop-up\'s numbers are kept, so the next pop-up opens straight away (' + ms + ' ms)');
  // A change (a copy answered) makes them fresh again.
  const n2 = await page.evaluate(async () => { const c = (await FC.allCopies()).find(x => x.status === 'new'); const before = (await FC.popNums()).nNew; await FC.answer([c.id], 'removed'); await new Promise(r => setTimeout(r, 300)); return [before, (await FC.popNums()).nNew]; });
  ok(n2[1] === n2[0] - 1, 'After an answer the new-copies number is worked out again (' + n2.join(' → ') + ')');
  // 5. Second round (speed): the kept date formats and site answers give the same results.
  const sd = await page.evaluate(() => { const now = new Date(), y = new Date(Date.now() - 864e5), old = new Date(2019, 2, 5); return [shortDate(now.toISOString()), shortDate(y.toISOString()), shortDate(old.toISOString()), shortDate(''), PP_SOCIAL.listed('m.facebook.com'), PP_SOCIAL.listed('m.facebook.com'), PP_SOCIAL.listed('example.com')]; });
  ok(sd[0] === 'Today' && sd[1] === 'Yesterday' && /2019/.test(sd[2]) && sd[3] === '' && sd[4] === 'facebook.com' && sd[5] === 'facebook.com' && sd[6] === '', 'Dates and site names read the same with the faster code (' + sd.join(' | ') + ')');
  const sm = await page.evaluate(async () => { const all = await FC.allCopies(); const a = FC.spamMarks(all), b = FC.spamMarks(all), c = FC.spamMarks(all.slice()); return [a === b, a.size === c.size]; });
  ok(sm[0] && sm[1], 'The spam blog check is worked out once per list and gives the same answer');
  // 6. Third round (speed): remembered answers give the same results, and a redraw uses short picture addresses.
  const r3 = await page.evaluate(async () => {
    const all = await FC.allCopies(), c = all.find(x => x.status === 'new');
    const list = ['example-hide.com'];
    const fake = { ...c, site: 'news.example-hide.com', url: 'https://news.example-hide.com/a', status: 'new' };
    const h1 = FC.hiddenCopy(fake, list), h2 = FC.hiddenCopy(fake, list);
    const oth = { ...fake, site: 'other.com', url: 'https://other.com/x' }, h0 = FC.hiddenCopy(oth, list);
    list.push('other.com'); const h3 = !h0 && FC.hiddenCopy(oth, list);
    const h4 = FC.hiddenCopy({ ...fake, status: 'stolen' }, list);
    const forum = FC.hiddenCopy({ ...fake, site: 'old.reddit.com', url: 'https://old.reddit.com/r/x' }, []);
    const pk = [FC.pageKey('https://m.Example.com/a/?utm_source=x'), FC.pageKey('https://m.Example.com/a/?utm_source=x'), FC.pageKey('https://example.com/a')];
    const base = [FC.baseOf('news.bbc.co.uk'), FC.baseOf('news.bbc.co.uk'), FC.baseOf('a.b.example.com')];
    // A picture: the first redraw uses its full text, later ones a short blob: address.
    const c1 = new OffscreenCanvas(8, 8); c1.getContext('2d').fillRect(0, 0, 4, 4);
    const fr = new FileReader(), b = await c1.convertToBlob({ type: 'image/png' });
    const data = await new Promise(r => { fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
    await FC.pics.putMany([['pic-r3', data]]); await FC.pics.getMany(['pic-r3']);
    await new Promise(r => setTimeout(r, 300));
    const s1 = FC.pics.seen('pic-r3'), got = (await FC.pics.get('pic-r3'));
    return { h: [h1, h2, h3, h4, forum], pk, base, short: /^blob:/.test(s1), full: got === data };
  });
  ok(r3.h.join() === 'true,true,true,false,true', 'The hidden-site check gives the same answers when remembered, and sees a site added to the list (' + r3.h.join() + ')');
  ok(r3.pk[0] === r3.pk[1] && r3.pk[0] === r3.pk[2] && r3.base.join() === 'bbc.co.uk,bbc.co.uk,example.com', 'Page and site names read the same when remembered (' + r3.pk[0] + ', ' + r3.base.join() + ')');
  ok(r3.short && r3.full, 'A redraw uses a short picture address, and the picture itself is unchanged');
  // 7. Fourth round (speed): the library's looks are kept for every page, and saved items are read by name.
  const r4 = await page.evaluate(async () => {
    const ps = (await FC.DB.all('photos')).slice(0, 3);
    ps.forEach((p, i) => { p.look = ['a5a5a5a5f0f0f0f0', '3c3c3c3c0ff00ff0', '123456789abcdef0'][i]; p.lookV = 9; });
    await FC.DB.putMany('photos', ps);
    await FC.meta.set('libLooks', { have: 3, at: Date.now() });
    const a = await FC.libMatch('a5a5a5a5f0f0f0f0', 'nobody');
    const kept = await FC.meta.get('libLookList');
    await chrome.storage.local.set({ 'rsTabL:991': 'job-x', 'rsTabL:992': 'job-y' });
    const like = await FC.storedLike('rsTabL:');
    await chrome.storage.local.remove(['rsTabL:991', 'rsTabL:992']);
    return { hit: a && a.photo === ps[0].id, kept: !!(kept && kept.a instanceof Uint32Array && kept.ids.length >= 1 && kept.have === 3), like: Object.keys(like).sort().join(',') };
  });
  ok(r4.hit && r4.kept, 'The library\'s looks are found and kept for every search page (' + JSON.stringify(r4) + ')');
  ok(r4.like === 'rsTabL:991,rsTabL:992', 'Saved items are read by the start of their name (' + r4.like + ')');
  // 8. Fifth round (speed): kept address answers give the same spam, home-page and use answers.
  const r5 = await page.evaluate(async () => {
    const mk = (id, site, url, img) => ({ id, site, url, img, status: 'new' });
    const list = [mk('s1', 'xk7qz.example.click', 'https://xk7qz.example.click/', ''), mk('s2', 'news.example.com', 'https://news.example.com/red+wedding+dress+nude', ''), mk('s3', 'good.com', 'https://good.com/a/story', 'https://cdn.good.com/p.jpg')];
    const a = FC.spamMarks(list), b = FC.spamMarks(list.slice());
    return { a: [...a.keys()].sort().join(','), b: [...b.keys()].sort().join(','), use: [FC.useOf(list[2]), FC.useOf(list[2])].join(',') };
  });
  ok(r5.a === r5.b && r5.use === 'copied,copied', 'Spam and use answers read the same with kept addresses (' + JSON.stringify(r5) + ')');
  // 4. Tallies from several pages at once.
  const p2 = await ctx.newPage(); await p2.goto(url('app.html#help')); await p2.waitForTimeout(800);
  const k = 'week:' + await page.evaluate(() => FC.weekKey());
  const w0 = await page.evaluate(async k => { const w = await FC.meta.get(k); const d = (await chrome.storage.local.get('fcDays')).fcDays || {}; const dk = Object.keys(d).sort().pop(); return { s: (w && w.searched) || 0, f: (dk && d[dk].full) || 0 }; }, k);
  await Promise.all([page, p2].map(pg => pg.evaluate(async () => { await Promise.all(Array.from({ length: 10 }, () => Promise.all([FC.logWeek({ searched: 1, found: 0, client: 'Client A Media' }), FC.dayLog({ full: 1 })]))); })));
  const w1 = await page.evaluate(async k => { const w = await FC.meta.get(k); const d = (await chrome.storage.local.get('fcDays')).fcDays || {}; const dk = Object.keys(d).sort().pop(); return { s: (w && w.searched) || 0, f: (dk && d[dk].full) || 0 }; }, k);
  ok(w1.s - w0.s === 20 && w1.f - w0.f === 20, '20 searches finishing at once in two pages all count (week ' + (w1.s - w0.s) + ', day ' + (w1.f - w0.f) + ')');
  await ctx.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
