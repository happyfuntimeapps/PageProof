// Clients › Client folders (#folders, 2026-12-01 picks 1, 2, 4, 6, 7, 8, 9, 11, 12, 13): the
// connection line, folders on the left and the open folder in the middle, "What gets searched",
// a client's own view (only Registered images is searched, year chips leave a year out), Your
// clients with "Can't find this folder" and Find it, the find box, nothing saved until Save
// changes (Undo changes puts it back), the folder-window drawing, and Change client folders.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const G = 'Client Photos/15. Group R-S';
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); await page.setViewportSize({ width: 2533, height: 1272 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async G => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const mk = async (d, node) => { for (const [k, v] of Object.entries(node)) { if (typeof v === 'string') { const f = await d.getFileHandle(k, { create: true }); const w = await f.createWritable(); await w.write(v); await w.close(); } else await mk(await d.getDirectoryHandle(k, { create: true }), v); } };
    const years = { '2025': { 'VA 2-111-111 Q1': { 'a.jpg': 'x' } }, '2026': { 'VA 2-222-222 Q1': { 'b.jpg': 'x' } } };
    await mk(top, { 'Client Photos': { '04. Group G-H': { 'Gina Hart - Ben': { 'Registered images': years } }, '15. Group R-S': {
      'Rita Stone - Ben': { 'client_info.txt': 'client_id: RSTONE\n', 'Registered images': years, 'Case Evidence': {} },
      'Ross Mill - Ben': { 'Registered images': years }, 'Sam Reed - Ben': { 'Registered images': years } } }, Office: {} });
    await FC.meta.set('picked', ['Client Photos/04. Group G-H/Gina Hart - Ben', G + '/Rita Stone - Ben', G + '/Old Client - Ben']);
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } });
    await RS_DB.put('handles', 'fcRoot', top);
  }, G);
  await page.reload(); await page.waitForTimeout(1000);
  // Clients and photos ⋯ menu goes to the new page.
  await page.evaluate(() => { location.hash = 'clients'; }); await page.waitForTimeout(1200);
  await page.click('[data-act="cmenu"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.querySelector('#clientMenu a[href="#folders"]')), 'Clients and photos ⋯ menu has Change client folders, going to the new page');
  await page.evaluate(() => { location.hash = 'folders'; }); await page.waitForTimeout(3000);
  const t = await page.evaluate(() => document.getElementById('view').innerText);
  ok(/Client folders/.test(t) && /Connected to H:\\Shared drives/.test(t), 'The page opens with one connection line saying where it is connected');
  ok(await page.evaluate(() => !!document.querySelector('#fdTree') && !!document.querySelector('#fdMain') && !!document.querySelector('#fdBasket')), 'Folders on the left, the open folder in the middle, Your clients on the right');
  await page.click(`#fdTree [data-act="fdgo"][data-v="${G}"]`); await page.waitForTimeout(1500);
  ok(await page.evaluate(G => { const r = document.querySelector(`#fdMain .r[data-rel="${G}/Rita Stone - Ben"]`); return r && /Registered images/.test(r.textContent) && r.querySelector('input').checked; }, G), 'A ticked client says what gets searched (Registered images)');
  ok(await page.evaluate(G => /Not ticked/.test(document.querySelector(`#fdMain .r[data-rel="${G}/Sam Reed - Ben"]`).textContent), G), 'An unticked client says Not ticked');
  // A ticked folder that is gone.
  const b = await page.evaluate(() => document.getElementById('fdBasket').innerText);
  ok(/Can't find this folder/.test(b) && /Old Client - Ben/.test(b), 'A ticked folder that was renamed or moved shows "Can\'t find this folder"');
  ok(await page.evaluate(() => !document.getElementById('fdSave')), 'No Save bar before anything changes');
  // Tick a client: nothing saved yet, Undo puts it back.
  await page.click(`[data-act="fdpk"][data-v="${G}/Sam Reed - Ben"]`); await page.waitForTimeout(600);
  ok(await page.evaluate(() => { const s = document.getElementById('fdSave'); return s && /\+ 1 client/.test(s.textContent); }), 'Ticking shows the Save bar with + 1 client');
  ok(await page.evaluate(async () => !(await FC.picked()).some(p => /Sam Reed/.test(p))), 'Nothing is saved before Save changes');
  await page.click('[data-act="fdundo"]'); await page.waitForTimeout(600);
  ok(await page.evaluate(G => !document.getElementById('fdSave') && !document.querySelector(`[data-act="fdpk"][data-v="${G}/Sam Reed - Ben"]`).checked, G), 'Undo changes puts the ticks back and hides the bar');
  // Open a ticked client: only Registered images is searched; a year chip leaves a year out.
  await page.click(`#fdMain [data-act="fdgo"][data-v="${G}/Rita Stone - Ben"]`); await page.waitForTimeout(2000);
  const ins = await page.evaluate(() => document.getElementById('fdMain').innerText);
  ok(/The other folders are not searched, unless you switch them on below/.test(ins) && /Case Evidence/.test(ins) && /RSTONE/.test(ins), 'The client view says only Registered images is searched, shows Case Evidence as not searched and the client ID');
  await page.click(`.fdyears [data-act="fdflip"][data-v="${G}/Rita Stone - Ben/Registered images/2025"]`); await page.waitForTimeout(500);
  ok(await page.evaluate(() => /1 of 2 years/.test(document.getElementById('fdMain').innerText) && /folder switched/.test(document.getElementById('fdSave').innerText)), 'Clicking a year leaves it out and the Save bar counts it');
  // Find a client in every folder.
  await page.fill('#fdQ', 'mill'); await page.waitForTimeout(2500);
  ok(await page.evaluate(G => !!document.querySelector(`#fdMain .r[data-rel="${G}/Ross Mill - Ben"] .fdmark`), G), 'The find box finds a client by part of its name, with the letters marked');
  await page.click(`[data-act="fdpk"][data-v="${G}/Ross Mill - Ben"]`); await page.waitForTimeout(500);
  // Save.
  await page.click('[data-act="fdsave"]'); await page.waitForTimeout(3000);
  const saved = await page.evaluate(async () => ({ p: await FC.picked(), u: await FC.unpicked(), c: (await FC.DB.all('clients')).map(c => c.name + ':' + c.searching) }));
  ok(saved.p.some(p => /Ross Mill/.test(p)) && saved.u.some(u => /Rita Stone - Ben\/Registered images\/2025$/.test(u)), 'Save changes saves the new client and the left-out year ' + JSON.stringify(saved.p));
  ok(saved.c.includes('Ross Mill - Ben:true'), 'A newly ticked client starts searching ' + JSON.stringify(saved.c));
  ok(await page.evaluate(() => !document.getElementById('fdSave')), 'After saving the bar goes away');
  // The drawing of the folder window.
  await page.click('[data-act="fdguide"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => { const g = document.getElementById('fdGuide'); return g && /Google Drive \(H:\)/.test(g.innerText) && /Select Folder/.test(g.innerText); }), 'Change top folder first shows the 3 clicks in the Windows folder window');
  await page.click('[data-act="fdguideclose"]'); await page.waitForTimeout(300);
  // Find it on the missing folder searches for its name.
  await page.click('[data-act="fdfindit"]'); await page.waitForTimeout(1200);
  ok(await page.evaluate(() => /Folders named\s*“Old Client”/.test(document.getElementById('fdMain').innerText)), 'Find it looks for the missing folder by its name');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
