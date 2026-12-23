// Stability (2026-12-23, Ben: "find stability fixes"): things that stopped by themselves, waited
// forever or lost a change without a word.
//  1. The browser drops an open database: the next read opens it again. A full disk ends a save with an error.
//  2. A step of Keep searching that never gets an answer: the tab starts itself again. A dead timer too.
//  3. A big search in which nothing moves: its page is opened again, then it is let go, and the next one can start.
//  4. A tab being dragged: opening a search tab waits for it. When no tab opens, no photo is left "being searched".
//  5. List changes (Hide, Remove, Stolen before) while the Documents folder can't be written are kept.
//  6. An empty or unreadable list file never empties the list.
//  7. The backup only says "saved" when it was, and never replaces a much fuller one without keeping it.
//  8. Changes made in the same moment (the line of big searches, the evidence log) are all kept.
//  9. The daily batch still starts when the browser opens after its time.
// 10. One link that breaks does not stop the other checks. Bing turning the daily test photo down is not "found nothing".
process.env.NP = 60; process.env.NC = 40;
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
// Runs something in a page and says what came out, or 'HANGS' when nothing comes for 6 seconds.
const go = (page, fn, arg) => Promise.race([page.evaluate(fn, arg).catch(e => 'ERROR ' + String(e.message || e).slice(0, 200)), new Promise(r => setTimeout(() => r('HANGS'), 25000))]);
(async () => {
  const { ctx, sw, url } = await start();
  await ctx.addInitScript(() => {
    globalThis.DBS = []; const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...a) { const r = open.apply(this, a); r.addEventListener('success', () => DBS.push(r.result)); return r; };
    globalThis.late = (p, ms = 6000) => Promise.race([Promise.resolve(p).catch(e => 'ERROR ' + ((e && (e.name + ': ' + e.message)) || e)), new Promise(r => setTimeout(() => r('HANGS'), ms))]);
    if (/runner\.html/.test(location.pathname)) window.close = () => {};
  });
  const page = await ctx.newPage();
  await page.goto(url('app.html#help')); await page.waitForTimeout(1200);
  await seed(page);

  // ---- 1. databases
  const a = await go(page, async () => {
    const out = {}; await FC.meta.set('x', 1); await FC.kept.get('none');
    const drop = () => { for (const d of DBS.splice(0)) d.close(); };
    drop(); out.rs = await late(RS_DB.keys('handles')); drop(); out.fc = await late(FC.meta.get('x')); drop(); out.many = await late(FC.DB.getMany('photos', ['none']));
    drop(); out.pics = await late(FC.kept.put('k', { size: 1 }).then(() => FC.kept.get('k')));
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...a) { const r = put.apply(this, a), t = this.transaction; r.addEventListener('success', () => t.abort()); return r; };
    out.full = await late(RS_DB.put('seen', 'k', 1)); out.full2 = await late(PP_DB.put({ id: 'k' }));
    IDBObjectStore.prototype.put = put; return out;
  });
  ok(Array.isArray(a.rs) && a.fc === 1 && Array.isArray(a.many) && a.pics && a.pics.size === 1, '1. A dropped database is opened again (' + JSON.stringify(a) + ')');
  ok(/ERROR/.test(a.full) && /ERROR/.test(a.full2), '1. A save on a full disk ends with an error instead of waiting forever');

  await page.reload(); await page.waitForTimeout(1200);

  // ---- 5 and 6. the list files
  const L = await go(page, async () => {
    const docs = await RS_DB.get('handles', 'docs'), out = {}, state = RS_DOCS.state, write = RS_DOCS.writeText;
    const file = async n => (await (await docs.getFileHandle(n)).getFile()).text();
    const fill = async (n, t) => { const w = await (await docs.getFileHandle(n, { create: true })).createWritable(); await w.write(t); await w.close(); };
    const fresh = () => { RS_LISTS.hidden = []; RS_LISTS.allowed = []; RS_LISTS._seen = {}; RS_REJECT.items = []; RS_STOLEN.items = []; RS_STOLEN._t = null; };
    await chrome.storage.local.set({ rsHidden: ['one.com', 'two.com'] });
    await fill('hidden-sites.txt', 'one.com\ntwo.com\n'); await fill('stolen-links.txt', 'https://a.com/1\nhttps://a.com/2\n'); await fill('rejected-links.txt', 'https://r.com/1 | p\n');
    await RS_LISTS.load(); await RS_STOLEN.load();
    // the folder is not allowed for a while
    RS_DOCS.state = async () => 'prompt';
    await RS_LISTS.load(); await RS_LISTS.add('hidden', 'three.com'); await RS_LISTS.remove('hidden', 'one.com'); await RS_LISTS.add('allowed', 'mine.com');
    await RS_REJECT.add('https://r.com/2', 'p', ''); await RS_STOLEN.load(); RS_STOLEN.items = RS_STOLEN.items.filter(x => !/1$/.test(x)); await RS_STOLEN.save();
    await fill('hidden-sites.txt', 'one.com\ntwo.com\nnotepad.com\n');                // and a line added by hand meanwhile
    RS_DOCS.state = state; fresh(); await RS_LISTS.load(); await RS_STOLEN.load();
    out.hidden = RS_LISTS.hidden.slice().sort().join(); out.allowed = RS_LISTS.allowed.join(); out.rej = RS_REJECT.items.map(r => r.url).join(); out.stolen = RS_STOLEN.items.join();
    out.fileH = /three\.com/.test(await file('hidden-sites.txt')) && !/^one\.com/m.test(await file('hidden-sites.txt')); out.fileR = /r\.com\/2/.test(await file('rejected-links.txt'));
    // the folder is allowed, but a write does not get through
    RS_DOCS.writeText = async () => false; await RS_LISTS.add('hidden', 'four.com'); RS_DOCS.writeText = write;
    fresh(); await RS_LISTS.load(); out.four = RS_LISTS.hidden.includes('four.com');
    out.owed = Object.keys(await chrome.storage.local.get(null)).filter(k => k.startsWith('rsOwe')).join();
    // 6. a file that can't be read just now, with an empty browser (after a reinstall)
    const get = FileSystemFileHandle.prototype.getFile, before = await file('hidden-sites.txt');
    await chrome.storage.local.set({ rsHidden: [] });
    FileSystemFileHandle.prototype.getFile = async function () { throw new DOMException('locked', 'NotReadableError'); };
    fresh(); await RS_LISTS.load(); FileSystemFileHandle.prototype.getFile = get;
    out.kept = (await file('hidden-sites.txt')) === before;
    fresh(); await RS_LISTS.load(); out.back = RS_LISTS.hidden.length;
    await fill('hidden-sites.txt', ''); fresh(); await RS_LISTS.load();
    out.empty = RS_LISTS.hidden.length; out.again = /two\.com/.test(await file('hidden-sites.txt'));
    return out;
  });
  ok(L.hidden === 'notepad.com,three.com,two.com' && L.allowed === 'mine.com' && L.rej === 'https://r.com/1,https://r.com/2' && L.stolen === 'https://a.com/2' && L.fileH && L.fileR, '5. Changes made while the folder was not allowed are kept, and so is a line added by hand (' + JSON.stringify(L) + ')');
  ok(L.four && !L.owed, '5. A change whose file was not written comes through the next time, and nothing stays owed');
  ok(L.kept && L.back === 4, '6. A list file that can\'t be read for a moment is not written over');
  ok(L.empty === 4 && L.again, '6. An empty list file does not empty the list, and is written again');
  const p2 = await ctx.newPage(); await p2.goto(url('app.html#help')); await p2.waitForTimeout(1200);
  await p2.evaluate(() => RS_LISTS.load()); await page.evaluate(() => RS_LISTS.load());
  await Promise.all([page.evaluate(() => RS_LISTS.add('hidden', 'left.com')), p2.evaluate(() => RS_LISTS.add('hidden', 'right.com'))]);
  const both = await page.evaluate(async () => { await RS_LISTS.load(); return ['left.com', 'right.com', 'two.com'].every(x => RS_LISTS.hidden.includes(x)); });
  ok(both, '5. Two pages that hide a site in the same moment both keep their change');
  await p2.close();

  // ---- 7. backups
  const b = await go(page, async () => {
    const docs = await RS_DB.get('handles', 'docs'), out = {}, write = RS_DOCS.writeText;
    await chrome.storage.local.remove('ppBackupAt');
    RS_DOCS.writeText = async () => false; await FC.writeSettings(); RS_DOCS.writeText = write;
    out.at = (await chrome.storage.local.get('ppBackupAt')).ppBackupAt || '';
    await FC.writeSettings(); out.at2 = !!(await chrome.storage.local.get('ppBackupAt')).ppBackupAt;
    await chrome.storage.local.remove('ppWrote:found-copies.txt');
    await RS_DOCS.writeText('found-copies.txt', '# note\n' + Array.from({ length: 2000 }, (_, i) => 'new\tup\tC\tp\thttps://x.com/' + i).join('\n') + '\n');
    await FC.writeCopies(); await FC.writeCopies();
    const lines = {}; for await (const [n, h] of docs.entries()) if (/^found-copies/.test(n)) lines[n] = (await (await h.getFile()).text()).split('\n').filter(l => l && l[0] !== '#').length;
    out.files = lines; return out;
  });
  ok(b.at === '' && b.at2, '7. "Backup saved" is only noted when the file was written');
  ok(Object.values(b.files || {}).sort((x, y) => x - y).join() === '40,2000' && Object.keys(b.files).some(n => /before \d{4}-\d\d-\d\d\.txt$/.test(n)), '7. A much fuller backup is kept beside the new one (' + JSON.stringify(b.files) + ')');

  // ---- 8. at the same moment
  const q = await go(page, async () => {
    const send = chrome.runtime.sendMessage; chrome.runtime.sendMessage = async () => ({});
    await chrome.storage.local.set({ fcPause: Date.now(), fcBgJobs: [] });
    await Promise.all(Array.from({ length: 12 }, (_, i) => RS_JOB.queue('rsq' + i)));
    const n = (await chrome.storage.local.get('fcBgJobs')).fcBgJobs.length; await chrome.storage.local.set({ fcBgJobs: [] }); chrome.runtime.sendMessage = send; return n;
  });
  ok(q === 12, '8. Big searches added in the same moment all stay in line (' + q + ' of 12)');
  const lg = await sw.evaluate(async () => { await chrome.storage.local.set({ log: [] }); await Promise.all(Array.from({ length: 12 }, (_, i) => addLog({ id: 'c' + i }))); return (await chrome.storage.local.get('log')).log.length; });
  ok(lg === 12, '8. Captures saved in the same moment all get their line in the evidence log (' + lg + ' of 12)');

  // ---- 9. the daily batch
  const f = await sw.evaluate(async () => {
    if (typeof fiftyLate === 'undefined') return 'no catch-up';
    const RD = Date, at = (day, h) => { const d = new RD(); d.setHours(h, 0, 0, 0); while (d.getDay() !== day) d.setDate(d.getDate() - 1); const off = d - RD.now(); globalThis.Date = class extends RD { constructor(...x) { if (x.length) super(...x); else super(RD.now() + off); } static now() { return RD.now() + off; } }; };
    const S = chrome.storage.local, was = (await S.get('fcKeep')).fcKeep, out = [];
    const ask = async (day, h, keep) => { await S.set({ fcKeep: { fiftyAuto: true, fiftyTime: '09:00', ...keep } }); await new Promise(r => setTimeout(r, 300)); await chrome.alarms.clear('fcFifty'); at(day, h); const r = await fiftyLate(); globalThis.Date = RD; out.push(r); };
    await ask(3, 8); await ask(3, 11); await S.remove('fcFiftyWant'); await ask(3, 12); await S.remove(['fcFiftyWant', 'fcFiftyDay']);
    await ask(6, 11); await ask(3, 19); await ask(3, 11, { fiftyAuto: false });
    if (was) await S.set({ fcKeep: was }); else await S.remove('fcKeep'); await S.remove(['fcFiftyWant', 'fcFiftyDay']); return out.join();
  });
  ok(f === 'false,true,false,false,false,false', '9. Missed daily batch starts once when the browser opens later that work day (' + f + ')');

  // ---- 2, 3 and 4. the Keep searching tab
  const run = await ctx.newPage(); await run.goto(url('runner.html')); await run.waitForTimeout(1500);
  const t = await go(run, async () => {
    const out = {}, create = chrome.tabs.create, t0 = Date.now(), jpg = await (async () => { const c = new OffscreenCanvas(300, 200); c.getContext('2d').fillRect(9, 9, 99, 99); return c.convertToBlob({ type: 'image/jpeg' }); })();
    S.ticking = true;
    chrome.tabs.create = async o => { if (Date.now() - t0 < 4000) throw new Error('Tabs cannot be edited right now (user may be dragging a tab).'); return { id: 7, ...o }; };
    out.drag = await late(ppOpenSearchTab('about:blank', null), 20000); out.drag = out.drag && out.drag.id === 7 ? 'opened' : out.drag;
    chrome.tabs.create = async () => { throw new Error('No window'); };
    const f0 = window.fetch; window.fetch = async () => new Response(jpg, { headers: { 'content-type': 'image/jpeg' } });
    out.test = await late(selfTestStart(['bing'], ''), 15000); window.fetch = f0; chrome.tabs.create = create;
    out.jobs = S.jobs.length; out.day = ((await chrome.storage.local.get('ppSelfTest')).ppSelfTest || {}).day || ''; S.jobs = []; return out;
  });
  ok(t.drag === 'opened', '4. A tab being dragged is waited for (' + t.drag + ')');
  ok(t.jobs === 0 && t.test === false && !t.day, '4. No tab opened: nothing is left "being searched" and the daily check is still due (' + JSON.stringify(t) + ')');

  const g = await go(run, async () => {
    if (typeof bgStuck === 'undefined') return { none: 1 };
    const out = {}, pic = i => ({ i, name: 'p' + i, links: [], runs: { bing: { state: i ? 'wait' : 'done' } } });
    const job = { id: 'rs1stuck', created: new Date().toISOString(), engines: ['bing'], pics: [pic(0), pic(1), pic(2)], bg: true };
    await RS_DB.put('jobs', job.id, job); await chrome.storage.local.set({ fcBgJobs: [job.id] });
    const f = document.createElement('iframe'); f.src = 'help.html?stuck'; document.body.append(f);
    Object.assign(BG, { id: job.id, frame: f, since: Date.now(), text: '' });
    let loads = 0; f.addEventListener('load', () => { if (!/blank/.test(f.src)) loads++; });
    for (let i = 0; i <= BG_STILL; i++) await bgStuck(job); await new Promise(r => setTimeout(r, 1200)); out.again = loads; out.still = BG.id;
    job.pics[1].runs.bing.state = 'captcha'; let n = 0; for (let i = 0; i < BG_STILL * 2; i++) n += await bgStuck(job); out.captcha = n; job.pics[1].runs.bing.state = 'wait';
    for (let i = 0; i <= BG_STILL * 2 + 2 && BG.id; i++) await bgStuck(job);
    await new Promise(r => setTimeout(r, 300)); out.id = BG.id; out.line = (await chrome.storage.local.get('fcBgJobs')).fcBgJobs.length;
    const j = await RS_DB.get('jobs', job.id); out.fin = !!j.finished; out.runs = j.pics.map(p => p.runs.bing.state).join(); return out;
  });
  ok(g.again >= 1 && g.still === 'rs1stuck' && g.captcha === 0, '3. A big search that stands still gets its page opened again, one waiting at a robot check is left alone (' + JSON.stringify(g) + ')');
  ok(g.id === null && g.line === 0 && g.fin && g.runs === 'done,fail,fail', '3. When that does not help it is let go, with what it found');

  await run.evaluate(async () => { await chrome.storage.local.remove('fcPause'); await new Promise(r => setTimeout(r, 1500)); S.ticking = false; window.MARK = 1; FC.keep = () => new Promise(() => {}); FC.pauseCheck = FC.keep; tick(); });
  await run.waitForTimeout(500);
  const w = await go(run, async () => { if (typeof stuckCheck === 'undefined') return 'no watch'; for (let i = 0; i < 25; i++) await stuckCheck(30000); return S.ticking && window.MARK; });
  ok(w === 1 || w === true, '2. A step may take its time: 12 minutes is not stuck (' + w + ')');
  if (w === 1) await run.evaluate(async () => { for (let i = 0; i < 8; i++) await stuckCheck(30000); }).catch(() => {});
  await run.waitForTimeout(2500);
  const m = await go(run, async () => ({ mark: window.MARK || 0, said: (await PP_GUARD.diary(1)).filter(x => /no answer/.test(x.msg)).length }));
  ok(m.mark === 0 && m.said === 1, '2. After 15 minutes without an answer the tab starts again, and the diary says so (' + JSON.stringify(m) + ')');
  const idle = await go(run, async () => { if (typeof stuckCheck === 'undefined') return 0; while (S.ticking) await new Promise(r => setTimeout(r, 100)); let n = 0; const step0 = FC.pauseCheck; FC.pauseCheck = async () => { n++; return step0(); }; S.idleMs = 0; for (let i = 0; i < 6; i++) await stuckCheck(30000); await new Promise(r => setTimeout(r, 800)); return n; });
  ok(idle >= 1, '2. When the timer died, the next step is started anyway');
  await go(run, async () => { while (S.ticking) await new Promise(r => setTimeout(r, 100)); FC.pauseCheck = () => new Promise(() => {}); tick(); });
  await run.waitForTimeout(33000);
  ok(await run.evaluate(() => S.stepMs >= 25000 && S.stepMs < 100000), '2. The tab counts how long its own step takes, every 30 seconds');
  await run.close();

  // ---- 10. one broken link; the daily check
  await page.evaluate(async () => {
    const link = (i, x) => ({ url: 'https://s' + i + '.com/a', key: 's' + i + '.com/a', site: 's' + i + '.com', title: '', thumb: '', img: '', engines: ['bing'], pic: 0, pct: 0, sv: 99, ...x });
    await RS_DB.put('jobs', 'rs2links', { id: 'rs2links', created: new Date().toISOString(), finished: new Date().toISOString(), started: true, engines: ['bing'], speed: 'normal', kind: 'new', pics: [{ i: 0, name: 'p', hash: 'h', thumb: '', links: [link(1), link(2), link(3)], runs: { bing: { state: 'done' } }, ingested: true }] });
  });
  const res = await ctx.newPage(); await res.goto(url('revsearch.html?job=rs2links')); await res.waitForTimeout(2500);
  const k = await go(res, async () => {
    const p = job.pics[0], out = {}; await late(new Promise(r => { const f = () => (R.scoring ? setTimeout(f, 50) : r()); f(); }));
    for (const l of p.links) { delete l.sv; l.pct = null; }
    window.scoreLink = async l => { if (l.site === 's2.com') throw new Error('broken'); l.pct = 0; l.sv = SCORE_VERSION; };
    R.scoreQ.length = 0; R.scoreQ.push(...p.links); out.how = await late(scoreAll().then(() => 'done')); out.left = p.links.filter(l => l.sv !== SCORE_VERSION).length;
    const r = p.runs.bing = { state: 'go' }; job.selftest = true; p.ingested = false; window.maybeIngest = () => {};
    const tk = { p, engine: 'bing', tabId: 999999, start: Date.now(), done() {} }; R.tasks.set(999999, tk); onResults(tk, { refused: true, links: [], pageUrl: '' });
    out.state = r.state; return out;
  });
  ok(k.how === 'done' && k.left === 0, '10. One link that breaks does not stop the other checks (' + JSON.stringify(k) + ')');
  ok(k.state === 'fail', '10. Bing turning the daily test photo down is not counted as "found nothing"');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All good');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
