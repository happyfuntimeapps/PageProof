// Match layouts (2026-12-23, Ben's picks 4 to 9 and a better single row): the Signs column, Group: Photo
// with your photo once, Group: Site with the site once, Group: When found, one line per answered
// copy, whole pictures, and the two fixes with a copy open. Pretend photos and sites only.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '80';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 2533, height: 1272 } });
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 2533, height: 1272 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  // three copies on one site, and days to group by (noon, so the time of the run never matters)
  await page.evaluate(async () => {
    const day = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return n ? d.toISOString() : new Date().toISOString(); };
    const cs = (await FC.DB.all('copies')).filter(c => c.status === 'new' && c.match !== 'maybe' && !c.acct).slice(0, 8);
    cs.forEach((c, i) => { if (i < 3) { c.site = 'threecopies-example.com'; c.url = 'https://www.threecopies-example.com/2026/story-' + i; c.key = 'threecopies-example.com/2026/story-' + i; c.photo = cs[0].photo; c.client = cs[0].client; } c.country = ''; c.firstSeen = day([0, 1, 3, 12, 60, 0, 1, 3][i]); });
    await FC.DB.putMany('copies', cs);
  });
  await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(2200);
  const set = async s => { await page.evaluate(async s => { state.fz = null; Object.assign(state, s); await render(true); }, s); await page.waitForTimeout(500); };
  const row = '.clist .frow:not(.grow)';

  // ---- the single row
  await set({ fView: 'client', fFilter: 'New' });
  const one = await page.evaluate(row => {
    const X = e => Math.round(e.getBoundingClientRect().left), rs = [...document.querySelectorAll(row)].slice(0, 30), h = document.querySelector('.calmhdr');
    const signs = rs.flatMap(r => [...r.querySelectorAll('.l1t:not(:empty), .l4s')]).map(X);
    const pics = rs[0].querySelectorAll('.cpair img');
    return { head: X(h.querySelector('.hsg')), signs: [...new Set(signs)], name: Math.abs(X(h.querySelector('.cinfo')) - X(rs[0].querySelector('.cinfo'))), fit: [...pics].map(i => getComputedStyle(i).objectFit).join(), per: new Set(rs.map(r => Math.round(r.getBoundingClientRect().top))).size === rs.length, two: rs[0].querySelectorAll('.cpair img').length };
  }, row);
  ok(one.signs.length === 1 && Math.abs(one.signs[0] - one.head) < 3 && one.name < 3, 'Every sign stands in one column under its title (' + JSON.stringify(one) + ')');
  ok(one.per && one.two === 2, 'One copy per line, both pictures on it');
  ok(one.fit === 'contain,contain', 'The small pictures are shown whole');

  // ---- Group: Photo
  await set({ fView: 'photo' });
  const ph = await page.evaluate(() => { const g = document.querySelector('.pgrp'), rs = [...g.querySelectorAll('.frow')]; const L = e => e.getBoundingClientRect(); return { n: document.querySelectorAll('.pgrp').length, big: L(g.querySelector('.gthumb')).width, ours: document.querySelectorAll('.pgrp .frow img.ours').length, theirs: rs.every(r => r.querySelectorAll('.cpair img').length === 1), left: L(g.querySelector('.ghead')).right <= L(rs[0]).left, client: !!g.querySelector('.cc-client'), head: Math.abs(L(document.querySelector('.calmhdr .cinfo')).left - L(rs[0].querySelector('.cinfo')).left) }; });
  ok(ph.n > 3 && ph.ours === 0 && ph.theirs && ph.left && ph.big > 120 && !ph.client && ph.head < 3, 'Group: Photo shows your photo once, beside its copies (' + JSON.stringify(ph) + ')');
  // an answer keeps the other rows and the photo in place (no rebuild)
  const keep = await page.evaluate(async () => { const g = [...document.querySelectorAll('.pgrp')].find(x => x.querySelectorAll('.frow').length > 1), k = g.dataset.for, a = [...g.querySelectorAll('.frow')]; g.mark = a[1].mark = 1; await ACTS.rowans('removed|' + a[0].dataset.v); await render(true); const now = document.querySelector('.pgrp[data-for="' + CSS.escape(k) + '"]'); return { same: !!now && now.mark === 1, row: !!a[1].isConnected && a[1].mark === 1, gone: !a[0].isConnected }; });
  ok(keep.same && keep.gone && keep.row, 'Answering a copy leaves its photo and the other copies as they are (' + JSON.stringify(keep) + ')');
  await page.keyboard.press('u'); await page.waitForTimeout(900);

  // ---- Group: Site
  await set({ fView: 'site' });
  const st = await page.evaluate(() => { const hs = [...document.querySelectorAll('.ghead')], h = hs.find(x => /threecopies-example\.com/.test(x.textContent)), l = h.nextElementSibling, o = hs.find(x => /Sites with one copy/.test(x.textContent)), ol = o && o.nextElementSibling;
    return { rows: [...l.querySelectorAll('.frow')].map(r => r.querySelector('.l1').textContent.trim() + (r.querySelector('.ssn') ? '!' : '') + ' ' + r.querySelector('.curl').textContent), btn: !!h.querySelector('[data-act="boxmenu"]'), one: ol ? ol.querySelectorAll('.frow').length : 0, named: ol ? [...ol.querySelectorAll('.frow')].every(r => r.closest('.sbox').querySelector('.ssn').textContent) : false, solo: hs.filter(x => x.querySelector('.strip') && x.nextElementSibling.querySelectorAll('.frow').length === 1).length }; });
  ok(st.rows.length === 3 && st.rows.every(t => /\/2026\/story-\d/.test(t) && !/!/.test(t)) && st.btn, 'A site with several copies says its name once; its rows lead with the headline and the page (' + st.rows.join(' | ') + ')');
  ok(st.one > 3 && st.named && st.solo === 0, 'Sites with one copy stand together under one heading, each with its name (' + st.one + ')');
  // steady: a site that drops to one copy while you answer keeps its heading and place
  const steady = await page.evaluate(async () => { const at = () => [...document.querySelectorAll('.ghead')].findIndex(x => /threecopies-example\.com/.test(x.textContent)); const was = at(); for (let i = 0; i < 2; i++) { const h = [...document.querySelectorAll('.ghead')][at()]; await ACTS.rowans('removed|' + h.nextElementSibling.querySelector('.frow').dataset.v); await render(true); } return { was, now: at() }; });
  ok(steady.was >= 0 && steady.now === steady.was, 'Down to one copy, the site keeps its heading and its place (' + JSON.stringify(steady) + ')');
  await page.evaluate(async () => { const b = [...document.querySelectorAll('.ghead')].find(x => /Sites with one copy/.test(x.textContent)).nextElementSibling.querySelector('[data-act="rowmenu"]'); b.click(); });
  await page.waitForTimeout(300);
  const menu = await page.evaluate(() => (document.getElementById('rowMenu') || {}).textContent || '');
  ok(/Approve this site/.test(menu) && /Hide this site/.test(menu) && /Who's behind/.test(menu) && /Open \S+\./.test(menu), 'What the heading\'s buttons did is in the row\'s menu');
  await page.evaluate(() => closeRowMenu());

  // ---- Group: When found
  await set({ fView: 'found' });
  const wf = await page.evaluate(() => { const hs = [...document.querySelectorAll('.cbody > .ghead:not(.weakhead)')]; return { names: hs.map(h => h.querySelector('.gname').textContent), right: hs.slice(0, 2).map(h => new Set([...h.nextElementSibling.querySelectorAll('.frow .cc-found span')].map(x => x.textContent)).size + ':' + (h.nextElementSibling.querySelector('.frow .cc-found span') || {}).textContent) }; });
  const want = ['Today', 'Yesterday', 'Last 7 days', 'Last 30 days', 'Older'].filter(x => wf.names.includes(x));
  ok(wf.names.join() === want.join() && want.length >= 4 && wf.right.join() === '1:Today,1:Yesterday', 'Group: When found, newest first (' + wf.names.join(', ') + ')');

  // ---- answered copies: one line, unless Row size is Large
  await set({ fView: 'client', fFilter: 'Stolen' });
  const H = () => page.evaluate(row => { const r = [...document.querySelectorAll(row)].slice(0, 12); return { max: Math.max(...r.map(x => x.getBoundingClientRect().height)), n: r.length }; }, row);
  const h1 = await H(); await set({ fLarge: true }); const h2 = await H(); await set({ fLarge: false });
  ok(h1.n > 2 && h1.max <= 60 && h2.max > h1.max * 1.7, `Stolen: one short line per copy (${Math.round(h1.max)} px), Large brings the big rows (${Math.round(h2.max)} px)`);

  // ---- with a copy open
  await set({ fFilter: 'New' });
  await page.locator(row + ' .cc-pct').first().click(); await page.waitForSelector('#drawer .dans'); await page.waitForTimeout(700);
  const op = await page.evaluate(() => { const T = e => Math.round(e.getBoundingClientRect().top), b = document.querySelector('.toolbar'), c = [...b.querySelectorAll('.cmd')].map(T); return { tools: Math.max(...c) - Math.min(...c), word: document.querySelectorAll('.toolbar .cmd').length, over: [...document.querySelectorAll('.dans .btn')].filter(x => { const k = x.querySelector('.akey').getBoundingClientRect(), w = x.querySelector('b').getBoundingClientRect(); return k.left < w.right && k.right > w.left && k.top < w.bottom && k.bottom > w.top; }).length }; });
  ok(op.tools < 8 && op.word === 2, 'With a copy open the buttons above the list stay on one line (' + JSON.stringify(op) + ')');
  ok(op.over === 0, 'No key letter covers an answer');

  // ---- a laptop: nothing runs off the side in any grouping
  await page.evaluate(() => ACTS.closedrawer()); await page.setViewportSize({ width: 1366, height: 700 });
  const lap = [];
  for (const v of ['client', 'photo', 'site', 'found']) { await set({ fView: v }); lap.push(await page.evaluate(() => { const a = document.querySelector('.calmhdr .cinfo').getBoundingClientRect().left, b = (document.querySelector('.cbody:not(.boxes) .clist:not(.boxed) .frow:not(.grow) .cinfo') || document.querySelector('.clist .frow:not(.grow) .cinfo')).getBoundingClientRect().left; return [document.documentElement.scrollWidth - innerWidth <= 0, Math.round(Math.abs(a - b))]; })); }
  ok(lap.every(x => x[0] && x[1] < 24), 'Laptop: all groupings fit and the titles line up (' + JSON.stringify(lap) + ')');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); await ctx.close(); process.exit(fails ? 1 : 0);
})();
