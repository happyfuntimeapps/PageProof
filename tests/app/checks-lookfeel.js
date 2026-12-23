// 2026-12-21 look and feel picks, part 1: laptops, the menu, scroll bars, icons, green for Same photo.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '80';
const H = require('./h.js'), { seed } = require('./seed.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const { ctx, url } = await H.start({ viewport: { width: 1440, height: 800 }, reducedMotion: 'reduce' });
  await ctx.route(/^https:\/\/(?!.*happyfuntimeapps)/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => { console.log('PAGE ERROR ' + e); bad++; });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800); await seed(page);
  const open = async (r, w, h, sel) => { await page.setViewportSize({ width: w, height: h }); await page.goto(url('app.html#' + r)); await page.reload(); await page.waitForSelector(sel, { timeout: 30000 }); await page.waitForTimeout(900); };
  // A page slides up 4 px as it opens (pagein in app.css). On a slow computer that was still running here.
  const over = () => page.evaluate(async () => {
    await Promise.all(document.getAnimations().filter(a => a.animationName === 'pagein').map(a => a.finished.catch(() => {})));
    return document.documentElement.scrollHeight - innerHeight;
  });
  // 1 Home: the work card is never squeezed
  for (const w of [1410, 1440, 1490, 1600]) {
    await open('home', w, 800, '#homeWork .hwl');
    const b = await page.evaluate(() => { const l = document.querySelector('.hwl').getBoundingClientRect(), r = document.querySelector('.hwr'); const q = r && r.getBoundingClientRect(); return { w: l.width, clash: !!q && q.left < l.right - 1 && q.top < l.bottom - 1, t: document.querySelector('.hwt').offsetHeight }; });
    ok(b.w > 380 && !b.clash && b.t < 60, `Home at ${w} wide: the work card has room (${Math.round(b.w)} px, title ${b.t} px tall)`);
  }
  // 2 One at a time: every answer button on the screen, nothing cut off
  for (const [w, h] of [[1300, 720], [1440, 800], [1536, 730], [2533, 1272]]) {
    await open('review', w, h, '.rvn-ans button');
    const b = await page.evaluate(() => ({ cmd: document.querySelector('.rvn-cmd').getBoundingClientRect().bottom, cut: [...document.querySelectorAll('.rvn-ans button, .rvn-cmd .btn')].filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim()), pic: document.querySelector('.rvn-pics .pic').clientHeight, vh: innerHeight }));
    ok(b.cmd <= b.vh && !b.cut.length && b.pic > 200 && await over() <= 0, `One at a time at ${w} x ${h}: all buttons fit, photos ${b.pic} px tall${b.cut.length ? ', cut off: ' + b.cut : ''}`);
  }
  // 6 green means the same photo, also here
  const g = await page.evaluate(() => { const m = document.querySelector('.mbox'); m.className = 'mbox same'; const ink = getComputedStyle(m.querySelector('.mpill')).color; const p = document.createElement('i'); p.style.color = 'var(--ok)'; m.append(p); return ink === getComputedStyle(p).color; });
  ok(g, 'One at a time: Same photo is green, like All copies');
  // 3 the menu: one line per name and no scroll bar of its own
  // (kept open with its pin: since 2026-12-23 it folds to a strip of icons)
  await page.evaluate(() => localStorage.setItem('ppSidePin', '1'));
  for (const r of ['found', 'tools', 'settings']) {
    await open(r, 1536, 730, '.side .subs a');
    const m = await page.evaluate(() => { const s = document.querySelector('.side'); return { over: s.scrollHeight - s.clientHeight, two: [...s.querySelectorAll('.nav .t b, .subs a')].filter(e => { const x = document.createRange(); x.selectNodeContents(e); return new Set([...x.getClientRects()].map(q => Math.round(q.top / 12))).size > 2 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent) }; });
    ok(m.over <= 0 && !m.two.length, `The menu fits at 730 px tall on ${r}${m.two.length ? ', too long: ' + m.two : ''}`);
  }
  await page.evaluate(() => localStorage.setItem('ppSidePin', '0'));
  // 4 a short page doesn't scroll, and the files page has no second scroll bar
  await open('tools', 2533, 1272, '.tn-tile'); ok(await over() <= 0, 'Tools: no scroll bar when everything fits');
  await open('files', 2533, 1272, 'iframe.tool'); await page.waitForFunction(() => { const f = document.querySelector('iframe.tool'), d = f && f.contentDocument; return d && d.readyState === 'complete' && d.documentElement.scrollHeight <= f.clientHeight; }, null, { timeout: 10000 }).catch(() => {});
  const ff = await page.evaluate(() => { const f = document.querySelector('iframe.tool'); return [f.contentDocument.documentElement.scrollHeight, f.clientHeight]; }), fo = await over();
  ok(fo <= 0 && ff[0] <= ff[1], 'Open or convert files: no scroll bars when everything fits' + (fo > 0 || ff[0] > ff[1] ? ' ' + [fo, ...ff] : ''));
  // 5 icons you can see
  await open('keep', 2533, 1272, '.btn.primary');
  ok(await page.evaluate(() => { const s = [...document.querySelectorAll('.btn.primary svg')]; return s.length > 0 && s.every(x => getComputedStyle(x).color !== getComputedStyle(x.closest('.btn')).backgroundColor); }), 'No blue icon on a blue button');
  await open('settings', 2533, 1272, '.sx-ic');
  ok(await page.evaluate(() => [...document.querySelectorAll('.sx-ic')].every(e => !e.querySelector('svg') || e.querySelector('svg').innerHTML.trim())), 'Every Settings row has its icon');
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); await ctx.close(); process.exit(bad ? 1 : 0);
})();
