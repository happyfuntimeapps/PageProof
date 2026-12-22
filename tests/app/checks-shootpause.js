// Big batch picks 1 and 3 (2026-12-01): every shoot gets a first look (2 photos of every shoot
// before the rest of any shoot; a first search that finds the same photo heats its shoot), and
// Pause for a while (15 min / 1 hour / tomorrow morning / until Resume; a timed pause ends by itself).
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);

  // ---- 1: the shoot-first order
  const r = await page.evaluate(() => {
    const mk = (f, n, o) => ({ id: 'd:C/' + f + '/' + n, name: n, client: 'C', order: o });
    // shoot A (newest) has 5 photos, B 4, C 3; B already had 1 photo searched.
    const list = [mk('A', 'a1.jpg', 30), mk('A', 'a2.jpg', 29), mk('A', 'a3.jpg', 28), mk('A', 'a4.jpg', 27), mk('A', 'a5.jpg', 26),
      mk('B', 'b1.jpg', 20), mk('B', 'b2.jpg', 19), mk('B', 'b3.jpg', 18), mk('B', 'b4.jpg', 17), mk('C', 'c1.jpg', 10), mk('C', 'c2.jpg', 9), mk('C', 'c3.jpg', 8)];
    const shotIn = new Map([[FC.shootKey(list[5]), 1]]);
    return FC.shootFirst(list, shotIn).map(p => p.name);
  });
  ok(r.slice(0, 5).join() === 'a1.jpg,a2.jpg,b1.jpg,c1.jpg,c2.jpg', 'Every shoot first: 2 of A, 1 more of B (it had 1), 2 of C, before the rest: ' + r.slice(0, 5).join());
  ok(r.slice(5).join() === 'a3.jpg,a4.jpg,a5.jpg,b2.jpg,b3.jpg,b4.jpg,c3.jpg', 'Then the rest in the usual newest-first order');
  const days = await page.evaluate(() => [FC.shootKey({ id: 'd:C/Mixed/10.9.26_Gala_A.jpg', name: '10.9.26_Gala_A.jpg' }), FC.shootKey({ id: 'd:C/Mixed/10.12.26_Game_B.jpg', name: '10.12.26_Game_B.jpg' })]);
  ok(days[0] !== days[1], 'A folder holding several days counts each day as its own shoot');

  // ---- 3: when a timed pause ends
  const e = await page.evaluate(() => {
    const now = new Date(2026, 11, 4, 15, 0);               // a Friday, 3 PM
    const k = { from: 9, to: 18, weekdays: true };
    const t = new Date(FC.pauseEnd('tomorrow', k, now));
    return { m15: FC.pauseEnd('15', k, now) - now.getTime(), h1: FC.pauseEnd('60', k, now) - now.getTime(), never: FC.pauseEnd('0', k, now), tDay: t.getDay(), tHr: t.getHours(),
      words: [FC.pauseWords(0), FC.pauseWords(now.getTime() + 3600000, now), FC.pauseWords(t.getTime(), now)] };
  });
  ok(e.m15 === 15 * 60000 && e.h1 === 3600000 && e.never === 0, '15 minutes, 1 hour and "until Resume"');
  ok(e.tDay === 1 && e.tHr === 9, 'Until tomorrow morning on a Friday means Monday at the start of the work hours');
  ok(/you press Resume/.test(e.words[0]) && /^until \d/.test(e.words[1]) && /^until Monday/.test(e.words[2]), 'Pause words: ' + e.words.join(' | '));

  // ---- 3: the Keep searching page
  await seed(page);
  await page.evaluate(() => FC.setKeep({ on: true }));
  await page.goto(url('app.html#keep')); await page.waitForSelector('.kpausew');
  ok(await page.evaluate(() => document.querySelectorAll('.kpausew [data-act="keeppausefor"]').length === 5 && /Pause searching for/.test(document.querySelector('.kpausew .ddm').textContent)), 'Pause opens a menu of 5 choices');
  await page.evaluate(() => { document.querySelector('.kpausew').open = true; document.querySelector('.kpausew [data-v="60"]').click(); });
  await page.waitForSelector('#keepPausedBar');
  let s = await page.evaluate(async () => ({ st: await chrome.storage.local.get(['fcPause', 'fcPauseUntil']), bar: document.getElementById('keepPausedBar').textContent }));
  ok(s.st.fcPause && Math.abs(s.st.fcPauseUntil - Date.now() - 3600000) < 60000, 'Picking 1 hour pauses with an end time');
  ok(/Paused until/.test(s.bar) && /Add 1 hour/.test(s.bar) && /Resume now/.test(s.bar), 'Yellow bar: when it starts again, Add 1 hour, Resume now');
  await page.evaluate(() => document.querySelector('#keepPausedBar [data-act="keeppausemore"]').click()); await page.waitForTimeout(500);
  s = await page.evaluate(async () => (await chrome.storage.local.get('fcPauseUntil')).fcPauseUntil - Date.now());
  ok(Math.abs(s - 2 * 3600000) < 60000, 'Add 1 hour makes it 2 hours');
  // The time runs out: the check ends the pause by itself.
  s = await page.evaluate(async () => { await chrome.storage.local.set({ fcPauseUntil: Date.now() - 1000 }); const ended = await FC.pauseCheck(); return { ended, st: await chrome.storage.local.get(['fcPause', 'fcPauseUntil']) }; });
  ok(s.ended && !s.st.fcPause && !s.st.fcPauseUntil, 'A timed pause ends by itself when its time is up');
  s = await page.evaluate(async () => { await FC.pauseFor('0'); await chrome.storage.local.set({ fcPauseUntil: 0 }); const ended = await FC.pauseCheck(); return { ended, p: (await chrome.storage.local.get('fcPause')).fcPause }; });
  ok(!s.ended && s.p, '"Until I press Resume" never ends by itself');
  await page.waitForSelector('#keepPausedBar');
  await page.evaluate(() => document.querySelector('#keepPausedBar [data-act="keeppause"]').click()); await page.waitForTimeout(600);
  ok(await page.evaluate(async () => !(await chrome.storage.local.get('fcPause')).fcPause && !document.getElementById('keepPausedBar')), 'Resume now clears the pause and the bar');

  // ---- 3: the pop-up offers how long
  await page.goto(url('popup.html')); await page.waitForTimeout(1500);
  const pop = await page.evaluate(async () => { const b = document.getElementById('pause'); if (!b) return 'no pause link'; b.click(); await new Promise(r => setTimeout(r, 300)); const c = [...document.querySelectorAll('[data-pfor]')]; if (c.length !== 5 || c[0].dataset.pfor !== 'away') return 'choices ' + c.length; c[1].click(); await new Promise(r => setTimeout(r, 600)); const st = await chrome.storage.local.get(['fcPause', 'fcPauseUntil']); return st.fcPause && st.fcPauseUntil - Date.now() > 14 * 60000 ? 'ok' : 'not paused'; });
  ok(pop === 'ok', 'Pop-up: Pause offers how long, 15 minutes pauses for 15 minutes (' + pop + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
