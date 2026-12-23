// All copies, simpler, and the folding menu (2026-12-23, Ben's picks): the menu on the left, four tabs,
// one Filter window, one View window, one "left out" note, one box per site, the usual order and the
// colored bar. Pretend photos and sites only.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1536, height: 730 } });
  const page = await ctx.newPage(), W = ms => page.waitForTimeout(ms);
  await page.setViewportSize({ width: 1536, height: 730 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await W(1000);
  await seed(page);
  // One client with sites for every step of the usual order, one of them in another country, one spam blog.
  const client = await page.evaluate(async () => {
    const all = await FC.DB.all('copies'), ph = (await FC.DB.all('photos')).filter(p => p.client);
    const by = {}; for (const p of ph) (by[p.client] = by[p.client] || []).push(p);
    const name = Object.keys(by).sort((a, b) => by[b].length - by[a].length)[0], mine = by[name], ids = new Set(mine.map(p => p.id));
    const tpl = all.find(c => c.status === 'new' && c.match === 'same');
    for (const c of all) if (ids.has(c.photo)) await FC.DB.del('copies', c.id);
    const add = (site, i, x) => { const p = mine[i % mine.length], key = site + '/story-' + i; return Object.assign({}, tpl, { id: p.id + '|' + key, key, url: 'https://' + site + '/story-' + i, site, photo: p.id, client: name, status: 'new', match: 'same', pct: 60, title: 'Headline ' + i + ' of the day', country: '', firstSeen: new Date().toISOString() }, x); };
    await FC.DB.putMany('copies', [
      add('zebra-example.com', 1, { status: 'stolen', answered: new Date().toISOString() }), add('zebra-example.com', 2, { pct: 55 }), add('zebra-example.com', 3, { match: 'maybe', pct: 90 }), add('zebra-example.com', 4, { pct: 70 }),
      add('best-example.com', 5, { pct: 88 }), add('top-example.com', 6, { pct: 97 }), add('cherry-example.com', 7), add('apple-example.com', 8, { pct: 65 }), add('banana-example.com', 9, { title: '' }),
      ...(mine.length > 2 ? [0, 1, 2].map(i => add('zebra-example.com', i, { id: mine[i].id + '|zebra-example.com/gallery', key: 'zebra-example.com/gallery', pk: 'zebra-example.com/gallery', url: 'https://zebra-example.com/gallery', title: 'Three photos in one story', status: 'later' })) : []),
      add('away-example.co.uk', 10, { country: 'United Kingdom' }),
    ]);
    return name;
  });
  const open = async h => { await page.goto(url('app.html#' + h)); await page.reload(); await W(1800); };
  await open('found');
  const set = async s => { await page.evaluate(async s => { state.fz = null; Object.assign(state, s); await render(true); }, s); await W(500); };
  await set({ fClient: client });

  // ---- the usual order, and one box per site
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('.clist:not([data-for="weak"]) .sbox')].map(b => b.querySelector('.ssn').textContent.trim()));
  const o = await boxes();
  ok(o.join() === ['zebra', 'top', 'best', 'apple', 'banana', 'cherry'].map(x => x + '-example.com').join(), 'Stolen before first, then the best matches, then A to Z (' + o.join(', ') + ')');
  const z = await page.evaluate(() => { const b = document.querySelector('.sbox'); return { rows: [...b.querySelectorAll('.frow')].map(r => r.querySelector('.mpill').textContent.trim()), names: b.textContent.split('zebra-example.com').length - 1, dots: b.querySelectorAll('.bxdots').length, tag: /stolen before/i.test(b.querySelector('.scol').textContent), ttl: b.querySelector('.ttl').textContent, addr: b.querySelector('.curl').textContent.trim() }; });
  ok(z.rows.length === 3 && /70%/.test(z.rows[0]) && /55%/.test(z.rows[1]) && /^Maybe/.test(z.rows[2]), 'Inside a site: sure copies first, then the Maybes (' + z.rows.join(' | ') + ')');
  ok(z.names === 1 && z.dots === 1 && z.tag, 'The site\'s name, warning and ••• stand once beside its copies');
  ok(/^Headline/.test(z.ttl) && /^\/story-/.test(z.addr), 'Headline first, then the address without the site (' + z.ttl + ', ' + z.addr + ')');
  ok(await page.evaluate(() => { const b = [...document.querySelectorAll('.sbox')].find(x => /banana/.test(x.textContent)); return !b.querySelector('.ttl') && /story-9/.test(b.querySelector('.curl').textContent); }), 'A page with no headline shows its address alone');
  // another sort wins
  await page.click('.vieww > summary'); await page.click('.vwin [data-v="fSort|pct"]'); await W(600);
  const by = await boxes();
  ok(by[0] === 'top-example.com' && by.indexOf('zebra-example.com') > 0, 'A sort picked in View wins (' + by.slice(0, 3).join(', ') + ')');
  await page.click('.vieww > summary'); await page.click('.vwin [data-v="fSort|norm"]'); await W(600);
  ok((await boxes()).join() === o.join(), 'Usual order puts it back');
  // answers are plain words until you point at the row
  await page.mouse.move(700, 100); await W(200);
  const btn = () => page.evaluate(() => getComputedStyle(document.querySelector('.srows .frow .btn.stolen')).borderTopColor);
  const quiet = await btn(); await page.hover('.srows .frow .cinfo'); await W(200); const loud = await btn();
  ok(/, 0\)$|transparent/.test(quiet) && loud !== quiet, 'The answers get their boxes when you point at the row (' + quiet + ' / ' + loud + ')');
  // fold and the ••• menu
  await page.click('.sbox .ssn'); await W(500);
  ok(await page.evaluate(() => !document.querySelector('.sbox').querySelector('.frow') && /Show the 3 copies/.test(document.querySelector('.sbox .srest').textContent)), 'A click on the name folds the box');
  await page.click('.sbox .srest'); await W(500);
  await page.click('.sbox .bxdots'); await W(300);
  const menu = await page.evaluate(() => { const m = document.getElementById('rowMenu'), r = m.getBoundingClientRect(); return { t: m.textContent.replace(/\s+/g, ' '), left: r.left, side: document.getElementById('side').getBoundingClientRect().right }; });
  ok(/All 3 stolen/.test(menu.t) && /Pick all 3 copies/.test(menu.t) && /For every client/.test(menu.t) && menu.left >= menu.side, 'One ••• holds every answer for the site, beside the button');
  await page.click('#rowMenu .mlicensed'); await W(150);
  ok(!(await boxes()).includes('zebra-example.com'), 'Answering the whole site takes its box away at once');
  await W(900); await page.keyboard.press('u'); await W(1200); await page.evaluate(() => { state.open = ''; return render(true); }); await W(500);
  ok((await boxes()).includes('zebra-example.com'), 'One Undo brings it back');

  // ---- left out: one note, each copy counted once
  const left = await page.evaluate(() => ({ t: document.querySelector('.outsum').textContent.replace(/\s+/g, ' '), rows: [...document.querySelectorAll('.outrow')].map(r => r.dataset.k + ':' + r.querySelector('b').textContent), lines: document.querySelectorAll('.ctryline, .spamline, .activebar, .qfrow').length, list: LIST.length }));
  ok(/^1 left out/.test(left.t) && left.rows.join() === 'country:1' && left.lines === 0, 'One note says what is left out (' + left.t + ', ' + left.rows.join() + ')');
  await page.click('.outw > summary'); await page.click('.outrow[data-k="country"] button'); await W(700);
  ok(await page.evaluate(n => LIST.length === n + 1 && state.fAllCtry, left.list), 'Show brings them into the list');
  if (!await page.evaluate(() => document.querySelector('.outw').open)) await page.click('.outw > summary');
  await page.click('.outrow[data-k="country"] button'); await W(700);
  ok(await page.evaluate(n => LIST.length === n, left.list), 'Leave out again takes them out');
  await page.mouse.click(700, 100); await W(200);

  // ---- several of your photos on one page (Ben 2026-12-23): headline and link once, over the copies
  await page.evaluate(async () => { const cs = (await FC.DB.all('copies')).filter(c => c.key === 'zebra-example.com/gallery'); await FC.DB.putMany('copies', cs.map(c => Object.assign(c, { status: 'new' }))); }); await open('found'); await set({ fClient: client });
  const pl = await page.evaluate(() => { const l = document.querySelector('.pgline'), b = l && l.closest('.sbox'), r = b ? [...b.querySelectorAll('.inpage')] : []; const a = l && l.querySelector('.pgt').getBoundingClientRect(), z = l && l.querySelector('.acts').getBoundingClientRect(); return { say: l && l.querySelector('.pgn').textContent, n: r.length, ttl: b && b.innerText.split('Three photos in one story').length - 1, link: b && b.querySelectorAll('a.curl[href$="/gallery"]').length, own: r.every(x => x.querySelector('.pname').textContent && x.querySelectorAll('.cpair img').length === 2 && x.querySelector('.btn.stolen')), clear: l && a.right <= z.left, h: l && l.offsetHeight }; });
  ok(/3 photos on 1 page/.test(pl.say) && pl.n === 3 && pl.ttl === 1 && pl.link === 1 && pl.own && pl.clear && pl.h <= 48, 'Three photos on one page: headline and link once on one line, each copy with its own photos and answers (' + JSON.stringify(pl) + ')');
  await page.click('.pgline .pgn'); await W(500);
  ok(await page.evaluate(() => !document.querySelector('.inpage') && document.querySelectorAll('.pgline .pgpics img').length === 3), 'A click on it folds them to the three small photos');
  await page.click('.pgline .pgn'); await W(500); await page.click('.pgline .btn.stolen'); await W(150);
  ok(await page.evaluate(() => !document.querySelector('.inpage') && !document.querySelector('.pgline')), 'Stolen all answers them together, and the line goes too');
  await W(900); await page.evaluate(() => { state.open = ''; state.fClient = 'Any'; return render(true); }); await W(400);

  // ---- the Filter window
  await set({ fClient: 'Any' });
  ok(await page.evaluate(() => [...document.querySelectorAll('.toolbar .cmd:not(.pileb)')].map(b => b.textContent.replace(/[^A-Za-z]/g, '')).join() === 'Filter,View'), 'Two buttons above the list: Filter and View (beside the Maybe pile, when there are Maybes)');
  await page.click('.fltb'); await W(400);
  const all = await page.evaluate(() => LIST.length);
  const row = page.locator('.fwc[data-for="show"] .frw').first(), n = +(await row.locator('.num').textContent()).replace(/\D/g, '');
  await row.locator('input').click(); await W(600);
  const f1 = await page.evaluate(() => ({ open: !!document.getElementById('fltWin'), n: LIST.length, badge: (document.querySelector('.fln') || {}).textContent, pill: document.querySelectorAll('.fpills .stag').length, foot: document.querySelector('.fwf b').textContent, showing: (document.querySelector('.showing') || {}).textContent || '' }));
  ok(f1.open && f1.n === n && n < all && f1.badge === '1' && f1.pill === 1 && +f1.foot === n && /\d+ of \d+ showing/.test(f1.showing), 'A tick filters at once, the window stays open, and the filter stands beside the button (' + JSON.stringify(f1) + ', number said ' + n + ')');
  await page.click('.fwin [data-act="fnormal"]'); await W(600);
  ok(await page.evaluate(n => LIST.length === n && !document.querySelector('.fln') && !!document.getElementById('fltWin'), all), 'Back to normal takes every filter off');
  await page.click('.fwin [data-v="key"]'); await W(400);
  ok(/Worth a look/.test(await page.textContent('.fwset')), 'What do the icons mean? opens at the bottom');
  const fit = await page.evaluate(() => { const r = document.getElementById('fltWin').getBoundingClientRect(); return { b: r.bottom <= innerHeight, l: r.left >= document.getElementById('side').getBoundingClientRect().right }; });
  ok(fit.b && fit.l, 'The window never runs off the screen');
  await page.keyboard.press('Escape'); await W(200);
  ok(await page.evaluate(() => !document.getElementById('fltWin') && document.activeElement.matches('.fltb')), 'Esc closes it and gives the button back');
  await page.click('.fltb'); await W(400); await page.mouse.click(760, 100); await W(200);
  ok(await page.evaluate(() => !document.getElementById('fltWin') && !state.showFilters), 'A click outside closes it');

  // ---- four tabs
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.ansbar > *')].map(b => (b.querySelector('summary') || b).textContent.replace(/[\d\s,▾]+/g, ' ').trim()));
  ok(tabs.join() === 'New,Check later,Stolen,More', 'Four tabs: ' + tabs.join(', '));
  await page.click('.moretab > summary'); await page.click('.moretabs [data-v="Licensed"]'); await W(700);
  ok(await page.evaluate(() => state.fFilter === 'Licensed' && /^Licensed/.test(document.querySelector('.moretab > summary').textContent.trim()) && document.querySelector('.moretab > summary').matches('.on') && !document.querySelector('.moretab').open), 'The open one\'s name takes the place of More');
  await page.click('.ansbar [data-v="New"]'); await W(700);

  // ---- the menu on the left
  const side = () => page.evaluate(() => { const s = document.getElementById('side').getBoundingClientRect(), v = document.getElementById('view').getBoundingClientRect(); return { w: Math.round(s.width), view: Math.round(v.left), names: document.querySelector('#side .nav .t').getClientRects().length }; });
  await page.mouse.move(800, 400); await W(400);
  const s0 = await side(); await page.hover('#side .nav'); await W(450); const s1 = await side();
  ok(s0.w === 60 && !s0.names && s1.w === 224 && s1.names && s1.view === s0.view, 'The menu is a strip of icons and opens over the page when you point at it (' + JSON.stringify([s0, s1]) + ')');
  await page.mouse.move(800, 400); await W(500);
  ok((await side()).w === 60, 'It folds again when you leave it');
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Tab'); await W(300);
  const tabbed = await page.evaluate(() => document.getElementById('side').contains(document.activeElement));
  ok(!tabbed || (await side()).w === 224, 'Tab opens it too');
  await page.hover('#side .nav'); await W(450); await page.click('#sidePin'); await page.mouse.move(800, 400); await W(500);
  const s2 = await side();
  ok(s2.w === 224 && s2.view > s0.view + 100, 'The pin keeps it open beside the page (' + JSON.stringify([s2, await page.evaluate(() => [document.body.className, localStorage.ppSidePin])]) + ')');
  await open('home');
  ok((await side()).w === 224, 'and it is remembered on this computer');
  await page.click('#sidePin'); await page.mouse.move(800, 400); await page.evaluate(() => document.activeElement.blur()); await W(500);
  ok((await side()).w === 60, 'Pressed again, it folds');

  // ---- the colored bar: beside the list, as tall as the part of the list on the screen
  for (const [w, h] of [[1366, 650], [1920, 950], [2533, 1272]]) {
    await page.setViewportSize({ width: w, height: h }); await open('found');
    for (const y of [0, 1500]) {
      await page.evaluate(y => scrollTo(0, y), y); await W(500);
      const look = () => page.evaluate(() => { const b = document.getElementById('glRail'); if (!b || b.matches('.off')) return null; const a = b.getBoundingClientRect(), l = document.querySelector('.found-card .cbody').getBoundingClientRect(), t = document.querySelector('.top').getBoundingClientRect().bottom; return { gap: Math.round(a.left - l.right), top: Math.round(a.top - Math.max(l.top, t)), end: Math.round(a.bottom - Math.min(l.bottom, innerHeight - 8)), wide: document.documentElement.scrollWidth - innerWidth }; });
      const good = r => r && r.gap >= 6 && Math.abs(r.top) <= 2 && Math.abs(r.end) <= 2 && r.wide <= 0;
      let r = await look(); for (let i = 0; i < 10 && !good(r); i++) { await W(300); r = await look(); }   // (a busy computer draws the scroll late)
      ok(good(r), `${w} wide, scrolled ${y}: the bar covers nothing and is as tall as the list (${JSON.stringify(r)})`);
    }
  }
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await ctx.close(); process.exit(fails ? 1 : 0);
})();
