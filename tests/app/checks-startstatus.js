// 2026-12-03 (Ben): after a browser start, Keep searching showed "Keep searching is stopped" and
// "Stopped · Fix it" for about 30 seconds while it was already running again. Now the Keep
// searching tab says "Starting" the moment it opens, and a searching window PageProof closes
// itself after a browser start does not count as "closed by you".
const fs = require('fs'), path = require('path');
const { start } = require('./h.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, sw, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#keep')); await page.waitForTimeout(1200);
  // ---- the pages show Starting, not Stopped
  await page.evaluate(() => chrome.storage.local.set({ fcKeep: { on: true }, fcDrive: { done: true }, fcStatus: { state: 'starting', text: 'Starting the search window…', beat: Date.now(), tabId: 999999 } }));
  await page.goto(url('app.html#keep')); await page.waitForTimeout(1500);
  let t = await page.evaluate(() => document.body.textContent);
  ok(!/Keep searching is stopped/.test(t) && !/Stopped/.test(t) && /Starting/.test(t), 'Keep searching page says Starting, no Stopped bar');
  await page.goto(url('app.html#home')); await page.waitForTimeout(1500);
  t = await page.evaluate(() => document.body.textContent);
  ok(!/Keep searching is stopped/.test(t) && !/Stopped/.test(t), 'Home has no Stopped warning while it starts');
  // ---- opening the tab says Starting straight away (before its first round)
  const r = await sw.evaluate(async () => {
    await chrome.storage.local.set({ fcPause: Date.now(), fcStatus: { state: 'closed', beat: 0 } });
    await keepAlive(false, true);
    const s = (await chrome.storage.local.get('fcStatus')).fcStatus;
    return { state: s.state, tab: s.tabId, runner: runnerTab, fresh: Date.now() - s.beat < 5000 };
  });
  ok(r.state !== 'closed' && r.tab === r.runner && r.fresh, 'Opening the Keep searching tab clears "closed" at once: ' + r.state);
  // ---- the runner page says Starting first; a restored searching window closed by PageProof is not "closed by you"
  const run = fs.readFileSync(path.join(__dirname, '../../extension/runner.js'), 'utf8');
  const bg = fs.readFileSync(path.join(__dirname, '../../extension/background.js'), 'utf8');
  ok(/status\('starting', 'Starting the search window…'\)/.test(run), 'The Keep searching tab says Starting before its first round');
  ok(/async function swCloseRestored\(\) \{[^\n]*ppRunnerQuit/.test(bg) && /swCloseRestored\(\)[^\n]*\.then\(\(\) => keepAlive\(false, true\)\)/.test(bg), 'After a browser start the old searching window is closed quietly, then a new one opens straight away');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
