// Home redesign (2026-12-10, Ben's picks): a red problems box only when something is broken, the
// update notice as one line with ✕, Needs you only when it has something, lines taken off Home
// stay off. Pretend data only.
const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 80;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1920, height: 1080 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);
  await page.evaluate(() => chrome.storage.local.set({ ppSeenVersion: VERSION }));
  await page.goto(url('app.html#home')); await page.reload(); await page.waitForTimeout(3000);
  let h = await page.evaluate(() => ({ prob: !!document.getElementById('homeProb'), needs: !!document.getElementById('homeNeeds'), upd: !!document.getElementById('homeUpdate'), work: !!document.getElementById('homeSearch') }));
  ok(!h.prob && !h.needs && !h.upd && h.work, 'all well: no problems box, no Needs you, no update line, Searching shows ' + JSON.stringify(h));

  await page.evaluate(async () => {
    await chrome.storage.local.set({ fcDriveOffline: true, ppClockOff: { off: 300, at: Date.now() }, ppSeenVersion: '0', ppTeam: { at: Date.now(), nDisagree: 1 } });
    // 2026-12-28 (Ben): new Drive folders are never announced, even ones an older version noted.
    await FC.DB.put('meta', [{ rel: 'New client 7', id: '7', at: new Date().toISOString() }], 'newFolders');
  });
  await page.reload(); await page.waitForTimeout(3000);
  h = await page.evaluate(() => {
    const p = document.getElementById('homeProb'), n = document.getElementById('homeNeeds'), u = document.getElementById('homeUpdate');
    const order = ['homeUpdate', 'homeFind', 'homeProb', 'homeNeeds', 'homeSearch', 'homeMost', 'homeClients'].map(id => { const e = document.getElementById(id); return e ? Math.round(e.getBoundingClientRect().top) : -1; });
    return { pj: p ? [...p.querySelectorAll('.job')].map(j => j.id) : [], head: p ? p.querySelector('.hph').textContent : '', nj: n ? [...n.querySelectorAll('.job')].map(j => j.id) : [], upd: u ? u.textContent : '', order, mains: document.querySelectorAll('#homeJobs .btn.primary').length };
  });
  ok(h.pj.join() === 'jobDriveOff,jobClock' && /2 things need fixing/.test(h.head), 'the red box holds the 2 problems: ' + h.pj.join());
  ok(h.nj.join() === 'jobTeamDis', 'Needs you shows the team line and never a new Drive folder: ' + h.nj.join());
  ok(/Updated to/.test(h.upd) && /What's new/.test(h.upd), 'the update notice is one line: ' + h.upd.replace(/\s+/g, ' ').slice(0, 90));
  ok(h.order.every((v, i) => v >= 0 && (!i || v > h.order[i - 1])), 'order: update line, Find copies, problems, Needs you, Searching, photos, clients ' + h.order.join());
  ok(h.mains <= 1, 'at most one solid blue button (' + h.mains + ')');
  await page.click('#homeUpdate [data-act="homeupdok"]'); await page.waitForTimeout(1500);
  ok(!(await page.$('#homeUpdate')) && await page.evaluate(async () => (await chrome.storage.local.get('ppSeenVersion')).ppSeenVersion === VERSION), '✕ closes the update line for this version');

  // Lines taken off Home never show, even when their data is there.
  await page.evaluate(async () => {
    await chrome.storage.local.set({ fcReopened: { at: Date.now(), seen: false }, ppLastHome: Date.now() - 6 * 3600000 });
  });
  await page.reload(); await page.waitForTimeout(4000);
  const off = await page.evaluate(() => ['jobCapture', 'jobLimit', 'jobRegister', 'jobGoal', 'jobSince', 'jobAside', 'jobWeak', 'jobMoved', 'firstDone', 'keepReopened', 'checkupRun', 'jobUnread', 'hBoard'].filter(id => document.getElementById(id)));
  ok(!off.length, 'none of the lines taken off Home show (' + off.join() + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
