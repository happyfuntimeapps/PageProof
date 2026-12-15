// Internet down (2026-12-15, Ben's internet went out for hours): PageProof only noticed Google
// Drive, so photos kept going to the search sites, all of them "gave no answer" and every site was
// put to rest. Now it looks at the internet itself, waits while it is down and carries on after.
const fs = require('fs');
const path = require('path');
const H = require('./h');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const X = f => fs.readFileSync(path.join(__dirname, '../../extension/' + f), 'utf8');

(async () => {
  const { ctx, url } = await H.start();
  const page = await ctx.newPage();
  await page.goto(url('app.html'));
  await page.waitForFunction(() => typeof ppNetDown === 'function' && typeof FC !== 'undefined');
  await page.evaluate(() => chrome.storage.local.set({ fcKeep: { on: true, hours: 'all' } }));

  ok(await page.evaluate(() => ppNetDown(true)) === false, 'With the internet up, it is not down');
  H.netDown = true;
  ok(await page.evaluate(() => ppNetDown(true)) === true, 'When none of the three "am I online?" addresses answers, the internet is down');
  const st = await page.evaluate(() => chrome.storage.local.get('ppNet'));
  ok(st.ppNet && st.ppNet.down && st.ppNet.since > 0, 'Since when it is down is kept (Health and support details)');
  const q = await page.evaluate(() => FC.quietOK());
  ok(!q.ok && q.why === 'nonet', 'Quiet work (account details, watching, credit search) waits while it is down: ' + JSON.stringify(q));
  ok(await page.evaluate(() => ppNetDown()) === true, 'A look in the last 30 seconds is reused (no extra traffic)');
  H.netDown = false;
  ok(await page.evaluate(() => ppNetDown(true)) === false, 'When the internet is back it is up again');
  const st2 = await page.evaluate(() => chrome.storage.local.get('ppNet'));
  ok(st2.ppNet && !st2.ppNet.down && st2.ppNet.lastDown && st2.ppNet.lastDown.back >= st2.ppNet.lastDown.since, 'The last time it was down is kept: ' + JSON.stringify(st2.ppNet));
  ok((await page.evaluate(() => FC.quietOK())).why !== 'nonet', 'Quiet work no longer waits for the internet');

  // The pop-up, Keep searching's card and the stats file say it plainly.
  ok(/nonet: \['Internet is down'/.test(X('ui/mini.js')) && /nonet: \['Internet is down'/.test(X('ui/fc-photos.js')) && /nonet: \['Internet down'/.test(X('pp-report.js')), 'The pop-up, Keep searching and the stats file say "Internet is down"');
  ok(/'Internet: '/.test(X('ui/fc-health.js')), 'Support details say if the internet is down and when it last was');

  // The code paths (Keep searching, a big search, a site that gave no answer).
  const RN = X('runner.js'), RV = X('revsearch.js');
  ok(RN.indexOf('await ppNetDown()') > 0 && RN.indexOf('await ppNetDown()') < RN.indexOf('const ds = await FC.driveState(true)'), 'Keep searching looks at the internet before starting a photo');
  ok(/'nonet'/.test(RN) && /The internet is back/.test(RN), 'Keep searching says "Internet is down" and "The internet is back"');
  ok(/while \(!R\.stop && typeof ppNetDown === 'function' && await ppNetDown\(\)\)/.test(RV) && /The internet is down/.test(RV), 'A big search waits while the internet is down, with a bar saying so');
  ok(/ppNetDown\(true\)\.then/.test(RV) && /p\.netDown && noAns\(e\)/.test(RV), 'A site that gave no answer: the internet is looked at first; if down, not counted against the site and the photo is owed to it');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
