// The Breaking News search is gone (Ben, 2026-12-30). Nothing of it runs or shows any more, and the
// records a computer already has stay and can be saved from Settings › Backups and team.
// Made-up names only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const V = chrome.runtime.getManifest().version;
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Photos', done: true } });
  });
  // A computer that never used it: no row.
  await page.goto(url('app.html#backups')); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => !document.getElementById('sxBnRec') && !!document.getElementById('sxPhotos')), 'no Old records row when there are none');

  // What an earlier version left behind.
  await page.evaluate(async () => {
    const pic = (n, status, more = {}) => ({ img: 'https://img.example/' + n + '.jpg', file: '12.1.26_' + n + '_Example.jpg', desc: '=A parade', status, ...more });
    const art = (k, pics, more = {}) => ({ url: 'https://news.example/' + k, key: 'news.example/' + k, title: 'Story ' + k, pub: '2026-12-01', pics, status: 'seen', ...more });
    await FC.meta.set('bnCfg', { auto: true, time: '07:00', clients: { 'Dana Example': { on: true, sites: ['news.example'], words: ['D. Example'], portalNo: '12', added: 1, checks: [{ at: Date.now(), by: 'Pat', note: 'called' }] }, 'Lee Sample': { on: true, sites: ['news.example'] }, 'Kim Sample': { sites: [] } } });
    await FC.meta.set('bnDays', ['2026-12-01', '2026-11-20']);
    await FC.meta.set('bnDay:2026-12-01', { day: '2026-12-01', gV: 1, done: true, entered: { 'Lee Sample|none': 5 }, clients: {
      'Dana Example': { arts: [art('a', [pic('Parade', 'new'), pic('Pool', 'pool')], { saved: 1 }), art('b', [pic('Old', 'rec', { hint: { reg: false } })]), art('c', [pic('No', 'no')]), art('d', [pic('X', 'new')], { status: 'skip' })], google: 4, gMiss: [], unread: [{ url: 'https://news.example/e', title: 'Story e' }] },
      'Lee Sample': { arts: [], google: 0, gMiss: [] }, 'Kim Sample': { arts: [], google: 0, gMiss: ['news.example'] } } });
    await FC.meta.set('bnDay:2026-11-20', { day: '2026-11-20', robot: true, done: true, clients: { 'Lee Sample': { arts: [], google: 0 } } });
    await chrome.storage.local.set({ bnAuto: { on: true, time: '07:00' }, bnQuietCount: { n: 2 }, bnSoon: { 'x.jpg': 1 }, bnFillDone: { '2026-12-01#Dana Example|news.example/a': 7 } });
  });
  const rec = await page.evaluate(async () => ({ r: await PP_BNREC.records(), c: await PP_BNREC.clientList(), csv: PP_BNREC.csv(await PP_BNREC.records()) }));
  const got = rec.r.slice(1).map(x => [x[0], x[2], x[3], x[4].split('/').pop(), x[11]].join(','));
  ok(JSON.stringify(got) === JSON.stringify(['Lee Sample,11/20/2026,Not searched,,', 'Dana Example,12/01/2026,New Image Found; New Image-Pool,a,yes', 'Dana Example,12/01/2026,Recycled Not Registered,b,', 'Dana Example,12/01/2026,No photo of theirs,c,', 'Dana Example,12/01/2026,Skipped,d,',
    'Dana Example,12/01/2026,Check by hand (could not be opened),e,', 'Kim Sample,12/01/2026,Not searched,,', 'Lee Sample,12/01/2026,No Image Found,,yes']), 'every article and day is in the records, and nobody unsearched says No Image Found ' + JSON.stringify(got));
  ok(rec.csv.includes('"\'=A parade') && rec.r[2][1] === '12', 'text that looks like a formula is made safe, the portal number is kept');
  ok(rec.c.length === 4 && rec.c[1][3] === 'news.example' && rec.c[1][4] === 'D. Example' && /Pat: called/.test(rec.c[1][8]), 'the client list has sites, credit wordings and check-ins ' + JSON.stringify(rec.c[1]));

  await page.goto(url('app.html#backups')); await page.reload(); await page.waitForTimeout(1500);
  const row = await page.evaluate(() => (document.getElementById('sxBnRec') || {}).innerText || '');
  ok(/2 searched days, 3 clients/.test(row), 'the Old records row shows on Backups and team: ' + row.replace(/\s+/g, ' ').slice(0, 160));
  if (process.env.SHOT) await page.locator('#sxBnRec').screenshot({ path: process.env.SHOT });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="bnrecdays"]')]);
  ok(dl.suggestedFilename() === 'PageProof Breaking News records.csv', 'Save the days saves ' + dl.suggestedFilename());

  // Nothing of the search is left.
  await page.goto(url('app.html#bn')); await page.waitForTimeout(1500);
  const h = await page.evaluate(() => ({ shown: state.shown, news: typeof PP_NEWS + typeof PP_BACK, home: document.getElementById('view').innerText}));
  ok(h.shown === 'home' && h.news === 'undefinedundefined' && !/Breaking News/.test(h.home), 'the old address opens Home, with no Breaking News line');
  await page.goto(url('app.html#found')); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => { const t = document.getElementById('side').textContent; return /Credit search/.test(t) && !/Breaking News/.test(t); }), 'the menu has Credit search and no Breaking News');
  const pop = await ctx.newPage(); await pop.goto(url('popup.html')); await pop.waitForTimeout(1200);
  ok(!/Breaking News/.test(await pop.evaluate(() => document.body.innerText)), 'the pop-up has no Breaking News line');
  // The clean-up after the update: alarms and small notes go, the records stay.
  const sw = ctx.serviceWorkers()[0];
  const cl = await sw.evaluate(async () => {
    await chrome.alarms.create('bnMorning', { delayInMinutes: 60 }); await chrome.alarms.create('bnRetry', { delayInMinutes: 60 });
    bnGone(); await new Promise(r => setTimeout(r, 500));
    return { al: (await chrome.alarms.getAll()).map(a => a.name).filter(n => /^bn/.test(n)), st: Object.keys(await chrome.storage.local.get(null)).filter(k => /^bn/.test(k)) };
  });
  ok(!cl.al.length && cl.st.join() === 'bnFillDone', 'after the update its alarms and notes are gone ' + JSON.stringify(cl));
  ok(await page.evaluate(async () => (await PP_BNREC.records()).length === 9), 'and the records are still there');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
