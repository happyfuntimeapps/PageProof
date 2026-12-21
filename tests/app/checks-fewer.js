// Tools › Search fewer photos (2026-12-21): the answer worked out from past searches, one plain answer
// per client, the first photos of each shoot first and the rest parked in the real search line, 1 in 10
// parked shoots checked, Test this client, and the copies that would have waited.
const { start } = require('./h.js');
const path = require('path');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await page.evaluate(() => chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: chrome.runtime.getManifest().version, ppReconnectVer: chrome.runtime.getManifest().version, fcDrive: { label: 'H:\\Shared drives', done: true } }));
  // A made-up library. Good: a shoot has copies on most of its photos or on none. Hidden: every shoot
  // has one single copy. Small: shoots of 6. Untried: big shoots, never searched.
  await page.evaluate(async () => {
    const old = new Date(Date.now() - 30 * 86400000).toISOString(), photos = [], copies = [];
    const c = new OffscreenCanvas(90, 60), x = c.getContext('2d'); x.fillStyle = '#357'; x.fillRect(0, 0, 90, 60); x.fillStyle = '#eb8'; x.fillRect(35, 10, 20, 40);
    const thumb = await new Promise(async r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(await c.convertToBlob({ type: 'image/jpeg' })); });
    const add = (client, shoot, n, searched, hits) => { for (let i = 0; i < n; i++) {
      const rel = `${client}/${shoot}/0${1 + shoot % 9}.${10 + shoot}.26_Gala_${['Ann Lee', 'Bo Day', 'Cy Fox'][i % 3]}_${1000 + i}.jpg`;
      const p = { id: 'd:' + rel, client, rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/')), year: 2026, quarter: 1, day: 0, flag: '', searches: searched ? 1 : 0, lastSearched: searched ? old : '', firstAt: searched ? old : '', empty: 0, copies: 0, stolen: 0, order: 100 - shoot, thumb };
      if (hits.includes(i)) { p.copies = 1; copies.push({ id: p.id + '|site' + shoot + '-' + i, photo: p.id, client, url: `https://site${shoot}-${i}.example/a`, key: `site${shoot}-${i}.example/a`, site: `site${shoot}-${i}.example`, status: 'new', match: 'same', pct: 95, thumb, firstSeen: old, lastSeen: old, times: 1 }); }
      photos.push(p);
    } };
    const most = Array.from({ length: 24 }, (_, i) => i + 3);
    for (let s = 0; s < 10; s++) { add('Good', s, 30, true, s < 5 ? most : []); add('Hidden', s, 30, true, [s * 2, s * 2 + 1]); }
    for (let s = 0; s < 5; s++) add('Small', s, 6, true, []);
    for (let s = 0; s < 40; s++) add('Untried', s, 40, false, []);
    await FC.DB.putMany('clients', ['Good', 'Hidden', 'Small', 'Untried'].map(name => ({ name, folder: name, searching: true, priority: false, licensed: [] })));
    await FC.DB.putMany('photos', photos); await FC.DB.putMany('copies', copies);
    // One copy removed by hand and one that hardly lines up do not count.
    await FC.DB.putMany('copies', [['removed', 95], ['new', 60]].map(([status, pct], i) => ({ id: photos[0].id + '|no' + i, photo: photos[0].id, client: 'Good', url: `https://no${i}.example/`, key: `no${i}.example/`, site: `no${i}.example`, status, match: 'same', pct, firstSeen: old })));
  });
  const core = await page.evaluate(async () => {
    const n = i => ({ id: String(i), name: `06.03.26_Awards_${['Jane Doe', 'Al Roe', 'Vi Poe', 'Ed Koe'][Math.floor(i / 25)]}_${2000 + i}.jpg` }), ps = Array.from({ length: 100 }, (_, i) => n(i));
    const five = FC.pickFirst(ps, 5), v = await PP_FEWER.scan(), R = Object.fromEntries(v.rows.map(r => [r.name, r]));
    const K = n => FC.fewKey({ id: 'd:C/2026/' + n, name: n }).split('|').pop();
    return { keys: [K('Gala_Ann_123.jpg'), K('Gala_Bo_124.jpg'), K('Fire_Bo_125.jpg'), K('20260603_Fire_1.jpg'), K('06.03.26_Fire_1.jpg'), K('DSC_1.jpg')].join(), subs: new Set(five.map(p => FC.subjectOf(p.name))).size, five: new Set(five.map(p => p.id)).size, same: FC.pickFirst(ps, 5).map(p => p.id).join() === five.map(p => p.id).join(),
      cam: FC.pickFirst(Array.from({ length: 30 }, (_, i) => ({ id: '' + i, name: 'DSC_' + (4000 + i) + '.jpg' })), 3).map(p => +p.id), good: R.Good.by[5], hidden: R.Hidden.by[5], vg: PP_FEWER.verdict(R.Good.by, 5), vh: PP_FEWER.verdict(R.Hidden.by, 5), vu: PP_FEWER.verdict(R.Untried.by, 5), small: fwVerdict(R.Small, 5), big: R.Untried.big, pass: v.pass, wait: v.wait[5].n, wl: v.wait[5].list.length };
  });
  console.log(JSON.stringify(core));
  ok(core.subs === 4 && core.five === 5 && core.same, 'The first 5 photos of a shoot show every person in it before a second photo of anyone, and are the same each time');
  ok(core.keys === 'gala,gala,fire,20260603,06.03.26,dsc', 'A folder with no dates in its names is split into jobs by the first word (' + core.keys + ')');
  ok(core.cam[0] < 10 && core.cam[1] >= 10 && core.cam[1] < 20 && core.cam[2] >= 20, 'Camera file names: the first photos are spread over the whole shoot (' + core.cam.join() + ')');
  ok(core.good.all === 300 && core.good.pages === 120, 'Only copies answered Stolen or Licensed, or lining up 85% or more, count (' + core.good.pages + ')');
  ok(core.good.f > 0.95 && core.good.s > 0.5 && core.good.s < 0.65 && core.vg === 'good', 'Copies bunched in a few shoots: works well (' + core.good.searches + ' searches, ' + core.good.found + ' of 120 copies)');
  ok(core.hidden.f < 0.6 && core.vh === 'no', 'One lucky photo per shoot: says it misses too much (' + core.hidden.found + ' of 20)');
  ok(core.vu === 'few' && core.small === 'small' && core.big === 40, 'A client never searched: can\'t tell yet. Only small shoots: nothing to save');
  ok(core.pass.never === 1600 && core.pass[3] < core.pass[5] && core.pass[5] < core.pass[8] && core.pass[8] < 1600, 'The first pass is shorter with fewer first photos (' + JSON.stringify(core.pass) + ')');
  ok(core.wait > 5 && core.wl > 5, 'The copies that would have waited are listed (' + core.wl + ')');
  // The real search line
  const line = await page.evaluate(async () => {
    const all = async () => { FC.resetQueue(); return (await FC.next(1600, new Set(), { first: true })).filter(p => p.client === 'Untried').map(p => p.id); };
    const plain = await all(); await FC.setFewer(['Untried'], 5);
    const on = await all(), sh = id => id.split('/')[1], firsts = {}; for (const id of on.slice(0, 200)) firsts[sh(id)] = (firsts[sh(id)] || 0) + 1;
    const ps = await FC.DB.getMany('photos', on.slice(0, 200)), now = new Date().toISOString();
    // Every first photo is searched; only one of shoot 0's has a copy.
    for (const p of ps) { p.searches = 1; p.lastSearched = p.firstAt = now; }
    const hit = ps.find(p => sh(p.id) === '0'); hit.copies = 1;
    await FC.DB.putMany('photos', ps); await FC.DB.put('copies', { id: hit.id + '|x', photo: hit.id, client: 'Untried', url: 'https://x.example/', key: 'x.example/', site: 'x.example', status: 'new', match: 'same', pct: 92, firstSeen: now });
    const two = await all(), chk = [...new Set(two.map(sh))].filter(s => FC.fewCheck('Untried|' + FC.fewKey(ps.find(p => sh(p.id) === s)))), open = new Set(['0', ...chk]), nOpen = open.size * 35;
    const head = two.slice(0, nOpen).every(id => open.has(sh(id))), tail = two.slice(nOpen).some(id => open.has(sh(id)));
    // A photo you ask for is never parked.
    const back = await FC.DB.get('photos', two[two.length - 1]); back.flag = 'hi'; await FC.DB.put('photos', back);
    const asked = (await all()).slice(0, 2).includes(back.id); delete back.flag; await FC.DB.put('photos', back);
    const v = await PP_FEWER.scan();
    const wk = await FC.fewOpen(two[two.length - 1]), woken = (await all()).slice(0, 35).every(id => sh(id) === sh(two[two.length - 1]));
    return { n: plain.length, on: on.length, shoots: Object.keys(firsts).length, five: Object.values(firsts).every(x => x === 5), two: two.length, chk: chk.length, head, tail, asked, now: v.now, wk, woken };
  });
  console.log(JSON.stringify({ ...line, now: { ...line.now, list: line.now.list.length } }));
  ok(line.n === 1600 && line.on === 1600, 'Turned on, no photo is dropped from the line (' + line.on + ')');
  ok(line.shoots === 40 && line.five, 'The line starts with 5 photos of every shoot');
  ok(line.two === 1400 && line.head && !line.tail, 'Next come the shoot with a copy and the shoots being checked, then every parked photo');
  ok(line.chk >= 1 && line.chk <= 9, 'About 1 in 10 parked shoots is searched in full to check (' + line.chk + ' of 40)');
  ok(line.asked, 'A photo flagged High priority is never parked');
  ok(line.now.hit === 1 && line.now.shoots + line.now.check + line.now.hit === 40 && line.now.parked === line.now.shoots * 35 - 0, 'The page counts the parked shoots and photos');
  ok(line.wk === 35 && line.woken, 'Search this shoot in full puts the shoot at the front');
  // Backup and restore keep it
  const bk = await page.evaluate(async () => { await FC.setFewerPart({ worth: { a: 1 } }); const j = JSON.parse(JSON.stringify((await FC.settingsSnapshot()).fewer)); await FC.setFewer(['Untried'], 0); await FC.restore({ app: 'PageProof', fewer: { ...j, on: { ...j.on, Bad: { k: 99 } } } }); return FC.fewer(); });
  ok(bk.on.Untried && bk.on.Untried.k === 5 && !bk.on.Bad && bk.worth.a === 1, 'The backup file brings the choice back');
  await page.evaluate(() => FC.setFewer(['Untried'], 0));
  // ---- the page
  await page.evaluate(() => FC.meta.set('fewerScan', null)); await page.goto(url('app.html#bigtest')); await page.reload();
  await page.waitForSelector('#fwAnswer', { timeout: 20000 }); await page.waitForTimeout(500);
  const txt = s => page.textContent(s);
  ok(/Search fewer photos/.test(await txt('.head h1')) && /Search 5 photos of each shoot first/.test(await txt('#fwAnswer h2')) && /How sure is this\?/.test(await txt('#fwAnswer')), 'The page opens with one sentence and how sure it is');
  ok((await page.$$('#fwOpts .fwopt')).length === 3 && await page.isVisible('#fwClients tr[data-client="Good"] [data-act="fwon"]') && await page.isVisible('#fwClients tr[data-client="Untried"] a:has-text("Test this client")'), 'Careful, Balanced and Fast; Turn on for the client it suits; Test this client for the unknown one');
  ok(!await page.isVisible('#btStart'), 'The old Big shoots test is folded away');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'fewer-main.png'), fullPage: true }).catch(() => {});
  await page.click('#fwMore summary'); await page.waitForTimeout(300);
  ok(await page.isVisible('#btStart [data-act="btpick"]'), 'More tests and settings opens it');
  await page.click('#fwOpts input[value="3"]'); await page.waitForTimeout(900);
  ok(/Search 3 photos of each shoot first/.test(await txt('#fwAnswer h2')) && await page.evaluate(async () => (await FC.fewer()).k) === 3, 'Picking Fast changes the whole page and is remembered');
  await page.click('#fwOpts input[value="5"]'); await page.waitForTimeout(900);
  await page.click('#fwClients tr[data-client="Good"] [data-act="fwon"]'); await page.waitForTimeout(2500);
  ok(/On for 1 client/.test(await txt('#fwOn')) && /Balanced/.test(await txt('#fwClients tr[data-client="Good"]')) && await page.isVisible('#fwChecks'), 'Turn on shows what is parked and Is it still right');
  await page.click('#toast button'); await page.waitForTimeout(1500);
  ok(!await page.$('#fwOn'), 'Undo turns it off again');
  const cards = await page.$$('#fwMiss .fwmc'); ok(cards.length > 0 && await page.$$eval('#fwMiss .pp img', l => l.length >= 2), 'The waiting copies show side by side (' + cards.length + ')');
  for (let i = 0; i < 5; i++) { await page.click(`#fwMiss [data-act="fwworth"][data-v^="${i ? 0 : 1}:"]`); await page.waitForTimeout(600); }
  ok(/1 of the 5 you answered are worth it/.test(await txt('#fwWorth')), 'Worth it / Not worth it counts what matters (' + (await txt('#fwWorth')).trim() + ')');
  // ---- Test this client
  await page.click('#fwClients tr[data-client="Untried"] a:has-text("Test this client")'); await page.waitForSelector('#fwGo'); await page.waitForTimeout(300);
  ok(/Test Untried/.test(await txt('#fwStart h2')) && (await page.$$('#fwStart li')).length === 5, 'The test picks 5 shoots by itself');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'fewer-start.png'), fullPage: true }).catch(() => {});
  await page.evaluate(() => { window.__open = []; RS_JOB.open = async j => { window.__open.push(j.id); }; FC.driveState = async () => 'granted'; FC.readPhoto = async p => ({ fcId: p.id, name: p.name, thumb: p.thumb }); });
  await page.click('#fwGo'); for (let i = 0; i < 40 && await page.evaluate(async () => ((await PP_FEWER.test('Untried')) || {}).state) !== 'running'; i++) await page.waitForTimeout(400);
  const t1 = await page.evaluate(async () => { const t = await PP_FEWER.test('Untried'), js = await Promise.all(t.jobs.map(id => RS_DB.get('jobs', id))); return { jobs: js.length, open: window.__open.length, pics: js.map(j => j.pics.length), ids: js.every(j => j.fewer.client === 'Untried' && j.pics.every(p => p.fcId)), first: await PP_BIGTEST.isFirst('fewer:Untried'), max: Math.max(...t.shoots.map(s => s.ids.length)) }; });
  console.log(JSON.stringify(t1));
  ok(t1.jobs === 5 && t1.open === 5 && t1.ids && t1.max === 30 && t1.first, 'One search per shoot, up to 30 photos each, real client photos, and the test goes first');
  // Three shoots searched: the first two full of copies, the third empty. The answer is clear, so it stops.
  const step = (n, hits) => page.evaluate(async ([n, hits]) => { const t = await PP_FEWER.test('Untried'), s = t.shoots[n], now = new Date().toISOString(), ps = await FC.DB.getMany('photos', s.ids); for (const p of ps) { p.searches = 1; p.lastSearched = p.firstAt = now; if (hits) p.copies = 1; } await FC.DB.putMany('photos', ps); if (hits) await FC.DB.putMany('copies', ps.map((p, i) => ({ id: p.id + '|t', photo: p.id, client: 'Untried', url: `https://t${n}-${i}.example/`, key: `t${n}-${i}.example/`, site: `t${n}-${i}.example`, status: 'new', match: 'same', pct: 93, firstSeen: now }))); const x = await PP_FEWER.testCheck('Untried'); return { now: x.now, why: x.t.why || '', line: PP_FEWER.testLine(x.r, x.now), sure: x.r.sure }; }, [n, hits]);
  const s0 = await step(0, true); await page.evaluate(() => render(true)); await page.waitForTimeout(700);
  ok(!s0.now && /^So far/.test(s0.line) && /So far/.test(await txt('#fwLine')) && (await page.$$('.fwdots i.c')).length === 30, 'While it runs: the answer so far and every photo as a square (' + s0.line + ')');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'fewer-run.png'), fullPage: true }).catch(() => {});
  const s1 = await step(1, true), s2 = await step(2, false);
  ok(!s1.now && s2.now && s2.why === 'clear' && /finds 60 of 60 copies/.test(s2.line), 'The test stops by itself once the answer is clear (' + s2.line + ')');
  const end = await page.evaluate(async () => { const t = await PP_FEWER.test('Untried'), js = await Promise.all(t.jobs.map(id => RS_DB.get('jobs', id))); render(true); await new Promise(r => setTimeout(r, 800)); return { stopped: js.every(j => j.stoppedAt), first: await PP_BIGTEST.isFirst('fewer:Untried') }; });
  ok(end.stopped && !end.first && await page.isVisible('#fwRun [data-act="fwon"]') && /Works well/.test(await txt('#fwRun')), 'The rest is not searched, Keep searching carries on, and the page offers to turn it on');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
