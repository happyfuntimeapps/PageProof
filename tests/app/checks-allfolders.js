// Every folder of a client shows on Client folders and any of them can be switched on (2026-12-29):
// a client ticked by its Registered images folder shows its other folders too, a folder next to it
// is read with the same client (same name, photos keep their history), a folder inside a left-out
// folder can be switched on alone, switched off again its photos leave, Registered years still work.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const C = 'Group R-S/Rose Books', REG = C + '/Registered Images Folder', BUY = C + '/Bought from Sample';
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1903, height: 937 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async REG => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const mk = async (d, node) => { for (const [k, v] of Object.entries(node)) { if (typeof v === 'string') { const f = await d.getFileHandle(k, { create: true }); const w = await f.createWritable(); await w.write(v); await w.close(); } else await mk(await d.getDirectoryHandle(k, { create: true }), v); } };
    const many = Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['old' + i + '.jpg', 'x']));
    await mk(top, { 'Group R-S': { 'Rose Books': { 'client_info.txt': 'client_id: Rose Books, LLC\n', 'Registered Images Folder': { 'one.jpg': 'x' },
      'Bought from Sample': { 'b1.jpg': 'x', '1979': many, 'Not wanted': { 'n.jpg': 'x' } }, 'Case Evidence': { 'shot.jpg': 'x', 'Originals': { 'orig.jpg': 'x' } } } } });
    await FC.meta.set('picked', [REG]);
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } });
    await RS_DB.put('handles', 'fcRoot', top);
    await FC.scan();
  }, REG);
  const live = () => page.evaluate(async () => (await FC.DB.all('photos')).filter(p => !p.gone).map(p => p.client + '|' + p.rel.split('/').slice(2).join('/')).sort());
  const save = async () => { await page.click('[data-act="fdsave"]'); await page.waitForFunction(async () => !document.getElementById('fdSave') && !FC.SCAN.busy, null, { timeout: 20000 }); await page.waitForTimeout(500); };
  const flip = async r => { await page.click(`#fdSub [data-act="fdflip"][data-v="${r}"]`); await page.waitForTimeout(500); };
  const on = r => page.evaluate(r => { const b = document.querySelector(`#fdSub [data-act="fdflip"][data-v="${r}"]`); return b && b.getAttribute('aria-checked') === 'true'; }, r);
  let l = await live();
  ok(l.length === 1, 'At first only the Registered images folder is read ' + l);
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(2000);
  await page.click(`#fdTree [data-act="fdgo"][data-v="${C}"]`); await page.waitForTimeout(1500);
  ok(await on(REG) === true && await on(BUY) === false && await on(C + '/Case Evidence') === false, 'Every folder of the client shows, with what is searched');
  ok(await page.evaluate(() => !/Tick every year/.test(document.getElementById('fdMain').innerText)), 'No "Tick every year" for a client ticked by its Registered images folder');
  await flip(BUY);
  ok(await on(BUY) && await page.evaluate(() => /also searches Bought from Sample/.test(document.getElementById('fdMain').innerText)), 'Switching a folder on says it is searched too');
  await page.click(`#fdSub [data-act="fdsub"][data-v="${BUY}"]`); await page.waitForTimeout(800);
  await flip(BUY + '/Not wanted');
  await page.click(`#fdSub [data-act="fdsub"][data-v="${C}/Case Evidence"]`); await page.waitForTimeout(800);
  await flip(C + '/Case Evidence/Originals');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await save(); l = await live();
  ok(l.length === 28 && l.every(x => x.startsWith('Rose Books|')) && l.some(x => /b1\.jpg/.test(x)) && l.some(x => /orig\.jpg/.test(x)) && !l.some(x => /n\.jpg|shot\.jpg/.test(x)), 'Its photos (old years too) join the same client; the folder switched off and the rest of Case Evidence stay out: ' + l.length);
  ok(await page.evaluate(async () => { const c = await FC.DB.all('clients'); return c.length === 1 && c[0].photos === 28; }), 'Still one client, with all its photos counted');
  await page.waitForSelector(`#fdCountTable [data-rel="${BUY}"]`, { timeout: 5000 }).catch(() => {});
  ok(await page.evaluate(B => !!document.querySelector(`#fdCountTable [data-rel="${B}"]`), BUY), 'The folder-by-folder count lists the folder');
  ok(await page.evaluate(async () => { const r = await FC.countDrive('Rose Books'); return Object.values(r.dirs).reduce((a, d) => a + d.n, 0); }) >= 28, 'Count in Google Drive counts it too');
  await page.evaluate(async () => { await FC.scan({ full: false }); });
  ok((await live()).length === 28, 'The hourly look keeps them');
  // A new photo in a folder switched on is found by the hourly look.
  await page.evaluate(async B => { const d = await FC.dirAt(B), f = await d.getFileHandle('new.jpg', { create: true }), w = await f.createWritable(); await w.write('x'); await w.close(); await FC.scan({ full: false }); }, BUY);
  ok((await live()).some(x => /new\.jpg/.test(x)), 'The hourly look finds a new photo in it');
  // Off again: its photos leave the search at once.
  await flip(BUY); await save(); l = await live();
  ok(l.length === 2 && await page.evaluate(async () => (await FC.dropHeldList()).length === 0), 'Switched off again, its photos leave without a question: ' + l);
  await page.reload(); await page.waitForTimeout(800);
  ok(await page.evaluate(async () => (await FC.forced()).length === 1 && (await FC.picked()).length === 1), 'The choice is kept');
  // The whole client ticked instead (Registered images can be switched off too).
  await page.evaluate(async C => { await FC.setPicked([C], [C + '/Registered Images Folder'], [C + '/Bought from Sample']); await FC.quickClients(); await FC.scan(); }, C);
  l = (await live()).filter(x => x.startsWith('Rose Books, LLC|'));
  ok(l.length === 28 && !l.some(x => /one\.jpg/.test(x)), 'A client ticked as a whole works the same, with Registered images switched off: ' + l.length);
  // A client searched by one year inside Registered images, plus one folder by hand.
  const y = await page.evaluate(async () => {
    const top = await FC.rootHandle(), g = await top.getDirectoryHandle('Group R-S'), c = await g.getDirectoryHandle('Yan Test', { create: true }), r = await c.getDirectoryHandle('Registered images', { create: true });
    const put = async (d, n) => { const f = await d.getFileHandle(n, { create: true }), w = await f.createWritable(); await w.write('x'); await w.close(); };
    await put(await r.getDirectoryHandle('2025', { create: true }), 'y25.jpg'); await put(await r.getDirectoryHandle('2026', { create: true }), 'y26.jpg'); await put(await c.getDirectoryHandle('Extra', { create: true }), 'x.jpg');
    const R = 'Group R-S/Yan Test';
    await FC.setPicked([R + '/Registered images/2026'], [], [R + '/Extra']); await FC.quickClients(); await FC.scan();
    return (await FC.DB.all('photos')).filter(p => p.client === 'Yan Test' && !p.gone).map(p => p.name).sort().join();
  });
  ok(y === 'x.jpg,y26.jpg', 'A client searched by its ticked years can have a folder switched on too: ' + y);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
