// Check-up after the calm look (Ben's picks 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14):
// Stolen copies never hidden by the country list (grey country tag); Home counts the same new
// copies as Copies found and the menu number; Evidence › Overview says Stolen copies are not
// captured by themselves, has no Verify a pack button and shows the real shortcut; New search,
// All searches and the tool pages have the usual page title and status tiles; Open odd files
// doesn't promise RAW; short "How it's used" words; the Damages column hides when empty; the
// copy panel keeps the title line tidy; the browser tab names the page; Home's register-in-time card.
process.env.NP = process.env.NP || '600'; process.env.NC = process.env.NC || '120';   // before seed.js is read
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  const go = async (r, ms = 2500) => { await page.goto(url('app.html#' + (r === 'help' ? 'home' : 'help'))); await page.waitForTimeout(300); await page.goto(url('app.html#' + r)); await page.waitForTimeout(ms); };

  // ---- 1: Stolen copies from a country not shown still show, with a country tag
  const want = await page.evaluate(async () => (await FC.allCopies()).filter(c => c.status === 'stolen').length);
  await go('found');
  await page.click('[data-act="ffilter"][data-v="Stolen"]'); await page.waitForTimeout(2000);
  const st = await page.evaluate(() => ({ n: +document.querySelector('[data-act="ffilter"][data-v="Stolen"]').textContent.replace(/\D/g, ''), tags: document.querySelectorAll('.frow .ctrytag').length }));
  ok(st.n === want, `The Stolen tab counts every Stolen copy (${st.n} of ${want})`);
  ok(st.tags > 0, 'Stolen copies from a country not on the Showing list carry a grey country tag: ' + st.tags);

  // ---- 2: Home counts the same new copies as the menu number and Copies found
  await page.evaluate(() => chrome.storage.local.remove('ppHomeSum'));
  await go('home', 3500);
  const h = await page.evaluate(async () => ({ tile: PP_BADGES.newCopies, badge: await FC.countNew(), dup: /New copies to answer/.test(document.querySelector('.hnew').textContent) }));
  ok(h.tile === h.badge && h.badge > 0 && !h.dup, `The menu number is the real count of new copies, and Home doesn't repeat it as a tile (4.115) (${h.tile} = ${h.badge})`);

  // ---- 3, 4, 5: Evidence › Overview
  await page.evaluate(() => chrome.storage.local.set({ log: [] }));
  await go('capture');
  const ov = await page.evaluate(() => ({ t: (document.querySelector('#ovEmpty') || {}).textContent || '', btns: [...document.querySelectorAll('.head .headact .btn')].map(b => b.textContent.trim()), key: (document.querySelector('#ovEmpty .cpsteps') || {}).textContent || '' }));
  ok(/not captured by themselves/.test(ov.t) && !/are captured by themselves/.test(ov.t) && /waiting for a capture/.test(ov.t), 'Overview says Stolen copies are not captured by themselves, and how many wait');
  ok(!ov.btns.some(b => /Verify a pack/.test(b)), 'Overview has no Verify a pack button: ' + ov.btns.join(' · '));
  const real = await page.evaluate(async () => ((await chrome.commands.getAll()).find(x => x.name === 'capture-page') || {}).shortcut || '');
  ok(real ? ov.key.includes(real) : /No shortcut set yet/.test(ov.key), 'Overview shows the real capture shortcut (' + (real || 'not set') + ')');

  // ---- 6: same page header on the frame pages; 13: the browser tab names the page
  for (const [r, t] of [['search', 'New search'], ['searches', 'All searches'], ['inspect', 'Inspect a photo'], ['verify', 'Verify a pack']]) {
    await go(r, 3000);
    const f = await page.evaluate(() => { const h = document.querySelector('#view > .head h1'), fr = document.querySelector('#view iframe.tool'); const d = fr && fr.contentDocument; const nh = d && d.querySelector('.nhead h1'); return { h1: h ? h.textContent.replace(/\s+/g, ' ').trim() : '', tiles: !!document.querySelector('#view > .head #statusLine'), inner: nh ? getComputedStyle(nh).display : 'none', fh: fr ? fr.getBoundingClientRect().height : 0, title: document.title }; });
    ok(f.h1.endsWith(t) && f.tiles && f.inner === 'none' && f.fh > 600, `${t}: the usual page title with status tiles, the frame's own title hidden (${f.h1}, frame ${Math.round(f.fh)} px)`);
    ok(f.title.replace(/^\(\d[\d,]*\) /, '').startsWith(t) && /· PageProof$/.test(f.title), 'The browser tab names the page: ' + f.title);
  }
  await go('found');
  const tt = await page.evaluate(() => document.title);
  ok(/^\(\d[\d,]*\) All copies · PageProof$/.test(tt), 'All copies tab shows the new-copies number: ' + tt);

  // ---- 7: Open odd files wording
  await go('tools');
  const odd = await page.evaluate(() => document.getElementById('view').textContent);
  ok(!/RAW/.test(odd) && /ZIP, RAR,? (and )?7Z/.test(odd), 'Open odd files says what it really opens');

  // ---- 9, 10: short How it's used words; Damages column hides when empty
  // All copies review pick 9 (2026-12-03): the column is off by default; turn it on to check its words.
  await page.evaluate(() => chrome.storage.local.get('fcCols').then(r => chrome.storage.local.set({ fcNoUseCol: 1, fcCols: Object.assign({}, r.fcCols || {}, { use: true }) })));
  await go('found');
  await page.evaluate(async () => { state.fCols.use = true; await render(true); }); await page.waitForTimeout(800);
  const cols = await page.evaluate(() => ({ use: [...document.querySelectorAll('.frow .cc-use')].map(e => e.textContent.trim()), dmgHead: !![...document.querySelectorAll('#colHead .cc-dmg')].filter(e => e.offsetParent).length, dmgRow: [...document.querySelectorAll('.frow .cc-dmg')].filter(e => e.offsetParent).length, anyDmg: [...document.querySelectorAll('.frow')].length }));
  ok(cols.use.length && cols.use.map(u => u.replace(/^Use/, '')).every(u => /^(On their site|Embed|Social post|Shop or ad|Not known)$/.test(u)), 'How it\'s used shows short words: ' + [...new Set(cols.use)].join(', '));
  ok(!cols.dmgHead && !cols.dmgRow, 'The Damages column is hidden when no copy in the list has a value');

  // ---- 11: the copy panel keeps the title line tidy
  await page.click('.frow[data-act="openrow"]'); await page.waitForTimeout(1500);
  const pn = await page.evaluate(() => { const a = document.querySelector('#view > .head.foundhead > .headact'); return { open: !!document.querySelector('#view > aside.drawer'), hid: a ? getComputedStyle(a).display === 'none' : true }; });
  ok(pn.open && pn.hid, 'With a copy panel open, the status tiles and One at a time step out of the title line');
  await page.click('.drawer [aria-label="Close"], .drawer .dclose, .drawer button[title="Close"]').catch(() => page.keyboard.press('Escape'));
  await page.waitForTimeout(800);
  const back = await page.evaluate(() => { const a = document.querySelector('#view > .head.foundhead > .headact'); return !document.querySelector('#view > aside.drawer') ? (a ? getComputedStyle(a).display !== 'none' : false) : null; });
  ok(back !== false, 'They come back when the panel closes');

  // ---- 14: register in time (a photo published 2 months ago with no registration number)
  const reg = await page.evaluate(async () => {
    const cs = (await FC.allCopies()).filter(c => c.status === 'stolen');
    const p = await FC.DB.get('photos', cs[0].photo); const d = new Date(Date.now() - 80 * 864e5);
    const name = `${d.getMonth() + 1}.${d.getDate()}.${String(d.getFullYear()).slice(2)}_Concert_Tester.jpg`;
    p.name = name; p.rel = p.rel.replace(/[^/]+$/, name); await FC.DB.putMany('photos', [p]);
    await chrome.storage.local.remove('ppHomeSum');
    return PP_CHECKS.pubDate(p) ? 1 : 0;
  });
  await go('home', 3500);
  // 2026-12-10 (Ben): "register in time" is off Home; Registrations still has it.
  const job = await page.evaluate(() => !!document.getElementById('jobRegister'));
  ok(reg && !job, 'the register-in-time line is not on Home (taken off 2026-12-10)');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All check-up checks passed');
  process.exit(fails ? 1 : 0);
})();
