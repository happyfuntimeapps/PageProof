// ★ priority clients keep their star (2026-12-23). Before: reading the photo folders dropped which
// folder a client was ticked with, so the next "Save changes" on Client folders (or setup) cleared
// every star; and a star, switch or approved site changed WHILE the folders were being read (or
// while a photo's search was being saved) was put back to what it was.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const G = 'Client Photos/15. Group R-S', RITA = G + '/Rita Stone - Ben', ROSS = G + '/Ross Mill - Ben', SAM = G + '/Sam Reed - Ben';
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1900, height: 1100 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async ([RITA, ROSS, G]) => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const mk = async (d, node) => { for (const [k, v] of Object.entries(node)) { if (typeof v === 'string') { const f = await d.getFileHandle(k, { create: true }); const w = await f.createWritable(); await w.write(v); await w.close(); } else await mk(await d.getDirectoryHandle(k, { create: true }), v); } };
    const years = { '2025': { Q1: { 'a.jpg': 'x' } }, '2026': { Q1: { 'b.jpg': 'x' } } };
    await mk(top, { 'Client Photos': { '15. Group R-S': { 'Rita Stone - Ben': { 'Registered images': years }, 'Ross Mill - Ben': { 'Registered images': years }, 'Sam Reed - Ben': { 'Registered images': years }, 'Yara Year - Ben': years } } });
    // Yara's two years are ticked one by one: they are read as one client.
    await FC.meta.set('picked', [RITA, ROSS, G + '/Yara Year - Ben/2025', G + '/Yara Year - Ben/2026']);
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } });
    await RS_DB.put('handles', 'fcRoot', top);
    await FC.scan({ full: true });
  }, [RITA, ROSS, G]);
  const names = await page.evaluate(async () => Object.fromEntries((await FC.DB.all('clients')).map(c => [/Rita/.test(c.folder) ? 'rita' : /Ross/.test(c.folder) ? 'ross' : 'yara', c.name])));
  ok(names.rita && names.ross && names.yara, 'The pretend folders are read: three clients');
  const get = n => page.evaluate(n => FC.DB.get('clients', n), n);
  const settle = () => page.waitForFunction(() => !state.scanText, null, { timeout: 20000 }).then(() => page.waitForTimeout(800));

  // 1. A star, then the folders are read, then one other client is ticked on Client folders and saved.
  await page.evaluate(async n => { await FC.setClients([n.rita, n.yara], { priority: true, searching: true }); await FC.setClients([n.ross], { searching: true }); await FC.scan({ full: true }); }, names);
  ok((await get(names.rita)).priority === true, 'Reading the folders keeps a star');
  await page.reload(); await page.waitForTimeout(1000);
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(3000);
  await page.click(`#fdTree [data-act="fdgo"][data-v="${G}"]`); await page.waitForTimeout(1500);
  ok(await page.evaluate(r => document.querySelector(`#fdMain .fdstar[data-v="${r}"]`).getAttribute('aria-pressed') === 'true', RITA), 'Client folders shows the star after a read');
  ok(await page.evaluate(() => /2 priority/.test(document.getElementById('fdBasket').innerText)), 'Your clients counts both stars, also for a client whose years are ticked one by one');
  await page.click(`[data-act="fdpk"][data-v="${SAM}"]`); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !/★/.test(document.getElementById('fdSave').innerText)), 'Ticking another client is not counted as a star change');
  await page.click('[data-act="fdsave"]'); await page.waitForTimeout(1500); await settle();
  ok((await get(names.rita)).priority === true && (await get(names.yara)).priority === true, 'Saving Client folders for one other client keeps every star');
  ok(!(await get(names.ross)).priority, 'A client without a star does not get one');

  // 2. A star given on Clients and photos while Client folders was already open in this tab.
  await page.evaluate(n => FC.setClients([n.ross], { priority: true }), names);
  await page.evaluate(() => { location.hash = 'clients'; }); await page.waitForTimeout(1000);
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(1500);
  await page.click(`[data-act="fdpk"][data-v="${SAM}"]`); await page.waitForTimeout(500);
  await page.click('[data-act="fdsave"]'); await page.waitForTimeout(1500); await settle();
  ok((await get(names.ross)).priority === true, 'A star given on Clients and photos survives a later save on Client folders');

  // 3. The star button on Client folders still adds and takes away.
  await page.click(`#fdMain .fdstar[data-v="${RITA}"]`); await page.waitForTimeout(400);
  await page.click('[data-act="fdsave"]'); await page.waitForTimeout(1500); await settle();
  ok(!(await get(names.rita)).priority && (await get(names.yara)).priority === true, 'Taking one star away on Client folders takes only that one');
  await page.click(`#fdMain .fdstar[data-v="${RITA}"]`); await page.waitForTimeout(400);
  await page.click('[data-act="fdsave"]'); await page.waitForTimeout(1500); await settle();
  ok((await get(names.rita)).priority === true, 'Giving a star on Client folders saves it');

  // 4. Changes made while the folders are being read stay.
  const mid = await page.evaluate(async n => {
    await FC.setClients([n.rita, n.ross, n.yara], { priority: false, searching: true });
    let done = false;
    await FC.scan({ full: true, progress: (t, o) => { if (done || !o) return; done = true; FC.setClients([n.rita, n.yara], { priority: true }); FC.setClients([n.ross], { searching: false }); FC.licenseSite(n.rita, 'goodpaper.com'); } });
    await new Promise(r => setTimeout(r, 300));
    const g = k => FC.DB.get('clients', n[k]);
    return { done, rita: await g('rita'), ross: await g('ross'), yara: await g('yara') };
  }, names);
  ok(mid.done && mid.rita.priority === true && mid.yara.priority === true, 'A star given while the folders are being read stays');
  ok(mid.ross.searching === false, 'A client switched off while the folders are being read stays off');
  ok((mid.rita.licensed || []).includes('goodpaper.com'), 'A site approved while the folders are being read stays approved');
  ok(mid.rita.scanned && mid.rita.photos === 2 && mid.rita.pick === RITA, 'The read still saves its own numbers');

  // 5. Other choices kept with a client are not dropped by a read.
  const kept = await page.evaluate(async n => {
    await FC.sellsAdd(n.rita, 'bigagency.com', 'ownagency'); await FC.setBigMode(n.rita, 'all');
    await FC.scan({ full: true });
    return FC.DB.get('clients', n.rita);
  }, names);
  ok(kept.sellKind && kept.sellKind['bigagency.com'] === 'ownagency' && kept.bigShoots === 'all', 'Where a client sells and its big shoots choice stay after a read');

  // 6. A star given while a photo's search is being saved stays.
  const ing = await page.evaluate(async n => {
    await FC.setClients([n.ross], { priority: false });
    const p = (await FC.DB.by('photos', 'client', n.ross))[0];
    const by = FC.DB.get; let hit = false;
    FC.DB.get = async (s, k) => { const v = await by(s, k); if (s === 'clients' && k === n.ross && !hit) { hit = true; await FC.setClients([n.ross], { priority: true }); } return v; };
    try { await FC.ingest({ fcId: p.id, name: p.name }, [], 'Keep searching', { engines: ['yandex'] }); } finally { FC.DB.get = by; }
    return { hit, c: await FC.DB.get('clients', n.ross) };
  }, names);
  ok(ing.hit && ing.c.priority === true && ing.c.lastSearched, 'A star given while a photo\'s search is being saved stays');
  // 7. First-time setup's folder list, right after a backup was put back (as after a reinstall): the
  // clients come back with their ★ but without their folders. Going through setup keeps the stars.
  const setup = await page.evaluate(async ([n, RITA]) => {
    await FC.setClients([n.rita, n.yara], { priority: true }); await FC.setClients([n.ross], { priority: false });
    for (const k of ['rita', 'yara']) { const { pick, rel, folder, ...c } = await FC.DB.get('clients', n[k]); await FC.DB.put('clients', c); }
    ACTS.csreset(); await new Promise(r => setTimeout(r, 2500));
    const opened = !!state.csPick;
    await ACTS.cssave(); await ACTS.csstart();
    const a = await Promise.all(['rita', 'yara', 'ross'].map(async k => !!(await FC.DB.get('clients', n[k])).priority));
    await new Promise(r => setTimeout(r, 2500));
    // Once more, now taking one ★ away on the list.
    ACTS.csreset(); await new Promise(r => setTimeout(r, 2500));
    const shown = state.csStar.has(RITA);
    ACTS.csstar(RITA); await ACTS.cssave(); await ACTS.csstart();
    const b = await Promise.all(['rita', 'yara', 'ross'].map(async k => !!(await FC.DB.get('clients', n[k])).priority));
    return { opened, a, shown, b, junk: 'star' in (await FC.DB.get('clients', n.rita)) };
  }, [names, RITA]);
  ok(setup.opened && setup.a.join() === 'true,true,false', 'Going through setup after a reinstall keeps the stars');
  ok(setup.shown && setup.b.join() === 'false,true,false' && !setup.junk, 'A star taken away in setup takes only that one');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
