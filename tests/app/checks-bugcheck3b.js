// Bug check 3, Ben's picks 1, 3, 4 (2026-12-02):
//  1. Settings › Space used shows Saved searches (your photo's search copy and the results).
//  4. Watching uses the kept library fingerprint list; a credit search reads only that client's photos.
// Made-up names only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(async () => {
    await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version,
      ppCheckup: { ver: chrome.runtime.getManifest().version, at: Date.now(), items: [], ok: true, seen: true }, fcDrive: { label: 'G:\\Shared drives\\Photos', done: true } });
    // a saved big search with a 300 KB search copy of the photo
    const blob = new Blob([new Uint8Array(300000)], { type: 'image/jpeg' });
    await RS_DB.put('jobs', 'rsTest1', { id: 'rsTest1', created: new Date().toISOString(), kind: 'fifty', engines: ['bing'], finished: true, pics: [{ i: 0, name: 'a.jpg', blob, thumb: 'data:image/jpeg;base64,AAAA', links: [], runs: {} }, { i: 1, name: 'b.jpg', blob, links: [], runs: {} }] });
  });

  // ---- 1. Space used
  await page.goto(url('app.html#health?tab=space'));
  let txt = '';
  for (let i = 0; i < 30 && !/Saved searches/.test(txt); i++) { await page.waitForTimeout(500); txt = await page.evaluate(() => (document.getElementById('sxParts') || document.body).innerText); }
  ok(/Saved searches[^\n]*\(1 searches, 1 of them big\)/.test(txt), 'Space used lists Saved searches with how many');
  const sz = await page.evaluate(() => state.storage && state.storage.sizes.srch);
  ok(sz >= 600000 && sz < 700000, 'its size counts the search copies of the photos (' + sz + ' bytes)');

  // ---- 4. Watching / credit search fingerprints
  const w = await page.evaluate(async () => {
    const look = 'ffff0000ffff0000';
    await FC.DB.putMany('photos', [{ id: 'd:Dana Example/a.jpg', client: 'Dana Example', name: 'a.jpg', look, lookV: 1 }, { id: 'd:Lee Sample/b.jpg', client: 'Lee Sample', name: 'b.jpg', look: '0f0f0f0f0f0f0f0f', lookV: 1 }]);
    FC.touch('photos'); PP_WATCH.dropLooks();
    const lib = await PP_WATCH.looks('');
    const dana = await PP_WATCH.looks('Dana Example');
    return { lib: !!lib.lib && lib.a instanceof Uint32Array, hit: PP_WATCH.nearest(lib, 'ffff0000ffff0001', ''), dana: dana.map(p => p.client), dhit: PP_WATCH.nearest(dana, look, 'Dana Example'), miss: PP_WATCH.nearest(await PP_WATCH.looks('Lee Sample'), look, 'Lee Sample') };
  });
  ok(w.lib && w.hit && w.hit.photo === 'd:Dana Example/a.jpg' && w.hit.dist === 1, 'Watching compares with the kept library fingerprint list ' + JSON.stringify(w.hit));
  ok(w.dana.join() === 'Dana Example' && w.dhit && !w.miss, 'a credit search reads only that client\'s photos');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
