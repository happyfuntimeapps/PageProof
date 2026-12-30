// Improvement picks of 2026-12-22, part 1 (searching):
// 1. Pause "Until I step away": searching starts after 5 minutes without mouse or keys and pauses
//    again when you are back; 2. what pausing costs (Progress); 3. hours by finish date (Progress);
// 9. first searches go to the photo years that find copies; 10. photos without a small preview are
// read in full while nobody is at the computer; 11. Credit search goes from weekly to monthly after
// 4 weeks without a copy. Made-up photos, clients and sites only.
process.env.NP = process.env.NP || '1200'; process.env.NC = process.env.NC || '80';
const fs = require('fs'), path = require('path');
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension', f), 'utf8');
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1536, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  await page.evaluate(() => FC.setKeep({ on: true, hours: 'work', from: 9, to: 17, weekdays: true }));
  const open = async h => { await page.goto(url('app.html#help')); await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForSelector('.kctl'); await page.waitForTimeout(700); };

  // ---- 1: until I step away
  await open('keep');
  const m = await page.evaluate(() => { const b = document.querySelector('.kpausew [data-act="keeppausefor"]'); const o = [b.dataset.v, b.textContent]; b.click(); return o; });
  ok(m[0] === 'away' && /Until I step away.*Starts again after 5 minutes without mouse or keys/.test(m[1]), 'The first choice of Pause is "Until I step away"');
  await page.waitForSelector('#keepPausedBar');
  const bar = await page.evaluate(() => document.getElementById('keepPausedBar').textContent);
  ok(/Paused while you work/.test(bar) && /5 minutes after your last click or key/.test(bar) && /Resume now/.test(bar) && !/Add 1 hour/.test(bar), 'The yellow bar says what it waits for');
  const a = await page.evaluate(async () => {
    const G = () => chrome.storage.local.get(['fcPause', 'fcPauseUntil', 'fcPauseAway']), q = chrome.idle.queryState, out = {};
    const say = v => { chrome.idle.queryState = async s => { out.asked = s; return v; }; };
    say('active'); out.stay = await FC.pauseCheck(); out.askedAway = out.asked; out.s1 = await G();
    say('idle'); out.away = await FC.pauseCheck(); out.s2 = await G();
    out.still = await FC.pauseCheck(); out.s3 = await G();                       // still away: keeps searching
    say('active'); out.back = await FC.pauseCheck(); out.s4 = await G();
    say('locked'); out.lock = await FC.pauseCheck(); out.s5 = await G();
    await FC.resume(); say('active'); await FC.pauseCheck(); out.s6 = await G();   // Resume ends the mode
    await FC.pauseFor('away'); await FC.pauseFor('60'); out.s7 = await G(); say('idle'); out.timed = await FC.pauseCheck(); out.s8 = await G();
    await FC.resume(); chrome.idle.queryState = q;
    return out;
  });
  ok(!a.stay && a.s1.fcPause && a.askedAway === 300, 'At the computer: it stays paused, and 5 minutes is what counts as away');
  ok(a.away === true && !a.s2.fcPause && a.s2.fcPauseAway && !a.s3.fcPause, 'Away: searching starts and keeps going');
  ok(!a.back && a.s4.fcPause && a.s4.fcPauseAway, 'Back at the computer: paused again by itself');
  ok(a.lock === true && !a.s5.fcPause, 'A locked computer counts as away');
  ok(!a.s6.fcPause && !a.s6.fcPauseAway, 'Resume ends it for good');
  ok(a.s7.fcPauseUntil && !a.s7.fcPauseAway && !a.timed && a.s8.fcPause, 'Another choice (1 hour) replaces it and does not end when you step away');
  const RUN = X('runner.js'), RV = X('revsearch.js');
  ok(/ppOnUseChange\(\(\) => \{ FC\.pauseCheck\(\)/.test(RUN) && /remove\(\['fcPause', 'fcPauseUntil', 'fcPauseAway'\]\)/.test(RV), 'The search window hears at once that you are back, and Resume on a search page ends it too');

  // ---- 2 and 3: Progress
  const seeded = await page.evaluate(async () => {
    const S = await PP_STATS.all(), k = PP_STATS.dayKey();
    S.days[k] = { ...(S.days[k] || {}), k: { 10: { running: 400, waiting: 200, paused: 300 } } };
    await chrome.storage.local.set({ ppStats: S });
    await chrome.storage.local.set({ fcDays: { [k]: { full: 240, first: 60, quick: 300, found: 4 } } });
    return Object.keys(await chrome.storage.local.get(null)).filter(x => /stat/i.test(x)).join();
  });
  await open('keep?tab=progress');
  const c = await page.evaluate(() => { const e = document.getElementById('keepPauseCost'), h = document.getElementById('keepHours'); return { cost: e && e.textContent.replace(/\s+/g, ' '), btn: !!(e && e.querySelector('[data-v="away"]')), hours: h && [...h.querySelectorAll('.khp')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), on: h && h.querySelectorAll('.on').length, head: h && h.querySelector('.khp-h').textContent }; });
  ok(c.cost && /Searched 10 h · Paused by you 5 h/.test(c.cost) && /about 120 Google searches/.test(c.cost) && c.btn, 'What pausing costs: 10 h searched, 5 h paused, about 120 searches held back (' + (c.cost || seeded) + ')');
  ok(c.hours && c.hours.length === 3 && c.on === 1 && /^Work hours \(now\)About .*Weekdays, 9 AM to 5 PM$/.test(c.hours[0]) && /Every day, 9 AM to 11 PM/.test(c.hours[1]) && /Only while this computer is on/.test(c.hours[2]) && /own speed/.test(c.head), 'Three sets of hours with their finish time: ' + JSON.stringify(c.hours));
  await page.evaluate(() => document.querySelectorAll('#keepHours [data-act="keephours"]')[0].click()); await page.waitForTimeout(700);
  let k = await page.evaluate(async () => { const k = await FC.keep(); return [k.hours, k.from, k.to, k.weekdays, document.querySelector('#keepHours .on').textContent.slice(0, 30)]; });
  ok(k.slice(0, 4).join() === 'work,9,23,false' && /^Evenings and weekends too \(no/.test(k[4]), '"Use this" sets evenings and weekends: ' + k.join());
  await page.evaluate(() => [...document.querySelectorAll('#toast button, .toast button')].find(b => /Undo/.test(b.textContent)).click()); await page.waitForTimeout(700);
  k = await page.evaluate(async () => { const k = await FC.keep(); return [k.hours, k.from, k.to, k.weekdays].join(); });
  ok(k === 'work,9,17,true', 'Undo puts the old hours back: ' + k);

  // ---- 9: years that find copies
  const y = await page.evaluate(() => {
    const R = FC.yearRates({ 2026: [1000, 90, 5000], 2024: [100, 46, 900], 2023: [80, 38, 900], 2022: [100, 20, 50], 2020: [10, 1, 300], 0: [500, 400, 10] });
    const good = R.rows.filter(r => r.good).map(r => r.y).join();
    const few = FC.yearRates({ 2026: [250, 90, 5], 2024: [40, 30, 5] }).enough;
    const list = [];
    for (let i = 0; i < 9000; i++) list.push({ id: 'n' + i, client: 'A', year: 2026 });
    for (let i = 0; i < 600; i++) list.push({ id: 'o' + i, client: i % 2 ? 'A' : 'B', year: i % 3 ? 2024 : 2022 });
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const out = FC.mixGood(list, new Set([2024]), rnd), first = out.slice(0, 300);
    const front = out.filter(p => p.year === 2024 && p.client === 'A').map(p => +p.id.slice(1));
    return { good, few, n: out.length, uniq: new Set(out.map(p => p.id)).size, old: first.filter(p => p.year === 2024).length, neu: first.filter(p => p.year === 2026).length, top: out[0].id, order: front.every((v, i) => !i || v > front[i - 1]) };
  });
  ok(y.good === '2024,2023,2020' && !y.few, 'Good years: within a quarter of the best, or hardly looked at yet; no known year = not counted (' + y.good + ')');
  ok(y.n === 9600 && y.uniq === 9600 && y.old === 200 && y.neu === 100 && y.top === 'n0' && y.order, '2 of 3 first searches go to those years even behind 9,000 newer photos, nothing lost or twice, usual order kept');
  const yd = await page.evaluate(async () => {
    const all = (await FC.DB.all('photos')).filter(p => !p.gone);
    let i = 0; for (const p of all) if (p.year === 2026 || p.year === 2024) { p.quickAt = new Date().toISOString(); i++; }
    await FC.DB.putMany('photos', all); FC.queueDirty(); await FC.coverage();
    const v = (await chrome.storage.local.get('fcYears')).fcYears; return { i, v: v && v.years, sum: v && Object.values(v.years).reduce((a, x) => a + x[0], 0) };
  });
  ok(yd.v && yd.sum > 0 && yd.v[2024] && yd.v[2024][0] > 0, 'The years are counted while reading the library: ' + JSON.stringify(yd.v).slice(0, 160));
  await page.evaluate(() => chrome.storage.local.set({ fcYears: { at: Date.now(), years: { 2026: [1000, 90, 5000], 2025: [400, 60, 1], 2024: [100, 46, 900], 2023: [80, 38, 900], 2022: [100, 20, 50], 2021: [60, 20, 3], 2020: [60, 22, 300] } } }));
  // (the library was read a moment ago, so opening the page does not count the years again)
  await open('keep?tab=progress');
  const yc = await page.evaluate(async () => { const e = document.getElementById('keepYears'); return e && { t: e.textContent.replace(/\s+/g, ' '), on: e.querySelector('.wseg .on').textContent, rows: e.querySelectorAll('.kyr-g i').length, share: document.getElementById('keepShare').textContent }; });
  ok(yc && yc.on === 'Years that find copies' && /Which photo years find copies/.test(yc.t) && yc.rows >= 2, 'Progress shows the years and the choice, on by default: ' + (yc && yc.t.slice(0, 240)));
  await page.evaluate(() => document.querySelector('#keepYears [data-v="newest"]').click()); await page.waitForTimeout(600);
  const yn = await page.evaluate(async () => [(await FC.keep()).yearMix, await FC.goodYears(), document.getElementById('keepShare').textContent]);
  ok(yn[0] === 'newest' && yn[1] === null && /2 of every 3 first searches are its newest photos/.test(yn[2]), '"Mostly newest" goes back to the old order');
  await page.evaluate(() => FC.setKeep({ yearMix: 'copies' }));

  // ---- 10: photos without a preview inside
  const f = await page.evaluate(async () => {
    const root = await RS_DB.get('handles', 'fcRoot');
    const put = async (rel, blob, extra) => {
      const parts = rel.split('/'); let d = root;
      for (const x of parts.slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true });
      if (blob) { const w = await (await d.getFileHandle(parts[parts.length - 1], { create: true })).createWritable(); await w.write(blob); await w.close(); }
      const p = { id: 'd:' + rel, client: parts[0], rel, name: parts[parts.length - 1], folder: parts.slice(0, -1).join('/'), year: 2026, quarter: 4, day: 0, searches: 0, added: 1, lookTry: 'nothumb', ...extra };
      await FC.DB.put('photos', p); return p.id;
    };
    const pic = async n => { const c = new OffscreenCanvas(300, 200), x = c.getContext('2d'); for (let i = 0; i < 30; i++) { x.fillStyle = `hsl(${(n * 40 + i * 50) % 360} 60% ${20 + i * 2}%)`; x.fillRect(i * 37 % 300, i * 53 % 200, 90, 70); } return c.convertToBlob({ type: 'image/jpeg' }); };
    const A = 'Client A Media/Registered images/2026/12.01.26_Gala/', off = 'Client Z Media/Registered images/2026/';
    const id = [await put(A + 'N1.jpg', await pic(1), { order: 9e9 + 5 }), await put(A + 'N2.jpg', await pic(2), { order: 9e9 + 9 }), await put(A + 'N3.jpg', new Blob(['not a picture']), { order: 9e9 + 1 }), await put(off + 'N4.jpg', await pic(4), { order: 9e9 + 99 })];
    const names = (await FC.libFullTodo()).list.map(x => x.split('/').pop());
    const stop = await FC.libFullStep(5, async () => false);
    const r = await FC.libFullStep(5), p = await Promise.all(id.map(x => FC.DB.get('photos', x)));
    const day = (await chrome.storage.local.get('fcLibFull')).fcLibFull;
    await chrome.storage.local.set({ fcLibFull: { day: new Date().toDateString(), n: FC.LIB_FULL_DAY } });
    return { names, stop, r, look: p.map(x => !!x.look), from: p[0].lookFrom, tr: p.map(x => x.lookTry || ''), day, m: await FC.meta.get('libLooks'), full: await FC.libFullStep(5) };
  });
  ok(f.names.slice(0, 3).join() === 'N2.jpg,N1.jpg,N3.jpg' && !f.names.includes('N4.jpg'), 'Newest first, only clients that are searched: ' + f.names.slice(0, 4).join());
  ok(f.stop.done === 0 && f.r.done === 2 && f.look.join() === 'true,true,false,false' && f.from === 'full' && f.tr.join() === ',,nofull,nothumb', 'Read in full and fingerprinted; a broken one is asked once; nothing is read when you are back: ' + JSON.stringify([f.r, f.tr]));
  ok(f.day.n === 3 && f.m.full === 2 && f.full.full && f.full.done === 0, 'Counted per day, and it stops at ' + 500 + ' a day');
  ok(/const s = await FC\.useState\(FC\.AWAY_SEC\); return !!s && s !== 'active'/.test(RUN), 'The search window only does this after 5 minutes without mouse or keys');
  await open('keep?tab=settings');
  const row = await page.evaluate(() => { const e = document.getElementById('keepLibFull'); return e && [e.textContent.replace(/\s+/g, ' '), e.querySelector('input').checked]; });
  ok(row && row[1] && /Also read photos without a small preview/.test(row[0]) && /at most 500 a day/.test(row[0]) && /2 of /.test(row[0]), 'Settings has its own switch with the progress: ' + (row && row[0]));
  await page.evaluate(() => document.querySelector('#keepLibFull input').click()); await page.waitForTimeout(500);
  ok(await page.evaluate(async () => (await FC.keep()).libFull === false && /^.*Off:/.test(document.getElementById('keepLibFull').textContent)), 'And it can be switched off');

  // ---- 11: Credit search once a month
  const cr = await page.evaluate(() => {
    const D = 86400000, now = Date.now(), cfg = { weekly: false }, w = (n, how, d) => Array.from({ length: n }, (_, i) => [now - (d || 1) * D - i, 'A\nx', how]);
    const S = (seen, wlog, o = {}) => ({ seen: { u: now - seen * D }, wlog, ...o }), out = [];
    out.push(PP_WATCH.creditSlow(cfg, S(40, w(60, 'n'))));                 // 4 weeks, 60 pages, nothing
    out.push(PP_WATCH.creditSlow(cfg, S(20, w(60, 'n'))));                 // too early
    out.push(PP_WATCH.creditSlow(cfg, S(40, w(10, 'n'))));                 // hardly ran
    out.push(PP_WATCH.creditSlow(cfg, S(40, [...w(60, 'n'), ...w(1, 'f', 20)])));   // one copy 20 days ago
    const slow = S(40, w(2, 'f'), { slowAt: now - D }); out.push(PP_WATCH.creditSlow(cfg, slow), slow.slowAt === undefined);   // a copy puts it back
    out.push(PP_WATCH.creditSlow({ weekly: true }, S(40, w(60, 'n'), { slowAt: now })));
    out.push(PP_WATCH.creditSlow(cfg, S(3, w(1, 'n'), { slowAt: now - 40 * D })));        // stays monthly
    return out.join();
  });
  ok(cr === 'true,false,false,false,false,true,false,true', 'Monthly only after 4 weeks and 50 pages without a copy; a copy or "Keep it weekly" puts it back (' + cr + ')');
  await page.evaluate(async () => { const D = 86400000, now = Date.now(); await FC.meta.set('creditState', { done: {}, queue: [], seen: { u: now - 40 * D }, nomatch: [], log: [], found: 0, pages: 60, wlog: Array.from({ length: 60 }, (_, i) => [now - D - i, 'Client A Media\nx', 'n']) }); });
  await open('credit?tab=clients');
  const cb = await page.evaluate(() => { const e = document.getElementById('creditSlow'); return e && [e.textContent, document.getElementById('creditSites').textContent, [...e.querySelectorAll('button')].map(b => b.textContent).join('|')]; });
  ok(cb && /now runs once a month/.test(cb[0]) && /Next monthly search/.test(cb[1]) && cb[2] === 'Keep it weekly|Turn it off', 'Credit search says so, with Keep it weekly and Turn it off');
  await page.evaluate(() => document.querySelector('[data-act="creditweekly"]').click()); await page.waitForTimeout(600);
  ok(await page.evaluate(async () => !document.getElementById('creditSlow') && (await PP_WATCH.creditCfg()).weekly === true && /Next weekly search/.test(document.getElementById('creditSites').textContent)), '"Keep it weekly" is remembered');

  if (process.env.SHOT) {
    await page.evaluate(async () => { const c = await PP_WATCH.creditCfg(); c.weekly = false; await PP_WATCH.setCreditCfg(c); await FC.setKeep({ libFull: true }); await FC.pauseFor('away'); });
    for (const [n, w, h, dark] of [['big', 2533, 1272, 0], ['lap', 1536, 730, 0], ['dark', 1536, 730, 1]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(d => chrome.storage.local.set({ ppTheme: d ? 'dark' : 'light' }), dark); await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' });
      for (const r of ['keep', 'keep?tab=progress', 'keep?tab=settings', 'credit?tab=clients']) {
        await open(r); if (r === 'keep') await page.evaluate(() => { const d = document.querySelector('.kpausew'); if (d) d.open = true; });
        await page.addStyleTag({ content: '*{animation:none!important}' });
        await page.screenshot({ path: `${process.env.SHOT}/${n}-${r.replace(/\W+/g, '-')}.png`, fullPage: true });
      }
    }
  }
  console.log(fails ? fails + ' FAILED' : 'ALL GOOD'); process.exit(fails ? 1 : 0);
})();
