// Google Drive for desktop off (2026-12-30, Ben: "30 photo folders can't be found", Drive was simply
// off). The browser then says "not found" for every folder. No ticked folder may be called missing,
// saving may not drop a client, and a folder that really was renamed must still be found out.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const R = 'Registered Image Folders';
const P = [`Group G-H/Gina Hart/${R}`, `Group J/Jon Test/${R}/2025`, `Group J/Jon Test/${R}/2026`, `Group L-P/Lia Moss/${R}`];
(async () => {
  const { ctx, url } = await start();
  // A pretend Drive: window name "off" = every question under the top folder is "not found" (Drive
  // closed), "empty" = the top folder lists nothing (starting), "no2025" = one folder hiccups.
  await ctx.addInitScript(() => {
    const D = FileSystemDirectoryHandle.prototype, get = D.getDirectoryHandle, keys = D.keys, ents = D.entries;
    const NF = () => new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError');
    const bad = m => m === 'off' ? { [Symbol.asyncIterator]() { return this; }, next: () => Promise.reject(NF()) } : { [Symbol.asyncIterator]() { return this; }, next: async () => ({ done: true }) };
    globalThis.driveMode = localStorage.driveMode || '';
    globalThis.setDrive = m => { localStorage.driveMode = globalThis.driveMode = m; };
    const down = () => ['off', 'empty'].includes(globalThis.driveMode);
    D.getDirectoryHandle = function (n, o) { if (!(o && o.create) && ((down() && this.name === 'Shared drives') || (globalThis.driveMode === 'no2025' && n === '2025'))) return Promise.reject(NF()); return get.call(this, n, o); };
    D.keys = function () { return down() && this.name === 'Shared drives' ? bad(globalThis.driveMode) : keys.call(this); };
    D.entries = function () { return down() && this.name === 'Shared drives' ? bad(globalThis.driveMode) : ents.call(this); };
  });
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1903, height: 937 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async P => {
    const top = await (await navigator.storage.getDirectory()).getDirectoryHandle('Shared drives', { create: true });
    for (const p of P) { let d = top; for (const s of p.split('/')) d = await d.getDirectoryHandle(s, { create: true }); const f = await d.getFileHandle('one.jpg', { create: true }), w = await f.createWritable(); await w.write('x'); await w.close(); }
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } });
    await RS_DB.put('handles', 'fcRoot', top);
    await FC.setPicked(P, [], []); await FC.quickClients(); await FC.scan();
    for (const c of await FC.DB.all('clients')) await FC.DB.put('clients', { ...c, searching: true, priority: c.name === 'Gina Hart' });
  }, P);
  const lib = () => page.evaluate(async () => JSON.stringify([(await FC.DB.all('clients')).map(c => [c.name, c.searching, c.priority]).sort(), (await FC.DB.all('photos')).map(p => [p.id, !!p.gone]).sort(), await FC.picked()]));
  const before = await lib();
  ok(JSON.parse(before)[0].length === 3 && JSON.parse(before)[1].length === 4, 'Three pretend clients, four photos ' + before);
  const open = async (hash, ms = 3000) => { await page.goto(url('app.html#help')); await page.goto(url('app.html#' + hash)); await page.reload(); await page.waitForTimeout(ms); return page.evaluate(() => document.getElementById('view').innerText); };
  await open('folders');

  for (const mode of ['off', 'empty']) {
    await page.evaluate(m => setDrive(m), mode);
    const r = await page.evaluate(async () => { const st = await FC.driveState(true), s = await FC.scan(); return { st, scan: s.state, miss: (await FC.missingPicks()).length }; });
    ok(r.st === 'offline' && r.scan === 'offline' && r.miss === 0, mode + ': Drive counts as not answering, nothing is read, no folder is called missing ' + JSON.stringify(r));
    const t = await open('folders');
    ok(!/Can't find this folder/i.test(t) && /isn't answering/.test(t) && /not answering/.test(t), mode + ': Client folders says Drive is not answering, not that folders are missing');
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + mode + '.png' });
    // Untick one client and press Save: nothing may be saved or dropped.
    await page.click('#fdBasket [data-act="fdunclient"]'); await page.waitForTimeout(400);
    await page.click('[data-act="fdsave"]'); await page.waitForTimeout(1500);
    ok(await lib() === before && await page.evaluate(() => !!document.getElementById('fdSave')), mode + ': Save changes keeps every client, star, photo and tick, and the change waits');
  }
  // What an older version wrote down while Drive was off is not shown.
  await page.evaluate(async P => { setDrive(''); await FC.meta.set('missingPicks', P.map(rel => ({ rel, since: '2026-12-30T10:00:00.000Z' }))); }, P);
  ok(!/can't be found/.test(await open('home')), 'Home does not show the old false list');
  let t = await open('folders');
  ok(!/Can't find|t answering/.test(t) && /Connected to/.test(t), 'Drive is back: every warning is gone by itself');
  // One ticked year does not open for a moment: its photos stay.
  await page.evaluate(async () => { setDrive('no2025'); await FC.scan(); });
  ok(await page.evaluate(async () => (await FC.missingPicks()).length) === 0 && await lib() === before, 'One folder that hiccups is not missing, and its photos stay');
  // A real rename is still found out, and its client stays when something else is saved.
  await page.evaluate(async R => { setDrive(''); const g = await (await FC.rootHandle()).getDirectoryHandle('Group L-P'); await g.removeEntry('Lia Moss', { recursive: true }); const d = await g.getDirectoryHandle('Lia Moss NEW', { create: true }); await d.getDirectoryHandle(R, { create: true }); }, R);
  t = await open('folders');
  ok((t.match(/Can't find this folder/g) || []).length === 1 && /Lia Moss/.test(t), 'A folder that really was renamed still shows, only that one');
  ok(/can't be found/.test(await open('home')), 'Home says so too');
  await open('folders');
  await page.click('#fdBasket [data-act="fdunclient"][data-v="Group G-H/Gina Hart"]'); await page.waitForTimeout(400);
  await page.click('[data-act="fdsave"]'); await page.waitForTimeout(3000);
  const names = await page.evaluate(async () => (await FC.DB.all('clients')).map(c => c.name).sort().join());
  ok(names === 'Jon Test,Lia Moss', 'Unticking one client takes out only that one; the renamed one is kept: ' + names);
  // Put back under its old name: Home clears without a folder read.
  await page.evaluate(async R => { const g = await (await FC.rootHandle()).getDirectoryHandle('Group L-P'); await (await g.getDirectoryHandle('Lia Moss', { create: true })).getDirectoryHandle(R, { create: true }); }, R);
  await open('home'); ok(!/can't be found/.test(await open('home')), 'The folder is back: Home clears by itself');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
