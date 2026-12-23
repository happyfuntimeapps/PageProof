// Ben's picks of 2026-12-17 (1, 2, 3, 4, 6 of the improvements sheet):
//  1. the New number in the menu, on the Websites tab and from FC.countNew leaves out copies a tag hides,
//  2. no "Hiding 0 copies" line when the ticked tag hides nothing on this tab,
//  3. no Compare video is recorded or counted when the pictures could not be lined up,
//  4. the update bar turns yellow after 3 days behind, not 3 updates behind,
//  6. the Stolen questions show each button's key, and Y answers Yes.
const H = require('./h.js'); H.stolenAsk = true; const { start } = H;
process.env.NP = 300; process.env.NC = 120;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ timezoneId: 'America/New_York' });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  // Some New copies show a picture kept on another site (the Embed tag).
  await page.evaluate(async () => {
    const out = []; let k = 0;
    for (const c of await FC.DB.all('copies')) if (c.status === 'new' && k++ % 3 === 0) { c.img = 'https://nypost.com/wp-content/uploads/2026/12/IMG_' + k + '.jpg'; c.use = FC.useOf(c); out.push(c); }
    await FC.DB.putMany('copies', out);
  });
  const nums = () => page.evaluate(async () => {
    const a = document.querySelector('a.nav[href="#found"]'), tab = document.querySelector('.bigtabs button[data-v="web"] .n');
    return { badge: +[...a.querySelectorAll('span')].pop().textContent.replace(/\D/g, ''), tab: +tab.textContent.replace(/\D/g, ''), count: await FC.countNew(), rows: FCD.copies.filter(c => c.status === 'new' && !isSoc(c) && visible(c) && !ruleHidden(c) && !tagOut(c)).length, line: (document.querySelector('.outrow[data-k="tags"]') || {}).textContent || '' };
  });
  const open = async () => { await page.goto(url('app.html#found')); await page.reload(); await page.waitForTimeout(2500); };

  // 1. the New number everywhere
  await open();
  const before = await nums();
  await page.evaluate(() => chrome.storage.local.set({ fcHideTags: { keep: true, web: ['Embed'], social: [] } }));
  await open(); await page.waitForTimeout(1200);
  const hid = await nums();
  const n = +(hid.line.match(/([\d,]+)/) || [0, '0'])[1].replace(/,/g, '');
  ok(n > 0 && hid.rows === before.rows - n, 'hiding Embed takes ' + n + ' copies off the list');
  ok(hid.tab === hid.rows, 'the Websites tab counts what the list shows (' + hid.tab + ', was ' + before.tab + ')');
  ok(hid.count === before.count - n, 'FC.countNew (pop-up, Home, tab icon) leaves them out too (' + hid.count + ', was ' + before.count + ')');
  ok(hid.badge === hid.count, 'the menu number follows (' + hid.badge + ')');
  // 2. a tag that hides nothing: no line, but the button still shows it
  await page.evaluate(() => chrome.storage.local.set({ fcHideTags: { keep: true, web: ['Photo of a screen'], social: [] } }));
  await open(); await page.waitForTimeout(1200);
  const none = await nums();
  await page.click('.fltb'); await page.waitForTimeout(400);
  ok(!none.line && /Other tags\s*1 left out/.test(await page.textContent('.fwin')), 'a ticked tag that hides nothing: no line about it, the Filter window still shows it');
  ok(none.count === before.count && none.badge === none.count, 'and every New copy counts again (' + none.count + ')');
  await page.evaluate(() => chrome.storage.local.remove('fcHideTags'));

  // 6. keys on the Stolen questions
  await open();
  const id = await page.locator('.frow[data-act="openrow"]').first().getAttribute('data-v');
  await page.evaluate(id => ACTS.openrow(id), id); await page.waitForTimeout(900);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(900);
  const keys = await page.evaluate(() => [...document.querySelectorAll('dialog.stolenask button')].map(b => b.id + ':' + ((b.querySelector('kbd') || {}).textContent || '')).join(' '));
  ok(/:Esc/.test(keys) && /stAll:A/.test(keys) && /stGo:Enter/.test(keys) && /stYes:Y/.test(keys), 'each button of the Stolen questions shows its key (' + keys + ')');
  const step = () => page.evaluate(() => (document.querySelector('dialog.stolenask') || { textContent: '' }).textContent.match(/Step (\d)/)[1]);
  await page.keyboard.press('y'); await page.waitForTimeout(500);
  ok(await step() === '2', 'the Y key answers Yes');
  await page.keyboard.press('y'); await page.waitForTimeout(500);
  // 3. at the video question, Compare says it could not line them up
  await page.evaluate(id => chrome.storage.local.set({ fcCmpFail: { id, at: new Date().toISOString() } }), id); await page.waitForTimeout(600);
  ok(await step() === '3' && /No video was made/.test(await page.evaluate(() => document.querySelector('dialog.stolenask').textContent)), 'the video question says "No video was made" when Compare could not line them up');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  ok(await page.evaluate(async id => (await FC.DB.get('copies', id)).status, id) === 'new', 'Esc still cancels');

  // 3. Compare itself: two pictures that can't be lined up
  await page.evaluate(async () => {
    const pic = async hue => { const c = new OffscreenCanvas(600, 400), x = c.getContext('2d'); x.fillStyle = `hsl(${hue} 40% 50%)`; x.fillRect(0, 0, 600, 400); let s = hue * 7919 + 1; const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (let i = 0; i < 260; i++) { x.fillStyle = `hsl(${Math.floor(r() * 360)} 70% ${20 + Math.floor(r() * 60)}%)`; x.fillRect(r() * 600, r() * 400, 8 + r() * 70, 8 + r() * 70); } return c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); };
    await api.storage.local.remove(['fcCmpVideos', 'fcCmpFail']);
    await PP_DB.put({ id: 'compare-rs', cid: 'copy-x', info: { client: 'Client A Media', site: 'site1.com', page: 'https://site1.com/a' }, a: { blob: await pic(10), name: 'ours.jpg' }, b: { blob: await pic(200), name: 'site1.com copy', src: 'https://site1.com/a.jpg' } });
  });
  const cmp = await ctx.newPage();
  let saved = 0; cmp.on('download', () => saved++);
  await cmp.goto(url('compare.html?from=revsearch&video=1'));
  let got = {};
  for (let i = 0; i < 60; i++) { await cmp.waitForTimeout(1000); got = await cmp.evaluate(async () => api.storage.local.get(['fcCmpVideos', 'fcCmpFail'])); if (got.fcCmpFail || (got.fcCmpVideos || {})['copy-x']) break; }
  ok(got.fcCmpFail && got.fcCmpFail.id === 'copy-x' && !(got.fcCmpVideos || {})['copy-x'] && !saved, 'two pictures that can\'t be lined up: no Compare video is recorded or counted');
  ok(/could not line the two pictures up/i.test(await cmp.evaluate(() => document.body.innerText)), 'the Compare page says why and what to do');
  await cmp.close();

  // 4. the update bar: days, not updates
  const up = await page.evaluate(() => {
    const [a, b, c] = api.runtime.getManifest().version.split('.').map(Number), v = i => [a, b, c + i].join('.');
    const day = ago => { const d = new Date(Date.now() - ago * 864e5); return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear(); };
    const st = (ago, n = 4) => ({ latest: v(n), list: Array.from({ length: n }, (_, i) => ({ v: v(n - i), day: ago == null ? '' : day(i === n - 1 ? ago : 0), important: '', items: [] })) });
    const k = s => { const x = PP_UPBAR.view(s, null, ''); return x && x.kind + ':' + x.days; };
    return [k(st(0)), k(st(2)), k(st(3)), k(st(null)), k(st(null, 2))];
  });
  ok(up[0] === 'info:0' && up[1] === 'info:2', '4 updates today or 2 days ago: the bar stays blue (' + up[0] + ', ' + up[1] + ')');
  ok(up[2] === 'warn:3', '3 days behind: yellow (' + up[2] + ')');
  ok(/^warn/.test(up[3]) && /^info/.test(up[4]), 'a list without days keeps the old count of 3 updates (' + up[3] + ', ' + up[4] + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
