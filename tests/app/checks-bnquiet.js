// Breaking News: gone quiet (Ben, 2026-12-03). A client on Breaking News with no article using
// one of their photos for over 7 days shows on Home, on the Clients tab and in the pop-up;
// Checked in starts the 7 days again (with Undo); skipped articles and Not theirs photos don't
// count; a portal export's newest find counts; a client added 2 days ago is not flagged.
// Made-up names only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true } });
    const N = PP_NEWS, now = new Date(), ago = n => N.dayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
    const art = (k, st = 'look', pic = 'new') => ({ url: 'https://news.example/' + k, key: 'news.example/' + k, title: k, site: 'news.example', pics: [{ img: 'x', status: pic }], status: st });
    await N.setCfg({ clients: {
      'Ann Quiet': { on: true, sites: ['news.example'], words: [], added: Date.now() - 40 * N.DAY },
      'Bo Busy': { on: true, sites: ['news.example'], words: [], added: Date.now() - 40 * N.DAY },
      'Cy New': { on: true, sites: ['news.example'], words: [], added: Date.now() - 2 * N.DAY },
      'Di Off': { on: false, sites: ['news.example'], words: [], added: Date.now() - 40 * N.DAY },
      'Ed Skip': { on: true, sites: ['news.example'], words: [], added: Date.now() - 40 * N.DAY },
      'Fay Export': { on: true, sites: ['news.example'], words: [], added: Date.now() - 40 * N.DAY },
    } });
    const day = (n, cl) => N.putDay({ day: ago(n), done: true, clients: cl, left: [], entered: {} });
    // Every day searched (2026-12-03: days nobody searched don't count toward the alert, see checks-bnrange.js).
    const every = { 'Ann Quiet': { arts: [] }, 'Bo Busy': { arts: [] }, 'Ed Skip': { arts: [] }, 'Fay Export': { arts: [] } };
    for (let i = 45; i >= 1; i--) await day(i, every);
    await day(10, { 'Ann Quiet': { arts: [art('a10')] }, 'Bo Busy': { arts: [] }, 'Ed Skip': { arts: [art('e10')] } });
    await day(3, { 'Ann Quiet': { arts: [] }, 'Bo Busy': { arts: [art('b3')] }, 'Ed Skip': { arts: [art('e3', 'skip'), art('e3b', 'look', 'no')] } });
    const out = {};
    let Q = await N.quiet();
    out.q1 = Q.quiet.map(x => x.name).sort();
    out.ann = Q.rows.find(x => x.name === 'Ann Quiet');
    // A portal export with a find 2 days ago takes Fay off the list.
    const got = N.learn([{ 'URL Found': 'https://news.example/f', 'Search Date': (d => (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear())(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 2)), 'Found from URL': 'New Image Found' },
      { 'URL Found': 'https://news.example/g', 'Search Date': '1/1/2020', 'Found from URL': 'No Image Found' }]);
    out.found = got.found === ago(2);
    await N.applyLearn('Fay Export', got);
    Q = await N.quiet();
    out.q2 = Q.quiet.map(x => x.name).sort();
    out.count = (await chrome.storage.local.get('bnQuietCount')).bnQuietCount;
    // Checked in, then Undo.
    const at = await N.checkIn('Ann Quiet', 'Sam', 'emailed');
    out.q3 = (await N.quiet()).quiet.map(x => x.name).sort();
    await N.undoCheckIn('Ann Quiet', at);
    out.q4 = (await N.quiet()).quiet.map(x => x.name).sort();
    // 0 days = off.
    const c = await N.cfg(); c.quietDays = 0; await N.setCfg(c);
    out.off = (await N.quiet()).quiet.length;
    c.quietDays = 7; await N.setCfg(c);
    return out;
  });
  ok(JSON.stringify(r.q1) === JSON.stringify(['Ann Quiet', 'Ed Skip', 'Fay Export']), 'quiet after 7 days: Ann (last find 10 days ago), Ed (only skipped / Not theirs since), Fay (nothing since added); not Bo (3 days), Cy (added 2 days ago) or Di (off): ' + JSON.stringify(r.q1));
  ok(r.ann && r.ann.days === 10 && r.ann.unsearched === 0 && !r.ann.behind, 'Ann: 10 days, every day searched: ' + JSON.stringify(r.ann));
  ok(r.found, 'a portal export gives the newest find (not No Image Found rows)');
  ok(JSON.stringify(r.q2) === JSON.stringify(['Ann Quiet', 'Ed Skip']), 'the export takes Fay off the list: ' + JSON.stringify(r.q2));
  ok(r.count && r.count.n === 2, 'the pop-up number is kept: ' + JSON.stringify(r.count));
  ok(JSON.stringify(r.q3) === JSON.stringify(['Ed Skip']), 'Checked in takes Ann off');
  ok(JSON.stringify(r.q4) === JSON.stringify(['Ann Quiet', 'Ed Skip']), 'Undo puts her back');
  ok(r.off === 0, '0 days turns the alert off');

  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  if (process.env.BNQ_SHOT) await page.screenshot({ path: process.env.BNQ_SHOT + '/home.png' });
  const home = await page.evaluate(() => { const j = [...document.querySelectorAll('#homeJobs *')].find(e => /no photo found for over 7 days/.test(e.textContent || '') && e.children.length < 40); return j ? j.textContent.replace(/\s+/g, ' ').slice(0, 300) : ''; });
  ok(/2 clients have had no photo found for over 7 days/.test(home) && /Ann Quiet/.test(home), 'Home: What to do now says who to check in with: ' + home);

  await page.goto(url('app.html#bn?tab=clients')); await page.waitForTimeout(2000);
  if (process.env.BNQ_SHOT) await page.screenshot({ path: process.env.BNQ_SHOT + '/clients.png' });
  const tab = await page.evaluate(() => ({ card: (document.querySelector('.bnquiet') || {}).textContent || '', col: [...document.querySelectorAll('.bntbl th')].map(t => t.textContent).includes('Last photo found') }));
  ok(/Time to check in with 2 clients/.test(tab.card) && /Ann Quiet/.test(tab.card) && tab.col, 'Clients tab: the check-in card and the Last photo found column');
  await page.click('.bnquiet [data-act="bncheckin"][data-v="Ann Quiet"]'); await page.waitForTimeout(300);
  await page.fill('#bnCkNote', 'called'); await page.click('#bnCkSave'); await page.waitForTimeout(1200);
  const after = await page.evaluate(async () => ({ card: (document.querySelector('.bnquiet') || {}).textContent || '', chk: ((await PP_NEWS.cfg()).clients['Ann Quiet'].checks || []).slice(-1)[0] }));
  ok(!/Ann Quiet/.test(after.card) && after.chk && after.chk.note === 'called', 'Checked in from the card saves the note and takes her off the card');
  await page.goto(url('app.html#bn?tab=clients&client=Ed%20Skip')); await page.waitForTimeout(1500);
  if (process.env.BNQ_SHOT) await page.screenshot({ path: process.env.BNQ_SHOT + '/panel.png' });
  const pan = await page.evaluate(() => (document.querySelector('.bnqwarn') || {}).textContent || '');
  ok(/time to check in/.test(pan), 'client panel: Last photo found card with the warning: ' + pan.replace(/\s+/g, ' ').slice(0, 160));
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
