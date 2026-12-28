// 2026-12-23 (Ben): the copy details are a window in the middle of the screen, not a panel on the
// right: it fits every screen, the magnifier is on both pictures, the button to their website, the
// registration or application number under Your client's photo, the picture's link under Their copy.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '90';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  await ctx.route(/^https?:\/\/(?!127|localhost)/, r => r.abort());
  const page = await ctx.newPage();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.setViewportSize({ width: 1920, height: 950 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  await page.goto('about:blank'); await page.goto(url('app.html#found')); await page.bringToFront(); await page.waitForTimeout(1800);

  await page.locator('.frow[data-act="openrow"] .l3').first().click(); await page.waitForSelector('#drawer .cpwin'); await page.waitForTimeout(600);
  // ---- it fits every screen without scrolling, in the middle
  const box = () => page.evaluate(() => { const w = document.querySelector('.cpwin'), r = w.getBoundingClientRect(), s = document.getElementById('dscroll'); return { w: Math.round(r.width), h: Math.round(r.height), mid: Math.abs(r.left + r.width / 2 - document.getElementById('drawer').clientWidth / 2) < 2 && Math.abs(r.top + r.height / 2 - innerHeight / 2) < 2, in: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, scroll: s.scrollHeight - s.clientHeight, cut: [...w.querySelectorAll('.dhead > *, .cp-v, .cp-look, .cp-look b, .cp-c h3 > span, .cp-c .cp-b, .cp-c .tag, .dfoot')].filter(x => x.clientWidth && x.scrollWidth > x.clientWidth + 1).map(x => x.className + ':' + x.textContent.slice(0, 260)).join(), pic: Math.round(w.querySelector('.pair .frame').getBoundingClientRect().height) }; });
  const sizes = [], PIC = { 1366: 220, 1536: 300, 1920: 460, 2533: 680, 3840: 1300 };   // 2026-12-23 (Ben): the pictures come first
  for (const [w, h] of [[1366, 650], [1536, 730], [1920, 950], [2533, 1272], [3840, 2000]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); const b = await box(); sizes.push(b.w);
    ok(b.in && b.mid && b.scroll <= 0 && !b.cut && b.pic >= PIC[w], `${w} by ${h}: in the middle, everything fits (${JSON.stringify(b)})`);
  }
  ok(sizes.every((s, i) => !i || s >= sizes[i - 1]) && sizes[4] > sizes[0] + 800, 'It grows with the screen (' + sizes.join(', ') + ')');
  await page.setViewportSize({ width: 960, height: 900 }); await page.waitForTimeout(150); const nar = await box();
  ok(nar.in && !nar.cut, 'Half a screen wide it still fits side to side (' + JSON.stringify(nar) + ')');
  await page.setViewportSize({ width: 1920, height: 950 }); await page.waitForTimeout(150);

  // ---- the buttons stay in one place from copy to copy
  const at = () => page.evaluate(() => { const r = document.querySelector('#drawer [data-act="dverdict"][data-v="stolen"]').getBoundingClientRect(); return Math.round(r.left) + ',' + Math.round(r.top); });
  const a1 = await at(); await page.click('#drawer [data-act="dstep"][data-v="1"]'); await page.waitForTimeout(500); const a2 = await at(); await page.click('#drawer [data-act="dstep"][data-v="1"]'); await page.waitForTimeout(500); const a3 = await at();
  ok(a1 === a2 && a2 === a3, 'The answer buttons stay in the same place from copy to copy (' + [a1, a2, a3].join(' ') + ')');

  // ---- what Ben asked for
  const p = await page.evaluate(() => { const c = FCD.copies.find(x => x.id === state.open), go = document.querySelector('.cp-go'), img = document.querySelector('.cp-c.their .picaddr'); return { go: go.textContent.trim(), same: go.href === c.url && go.target === '_blank', next: go.nextElementSibling.className, img: !!img && img.href === c.img, imgCopy: !!document.querySelector('.cp-c.their [data-act="copytext"]') && document.querySelector('.cp-c.their [data-act="copytext"]').dataset.v === c.img }; });
  ok(p.go === 'See it on their website' && p.same && /cp-match/.test(p.next), 'The big button opens the exact page in a new tab, with how much lines up beside it');
  ok(p.img && p.imgCopy, 'Their copy has the picture\'s own link, and a button that copies it');
  const reg = async r => page.evaluate(async r => { window.REG0 = window.REG0 || FC.regFor; FC.regFor = async () => r; await render(true); await new Promise(z => setTimeout(z, 200)); return document.querySelector('.cp-c.our').textContent.replace(/\s+/g, ' '); }, r);
  const r1 = await reg({ va: 'VA 2-431-118', app: '1-14998203371', date: '2026-11-03', from: 'x' }), r2 = await reg({ app: '1-14998203371', from: 'x' });
  ok(/Registration ?VA 2-431-118 ?Registered/.test(r1) && /Application ?1-14998203371/.test(r1) && !/Add the number/.test(r1), 'A registered photo shows both numbers (' + r1 + ')');
  ok(/Application ?1-14998203371/.test(r2) && /Applied, not registered yet/.test(r2), 'An application shows its number and that it is not registered yet');
  await page.evaluate(() => { const c = FCD.copies.find(x => x.id === state.open), q = FCD.photos.get(c.photo), d = new Date(Date.now() - 20 * 864e5); q.name = (d.getMonth() + 1) + '.' + d.getDate() + '.' + String(d.getFullYear()).slice(2) + '_Street_Fair.jpg'; });
  const r3 = await reg(null), whole = await page.evaluate(() => document.querySelector('.cp-fold').textContent);
  ok(/Not registered yet, still time/.test(r3) && /Add the number/.test(r3) && !/Register by/i.test(whole), 'No number, published lately: "still time", and never a "Register by" date (' + r3 + ')');
  await page.click('#drawer [data-act="cpreg"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => document.activeElement.id === 'regIn'), 'Add the number opens a box to type it in');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !document.getElementById('regIn') && !!document.getElementById('drawer')), 'Esc closes that box and keeps the window');
  // 2026-12-24 (Ben): the registration date, or a small box right there to type it in
  ok(/Reg\. date ?November 3, 2026 ?Change/.test(r1), 'A known registration date shows under the number');
  const r4 = await reg({ va: 'VA 2-431-118', from: 'x' });
  ok(/Reg\. date ?Not known ?Save/.test(r4) && /Reg\. date/.test(r2) && !/Reg\. date/.test(r3), 'Not known: it says so, with a box beside it; a photo that still has time to register has no date line (' + r4 + ')');
  await reg({ va: 'VA 2-431-118', from: 'x', maybe: '2015-02-03', maybeFolder: 'x' });
  ok(await page.evaluate(() => document.getElementById('cpDateIn').value === '2/3/2015' && /Maybe/.test(document.querySelector('.cp-c.our').textContent)), 'A likely date from the folder name waits in the box');
  // 2026-12-28 (Ben): Actual Damages is the first sign in the window, also with no publish date.
  const act = await page.evaluate(async () => { const c = FCD.copies.find(x => x.id === state.open), q = FCD.photos.get(c.photo), was = [q.name, q.folder, c.pf]; q.name = 'rds_1.jpg'; q.folder = 'Clients/Test'; c.pf = { ...(c.pf || {}), ok: true, purpose: [], sells: {}, ads: [], published: '2017-09-07T12:00:00Z' }; FC.regFor = async () => ({ va: 'VA 2-431-118', date: '2018-07-25', from: 'x' }); await render(true); await new Promise(z => setTimeout(z, 200)); const r = { first: (document.querySelector('.cp-look .it b') || {}).textContent, pane: document.getElementById('cpPane-our').textContent.replace(/\s+/g, ' ') }; [q.name, q.folder, c.pf] = was; return r; });
  ok(act.first === 'Actual Damages' && /Published ?Not known/.test(act.pane) && /only actual damages apply/.test(act.pane), 'Actual Damages stands first, and Dates says why (' + JSON.stringify(act).slice(0, 400) + ')');
  await page.evaluate(() => { FC.regFor = window.REG0; });
  // really saved: typed, kept through a redraw behind it, saved with Enter, changed, taken away again
  const rel = await page.evaluate(async () => { const c = FCD.copies.find(x => x.id === state.open), q = FCD.photos.get(c.photo); q.name = '5.10.23_Street_Fair.jpg'; q.rel = q.rel || 'x'; q.folder = 'Clients/Test/VA 2-431-118'; await render(true); return q.folder; }); await page.waitForTimeout(400);
  const col = () => page.evaluate(() => document.querySelector('.cp-c.our').textContent.replace(/\s+/g, ' '));
  await page.click('#cpDateIn'); await page.keyboard.type('11/03/2'); await page.evaluate(async () => { document.querySelector('.cp-c.our dl').remove(); PP_SRC.delete(document.querySelector('.cp-cols')); PP_SRC.delete(document.querySelector('.cp-fold')); await render(true, true); }); await page.waitForTimeout(300);
  await page.keyboard.type('020');
  ok(await page.evaluate(() => { const i = document.getElementById('cpDateIn'); return i && i.value === '11/03/2020' && document.activeElement === i; }), 'What you type stays when the window is drawn again behind it');
  const openWas = await page.evaluate(() => state.open);
  await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  const saved = await page.evaluate(async rel => ({ d: (await FC.regFor({ folder: rel + '/sub' }) || {}).date, open: state.open }), rel);
  ok(saved.d === '2020-11-03' && saved.open === openWas, 'Enter saves the date for the whole registration, and answers nothing (' + JSON.stringify(saved) + ')');
  // (the pretend folder lives in memory only: the answer above read the photos again)
  await page.evaluate(async rel => { const c = FCD.copies.find(x => x.id === state.open), q = FCD.photos.get(c.photo); q.folder = rel; await render(true); }, rel); await page.waitForTimeout(300);
  ok(/Reg\. date ?November 3, 2020 ?Change/.test(await col()), 'and it shows (' + await col() + ')');
  await page.click('[data-act="cpdatefix"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.activeElement.id === 'cpDateIn' && document.activeElement.value === '11/3/2020'), 'Change opens the box with the date in it');
  await page.keyboard.press('Backspace'); await page.keyboard.type('nonsense'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !!document.getElementById('cpDateIn') && /Type a date/.test(document.getElementById('toast').textContent)), 'Something that is not a date is refused');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(/November 3, 2020/.test(await col()) && await page.evaluate(() => !document.getElementById('cpDateIn') && !!document.getElementById('drawer')), 'Esc puts the date back and keeps the window');
  await page.click('[data-act="cpdatefix"]'); await page.waitForTimeout(300); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  ok(await page.evaluate(async rel => !(await FC.regFor({ folder: rel })).date, rel), 'Emptied, the typed date is taken away again');

  // ---- the magnifier is on both pictures at the same spot
  const f = await page.locator('#drawer .theirs').boundingBox();
  await page.mouse.move(f.x + f.width / 2, f.y + f.height / 2); await page.mouse.move(f.x + f.width / 2 + 6, f.y + f.height / 2); await page.waitForTimeout(200);
  ok(await page.evaluate(() => [...document.querySelectorAll('#drawer .loupe')].filter(l => !l.hidden && l.offsetWidth).length) === 2, 'Pointing at one picture shows the magnifier on both');
  await page.mouse.move(4, 4); await page.waitForTimeout(150);
  ok(await page.evaluate(() => [...document.querySelectorAll('#drawer .loupe')].filter(l => !l.hidden).length) === 0, 'It goes away beside the pictures');

  // ---- More, keys, closing
  await page.click('.cp-more[data-v="our"]'); await page.waitForTimeout(200);
  const m1 = await page.evaluate(() => { const b = document.querySelector('#cpPane-our').getBoundingClientRect(), s = document.getElementById('dscroll').getBoundingClientRect(); return { shown: [...document.querySelectorAll('.dpane')].filter(x => !x.hidden).length, seen: b.top < s.bottom - 40, exp: document.querySelector('.cp-more[data-v="our"]').getAttribute('aria-expanded') }; });
  ok(m1.shown === 1 && m1.seen && m1.exp === 'true', 'More opens the rest about that part, in view (' + JSON.stringify(m1) + ')');
  await page.click('.cp-more[data-v="our"]').catch(() => {}); await page.waitForTimeout(200);
  await page.keyboard.press('s'); await page.waitForTimeout(500); const s1 = await page.evaluate(() => !!document.querySelector('#drawer .dslide')); await page.keyboard.press('s'); await page.waitForTimeout(500);
  ok(s1 && await page.evaluate(() => !!document.querySelector('#drawer .pair')), 'S switches to the slider and back');
  await page.evaluate(() => document.querySelector('#drawer [data-act="dmore"]').focus()); await page.keyboard.press('Tab');
  ok(await page.evaluate(() => document.getElementById('drawer').contains(document.activeElement)), 'Tab stays inside the window');
  await page.mouse.click(12, 500); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !document.getElementById('drawer') && !state.open), 'A click beside the window closes it');
  await page.locator('.frow[data-act="openrow"] .l3').first().click(); await page.waitForSelector('#drawer'); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !document.getElementById('drawer')), 'Esc closes it too');

  // ---- answering: the next copy opens, the note covers no button; Undo from the list opens nothing
  await page.locator('.frow[data-act="openrow"] .l3').first().click(); await page.waitForSelector('#drawer'); await page.waitForTimeout(500);
  const was = await page.evaluate(() => state.open);
  await page.keyboard.press('n'); await page.waitForTimeout(700);
  const n = await page.evaluate(() => { const t = document.getElementById('toast').getBoundingClientRect(); return { open: state.open, hit: [...document.querySelectorAll('#drawer .dfoot .btn')].filter(b => { const r = b.getBoundingClientRect(); return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }).length, win: !!document.querySelector('.cpwin') }; });
  ok(n.win && n.open && n.open !== was, 'Remove opens the next copy in the same window');
  ok(n.hit === 0, 'The "why" note covers none of the buttons at the bottom');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.evaluate(() => { const r = document.querySelector('.frow [data-act="rowans"][data-v^="licensed|"]'); r.click(); }); await page.waitForTimeout(900);
  await page.keyboard.press('u'); await page.waitForTimeout(900);
  ok(await page.evaluate(() => !document.getElementById('drawer')), 'Undo of an answer on a row opens no window');
  // ---- 2026-12-23 (Ben): never which part they cut off; what to look at stands on the line, or in a row when there is a lot
  await page.locator('.frow[data-act="openrow"] .l3').first().click(); await page.waitForSelector('#drawer .cpwin'); await page.waitForTimeout(500);
  const warn = more => page.evaluate(async more => {
    const c = FCD.copies.find(x => x.id === state.open); c.cut = { t: 0.16, l: 0.12 }; c.risk = { level: 'ok', why: [] }; c.spam = null;
    Object.assign(c, more ? { known: 1, credit: 'removed', repeat: 3, repeatWho: 'this site' } : { known: 0, credit: 'removed', repeat: 0 }); await render(true); await new Promise(z => setTimeout(z, 300));
    const L = document.querySelector('.cp-look').getBoundingClientRect(), M = document.querySelector('.cp-match').getBoundingClientRect();
    return { names: [...document.querySelectorAll('.cp-look b')].map(x => x.textContent), say: /cut off|leaves out/i.test(document.querySelector('.cp-fold').textContent), line: L.top < M.bottom && L.left >= M.right, n: document.querySelectorAll('.cp-look .it').length };
  }, more);
  const w1 = await warn(false), b1 = await box(), w2 = await warn(true), b2 = await box();
  ok(!w1.say && !w2.say && w1.line && !b1.cut && b1.scroll <= 0, 'Nothing about the part they cut off, and a warning stands beside "Same photo" (' + JSON.stringify([w1, b1]) + ')');
  ok(w2.n >= 3 && !w2.line && !b2.cut && b2.scroll <= 0 && b2.pic > 300, 'Many warnings get a row of their own and nothing is cut (' + JSON.stringify([w2, b2]) + ')');
  await page.setViewportSize({ width: 1366, height: 650 }); await page.waitForTimeout(150); const b3 = await box();
  ok(!b3.cut && b3.scroll <= 0 && b3.pic >= 150, 'The same on a laptop (' + JSON.stringify(b3) + ')');
  const say = page.locator('.cp-look .it', { hasText: 'Credit removed' }); await say.click();
  ok(await say.locator('small').isVisible(), 'On a laptop a click on a warning says why');
  await page.evaluate(async () => { const c = FCD.copies.find(x => x.id === state.open); c.risk = { level: 'watch', why: ['odd name'] }; await render(true); }); await page.waitForTimeout(300);
  await page.locator('.cp-look .it', { hasText: 'Worth a look' }).click(); await page.waitForTimeout(200);
  ok(await page.evaluate(() => state.dTab === 'site' && !document.getElementById('cpPane-site').hidden), 'or opens the part it is about');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed ' + String(e).slice(0, 400)); process.exit(1); });
