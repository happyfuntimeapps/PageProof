// 2026-12-10: a client_info.txt that holds the client's NUMBER (client_id=5555) made the client
// show as "5555" in Clients and photos. A number never names a client: the folder does. Clients
// older versions saved under the number join the named client by themselves (on/off, priority,
// photos, copies), and a client_id with letters still names the client. Made-up folders only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const top = await root.getDirectoryHandle('Shared drives', { create: true });
    const grp = await top.getDirectoryHandle('12. Group J', { create: true });
    const file = async (d, n, text) => { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(text || 'x'); await w.close(); };
    const dir = (d, n) => d.getDirectoryHandle(n, { create: true });
    // Sample Person: number in client_info.txt, photos in Registered image folders.
    const a = await dir(grp, 'Sample Person');
    await file(a, 'client_info.txt', 'client_id=5555');
    const reg = await dir(a, 'Registered image folders');
    await file(await dir(await dir(reg, '2026'), '1st quarter reg'), 'a1.jpg');
    // Named Client: client_id with letters still names the client.
    const b = await dir(grp, 'Named Folder');
    await file(b, 'client_info.txt', 'client_id=Named Client');
    await file(await dir(b, '2026'), 'b1.jpg');
    // Group folder holding a client further down whose client_info.txt is a number.
    const g = await dir(grp, 'Group Shoots');
    await file(await dir(g, '2026'), 'g1.jpg');
    const sub = await dir(g, 'Other Person');
    await file(sub, 'client_info.txt', 'client_id=777');
    await file(await dir(sub, '2025'), 'o1.jpg');
    await RS_DB.put('handles', 'fcRoot', top);
    await FC.meta.set('picked', ['12. Group J/Sample Person', '12. Group J/Named Folder', '12. Group J/Group Shoots']);
    await chrome.storage.local.set({ fcDrive: { label: 'G:\\Shared drives', done: true } });
    // What older versions saved: the clients under their numbers, with a photo and a copy.
    await FC.DB.put('clients', { name: '5555', searching: true, priority: true, photos: 1, licensed: ['ok-site.com'], scanned: '2026-12-01T00:00:00Z' });
    await FC.DB.put('clients', { name: '777', searching: false, priority: false, photos: 1, licensed: [], from: 'Group Shoots' });
    const pid = 'd:12. Group J/Sample Person/Registered image folders/2026/1st quarter reg/a1.jpg';
    await FC.DB.put('photos', { id: pid, client: '5555', name: 'a1.jpg', rel: pid.slice(2), year: 2026, quarter: 1, searches: 4, flag: '', copies: 1 });
    await FC.DB.put('copies', { id: pid + '|x.com/p', photo: pid, client: '5555', url: 'https://x.com/p', site: 'x.com', status: 'new' });
    const oid = 'd:12. Group J/Group Shoots/Other Person/2025/o1.jpg';
    await FC.DB.put('photos', { id: oid, client: '777', name: 'o1.jpg', rel: oid.slice(2), year: 2025, searches: 2, flag: '', copies: 1 });
    await FC.DB.put('copies', { id: oid + '|y.com/p', photo: oid, client: '777', url: 'https://y.com/p', site: 'y.com', status: 'new' });
    const folders = await FC.clientFolders();
    await FC.scan({ full: true });
    const clients = (await FC.DB.all('clients')).map(c => c.name).sort();
    const A = await FC.DB.get('clients', 'Sample Person'), O = await FC.DB.get('clients', 'Other Person');
    const photos = await FC.DB.all('photos');
    return { folders: folders.map(f => f.name).sort(), clients, A, O,
      p: photos.find(p => p.id === pid), o: photos.find(p => p.id === oid),
      cp: await FC.DB.get('copies', pid + '|x.com/p'), co: await FC.DB.get('copies', oid + '|y.com/p'),
      named: photos.filter(p => p.client === 'Named Client').length,
      id: [FC.idOnly('5555'), FC.idOnly('VA-123'), FC.idOnly('Jamie K'), FC.idOnly('')] };
  });
  ok(JSON.stringify(r.folders) === '["Group Shoots","Named Client","Sample Person"]', 'a number in client_info.txt does not name the client, the folder does; letters still name it: ' + r.folders.join(', '));
  ok(!r.clients.includes('5555') && !r.clients.includes('777'), 'no client is called by a number any more: ' + r.clients.join(', '));
  ok(r.A && r.A.searching === true && r.A.priority === true && r.A.licensed.includes('ok-site.com'), 'the number-named client\'s on/off, priority and approved sites moved to the named client');
  ok(r.p && r.p.client === 'Sample Person' && r.p.searches === 4 && r.cp && r.cp.client === 'Sample Person', 'its photos keep their search history and its copies move to the named client');
  ok(r.o && r.o.client === 'Other Person' && r.co && r.co.client === 'Other Person' && r.O && r.O.searching === false, 'a client further down named by a number is called by its folder, its photo, copy and on/off moved over');
  ok(r.named === 1, 'a client_id with letters still names the client\'s photos');
  ok(r.id.join() === 'true,false,false,false', 'only a client_id with no letters counts as a number: ' + r.id.join());
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close();
  process.exit(fails ? 1 : 0);
})();
