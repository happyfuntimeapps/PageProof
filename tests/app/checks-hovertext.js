// 2026-12-23 hover help was unreadable on the glass look (dark on dark, white on white): a floating
// box took the glass background but kept its old text colour. Every floating box is put on the page
// in light and dark, on each glass level, and its words must stand out from its own background.
const { start } = require('./h.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1536, height: 864 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#health')); await page.waitForTimeout(2000);
  // The real hover help: rest the mouse on an (i) and read the box that comes up.
  await page.evaluate(() => { const i = document.createElement('span'); i.id = 'hvTest'; i.dataset.help = '1 min ago: everything worked.'; i.textContent = 'i'; i.style.cssText = 'position:fixed;left:400px;top:400px;z-index:80'; document.body.appendChild(i); });
  for (const theme of ['light', 'dark']) for (const level of ['full', 'light', 'off']) {
    await page.evaluate(([t, g]) => chrome.storage.local.set({ ppGlass: g }).then(() => { document.documentElement.dataset.theme = t; }), [theme, level]);
    await page.waitForTimeout(300);
    await page.mouse.move(10, 10); await page.hover('#hvTest'); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const px = c => { const k = document.createElement('canvas'); k.width = k.height = 1; const x = k.getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
      const page = px(getComputedStyle(document.body).getPropertyValue('--bg').trim());
      const contrast = el => { const s = getComputedStyle(el), b = px(s.backgroundColor), t = px(s.color), bg = [0, 1, 2].map(i => b[i] * b[3] + page[i] * (1 - b[3])), a = lum(t), z = lum(bg); return (Math.max(a, z) + .05) / (Math.min(a, z) + .05); };
      const real = document.querySelector('body>.tip:not([hidden])'), out = { help: real && real.textContent ? contrast(real) : 0 };
      for (const c of ['toast show', 'hovcard', 'htpop', 'tmenu', 'fastask', 'tourtip', 'bulk float', 'whytip', 'ddm', 'clfloat', 'fdsave']) {
        const e = document.createElement('div'); e.className = c; e.textContent = 'Words'; e.style.transition = 'none'; document.body.appendChild(e);
        if (px(getComputedStyle(e).backgroundColor)[3] > .5) out[c] = contrast(e);
        e.remove();
      }
      return { out, blur: document.documentElement.classList.contains('glass-blur'), glass: document.documentElement.classList.contains('glass') };
    });
    ok(r.glass === (level !== 'off') && r.blur === (level === 'full'), `${theme}, glass ${level}: the level is really on`);
    const bad = Object.entries(r.out).filter(([, v]) => v < 4.5).map(([k, v]) => k + ' ' + v.toFixed(1));
    ok(!bad.length, `${theme}, glass ${level}: the words in ${Object.keys(r.out).length} kinds of floating box can be read (hover help ${r.out.help.toFixed(1)} to 1)` + (bad.length ? ' NOT: ' + bad.join(', ') : ''));
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/hover-${theme}-${level}.png`, clip: { x: 250, y: 330, width: 320, height: 110 } });
  }
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
