// Robot checks during Keep searching (Ben, 2026-12-28): the searching window came up with a Bing
// page and went away again. A check gets a moment to pass by itself, and Bing never opens the window.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('revsearch.html?job=none')); await page.waitForTimeout(800);
  const o = await page.evaluate(async () => {
    const wait = ms => new Promise(z => setTimeout(z, ms));
    globalThis.PP_ROBOT_QUIET = 400;
    let shown = 0, front = 0; const notes = [];
    window.renderSoon = () => {};   // the fake search has nothing to draw
    window.ppShowTab = async () => { shown++; };
    window.youAreHere = async () => true;
    const upd = chrome.windows.update.bind(chrome.windows);
    chrome.windows.update = (id, o) => { if (o.focused) front++; return upd(id, o); };
    chrome.notifications.create = (id, n) => { notes.push(n.title); };
    const { sw } = await ppSearchPlaces();
    const run = async (engine, clears) => {
      job = { id: 'x', kind: 'keep', auto: true, engines: [engine], pics: [] };
      const p = { i: 0, name: 'a.jpg', hash: 'h', links: [], runs: { [engine]: { state: 'go' } } }; job.pics = [p];
      const tab = await ppOpenSearchTab('about:blank');
      await wait(1500); await upd(sw, { state: 'minimized' }); await wait(300);
      const t = { p, engine, tabId: tab.id, stage: 'results', deadline: Date.now() + 60000, done() {}, start: Date.now() };
      R.tasks.set(tab.id, t); shown = 0; front = 0; notes.length = 0;
      const going = onCaptcha(t);
      await wait(150); const held = R.paused[engine] === true;
      if (clears) captchaCleared(t);
      await going; await wait(clears ? 2000 : 200);
      const r = { held, shown, front, notes: notes.slice(), state: p.runs[engine].state, paused: !!R.paused[engine], win: (await chrome.windows.get(sw)).state };
      R.tasks.delete(tab.id); R.paused[engine] = false; await chrome.tabs.remove(tab.id).catch(() => {});
      return r;
    };
    return { bingSelf: await run('bing', true), bingStays: await run('bing', false), googleSelf: await run('google', true), googleStays: await run('google', false) };
  });
  const s = JSON.stringify;
  ok(o.bingSelf.held && !o.bingSelf.shown && !o.bingSelf.notes.length && o.bingSelf.state === 'go' && !o.bingSelf.paused, 'a Bing check that passes by itself: nothing is shown and the search carries on ' + s(o.bingSelf));
  ok(!o.bingSelf.front && o.bingSelf.win === 'minimized', 'your own window is not pulled to the front, the searching window stays minimized');
  ok(!o.bingStays.shown && o.bingStays.notes.length === 1 && o.bingStays.state === 'captcha', 'a Bing check that stays: a notice to click, no window ' + s(o.bingStays));
  ok(!o.googleSelf.shown && !o.googleSelf.notes.length, 'a Google check that passes by itself is not shown either ' + s(o.googleSelf));
  ok(o.googleStays.shown === 1 && o.googleStays.notes.length === 1, 'a Google check that stays is still opened for you ' + s(o.googleStays));
  await ctx.close().catch(() => {});
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
