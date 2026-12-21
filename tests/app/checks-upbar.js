// The update bar (2026-12-16, Ben's picks 1-8): a newer version on the downloads page shows a bar
// above the top bar (blue), Show me how, What's new, Later until tomorrow, yellow at 3+ behind,
// red for an important version (no Later), green Finish update once the new files are in the
// folder, and a note in the pop-up. PageProof only reads the downloads page; it writes nothing.
const h = require('./h.js');
const { start } = h;
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const mine = JSON.parse(require('fs').readFileSync(require('path').resolve(__dirname, '../../extension/manifest.json'), 'utf8')).version;
const up = (a, b, c) => [a, b, c].join('.');
const [A, B, C] = mine.split('.').map(Number);
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#home')); await page.waitForTimeout(2000);
  const bar = () => page.evaluate(() => { const b = document.getElementById('upbar'); const x = b && b.querySelector('.ppub');
    return { shown: !!(b && !b.hidden && x), cls: x ? x.className : '', text: b ? b.innerText : '', btns: b ? [...b.querySelectorAll('[data-ub]')].map(e => e.textContent) : [], above: !!(b && b.nextElementSibling && b.nextElementSibling.matches('header.top')) }; });
  const look = async () => { await page.evaluate(() => PP_UPBAR.check()); await page.waitForTimeout(400); };

  // Same version: nothing shows, and PageProof did look.
  await look();
  let b = await bar();
  ok(!b.shown && h.upAsked > 0, 'Newest version installed: no bar (and the downloads page was read)');
  ok(await page.evaluate(async () => (await PP_UPBAR.disk()) === chrome.runtime.getManifest().version), 'Reads its own folder\'s version: same as running');

  // One newer version (blue). Released today: since 2026-12-17 an update older than 3 days turns
  // the bar yellow, so a fixed date here went yellow by itself 3 days later.
  const now = new Date(), today = now.getDate() + ' ' + 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[now.getMonth()] + ' ' + now.getFullYear();
  const V1 = up(A, B + 1, 0);
  h.upJson = { latest: V1, versions: [{ v: V1, day: today, items: [['Better thing', 'It is better <b>now</b> & faster.']] }, { v: mine, day: '15 Dec 2026', items: [['Old thing', 'Already have it.']] }] };
  await look(); b = await bar();
  ok(b.shown && b.cls.trim() === 'ppub', 'One newer version: blue bar');
  ok(b.above, 'The bar sits right above the top bar');
  ok(b.text.includes('A new PageProof is ready: ' + V1) && b.text.includes('you have ' + mine) && b.text.includes('Update-PageProof.cmd') && b.text.includes('Documents › PageProof'), 'Blue bar names both versions, the update file and the folder');
  ok(b.btns.join('|') === "What's new|Show me how|Later", 'Blue bar buttons: What\'s new, Show me how, Later');
  await page.click('[data-ub="how"]'); await page.waitForTimeout(200); b = await bar();
  ok(/Open File Explorer/.test(b.text) && /Double-click Update-PageProof\.cmd/.test(b.text) && /Finish update/.test(b.text) && b.btns.includes('Hide how'), 'Show me how: the steps and the folder drawing');
  await page.click('[data-ub="news"]'); await page.waitForTimeout(200); b = await bar();
  ok(/What's new in /i.test(b.text) && b.text.includes('Better thing') && b.text.includes('It is better <b>now</b> & faster.') && !b.text.includes('Old thing'), 'What\'s new: only versions newer than mine, text shown as text');
  ok(await page.evaluate(() => !document.querySelector('#upbar ul b b')), 'What\'s new never turns page text into page code');

  // Later: gone until tomorrow 6 AM; back once that time has passed.
  await page.click('[data-ub="later"]'); await page.waitForTimeout(300); b = await bar();
  const later = await page.evaluate(async () => (await chrome.storage.local.get('ppUpLater')).ppUpLater);
  const t = new Date(later.until);
  ok(!b.shown && later.until > Date.now() && t.getHours() === 6 && t.getDate() !== new Date().getDate(), 'Later hides the bar until 6 AM tomorrow');
  await page.evaluate(() => chrome.storage.local.set({ ppUpLater: { until: Date.now() - 1000 } })); await page.waitForTimeout(300); b = await bar();
  ok(b.shown, 'After that time the bar is back');

  // 3 behind: yellow, Tomorrow.
  const vs = [up(A, B + 3, 0), up(A, B + 2, 0), up(A, B + 1, 0)];
  h.upJson = { latest: vs[0], versions: vs.map(v => ({ v, day: '', items: [['Thing ' + v, 'News ' + v]] })) };
  await look(); b = await bar();
  ok(b.cls.includes('warn') && /You're 3 updates behind/.test(b.text) && b.btns.includes('Tomorrow'), '3 versions behind: yellow, says so, Tomorrow');
  await page.click('[data-ub="news"]'); await page.waitForTimeout(200); b = await bar();
  ok(vs.every(v => b.text.includes('News ' + v)), 'What\'s new lists every newer version');

  // Important: red, no Later, even after Later was pressed.
  await page.evaluate(() => chrome.storage.local.set({ ppUpLater: { until: Date.now() + 9e7 } }));
  h.upJson = { latest: vs[0], versions: vs.map((v, i) => ({ v, day: '', items: [['T', 'N']], important: i === 1 ? 'fixes Google Lens finding nothing' : '' })) };
  await look(); b = await bar();
  ok(b.shown && b.cls.includes('bad') && /Important update: .*fixes Google Lens finding nothing\./.test(b.text) && !b.btns.includes('Later') && !b.btns.includes('Tomorrow'), 'Important version: red, says why, no Later (shows even after Later)');
  // An important version I already have does not make it red.
  h.upJson = { latest: V1, versions: [{ v: V1, items: [] }, { v: mine, important: 'old reason', items: [] }] };
  await page.evaluate(() => chrome.storage.local.remove('ppUpLater'));
  await look(); b = await bar();
  ok(b.shown && !b.cls.includes('bad') && !b.cls.includes('warn'), 'An important version I already have doesn\'t turn it red');
  ok(!b.btns.includes("What's new"), 'No notes: no What\'s new button');

  // The update file has put the new files in: green, Finish update restarts PageProof.
  await page.evaluate(() => { window.__reloads = 0; chrome.runtime.reload = () => { window.__reloads++; }; return PP_UPBAR._set('99.0.0'); }); await page.waitForTimeout(200); b = await bar();
  ok(b.cls.includes('ready') && /Almost done/.test(b.text) && b.btns.join('|') === 'Finish update', 'New files in the folder: green bar with Finish update only');
  await page.click('[data-ub="finish"]'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.__reloads === 1), 'Finish update restarts PageProof (runtime.reload)');
  await page.evaluate(() => PP_UPBAR._set(''));

  // Shows on other pages too.
  await page.goto(url('app.html#found')); await page.waitForTimeout(1500); b = await bar();
  ok(b.shown && b.above, 'The bar shows on Copies found too');
  await page.goto(url('app.html#home?uphow=1')); await page.waitForTimeout(1500); b = await bar();
  ok(/Open File Explorer/.test(b.text), 'Opening with uphow=1 (from the pop-up) shows the steps');

  // Pop-up note.
  const pop = await ctx.newPage(); await pop.setViewportSize({ width: 380, height: 640 });
  await pop.goto(url('popup.html')); await pop.waitForTimeout(1500);
  const p = await pop.evaluate(() => { const u = document.getElementById('upbar'); return { shown: !!(u && !u.hidden && u.querySelector('.ppub-pop')), text: u ? u.innerText : '', after: !!(u && u.previousElementSibling && u.previousElementSibling.matches('.mhead')) }; });
  ok(p.shown && p.after && p.text.includes('New PageProof ' + V1 + ' is ready') && /Show me how/.test(p.text), 'Pop-up: note under the heading with Show me how');

  // The downloads page can't be read: nothing shows, nothing breaks.
  h.upFail = true; h.upJson = null;
  await page.evaluate(() => chrome.storage.local.remove(['ppUpBar', 'ppUpLater']));
  await look(); b = await bar();
  const st = await page.evaluate(async () => (await chrome.storage.local.get('ppUpBar')).ppUpBar);
  ok(!b.shown && st && st.err, 'Downloads page not reachable: no bar, the reason is kept');
  h.upFail = false;

  // Never writes anything: only reads. (No file writing calls in the bar.)
  const src = require('fs').readFileSync(require('path').resolve(__dirname, '../../extension/pp-upbar.js'), 'utf8');
  ok(!/downloads\.download|getDirectory|createWritable|showDirectoryPicker|method:\s*'POST'/.test(src), 'The update bar never downloads or writes files');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL crashed', e); process.exit(1); });
