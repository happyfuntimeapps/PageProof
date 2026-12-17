const { start } = require('./h.js');
process.env.NP = 300; process.env.NC = 50;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// 2026-12-17 (Ben): Faster is the pace PageProof starts on. After a real "are you a robot" check
// from Google, Google goes at the Steady pace for the rest of that day, and the next morning it
// is on Faster again. A computer still on Steady moves to Faster once when it updates.
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  const r = await page.evaluate(async () => {
    const out = {};
    await chrome.storage.local.remove(['fcKeep', 'fcPaceUp', 'fcLadder', 'fcRobotAt', 'fcSoftAt']);
    out.fresh = (await FC.keep()).pace;
    // the one-time move when updating
    await chrome.storage.local.set({ fcKeep: { on: true, pace: 'Steady', hours: 'all' } });
    out.moved = await FC.paceUp(); out.after = (await FC.keep()).pace; out.kept = (await FC.keep()).hours;
    await FC.setKeep({ pace: 'Steady' });
    out.again = await FC.paceUp(); out.stays = (await FC.keep()).pace;
    await chrome.storage.local.remove('fcPaceUp'); await FC.setKeep({ pace: 'Gentle' });
    out.gentleMoved = await FC.paceUp(); out.gentle = (await FC.keep()).pace;
    // the day after a robot check
    await chrome.storage.local.remove(['fcLadder', 'fcRobotAt', 'fcSoftAt']);
    await chrome.storage.local.set({ fcLadderFix: '2026-12-11' });
    const k = { ...(await FC.keep()), pace: 'Faster' }, H = 3600000;
    const t0 = new Date(); t0.setHours(8, 0, 0, 0); const T = t0.getTime();
    let l = await FC.ladder(k, T); l = await FC.ladder(k, T + H + 1000); l = await FC.ladder(k, T + 2 * H + 2000);
    out.before = [l.g.step, l.gSec, l.held];
    await chrome.storage.local.set({ fcSoftAt: { google: T + 2 * H + 3000 } });
    l = await FC.ladder(k, T + 2 * H + 4000);
    out.soft = [l.g.step, l.gSec, l.held];
    await chrome.storage.local.set({ fcRobotAt: { google: T + 3 * H } });
    l = await FC.ladder(k, T + 3 * H + 1000);
    out.robot = [l.gSec, l.held, l.fSec];
    l = await FC.ladder(k, T + 9 * H);
    out.later = [l.gSec, l.held];
    l = await FC.ladder(k, T + 24 * H);
    out.next = [l.gSec, l.held, l.g.step];
    l = await FC.ladder(k, T + 25 * H + 1000);
    out.nextUp = [l.gSec, l.held];
    out.steady = FC.PACE.Steady * 60;
    return out;
  });
  ok(r.fresh === 'Faster', 'a new PageProof starts on the Faster pace (' + r.fresh + ')');
  ok(r.moved === true && r.after === 'Faster' && r.kept === 'all', 'updating moves a computer on Steady to Faster once, and keeps its other settings');
  ok(r.again === false && r.stays === 'Steady', 'Steady picked afterwards stays Steady');
  ok(r.gentleMoved === false && r.gentle === 'Gentle', 'Gentle is left alone');
  ok(r.before[0] === 2 && r.before[1] === 60 && !r.before[2], 'on Faster it climbs after each calm hour (1 photo every ' + r.before[1] + ' s)');
  ok(r.soft[0] === 1 && r.soft[1] === 90 && !r.soft[2], 'a blank Google page only slows it one step (' + r.soft[1] + ' s)');
  ok(r.robot[0] === r.steady && r.robot[1] === true, 'after an "are you a robot" check Google goes at the Steady pace (1 photo every ' + r.robot[0] + ' s)');
  ok(r.later[0] === r.steady && r.later[1] === true, 'and stays on Steady for the rest of that day');
  ok(r.next[0] === 120 && !r.next[1], 'the next morning Google is on Faster again (1 photo every ' + r.next[0] + ' s)');
  ok(r.nextUp[0] === 90 && !r.nextUp[1], 'and climbs again after a calm hour (' + r.nextUp[0] + ' s)');
  // The Keep searching settings say so.
  await page.evaluate(async () => { await chrome.storage.local.remove(['fcLadder', 'fcRobotAt', 'fcSoftAt']); await chrome.storage.local.set({ ppHw: { choice: 'Strong' } }); await FC.setKeep({ on: false, pace: 'Faster', hours: 'all' }); });
  await page.goto(url('app.html#keep')); await page.reload(); await page.waitForTimeout(1500);
  await page.click('.kctl [data-act="keeptab"][data-v="settings"]'); await page.waitForTimeout(1200);
  const txt = await page.evaluate(() => (document.getElementById('ladderBox') || document.body).innerText);
  ok(/Steady pace \(1 photo every 5 minutes\) for the rest of the day/.test(txt) && /Faster again the next morning/.test(txt), 'Keep searching settings explain the drop to Steady and the morning reset');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
