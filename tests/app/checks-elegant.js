// The elegant look and the new Home (2026-12-28, Ben's picks). Pretend data only.
const { start } = require('./h.js');
process.env.NP = 600; process.env.NC = 120;
const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); }, j = JSON.stringify;
(async () => {
  const { ctx, url } = await start({ viewport: { width: 2533, height: 1272 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000); await seed(page);
  const go = async (h, sel) => { await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForSelector(sel, { timeout: 30000 }); await page.waitForTimeout(900); };

  // ---- New work: written down as photos are found, one line per client per day
  const nw = await page.evaluate(async () => {
    const now = Date.now(), day = 864e5;
    const ps = await FC.DB.by('photos', 'client', 'Client A Media'), qs = await FC.DB.by('photos', 'client', 'Client D Media');
    ps.forEach((p, i) => { p.added = i < 5 ? now - 2 * day : now - 300 * day; }); qs.forEach(p => { p.added = now - 300 * day; });
    await FC.DB.putMany('photos', [...ps, ...qs]);
    const first = await FC.newWorkFirst(), again = await FC.newWorkFirst(), l = await FC.newWork();
    return { first, again, a: l.filter(w => w.client === 'Client A Media').map(w => [w.n, w.ids.length]), d: l.some(w => w.client === 'Client D Media') };
  });
  ok(nw.first && !nw.again && j(nw.a) === '[[5,5]]' && !nw.d, 'New work: read once from the photo list; a client with only its first read has none ' + j(nw));

  // ---- pretend searches, Stolen copies on two sites and a shared host
  await page.evaluate(async () => {
    const now = Date.now(), cs = (await FC.DB.all('copies')).filter(c => c.use !== 'social'), by = {};
    for (const c of cs) (by[c.client] = by[c.client] || []).push(c);
    const [a, b] = Object.values(by), set = (c, site) => { c.site = site; c.status = 'stolen'; };
    set(a[0], 'harborpost-example.com'); set(b[0], 'www.harborpost-example.com'); set(a[1], 'one.blogspot.com'); set(b[1], 'two.blogspot.com');
    await FC.DB.putMany('copies', [a[0], b[0], a[1], b[1]]); FC.touch('copies');
    const ps = (await FC.DB.all('photos')).filter(p => p.thumb).slice(0, 12), rec = ps.map((p, i) => ({ at: now - i * 60000, id: p.id, name: p.name, client: p.client, eng: ['google'], fresh: 0, links: 0, thumb: p.thumb }));
    const cur = { id: ps[3].id, name: 'NOW_0001.jpg', client: 'Client B Media', thumb: ps[3].thumb };
    await chrome.storage.local.set({ ppTheme: 'dark', ppHomeSum: null, fcKeep: { ...(await FC.keep()), on: true }, fcStatus: { state: 'running', text: '', beat: now + 36e5, lanes: { g: { cur, at: 0, gap: 0 }, f: { cur: null, at: 0, gap: 0 } } }, fcRecent: rec.slice(0, 10), fcToday: { day: new Date().toDateString(), searched: 41, found: 2 } });
  });
  await go('home', '#homeSearch');
  let h = await page.evaluate(() => { const t = id => (document.getElementById(id) || { innerText: '' }).innerText.replace(/\s+/g, ' '); return { s: t('homeSearch'), js: document.querySelectorAll('.hjs img').length, k: t('homeTakers'), n: t('homeNew'), pics: document.querySelectorAll('#homeNew .hstk > *').length, blue: document.querySelectorAll('#view .btn.primary').length, w: document.querySelector('#homeJobs').getBoundingClientRect().width, over: document.documentElement.scrollWidth - innerWidth }; });
  ok(/Searching now/.test(h.s) && /NOW_0001\.jpg Client B Media, on Google Lens/.test(h.s) && /Working/.test(h.s) && /41 photos searched today/.test(h.s) && h.js === 10, 'Searching now: the photo, where, today\'s number and the last ten ' + h.s.slice(0, 120));
  ok(/harborpost-example\.com 2 clients/.test(h.k) && !/blogspot/.test(h.k), 'Sites that keep taking: Stolen for two clients; two blogs on a shared host are not one site: ' + h.k);
  ok(/Client A Media/.test(h.n) && /5 photos/.test(h.n) && h.pics > 0, 'New work from your clients: ' + h.n);
  ok(h.blue === 0 && h.w <= 1900 && h.over <= 0, 'no blue button needed, a comfortable width, nothing sticks out ' + j([h.blue, h.w, h.over]));

  // ---- one background everywhere, quiet icons
  const look = async (r, sel) => { await go(r, sel); return page.evaluate(() => ({ wall: getComputedStyle(document.documentElement).getPropertyValue('--gl-wall').replace(/\s+/g, ''), icons: [...new Set([...document.querySelectorAll('.side a.nav:not(.on) svg')].map(e => getComputedStyle(e).color))].length, w: Math.round(Math.max(...[...document.querySelectorAll('#view > *')].map(e => e.getBoundingClientRect().width))) })); };
  const L = { home: await look('home', '#homeSearch'), tools: await look('tools', '.tn-tile'), settings: await look('settings', '.sx-row'), clients: await look('clients', '#clientList') };
  ok(new Set(Object.values(L).map(x => x.wall)).size === 1 && /radial-gradient/.test(L.home.wall), 'the same glass colours behind every page');
  ok(Object.values(L).every(x => x.icons === 1), 'the menu icons share one colour');
  ok(L.tools.w <= 1640 && L.settings.w <= 1640 && L.clients.w > 2000, 'Tools and Settings keep a comfortable width, lists use it all ' + j(Object.values(L).map(x => x.w)));

  // ---- All copies: plain signs, answers coloured when pointed at
  await go('found', '.frow.crow .acts .btn.stolen');
  const col = () => page.evaluate(() => getComputedStyle(document.querySelector('.frow.crow .acts .btn.stolen')).color);
  await page.mouse.move(5, 5); await page.waitForTimeout(250); const c0 = await col(); await page.locator('.frow.crow .acts .btn.stolen').first().hover(); await page.waitForTimeout(350); const c1 = await col();
  const tag = await page.evaluate(() => [...document.querySelectorAll('.frow.crow .tag')].filter(t => getComputedStyle(t).backgroundColor !== 'rgba(0, 0, 0, 0)').length);
  ok(c0 !== c1 && tag === 0, 'signs are plain words; Stolen gets its colour when pointed at ' + j([c0, c1, tag]));

  // ---- the site line opens its Stolen copies
  await go('home', '#homeTakers .hln');
  await page.click('#homeTakers .hln'); await page.waitForSelector('.frow.crow', { timeout: 30000 }); await page.waitForTimeout(800);
  const f = await page.evaluate(() => ({ n: document.querySelectorAll('.frow.crow').length, tab: state.fFilter, all: [...document.querySelectorAll('.frow.crow')].every(r => /harborpost-example\.com/.test((FCD.copies.find(c => c.id === r.dataset.v) || {}).site)) }));
  ok(f.n === 2 && f.tab === 'Stolen' && f.all, 'a site there opens its Stolen copies ' + j(f));

  // ---- Find copies: a pasted or chosen photo waits on New search
  const inSearch = async () => { for (let i = 0; i < 30; i++) { const fr = page.frames().find(x => /revsearch/.test(x.url())); const n = fr ? await fr.evaluate(() => document.querySelectorAll('img').length).catch(() => 0) : 0; if (n) return n; await page.waitForTimeout(300); } return 0; };
  const jobs = () => page.evaluate(async () => (await RS_DB.recentJobs(20)).length), was = await jobs();
  await go('home', '#homeFind');
  await page.evaluate(async () => { const c = new OffscreenCanvas(300, 200), g = c.getContext('2d'); g.fillStyle = '#357'; g.fillRect(0, 0, 300, 200); const d = new DataTransfer(); d.items.add(new File([await c.convertToBlob({ type: 'image/png' })], 'pasted.png', { type: 'image/png' })); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => route()) === 'search' && await inSearch() > 0, 'a photo pasted on Home waits on New search');
  await go('home', '#homeFind');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#homeFind')]);
  await fc.setFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => route()) === 'search' && await jobs() === was, 'Choose a photo does the same, and no search starts by itself');

  // ---- Keep searching off: Home says so, with no picture of its own
  await page.evaluate(async () => chrome.storage.local.set({ fcKeep: { ...(await FC.keep()), on: false }, fcRecent: [], fcStatus: null }));
  await go('home', '#homeSearch');
  ok(/Keep searching is off/.test(await page.evaluate(() => document.getElementById('homeSearch').innerText)), 'with Keep searching off, Home says it is off');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
