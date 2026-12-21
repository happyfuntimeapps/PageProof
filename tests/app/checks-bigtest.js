// Tools › Big shoots test (2026-12-03, Ben): a folder picked by hand is sorted the Smart way, the
// Smart frames are searched first and every other frame after, and the report says what Smart
// caught or missed. The photos never become client photos.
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
  await page.goto(url('app.html#bigtest')); await page.waitForTimeout(1500);
  await page.click('#fwMore summary').catch(() => {});             // folded away under Search fewer photos (2026-12-21)
  ok(await page.isVisible('#btStart [data-act="btpick"]'), 'The test page opens with Pick the test folder');
  // A made-up 150-frame shoot: 5 moments of 30 frames each (drawn here), one frame in a Selects folder.
  const r = await page.evaluate(async () => {
    const opened = [];
    RS_JOB.open = async job => { opened.push(job.id); };            // no real searches in the check
    const draw = async (s, f) => {
      const c = new OffscreenCanvas(400, 300), x = c.getContext('2d');
      let seed = s * 9973 + 17; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) { const v = rnd() > 0.5 ? 230 : 25; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(gx * 50 + (f % 3), gy * 37.5 + (f % 2), 50, 37.5); }
      return new File([await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })], 'x.jpg', { type: 'image/jpeg' });
    };
    const handles = new Map();
    for (let s = 0; s < 5; s++) for (let f = 0; f < 30; f++) {
      const rel = (s === 2 && f === 7 ? 'Selects/' : '') + 'DSC_' + String(4000 + s * 30 + f) + '.jpg';
      const file = await draw(s, f);
      handles.set(rel, { getFile: async () => new File([file], rel.split('/').pop(), { type: 'image/jpeg' }) });
    }
    const t = { id: 'btcheck', name: 'Red carpet test A', folder: 'Red carpet', created: new Date().toISOString(), state: 'reading', hide: false,
      frames: [...handles.keys()].map(rel => ({ id: rel, name: rel.split('/').pop(), folder: rel.slice(0, rel.lastIndexOf('/') + 1) })), jobs: { 1: [], 2: [] } };
    await PP_BIGTEST.put(t); BT.open = t.id; history.replaceState(null, '', '#bigtest?id=' + t.id);
    const photosBefore = (await FC.DB.all('photos')).length;
    await btRun(t, handles);
    const ts = await PP_BIGTEST.get('btcheck');
    const planned = { state: ts.state, jobs: ts.jobs[1].length + ts.jobs[2].length, held: (ts.held || []).length, opened: opened.length, ready: ts.frames.filter(f => f.job).length };
    window.__handles = handles; window.__opened = opened;
    render(true); await new Promise(r => setTimeout(r, 900));
    planned.card = !!document.querySelector('#btPlan [data-act="btgo"]') && document.querySelectorAll('#btPlan input[name="btMode"]').length === 3 && !!document.querySelector('#btPlan #btFrom') && /done about/.test(document.querySelector('#btPlan').textContent);
    planned.plan = await PP_BIGTEST.plan(ts);
    window.__planned = planned;
    ts.mode = 'full'; ts.auto = 1;
    await btRun(ts, handles);
    const t2 = await PP_BIGTEST.get('btcheck');
    const j1 = await Promise.all(t2.jobs[1].map(id => RS_DB.get('jobs', id))), j2 = await Promise.all(t2.jobs[2].map(id => RS_DB.get('jobs', id)));
    return { state: t2.state, sort: t2.sort, n1: j1.reduce((a, j) => a + j.pics.length, 0), n2: j2.reduce((a, j) => a + j.pics.length, 0), jobs2: j2.length, opened: opened.length,
      firstQueued: opened[0] === t2.jobs[1][0], tagged: j1.every(j => j.bigTest && j.bigTest.ph === 1), likely: t2.frames.filter(f => f.why && f.why.length).map(f => f.id),
      leads: t2.frames.filter(f => f.lead).length, photosAfter: (await FC.DB.all('photos')).length, photosBefore, fcIds: [...j1, ...j2].some(j => j.pics.some(p => p.fcId)) };
  });
  console.log(JSON.stringify(r));
  const planned = await page.evaluate(() => window.__planned);
  console.log(JSON.stringify(planned));
  ok(planned.state === 'sorted' && planned.opened === 0 && planned.card, 'After sorting, the plan waits for Start: nothing searched yet');
  ok(planned.jobs > 0 && planned.held === planned.jobs && planned.ready === 150, 'Speed pick 5: the photos got ready behind the plan, their searches held until Start (' + JSON.stringify({ jobs: planned.jobs, held: planned.held, ready: planned.ready }) + ')');
  ok(planned.plan.photos === 150 && planned.plan.smart + planned.plan.other === 150 && planned.plan.sample === Math.ceil(planned.plan.other / 5), 'The plan counts Smart searches, other frames and the 1-in-5 sample');
  ok(r.state === 'running' && r.sort && r.sort.big === 1 || r.sort.big === 2, 'The folder is read and sorted the Smart way (' + JSON.stringify(r.sort) + ')');
  ok(r.leads >= 4 && r.leads <= 12, 'Look-alike sets get one lead frame each (' + r.leads + ' leads)');
  ok(r.likely.includes('Selects/DSC_4067.jpg'), 'A frame in a Selects folder is a likely frame');
  ok(r.n1 > 0 && r.n1 < 25 && r.n1 + r.n2 === 150, 'Search 1 has only the Smart frames (' + r.n1 + '), search 2 every other frame (' + r.n2 + ')');
  ok(r.jobs2 === Math.ceil(r.n2 / 50), 'At most 50 photos per search (' + r.jobs2 + ' searches for the rest)');
  ok(r.firstQueued && r.tagged, 'The Smart search is queued first');
  ok(r.photosAfter === r.photosBefore && !r.fcIds, 'The test photos are not added to any client');
  // Pretend the searches ran: the lead of moment 1 finds page A; another frame of moment 1 finds A and
  // page B (Smart wakes that set, so B counts as caught); a resting frame of a moment whose lead found
  // nothing finds page C (missed by Smart).
  const rep = await page.evaluate(async () => {
    const t = await PP_BIGTEST.get('btcheck');
    const F = id => t.frames.find(f => f.id === id);
    const set0 = t.frames.filter(f => f.bigSet && f.bigSet === F('DSC_4000.jpg').bigSet);
    const lead0 = set0.find(f => f.lead), other0 = set0.find(f => !f.lead && f.ph === 2);
    const set3 = t.frames.filter(f => f.bigSet && f.bigSet === F('DSC_4095.jpg').bigSet), rest3 = set3.find(f => f.ph === 2);
    const link = (u, s) => ({ url: u, site: s, rescued: true, pct: 90, thumb: '' });
    const add = { [lead0.id]: [link('https://news-a.example/story', 'news-a.example')], [other0.id]: [link('https://news-a.example/story', 'news-a.example'), link('https://blog-b.example/post', 'blog-b.example')], [rest3.id]: [link('https://shop-c.example/item', 'shop-c.example')] };
    const base = Date.now() - 3600000;
    for (const id of [...t.jobs[1], ...t.jobs[2]]) {
      const j = await RS_DB.get('jobs', id);
      j.pics.forEach((p, k) => { p.t0 = base + (j.bigTest.ph - 1) * 1800000; for (const e of Object.keys(p.runs)) p.runs[e] = { state: 'done', at: p.t0 + 60000 + k * 1000 }; p.links = add[p.btId] || []; });
      j.finished = new Date().toISOString();
      await RS_DB.put('jobs', id, j);
    }
    const rp = await PP_BIGTEST.report(t);
    return { pages: rp.pages, caught: rp.caught, missed: rp.missed, woken: rp.wokenN, smartN: rp.smartN, n1: rp.n1, n2: rp.n2, set0: set0.length, missedSite: rp.rows.filter(x => !x.smart).map(x => x.site), how: rp.rows.map(x => x.site + ':' + x.how) };
  });
  console.log(JSON.stringify(rep));
  ok(rep.pages === 3 && rep.caught === 2 && rep.missed === 1, 'Report: 3 pages found, Smart caught 2, missed 1');
  ok(rep.missedSite.join() === 'shop-c.example', 'The missed page is the one only a resting frame found');
  ok(rep.woken === rep.set0 - 1 && rep.smartN === rep.n1 + rep.woken, 'A set whose lead found a copy counts as searched by Smart (' + rep.woken + ' woken frames)');
  ok(rep.how.includes('blog-b.example:woken') && rep.how.includes('news-a.example:lead'), 'Each page says how Smart found it (' + rep.how.join(', ') + ')');
  await page.evaluate(() => render(true)); await page.waitForTimeout(1200);
  const ui = await page.evaluate(() => ({ verdict: (document.querySelector('#btVerdict') || {}).textContent || '', rows: document.querySelectorAll('.bttab tbody tr').length, miss: document.querySelectorAll('.bttab tr.miss').length, run: !!document.querySelector('#btRun'), print: !!document.querySelector('[data-act="btprint"]') }));
  ok(/Smart caught 2 of 3 pages/.test(ui.verdict) && ui.rows === 3 && ui.miss === 1 && !ui.run && ui.print, 'The report shows the verdict, the copies table and Print (' + ui.verdict + ')');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'bigtest-report.png'), fullPage: true }).catch(() => {});
  await page.click('[data-act="bthide"]'); await page.waitForTimeout(800);
  ok(/Test shoot/.test(await page.textContent('#btReport h2')), 'Hide the name puts "Test shoot" on the report');
  // print layout: only the report
  await page.evaluate(() => document.body.classList.add('btprinting')); await page.emulateMedia({ media: 'print' });
  const pv = await page.evaluate(() => ({ side: getComputedStyle(document.querySelector('.side')).display, top: getComputedStyle(document.querySelector('.top')).display, rep: getComputedStyle(document.querySelector('#btReport')).display, btn: document.querySelector('[data-act="btprint"]').getClientRects().length ? 'shown' : 'none' }));
  console.log(JSON.stringify(pv));
  ok(pv.side === 'none' && pv.top === 'none' && pv.rep !== 'none' && pv.btn === 'none', 'Printing shows only the report');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'bigtest-print.png'), fullPage: true }).catch(() => {});
  await page.emulateMedia({ media: 'screen' }); await page.evaluate(() => document.body.classList.remove('btprinting'));
  // ---- 2026-12-04 improvements (Ben's picks 1-14)
  await page.evaluate(() => render(true)); await page.waitForTimeout(1000);
  ok(/\$/.test(await page.textContent('#btCost')), 'Pick 8: the report shows the cost of a paid search tool');
  await page.fill('#btPrice', '5'); await page.dispatchEvent('#btPrice', 'change'); await page.waitForTimeout(900);
  ok(await page.evaluate(async () => (await FC.meta.get('bigTestPrice')) === 5) && /\$5\.00 per 1,000/.test(await page.textContent('#btCost')), 'Pick 8: the price per 1,000 searches can be changed');
  await page.fill('#btYearN', '40000'); await page.dispatchEvent('#btYearN', 'change'); await page.waitForTimeout(900);
  ok(/40,000/.test(await page.textContent('#btYear')) && (await page.$$('#btYear .btyear tbody tr')).length === 3, 'Pick 9: shoot photos per year turn into a year of searches, time and cost');
  const gal = await page.evaluate(() => ({ sets: document.querySelectorAll('#btSets .btset').length, lead: document.querySelectorAll('#btSets .btfr.lead').length, rested: [...document.querySelectorAll('#btSets .btfr span')].some(x => x.textContent === 'Rested') }));
  ok(gal.sets >= 1 && gal.lead >= gal.sets && gal.rested, 'Pick 11: the report shows real look-alike sets with the lead marked (' + JSON.stringify(gal) + ')');
  await page.click('tr.btclick'); await page.waitForTimeout(900);
  const why = await page.textContent('tr.btwhy').catch(() => '');
  ok(/Why Smart skipped it/.test(why) && /look-alike set of \d+ frames/.test(why) && /looks \d+% like the lead/.test(why), 'Pick 13: a missed page says why Smart skipped it');
  const wi = await page.evaluate(async () => { const t = await PP_BIGTEST.get('btcheck'), r = await PP_BIGTEST.report(t); const w1 = PP_BIGTEST.whatIf(t, r, 1), w3 = PP_BIGTEST.whatIf(t, r, 3); return { same: w1.caught === r.caught && w1.searches === r.smartN, w3, w1 }; });
  console.log(JSON.stringify(wi));
  ok(wi.same && wi.w3.searches > wi.w1.searches && wi.w3.caught >= wi.w1.caught, 'Pick 14: replaying with 1 lead gives the test\'s own numbers; 3 leads searches more');
  await page.click('#btWhat button[data-v="3"]'); await page.waitForTimeout(900);
  ok(/with 3 leads per set/.test(await page.textContent('#btWhatV')) && await page.isVisible('#btWhat [data-act="btuse"]'), 'Pick 14: the what-if switch updates the numbers and offers to use the setting');
  const pl = await page.evaluate(async () => {
    const fr = Array.from({ length: 9 }, (_, i) => ({ id: 'f' + i, name: 'IMG_' + (100 + i) + '.jpg', sharp: i === 7 ? 50 : 10 }));
    const ids = FC.pickLeads(fr, fr[1], 3);
    await ACTS.btuse('2'); const k2 = (await FC.keep()).bigLeads;
    await ACTS.btuse('1');
    return { ids, k2, rest: FC.resting({ id: 'x', bigSet: 'y', lead2: 1 }, null, {}), rest0: FC.resting({ id: 'x', bigSet: 'y' }, null, {}) };
  });
  ok(pl.ids.length === 3 && pl.ids[0] === 'f1' && pl.ids.includes('f7') && pl.k2 === 2 && pl.rest === false && pl.rest0 === true, 'Pick 14: extra lead frames per set are picked and searched in real searching (' + JSON.stringify(pl) + ')');
  // 12: downloads
  const dl = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.evaluate(() => ACTS.btcsv('nums'))]);
  const dl2 = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.evaluate(() => ACTS.btcsv('copies'))]);
  const csv1 = dl[0] ? require('fs').readFileSync(await dl[0].path(), 'utf8') : '', csv2 = dl2[0] ? require('fs').readFileSync(await dl2[0].path(), 'utf8') : '';
  ok(/Searches with Smart/.test(csv1) && csv1.trim().split('\n').length === 2 && /shop-c\.example/.test(csv2) && /Missed by Smart/.test(csv2), 'Pick 12: the numbers and the copies list download as CSV files');
  // 10: one-page summary
  await page.evaluate(() => document.body.classList.add('btprinting', 'btsummary')); await page.emulateMedia({ media: 'print' });
  const sv = await page.evaluate(() => ({ sets: getComputedStyle(document.querySelector('#btSets')).display, tab: getComputedStyle(document.querySelector('.bttab').closest('.btsec')).display, verdict: getComputedStyle(document.querySelector('#btVerdict')).display, what: getComputedStyle(document.querySelector('#btWhat')).display }));
  ok(sv.sets === 'none' && sv.tab === 'none' && sv.what === 'none' && sv.verdict !== 'none', 'Pick 10: the summary print leaves out the sets, the copies list and the what-if');
  await page.emulateMedia({ media: 'screen' }); await page.evaluate(() => document.body.classList.remove('btprinting', 'btsummary'));
  // 1: Quick check takes exactly 1 in 5 of the other frames, and the report estimates
  const qk = await page.evaluate(async () => {
    const t = JSON.parse(JSON.stringify(await PP_BIGTEST.get('btcheck')));
    t.id = 'btquick'; t.mode = 'quick'; t.sampled = 0;
    const rest = t.frames.filter(f => f.ph === 2).length;
    PP_BIGTEST.sample(t);
    for (const f of t.frames) if (f.ph === 3) { delete f.job; delete f.ji; }      // not sampled: never searched
    const r = { rest, ph2: t.frames.filter(f => f.ph === 2).length, ph3: t.frames.filter(f => f.ph === 3).length };
    t.state = 'running'; await PP_BIGTEST.put(t);
    const rp = await PP_BIGTEST.report(t);
    r.all = rp.all; r.frames = rp.frames; r.quick = rp.quick; r.head = PP_BIGTEST.headline(rp);
    await PP_BIGTEST.drop('btquick');
    return r;
  });
  console.log(JSON.stringify(qk));
  ok(qk.ph2 === Math.ceil(qk.rest / 5) && qk.ph2 + qk.ph3 === qk.rest && qk.quick && qk.frames === 150 && qk.all === 150 && /Estimated for the whole folder/.test(qk.head), 'Pick 1: a Quick check searches 1 in 5 of the other frames, picked at random');
  // 5 and 6: Test goes first, and the notice when a test is done
  const fn = await page.evaluate(async () => {
    await PP_BIGTEST.setFirst('btcheck', true); const on = await PP_BIGTEST.isFirst('btcheck');
    const t = await PP_BIGTEST.get('btcheck'); t.state = 'running'; delete t.told; await PP_BIGTEST.put(t);
    const x = await PP_BIGTEST.finishCheck('btcheck'), again = await PP_BIGTEST.finishCheck('btcheck');
    return { on, done: !!x, head: x ? PP_BIGTEST.headline(x.r) : '', again: !!again, off: !(await PP_BIGTEST.isFirst('btcheck')), state: (await PP_BIGTEST.get('btcheck')).state };
  });
  ok(fn.on && fn.done && /Smart caught 2 of 3 pages/.test(fn.head) && !fn.again && fn.off && fn.state === 'done', 'Picks 5 and 6: Test goes first is kept, and a finished test is reported once (then Keep searching carries on)');
  const rjs = require('fs').readFileSync(path.join(__dirname, '..', '..', 'extension', 'runner.js'), 'utf8'), rhtml = require('fs').readFileSync(path.join(__dirname, '..', '..', 'extension', 'runner.html'), 'utf8');
  ok(/fcTestFirst/.test(rjs) && /btTold\(id\)/.test(rjs) && /btDone:/.test(rjs) && /pp-bigtest-core\.js/.test(rhtml), 'Picks 5 and 6: the search tab waits for a test that goes first and sends the done notice');
  // 4: a stopped test offers Carry on when its folder is remembered
  const cr = await page.evaluate(async () => {
    const t = JSON.parse(JSON.stringify(await PP_BIGTEST.get('btcheck'))); t.id = 'btstopped'; t.state = 'preparing'; t.frames.forEach((f, i) => { if (i > 100) delete f.job; });
    await PP_BIGTEST.put(t);
    await RS_DB.put('handles', 'bt:btstopped', { kind: 'directory', name: 'Red carpet' });
    BT.open = 'btstopped'; location.hash = 'bigtest?id=btstopped'; await new Promise(r => setTimeout(r, 1200));
    const o = { carry: !!document.querySelector('#btCarry'), txt: (document.querySelector('#btRun') || {}).textContent || '' };
    await PP_BIGTEST.drop('btstopped');
    return o;
  });
  ok(cr.carry && /stopped at photo/.test(cr.txt) && /remembered/.test(cr.txt), 'Pick 4: a stopped test carries on with one click (the folder is remembered)');
  // 7 and 3: the list ticks tests for one combined report
  const cb = await page.evaluate(async () => {
    const t = JSON.parse(JSON.stringify(await PP_BIGTEST.get('btcheck'))); t.id = 'btcheck2'; t.name = 'Premiere test B'; t.hide = false; await PP_BIGTEST.put(t);
    BT.open = ''; location.hash = 'bigtest'; await new Promise(r => setTimeout(r, 1500));
    const boxes = document.querySelectorAll('#btList input.btsel').length;
    BT.sel = new Set(['btcheck', 'btcheck2']); render(true); await new Promise(r => setTimeout(r, 900));
    const enabled = !document.querySelector('#btAll').disabled;
    location.hash = 'bigtest?all=btcheck,btcheck2'; await new Promise(r => setTimeout(r, 1500));
    const o = { boxes, enabled, rows: document.querySelectorAll('#btAllTab tbody tr').length, verdict: (document.querySelector('#btVerdict') || {}).textContent || '', tot: (document.querySelector('#btAllTab tr.tot') || {}).textContent || '' };
    await PP_BIGTEST.drop('btcheck2'); BT.sel = new Set();
    return o;
  });
  console.log(JSON.stringify(cb));
  ok(cb.boxes === 2 && cb.enabled && cb.rows === 3 && /Across 2 tests, Smart caught 4 of 6 pages/.test(cb.verdict) && /All both/.test(cb.tot), 'Pick 7: tick tests and get one combined report with totals');
  await page.screenshot({ path: path.join(__dirname, '..', '..', '..', 'bigtest-combined.png'), fullPage: true }).catch(() => {});
  // ---- 2026-12-04 speed picks (Ben: tests took longer than his work day)
  const sp = await page.evaluate(async () => {
    const o = {};
    // 4: finish times count only work hours
    const H = { from: 9, to: 18, wk: true };
    const mon5pm = new Date(2026, 11, 7, 17, 0).getTime();                 // a Monday
    const d1 = btFinish(3 * 3600000, H, mon5pm), d2 = btFinish(30 * 60000, H, mon5pm);
    const fri5pm = new Date(2026, 11, 11, 17, 0).getTime(), d3 = btFinish(2 * 3600000, H, fri5pm);
    o.work = [d1.getDay(), d1.getHours(), d2.getDay(), d2.getHours(), d2.getMinutes(), d3.getDay(), d3.getHours()];
    // 3: 1 in 10 needs half as many of the other frames as 1 in 5
    const t = await PP_BIGTEST.get('btcheck');
    const other = t.frames.filter(f => !f.bad && f.ph !== 1).length, smart = t.frames.filter(f => !f.bad && f.ph === 1).length;
    const fresh = { ...JSON.parse(JSON.stringify(t)), sampled: 0 };
    fresh.frames.forEach(f => { if (f.ph === 3) f.ph = 2; });
    o.n10 = PP_BIGTEST.needs(fresh, { mode: 'quick', rate: 10 }).length - smart; o.n5 = PP_BIGTEST.needs(fresh, { mode: 'quick', rate: 5 }).length - smart; o.other = other;
    const five = new Set(PP_BIGTEST.needs(fresh, { mode: 'quick', rate: 5 }).map(f => f.id));
    o.prefix = PP_BIGTEST.needs(fresh, { mode: 'quick', rate: 10 }).every(f => five.has(f.id));
    // 5 + 3: a new small test gets ready behind the plan; Start with 1 in 10 drops the extra photos and queues at once
    const all = window.__handles, hs = new Map([...all].filter(([k]) => /DSC_40[0-5]\d/.test(k)));
    const q = { id: 'btq10', name: 'Speed test', folder: 'x', created: new Date().toISOString(), state: 'reading', hide: false, mode: 'quick',
      frames: [...hs.keys()].map(rel => ({ id: rel, name: rel.split('/').pop(), folder: '' })), jobs: { 1: [], 2: [] } };
    await PP_BIGTEST.put(q);
    const before = window.__opened.length;
    await btRun(q, hs);
    const q1 = await PP_BIGTEST.get('btq10');
    o.heldBefore = { state: q1.state, opened: window.__opened.length - before, held: q1.held.length };
    Object.assign(q1, { mode: 'quick', rate: 10 }); await PP_BIGTEST.release(q1);
    const q2 = await PP_BIGTEST.get('btq10');
    const js = await Promise.all([...q2.jobs[1], ...q2.jobs[2]].map(id => RS_DB.get('jobs', id)));
    const n = js.reduce((a, j) => a + j.pics.length, 0), s1 = q2.frames.filter(f => !f.bad && f.ph === 1).length, oth = q2.frames.filter(f => !f.bad && f.ph !== 1).length;
    o.started = { state: q2.state, opened: window.__opened.length - before, jobs: js.length, n, want: s1 + Math.ceil(oth / 10), ph3NoJob: q2.frames.filter(f => f.ph === 3).every(f => !f.job), ji: js.every(j => j.pics.every((p, i) => p.i === i)) };
    await PP_BIGTEST.stopJobs(q2).catch(() => {}); await PP_BIGTEST.drop('btq10');
    // 6: test searches run at the quick pace, normal after a robot check today
    await chrome.storage.local.set({ fcRobotAt: {} });
    o.pace = js[0] && js[0].speed;
    // 1: sets by moment are the default and give fewer sets than strict
    const r = await PP_BIGTEST.report(t);
    const ws = PP_BIGTEST.whatIf(t, r, 1, 'strict'), wm = PP_BIGTEST.whatIf(t, r, 1, 'moment'), wl = PP_BIGTEST.whatIf(t, r, 1, 'loose');
    o.sets = [ws.sets, wm.sets, wl.sets]; o.setMode = t.sort.setMode; o.searches = [ws.searches, wm.searches, wl.searches];
    // 7: the Smart side's answer comes first
    const half = { ...r, finished: false, ph1: 10, n1: 10, ph2: 100, n2: 40 };
    o.head = PP_BIGTEST.headline(half);
    // 4: an overnight pause shows on the running card
    const pr = await PP_BIGTEST.progress(t);
    o.gapType = pr.gap === null || typeof pr.gap === 'object';
    return o;
  });
  console.log(JSON.stringify(sp));
  ok(JSON.stringify(sp.work) === JSON.stringify([2, 11, 1, 17, 30, 1, 10]), 'Speed pick 4: finish times count only work hours (Mon 5 PM + 3 h = Tue 11 AM; Fri 5 PM + 2 h = Mon 10 AM)');
  ok(sp.n10 === Math.ceil(sp.other / 10) && sp.n5 === Math.ceil(sp.other / 5) && sp.prefix, 'Speed pick 3: 1 in 10 needs half the other frames, and they are the first half of the 1 in 5');
  ok(sp.heldBefore.state === 'sorted' && sp.heldBefore.opened === 0 && sp.heldBefore.held > 0, 'Speed pick 5: a new test gets its photos ready behind the plan without searching (' + JSON.stringify(sp.heldBefore) + ')');
  ok(sp.started.state === 'running' && sp.started.opened === sp.started.jobs && sp.started.n === sp.started.want && sp.started.ph3NoJob && sp.started.ji, 'Speed picks 3 and 5: Start with 1 in 10 drops the extra photos and queues every search at once (' + JSON.stringify(sp.started) + ')');
  ok(sp.pace === 'quick', 'Speed pick 6: test searches run at the quick pace');
  ok(sp.setMode === 'moment' && sp.sets[0] >= sp.sets[1] && sp.sets[1] >= sp.sets[2] && sp.searches[0] >= sp.searches[2], 'Speed pick 1: look-alike sets by moment are the default; strict gives more sets, loose fewer (' + JSON.stringify(sp.sets) + ')');
  ok(/^Smart side done/.test(sp.head) && /full verdict comes/.test(sp.head), 'Speed pick 7: Smart\'s answer comes before the other side is done');
  ok(sp.gapType, 'Speed pick 4: progress reports the latest long pause');
  await page.evaluate(() => { BT.open = 'btcheck'; location.hash = 'bigtest?id=btcheck'; }); await page.waitForTimeout(1500);
  await page.evaluate(() => { BT.whatSets.btcheck = 'loose'; BT.what.btcheck = 1; render(true); }); await page.waitForTimeout(900);
  ok(/Loose sets/.test(await page.textContent('#btWhatV').catch(() => '')) && await page.isVisible('#btWhat [data-act="btwsets"][data-v="moment"]'), 'Speed pick 1: the what-if replays strict, by moment or loose sets');
  const us = await page.evaluate(async () => { await ACTS.btuse('1:loose'); const k = await FC.keep(); await ACTS.btuse('1:moment'); return k.bigSets; });
  ok(us === 'loose', 'Speed pick 1: "Use these settings" changes how real big shoots are grouped');
  const wt = await page.evaluate(async () => {
    BT.whatTune.btcheck = false; render(true); await new Promise(r => setTimeout(r, 700));
    const off = (document.getElementById('btWhatV') || {}).textContent || '';
    BT.whatTune.btcheck = true; render(true); await new Promise(r => setTimeout(r, 700));
    const on = (document.getElementById('btWhatV') || {}).textContent || '';
    const t = await PP_BIGTEST.get('btcheck'), r = await PP_BIGTEST.report(t);
    return { off, on, btn: !!document.querySelector('#btWhat [data-act="btwtune"]'), a: PP_BIGTEST.whatIf(t, r, 1, 'loose', false).searches, b: PP_BIGTEST.whatIf(t, r, 1, 'loose', true).searches };
  });
  console.log(JSON.stringify(wt));
  ok(wt.btn && /safety rules/.test(wt.on) && !/safety rules/.test(wt.off) && wt.b >= wt.a, 'The what-if replays a finished test with the safety rules on or off');
  await page.evaluate(() => { BT.whatSets = {}; BT.what = {}; BT.whatTune = {}; render(true); }); await page.waitForTimeout(600);
  // Live updates (Ben: "I had to refresh the page to see what it has searched")
  const lv = await page.evaluate(async () => {
    const t = await PP_BIGTEST.get('btcheck'); t.state = 'running'; t.started = t.started || t.created; delete t.told; delete t.done; await PP_BIGTEST.put(t);
    const j = await RS_DB.get('jobs', t.jobs[2][0]), keep = JSON.parse(JSON.stringify(j.pics));
    j.pics.slice(0, 5).forEach(p => Object.values(p.runs || {}).forEach(r => { r.state = 'wait'; })); j.finished = 0; await RS_DB.put('jobs', j.id, j);
    BT.open = 'btcheck'; location.hash = 'bigtest?id=btcheck'; await new Promise(r => setTimeout(r, 1500)); render(true); await new Promise(r => setTimeout(r, 1000));
    const before = (document.querySelector('#btRun b') || {}).textContent || '';
    j.pics = keep; j.pics.slice(0, 5).forEach(p => Object.values(p.runs || {}).forEach(r => { r.state = 'wait'; })); j.pics.slice(0, 2).forEach(p => Object.values(p.runs || {}).forEach(r => { r.state = 'done'; })); await RS_DB.put('jobs', j.id, j);
    await new Promise(r => setTimeout(r, 16000));
    const after = (document.querySelector('#btRun b') || {}).textContent || '';
    j.pics = keep; await RS_DB.put('jobs', j.id, j);
    return { before, after };
  });
  console.log(JSON.stringify(lv));
  const bt2 = await page.evaluate(async () => {
    Object.assign(BT, { busy: 'Step 2 of 2: getting each photo ready to search', busyId: 'btcheck', why: 'Slower.', n: 100, of: 150, t0: 0 });
    render(true); await new Promise(r => setTimeout(r, 1200));
    const o = { top: !!document.querySelector('#btRun[data-busy="btcheck"]'), run: !!document.querySelector('#btRunS'), rep: !!document.querySelector('#btReport') };
    Object.assign(BT, { busy: '', busyId: '' }); render(true); await new Promise(r => setTimeout(r, 800));
    return o;
  });
  ok(bt2.top && bt2.run && bt2.rep, 'Started while photos still get ready: the page shows the getting-ready line, the searching card and the report (' + JSON.stringify(bt2) + ')');
  ok(/Searching: 145 of 150/.test(lv.before) && /Searching: 147 of 150/.test(lv.after), 'The running test page updates by itself as searches finish (no refresh needed)');
  // ---- 2026-12-04 one shoot per test, and why Smart searches these (Ben picked both)
  const sh = await page.evaluate(async () => {
    const o = {};
    const T0 = new Date(2026, 10, 14, 14, 0).getTime();
    const fr = (id, folder, at) => ({ id, folder, info: at ? { at } : {} });
    const S = PP_BIGTEST.shootsOf([fr('A/1.jpg', 'A/', T0), fr('A/2.jpg', 'A/', T0 + 60000), fr('A/Selects/3.jpg', 'A/Selects/', T0 + 120000), fr('A/4.jpg', 'A/', T0 + 3 * 3600000), fr('B/5.jpg', 'B/', 0), fr('B/6.jpg', 'B/', 0)]);
    o.split = S.map(s => s.n);
    // why: every Smart photo counted once
    const t = await PP_BIGTEST.get('btcheck'), w = PP_BIGTEST.whyCounts(t);
    o.why = w; o.sum = w.lead + w.lead2 + w.small + w.other + Object.values(w.likely).reduce((a, b) => a + b, 0);
    o.smart = t.frames.filter(f => !f.bad && f.ph === 1).length;
    // the shoot picker on a real run: 100 photos one afternoon, 50 photos 5 hours later
    const q = JSON.parse(JSON.stringify(t)); q.id = 'btshoot'; q.auto = 0; q.state = 'reading'; q.sorted = 0; delete q.sort; delete q.shootsDone; q.jobs = { 1: [], 2: [] }; delete q.held; delete q.started; delete q.sampled; delete q.told; delete q.told1; delete q.done;
    q.frames.forEach((f, i) => { ['job', 'ji', 'ph', 'tb', 'bigSet', 'lead', 'lead2', 'why', 'setN'].forEach(k => delete f[k]); f.read = 1; f.info = { ...(f.info || {}), at: i < 100 ? T0 + i * 5000 : T0 + 5 * 3600000 + i * 5000 }; });
    await PP_BIGTEST.put(q); BT.open = 'btshoot'; location.hash = 'bigtest?id=btshoot';
    await btRun(q, window.__handles);
    const q1 = await PP_BIGTEST.get('btshoot');
    render(true); await new Promise(r => setTimeout(r, 1200));
    o.picker = { state: q1.state, shoots: (q1.shoots || []).map(s => s.n), rows: document.querySelectorAll('#btShoots .btshoot').length, ticked: [...document.querySelectorAll('#btShoots .btshootck')].map(x => x.checked), tb: (q1.shoots || []).every(s => s.tb && s.tb.some(Boolean)) };
    BT.hmap.btshoot = window.__handles;
    await ACTS.btshoots('pick');
    for (let i = 0; i < 60 && (BT.busy || BT.pumping); i++) await new Promise(r => setTimeout(r, 250));
    const q2 = await PP_BIGTEST.get('btshoot');
    render(true); await new Promise(r => setTimeout(r, 1200));
    o.after = { state: q2.state, n: q2.frames.length, of: q2.shootsAll, picked: q2.shootsPicked, plan: !!document.querySelector('#btPlan #btWhy'), tile: /1 of 2 shoots/.test((document.querySelector('#btPlan') || {}).textContent || '') };
    await ACTS.btdel('btshoot');                                   // stops its getting-ready run too
    for (let i = 0; i < 240 && (BT.busy || BT.pumping); i++) await new Promise(r => setTimeout(r, 250));
    o.gone = !(await PP_BIGTEST.get('btshoot')); delete BT.go.btshoot;
    BT.open = 'btcheck'; location.hash = 'bigtest?id=btcheck'; await new Promise(r => setTimeout(r, 1500));
    o.report = !!document.querySelector('#btReport #btWhy') && /Why Smart searches these/.test(document.querySelector('#btWhy').textContent);
    return o;
  });
  console.log(JSON.stringify(sh));
  ok(JSON.stringify(sh.split) === JSON.stringify([3, 1, 2]), 'One shoot per test: a folder splits by camera time (2+ hours apart) and subfolder; a Selects subfolder stays with its shoot');
  ok(sh.sum === sh.smart && sh.why.lead > 0, 'Why Smart searches these: every Smart photo counts once, under its first reason');
  ok(sh.picker.state === 'shoots' && JSON.stringify(sh.picker.shoots) === '[100,50]' && sh.picker.rows === 2 && sh.picker.ticked[0] && !sh.picker.ticked[1] && sh.picker.tb, 'One shoot per test: after reading, a folder with 2 shoots asks which to test, big ones ticked, with small pictures (' + JSON.stringify(sh.picker) + ')');
  ok(sh.after.state === 'sorted' && sh.after.n === 100 && sh.after.of === 2 && sh.after.picked === 1 && sh.after.plan && sh.after.tile, 'One shoot per test: the ticked shoot alone is sorted and planned (' + JSON.stringify(sh.after) + ')');
  ok(sh.report, 'Why Smart searches these shows on the report');
  ok(sh.gone, 'Deleting a test while its photos get ready keeps it deleted');
  // ---- Savings across the whole library (Ben, 2026-12-04: "we have millions of images")
  const lib = await page.evaluate(async () => {
    const hs = [...window.__handles.entries()].filter(([k]) => !k.startsWith('Selects/'));
    const mkFile = (name, h) => ({ kind: 'file', name, getFile: async () => { const f = await h.getFile(); return new File([f], name, { type: 'image/jpeg' }); } });
    const mkDir = (name, kids) => ({ kind: 'directory', name, async *entries() { for (const [k, v] of Object.entries(kids)) yield [k, v]; }, async getDirectoryHandle(n) { const d = kids[n]; if (!d || d.kind !== 'directory') throw new Error('not found'); return d; } });
    const files = (from, n, pre) => Object.fromEntries(hs.slice(from, from + n).map(([k, h], i) => [pre + String(1000 + i) + '.jpg', mkFile(pre + String(1000 + i) + '.jpg', h)]));
    const root = mkDir('Library', {
      'Client A': mkDir('Client A', { 'Registered Image Folders': mkDir('Registered Image Folders', { '2026': mkDir('2026', { 'Sep 6 Final': mkDir('Sep 6 Final', { ...files(0, 120, 'DSC_'), Selects: mkDir('Selects', files(120, 5, 'SEL_')) }), 'Sep 7': mkDir('Sep 7', files(0, 30, 'IMG_')) }) }), Exports: mkDir('Exports', files(0, 10, 'EXP_')) }),
      'Client B': mkDir('Client B', { 'Gala': mkDir('Gala', files(20, 110, 'DSC_')), 'notes.txt': { kind: 'file', name: 'notes.txt' } }),
    });
    await FC.meta.set('bigSave', { created: new Date().toISOString(), seed: 'x1', root: 'Library', state: 'counting', onlyReg: true, walk: { todo: [''], shoots: {}, files: 0, dirs: 0, skipped: 0 } });
    await bsRun(root);
    const s = await FC.meta.get('bigSave'), R = await bsResult(s);
    location.hash = 'bigtest?lib=1'; await new Promise(r => setTimeout(r, 1500));
    const o = { state: s.state, shoots: s.walk.shoots, files: s.walk.files, other: R.other, noReg: R.noReg, k: R.k, B: R.B, P: R.P, mean: R.mean, saved: R.saved, verdict: (document.querySelector('#bsVerdict') || {}).textContent || '', rows: document.querySelectorAll('#btReport .bttab tbody tr').length };
    location.hash = 'bigtest'; await new Promise(r => setTimeout(r, 1200));
    o.card = /Open the report/.test((document.querySelector('#bsCard') || {}).textContent || '');
    await FC.meta.set('bigSave', null);
    return o;
  });
  console.log(JSON.stringify(lib));
  ok(lib.state === 'done' && lib.files === 275 && lib.P === 265 && lib.other === 10 && JSON.stringify(lib.noReg) === '["Client B"]' && lib.B === 235 && lib.shoots['Client A/Registered Image Folders/2026/Sep 6 Final/'] === 125, 'Library savings: photos counted by file name; only Registered folders, except a client with none; a Selects folder with its shoot (' + JSON.stringify(lib.shoots) + ')');
  ok(lib.k === 2 && lib.mean > 0.3 && lib.saved > 50 && lib.rows === 2, 'Library savings: big shoots are sampled and sorted the Smart way, without searching');
  ok(/would skip about \d+% of the photos in big shoots/.test(lib.verdict) && lib.card, 'Library savings: the report gives the share, the range and the searches saved, and the card opens it');
  // 2026-12-04 Ben: moving between pages was very slow during step 1 (every progress tick redrew the open page)
  const pt = await page.evaluate(async () => {
    const t = JSON.parse(JSON.stringify(await PP_BIGTEST.get('btcheck'))); t.id = 'btbusy'; t.state = 'reading'; t.sorted = 0; await PP_BIGTEST.put(t);
    Object.assign(BT, { busy: 'Step 1 of 2: reading each photo\'s small preview', busyId: 'btbusy', why: 'Quick.', n: 10, of: 3000, t0: 0, open: 'btbusy' });
    location.hash = 'bigtest?id=btbusy'; await new Promise(r => setTimeout(r, 1200));
    let n = 0; const real = window.render; window.render = (...a) => { n++; return real(...a); };
    BT.n = 795; btPaint(); const onPage = n, txt = document.getElementById('btBusyTxt').textContent, bar = document.getElementById('btBusyBar').style.width;
    window.render = real; BT.open = ''; location.hash = 'home'; await new Promise(r => setTimeout(r, 1200));
    n = 0; window.render = (...a) => { n++; return real(...a); };
    for (let i = 0; i < 5; i++) btPaint();
    const away = n; window.render = real;
    Object.assign(BT, { busy: '', busyId: '' }); await PP_BIGTEST.drop('btbusy');
    return { onPage, txt, bar, away };
  });
  console.log(JSON.stringify(pt));
  ok(pt.onPage === 0 && /795 of 3,000/.test(pt.txt) && pt.bar === '27%', 'Step 1 progress changes only the card on the test page (no full redraw)');
  ok(pt.away === 0, 'While a test reads its folder, other pages are not redrawn by its progress');
  // Ben: "All tests" did nothing while step 1 ran
  await page.evaluate(async () => {
    const t = JSON.parse(JSON.stringify(await PP_BIGTEST.get('btcheck'))); t.id = 'btbusy2'; t.state = 'reading'; t.sorted = 0; await PP_BIGTEST.put(t);
    Object.assign(BT, { busy: 'Step 1 of 2: reading each photo\'s small preview', busyId: 'btbusy2', why: 'Quick.', n: 10, of: 3000, t0: 0 });
    window.__tick = setInterval(() => { BT.n++; btPaint(); }, 100);
    BT.open = 'btbusy2'; location.hash = 'bigtest?id=btbusy2';
  });
  await page.waitForTimeout(1200);
  await page.click('.btback [data-act="btlist"]'); await page.waitForTimeout(1200);
  const back = await page.evaluate(() => ({ hash: location.hash, start: !!document.querySelector('#btStart'), row: (document.querySelector('#btList [data-v="btbusy2"]') || {}).textContent || '' }));
  await page.click('#btList a[data-v="btbusy2"]'); await page.waitForTimeout(1200);
  const again = await page.evaluate(() => !!document.getElementById('btBusyTxt'));
  await page.evaluate(async () => { clearInterval(window.__tick); Object.assign(BT, { busy: '', busyId: '', open: '' }); await PP_BIGTEST.drop('btbusy2'); location.hash = 'bigtest'; });
  await page.waitForTimeout(800);
  console.log(JSON.stringify(back));
  ok(back.hash === '#bigtest' && back.start && /reading each photo/.test(back.row) && again, '"All tests" goes back to the list while step 1 runs, and the test opens again');
  // Safety rules after Test A (2026-12-10): sets of 2 or 3, curated shoots, frames under 90% like their lead
  const tune = await page.evaluate(async () => {
    const f = (id, look) => ({ id, name: id, look });
    const L = '0000000000000000';
    const s2 = { ps: [f('a', L), f('b', 'ffff000000000000')], lead: null }; s2.lead = s2.ps[0];
    const big = { ps: [f('c', L), f('d', '0000000000000001'), f('e', '000000000000003f'), f('g', '000000000000007f'), f('h', '0000000000000003')], lead: null }; big.lead = big.ps[0];
    const singles = Array.from({ length: 20 }, (_, i) => ({ ps: [f('s' + i, L)], lead: null }));
    const m1 = FC.keepOnOf([s2, big, ...singles.slice(0, 2)], 40);
    const m2 = FC.keepOnOf([s2, ...singles], 22);
    const p = { id: 'x', bigSet: 'y', keepOn: 'small' };
    return { m1: [...m1], m2: [...m2], restOn: FC.resting(p, null, {}), restOff: FC.resting(p, null, { bigTune: false }) };
  });
  console.log(JSON.stringify(tune));
  ok(JSON.stringify(tune.m1) === JSON.stringify([['b', 'small'], ['g', 'unlike']]), 'Safety rules: a 2-frame set searches both, a frame under 90% like its lead is searched (6 bits off still rests)');
  ok(tune.m2.length === 1 && tune.m2[0][1] === 'curated', 'Safety rules: a shoot where nearly every photo is different searches everything');
  ok(!tune.restOn && tune.restOff, 'Safety rules can be turned off (Big shoot settings)');
  // the list and the Tools card
  await page.goto(url('app.html#tools')); await page.waitForTimeout(1200);
  ok(await page.isVisible('#btTool a[href="#bigtest"]'), 'Tools shows a Big shoots test card');
  await page.evaluate(() => { BT.open = ''; location.hash = 'bigtest'; }); await page.waitForTimeout(1200);
  ok((await page.$$('#btList .btrow')).length === 1, 'The test page lists the test');
  await page.click('[data-act="btopen"]'); await page.waitForTimeout(1200);
  await page.click('[data-act="btdel"]'); await page.waitForTimeout(1000);
  ok(!(await PP_LIST(page)), 'Delete this test removes it');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
async function PP_LIST(page) { return page.evaluate(async () => (await PP_BIGTEST.list()).length); }
