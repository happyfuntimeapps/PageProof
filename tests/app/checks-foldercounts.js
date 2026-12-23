// Client folders › open a client: folder by folder (2026-12-03, Ben's picks 1-12). Photo counts
// per folder from PageProof's own list, other files (RAW, .psd), skipped folders with the reason,
// empty folders, photos that won't open, a folder Drive can't open, the five tiles, Count in
// Google Drive and compare, Read this client again, Copy the list rows, the Windows address, and
// a photo count on every line of Your clients.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const C = 'Client Photos/15. Group R-S/Rita Stone - Ben';
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); await page.setViewportSize({ width: 2533, height: 1272 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async C => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const mk = async (d, node) => { for (const [k, v] of Object.entries(node)) { if (typeof v === 'string') { const f = await d.getFileHandle(k, { create: true }); const w = await f.createWritable(); await w.write(v); await w.close(); } else await mk(await d.getDirectoryHandle(k, { create: true }), v); } };
    const pics = (n, p) => Object.fromEntries(Array.from({ length: n }, (_, i) => [p + i + '.jpg', 'x']));
    await mk(top, { 'Client Photos': { '15. Group R-S': { 'Rita Stone - Ben': { 'client_info.txt': 'client_id: RSTONE\n', 'Registered images': {
      '2026': { 'VA 2-222-222 Q1': { ...pics(5, 'a'), 'b.CR2': 'x', 'c.CR2': 'x', 'd.psd': 'x', 'list.xlsx': 'x', 'desktop.ini': 'x' }, 'Q2': {} },
      '2025': { 'VA 2-111-111 Q4': { ...pics(3, 'e'), 'Need original': pics(2, 'f'), 'Image not to use': pics(4, 'g') } } }, 'Case Evidence': pics(1, 'h') } }, ...Object.fromEntries(Array.from({ length: 14 }, (_, i) => ['0' + (i + 1).toString(16) + '. Group ' + i, { ['Client ' + i]: {} }])) } });
    await FC.meta.set('picked', [C]);
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } });
    await RS_DB.put('handles', 'fcRoot', top);
  }, C);
  await page.reload(); await page.waitForTimeout(1000);
  const sc = await page.evaluate(async () => { const r = await FC.scan({ full: true }); const c = (await FC.DB.all('clients'))[0]; return { r, dirs: await FC.dirsOf(c.name), inRec: 'dirs' in c, n: c.nDirs }; });
  ok(sc.r.photos === 10, 'The read finds 10 photos (5 + 3 + 2; Image not to use is skipped)');
  const d26 = sc.dirs[C + '/Registered images/2026/VA 2-222-222 Q1'];
  ok(d26 && d26.n === 5 && d26.o && d26.o.raw === 2 && d26.o.psd === 1 && !d26.o.xlsx && !d26.o.ini, 'Each folder read is written down with its photos and other files (2 RAW, 1 .psd; spreadsheets and desktop.ini not counted)');
  ok((sc.dirs[C + '/Registered images/2025/VA 2-111-111 Q4/Image not to use'] || {}).s === 'aside', 'A set-aside folder is written down as skipped, with why');
  ok((sc.dirs[C + '/Registered images/2026/Q2'] || {}).n === 0, 'An empty folder is written down with 0 photos');
  ok(!sc.inRec && sc.n === Object.values(sc.dirs).filter(d => !d.s).length, 'The folder list is kept beside the client, not in the record every page reads');
  // A photo that won't open, and a folder Drive can't open.
  await page.evaluate(async C => {
    const p = (await FC.DB.prefix('photos', 'd:' + C + '/')).find(x => /Need original/.test(x.folder)); p.skip = 'broken'; await FC.DB.put('photos', p);
    const c = (await FC.DB.all('clients'))[0]; c.badDirs = [{ rel: C + '/Registered images/2025/Shoot.', why: 'dot' }]; await FC.DB.put('clients', c);
  }, C);
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(2500);
  const b = await page.evaluate(() => document.getElementById('fdBasket').innerText);
  ok(/10 photos in \d+ folders/.test(b) && /1 folder can't be opened/.test(b), 'Your clients shows the photo count and the folder that can\'t be opened');
  await page.evaluate(C => ACTS.fdgo(C), C); await page.waitForTimeout(2500);
  const t = await page.evaluate(() => document.getElementById('fdCounts').innerText);
  ok(/10\s+Photos PageProof read/.test(t) && /1\s+Folder skipped on purpose/.test(t) && /1\s+Folder Google Drive can't open/.test(t) && /3\s+Files that aren't photos/.test(t), 'Five tiles: photos read, folders, skipped, can\'t open, other files');
  ok(/Read all the way through/.test(t) && /Read this client again/.test(t) && /Count in Google Drive and compare/.test(t), 'Last full read and the buttons are shown');
  const row = (re) => page.evaluate(re => { const r = [...document.querySelectorAll('#fdCountTable .r')].find(x => new RegExp(re).test(x.dataset.rel)); return r ? r.innerText.replace(/[▾▸]/g, '').replace(/\s+/g, ' ').trim() : ''; }, re);
  ok(/^Registered images 10\b/.test(await row('Registered images$')), 'The Registered images line adds up every folder (10)');
  ok(/5 .*2 RAW, 1 \.psd.*Read/.test(await row('2026/VA 2-222-222 Q1$')), 'A quarter shows its photos, its other files and ✓ Read');
  ok(/Empty/.test(await row('2026/Q2$')), 'An empty folder says Empty');
  ok(/Couldn't open.*dot or a space/.test(await row('2025/Shoot\\.$')), 'A folder Drive can\'t open shows in red in its place, with why');
  await page.evaluate(C => ACTS.fdcfold(C + '/Registered images/2025/VA 2-111-111 Q4'), C); await page.waitForTimeout(600);
  ok(/Skipped.*not to use.*Search anyway/.test(await row('Image not to use$')), 'A skipped folder shows the reason and Search anyway');
  ok(/1 won't open/.test(await row('Need original$')), 'Photos that won\'t open show on their folder');
  // Copy the list rows and the Windows address.
  const flat = await page.evaluate(C => fdcFlat(C), C);
  ok(flat[0][0] === 'Folder' && flat.some(r => /Q2$/.test(r[0]) && r[3] === 'Empty'), 'Copy the list / Download CSV rows have every folder with its status');
  await page.evaluate(() => ACTS.fdctip()); await page.waitForTimeout(400);
  ok(await page.evaluate(() => /H:\\Shared drives\\Client Photos\\15\. Group R-S\\Rita Stone - Ben\\Registered images/.test(document.querySelector('.fdctip').innerText)), 'Check it yourself in Windows gives the File Explorer address');
  // A new photo arrives in Drive: Count in Google Drive says 1 not read yet, Read again picks it up.
  await page.evaluate(async C => { let d = await RS_DB.get('handles', 'fcRoot'); for (const p of (C + '/Registered images/2026/VA 2-222-222 Q1').split('/')) d = await d.getDirectoryHandle(p); const f = await d.getFileHandle('new.jpg', { create: true }); const w = await f.createWritable(); await w.write('x'); await w.close(); }, C);
  await page.evaluate(C => ACTS.fdccmp(C), C); await page.waitForTimeout(2500);
  ok(/6 · \+1 not read yet/.test(await row('2026/VA 2-222-222 Q1$')) && /4 · skipped on purpose/.test(await row('Image not to use$')), 'Count in Google Drive shows +1 not read yet, and what skipped folders hold');
  await page.evaluate(C => ACTS.fdcread(C), C); await page.waitForTimeout(3500);
  ok(/^VA 2-222-222 Q1 6\b/.test(await row('2026/VA 2-222-222 Q1$')), 'Read this client again picks up the new photo');
  // Ben (2026-12-03): opening a folder on the left kept jumping the folder list back to the top.
  await page.setViewportSize({ width: 2533, height: 700 }); await page.evaluate(() => ACTS.fdgo('')); await page.waitForTimeout(1500);
  const tall = await page.evaluate(() => { const t = document.querySelector('.fdtree'); t.scrollTop = 9999; return t.scrollTop; });
  const last = await page.evaluate(() => { const b = [...document.querySelectorAll('.fdtree .chev')].filter(x => !x.classList.contains('none') && x.getAttribute('aria-expanded') === 'false').pop(); return b && b.dataset.v; });
  await page.evaluate(v => ACTS.fdtree(v), last); await page.waitForTimeout(1500);
  const after = await page.evaluate(() => document.querySelector('.fdtree').scrollTop);
  ok(tall > 50 && after >= tall - 5, 'Opening a folder on the left keeps the folder list where it was (' + tall + ' -> ' + after + ')');
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
