// 2026-12-21 the glass look, part 3 (picks 35-40): how the content inside boxes is laid out.
// Number tiles (label on top, big number, 8-week line), empty boxes, copy panel fact pills and
// divider lines, Health rows in one line with a status word and an (i), small print behind an (i),
// and Home's "Copies waiting" box listing the first three in line. Glass Off keeps today's look.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '200';
const H = require('./h.js'); const { start } = H; const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1800, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const glass = async v => { await page.evaluate(v => chrome.storage.local.set({ ppGlass: v }), v); await page.waitForTimeout(300); };
  const go = async h => { await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForTimeout(3500); };
  await glass('full');

  // 40 Home: the first three copies in line, each with both pictures, opening that copy
  await go('home');
  const hn = await page.evaluate(() => { const b = document.getElementById('homeNext'); if (!b) return null; const r = [...b.querySelectorAll('a.hnr')]; return { n: r.length, pics: r.every(a => a.querySelectorAll('img').length === 2), href: r[0] && r[0].getAttribute('href'), head: b.querySelector('.hwey').textContent }; });
  ok(hn && hn.n >= 1 && hn.n <= 3 && hn.pics, 'Home lists the first copies in line with both pictures (' + JSON.stringify(hn) + ')');
  ok(hn && /^#found\?open=/.test(hn.href), 'each line opens that copy in Copies found');
  if (hn && hn.href) { await page.locator('#homeNext a.hnr').first().click(); await page.waitForTimeout(2500); ok(!!(await page.$('#drawer')), 'clicking it opens the copy panel'); }

  // 37 the copy panel: fact actions are pills, the dots between them are hidden, divider lines
  const facts = await page.evaluate(() => { const d = document.querySelector('#drawer'); if (!d) return null; const sep = d.querySelector('.calm-sub .csep'), pill = d.querySelector('.calm-sub :is(a,button):not(.picaddr)'), dt = [...d.querySelectorAll('dl.facts>dt')][1];
    return { sep: sep ? getComputedStyle(sep).display : 'none', pill: pill ? getComputedStyle(pill).borderTopLeftRadius : '', line: dt ? getComputedStyle(dt).borderTopWidth : '' }; });
  ok(facts && facts.sep === 'none', 'the dots between fact actions are hidden under glass');
  ok(facts && parseFloat(facts.pill) >= 10, 'fact actions are small pill buttons (' + (facts && facts.pill) + ')');
  ok(facts && facts.line === '1px', 'facts have divider lines (' + (facts && facts.line) + ')');

  // 35 number tiles: label on top, big number, 8-week line on the Weekly summary
  await page.evaluate(() => { const o = {}; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5); o[glDay(d)] = { full: 50 + i, found: 3 }; } return chrome.storage.local.set({ fcDays: o }); });
  await go('weekly');
  const wk = await page.evaluate(() => { const t = document.querySelector('#wkTiles .kt2'); if (!t) return null; const l = t.querySelector('.l'), b = t.querySelector('b.num'), sp = t.querySelector('.gl-spark');
    return { labelTop: l.getBoundingClientRect().top < b.getBoundingClientRect().top, big: parseFloat(getComputedStyle(b).fontSize), spark: !!sp && getComputedStyle(sp).display !== 'none', pts: sp ? sp.querySelector('path.l').getAttribute('d').split(/[ML]/).length - 1 : 0 }; });
  ok(wk && wk.labelTop && wk.big >= 28, 'number tiles show the label on top of a big number (' + JSON.stringify(wk) + ')');
  ok(wk && wk.spark && wk.pts >= 2, 'Weekly tiles have a small line of the last weeks');

  // 36 + 39 Keep searching: empty box = one line + button, small print behind an (i)
  await go('keep');
  const kp = await page.evaluate(() => { const i = document.querySelector('#keepSites .gl-i'), sm = document.querySelector('#keepSites .gl-small');
    return { i: i ? getComputedStyle(i).display : 'none', help: i ? i.dataset.help.length : 0, small: sm ? getComputedStyle(sm).display : '' }; });
  ok(kp.i !== 'none' && kp.help > 20, 'Search sites heading has an (i) with the long sentence');
  ok(kp.small === 'none', 'the small print paragraph is tucked behind it under glass');

  // 38 Health: one line per row, status word by the dot, sentence behind (i)
  await go('health');
  const hl = await page.evaluate(() => { const r = document.querySelector('.sx-light'); if (!r) return null; const w = r.querySelector('.sx-word'), i = r.querySelector('.sx-i'), s = r.querySelector('.sx-tt>span:not(.sx-i)');
    return { word: w ? w.textContent.trim() : '', wd: w ? getComputedStyle(w).display : 'none', i: i ? getComputedStyle(i).display : 'none', s: s ? getComputedStyle(s).display : 'none', help: i ? i.dataset.help : '' }; });
  ok(hl && hl.word && hl.wd !== 'none', 'Health rows show a status word (' + (hl && hl.word) + ')');
  ok(hl && hl.i !== 'none' && hl.s === 'none' && hl.help.length > 3, 'the full sentence moves behind the (i)');
  await page.focus('.sx-light .sx-i'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { const t = document.querySelector('.tip'); return !!t && !t.hidden && t.textContent.length > 3; }), 'tabbing to the (i) shows the sentence');

  // Glass Off: today's look, nothing extra shows
  await glass('off');
  const off = await page.evaluate(() => { const r = document.querySelector('.sx-light'); return { w: getComputedStyle(r.querySelector('.sx-word')).display, i: getComputedStyle(r.querySelector('.sx-i')).display, s: getComputedStyle(r.querySelector('.sx-tt>span:not(.sx-i)')).display }; });
  ok(off.w === 'none' && off.i === 'none' && off.s !== 'none', 'with glass Off Health rows look like today (' + JSON.stringify(off) + ')');
  await go('keep');
  const koff = await page.evaluate(() => { const i = document.querySelector('#keepSites .gl-i'), sm = document.querySelector('#keepSites .gl-small'); return [i && getComputedStyle(i).display, sm && getComputedStyle(sm).display]; });
  ok(koff[0] === 'none' && koff[1] !== 'none', 'with glass Off the small print shows as before');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
