// 2026-12-17 (Ben, picks 1, 2a, 3 blue, 4 short, 5): every teammate gets a pinned PageProof tab
// (browser start, after updates, when the first-time setup ends; never a second one), and the
// copies waiting for an answer show on that tab's icon (blue, shortened) and lead its name.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, sw, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  for (const p of ctx.pages()) if (/#setup/.test(p.url())) await p.close();
  const pinnedApps = () => sw.evaluate(async () => (await chrome.tabs.query({ pinned: true })).filter(t => (t.url || t.pendingUrl || '').includes('/app.html')).map(t => t.url || t.pendingUrl));

  // Before the setup is done: no pinned tab (Home would only send them to the setup).
  await sw.evaluate(() => chrome.storage.local.remove('ppSetupDone'));
  ok(await sw.evaluate(() => pinHome(false)) === false && (await pinnedApps()).length === 0, 'no pinned tab before the first-time setup is done');

  await page.evaluate(() => chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version }));
  ok(await sw.evaluate(() => pinHome(false)) === true, 'browser start: a pinned Home tab is added');
  await wait(1200);
  let pins = await pinnedApps();
  ok(pins.length === 1 && /app\.html#home$/.test(pins[0]), 'one pinned PageProof Home tab (' + pins.join(', ') + ')');
  ok(await sw.evaluate(() => pinHome(true)) === false && (await pinnedApps()).length === 1, 'never a second one');

  // Finishing the first-time setup pins that tab, unless one is pinned already.
  await sw.evaluate(async () => { for (const t of await chrome.tabs.query({ pinned: true })) await chrome.tabs.remove(t.id); });
  await page.evaluate(() => ppPinMe()); await wait(500);
  pins = await pinnedApps();
  ok(pins.length === 1 && /#help$/.test(pins[0]), 'the setup tab pins itself when there is none (' + pins.join(', ') + ')');
  const other = await ctx.newPage(); await other.goto(url('app.html#tools')); await other.waitForTimeout(800);
  await other.evaluate(() => ppPinMe()); await wait(500);
  ok((await pinnedApps()).length === 1, 'a second page does not pin itself too');
  await other.close();

  // The number: copies waiting for an answer, on the icon and at the start of the tab's name.
  const look = () => page.evaluate(() => ({ title: document.title, icon: document.querySelector('link[rel="icon"]').href }));
  let l = await look();
  ok(/^Help and about · PageProof$|^[^(].* · PageProof$/.test(l.title) && /icons\/icon32\.png$/.test(l.icon), 'nothing waiting: plain name and plain logo (' + l.title + ')');
  ok(await page.evaluate(() => [7, 42, 386, 999, 1000, 1284, 9960, 12406].map(ppTabShort).join(' ')) === '7 42 386 999 1k 1.3k 10k 12k', 'big numbers are shortened (1.3k, 12k)');
  await sw.evaluate(() => chrome.storage.local.set({ ppPopNums: { key: 'x', at: Date.now(), nNew: 1284, nStolen: 0 } }));
  await wait(800);
  l = await look();
  ok(/^\(1,284\) .* · PageProof$/.test(l.title), 'the exact number leads the tab name: ' + l.title);
  ok(/^data:image\/png/.test(l.icon), 'the tab icon is drawn with the number');
  const blue = await page.evaluate(async src => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, 32, 32).data; let n = 0;
    for (let y = 13; y < 32; y++) for (let i = 0; i < 32; i++) { const k = (y * 32 + i) * 4; if (Math.abs(d[k] - 0x25) < 12 && Math.abs(d[k + 1] - 0x63) < 12 && Math.abs(d[k + 2] - 0xEB) < 12) n++; }
    return n;
  }, l.icon);
  ok(blue > 60, 'the number sits on a blue pill at the bottom of the icon (' + blue + ' blue dots)');
  await sw.evaluate(() => chrome.storage.local.set({ ppPopNums: { key: 'y', at: Date.now(), nNew: 0, nStolen: 0 } }));
  await wait(800);
  l = await look();
  ok(!/^\(/.test(l.title) && /icons\/icon32\.png$/.test(l.icon), 'all answered: the plain logo comes back (' + l.title + ')');
  const tb = await sw.evaluate(async () => chrome.action.getBadgeText({}));
  ok(tb === '', 'the toolbar icon still has no number');

  await ctx.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll pinned tab checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
