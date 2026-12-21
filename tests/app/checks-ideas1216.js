// 2026-12-16 (Ben's picks 1, 4, 5 from the new ideas sheet):
// 1 "Make all 3 for me" in the Stolen questions: capture, report and Compare video in a row, then Stolen.
// 4 Compare videos open with a title card and keep a caption bar (client, photo, their page, time).
// 5 The same photo in two clients' folders: Clients and photos asks whose it is; the other is not searched.
const H = require('./h.js'); H.stolenAsk = true; const { start } = H;
process.env.NP = 300; process.env.NC = 120;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  await page.evaluate(async () => { const k = {}; for (const c of await FC.allCopies()) k[FC.baseOf(c.site)] = 'company'; await FC.meta.set('siteKinds', k); await api.storage.local.set({ lastCase: { collector: 'Test Person' } }); });
  const st = id => page.evaluate(async id => (await FC.DB.get('copies', id)).status, id);
  const ask = () => page.evaluate(() => { const d = document.querySelector('dialog.stolenask[open]'); return d ? d.textContent.replace(/\s+/g, ' ') : ''; });

  // ---- 1. Make all 3 for me. The capture itself needs a real web page, so here the capture page's
  // answer ("pack saved" or "looks wrong") is played back; the report and the video are the real ones.
  const fake = ok2 => page.evaluate(ok2 => {
    window.__capAsked = [];
    const L = [], add = api.runtime.onMessage.addListener.bind(api.runtime.onMessage), rm = api.runtime.onMessage.removeListener.bind(api.runtime.onMessage);
    api.runtime.onMessage.addListener = f => { L.push(f); add(f); };
    api.runtime.onMessage.removeListener = f => { const i = L.indexOf(f); if (i >= 0) L.splice(i, 1); rm(f); };
    const send = api.runtime.sendMessage.bind(api.runtime);
    api.runtime.sendMessage = async m => {
      if (m && m.type === 'captureQueued') { window.__capAsked.push(m); setTimeout(() => L.slice().forEach(f => f(ok2 ? { type: 'packDone', batch: m.batch, idx: 0, ok: true, zipName: 'pack.zip' } : { type: 'packDone', batch: m.batch, idx: 0, ok: false, problem: 'it looks like a log-in wall' })), 300); return { ok: true }; }
      return send(m);
    };
  }, ok2);
  await page.goto(url('app.html#found')); await page.waitForTimeout(1800);
  await fake(false);
  let id = await page.locator('.frow[data-act="openrow"]').first().getAttribute('data-v');
  await page.evaluate(id => ACTS.openrow(id), id); await page.waitForTimeout(900);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(800);
  ok(await page.locator('dialog.stolenask #stAll').count() === 1 && /Make all 3 for me/.test(await ask()), 'the first question offers Make all 3 for me');
  await page.click('dialog.stolenask #stAll'); await page.waitForTimeout(400);
  await page.fill('dialog.pp-ask:not(.stolenask) input', 'CASE-9'); await page.click('dialog.pp-ask:not(.stolenask) [value="ok"]');
  await page.waitForTimeout(1800);
  let t = await ask();
  ok(/One of them could not be made/.test(t) && /log-in wall/.test(t) && /Do the rest by hand/.test(t), 'a capture that looks wrong stops it and says why (' + t.slice(0, 120) + ')');
  ok(await page.evaluate(() => window.__capAsked.length === 1 && window.__capAsked[0].caseNo === 'CASE-9' && window.__capAsked[0].collector === 'Test Person'), 'the capture got the case number and your name');
  ok(await st(id) === 'new', 'nothing saved: the copy stays New');
  await page.click('dialog.stolenask #stHand'); await page.waitForTimeout(700);
  ok(/Step 1 of 3/.test(await ask()), 'Do the rest by hand goes back to the questions');
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);

  await fake(true);
  await require('./h.js').samePic(page, id);
  await page.locator('.dfoot [data-act="dverdict"][data-v="stolen"]').click(); await page.waitForTimeout(800);
  await page.click('dialog.stolenask #stAll'); await page.waitForTimeout(400);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 40000 }).catch(() => null), page.click('dialog.pp-ask:not(.stolenask) [value="ok"]')]);
  ok(dl && /^PageProof_evidence_/.test(dl.suggestedFilename()), 'after the capture the evidence report is saved (' + (dl && dl.suggestedFilename()) + ')');
  const cmp = await ctx.waitForEvent('page', { timeout: 30000 }).catch(() => null);
  ok(cmp && /compare\.html\?from=revsearch&video=1/.test(cmp.url()), 'then Compare opens to record the video');
  const vdl = cmp ? await cmp.waitForEvent('download', { timeout: 90000 }).catch(() => null) : null;
  ok(vdl && /\.(mp4|webm)$/.test(vdl.suggestedFilename()), 'the video is recorded (' + (vdl && vdl.suggestedFilename()) + ')');
  // 4. the title card and caption bar
  if (cmp && !cmp.isClosed()) {
    const cap = await cmp.evaluate(() => vidCaption(97, 'Dec 16, 2026')).catch(() => '');
    const info = await cmp.evaluate(() => CMP_INFO).catch(() => null);
    ok(info && info.client && info.page && /^https?:/.test(info.page), 'Compare knows the client and their page for the title card (' + JSON.stringify(info).slice(0, 120) + ')');
    ok(info && cap.includes(info.client) && /97% lines up/.test(cap) && /Recorded Dec 16, 2026/.test(cap) && /PageProof \d/.test(cap), 'the caption bar says client, photo, match, time and version (' + cap.slice(0, 140) + ')');
    const px = await cmp.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); vidCard(g, 640, 320, 97, 'x'); vidBar(g, 640, 320, 40, 'caption'); const d = g.getImageData(0, 0, 640, 360).data; let dark = 0, bright = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] < 20 && d[i + 1] < 25 && d[i + 2] < 35) dark++; else bright++; } return { dark, bright }; });
    ok(px.dark > 30000 && px.bright > 10000, 'the title card draws the two pictures on a dark card (' + JSON.stringify(px) + ')');
  }
  await page.waitForTimeout(3500);
  ok(!(await ask()) && await st(id) === 'stolen', 'with all 3 saved, the copy moves to Stolen by itself');
  ok(await page.evaluate(async id => !!(await FC.DB.get('copies', id)).packAt, id), 'and is off Waiting for a capture');
  ok(!cmp || cmp.isClosed(), 'the Compare tab closes itself after the video');

  // ---- 5. same photo in two clients' folders
  const pair = await page.evaluate(async () => {
    const ps = await FC.DB.all('photos'); const a = ps[0], b = ps.find(p => p.client !== a.client);
    a.look = 'a3c5e7f90b1d2f46'; b.look = 'a3c5e7f90b1d2f47'; b.w = a.w; b.h = a.h; a.gone = false; b.gone = false;
    await FC.DB.put('photos', a); await FC.DB.put('photos', b);
    const r = await FC.crossDoubles();
    return { a: a.id, b: b.id, ca: a.client, cb: b.client, n: r.pairs.length, has: r.pairs.some(x => [x[0], x[1]].sort().join() === [a.id, b.id].sort().join()) };
  });
  ok(pair.has, 'the whole-library looks find the photo filed under two clients (' + pair.n + ' pairs)');
  await page.goto(url('app.html#clients')); await page.waitForTimeout(2500);
  const box = await page.evaluate(() => (document.getElementById('xdBox') || {}).textContent || '');
  ok(/in two clients' folders/.test(box) && box.includes(pair.ca) && box.includes(pair.cb), 'Clients and photos asks whose it is (' + box.replace(/\s+/g, ' ').slice(0, 140) + ')');
  const key = [pair.a, pair.b].sort().join('|');
  const [first] = key.split('|');
  const owner = first === pair.a ? pair.ca : pair.cb, other = first === pair.a ? pair.b : pair.a;
  const look = await page.evaluate(k => { const r = document.querySelector(`#xdBox .xdr[data-key="${k}"]`); return r ? { pics: r.querySelectorAll('img.xdpic').length, diff: !!r.querySelector('[data-act="xdpick"][data-v$="|diff"]'), cmp: !!r.querySelector('[data-act="xdcmp"]') } : null; }, key);
  ok(look && look.pics === 2 && look.diff && look.cmp, 'both photos are shown side by side, with Not the same photo and Compare closely (' + JSON.stringify(look) + ')');
  await page.click(`#xdBox [data-act="xdpick"][data-v="${key}|a"]`); await page.waitForTimeout(1500);
  const r5 = await page.evaluate(async o => { const p = await FC.DB.get('photos', o); const cl = await FC.DB.get('clients', p.client); return { not: p.notOurs, plan: FC.plan(p, cl) }; }, other);
  ok(r5.not === owner && r5.plan.notOurs && !r5.plan.due, 'the other folder\'s copy is marked as ' + owner + '\'s and left out of searching');
  ok(!(await page.locator('#xdBox').count()), 'answered: the box goes away');
  ok(await page.evaluate(async () => !!((await FC.meta.get('xOwner')) || {})), 'the answer is kept');
  const bk = await page.evaluate(async () => { const r = await FC.settingsSnapshot(); return r && r.xOwner; }).catch(() => undefined);
  if (bk !== undefined) ok(bk && Object.values(bk).includes('a'), 'the answer goes in the settings backup');
  // Not the same photo (2026-12-21): neither copy is left out of searching, and the box goes away.
  await page.evaluate(k => FC.xOwnerSet(k, ''), key);
  await page.goto(url('app.html#clients')); await page.waitForTimeout(2500);
  await page.click(`#xdBox [data-act="xdpick"][data-v="${key}|diff"]`); await page.waitForTimeout(1500);
  const r6 = await page.evaluate(async ([a, b]) => { const [pa, pb] = [await FC.DB.get('photos', a), await FC.DB.get('photos', b)]; return { na: pa.notOurs || '', nb: pb.notOurs || '', own: ((await FC.meta.get('xOwner')) || {}) }; }, [pair.a, pair.b]);
  ok(!r6.na && !r6.nb && r6.own[key] === 'diff', 'Not the same photo keeps both searched and is remembered (' + JSON.stringify(r6).slice(0, 160) + ')');
  ok(!(await page.locator('#xdBox').count()), 'answered Not the same: the box goes away');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
