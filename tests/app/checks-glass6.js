// 2026-12-23 Ben's picks 41 and 43: a photo dropped on "Find copies" opens New search with the photo in
// it (nothing starts by itself), and one status pill at the top right instead of three lights.
process.env.NP = process.env.NP || '200'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1536, height: 730 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  const go = async h => { await page.goto('about:blank'); await page.goto(url('app.html#' + h)); await page.bringToFront(); await page.waitForTimeout(2000); };
  const pill = () => page.evaluate(() => { const e = document.getElementById('statusLine'), p = e.querySelector('.spill'), f = e.querySelector(':scope > .sfix'); return { n: e.querySelectorAll('.spill').length, t: p && p.querySelector('.spt').textContent, more: ((p && p.querySelector('.spn')) || {}).textContent || '', lvl: p && (/s-(\w+)/.exec(p.className) || [])[1], fix: f ? f.textContent : '', open: e.querySelector('.spd').open, tiles: e.querySelectorAll('.spm .stile').length, seen: [...e.querySelectorAll('.stile')].filter(x => x.checkVisibility()).length }; });
  const set = async o => { await page.evaluate(o => { if (o.fcStatus) o.fcStatus.beat = Date.now(); return chrome.storage.local.set(o); }, o); await page.waitForTimeout(1500); };

  // 43 one pill
  await go('clients');
  await set({ fcKeep: { on: true }, fcPause: false, fcStatus: { state: 'searching' }, fcEngines: {} });
  let p = await pill();
  ok(p.n === 1 && p.t === 'All working' && p.lvl === 'ok' && !p.fix && !p.seen, 'all well: one pill, All working (' + JSON.stringify(p) + ')');
  await page.click('#statusLine .spill'); await page.waitForTimeout(200);
  p = await pill();
  const m = await page.evaluate(() => { const r = document.querySelector('#statusLine .spm').getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.bottom - 12); return { in: r.right <= innerWidth && r.left >= 0, top: !!(at && at.closest('.spm')) }; });
  ok(p.open && p.seen === 3 && m.in && m.top, 'a press shows all three, on top of the page (' + JSON.stringify({ ...p, ...m }) + ')');
  await set({ fcToday: { day: await page.evaluate(() => new Date().toDateString()), searched: 7, found: 0 } });
  p = await pill();
  ok(p.open && /7 today/.test(await page.evaluate(() => document.querySelector('#statusLine .spm').textContent)), 'the open list stays open when a number in it changes');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(!(await pill()).open, 'Esc closes it');
  await page.click('#statusLine .spill'); await page.click('h1'); await page.waitForTimeout(150);
  ok(!(await pill()).open, 'a click beside it closes it');
  await page.click('#statusLine .spill'); await page.evaluate(() => { location.hash = 'home'; }); await page.waitForTimeout(1200);
  p = await pill(); ok(!p.open && p.n === 1, 'going to another page closes it, and the pill comes along');

  await set({ fcEngines: { yandex: { until: Date.now() + 60000, why: 'zeros' } } });
  p = await pill();
  ok(/^Yandex is resting( until \d+:\d\d.*)?$/.test(p.t) && p.lvl === 'bad' && p.fix === 'Fix it', 'a resting search site is named (' + p.t + ')');
  await set({ fcKeep: { on: false } });
  p = await pill();
  ok(/^Yandex/.test(p.t) && p.more === '+1 more', 'two things: the worst leads, the other is counted (' + p.t + ' ' + p.more + ')');
  await set({ fcEngines: {} });
  p = await pill();
  ok(p.t === 'Keep searching is off' && p.lvl === 'grey' && p.fix === 'Turn on', 'Keep searching off: said, with Turn on');
  await set({ fcKeep: { on: true }, fcPause: true });
  p = await pill();
  ok(p.t === 'Keep searching is paused' && p.lvl === 'warn', 'paused: said in amber');
  await set({ fcDriveOffline: true });
  p = await pill();
  ok(p.t === 'Can\'t reach Google Drive' && p.lvl === 'bad' && p.more === '+1 more', 'Drive offline leads over a pause');
  await page.evaluate(() => chrome.storage.local.remove('fcDriveOffline')); await set({ fcPause: false });

  // 41 Find copies on the drop screen
  await go('home');
  const drop = (sel, name, type) => page.evaluate(async ([sel, name, type]) => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#286'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fc3'; g.fillRect(40, 30, 120, 90);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg')), d = new DataTransfer(); d.items.add(new File([type ? b : 'words'], name, { type: type || 'text/plain' }));
    window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: d, bubbles: true }));
    const names = [...document.querySelectorAll('.gld-t b')].map(x => x.textContent), one = new Set([...document.querySelectorAll('.gld-t')].map(x => x.getBoundingClientRect().top)).size === 1;
    document.querySelector(sel).dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }));
    return { names, one, gone: !document.querySelector('.gl-drop') };
  }, [sel, name, type]);
  await set({ ppGlass: 'light' }); await go('home');
  const veil = await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'a.jpg', { type: 'image/jpeg' })); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: d, bubbles: true })); const c = getComputedStyle(document.querySelector('.gl-drop')).backgroundColor; dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); return +(/, ([\d.]+)\)$/.exec(c) || [0, 1])[1]; });
  ok(veil >= .9, 'Light glass: the page does not show through the drop screen (' + veil + ')');
  let d = await drop('.gld-t[data-tool="search"]', 'notes.txt', '');
  await page.waitForTimeout(500);
  ok(d.gone && await page.evaluate(() => route() === 'home' && /takes photos/.test(document.body.textContent)), 'a file that is not a photo stays put and says so');
  d = await drop('.gld-t[data-tool="search"]', 'IMG_4711.jpg', 'image/jpeg');
  ok(d.names[0] === 'Find copies' && d.names.length === 6 && d.one, 'Find copies comes first, all six in one line (' + d.names.join(', ') + ')');
  await page.waitForTimeout(4000);
  const s = await page.evaluate(() => { const f = document.querySelector('#view iframe.tool'), D = f && f.contentDocument, b = D && D.getElementById('goSearch'); return { r: route(), go: b && b.textContent.trim(), ready: !!(b && !b.disabled), name: !!(D && /IMG_4711/.test(D.body.textContent + D.body.innerHTML)) }; });
  ok(s.r === 'search' && s.ready && /Search 1 photo/.test(s.go) && s.name, 'New search opens with the photo in it (' + JSON.stringify(s) + ')');
  ok(ctx.pages().every(x => !/google|yandex|bing/.test(x.url())), 'nothing is searched until you press Search');

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
