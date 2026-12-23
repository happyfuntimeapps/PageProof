// Remove a client from Clients and photos, and the list showing at once (2026-12-23, Ben: "Allow
// for us to remove clients we no longer want from this view. Also this page loads very slowly").
// Real pretend folders, so a folder read can be shown not to bring a removed client back.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const G = 'Client Photos', RITA = G + '/Rita Stone', ROSS = G + '/Ross Mill', YARA = G + '/Yara Year';
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); await page.setViewportSize({ width: 1900, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async ([RITA, ROSS, YARA]) => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const mk = async (d, node) => { for (const [k, v] of Object.entries(node)) { if (typeof v === 'string') { const f = await d.getFileHandle(k, { create: true }); const w = await f.createWritable(); await w.write(v); await w.close(); } else await mk(await d.getDirectoryHandle(k, { create: true }), v); } };
    const years = { '2025': { Q1: { 'a.jpg': 'x' } }, '2026': { Q1: { 'b.jpg': 'x', 'c.jpg': 'x' } } };
    await mk(top, { 'Client Photos': { 'Rita Stone': { 'Registered images': years }, 'Ross Mill': { 'Registered images': years }, 'Yara Year': { ...years, '2026': { Q1: { 'b.jpg': 'x' }, Guest: { 'client_info.txt': 'client_id: Gus Guest\n', 'g.jpg': 'x' } } } } });
    await FC.meta.set('picked', [RITA, ROSS, YARA + '/2025', YARA + '/2026']);
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } });
    await RS_DB.put('handles', 'fcRoot', top);
    await FC.scan({ full: true });
    await FC.setClients(['Rita Stone', 'Ross Mill', 'Yara Year'], { searching: true });
    await FC.setClients(['Rita Stone'], { priority: true });
    const ps = (await FC.DB.by('photos', 'client', 'Rita Stone')), st = ['new', 'new', 'later', 'stolen', 'licensed', 'removed'];
    await FC.DB.putMany('copies', st.map((status, i) => ({ id: 'c' + i, photo: ps[i % 2].id, client: 'Rita Stone', url: 'https://site' + i + '.com/a', key: 'site' + i + '.com/a', site: 'site' + i + '.com', title: 'T' + i, engines: ['google'], match: 'same', pct: 90, status, firstSeen: new Date().toISOString() })));
    Object.assign(ps[2], { searches: 4, lastSearched: '2026-12-01T10:00:00.000Z' }); await FC.DB.put('photos', ps[2]);
    await FC.DB.put('meta', [[ps[0].id, 'a.jpg', 'Rita Stone', 'broken', new Date().toISOString()]], 'skipped');
    FC.touch('copies');
  }, [RITA, ROSS, YARA]);
  const get = n => page.evaluate(n => FC.DB.get('clients', n), n);
  const sts = () => page.evaluate(async () => (await FC.DB.all('copies')).map(c => c.status + (c.removedBy ? ':' + c.removedBy : '')).join(' '));
  const names = () => page.evaluate(() => [...document.querySelectorAll('#clientList .clr2')].map(r => r.dataset.name).join(', '));
  const pics = () => page.evaluate(async () => JSON.stringify((await FC.DB.by('photos', 'client', 'Rita Stone')).filter(p => !p.gone).map(p => [p.id, p.flag, p.searches, p.lastSearched || '', p.added]).sort()));
  const picsWas = await pics();
  const before = await sts(), was = await get('Rita Stone');

  // 1. The first visit shows the clients before the numbers are ready; the numbers follow by themselves.
  await page.evaluate(() => { window.FCR = FC.allCopies; window.hold = new Promise(r => { window.letGo = r; }); FC.allCopies = async () => { await hold; return FCR(); }; location.hash = 'clients'; });
  await page.waitForSelector('#clientList .clr2', { timeout: 5000 });
  ok(/Rita Stone/.test(await names()) && /…/.test(await page.innerText('#regTile')), 'The clients show while the numbers are still being counted');
  await page.evaluate(() => { FC.allCopies = FCR; letGo(); });
  await page.waitForFunction(() => /2 new/.test((document.querySelector('.clr2[data-name="Rita Stone"]') || {}).innerText || ''), null, { timeout: 8000 });
  ok(true, 'The numbers are filled in when they are ready');
  // Next visit, slow again: last time's numbers show at once.
  await page.waitForTimeout(400); await page.reload();
  await page.evaluate(() => { location.hash = 'help'; }); await page.waitForTimeout(700);
  await page.evaluate(() => { FC.allCopies = () => new Promise(() => {}); location.hash = 'clients'; });
  await page.waitForSelector('#clientList .clr2', { timeout: 5000 });
  ok(/2 new/.test(await page.innerText('.clr2[data-name="Rita Stone"]')), 'The next visit shows the numbers from last time at once');
  await page.reload(); await page.waitForSelector('#clientList .clr2'); await page.waitForTimeout(1200);

  // 2. Cancel changes nothing; Remove takes the client off, says what stays.
  const row = '.clr2[data-name="Rita Stone"]';
  await page.hover(row); await page.click(row + ' .clrm'); await page.waitForSelector('#clientRemove');
  const say = await page.innerText('#clientRemove');
  ok(/Remove Rita Stone\?/.test(say) && /3 copies not answered yet/.test(say) && /1 Stolen and 1 Licensed/.test(say) && /1 Stolen copy has no saved capture yet/.test(say), 'The question says what leaves, what stays, and that a Stolen copy has no capture yet');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/ask.png' });
  await page.click('#clientRemove [value="no"]'); await page.waitForTimeout(300);
  ok(/Rita Stone/.test(await names()) && await sts() === before, 'Cancel changes nothing');
  await page.hover(row); await page.click(row + ' .clrm'); await page.click('#clRmGo');
  await page.waitForFunction(() => !document.querySelector('.clr2[data-name="Rita Stone"]')); await page.waitForTimeout(500);
  const r = await get('Rita Stone');
  ok(r.removed && r.searching === false && !r.priority && r.photos === 3, 'The client is off the list, not searched, and nothing of it is deleted');
  ok(await sts() === 'removed:client removed:client removed:client stolen licensed removed', 'New and Check later copies leave Copies found; Stolen and Licensed stay');
  ok(!(await page.evaluate(R => FC.picked().then(p => p.includes(R)), RITA)), 'Its folder is unticked on Client folders too');
  ok(!(await page.evaluate(() => FC.skippedShown())).length && (await page.evaluate(() => FC.skipped())).length === 1, 'Its skipped photos are not listed (and not lost)');

  await page.evaluate(() => FC.packAll());
  ok((await page.evaluate(() => FC.DB.by('photos', 'client', 'Rita Stone'))).length === 2 && !(await get('Rita Stone')).removed.pack, 'Its photos without a copy are packed away, so other pages no longer go through them');

  const back = await page.evaluate(async () => { await FC.meta.set('histBackup', null); return (await FC.settingsSnapshot()).hist.some(h => h[1] === '2026-12-01T10:00:00.000Z' && h[2] === 4); });
  ok(back, 'A backup still has the search history of the packed away photos');

  // 3. It stays away: a full folder read, and Save on Client folders.
  await page.evaluate(() => FC.scan({ full: true }));
  ok((await get('Rita Stone')).removed && (await page.evaluate(() => FC.DB.by('photos', 'client', 'Rita Stone'))).filter(p => !p.gone).length === 2, 'Reading every folder does not bring it back');
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(2500);
  ok(!/Rita Stone/.test(await page.innerText('#fdBasket')), 'Client folders › Your clients does not list it');
  await page.evaluate(async R => { fdS().pick.delete(R); await ACTS.fdsave(); }, ROSS); await page.waitForTimeout(1500);
  ok((await get('Rita Stone') || {}).removed, 'Saving other changes on Client folders does not forget it');

  // 4. Removed tab › Put back: exactly as it was.
  await page.evaluate(() => { location.hash = 'clients'; }); await page.waitForSelector('[data-act="ctab"][data-v="Removed"]');
  await page.click('[data-act="ctab"][data-v="Removed"]'); await page.waitForSelector('.clgone');
  ok(/Rita Stone[\s\S]*Removed today[\s\S]*1 Stolen, 1 Licensed kept/.test(await page.innerText('.clgone')), 'The Removed tab says when, and what was kept');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/removed.png' });
  await page.click('[data-act="ckept"]'); await page.waitForSelector('.frow.crow'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => state.fFilter === 'Stolen' && state.fClient === 'Rita Stone' && document.querySelectorAll('.frow.crow').length === 1), 'The kept link opens its Stolen copies');
  await page.evaluate(() => { state.fClient = ''; state.cTab = 'Removed'; location.hash = 'clients'; }); await page.waitForSelector('.clgone');
  await page.click('[data-act="cback"]'); await page.waitForSelector(row); await page.waitForTimeout(500);
  const b = await get('Rita Stone');
  ok(!b.removed && b.searching === true && b.priority === was.priority && await sts() === before, 'Put back returns its ★, its switch and its unanswered copies');
  ok(await page.evaluate(R => FC.picked().then(p => p.includes(R)), RITA), 'Its folder is ticked again');
  ok(await pics() === picsWas, 'Every photo is back with its flag, its searches and its dates');
  ok((await page.evaluate(() => FC.scan({ full: true }))).added === 0, 'The next folder read sees no new photos');

  // 5. Several at once, and Undo. Yara's folder also holds another client: it stays ticked for that one.
  await page.click('.clr2[data-name="Rita Stone"] [data-act="cpick"]'); await page.click('.clr2[data-name="Yara Year"] [data-act="cpick"]');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/bulk.png' });
  await page.click('#clientBulk [data-v="remove"]'); await page.click('#clRmGo');
  await page.waitForFunction(() => !document.querySelector('.clr2[data-name="Yara Year"]')); await page.waitForTimeout(400);
  ok((await get('Yara Year')).removed && (await page.evaluate(() => FC.picked())).some(p => /Yara Year/.test(p)), 'A folder that also holds a client you keep stays ticked');
  await page.evaluate(() => FC.scan({ full: true }));
  ok((await get('Yara Year')).removed && (await get('Yara Year')).searching === false && !(await get('Gus Guest')).removed, 'Reading that folder keeps the one removed and the other one');
  // In a backup and back.
  const kept = await page.evaluate(async () => { const s = await FC.settingsSnapshot(); return s.clients.find(c => c.name === 'Yara Year').removed; });
  ok(kept && kept.at && kept.searching === true, 'A backup remembers which clients are removed');
  await page.evaluate(() => undoLast()); await page.waitForTimeout(700);
  ok(!(await get('Yara Year')).removed && !(await get('Rita Stone')).removed && await sts() === before && await pics() === picsWas, 'Undo puts them all back');
  ok(await page.evaluate(() => new Promise(r => { const q = indexedDB.open('pageproof-fc'); q.onsuccess = () => { const k = q.result.transaction('meta').objectStore('meta').getAllKeys(); k.onsuccess = () => r(k.result.filter(x => /^away/.test(x)).length); }; })) === 0, 'Nothing is left packed away after that');

  // 6. Ticking a removed client's folder again brings it back.
  await page.evaluate(() => FC.removeClients(['Rita Stone']));
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(2000);
  await page.evaluate(async R => { fdS().pick.add(R); await ACTS.fdsave(); }, RITA); await page.waitForTimeout(1500);
  ok(!(await get('Rita Stone')).removed && (await get('Rita Stone')).searching === true && await sts() === before, 'Ticking its folder on Client folders puts it back');
  // 7. Packed away photos are never left behind: an older backup without the removal, or a client
  // folder that got a new name.
  const n = name => page.evaluate(async x => (await FC.DB.by('photos', 'client', x)).filter(p => !p.gone).length, name);
  await page.evaluate(async () => { await FC.removeClients(['Rita Stone']); await FC.packAll(); });
  const packed = await n('Rita Stone');
  await page.evaluate(async () => { const c = await FC.DB.get('clients', 'Rita Stone'); delete c.removed; await FC.DB.put('clients', c); await FC.packAll(); });
  ok(packed === 2 && await pics() === picsWas, 'Photos packed away for a client who is back through an older backup return by themselves');
  await page.evaluate(async () => { await FC.removeClients(['Rita Stone']); await FC.packAll(); await FC.mergeClient('Rita Stone', 'Rita Stone Photo'); });
  ok(await n('Rita Stone Photo') === 3 && (await get('Rita Stone Photo')).removed, 'A removed client whose folder got a new name keeps every photo, and stays removed');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
