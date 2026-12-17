// Bug check 6 (2026-12-17), each of these failed before the fix:
//  1. the 3 months to register ran 2 days long for a photo published on the last days of a month
//     (November 30 plus 3 months rolled past February's end to March 2),
//  2. Keep searching's goal said "done about" a day late when read in the evening (the day in UTC).
const C = require('../../extension/checks.js');
const H = require('./h.js'); const { start } = H;
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  // 1. the 3-month window
  const now = new Date(2026, 5, 1), reg = d => ({ va: 'VA 2-123-456', date: d });
  const nov30 = { date: new Date(2025, 10, 30) };
  const end = C.damages(nov30, {}, now).end;
  ok(end.getMonth() === 1 && end.getDate() === 28, 'published November 30: the 3 months end February 28, not March 2 (' + end.toDateString() + ')');
  ok(C.damages(nov30, reg('2026-02-28'), now).lvl === 'ok', 'registered February 28 is in time');
  ok(C.damages(nov30, reg('2026-03-03'), now).lvl !== 'ok', 'registered March 3 is no longer called in time');
  const leap = C.damages({ date: new Date(2023, 10, 30) }, {}, now).end;
  ok(leap.getMonth() === 1 && leap.getDate() === 29, 'in a leap year they end February 29');
  const jan31 = C.damages({ date: new Date(2025, 0, 31) }, {}, now).end, mid = C.damages({ date: new Date(2025, 0, 15) }, {}, now).end, dec31 = C.damages({ date: new Date(2025, 11, 31) }, {}, now).end;
  ok(jan31.getMonth() === 3 && jan31.getDate() === 30, 'published January 31: they end April 30');
  ok(mid.getMonth() === 3 && mid.getDate() === 15 && dec31.getFullYear() === 2026 && dec31.getMonth() === 2 && dec31.getDate() === 31, 'other days are unchanged (January 15 to April 15, December 31 to March 31)');

  // 2. the goal's "done about" day, read at 8:30 in the evening in New York
  const { ctx, url } = await start({ timezoneId: 'America/New_York' });
  const page = await ctx.newPage();
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const eta = await page.evaluate(() => {
    const now = new Date('2026-12-16T20:30:00-05:00'), k = { goal: '2026-12-16', hours: 'all', firstShare: 3 };
    for (let n = 1; n < 5000; n++) { const g = FC.goalPlan(k, n, 'Faster', now); if (g && g.eta) return g.eta; }
    return '';
  });
  ok(eta === '2026-12-17', 'a goal that needs one more day says "done about" December 17, not the 18th (' + eta + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
