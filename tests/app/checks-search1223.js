// Better searching (Ben's picks 1 to 4, 2026-12-23): 1 every first Google search follows the years
// that find copies, and Progress shows asked vs searched; 2 photos with a Stolen copy get 1 search
// in 10; 3 a stolen version is searched once, checked against the client's photo; 4 four kinds of
// second try take turns and are counted. Made-up data only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const shot = async (pg, n, o) => { if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT + '/' + n + '.png', ...o }); };
(async () => {
  const { ctx, url } = await start();
  await ctx.route(/^https:\/\//, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);

  // ---- a pretend library: 30 of 700 photos had a Stolen copy and are due
  await page.evaluate(async () => {
    const V = chrome.runtime.getManifest().version, ago = d => new Date(Date.now() - d * 864e5).toISOString(), Y = new Date().getFullYear();
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true },
      fcDrive: { label: 'G:\\Photos', done: true }, fcYears: { at: Date.now(), years: { [Y]: [1800, 200, 300], [Y - 1]: [300, 80, 100], [Y - 2]: [120, 55, 300] } } });
    await FC.DB.putMany('clients', ['Alba', 'Birch', 'Cedar'].map(name => ({ name, folder: name, rel: name, baseName: name, pick: name, searching: true, priority: false, photos: 240, licensed: [] })));
    const ps = [];
    for (let i = 0; i < 700; i++) {
      const c = ['Alba', 'Birch', 'Cedar'][i % 3], y = i < 300 ? Y : i < 400 ? Y - 1 : Y - 2, rel = `${c}/${y}/Shoot ${Math.floor(i / 30)}/IMG_${String(i).padStart(5, '0')}.jpg`;
      const p = { id: 'd:' + rel, client: c, rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/')), year: y, quarter: 1 + i % 4, day: 0, flag: '', searches: 0, empty: 0, copies: 0, stolen: 0, at: ago(40), ...(i >= 670 ? { searches: 1, lastSearched: ago(9 + i % 5), firstAt: ago(20), stolen: 1, copies: 1 } : {}) };
      p.order = FC.newness(p); ps.push(p);
    }
    await FC.DB.putMany('photos', ps);
  });

  // ---- 1 and 2: whose turn it is
  const turns = await page.evaluate(async () => {
    const Y = new Date().getFullYear(), run = async n => {
      await chrome.storage.local.set({ fcFirstTurn: 0 }); FC.queueDirty();
      const skip = new Set(), c = { hot: 0, good: 0, nw: 0, other: 0 }, at = [];
      for (let i = 0; i < n; i++) { const [p] = await FC.next(1, skip); skip.add(p.id); const k = p.stolen ? 'hot' : p.year === Y - 2 ? 'good' : p.year === Y ? 'nw' : 'other'; c[k]++; if (k === 'hot') at.push(i % 10); }
      return { ...c, at: [...new Set(at)].join() };
    };
    const a = await run(100);
    await FC.setKeep({ yearMix: 'newest' }); FC.queueDirty(); const b = await run(100);
    await FC.setKeep({ yearMix: 'copies' }); FC.queueDirty();
    return { a, b };
  });
  ok(turns.a.hot === 10 && turns.a.at === '9' && turns.a.good >= 58 && turns.a.nw <= 32, 'Pick 1 and 2: of 100 Google searches 10 go to photos with a Stolen copy, 2 in 3 of the rest to the good years ' + JSON.stringify(turns.a));
  ok(turns.b.hot === 10 && turns.b.nw >= 60, 'Mostly newest still goes to the newest photos, and Stolen-before photos still get 1 in 10 ' + JSON.stringify(turns.b));

  // A photo that was in the paper and never searched comes first, and every find counts per year
  const day = await page.evaluate(async () => {
    const all = await FC.DB.all('photos'), old = all.find(p => !p.lastSearched && p.year === new Date().getFullYear() - 1);
    const r1 = await FC.paperPhoto(old.id, 'https://harbor-news.example/a', '2025-03-04'), r2 = await FC.paperPhoto(old.id, 'https://harbor-news.example/b', '2025-03-05');
    FC.queueDirty(); await chrome.storage.local.set({ fcFirstTurn: 0 });
    const [first] = await FC.next(1, new Set());
    const mk = async p => ({ fcId: p.id, name: p.name, hash: 'x' + p.name, client: p.client, w: 600, h: 400 });
    const never = all.filter(p => !p.lastSearched && p.id !== old.id), Y = new Date().getFullYear();
    const picks = [...never.filter(p => p.year === Y - 2).slice(0, 16), ...never.filter(p => p.year === Y).slice(0, 8)];
    for (const p of picks) await FC.ingest(await mk(p), [], 'Keep searching', { engines: ['google'], kind: 'keep' });
    const st = all.find(p => p.stolen); await FC.setFlag(st.id, 'pop'); await FC.ingest(await mk(st), [], 'Keep searching', { engines: ['google'], kind: 'keep' });
    await new Promise(r => setTimeout(r, 800));
    return { r1, r2, first: first.id === old.id, pub: !!(await FC.DB.get('photos', old.id)).published, days: Object.values((await chrome.storage.local.get('fcDays')).fcDays)[0] };
  });
  const Y = new Date().getFullYear();
  ok(day.r1 === 'new' && day.r2 === 'known' && day.first && day.pub, 'A photo that was in the paper is tagged Published once and searched next ' + JSON.stringify([day.r1, day.r2, day.first, day.pub]));
  ok(day.days && day.days.yr && day.days.yr[Y - 2] === 16 && day.days.yr[Y] === 8 && day.days.re === 1, 'Each day keeps which photo years Google searched, and repeats ' + JSON.stringify(day.days));
  await page.goto(url('app.html#keep?tab=progress')); await page.reload(); await page.waitForTimeout(1800);
  // the real numbers of this small library are too few for the years, so pretend ones again
  await page.evaluate(async () => { const Y = new Date().getFullYear(); await chrome.storage.local.set({ fcYears: { at: Date.now(), years: { [Y]: [1800, 200, 300], [Y - 1]: [300, 80, 100], [Y - 2]: [120, 55, 300] } } }); await render(true); }); await page.waitForTimeout(700);
  const pr = await page.evaluate(() => ({ t: (document.getElementById('keepTruth') || {}).textContent || '', cards: document.querySelectorAll('#keepFresh .kgr').length, hot: (document.querySelector('#keepFresh .kgr') || {}).textContent || '', wide: document.documentElement.scrollWidth <= innerWidth }));
  ok(/You asked for/.test(pr.t) && /67% years that find copies/.test(pr.t) && /On target/.test(pr.t), 'Progress shows asked for vs searched, with On target ' + pr.t.replace(/\s+/g, ' ').slice(0, 220));
  ok(pr.cards === 5 && /Had a Stolen copy/.test(pr.hot) && /1 of 30 up to date/.test(pr.hot) && pr.wide, 'Kept up to date has a ring for photos with a Stolen copy ' + JSON.stringify([pr.cards, pr.hot.replace(/\s+/g, ' ')]));
  await shot(page, 'progress', { fullPage: true });

  // ---- 4. second tries
  const t4 = await page.evaluate(async () => {
    await chrome.storage.local.set({ fcCrop: { tried: 166, found: 4, foundAt: Date.now() - 864e5 } });
    const k0 = FC.tryKinds((await chrome.storage.local.get('fcCrop')).fcCrop), s0 = FC.tryShares(k0);
    const t = [await FC.cropTurn({}, 'Jane Doe', 0.2, 0), await FC.cropTurn({ crop: false }, 'Jane Doe', 0.01, 0), await FC.cropTurn({}, 'Jane Doe', 0.01, 0), await FC.cropTurn({}, 'Jane Doe', 0.01, 0.9999)];
    const names = new Set(); for (let i = 0; i < 100; i++) names.add(await FC.cropTurn({}, '', 0.01, i / 100));
    const good = FC.tryShares({ mid: { t: 166, f: 4, x: 0 }, name: { t: 60, f: 12, x: 0 }, mirror: { t: 60, f: 0, x: 0 }, busy: { t: 0, f: 0, x: 6 } });
    const w = ['12.04.25_AwardsNight_Jane Doe_Smith.jpg', 'IMG_0001.jpg', 'DSC_4411.jpg', '06.03.26_POOL_Mayor_Birch.jpg', '20250311_RedCarpet_BillyBob_0044_Birch.jpg'].map(n => FC.searchWords(n, 'Birch'));
    return { k0, s0, t, names: [...names], good, w };
  });
  ok(t4.k0.mid.t === 166 && t4.k0.mid.f === 4 && Math.abs(Object.values(t4.s0).reduce((a, b) => a + b, 0) - 1) < 1e-9 && Object.values(t4.s0).every(v => v >= 0.1), 'The old close-crop counts carry over to "the middle", and every kind gets at least a tenth ' + JSON.stringify(t4.s0));
  ok(t4.t.join() === ',,mid,busy' && !t4.names.includes('name') && t4.names.length === 3, '1 in 10 empty photos, none when switched off, no name try without a name ' + JSON.stringify([t4.t, t4.names]));
  ok(t4.good.name > t4.good.mid && t4.good.name > t4.good.mirror && !('busy' in t4.good), 'The kind that finds the most gets the most turns, one Google never answers gets none ' + JSON.stringify(t4.good));
  ok(JSON.stringify(t4.w) === JSON.stringify(['Awards Night Jane Doe', '', '', '', 'Red Carpet Billy Bob']), 'Words from the file name: no camera names, no photographer ' + JSON.stringify(t4.w));

  const rs = await ctx.newPage();
  rs.on('pageerror', e => { fails++; console.log('PAGEERROR rs', String(e).slice(0, 300)); });
  await rs.goto(url('revsearch.html?job=none')); await rs.waitForTimeout(800);
  const pic = await rs.evaluate(async () => {
    const c = new OffscreenCanvas(400, 300), x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, 400, 300);
    for (let i = 0; i < 300; i++) { x.fillStyle = i % 2 ? '#fff' : '#000'; x.fillRect((i * 37) % 180, (i * 23) % 130, 9, 9); }         // all the detail top left
    x.fillStyle = '#f00'; x.fillRect(360, 260, 40, 40);                                                                             // a red corner bottom right
    const b = await c.convertToBlob({ type: 'image/png' }), out = {};
    for (const k of ['mid', 'name', 'mirror', 'busy']) { const r = await createImageBitmap(await cropBlobOf(b, k)), d = new OffscreenCanvas(r.width, r.height), y = d.getContext('2d'); y.drawImage(r, 0, 0); const q = y.getImageData(5, r.height - 5, 1, 1).data; out[k] = [r.width, r.height, q[0] > 200 && q[1] < 80]; }
    out.box = busyBox(await createImageBitmap(b));
    // what a finished job hands over
    const seen = []; FC.ingest = async (p, links, by, o) => { seen.push({ kind: o.kind, n: links.length, crop: o.crop, theirs: o.theirs }); return { photo: { id: 'x' }, fresh: 2 }; };
    const done = []; FC.theirDone = async (...a) => { done.push(a); };
    const run = p => { job = { id: 'zz', kind: 'keep', auto: true, engines: ['google'], pics: [p] }; maybeIngest(p); };
    const P = o => ({ i: 0, name: 'x.jpg', fcId: 'd:x', links: [], runs: { google: { state: 'done' } }, ...o });
    run(P({ crop: 'go', cropOk: 'mirror' }));
    run(P({ crop: 'go', cropOk: 'name', runs: { google: { state: 'fail', why: 'The results page never appeared' } } }));
    run(P({ crop: 'go', cropOk: 'name', runs: { google: { state: 'skip' } } }));
    run(P({ theirs: { id: 'c1', site: 'site777.com' } }));
    await new Promise(r => setTimeout(r, 300));
    return { out, seen, done };
  });
  ok(pic.out.mid.slice(0, 2).join() === '240,210' && pic.out.name.slice(0, 2).join() === '400,300' && pic.out.mirror[2] === true && pic.out.name[2] === false && pic.out.box[0] < 0.1 && pic.out.box[1] < 0.1, 'Each kind makes its own picture: middle, whole, swapped, busiest part ' + JSON.stringify(pic.out));
  ok(pic.seen[0].kind === 'keep' && pic.seen[0].crop.kind === 'mirror' && pic.seen[0].crop.found === 0 && !pic.seen[0].crop.fail && pic.seen[1].crop.fail === true && pic.seen[2].crop === null, 'A try is counted by kind, a try Google does not answer is told apart, a resting Google counts for nothing ' + JSON.stringify(pic.seen));
  ok(pic.seen[3].theirs && pic.seen[3].theirs.id === 'c1' && JSON.stringify(pic.done[0]) === '["c1",["google"],2]', 'A stolen version hands over which copy it was ' + JSON.stringify(pic.done));
  await rs.close();

  // Google's Visual matches gets the words, Exact matches does not
  await ctx.unroute(/^https:\/\//);
  await ctx.route(/^https:\/\//, r => /google\.com\/(search|start)/.test(r.request().url()) ? r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><div id="rso"><a href="https://a.example/x">A story about it</a></div></body></html>' }) : r.abort());
  const run = await ctx.newPage();
  await run.goto(url('revsearch.html?job=none')); await run.waitForTimeout(700);
  const g = await ctx.newPage();
  await g.goto('https://www.google.com/start');
  const seenUrls = []; g.on('framenavigated', f => { if (f === g.mainFrame()) seenUrls.push(f.url()); });
  await run.evaluate(async () => {
    job = { id: 'zz', kind: 'keep', auto: true, engines: ['google'], pics: [] };
    onResults = () => {}; blankPage = () => {}; noMatchPage = () => {};
    window.__go = tabId => R.tasks.set(tabId, { p: { i: 0, name: 'x', links: [], crop: 'go', cropOk: 'name', cropWords: 'Jane Doe', runs: { google: { state: 'go' } } }, engine: 'google', tabId, stage: 'results', crop: true, deadline: Date.now() + 90000, start: Date.now(), done() {} });
    const [t] = await chrome.tabs.query({ url: 'https://www.google.com/start' }); window.__go(t.id);
  });
  await g.goto('https://www.google.com/search?vsrid=abc&udm=48').catch(() => {});
  for (let i = 0; i < 40 && !seenUrls.some(u => /udm=44/.test(u)); i++) await g.waitForTimeout(500);
  const vis = seenUrls.find(u => /udm=44/.test(u)) || '';
  ok(/[?&]q=Jane(\+|%20)Doe/.test(vis) && !seenUrls.some(u => /udm=48/.test(u) && /[?&]q=/.test(u)), 'The name goes with the picture on Visual matches only ' + JSON.stringify(seenUrls));
  await g.close(); await run.close();

  await page.goto(url('app.html#keep?tab=settings')); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ c: (document.getElementById('cropBox') || {}).textContent || '', t: (document.getElementById('theirBox') || {}).textContent || '', rows: document.querySelectorAll('#cropBox .ktrb').length }));
  ok(/Second tries/.test(st.c) && /166 tries, 4 found/.test(st.c) && /1 in 10/.test(st.c) && /Best so far/.test(st.c) && st.rows === 4 && /The busiest part/.test(st.c), 'Settings lists the four kinds with their counts');
  ok(/None searched yet/.test(st.t), 'Settings has the switch for their version');
  await page.evaluate(() => document.getElementById('cropBox').scrollIntoView({ block: 'center' })); await shot(page, 'settings');
  await page.click('[data-act="keeptheir"]'); await page.waitForTimeout(500);
  ok((await page.evaluate(async () => (await FC.keep()).their)) === false, 'The switch turns it off');
  await page.evaluate(() => FC.setKeep({ their: true }));

  // ---- 3. their version: once per copy and site, never as a search of the client's photo
  const t3 = await page.evaluate(async () => {
    const all = (await FC.DB.all('photos')).filter(p => p.stolen).slice(0, 4), now = new Date().toISOString();
    const mk = async s => { const c = new OffscreenCanvas(500, 400), x = c.getContext('2d'); for (let i = 0; i < 600; i++) { x.fillStyle = `hsl(${(i * 37 + s * 91) % 360} 60% 50%)`; x.fillRect((i * 53 + s * 7) % 500, (i * 29) % 400, 40, 30); } return c.convertToBlob({ type: 'image/jpeg' }); };
    const cp = (p, site, o) => ({ id: p.id + '|' + site + '/a', photo: p.id, client: p.client, url: 'https://' + site + '/a', key: site + '/a', site, title: 'A story', thumb: '', img: '', engines: ['google'], pct: 96, match: 'same', status: 'stolen', answered: now, firstSeen: now, lastSeen: now, online: 'up', use: 'web', ...o });
    const A = cp(all[0], 'site777.example'), twin = cp(all[0], 'twin.example', { answered: '2020-01-01' }), B = cp(all[1], 'gone.example'), C = cp(all[2], 'fresh.example', { status: 'new' });
    await FC.DB.putMany('copies', [A, twin, B, C]);
    const pic = await mk(1);
    for (const c of [A, twin]) await FC.kept.put(c.id, { blob: pic, type: 'image/jpeg', size: pic.size, sha: 'same', at: now, from: '' });
    const n1 = await FC.theirNext(['google', 'yandex']);
    await FC.theirStarted(A.id);
    const wait = await FC.theirNext(['google', 'yandex']);
    const before = await FC.DB.get('photos', all[0].id);
    const found = { key: 'new-site.example/s', url: 'https://new-site.example/s', site: 'new-site.example', title: 'Copied', verdict: 'same', pct: 91, engines: ['google'], thumb: '', img: '' };
    const r = await FC.ingest({ fcId: all[0].id, name: all[0].name, hash: 'zz', client: all[0].client, w: 600, h: 400 }, [found], 'Keep searching', { engines: ['google'], kind: 'keep', theirs: { id: A.id, site: A.site } });
    await FC.theirDone(A.id, ['google'], r.fresh);
    const after = await FC.DB.get('photos', all[0].id), left = await FC.theirNext(['google']), yan = await FC.theirNext(['yandex']);
    await FC.theirDone(A.id, ['yandex'], 0);
    const end = await FC.theirNext(['google', 'yandex']);
    const N = await FC.DB.get('copies', all[0].id + '|new-site.example/s');
    return { n1: n1 && [n1.site, n1.blob.type, n1.engines.join()], wait: wait && wait.site, same: before.lastSearched === after.lastSearched && before.searches === after.searches, copies: after.copies, left: left && left.site, yan: yan && yan.site, end: end && end.site, via: N && N.via, status: N && N.status, twin: (await FC.DB.get('copies', twin.id)).verNo, gone: (await FC.DB.get('copies', B.id)).verNo, sum: (await chrome.storage.local.get('fcTheir')).fcTheir };
  });
  ok(t3.n1 && t3.n1.join() === 'site777.example,image/jpeg,google,yandex' && t3.wait === null, 'The Stolen copy with a kept picture is next, and not twice at once ' + JSON.stringify([t3.n1, t3.wait]));
  ok(t3.same && t3.via && t3.via.site === 'site777.example' && t3.status === 'new', "The client's photo keeps its own search dates; the find says where it came from and still waits for an answer " + JSON.stringify(t3));
  ok(t3.left === null && t3.yan === 'site777.example' && t3.end === null && t3.twin === 'same' && t3.gone === 'nopic' && t3.sum.tried === 1 && t3.sum.found === 1, 'Once per site, the same file never twice, a lost picture is left out, and it is counted');
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(2500);
  const via = await page.evaluate(() => { const e = document.querySelector('.cvia'); return e ? e.textContent.replace(/\s+/g, ' ') : ''; });
  ok(/Found by searching the version on site777\.example/.test(via) && /your client's own photo/.test(via), 'The row says how it was found: ' + via);
  await shot(page, 'copies');

  // ---- the Keep searching tab: 1 Google turn in 5 is a stolen version, searched with their picture
  const r = await ctx.newPage();
  r.on('pageerror', e => { fails++; console.log('PAGEERROR runner', String(e).slice(0, 300)); });
  await page.evaluate(async () => { await FC.setKeep({ on: true, hours: 'all', weekdays: false }); await chrome.storage.local.set({ fcPause: Date.now() }); });
  await r.goto(url('runner.html')); await r.waitForTimeout(1500);
  ok(await r.evaluate(() => typeof PP_BACK === 'object' && typeof PP_NEWS === 'object'), 'The Keep searching tab has the look back');
  const jb = await r.evaluate(async () => {
    const c = new OffscreenCanvas(300, 200); c.getContext('2d').fillRect(0, 0, 300, 200); const blob = await c.convertToBlob({ type: 'image/jpeg' });
    const p = { name: 'x.jpg', hash: 'h', blob, w: 300, h: 200, cropOk: '', cropBlob: blob, theirs: { id: 'c1', site: 's' } };
    const a = await RS_JOB.create([p], { kind: 'keep', auto: true, engines: ['google', 'bing'] }), b = await RS_JOB.create([{ ...p, theirs: undefined }], { kind: 'keep', auto: true, engines: ['google'] });
    return [a.pics[0].runs.google.crop, a.pics[0].runs.bing.crop, b.pics[0].runs.google.crop];
  });
  ok(jb.join() === 'true,true,', 'Their picture goes to every site, a normal search sends the client photo ' + JSON.stringify(jb));
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
