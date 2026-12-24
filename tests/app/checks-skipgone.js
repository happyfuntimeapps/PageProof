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

  await page.goto(url('app.html#skipped')); await page.reload(); await page.waitForSelector('#skipCards, #skipEmpty');
  await page.evaluate(async () => { await FC.meta.set('skipped', [['d:Client A Media/a.jpg', 'a.jpg', 'Client A', 'gone', new Date().toISOString()]]); render(true); }); await page.waitForTimeout(700);
  const a = await page.evaluate(() => !!document.querySelector('#skipCard-blocked'));
  await page.evaluate(async () => { await FC.meta.set('skipped', [['d:Client A Media/b.jpg', 'b.jpg', 'Client A', 'blocked', new Date().toISOString()], ['d:Client A Media/a.jpg', 'a.jpg', 'Client A', 'gone', new Date().toISOString()]]); render(true); }); await page.waitForTimeout(700);
  await page.click('.skr[data-id="d:Client A Media/b.jpg"] .kn1'); await page.waitForSelector('#skipPanel');
  const b = await page.evaluate(() => ({ card: (document.querySelector('#skipCard-blocked') || {}).textContent || '', panel: document.querySelector('#skipPanel').textContent }));
  ok(!a && /260 letters/.test(b.card) && /Shorten a long folder name/.test(b.panel) && /Every work day/.test(b.panel), '8. The new reason has its own card and steps, only when there is one');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  ok(!errs.length, 'No page errors (' + errs.join(' | ') + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All good'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERROR', e); process.exit(1); });
