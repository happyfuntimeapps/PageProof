// Self-checks (2026-12-10, Ben's picks 1, 2, 3, 4, 6, 7, 8, 9, 10, 14): quiet breakages show up
// the same day instead of weeks later. Everything here is made up; no real website is asked.
//  1. A reader that comes back blank on one site far more than usual = red alarm on Home.
//  2. "Not known" account types jumping = yellow alarm.
//  3. The daily social check reads one known account per site and an old post with a known date.
//  4. After an update, the 3 days after are compared with the 3 days before.
//  6. The same error many times in a day shows on Home.
//  7. Settings › Health lists every schedule with when it last ran; a late one turns red.
//  8. No backup for 2 work days = yellow; the weekly restore test opens the newest backup.
//  9. Google Drive giving a short list does NOT mark a client's photos gone; Home asks first.
// 10. A capture that fails its self-check shows on Home.
process.env.NP = process.env.NP || '1200'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
const fs = require('fs'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const PAGES = path.join(__dirname, '..', 'pages');
(async () => {
  const { ctx, url } = await start({ bypassCSP: true });
  const xPage = fs.readFileSync(path.join(PAGES, 'profile/example-x-newlayout.html'), 'utf8');
  const ytPage = fs.readFileSync(path.join(PAGES, 'postdate/example-youtube-watch.html'), 'utf8');
  // The pages are served by the check itself on this computer, never by the real sites: each
  // address the daily check opens is sent here (see ppOpenSearchTab below).
  const serve = u => /^https:\/\/x\.com\/NASA\/?$/.test(u) ? xPage : /youtube\.com\/watch\?v=jNQXAC9IVRw/.test(u) ? ytPage : '<html><body><div>Something went wrong</div></body></html>';
  const srv = require('http').createServer((q, r) => { const u = new URL(q.url, 'http://x').searchParams.get('u') || ''; r.writeHead(200, { 'content-type': 'text/html' }); r.end(serve(u)); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const LOCAL = 'http://127.0.0.1:' + srv.address().port + '/?u=';

  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);

  // ---- 1, 2, 4, 6: the alarms, from made-up numbers
  const a = await page.evaluate(() => {
    const D = n => PP_REPORT.lastDays(n + 1)[0];   // n days ago
    const days = {};
    const put = (n, c) => { const k = D(n); days[k] = { c: { ...((days[k] || {}).c || {}), ...c } }; };
    // usual: 1 in 10 X posts come back blank; Instagram account pages fine
    for (let i = 4; i < 20; i++) put(i, { 'rd.post.x.n': 10, 'rd.post.x.blank': 1, 'lbl.type.x.n': 10, 'lbl.type.x.unk': 1, 'rd.profile.instagram.n': 10, 'rd.profile.instagram.blank': 1 });
    // now: 9 of 10 X posts blank, Instagram the same as always, and "Not known" types jump on X
    for (let i = 0; i < 2; i++) put(i, { 'rd.post.x.n': 5, 'rd.post.x.blank': 5, 'lbl.type.x.n': 10, 'lbl.type.x.unk': 8, 'rd.profile.instagram.n': 10, 'rd.profile.instagram.blank': 1 });
    const al = PP_SELF.alerts({ days }, {}).map(x => x[0] + ': ' + x[1]);
    // 4. after an update yesterday: Google finds far fewer links than the 3 days before
    const u = {};
    const putU = (n, c) => { u[D(n)] = { c }; };
    for (let i = 2; i <= 4; i++) putU(i, { 'eng.google.n': 20, 'eng.google.links': 200 });
    for (let i = 0; i <= 1; i++) putU(i, { 'eng.google.n': 20, 'eng.google.links': 30 });
    const y = new Date(Date.now() - 864e5); y.setHours(9, 0, 0, 0);
    const up = PP_SELF.alerts({ days: u }, { verLog: [{ v: '9.0.0', at: y - 9 * 864e5 }, { v: '9.1.0', at: +y }] }).map(x => x[0] + ': ' + x[1]);
    const noUp = PP_SELF.alerts({ days: u }, { verLog: [{ v: '9.1.0', at: +y }] }).length;
    // 6. the error diary: the same error 14 times today
    const today = PP_REPORT.lastDays(1)[0];
    const er = PP_SELF.alerts({ days: {} }, { diaryDays: { [today]: { 'fc-found.js render': { n: 14, first: Date.now() - 3600000, msg: 'x is null', kind: 'error' }, 'Saving to the browser': { n: 40, kind: 'error' } } } }).map(x => x[0] + ': ' + x[1]);
    return { al, up, noUp, er, sites: ['https://twitter.com/a', 'https://m.facebook.com/b', 'https://www.threads.com/@c', 'https://example.com/x'].map(PP_SELF.siteKey) };
  });
  ok(a.al.some(x => /^bad: Post pictures came back blank on X \(10 of 10/.test(x)) && !a.al.some(x => /Instagram/.test(x)), '1. Blank X posts far above their usual = red alarm; Instagram reading as usual = none (' + a.al.join(' | ') + ')');
  ok(a.al.some(x => /^warn: "Not known" account type jumped to 80% on X/.test(x)), '2. "Not known" account types jumping on X = yellow alarm');
  ok(a.up.some(x => /^warn: Since 9\.1\.0, Google Lens finds 85% fewer links/.test(x)) && a.noUp === 0, '4. After an update: Google finding far fewer links than before is named with the version (' + a.up.join(' | ') + ')');
  ok(a.er.length === 1 && /^warn: PageProof hit the same error 14 times today in Copies found/.test(a.er[0]), '6. The same error 14 times today shows; saving retries do not (' + a.er.join(' | ') + ')');
  ok(a.sites.join() === 'x,facebook,threads,web', 'Sites are counted by plain name only (' + a.sites.join() + ')');

  // ---- 7. Schedules on Health; a late one is red and also shows on Home
  const s = await page.evaluate(async () => {
    await chrome.storage.local.set({ fcKeep: { on: true }, ppSelfTest: { at: Date.now() - 10 * 864e5, res: {} }, ppSocialTest: { at: Date.now() - 3600000, res: { x: { ok: true, check: true }, instagram: { ok: false, miss: ['name', 'followers'], why: 'No name, no followers found' } }, posts: { youtube: { ok: true, got: '2005-04-23' } } } });
    const sc = await PP_SELF.schedules();
    return { sc: sc.map(x => x.id + ':' + x.lvl), al: PP_SELF.alerts({ days: {} }, { sched: sc }).map(x => x[1]) };
  });
  ok(s.sc.includes('selftest:bad') && s.sc.includes('social:ok') && s.sc.some(x => /^drive:/.test(x)) && s.sc.some(x => /^stats:/.test(x)), '7. Every schedule is listed; the daily check that has not run for 10 days is red (' + s.sc.join(', ') + ')');
  ok(s.al.some(x => /Daily check: search sites has not run as it should/.test(x)), '7. A red schedule also shows on Home');
  await page.goto(url('app.html#health')); await page.waitForTimeout(2500);
  const h = await page.evaluate(() => ({ sched: (document.getElementById('sxHSched') || {}).textContent || '', all: document.body.textContent }));
  ok(/Schedules/.test(h.sched) && /Daily check: search sites/.test(h.sched) && /Read Google Drive for new photos/.test(h.sched) && !/Runs by itself/.test(h.sched), '7. Settings › Health has a Schedules group (' + h.sched.replace(/\s+/g, ' ').slice(0, 220) + ')');
  ok(/Daily check: social sites/.test(h.all) && /1 of 2 sites passed/.test(h.all) && /Instagram/.test(h.all), '3. Health shows the daily social check with the site that failed');

  // ---- 3. the daily social check itself (X page served from tests/pages, the rest blank)
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  // (Opened in its own window, from the check's own little web server.)
  const d = await page.evaluate(async LOCAL => {
    // Each page in its own window, handed back only once that window shows it (GitHub's computers are slower).
    globalThis.ppOpenSearchTab = async u => {
      const w = await chrome.windows.create({ url: LOCAL + encodeURIComponent(u), focused: false });
      let t = null;
      for (let i = 0; i < 150; i++) { [t] = await chrome.tabs.query({ windowId: w.id }); if (t && t.status === 'complete' && (t.url || '').startsWith(LOCAL)) break; await new Promise(r => setTimeout(r, 100)); }
      return t;
    };
    await chrome.storage.local.remove('ppSocialTest'); return socialTestMaybe(true);
  }, LOCAL);
  ok(d && d.res.x && d.res.x.ok === true && d.res.instagram && d.res.instagram.ok === false, '3. Daily social check: the X account reads, the blank Instagram page fails (' + JSON.stringify(d && d.res).slice(0, 300) + ')');
  ok(d && d.posts.youtube && d.posts.youtube.ok === true && d.posts.x && d.posts.x.ok !== true, '3. Daily social check: the old YouTube post date reads right, the blank X post fails (' + JSON.stringify(d && d.posts) + ')');
  const ran = await page.evaluate(async () => ((await chrome.storage.local.get('ppRan')).ppRan || {}).social > 0);
  // 14. the blank page is saved for Claude, code taken out
  const pr = await page.evaluate(async () => {
    const dir = await (await RS_DB.get('handles', 'docs')).getDirectoryHandle('problems');
    const out = [];
    for await (const [n, h] of dir.entries()) if (/^daily-instagram-page-/.test(n)) out.push({ n, t: await (await h.getFile()).text() });
    return out;
  }).catch(e => [{ n: 'ERR ' + e }]);
  ok(pr.length === 1 && /Something went wrong/.test(pr[0].t) && /script-src 'none'/.test(pr[0].t), '14. The blank Instagram page is saved to Documents › PageProof › problems with code shut off (' + pr.map(x => x.n).join(', ') + ')');
  ok(ran, '3. The daily social check notes when it ran (for the Schedules list)');

  // ---- 8. backups: yellow after 2 work days (pretend Drive backup folder)
  const b = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    await RS_DB.put('handles', 'bkDir', await root.getDirectoryHandle('Backups', { create: true }));
    await PP_SYNC.backupNow();
    const t = await PP_SYNC.restoreTest();
    const keep = (await chrome.storage.local.get('ppBk')).ppBk;
    const ago = n => { const d = new Date(); let w = 0; while (w < n) { d.setDate(d.getDate() - 1); if (d.getDay() > 0 && d.getDay() < 6) w++; } d.setHours(12); return +d; };
    const out = {};
    for (const n of [1, 2, 3]) { await chrome.storage.local.set({ ppBk: { ...keep, at: ago(n) } }); out[n] = (await PP_SYNC.backupLook())[0]; }
    await chrome.storage.local.set({ ppBk: keep, ppBkTest: { at: Date.now(), ok: false, why: 'the newest backup could not be read' } });
    out.failed = await PP_SYNC.backupLook();
    await chrome.storage.local.remove('ppBkTest');
    return { t, out };
  }).catch(e => ({ err: String(e) }));
  ok(b.t && b.t.ok === true, '8. Weekly restore test opens the newest backup and it holds everything (' + JSON.stringify(b.t || b.err).slice(0, 200) + ')');
  ok(b.out && b.out[1] === 'ok' && b.out[2] === 'warn' && b.out[3] === 'bad', '8. Backup light: 1 work day green, 2 yellow, 3 red (' + JSON.stringify(b.out) + ')');
  ok(b.out && b.out.failed[0] === 'bad' && /FAILED/.test(b.out.failed[1]), '8. A failed restore test turns the backup light red');

  // ---- 9. Drive gives an empty list for two clients: their photos are not marked gone
  const g = await page.evaluate(async () => {
    await FC.setPicked(['Client A Media', 'Client B Media']);
    const before = (await FC.DB.all('photos')).filter(p => p.client === 'Client A Media' && !p.gone).length;
    await FC.scan({ full: true });
    const held = await FC.dropHeldList();
    const still = (await FC.DB.all('photos')).filter(p => p.client === 'Client A Media' && !p.gone).length;
    return { before, held: held.map(x => x.name + ' ' + x.was + '>' + x.now), still };
  });
  ok(g.before >= 20 && g.still === g.before && g.held.includes('Client A Media ' + g.before + '>0'), '9. Drive listing no photos for a client: nothing marked gone, held for a look (' + JSON.stringify(g) + ')');
  await page.evaluate(async () => { await chrome.storage.local.set({ ppCapCheck: [{ id: 'cap1', at: Date.now(), host: 'example.com', url: 'https://example.com/a', ok: false, bad: ['page 2 of the PDF is blank'] }] }); await chrome.storage.local.remove('ppHomeAlerts'); });
  await page.goto(url('app.html#home')); await page.waitForTimeout(3000);
  const home = await page.evaluate(() => ({ drop: (document.getElementById('jobDrop') || {}).textContent || '', cap: (document.getElementById('jobCapCheck') || {}).textContent || '', all: document.body.textContent }));
  ok(/Client A Media went from \d+ photos to 0 in Google Drive/.test(home.drop) && /The change is real/.test(home.drop), '9. Home asks about the drop (' + home.drop.replace(/\s+/g, ' ').slice(0, 200) + ')');
  ok(/1 capture did not pass its self-check/.test(home.cap) && /page 2 of the PDF is blank/.test(home.cap) && /Capture again/.test(home.cap), '10. Home shows a capture that failed its self-check (' + home.cap.replace(/\s+/g, ' ').slice(0, 200) + ')');
  ok(/Daily check: search sites has not run as it should/.test(home.all), '7. Home shows the late schedule');
  const c = await page.evaluate(async () => {
    const n = await FC.dropConfirm('Client A Media');
    const gone = (await FC.DB.all('photos')).filter(p => p.client === 'Client A Media' && p.gone).length;
    await FC.scan({ full: true });
    return { n, gone, held: (await FC.dropHeldList()).map(x => x.name) };
  });
  ok(c.n === c.gone && c.n > 0 && !c.held.includes('Client A Media') && c.held.includes('Client B Media'), '9. "The change is real" marks them gone, and the next read does not ask again (' + JSON.stringify(c) + ')');
  await ctx.close(); srv.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
