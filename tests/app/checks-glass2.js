// 2026-12-21 the glass look, part 2 (ui/glass-extras.js + glass.css): what glass adds.
// Jump rail on All copies, "Working in" client chip and tint, the corner glow, drop a file
// anywhere, the Who's behind this site peek, the Stolen steps beside the button, the answered
// colour edge, the bigger hover card, the list stepping back, loading shapes, panel slide-in.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '200';
const H = require('./h.js'); H.stolenAsk = true; const { start } = H; const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  // the headless test browser does not run animations; with Windows animations off nothing slides
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1800, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.evaluate(() => chrome.storage.local.set({ ppGlass: 'full' }));
  const go = async h => { await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForTimeout(3500); };

  // 28 the jump rail
  await go('found');
  const rail = await page.evaluate(() => { const r = document.getElementById('glRail'); if (!r) return null; const m = [...r.querySelectorAll('.glr-m')]; return { n: m.length, heads: document.querySelectorAll('.ghead.chead').length, strong: m.filter(x => x.classList.contains('s')).length, tip: m[0] && m[0].dataset.tip }; });
  ok(rail && rail.n === rail.heads && rail.n >= 3, 'All copies has a jump rail with one mark per client (' + JSON.stringify(rail && { n: rail.n, heads: rail.heads }) + ')');
  ok(rail && !/cc:/.test(rail.tip) && /Client/.test(rail.tip), 'a mark is labelled with the client\'s name (' + (rail && rail.tip || '').slice(0, 60) + ')');
  ok(rail && rail.strong >= 1, 'clients with strong claims get a red mark (' + (rail && rail.strong) + ')');
  const before = await page.evaluate(() => scrollY);
  await page.locator('#glRail .glr-m').nth(Math.min(5, rail.n - 1)).click(); await page.waitForTimeout(900);
  const after = await page.evaluate(() => scrollY);
  ok(after > before + 300, 'clicking a mark jumps down to that client (' + before + ' → ' + after + ')');
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);

  // 21 + 33 open a copy: the panel slides in once, the other rows step back, the rail steps aside
  await page.locator('.frow[data-act="openrow"]').nth(1).click({ position: { x: 600, y: 20 } }); await page.waitForTimeout(150);
  const open = await page.evaluate(() => ({ enter: !!document.querySelector('#drawer.gl-enter'),
    other: getComputedStyle([...document.querySelectorAll('.frow.crow')].find(r => !r.classList.contains('on') && !r.matches(':hover')).querySelector('.cpair')).opacity,   // since 2026-12-23 by their pictures, never their words (checks-glass5.js)
    on: getComputedStyle(document.querySelector('.frow.crow.on .cpair')).opacity, rail: getComputedStyle(document.getElementById('glRail')).display }));
  ok(!open.enter, 'with Windows animations off the panel does not slide');
  ok(+open.other < 1 && +open.on === 1, 'the other rows step back while the panel is open (' + open.other + ', open row ' + open.on + ')');
  ok(open.rail === 'none', 'the jump rail steps aside for the panel');
  await page.waitForTimeout(800);

  // 26 Who's behind this site peeks in beside the panel; Esc closes only the peek
  await page.evaluate(() => ACTS.gowho(state.open)); await page.waitForTimeout(1800);
  const pk = await page.evaluate(() => { const p = document.querySelector('.gl-peek'), d = document.getElementById('drawer'); return p ? { right: p.getBoundingClientRect().right, dl: d.getBoundingClientRect().left, hash: location.hash, txt: p.textContent.slice(0, 200) } : null; });
  ok(pk && pk.right <= pk.dl && /found/.test(pk.hash), 'Who\'s behind this site opens beside the panel, without leaving the list (' + JSON.stringify(pk && { right: pk.right, dl: pk.dl, hash: pk.hash }) + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const esc1 = await page.evaluate(() => ({ peek: !!document.querySelector('.gl-peek'), drawer: !!document.getElementById('drawer') }));
  ok(!esc1.peek && esc1.drawer, 'Esc closes the peek and keeps the panel (' + JSON.stringify(esc1) + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);

  // 29 the Stolen steps open beside the Stolen button
  const btn = page.locator('.frow.crow').nth(2).locator('[data-act="rowans"][data-v^="stolen|"]');
  const br = await btn.boundingBox();
  await btn.click(); await page.waitForTimeout(1500);
  const dlg = await page.evaluate(() => { const d = document.querySelector('dialog.stolenask[open]'); if (!d) return null; const r = d.getBoundingClientRect(); return { anchor: d.classList.contains('gl-anchor'), top: r.top, bottom: r.bottom, right: r.right, op: getComputedStyle(d).opacity }; });
  ok(dlg && dlg.anchor && (Math.abs(dlg.top - (br.y + br.height)) < 30 || Math.abs(dlg.bottom - br.y) < 30) && Math.abs(dlg.right - (br.x + br.width)) < 40,
    'the Stolen steps open right by the Stolen button (' + JSON.stringify(dlg) + ' button ' + JSON.stringify(br) + ')');
  ok(dlg && +dlg.op === 1, 'the steps are fully visible at once');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);

  // 30 an answered copy's panel wears its colour
  await page.evaluate(() => { state.fFilter = 'Stolen'; render(true); }); await page.waitForTimeout(2000);
  await page.locator('.frow[data-act="openrow"] .cc-pct').first().click(); await page.waitForTimeout(1500);   // (answered copies are one line: the middle of the row is the link)
  const edge = await page.evaluate(() => { const s = getComputedStyle(document.getElementById('drawer')); return s.borderTopWidth + ' ' + s.borderTopColor; });
  ok(/^4px rgb\(196, 43, 28\)/.test(edge), 'a Stolen copy\'s panel has a red edge (' + edge + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.evaluate(() => { state.fFilter = 'New'; render(true); }); await page.waitForTimeout(1500);

  // 31 the hover card is bigger
  await page.locator('[data-hover]').nth(2).hover(); await page.waitForTimeout(700);
  const hov = await page.evaluate(() => { const c = document.querySelector('.hovcard'); return c ? c.getBoundingClientRect().width : 0; });
  ok(hov >= 700, 'the hover picture card is about twice as big (' + Math.round(hov) + ' px wide)');
  await page.mouse.move(5, 500);

  // 23 one client: the "Working in" chip and the client's colour, ✕ goes back to every client
  await go('found?client=Client%20F%20Media');
  const cl = await page.evaluate(() => ({ chip: (document.getElementById('glClient') || {}).textContent || '', tint: document.documentElement.style.getPropertyValue('--gl-ctint'), flag: document.documentElement.dataset.glclient }));
  ok(/Working in\s*Client F Media/.test(cl.chip) && cl.tint && cl.flag, 'filtered to one client: chip and tint (' + JSON.stringify(cl) + ')');
  await page.locator('#glClient .glc-x').click(); await page.waitForTimeout(1500);
  const cl2 = await page.evaluate(() => ({ chip: !!document.getElementById('glClient'), f: state.fClient, flag: document.documentElement.dataset.glclient || '' }));
  ok(!cl2.chip && cl2.f === 'Any' && !cl2.flag, '✕ on the chip shows every client again (' + JSON.stringify(cl2) + ')');

  // 22 the corner glows amber while Keep searching is paused
  await page.evaluate(() => chrome.storage.local.set({ fcKeep: { on: true }, fcPause: true })); await page.waitForTimeout(2500);
  const glow = await page.evaluate(() => document.documentElement.dataset.glstat);
  ok(glow === 'warn', 'paused: the wallpaper\'s corner glows amber (' + glow + ')');
  await page.evaluate(() => chrome.storage.local.set({ fcPause: false })); await page.waitForTimeout(2500);

  // 24 drop a file anywhere: frosted tool targets; Esc puts them away
  await go('home');
  const drop = await page.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'IMG_1.jpg', { type: 'image/jpeg' })); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true }));
    const o = document.querySelector('.gl-drop'); return o ? { n: o.querySelectorAll('.gld-t').length, hint: (o.querySelector('.gld-t.hint') || {}).dataset } : null; });
  ok(drop && drop.n >= 5 && drop.hint && drop.hint.tool === 'inspect', 'a photo dragged over Home shows the tools, Inspect suggested (' + JSON.stringify(drop) + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  ok(!(await page.evaluate(() => !!document.querySelector('.gl-drop'))), 'Esc puts the drop targets away');

  // 32 a page still opening shows soft rows
  const sk = await page.evaluate(() => new Promise(res => { RENDER_N++; ppLoading(RENDER_N, false); setTimeout(() => res(document.querySelectorAll('#view .gl-skel i').length), 400); }));
  ok(sk === 8, 'a page still opening shows placeholder rows (' + sk + ')');
  // 33 with animations allowed, the panel slides in the first time only
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await go('found');
  await page.locator('.frow[data-act="openrow"]').nth(1).click({ position: { x: 600, y: 20 } }); await page.waitForTimeout(120);
  const e1 = await page.evaluate(() => !!document.querySelector('#drawer.gl-enter'));
  await page.waitForTimeout(600);
  await page.locator('.frow[data-act="openrow"]').nth(2).click({ position: { x: 600, y: 20 } }); await page.waitForTimeout(120);
  const e2 = await page.evaluate(() => !!document.querySelector('#drawer.gl-enter'));
  ok(e1 && !e2, 'the panel slides in when it opens, not again for the next copy (' + e1 + ', ' + e2 + ')');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
