// Full check (2026-11-30): bugs found in the big bug and navigation check.
//  1. Reading the photo folders (the hourly look and the weekly check) kept a client's approved
//     accounts (Approve per account, 4.9). Before, every read dropped them, so an approved account's
//     posts came back as new copies.
//  2. A folder Google Drive can't open (here a name ending in a dot, which Windows can't open) is
//     remembered with why, Home says so, and the warning has no folder name in it.
//  3. A crash on a PageProof page is written in the diary with the file and line it happened in.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const r = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const ph = await root.getDirectoryHandle('Photos');
    const cl = await ph.getDirectoryHandle('Client A Media');
    await FC.setPicked(['Client A Media']);
    await FC.approveAccount({ key: 'instagram.com/someone', platform: 'instagram', handle: 'someone' }, 'Client A Media');
    const before = ((await FC.DB.get('clients', 'Client A Media')) || {}).licensedAcc || [];
    // A folder whose name ends in a dot can be made in the browser's own storage but is then
    // made unreadable by taking it away mid-read: pretend Drive says "not found" for it instead.
    const reg = await cl.getDirectoryHandle('Registered images');
    const y = await reg.getDirectoryHandle('2024', { create: true });
    await y.getDirectoryHandle('Shoot one.', { create: true });
    const proto = Object.getPrototypeOf(y);
    const orig = proto.entries;
    proto.entries = function () { if (/\.$/.test(this.name)) { const e = new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError'); return { [Symbol.asyncIterator]() { return { next: () => Promise.reject(e) }; } }; } return orig.call(this); };
    const res = await FC.scan({ full: true });
    proto.entries = orig;
    const after = ((await FC.DB.get('clients', 'Client A Media')) || {}).licensedAcc || [];
    const un = await FC.unreadFolders();
    const diary = await PP_GUARD.diary(1);
    return { res, before, after, un, warn: (diary.find(d => /could not read a folder/.test(d.place)) || {}).msg || '' };
  });
  ok(r.before.length === 1 && r.after.length === 1, 'Approved account kept after reading the folders (' + JSON.stringify(r.after) + ', scan ' + JSON.stringify(r.res) + ')');
  ok(r.un.length === 1 && r.un[0].why === 'dot' && /Shoot one\.$/.test(r.un[0].rel), 'The folder Drive could not open is remembered with why (' + JSON.stringify(r.un) + ')');
  ok(r.warn && !/Shoot one|Client A/.test(r.warn) && /dot or space/.test(r.warn), 'The warning says why and has no folder name (' + r.warn + ')');
  // 2026-12-10 (Ben): this warning lives on Clients › Client folders, not on Home.
  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  ok(!(await page.$('#jobUnread')), 'Home has no "can\'t open" line');
  await page.goto(url('app.html#folders')); await page.waitForTimeout(3000);
  const home = await page.evaluate(() => (document.getElementById('fdUnread') || {}).textContent || '');
  ok(/can't open one folder/.test(home) && /ends in a dot or a space/.test(home) && /2024 › Shoot one\./.test(home), 'Client folders says Google Drive can\'t open the folder and why (' + home.slice(0, 160) + ')');
  // 4. (2026-12-04, Ben's screenshot) A too-long address says how long it is and names the
  //    longest folder on the way; a new folder shows its own name, not just its client ID.
  const h2 = await page.evaluate(async () => {
    const c = await FC.DB.get('clients', 'Client A Media');
    const long = 'need photos - 1.2.90 - VA 2-000-000 - (Some song) - created in 1980 - 609 pics reg by Someone on 1.9.17';
    c.badDirs = [{ rel: 'Client A Media/Registered images/' + long + '/1-0000000000 - supp app filed', why: 'long', len: 271 }];
    await FC.DB.put('clients', c);
    await FC.DB.put('meta', [{ rel: 'New client 116', id: '116.', at: new Date().toISOString() }], 'newFolders');
    location.hash = '#help'; await new Promise(r => setTimeout(r, 400)); location.hash = '#home'; await new Promise(r => setTimeout(r, 2500));
    const out = { un: (document.getElementById('jobUnread') || {}).textContent || '', nf: (document.getElementById('jobNewFolders') || {}).textContent || '' };
    // 2026-12-09 (Ben): too-long folders are left out on purpose and listed on the client's page.
    state.phClient = 'Client A Media'; location.hash = '#photos'; await new Promise(r => setTimeout(r, 2500));
    out.left = (document.getElementById('photoLeftOut') || {}).textContent || '';
    return out;
  });
  ok(!h2.un, 'A too-long folder no longer warns on Home (' + h2.un.slice(0, 200) + ')');
  ok(/Folders left out \(1\)/.test(h2.left) && /need photos/.test(h2.left) && /longer than Chrome and Edge can open/.test(h2.left) && /about 271 letters/.test(h2.left), 'The client\'s page lists it under Folders left out with why (' + h2.left.slice(0, 300) + ')');
  ok(/New client 116 \(client ID 116\.\)/.test(h2.nf), 'A new folder shows its own name with the client ID (' + h2.nf.slice(0, 160) + ')');
  // 3. A crash names its file and line.
  await page.evaluate(() => { window.dispatchEvent(new ErrorEvent('error', { message: "Cannot set properties of null (setting 'textContent')", filename: location.origin + '/ui/fc-found.js', lineno: 812, colno: 5 })); window.dispatchEvent(new ErrorEvent('error', { message: 'Script error.', filename: 'https://example.com/x.js', lineno: 3 })); });
  await page.waitForTimeout(300);
  const d = await page.evaluate(async () => (await PP_GUARD.diary(1)).filter(x => /^Page crash/.test(x.place)).map(x => x.place));
  ok(d.includes('Page crash in fc-found.js:812') && d.includes('Page crash') && !d.some(p => /example/.test(p)), 'A page crash names its PageProof file and line, never a website (' + d.join(', ') + ')');
  await ctx.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
