// 2026-12-23 a read-through of the glass look after two days of use: words that had become too faint
// (rows beside an open copy, zero tiles, paused clients, client letters, the help page's own buttons),
// a scroll bar inside the Stolen question, the page showing through the keys help, and the Hide tags
// menu opening over the menu on the left on a laptop.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '200';
const H = require('./h.js'); H.stolenAsk = true;
const { start } = H; const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1536, height: 730 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  await page.evaluate(() => chrome.storage.local.set({ ppGlass: 'full' }));
  const go = async h => { await page.goto('about:blank'); await page.goto(url(h.includes('.html') ? h : 'app.html#' + h)); await page.bringToFront(); await page.waitForTimeout(2000); };   // (to the front: a tab behind another one never draws a frame)
  // How faded a piece of the page is: its own see-through level times the boxes around it
  // (not the whole page: this test browser stops the page's fade-in half way).
  const fade = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(e => { let o = 1; for (let q = e; q && !q.matches('.rvn,#view'); q = q.parentElement) o *= +getComputedStyle(q).opacity; return +o.toFixed(2); }), sel);

  await go('found');
  // Hide tags on a laptop: the menu stays on the page's side of the left menu
  await page.click('.htw > summary'); await page.waitForTimeout(300);
  const ht = await page.evaluate(() => { const m = document.querySelector('.htw > .ddm').getBoundingClientRect(), s = document.getElementById('side').getBoundingClientRect(); return { left: m.left, right: m.right, side: s.right, w: innerWidth }; });
  ok(ht.left >= ht.side && ht.right <= ht.w, `the Hide tags menu stays off the menu on the left (${Math.round(ht.left)} after ${Math.round(ht.side)})`);
  await page.click('.htw > summary');

  // The Stolen question: no scroll bar in the box
  await page.locator('.frow.crow .btn.stolen').first().click(); await page.waitForTimeout(700);
  const q = await page.evaluate(() => { const d = document.querySelector('dialog.stolenask[open]'); return d && { bars: d.offsetWidth - d.clientWidth > 4 || d.offsetHeight - d.clientHeight > 4, anchored: d.classList.contains('gl-anchor') }; });
  ok(q && q.anchored && !q.bars, 'the question after Stolen opens by the button with no scroll bar (' + JSON.stringify(q) + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);

  // The keys help is a solid sheet
  await page.keyboard.press('?'); await page.waitForTimeout(300);
  const kh = await page.evaluate(() => getComputedStyle(document.querySelector('#keyhelp > *')).backgroundColor);
  ok(/^rgb\(/.test(kh), 'nothing shows through the keyboard help (' + kh + ')');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  // A copy open: the other rows keep their words, only their pictures step back
  await page.locator('.frow.crow .l3').first().click(); await page.waitForTimeout(900);
  await page.mouse.move(5, 5);
  const words = await fade('#view .frow.crow:not(.on) .l1n, #view .frow.crow:not(.on) .tag, #view .frow.crow:not(.on) .l3'), pics = await fade('#view .frow.crow:not(.on) .cpair');
  ok(words.length > 5 && words.every(o => o === 1), 'with a copy open, the words of the other rows are not faded');
  ok(pics.length > 1 && pics.every(o => o < .7), 'and their pictures still step back');
  const dot = await page.evaluate(() => { const l = document.querySelector('.ctryline'); if (!l) return null; const a = l.children[0].getBoundingClientRect(), b = l.children[1].getBoundingClientRect(); return a.right <= b.left && a.bottom <= b.bottom && a.top >= b.top - 2; });
  ok(dot !== false, 'the country line\'s dot stays beside its words');

  await go('keep');
  const z = await fade('.kt2.kzero .l, .kt2.kzero .s');
  ok(z.length > 1 && z.every(o => o === 1), 'the words on a zero tile are not faded');
  // Settings: nothing slides over the top bar while scrolling (the Dec 17 rule)
  for (const h of ['settings', 'health']) {
    await go(h); await page.mouse.move(900, 400); await page.mouse.wheel(0, 90); await page.waitForTimeout(500);
    const over = await page.evaluate(() => { const t = document.querySelector('.top').getBoundingClientRect(), o = new Set(); for (let x = t.left + 5; x < t.right; x += 15) for (const y of [t.top + 20, t.top + 40]) { const e = document.elementFromPoint(x, y); if (e && !e.closest('.top') && !e.closest('#side')) o.add(e.className || e.tagName); } return { y: scrollY, o: [...o] }; });
    ok(over.y > 20 && !over.o.length, h + ': nothing slides over the top bar while scrolling' + (over.o.length ? ' NOT: ' + over.o.slice(0, 4).join(', ') : ''));
  }
  // Drop a file: every tool has its picture
  await go('home');
  const ic = await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(9)], 'photo.jpg', { type: 'image/jpeg' })); window.dispatchEvent(new DragEvent('dragenter', { dataTransfer: d, bubbles: true })); return [...document.querySelectorAll('.gld-t')].map(t => !!t.querySelector('.ksq svg')); });
  ok(ic.length >= 5 && ic.every(Boolean), 'every tool on the drop screen has its picture (' + ic.length + ')');
  await go('clients');
  const off = await fade('.clr2.off .cname b, .clr2.off > .num');
  ok(off.length > 1 && off.every(o => o === 1), 'a paused client\'s name and numbers are not faded');

  // White letters on every colour a client or site can get
  const low = await page.evaluate(() => {
    const lum = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); }, out = [];
    for (const c of ['kav', 'osl', 'sbadge']) { const e = document.createElement('span'); e.className = c; e.textContent = 'AB'; document.body.appendChild(e);
      for (let h = 0; h < 360; h += 10) { e.style.setProperty('--h', h); const k = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number), v = 1.05 / (lum(k) + .05); if (v < 4.5) out.push(c + ' ' + h + ' ' + v.toFixed(1)); }
      e.remove(); }
    return out; });
  ok(!low.length, 'the white letters read on every client and site colour' + (low.length ? ' NOT: ' + low.slice(0, 6).join(', ') : ''));

  await page.evaluate(() => chrome.storage.local.set({ ppTheme: 'dark' }));
  await go('help.html');
  const hb = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('.hnav a.on')); return [s.color, s.backgroundColor]; });
  ok(hb[0] !== 'rgb(255, 255, 255)', 'dark: the chosen button on the help page has dark words on its light blue (' + hb.join(' on ') + ')');
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
