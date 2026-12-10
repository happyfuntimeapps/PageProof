// Smart big shoots (2026-12-03, Ben): a shoot of 100+ photos is sorted into look-alike sets. One
// lead frame per set and every likely frame (edited, captioned, rated, picked...) are searched;
// the other frames rest (one quick look a year). A copy found wakes its set.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(() => chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } }));
  // 1. file info from the start of a JPEG (EXIF Software, XMP rating, IPTC caption)
  const info = await page.evaluate(() => {
    const seg = (mk, bytes) => [0xFF, mk, (bytes.length + 2) >> 8, (bytes.length + 2) & 255, ...bytes];
    const str = s => [...s].map(c => c.charCodeAt(0));
    // EXIF: II*, IFD0 at 8 with one entry: Software (0x0131) ASCII, 22 bytes at offset 26
    const sw = 'Adobe Lightroom 13.0\0\0';
    const tiff = [0x49, 0x49, 0x2A, 0, 8, 0, 0, 0, 1, 0, 0x31, 0x01, 2, 0, sw.length, 0, 0, 0, 26, 0, 0, 0, 0, 0, 0, 0, ...str(sw)];
    const exif = seg(0xE1, [...str('Exif\0\0'), ...tiff]);
    const xmp = seg(0xE1, str('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta><rdf:Description xmp:Rating="4"/></x:xmpmeta>'));
    const iptc = seg(0xED, [...str('Photoshop 3.0\0'), 0x1C, 0x02, 0x78, 0, 12, ...str('Runner at 5K')]);
    const buf = new Uint8Array([0xFF, 0xD8, ...exif, ...xmp, ...iptc, 0xFF, 0xDA, 0, 2]).buffer;
    return { ...FC.fileInfo(buf), plain: FC.fileInfo(new Uint8Array([0xFF, 0xD8, 0xFF, 0xDA, 0, 2]).buffer) };
  });
  ok(/Lightroom/.test(info.app || ''), 'File info: the editing app is read (' + info.app + ')');
  ok(info.rate === 4, 'File info: the star rating is read');
  ok(info.cap === 1, 'File info: the caption is read');
  ok(!info.plain.app && !info.plain.cap && !info.plain.rate, 'A plain camera file has no signs');
  // 2. a made-up client with a 150-frame shoot (5 moments of 30 frames) and a 10-photo folder
  const r = await page.evaluate(async () => {
    const dir = 'd:Client Photos/BIG - Ben/Registered images/2026/Q4/11.14.26 Race/', small = 'd:Client Photos/BIG - Ben/Registered images/2026/Q3/';
    await FC.DB.put('clients', { name: 'BIG', searching: true, priority: false, photos: 160, licensed: [] });
    const bases = [0x12345678, 0x9abcdef0, 0x0f1e2d3c, 0x55aa55aa, 0x33cc33cc].map(x => [x >>> 0, (x ^ 0x0ff0f00f) >>> 0]);
    const hex = n => (n >>> 0).toString(16).padStart(8, '0');
    const ps = [];
    for (let s = 0; s < 5; s++) for (let f = 0; f < 30; f++) {
      const i = s * 30 + f + 1, name = 'DSC_' + String(4000 + i) + '.jpg';
      const a = bases[s][0] ^ (f % 3 ? (1 << (f % 7)) : 0), b = bases[s][1] ^ (f % 4 ? (1 << (f % 5)) : 0);
      const p = { id: dir + name, name, rel: dir.slice(2) + name, folder: dir.slice(2, -1), client: 'BIG', year: 2026, quarter: 4, order: 202604, look: hex(a) + hex(b), lookV: 2, infoV: FC.INFO_V, info: {}, lum: 120, sharp: 10 + (f % 5) };
      if (s === 1 && f === 4) p.info = { app: 'Adobe Photoshop Lightroom Classic 13.0' };
      if (s === 2 && f === 9) p.info = { cap: 1 };
      ps.push(p);
    }
    for (let i = 1; i <= 10; i++) { const name = 'Fair_' + i + '.jpg'; ps.push({ id: small + name, name, rel: small.slice(2) + name, folder: small.slice(2, -1), client: 'BIG', year: 2026, quarter: 3, order: 202603 }); }
    await FC.DB.putMany('photos', ps);
    const v = await FC.sortShoots(true);
    const all = await FC.DB.all('photos'), cl = await FC.DB.get('clients', 'BIG');
    const rest = all.filter(p => FC.resting(p, cl));
    FC.resetQueue(); await FC.buildQueue();
    const line = await FC.next(200, new Set(), { first: true });
    const edited = all.find(p => /4035/.test(p.name));
    const ko = {}; for (const p of all) if (p.keepOn) ko[p.keepOn] = (ko[p.keepOn] || 0) + 1;
    return { v, ko, rest: rest.length, small: all.filter(p => /Fair_/.test(p.name) && FC.resting(p, cl)).length, line: line.length, lineRest: line.filter(p => FC.resting(p, cl)).length, firstLikely: !!FC.likelyOf(line[0]).length,
      leadIsEdited: edited && edited.bigSet === edited.id, editedWhy: edited && FC.likelyOf(edited), plan: FC.plan(rest[0], cl), cover: (await FC.coverage()).first };
  });
  const s = r.v.shoots[0] || {};
  ok(r.v.shoots.length === 1, 'One big shoot found (the 10-photo folder is not big)');
  ok(s.sets === 5, 'The shoot is sorted into 5 look-alike sets (' + s.sets + ')');
  ok(r.rest + (r.ko.unlike || 0) >= 140 && r.rest + (r.ko.unlike || 0) <= 145, 'About 143 frames are not leads (' + r.rest + ' rest + ' + (r.ko.unlike || 0) + ' searched by the safety rules)');
  ok(r.ko.unlike === 30 && !r.ko.small && !r.ko.curated, 'Safety rules: a moment grouped with a lead it is under 90% like is searched too (' + JSON.stringify(r.ko) + ')');
  ok(r.small === 0, 'Photos of a small shoot never rest');
  ok(r.leadIsEdited && /Lightroom/.test((r.editedWhy || []).join()), 'The edited frame is likely and leads its set');
  ok(r.lineRest === 0, 'No resting frame is in the search line');
  ok(r.line === 160 - r.rest, 'The line has lead + likely frames and the small folder (' + r.line + ')');
  ok(r.firstLikely, 'Likely frames go first in the line');
  ok(r.plan.resting && !r.plan.due && r.plan.yearly, 'A resting frame is not due, but its yearly quick look is');
  ok(r.cover.rest === r.rest && r.cover.total === 160 - r.rest, 'Every photo searched once counts resting frames apart');
  // 3. wake a set, hand marks, switch off
  const w = await page.evaluate(async () => {
    const cl = await FC.DB.get('clients', 'BIG'), all = await FC.DB.all('photos');
    const m = all.find(p => p.bigSet && p.bigSet !== p.id && FC.resting(p, cl));
    const size = all.filter(p => p.bigSet === m.bigSet).length;
    const n = await FC.wakeShoot(m.id, m.bigSet);
    const m2 = await FC.DB.get('photos', m.id);
    const woke = !FC.resting(m2, cl) && FC.plan(m2, cl).tier === 0;
    const other = all.find(p => p.bigSet && p.bigSet !== p.id && p.bigSet !== m.bigSet && FC.resting(p, cl));
    const undo = await FC.setBig([other.id], 'likely');
    const liked = !FC.resting(await FC.DB.get('photos', other.id), cl);
    await undo();
    const back = FC.resting(await FC.DB.get('photos', other.id), cl);
    await FC.setBigMode('BIG', 'all');
    const cl2 = await FC.DB.get('clients', 'BIG');
    const none = (await FC.DB.all('photos')).filter(p => FC.resting(p, cl2)).length;
    await FC.setBigMode('BIG', 'smart');
    return { n, size, woke, liked, back, none };
  });
  ok(w.n === w.size && w.n >= 30 && w.woke, 'Waking a set gives each of its ' + w.size + ' frames one search, next in line');
  ok(w.liked && w.back, 'Mark likely takes a frame out of resting, and Undo puts it back');
  ok(w.none === 0, 'Search every frame: nothing rests');
  // 4. the client page
  await page.goto(url('app.html#photos?client=BIG')); await page.waitForTimeout(2500);
  ok(await page.locator('#photoBigSw .bgseg button.on').textContent().catch(() => '') === 'Smart', 'Client page has the Big shoots switch on Smart');
  ok(await page.locator('#photoBig').count() === 1, 'Client page explains the big shoot');
  const stacks = await page.locator('.pcard.bgstack').count();
  ok(stacks >= 4 && stacks <= 5, 'Look-alike sets show as stacked cards (' + stacks + ')');
  ok(await page.locator('.clgh button[data-act="phwake"]').count() >= 1, 'The shoot line has Wake this shoot');
  await page.locator('.pcard.bgstack .bgn').last().click(); await page.waitForTimeout(900);
  ok(await page.locator('#photoSet .pcard').count() === 30, 'Opening a set shows all 30 frames');
  ok(await page.locator('#photoSet .pcard.bgrest').count() >= 28, 'Its resting frames are greyed');
  await page.locator('[data-act="bigcfg"]').first().click(); await page.waitForTimeout(600);
  ok(await page.locator('#photoBigCfg #bigLikely').count() === 1, 'The ⚙ opens Big shoot settings');
  await page.fill('#bigRest', 'Outtakes, Rejects'); await page.locator('[data-act="bigsave"]').click(); await page.waitForTimeout(900);
  ok(JSON.stringify((await page.evaluate(() => FC.keep())).restWords) === '["Outtakes","Rejects"]', 'Settings are saved');
  // 5. Keep searching › Progress
  await page.goto(url('app.html#keep?tab=progress')); await page.waitForTimeout(2500);
  ok(await page.locator('#keepBig').count() === 1, 'Progress has the Big shoots card');
  ok(/resting in big shoots/.test(await page.locator('#firstBox').textContent()), 'Progress says resting frames are not counted');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
