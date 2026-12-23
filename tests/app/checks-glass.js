// 2026-12-21 the glass look (ui/glass.css, theme.js, Settings › General › Look › Glass).
// Auto = Light (no blur) unless this computer is Strong; Full adds the blur on small menus; Off is
// the plain calm look. Copy rows, long lists, the top bar and menus over the page stay solid.
process.env.NP = process.env.NP || '200'; process.env.NC = process.env.NC || '40';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const alpha = c => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return 1; const p = m[1].split(',').map(Number); return p.length > 3 ? p[3] : 1; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1560, height: 900 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const cls = () => page.evaluate(() => ({ glass: document.documentElement.classList.contains('glass'), blur: document.documentElement.classList.contains('glass-blur'), lv: document.documentElement.dataset.glass, tint: document.documentElement.dataset.gltint }));

  // Auto on a computer that is not Strong: the glass look without blur
  await page.evaluate(() => chrome.storage.local.set({ ppGlass: 'auto', ppGlassAuto: 'light' }));
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(3000);
  let c = await cls();
  ok(c.glass && !c.blur && c.lv === 'light', 'Auto on a normal computer = Light: glass, no blur (' + JSON.stringify(c) + ')');
  const looks = await page.evaluate(() => {
    const bg = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; };
    window.scrollTo(0, 900);
    return { top: bg('.top'), row: bg('.sbox'),   /* (since 2026-12-23 the solid part is the site's box around its rows) */
      hdr: bg('.crow.calmhdr'), body: getComputedStyle(document.body).backgroundImage.includes('radial-gradient'),
      backdrop: [...document.querySelectorAll('*')].filter(e => { const b = getComputedStyle(e).backdropFilter; return b && b !== 'none'; }).length };
  });
  ok(looks.body, 'the page sits on the wallpaper');
  ok(alpha(looks.top) === 1, 'the top bar stays solid (' + looks.top + ')');
  ok(looks.row && alpha(looks.row) === 1, 'copy rows stay solid (' + looks.row + ')');
  ok(looks.hdr && alpha(looks.hdr) === 1, 'the column titles stay solid (' + looks.hdr + ')');
  ok(looks.backdrop === 0, 'Light uses no blur anywhere (' + looks.backdrop + ' blurred boxes)');

  // Home: cards are see-through, the faint grey is one step darker
  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  const home = await page.evaluate(() => { const e = document.querySelector('.hcard, .card'); return { card: e ? getComputedStyle(e).backgroundColor : null, faint: getComputedStyle(document.documentElement).getPropertyValue('--faint').trim() }; });
  ok(home.card && alpha(home.card) < 1 && alpha(home.card) > 0.3, 'Home cards are frosted glass (' + home.card + ')');
  ok(home.faint.toUpperCase() === '#575757', 'faint grey is darker on glass so it still reads (' + home.faint + ')');

  // Full: the blur comes on, but only on menus that float
  await page.evaluate(() => chrome.storage.local.set({ ppGlass: 'full' })); await page.waitForTimeout(400);
  c = await cls(); ok(c.glass && c.blur && c.lv === 'full', 'Full turns the blur on at once (' + JSON.stringify(c) + ')');
  await page.goto(url('app.html#found')); await page.waitForTimeout(3000);
  await page.locator('details[data-dd="view"] summary').first().click(); await page.waitForTimeout(300);
  const menu = await page.evaluate(() => { const m = document.querySelector('details[data-dd="view"][open] .ddm'); return m ? getComputedStyle(m).backdropFilter : 'none'; });
  ok(/blur/.test(menu), 'Full: an open dropdown is frosted (' + menu + ')');
  const cardBlur = await page.evaluate(() => [...document.querySelectorAll('.card,.hcard,.frow.crow')].filter(e => getComputedStyle(e).backdropFilter !== 'none').length);
  ok(cardBlur === 0, 'Full: cards and rows never blur (' + cardBlur + ')');
  await page.keyboard.press('Escape');

  // Off: back to the plain calm look
  await page.evaluate(() => chrome.storage.local.set({ ppGlass: 'off' })); await page.waitForTimeout(400);
  c = await cls(); ok(!c.glass && !c.blur, 'Off: no glass at all (' + JSON.stringify(c) + ')');
  const plain = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
  ok(!/rgba\(0, 120, 212, 0\.34\)/.test(plain), 'Off: the plain calm background is back');

  // Settings › General › Look: the Glass choice and the wallpaper tint
  await page.evaluate(() => chrome.storage.local.set({ ppGlass: 'auto' }));
  await page.goto(url('app.html#settings')); await page.waitForTimeout(2000);
  ok(await page.locator('#sxGlass').count() === 1, 'Settings has the Glass row');
  ok(await page.locator('#sxTint button').count() === 5, 'Settings has the five wallpaper tints');
  await page.locator('#sxTint button[data-v="teal"]').click(); await page.waitForTimeout(500);
  c = await cls(); ok(c.tint === 'teal', 'picking Teal changes the wallpaper at once (' + c.tint + ')');
  await page.locator('#sxGlass button[data-v="off"]').click(); await page.waitForTimeout(600);
  c = await cls(); ok(!c.glass, 'Glass Off in Settings turns it off');
  ok(await page.locator('#sxTint').count() === 0, 'the tint row hides while glass is off');
  await page.locator('#sxGlass button[data-v="auto"]').click(); await page.waitForTimeout(600);

  // Windows "Transparency effects" off (or High contrast): Auto stays plain
  await page.emulateMedia({ forcedColors: 'active' }); await page.reload(); await page.waitForTimeout(1500);
  c = await cls(); ok(!c.glass, 'Auto is off when Windows asks for High contrast (' + JSON.stringify(c) + ')');
  await page.emulateMedia({ forcedColors: 'none' });

  // Printing never carries glass
  await page.goto(url('app.html#home')); await page.waitForTimeout(1500);
  await page.emulateMedia({ media: 'print' });
  const pr = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
  ok(pr === 'none', 'printing drops the wallpaper (' + pr.slice(0, 40) + ')');
  await page.emulateMedia({ media: 'screen' });

  // The pop-up gets the same look
  const pop = await ctx.newPage(); await pop.setViewportSize({ width: 340, height: 600 });
  await pop.goto(url('popup.html')); await pop.waitForTimeout(1200);
  const p = await pop.evaluate(() => ({ glass: document.documentElement.classList.contains('glass'), card: (e => e ? getComputedStyle(e).backgroundColor : null)(document.querySelector('.nrows, .msec')) }));
  ok(p.glass && p.card && alpha(p.card) < 1, 'the toolbar pop-up has the glass look (' + JSON.stringify(p) + ')');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
