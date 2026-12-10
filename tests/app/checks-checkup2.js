// Second check-up (Ben's picks 1, 2, 3, 6, 8, 9, 10, 11, 12, 13).
const { start } = require('./h.js');
process.env.NP = 400; process.env.NC = 160;
const { seed } = require('./seed.js');
let fails = 0;
const SH = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1366, height: 768 } });
  // A pretend website for the capture queue (it shows a picture and some text).
  await ctx.route('https://pretend-copy.test/**', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Pretend copy</title><h1>A pretend article</h1><p>' + 'Words. '.repeat(400) + '</p>' }));
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.evaluate(async () => { const k = {}; for (const c of await FC.allCopies()) k[FC.baseOf(c.site)] = 'company'; await FC.meta.set('siteKinds', k); });

  // 3: evidence reports are no longer cut at 2000.
  const nRep = await page.evaluate(async () => {
    await chrome.storage.local.set({ fcReports: Array.from({ length: 2001 }, (_, i) => ({ id: 'PP-S-' + i, at: new Date(Date.now() - i * 60000).toISOString(), site: 'old' + i + '.com', url: 'https://old' + i + '.com/x', caseNo: '' })) });
    await FC.logReport({ id: 'PP-S-NEW', file: 'x.pdf', url: 'https://new.com/x', site: 'new.com', photo: 'p', client: 'c', caseNo: '' });
    return (await chrome.storage.local.get('fcReports')).fcReports.length;
  });
  ok(nRep === 2002, 'evidence reports keep every one, not the last 2000 (' + nRep + ')');
  await page.evaluate(() => chrome.storage.local.set({ fcReports: [] }));

  // 11: a Stolen copy found 2 years 10 months ago gets the 3-year tag, and Home warns.
  const oldId = await page.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.status === 'stolen' && !/^news/.test(x.site));
    c.firstSeen = new Date(Date.now() - (2 * 365 + 300) * 86400000).toISOString();
    await FC.DB.put('copies', c); FC.touch('copies'); return c.id;
  });
  await page.goto(url('app.html#home')); await page.waitForTimeout(2500);
  await SH(page, 'home');
  // 2026-12-10 (Ben): the 3-year limit line is off Home; the tag on each copy stays.
  ok(!(await page.$('#jobLimit')), 'the 3-year limit line is not on Home (taken off 2026-12-10)');
  await page.goto(url('app.html#found?lim=1')); await page.waitForTimeout(2200);
  const tag = await page.evaluate(id => { const r = document.querySelector(`.frow[data-v="${CSS.escape(id)}"] .lim3`); return r && { t: r.textContent, tip: r.title }; }, oldId);
  await SH(page, 'lim');
  ok(tag && /3-year limit: \d+ months left/.test(tag.t) && /counts from the day PageProof found this copy/.test(tag.tip), 'the copy shows the tag with the hover note: ' + (tag && tag.t));
  ok(await page.evaluate(() => state.fLim && document.querySelectorAll('.frow').length === 1), 'See them shows only the copies near the limit');
  ok(await page.evaluate(async id => { await clSet(id, { sent: new Date().toISOString() }); return !ppLimit(FCD.copies.find(c => c.id === id)); }, oldId), 'a claim sent to legal has no time limit tag');
  await page.evaluate(async id => clSet(id, { sent: '' }), oldId);

  // 2: quick filter numbers follow the search box.
  await page.evaluate(() => { state.fLim = false; state.fFilter = 'New'; state.fView = 'client'; });
  await page.goto(url('app.html#found')); await page.waitForTimeout(2000);
  const qf = () => page.evaluate(() => [...document.querySelectorAll('.qfrow .qf:not([data-v="spam"]):not([data-v="known"]) .num')].map(b => +b.textContent.replace(/,/g, '')));
  const before = await qf();
  await page.fill('#ppSearch', 'nothing-matches-this'); await page.keyboard.press('Enter'); await page.waitForTimeout(2000);
  const after = await qf();
  ok(before.some(n => n > 0) && after.every(n => n === 0), 'quick filter numbers follow the search (' + before.join(',') + ' -> ' + after.join(',') + ')');
  await page.evaluate(() => { state.fq = ''; render(true); }); await page.waitForTimeout(1500);

  // 1: the client heading's numbers match its rows, and weak Maybes are named apart.
  const heads = await page.evaluate(() => [...document.querySelectorAll('.chead')].slice(0, 6).map(h => ({ t: h.innerText, weak: !!h.querySelector('.gweak'), tab: h.getAttribute('tabindex'), role: h.getAttribute('role') })));
  ok(heads.length && heads.every(h => h.tab === '0' && h.role === 'button'), 'client headings can be reached with Tab');
  // 8: Enter on a heading folds it, and the focus stays on it.
  const h0 = page.locator('.chead[tabindex]').first();
  const ex0 = await h0.getAttribute('aria-expanded');
  await h0.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  const ex1 = await page.evaluate(() => { const a = document.activeElement; return a && a.matches('.chead') ? a.getAttribute('aria-expanded') : 'lost'; });
  ok(ex1 !== 'lost' && ex1 !== ex0, 'Enter folds a client heading and keeps the focus (' + ex0 + ' -> ' + ex1 + ')');

  // 10: Found dates from earlier years are not cut.
  const cut = await page.evaluate(() => [...document.querySelectorAll('.cc-found span')].filter(s => s.scrollWidth > s.clientWidth + 1 || s.parentElement.scrollWidth > s.parentElement.clientWidth + 1).length);
  ok(cut === 0, 'no Found date is cut off (' + cut + ')');

  // 6: Clients and photos fits a 1366-pixel screen.
  await page.goto(url('app.html#clients')); await page.waitForTimeout(2200);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(wide <= 0, 'Clients and photos has no sideways scroll at 1366 (' + wide + 'px)');

  // 8: a Settings switch sits outside the fold's heading, and the heading still opens.
  await page.goto(url('app.html#settings')); await page.waitForTimeout(1800);
  const sx = await page.evaluate(async () => { const d = document.querySelector('.sx-det.sx-hasctl'); if (!d) return null; const ctl = d.parentElement.querySelector(':scope > .sx-ctlout input, :scope > .sx-ctlout button, :scope > .sx-ctlout label'); d.open = false; await new Promise(r => setTimeout(r, 400)); const vis = ctl && ctl.getBoundingClientRect().height > 0; const g = d.querySelector('.sx-ghost').getBoundingClientRect(), c = ctl.closest('.sx-ctlout').getBoundingClientRect(); return { inSummary: !!d.querySelector('summary input, summary button'), out: !!ctl, vis, lined: Math.abs((g.top + g.height / 2) - (c.top + c.height / 2)) < 3 && Math.abs(g.right - c.right) < 3 }; });
  await SH(page, 'settings');
  ok(!sx || (sx.out && !sx.inSummary && sx.vis && sx.lined), 'Settings switches sit beside the fold heading, lined up, and stay when it is folded ' + JSON.stringify(sx) + (sx ? '' : ' (no fold with a switch on this page)'));

  // 12: Capture them one by one.
  const ids = await page.evaluate(async () => {
    const st = (await FC.allCopies()).filter(c => c.status === 'stolen').slice(0, 3);
    for (const [i, c] of st.entries()) { c.url = 'https://pretend-copy.test/page' + i; c.packAt = ''; await FC.DB.put('copies', c); }
    // only these three wait for a capture
    for (const c of (await FC.allCopies()).filter(x => x.status === 'stolen' && !st.some(s => s.id === x.id))) { c.packAt = new Date().toISOString(); await FC.DB.put('copies', c); }
    FC.touch('copies'); return st.map(c => c.id);
  });
  await page.goto(url('app.html#library')); await page.waitForTimeout(2200);
  ok(await page.locator('#evWaitBar #cqOpen').count() === 1, 'All evidence shows Capture them one by one');
  await page.locator('#cqOpen').click(); await page.waitForTimeout(1200);
  const rowsN = await page.locator('#cqBox .cqr:not(.cqhd)').count();
  await SH(page, 'queue');
  ok(rowsN === 3, 'the box lists the 3 waiting pages (' + rowsN + ')');
  await page.fill('#cqWho', ''); await page.locator('#cqBox [data-cq="start"]').click(); await page.waitForTimeout(500);
  ok(await page.evaluate(() => !CQ.running && document.querySelector('#cqWho').classList.contains('miss')), 'Start asks for your name first');
  // untick the 3rd, case number on the 1st
  await page.locator('#cqBox [data-cq="pick"][data-i="2"]').uncheck();
  await page.fill('#cqWho', 'Test Person');
  await page.fill('#cqBox .cqcase[data-i="0"]', 'CASE-77');
  await page.locator('#cqBox [data-cq="start"]').click();
  // the first page: a real capture of the pretend page; the client's photo is not on it, so it must stop and ask
  let asked = false;
  for (let i = 0; i < 120 && !asked; i++) { await page.waitForTimeout(1000); asked = await page.evaluate(() => !!(CQ.ask)); }
  const ask = await page.evaluate(() => CQ.ask && { n: CQ.ask.n, why: CQ.ask.why });
  await page.bringToFront(); await page.waitForTimeout(300); await SH(page, 'queue-ask');
  ok(asked && ask.n === 1, 'a page that looks wrong is not saved and the queue asks: ' + JSON.stringify(ask));
  const log1 = await page.evaluate(async () => (await chrome.storage.local.get('log')).log || []);
  ok(log1.length >= 1 && !(log1[log1.length - 1].saves || []).length, 'that capture is in the log but no pack was saved by itself');
  // Stop here: the queue ends, the rest stays waiting.
  await page.bringToFront();
  await page.locator('#cqBox [data-cq="stop"]').first().click(); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => !CQ.running), 'Stop here ends the queue');
  ok(await page.evaluate(() => CQ.items.filter(x => x.st === 'ok').length === 0 && CQ.items[1].st !== 'ok'), 'nothing else was captured after Stop');
  // A clean page saves by itself: pretend the photo check found the photo (no client photo to look for).
  await page.evaluate(async () => { for (const k of ['fcCapFor']) await chrome.storage.local.remove(k); });
  await page.evaluate(() => { const real = capPrep; window.capPrep = async c => { const u = await real(c); await chrome.storage.local.remove('fcCapFor'); return u; }; });
  await page.evaluate(() => { CQ.items.forEach((x, i) => { x.pick = i === 1; x.st = ''; }); cqDraw(); });
  await page.locator('#cqBox [data-cq="start"]').click();
  let done = false;
  for (let i = 0; i < 120 && !done; i++) { await page.waitForTimeout(1000); done = await page.evaluate(() => !CQ.running && (CQ.items[1].st === 'ok' || !!CQ.ask)); }
  const it1 = await page.evaluate(() => ({ st: CQ.items[1].st, file: CQ.items[1].file, ask: CQ.ask && CQ.ask.why }));
  ok(it1.st === 'ok' && /\.zip$/.test(it1.file || ''), 'a page that looks right is captured and its pack saved by itself: ' + JSON.stringify(it1));
  const c1 = await page.evaluate(async () => (await FC.DB.get('copies', CQ.items[1].id)).packAt);
  ok(!!c1, 'the copy leaves the waiting list');
  const save = await page.evaluate(async () => { const l = (await chrome.storage.local.get('log')).log || []; const e = l[l.length - 1]; return e && e.saves && e.saves[0]; });
  ok(save && save.collector === 'Test Person' && !!save.sha256, 'the pack is in the log with your name and its fingerprint');
  await page.evaluate(() => { CQ.dlg && CQ.dlg.close(); CQ.dlg && CQ.dlg.remove(); CQ.dlg = null; });

  // 13: Case binder.
  await page.evaluate(async () => {
    const l = (await chrome.storage.local.get('log')).log || [];
    for (let i = 0; i < 3; i++) l.push({ id: 'cap-bind' + i, captureId: 'PP-C-BIND' + i, time: new Date(Date.now() - (5 - i) * 86400000).toISOString(), url: 'https://bindersite' + i + '.com/page/' + i, title: 'Binder page ' + i, saves: [{ at: new Date().toISOString(), file: 'CASE-9_bindersite' + i + '.zip', sha256: 'ab'.repeat(32), caseRef: 'CASE-9', collector: 'Test Person', timestamps: 'DigiCert 2026-11-20; FreeTSA 2026-11-20' }] });
    await chrome.storage.local.set({ log: l });
  });
  await page.goto(url('app.html#library')); await page.waitForTimeout(1500);
  await page.evaluate(() => { state.evTab = 'captures'; state.evF = 'all'; state.evSort = 'case'; state.evOpen = null; render(true); }); await page.waitForTimeout(1500);
  await SH(page, 'binderbtn');
  ok(await page.locator('.evcase-g[data-case="CASE-9"] [data-act="evbinder"]').count() === 1, 'the case heading has Case binder (PDF)');
  const bin = await page.evaluate(async () => { const D = await evData(); const r = await PP_BINDER.make('CASE-9', D.items.filter(x => x.saved && x.caseRef === 'CASE-9'), [], 'Test Person'); const t = new TextDecoder('latin1').decode(new Uint8Array(await r.blob.arrayBuffer())); return { name: r.name, pages: r.pages, count: +(t.match(/\/Count (\d+)/) || [])[1], size: r.blob.size }; });
  ok(bin.pages === 4 && bin.count === 4 && /^PageProof_case_binder_CASE-9_/.test(bin.name), 'the binder is an index page plus one page per exhibit: ' + JSON.stringify(bin));
  ok(PP_LETTERS_OK(await page.evaluate(() => [0, 25, 26, 27, 51, 52].map(PP_BINDER.letter))), 'exhibit letters go A…Z, AA, AB…');
  const dl = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
  await page.locator('.evcase-g[data-case="CASE-9"] [data-act="evbinder"]').click();
  const d = await dl;
  ok(!!d && /case_binder/.test(d.suggestedFilename()), 'pressing it saves the PDF' + (d ? ' (' + d.suggestedFilename() + ')' : ''));

  // 9: the pop-up's Off sentence is not cut.
  const pop = await ctx.newPage(); await pop.setViewportSize({ width: 380, height: 600 });
  await pop.evaluate(() => 0).catch(() => {});
  await page.evaluate(() => FC.setKeep({ on: false })).catch(() => {});
  await pop.goto(url('popup.html')); await pop.waitForTimeout(1500);
  const kl = await pop.evaluate(() => { const e = document.getElementById('klive'); return e && { cut: e.scrollWidth > e.clientWidth + 1, t: e.textContent }; });
  ok(!kl || !kl.cut, 'the pop-up Keep searching sentence is not cut' + (kl ? ': ' + kl.t : ''));
  await ctx.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
function PP_LETTERS_OK(a) { return a.join(',') === 'A,Z,AA,AB,AZ,BA'; }
