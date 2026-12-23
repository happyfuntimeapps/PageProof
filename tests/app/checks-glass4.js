// 2026-12-21 the glass look, gap check: what the design sheet promised and the first build missed.
// Two-week lines and coloured changes on number tiles, the peek sheet redrawing itself, a warning
// glowing while one client is picked, no blur while a big search runs, the searching window, strong
// marks counting like Home, Home's box at laptop size, and printed reports keeping their layout.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '200';
const H = require('./h.js'); const { start } = H; const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1536, height: 864 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  await page.evaluate(async () => {
    await chrome.storage.local.set({ ppGlass: 'full' });
    const days = {}; for (let i = 15; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); days[d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')] = { full: 200 + (i * 37) % 90, first: 5, quick: 9, found: 4 + i % 5 }; }
    await chrome.storage.local.set({ fcDays: days });
    const wk = FC.weekKey(), last = FC.weekKey(new Date(new Date(wk + 'T00:00:00') - 864e5)), w = (searched, found) => ({ searched, found, stolen: 3, licensed: 1, removed: 2, first: 0, wentOffline: 0, backOnline: 0, clients: {}, offline: [], back: [] });
    await FC.meta.set('week:' + wk, w(412, 30)); await FC.meta.set('week:' + last, w(300, 57));
  });
  const go = async h => { await page.goto('about:blank'); await page.goto(url('app.html#' + h)); await page.waitForTimeout(2500); };

  // 35 Weekly: the change is green or red, and the lines are the last 14 days
  await go('weekly');
  const w = await page.evaluate(() => { const col = s => { const e = document.querySelector('#wkTiles ' + s); return e && getComputedStyle(e).color; }, v = n => { const i = document.createElement('i'); i.style.color = `var(${n})`; document.body.appendChild(i); const c = getComputedStyle(i).color; i.remove(); return c; };
    const p = document.querySelector('#wkTiles .gl-spark path.l'); return { up: col('.wk-d.up'), dn: col('.wk-d.dn'), ok: v('--ok'), bad: v('--bad'), pts: p ? p.getAttribute('d').split(/[ML]/).filter(Boolean).length : 0 }; });
  ok(w.up === w.ok && w.dn === w.bad, 'the change on a number tile is green when up and red when down');
  ok(w.pts === 14, 'the small line has the last 14 days (' + w.pts + ')');
  await page.click('[data-act="wkstolen"]'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => state.shown === 'found' && state.fFilter === 'Stolen'), 'the empty Evidence reports box opens the Stolen copies');
  await go('weekly');
  // print: a report's tiles keep the order they had
  await page.emulateMedia({ media: 'print' });
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('.kt2 .l')).order === '0' && getComputedStyle(document.body).backgroundColor === 'rgb(255, 255, 255)'), 'on paper: white, and tiles in their old order');
  await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });

  // Home at a laptop's size: the words are not squeezed beside the list; the numbers read top to bottom
  await go('home');
  const h = await page.evaluate(() => { const p = document.querySelector('.hwp').getBoundingClientRect(), s = document.querySelector('.hsi'); return { w: p.width, top: s.querySelector('.hl').getBoundingClientRect().top < s.querySelector('.hn').getBoundingClientRect().top, line: !!s.querySelector('.gl-spark'), over: document.documentElement.scrollWidth - innerWidth }; });
  ok(h.w > 300, 'Home: the "Copies waiting" words have room at 1536 px wide (' + Math.round(h.w) + ' px)');
  ok(h.top && h.line && h.over <= 0, 'Home: the number strip has its label on top and a two-week line');

  // 28 the rail counts strong claims with the same rule as Home
  await go('found');
  const r = await page.evaluate(async () => { const bases = new Set(FCD.copies.filter(c => c.status === 'stolen').map(c => FC.baseOf(c.site))), by = new Map(FCD.copies.map(c => [c.id, c]));
    // make one client's copy strong only because its site was Stolen before
    const m = [...document.querySelectorAll('#glRail .glr-m:not(.s)')][0], ids = GROUP_IDS.get(m.dataset.k), c = by.get(ids[0]), st = FCD.copies.find(x => x.status === 'stolen');
    Object.assign(c, { match: 'same', pct: 95, credit: '', repeat: 0, known: false, use: 'other', site: st.site }); const alone = FC_RULES.isStrong(c), home = FC_RULES.isStrong(c, bases);
    // (2026-12-23: the rail follows a moment after the page is drawn, so it never holds up a click)
    PP_GLASS.after(); await new Promise(r => setTimeout(r, 500)); const m2 = document.querySelector(`#glRail .glr-m[data-k="${CSS.escape(m.dataset.k)}"]`); return { alone, home, red: m2.classList.contains('s') }; });
  ok(r.home && r.red, 'the rail marks a claim on a site Stolen before in red, like Home counts it (' + JSON.stringify(r) + ')');

  // 26 "Read again" inside the peek redraws the sheet itself
  await go('found');
  await page.evaluate(() => { const id = document.querySelector('.frow[data-act="openrow"]').dataset.v; return ACTS.openrow(id); }); await page.waitForTimeout(1200);
  await page.evaluate(() => { FC.lookup = () => new Promise(res => setTimeout(res, 2500)); return ACTS.gowho(state.open); }); await page.waitForSelector('.gl-peek [data-act="whoread"]');
  await page.click('.gl-peek [data-act="whoread"]');
  const busy = await page.waitForFunction(() => { const b = document.querySelector('.gl-peek [data-act="whoread"]'); return b && b.disabled; }, null, { timeout: 2400 }).then(() => true, () => false);
  const done = await page.waitForFunction(() => { const b = document.querySelector('.gl-peek [data-act="whoread"]'); return b && !b.disabled; }, null, { timeout: 8000 }).then(() => true, () => false);
  ok(busy && done, 'Read again in the peek shows "Reading…" there and comes back when done (' + busy + ', ' + done + ')');
  // 37 pills can be seen: they have a line of their own round them
  const pill = await page.evaluate(() => { const b = document.querySelector('#drawer .calm-sub :is(a,button):not(.picaddr)'), i = document.createElement('i'); i.style.color = 'var(--line)'; document.body.appendChild(i); const c = getComputedStyle(i).color; i.remove(); return getComputedStyle(b).borderTopColor === c; });
  ok(pill, 'copy panel pills have a visible outline');

  // 22 + 23 a problem still glows while one client is picked
  const glow = await page.evaluate(() => { const R = document.documentElement; R.dataset.glclient = '1'; R.style.setProperty('--gl-ctint', '#0a0'); R.dataset.glstat = ''; const a = getComputedStyle(document.body).backgroundImage; R.dataset.glstat = 'bad'; const b = getComputedStyle(document.body).backgroundImage; return a !== b && /220, 50, 40/.test(b); });
  ok(glow, 'the red corner still shows while the page is tinted for one client');

  // 12 Auto drops the blur while a big search runs, and brings it back; a chosen Full stays Full
  const lv = async s => { await page.evaluate(s => chrome.storage.local.set(s), s); await page.waitForTimeout(250); return page.evaluate(() => document.documentElement.classList.contains('glass-blur')); };
  const a = await lv({ ppGlass: 'auto', ppGlassAuto: 'full', fcBgJobs: [] }), b = await lv({ fcBgJobs: ['x1'] }), c = await lv({ ppGlass: 'full' }), d = await lv({ ppGlass: 'auto', fcBgJobs: [] });
  ok(a && !b && c && d, 'Auto: no blur while a big search runs, back after it (' + [a, b, c, d] + ')');

  // 6 the other side panels are the same glass sheet, and nothing shows through them
  await go('regs');
  ok(await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.cpanel')); return /radial-gradient/.test(c.backgroundImage) && /^rgb\(/.test(c.backgroundColor); }), 'the Registrations panel is a glass sheet like the copy panel, and solid');

  // 16 the "PageProof searching" window
  await page.goto(url('searchwin.html')); await page.waitForTimeout(500);
  const sw = await page.evaluate(() => ({ g: document.documentElement.classList.contains('glass'), bg: /radial-gradient/.test(getComputedStyle(document.body).backgroundImage), card: getComputedStyle(document.querySelector('main')).backgroundColor }));
  ok(sw.g && sw.bg && /0\.62/.test(sw.card), 'the searching window is one glass card on the wallpaper (' + JSON.stringify(sw) + ')');

  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
