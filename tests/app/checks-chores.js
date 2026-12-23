// Keep searching's housekeeping ("chores", 2026-12-23): Ben's Extensions page showed the error
// "PageProof chores [object DOMException]". Google Drive, still starting up in the morning, would not
// list one ticked folder for a moment, and that stopped every other chore of that round too.
//  1. One hiccup: the folder is asked again and the read carries on, with nothing in the console.
//  2. Drive keeps refusing: no console warning, the reason is in PageProof's own diary (no folder
//     name), no photo is marked gone, the other chores still run, and Drive is left alone 5 minutes.
//  3. The weekly check that was cut off remembers when it started.
//  4. Any other browser error in a chore still shows, readable, and doesn't stop the next chores.
process.env.NP = process.env.NP || '200'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.evaluate(() => FC.setPicked(['Client A Media']));
  await page.close();
  const run = await ctx.newPage(); const said = [];
  run.on('console', m => { if (/warn|error/.test(m.type())) said.push(m.text()); });
  await run.addInitScript(() => { window.close = () => {}; });
  await run.goto(url('runner.html')); await run.waitForTimeout(1500);
  await run.evaluate(() => {
    S.ticking = true;                                    // the page's own steps wait: only this check runs chores
    FC.quietOK = async () => ({ ok: false }); FC.lookup = async () => null;
    const proto = FileSystemDirectoryHandle.prototype, orig = proto.entries;
    globalThis.T = { refuse: 0, asked: 0, cc: 0 };
    proto.entries = function () {
      if (this.name === 'Client A Media') { T.asked++; if (T.refuse > 0) { T.refuse--; const e = new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError'); return { [Symbol.asyncIterator]() { return { next: () => Promise.reject(e) }; } }; } }
      return orig.call(this);
    };
    FC.fillCountries = async () => { T.cc++; };
    globalThis.go = async (refuse, m) => {
      Object.assign(T, { refuse, asked: 0, cc: 0 });
      const n = Date.now();
      await FC.meta.set('chores', { full: n, quick: n, watch: n, weak: n, owner: n, sweepGone: 1, cc: 0, ...m });
      await chores();
      const ch = await FC.meta.get('chores');
      return { asked: T.asked, cc: T.cc, ch, gone: (await FC.DB.all('photos')).filter(p => p.gone).length };
    };
  });
  said.length = 0;
  const a = await run.evaluate(() => go(1, { quick: 0 }));
  ok(a.ch.quick > 0 && a.cc === 1 && !said.length, '1. One hiccup: asked again, the hourly read finishes, nothing in the console (' + JSON.stringify({ asked: a.asked, said }) + ')');

  said.length = 0;
  const b = await run.evaluate(() => go(99, { quick: 0 }));
  const d = await run.evaluate(async () => (await PP_GUARD.diary(1)).filter(x => /chores/.test(x.place)));
  ok(!said.length, '2. Drive keeps refusing: nothing in the console (' + said.join(' | ') + ')');
  ok(b.cc === 1 && !b.ch.quick && b.gone === a.gone, '2. The other chores still ran, the read stays due, no more photos are marked gone (' + JSON.stringify({ cc: b.cc, quick: b.ch.quick, before: a.gone, after: b.gone }) + ')');
  ok(d.length === 1 && /NotFoundError/.test(d[0].msg) && !/Client A/.test(JSON.stringify(d)), '2. The diary has the reason and no folder name (' + JSON.stringify(d.map(x => [x.place, x.msg])) + ')');
  const c = await run.evaluate(() => go(0, { quick: 0 }));
  ok(c.asked === 0 && !c.ch.quick && c.cc === 1, '2. Drive is left alone for 5 minutes, the other chores go on');
  const c2 = await run.evaluate(() => { S.driveWait = 0; return go(0, { quick: 0 }); });
  ok(c2.ch.quick > 0, '2. After that the folders are read as usual');

  said.length = 0;
  const w = await run.evaluate(async () => {
    const RD = Date; const mon = new RD(); mon.setHours(11, 0, 0, 0); while (mon.getDay() !== 3) mon.setDate(mon.getDate() - 1);
    const off = mon - RD.now(); globalThis.Date = class extends RD { constructor(...x) { if (x.length) super(...x); else super(RD.now() + off); } static now() { return RD.now() + off; } };
    const r = await go(99, { full: Date.now() - 8 * 864e5 }); S.driveWait = 0;
    const r2 = await go(0, { full: Date.now() - 8 * 864e5, fullStart: r.ch.fullStart });
    globalThis.Date = RD; return { start: r.ch.fullStart, full: r2.ch.full, left: r2.ch.fullStart, from: r2.ch.full - r.ch.fullStart };
  });
  ok(w.start > 0 && w.left === undefined && w.from >= 0 && !said.length, '3. The weekly check cut off by Drive remembers its start, then finishes (' + JSON.stringify(w) + ')');

  said.length = 0;
  const x = await run.evaluate(async () => { S.driveWait = 0; FC_RULES.tidyWeak = async () => { throw new DOMException('The database is closed.', 'InvalidStateError'); }; return go(0, { weak: 0 }); });
  ok(x.cc === 1 && !x.ch.weak && said.length === 1 && /InvalidStateError: The database is closed/.test(said[0]) && !/\[object/.test(said[0]), '4. Another error shows in plain words and the next chores still run (' + said.join(' | ') + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All good');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
