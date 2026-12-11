// Speed back up after our own failures (Ben, 2026-12-11): only a real robot check holds the speed
// ladder 2 steps down for the day; a blank Google page drops it one step and it climbs back after
// the next calm hour; the once-after-update fix undoes today's slow-down; a reCAPTCHA frame on a
// normal results page is not a robot check; LinkedIn's 999 to a signed-out read never rests it,
// and the once-after-update fix forgets LinkedIn's rests. Made-up data only.
const fs = require('fs'), path = require('path');
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const EXT = path.join(__dirname, '../../extension');
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);

  // ---- 1. the ladder: blank page = 1 step and climbs back, robot = 2 steps held for the day
  const L = await page.evaluate(async () => {
    const H = 3600000, t0 = new Date(2026, 11, 11, 9, 0).getTime(), day = new Date(t0).toDateString();
    const k = { ...(await FC.keep()), ladderTop: 40 };
    await chrome.storage.local.set({ fcLadderFix: '2026-12-11' });
    await chrome.storage.local.remove(['fcRobotAt', 'fcSoftAt']);
    await chrome.storage.local.set({ fcLadder: { g: { step: 3, at: t0, cap: 3, day }, f: { step: 3, at: t0, cap: 3, day } } });
    await chrome.storage.local.set({ fcSoftAt: { google: t0 + 1000 } });
    const a = await FC.ladder(k, t0 + 2000);                       // blank: 3 -> 2
    const b = await FC.ladder(k, t0 + 2000 + H + 1000);           // calm hour: back to 3
    await chrome.storage.local.set({ fcRobotAt: { google: t0 + 2 * H + 5000 } });
    const c = await FC.ladder(k, t0 + 2 * H + 6000);              // robot: 3 -> 1, held
    const d = await FC.ladder(k, t0 + 4 * H);                     // still 1 later that day
    return { a: a.g.step, af: a.f.step, b: b.g.step, c: c.g.step, d: d.g.step };
  });
  ok(L.a === 2 && L.af === 3 && L.b === 3, 'a blank Google page drops Google one step and it climbs back after a calm hour ' + JSON.stringify(L));
  ok(L.c === 1 && L.d === 1, 'a real robot check still drops 2 steps and holds them for the day ' + JSON.stringify(L));

  // ---- 2. the once-after-update fix undoes today's slow-down, once
  const M = await page.evaluate(async () => {
    const now = Date.now(), day = new Date(now).toDateString();
    const k = { ...(await FC.keep()), ladderTop: 40 };
    await chrome.storage.local.remove(['fcLadderFix', 'fcRobotAt', 'fcSoftAt']);
    await chrome.storage.local.set({ fcLadder: { g: { step: 0, at: now - 60000, cap: 0, day, drops: 2 }, f: { step: 3, at: now - 60000, cap: 3, day } } });
    const a = await FC.ladder(k, now);
    await chrome.storage.local.set({ fcLadder: { g: { step: 0, at: now, cap: 0, day, drops: 1 }, f: a.f } });
    const b = await FC.ladder(k, now + 1000);
    return { g: a.g.step, cap: a.g.cap, f: a.f.step, again: b.g.step, flag: (await chrome.storage.local.get('fcLadderFix')).fcLadderFix };
  });
  ok(M.g === 2 && M.cap === 3 && M.f === 3 && M.flag === '2026-12-11', 'after the update, today\'s slowed Google goes back to one step below the fastest (others untouched) ' + JSON.stringify(M));
  ok(M.again === 0, 'the fix runs only once');

  // ---- 3. LinkedIn 999
  const P = await page.evaluate(async () => {
    await chrome.storage.local.remove('ppSiteRest'); await PP_PACE.load();
    await PP_PACE.note('https://www.linkedin.com/posts/x', 999); await PP_PACE.load();
    const a = PP_PACE.resting('linkedin.com');
    await PP_PACE.note('https://www.linkedin.com/posts/x', 429); await PP_PACE.load();
    const b = PP_PACE.resting('linkedin.com');
    const forgot = await PP_PACE.forgetLinkedIn999(); await PP_PACE.load();
    const c = PP_PACE.resting('linkedin.com');
    await chrome.storage.local.remove('ppSiteRest'); await PP_PACE.load();
    return { a, b, c, forgot };
  });
  ok(!P.a, 'LinkedIn\'s 999 to a PageProof read does not rest LinkedIn');
  ok(P.b, 'a real 429 from LinkedIn still rests it');
  ok(P.forgot && !P.c, 'the once-after-update fix forgets LinkedIn\'s rest');
  await ctx.close().catch(() => {});

  // ---- 4. source wiring
  const RS = fs.readFileSync(path.join(EXT, 'rsearch.js'), 'utf8'), BG = fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), CK = fs.readFileSync(path.join(EXT, 'checks.js'), 'utf8'), PC = fs.readFileSync(path.join(EXT, 'pp-pace.js'), 'utf8');
  ok(/iframe\[src\*="recaptcha"\]'\) && !document\.querySelector\('#rso, #search'\)/.test(RS), 'a reCAPTCHA frame on a normal Google results page is not a robot check');
  ok(/ppLiFix/.test(BG) && /forgetLinkedIn999/.test(BG), 'the update forgets LinkedIn\'s rests once');
  ok(/paced: r\.status === 429 \}/.test(CK), 'a 999 page check is not "read again later" forever');
  ok(/liSignedIn\(\)\.then/.test(PC), 'a 999 in a tab rests LinkedIn only while signed in');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
