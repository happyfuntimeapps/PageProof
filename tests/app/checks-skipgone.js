// Photos skipped as "moved or deleted" (2026-12-23, Ben's list went from 106 to 141 in one afternoon).
//  1. One "not found" from Google Drive while the photo is there: it is opened on the second look, not skipped.
//  2. Listed by Drive but it won't open: tried again later, and after 3 tries (or at once when the
//     address is too long for Windows) it says so instead of "moved or deleted".
//  3. Really gone: skipped as before.
//  4. A photo that is in its folder again goes back to the line with the next read, and one that was
//     never searched doesn't count as searched.
//  5. A photo that was skipped at its old address and found at a new one is searched again.
//  6. Every work day the skipped ones are looked for again. The really gone ones stay on the list.
//  7. "Stop searching this photo" never puts a photo on this list.
//  9. The recheck puts an old wrong reason right (2026-12-24: Ben's photo was "definitely in Drive").
// 10. The short drive letter (S:): photos and folders with too long an address are read through it.
// 11. A photo that can't be opened costs almost no search time, and no place in the daily batch.
//  8. The Skipped photos page shows the new reason, and only when there is one.
process.env.NP = 60; process.env.NC = 20;
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const r = await page.evaluate(async () => {
    const out = {}, root = await (await navigator.storage.getDirectory()).getDirectoryHandle('Photos');
    const c = new OffscreenCanvas(320, 240), g = c.getContext('2d'); for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${i * 47},80%,50%)`; g.fillRect((i * 53) % 300, (i * 31) % 220, 60, 40); }
    const jpg = await c.convertToBlob({ type: 'image/jpeg' });
    const dirOf = async (rel, create) => { let d = root; for (const x of rel.split('/')) d = await d.getDirectoryHandle(x, { create }); return d; };
    const put = async rel => { const p = rel.split('/'), n = p.pop(); const w = await (await (await dirOf(p.join('/'), true)).getFileHandle(n, { create: true })).createWritable(); await w.write(jpg); await w.close(); };
    const drop = async rel => { const p = rel.split('/'), n = p.pop(); await (await dirOf(p.join('/'))).removeEntry(n); };
    const B = 'Client A Media/Registered images/2023/Sample shoot/', id = n => 'd:' + B + n, get = n => FC.DB.get('photos', id(n));
    const NAMES = ['blip.jpg', 'odd.jpg', 'gone.jpg', 'moves.jpg', 'old.jpg', 'daily.jpg', 'stop.jpg'];
    for (const n of NAMES) await put(B + n);
    await FC.setPicked(['Client A Media']);
    const read = () => FC.scan({ full: true });
    await read();
    out.found = (await Promise.all(NAMES.map(get))).every(Boolean);
    const F = FileSystemDirectoryHandle.prototype, orig = F.getFileHandle; let no = {};
    F.getFileHandle = function (n, o) { if (no[n] > 0) { no[n]--; return Promise.reject(new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError')); } return orig.call(this, n, o); };
    const kinds = async () => Object.fromEntries((await FC.skipped()).filter(x => x[0].startsWith('d:' + B)).map(x => [x[1], x[3]]));
    const later = async n => { const p = await get(n); if (p.softAt) { p.softAt -= 2 * 3600000; await FC.DB.put('photos', p); } };
    const once = async n => { const x = await FC.readPhoto(await get(n)); return x.error ? (x.soft ? 'later' : 'skipped') : 'opened'; };
    // 1
    no = { 'blip.jpg': 1 }; out.blip = [await once('blip.jpg'), (await kinds())['blip.jpg'] || ''];
    // 2
    no = { 'odd.jpg': 99 }; out.odd = [await once('odd.jpg'), await once('odd.jpg'), await once('odd.jpg')]; await later('odd.jpg'); out.odd.push(await once('odd.jpg')); await later('odd.jpg'); out.odd.push(await once('odd.jpg'), (await kinds())['odd.jpg'] || '');
    const long = 'Client A Media/Registered images/2023/' + 'A long folder name '.repeat(6).trim() + '/' + 'Another long one '.repeat(6).trim() + '/far.jpg';
    await put(long); await read(); no['far.jpg'] = 99;
    const far = await FC.readPhoto(await FC.DB.get('photos', 'd:' + long)); out.far = [!!far.soft, (await FC.DB.get('photos', 'd:' + long)).skip || ''];
    // 9: skipped by an older version as "moved or deleted" while Drive still lists it
    const oldMark = async pid => { const p = await FC.DB.get('photos', pid); p.skip = 'gone'; p.unreadable = 'old'; await FC.DB.put('photos', p); await FC.meta.set('skipped', [...(await FC.skipped()).filter(x => x[0] !== pid), [pid, p.name, p.client, 'gone', '2026-12-20T10:00:00.000Z']]); };
    await oldMark('d:' + long); await oldMark(id('gone.jpg')); await oldMark(id('blip.jpg')); await drop(B + 'gone.jpg'); no['blip.jpg'] = 99;
    out.look9 = await FC.goneLook(); { const l = await FC.skipped(), k = x => (l.find(y => y[0] === x) || [])[3]; out.nine = [k('d:' + long), (await FC.DB.get('photos', 'd:' + long)).skip, k(id('blip.jpg')), k(id('gone.jpg'))]; }
    await put(B + 'gone.jpg'); { const p = await get('gone.jpg'); delete p.skip; delete p.unreadable; await FC.DB.put('photos', p); }
    no = {};
    // 3
    { const p = await get('old.jpg'); p.searches = 2; p.lastSearched = '2026-11-02T10:00:00.000Z'; await FC.DB.put('photos', p); }
    for (const n of ['gone.jpg', 'moves.jpg', 'old.jpg', 'daily.jpg']) { await drop(B + n); out['g_' + n] = await once(n); }
    out.kinds3 = await kinds();
    // 7
    { const p = await get('stop.jpg'); p.stopped = new Date().toISOString(); await FC.DB.put('photos', p); }
    // 6: back in its folder, but no folder read happens (an older year): the daily look finds it
    await put(B + 'daily.jpg');
    out.look = FC.goneLook ? await FC.goneLook() : null; { const p = await get('daily.jpg'); out.daily = [p.skip || '', FC.searchedOnce(p)]; } out.kinds6 = await kinds();
    // 4
    await put(B + 'old.jpg'); await put(B + 'blip2.jpg'); await read();
    { const p = await get('old.jpg'); out.old = [p.skip || '', !!p.unreadable, p.lastSearched]; }
    await put(B + 'gone.jpg'); await read();
    { const p = await get('gone.jpg'); out.never = [p.skip || '', !!p.unreadable, FC.searchedOnce(p), !!p.gone]; }
    out.kinds4 = await kinds();
    // 5: long known, then moved to another folder
    { const p = await get('moves.jpg'); p.added = 1; await FC.DB.put('photos', p); }
    await put('Client A Media/Registered images/2023/New home/moves.jpg'); out.scan5 = await read();
    { const all = (await FC.DB.all('photos')).filter(p => p.name === 'moves.jpg'); out.moved = all.map(p => [p.folder.split('/').pop(), p.skip || '', !!p.unreadable, !!p.gone, FC.searchedOnce(p)]); }
    out.kinds = await kinds();
    F.getFileHandle = orig;
    return out;
  });
  ok(r.found, 'The test photos are read from the folder');
  ok(r.blip[0] === 'opened' && !r.blip[1], '1. One "not found" while the photo is there: opened, not skipped (' + r.blip + ')');
  ok(r.odd.join() === 'later,later,later,later,skipped,blocked', '2. In the folder but it never opens: 3 tries an hour apart, then it says it can\'t be opened (' + r.odd + ')');
  ok(!r.far[0] && r.far[1] === 'blocked', '2. An address too long for Windows says so at once (' + r.far + ')');
  ok(r.nine.join() === 'blocked,blocked,blocked,gone' && r.look9.still >= 2, '9. The recheck puts the reason right: still listed by Drive is not "moved or deleted", really gone stays (' + r.nine + ', ' + JSON.stringify(r.look9) + ')');
  ok(['gone.jpg', 'moves.jpg', 'old.jpg', 'daily.jpg'].every(n => r['g_' + n] === 'skipped' && r.kinds3[n] === 'gone'), '3. Really gone photos are still skipped as moved or deleted (' + JSON.stringify(r.kinds3) + ')');
  ok(r.look && r.look.back >= 1 && !r.daily[0] && !r.daily[1] && !r.kinds6['daily.jpg'], '6. The daily look puts a photo that is there back in the line, as never searched (' + JSON.stringify([r.look, r.daily]) + ')');
  ok(r.kinds6['gone.jpg'] === 'gone' && r.kinds6['old.jpg'] === 'gone', '6. The really gone ones stay on the list');
  ok(!r.old[0] && !r.old[1] && r.old[2] === '2026-11-02T10:00:00.000Z' && !r.kinds4['old.jpg'], '4. Back in its folder: searched again, with its real last search date (' + r.old + ')');
  ok(!r.never[0] && !r.never[1] && !r.never[2] && !r.never[3] && !r.kinds4['gone.jpg'], '4. A photo that was never searched is not counted as searched (' + r.never + ')');
  ok(r.moved.length === 1 && r.moved[0][0] === 'New home' && !r.moved[0][1] && !r.moved[0][2] && !r.moved[0][3] && !r.moved[0][4] && !r.kinds['moves.jpg'], '5. Found at its new address: one photo, back in the line (' + JSON.stringify([r.moved, r.scan5]) + ')');
  ok(!r.kinds['stop.jpg'], '7. Stop searching a photo does not put it on the skipped list');

  // 10. The short drive letter: a second folder handle that holds the same folders. The long way in never opens.
  const d = await page.evaluate(async () => {
    const top = await navigator.storage.getDirectory(), root = await top.getDirectoryHandle('Photos'), S = await top.getDirectoryHandle('S', { create: true });
    const c = new OffscreenCanvas(200, 150); c.getContext('2d').fillRect(0, 0, 90, 60); const jpg = await c.convertToBlob({ type: 'image/jpeg' });
    const REL = 'Client A Media/Registered images/2022/', DIRS = [REL + 'Shoot one', REL + 'Too long a folder'];
    for (const t of [root, S]) for (const r of DIRS) { let x = t; for (const p of r.split('/')) x = await x.getDirectoryHandle(p, { create: true }); const w = await (await x.getFileHandle('door ' + r.split('/').pop() + '.jpg', { create: true })).createWritable(); await w.write(jpg); await w.close(); }
    const F = FileSystemDirectoryHandle.prototype, of = F.getFileHandle, oe = F.entries, NF = () => new DOMException('not found', 'NotFoundError');
    const viaS = async h => (await S.resolve(h)) !== null;
    F.getFileHandle = async function (n, o) { if (/^door /.test(n) && !(await viaS(this))) throw NF(); return of.call(this, n, o); };
    F.entries = function () { const me = this; if (me.name !== 'Too long a folder') return oe.call(me); return (async function* () { if (!(await viaS(me))) throw NF(); yield* oe.call(me); })(); };
    { let x = root; for (const p of DIRS[0].split('/')) x = await x.getDirectoryHandle(p); await x.getFileHandle('notes.txt', { create: true }); }   // an empty list would prove nothing
    const id1 = 'd:' + DIRS[0] + '/door Shoot one.jpg', id2 = 'd:' + DIRS[1] + '/door Too long a folder.jpg', out = {};
    await FC.scan({ full: true });
    { const p = await FC.DB.get('photos', id1); p.softNo = 2; p.softAt = 1; const x = await FC.readPhoto(p); out.before = [!!x.error, (await FC.DB.get('photos', id1)).skip, !!(await FC.DB.get('photos', id2)), await FC.doorState()]; }
    window.showDirectoryPicker = async () => root; out.same = (await FC.pickDoor()).error;
    window.showDirectoryPicker = async () => top.getDirectoryHandle('Other', { create: true }); out.other = (await FC.pickDoor()).error;
    window.showDirectoryPicker = async () => S; out.pick = await FC.pickDoor(); out.state = await FC.doorState();
    { const p = await FC.DB.get('photos', id1); out.line = [p.skip || '', p.retry]; const x = await FC.readPhoto(p); out.opened = !x.error; out.use = await FC.doorUse(); }
    await FC.scan({ full: true }); out.folder = !!(await FC.DB.get('photos', id2)); out.unread = (await FC.unreadFolders()).length;
    // A second letter, for the first folder only (R: = one shared drive): used first, S: stays.
    { const R = await S.getDirectoryHandle('Client A Media'); window.showDirectoryPicker = async () => R; const got = []; const og = F.getDirectoryHandle;
      F.getDirectoryHandle = async function (n, o) { got.push(this.name + '>' + n); return og.call(this, n, o); };
      out.two = [(await FC.pickDoor()).ok, (await RS_DB.get('handles', 'fcDoor')).list.map(x => x.pre).sort().join('|'), (await RS_DOCS.photoHandles()).length >= 3];
      got.length = 0; out.deep = !(await FC.readPhoto(await FC.DB.get('photos', id1))).error && !got.includes('S>Client A Media'); F.getDirectoryHandle = og; }
    { let x = root; for (const p of DIRS[0].split('/')) x = await x.getDirectoryHandle(p); await x.removeEntry('door Shoot one.jpg'); let y = S; for (const p of DIRS[0].split('/')) y = await y.getDirectoryHandle(p); await y.removeEntry('door Shoot one.jpg'); }
    { const x = await FC.readPhoto(await FC.DB.get('photos', id1)); out.gone = [!!x.error, (await FC.DB.get('photos', id1)).skip]; }
    await FC.dropDoor(); out.end = await FC.doorState(); F.getFileHandle = of; F.entries = oe;
    return out;
  });
  ok(d.before.join() === 'true,blocked,false,none', '10. Without the short letter: the photo can\'t be reached and the too long folder is not read (' + d.before + ')');
  ok(d.same === 'same' && d.other === 'other', '10. The photos folder itself, or a folder without the clients, is refused (' + [d.same, d.other] + ')');
  ok(d.pick.ok && d.pick.n >= 1 && d.state === 'granted' && d.line.join() === ',1' && d.opened, '10. Connected: the photo goes to the front of the line and opens (' + JSON.stringify([d.pick, d.state, d.line, d.opened]) + ')');
  ok(d.use && d.use.back === d.pick.n && d.use.reads >= 1 && d.use.at > 0, '10. The support details can say when it was connected and how often it was used (' + JSON.stringify(d.use) + ')');
  ok(d.folder && !d.unread, '10. A folder with too long an address is read through it too, at the same address (' + [d.folder, d.unread] + ')');
  ok(d.two.join() === 'true,|Client A Media,true' && d.deep, '10. A second letter for one shared drive is added to the first and used first (' + JSON.stringify([d.two, d.deep]) + ')');
  ok(d.gone.join() === 'true,gone' && d.end === 'none', '10. A photo that is really gone still says so. The letter can be let go (' + [d.gone, d.end] + ')');

  // 11. A photo that can't be opened costs almost nothing.
  const run = await ctx.newPage(); await run.addInitScript(() => { window.close = () => {}; });
  await run.goto(url('runner.html')); await run.waitForTimeout(1500);
  const e = await run.evaluate(async () => {
    S.ticking = true;                                    // only this check runs steps
    const out = {}, was = await FC.keep(); await FC.setKeep({ ...was, on: true, hours: 'always', weekdays: false, perDay: 50 });
    const ids = Array.from({ length: 200 }, (_, i) => ({ id: 'x' + i, name: 'x' + i + '.jpg', client: 'Client A' }));
    const real = [FC.next, FC.readPhoto, RS_JOB.create, RS_JOB.queue, FC.driveState, RCLOCK.after];
    let mode = 'hard', made = 0;
    FC.next = async (n, skip) => ids.filter(p => !skip.has(p.id)).slice(0, n);
    FC.readPhoto = async p => mode === 'soft' ? { error: 'x', soft: true } : +p.id.slice(1) < 120 ? { error: 'too long' } : { name: p.name, fcId: p.id };
    RS_JOB.create = async pics => { made = pics.length; return null; }; RS_JOB.queue = async () => {}; FC.driveState = async () => 'granted';
    const batch = async m => { mode = m; made = 0; await chrome.storage.local.set({ fcFiftyWant: Date.now() }); await fiftyWanted(); return made; };
    out.batch = await batch('hard'); out.soft = await batch('soft');
    await chrome.storage.local.remove(['fcFiftyWant', 'fcHold']);
    const waits = []; RCLOCK.after = ms => { waits.push(ms); return 0; };
    mode = 'hard'; S.skip.clear(); await step(); out.next = waits.splice(0).includes(1500); out.tried = S.skip.has('x0');
    mode = 'soft'; S.skip.clear(); await step(); out.nextSoft = waits.includes(1500);
    [FC.next, FC.readPhoto, RS_JOB.create, RS_JOB.queue, FC.driveState, RCLOCK.after] = real;
    await FC.setKeep(was);
    return out;
  });
  await run.close();
  ok(e.batch === 50 && e.soft === 0, '11. The daily batch still gets its 50 photos when 120 in front can\'t be opened, and stops when Drive doesn\'t answer (' + JSON.stringify(e) + ')');
  ok(e.tried && e.next && !e.nextSoft, '11. Keep searching goes on to the next photo right away after a skipped one, not when Drive is away');

  await page.goto(url('app.html#skipped')); await page.reload(); await page.waitForSelector('#skipCards, #skipEmpty');
  await page.evaluate(async () => { await FC.meta.set('skipped', [['d:Client A Media/a.jpg', 'a.jpg', 'Client A', 'gone', new Date().toISOString()]]); render(true); }); await page.waitForTimeout(700);
  const a = await page.evaluate(() => !!document.querySelector('#skipCard-blocked'));
  await page.evaluate(async () => { await FC.meta.set('skipped', [['d:Client A Media/b.jpg', 'b.jpg', 'Client A', 'blocked', new Date().toISOString()], ['d:Client A Media/a.jpg', 'a.jpg', 'Client A', 'gone', new Date().toISOString()]]); render(true); }); await page.waitForTimeout(700);
  const bar = () => page.evaluate(() => { const b = document.querySelector('#skipDoor'); return b ? b.dataset.state + ' ' + b.textContent : ''; });
  await page.evaluate(() => { PP_OS.win = true; render(true); }); await page.waitForTimeout(700);
  const winBar = await bar();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-bar.png') });
  const saved = await page.evaluate(async () => {
    const was = api.downloads.download; let got = null; api.downloads.download = async o => { got = o; return 1; };
    document.querySelector('[data-act="skdoorget"]').click(); await new Promise(r => setTimeout(r, 300)); api.downloads.download = was; return got;
  });
  await page.click('.skr[data-id="d:Client A Media/b.jpg"] .kn1'); await page.waitForSelector('#skipPanel');
  const b = await page.evaluate(() => ({ card: (document.querySelector('#skipCard-blocked') || {}).textContent || '', panel: document.querySelector('#skipPanel').textContent }));
  ok(!a && /260 letters/.test(b.card) && /Use a short drive letter/.test(b.panel) && /Every work day/.test(b.panel), '8. The new reason has its own card and steps, only when there is one');
  const cmd = require('fs').readFileSync(require('path').join(__dirname, '../../tools/windows/PageProof-short-drive.cmd'), 'latin1');
  ok(saved && saved.filename === 'PageProof-short-drive.cmd' && /\/PageProof-short-drive\.cmd$/.test(saved.url), '10. "Get the file" saves the file, it does not open it as text (' + JSON.stringify(saved) + ')');
  ok(!/[^\r]\n/.test(cmd) && /^@echo off\r\n/.test(cmd), '10. The file has Windows line endings');
  ok(/^none /.test(winBar) && /Get the file/.test(winBar) && /Connect the short drive letter/.test(winBar), '10. On Windows the page offers the short drive letter in two steps');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  ok(!errs.length, 'No page errors (' + errs.join(' | ') + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All good'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERROR', e); process.exit(1); });
