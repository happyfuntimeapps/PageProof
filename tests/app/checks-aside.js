// Checks for "Set aside for you" (Pixmole picks 1-4, 2026-12-03): the Set aside tab with the reason
// and Bring back (the rule then leaves the copy alone), Home's set-aside line and the weekly spot
// check, and the suggested answer (outlined button, Enter takes it). Made-up names only.
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 40;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  // Every copy on a US site (shown by default), then a few put away by each rule.
  const ids = await page.evaluate(async () => {
    const all = (await FC.allCopies()).sort((a, b) => a.id.localeCompare(b.id));
    const now = new Date().toISOString();
    for (const c of all) { c.country = 'United States'; c.status = 'stolen'; c.match = 'same'; c.pct = 95; c.use = 'copied'; delete c.credit; }
    const [a, b, d, e, f, g, h, k] = all;
    Object.assign(a, { status: 'removed', removedBy: 'pagecheck', answered: now });
    Object.assign(b, { status: 'removed', removedBy: 'checker', otherShot: 1, answered: now });
    Object.assign(d, { status: 'licensed', auto: 'Approved site for this client', answered: now });
    Object.assign(e, { status: 'new', pageGone: now });
    Object.assign(f, { status: 'removed', removedBy: 'stopped', answered: now });           // you stopped the photo: not "set aside"
    Object.assign(g, { status: 'new', match: 'same', pct: 97, credit: 'removed' });       // suggested Stolen
    Object.assign(h, { status: 'new', match: 'maybe', pct: 40 });                           // suggested Remove
    Object.assign(k, { status: 'new', match: 'maybe', pct: 75 });                           // no suggestion
    await FC.DB.putMany('copies', all); FC.touch('copies');
    await chrome.storage.local.remove(['ppAsideSum', 'ppSpot', 'ppHomeSum']);
    // 2026-12-03: only the web address ending hides a copy, so every country is shown here.
    await chrome.storage.local.set({ fcShownCountries: [...new Set(Object.values(FC.COUNTRY))] });
    return { a: a.id, b: b.id, d: d.id, e: e.id, f: f.id, g: g.id, h: h.id, k: k.id };
  });

  // ---- the rules
  const r = await page.evaluate(async ids => {
    const all = await FC.allCopies(), by = id => all.find(c => c.id === id);
    await FC.goneLoad();
    const spam = FC.spamMarks(all);
    const k = id => (PP_ASIDE.asideOf(by(id), spam.get(id) || null) || {}).k || '';
    return { a: k(ids.a), b: k(ids.b), d: k(ids.d), e: k(ids.e), f: k(ids.f), g: k(ids.g), sg: (PP_ASIDE.sug(by(ids.g)) || {}).v, sh: (PP_ASIDE.sug(by(ids.h)) || {}).v, sk: PP_ASIDE.sug(by(ids.k)) };
  }, ids);
  ok(r.a === 'notonpage' && r.b === 'notsame' && r.d === 'approved' && r.e === 'gone', 'each rule gives its reason ' + JSON.stringify(r));
  ok(!r.f && !r.g, 'a photo you stopped, and a normal new copy, are not "set aside"');
  ok(r.sg === 'stolen' && r.sh === 'removed' && r.sk === null, 'suggested answers: Same photo, credit taken off = Stolen, Maybe 40% = Remove, Maybe 75% = none');

  // ---- 2. the Set aside tab
  await page.goto(url('app.html#found?filter=Set+aside')); await page.waitForTimeout(2500);
  let t = await page.evaluate(() => ({ tab: [...document.querySelectorAll('.tabs.ansbar button')].map(b => b.textContent.replace(/\s+/g, ' ').trim()), rows: document.querySelectorAll('.frow.crow').length, body: document.querySelector('#view').innerText }));
  ok(t.tab.some(x => /^✓?\s*Set aside ?4$/.test(x)), 'Set aside tab with its count ' + JSON.stringify(t.tab));
  ok(t.rows === 4 && /set these 4 copies aside by itself/.test(t.body) && /Not on their page/.test(t.body) && /Page gone/.test(t.body) && /filed as Licensed/.test(t.body), 'the 4 rows with their reasons and the line on top');
  ok((t.body.match(/Bring back/g) || []).length >= 4, 'each row has Bring back');
  // Bring back the page gone copy (it stays New and is never hidden again) and the Not on their page one
  await page.click(`[data-act="asideback"][data-v="${ids.e}"]`); await page.waitForTimeout(1500);
  await page.click(`[data-act="asideback"][data-v="${ids.a}"]`); await page.waitForTimeout(1500);
  let s = await page.evaluate(async ids => { const a = await FC.DB.get('copies', ids.a), e = await FC.DB.get('copies', ids.e); const shown = (await FC.newShown()).map(c => c.id); return { a: [a.status, a.backIn, a.removedBy], e: [e.status, e.backIn], eShown: shown.includes(ids.e), aShown: shown.includes(ids.a), rows: document.querySelectorAll('.frow.crow').length }; }, ids);
  ok(s.a[0] === 'new' && s.a[1] === 1 && !s.a[2] && s.e[0] === 'new' && s.e[1] === 1, 'Bring back puts them in New, marked so the rule leaves them alone ' + JSON.stringify(s));
  ok(s.eShown && s.aShown && s.rows === 2, 'both now count as new copies, and 2 are left on the tab');
  // Undo (U) puts the last one back where it was
  await page.keyboard.press('u'); await page.waitForTimeout(1500);
  s = await page.evaluate(async ids => { const a = await FC.DB.get('copies', ids.a); return [a.status, a.removedBy, a.backIn]; }, ids);
  ok(s[0] === 'removed' && s[1] === 'pagecheck' && !s[2], 'Undo puts it back in Removed ' + JSON.stringify(s));
  ok(await page.evaluate(async id => { const c = await FC.DB.get('copies', id); return !FC_RULES.isWeak({ ...c, status: 'new', match: 'maybe', pct: 20, firstSeen: '2020-01-01', backIn: 1 }, new Set()); }, ids.e), 'a brought back copy is never put away again as a weak Maybe');

  // ---- 1 and 3. Home
  await page.evaluate(() => chrome.storage.local.remove(['ppAsideSum', 'ppSpot', 'ppHomeSum']));
  await page.goto(url('app.html#home')); await page.reload();
  let home = '';
  for (let i = 0; i < 20 && !/Weekly spot check/.test(home); i++) { await page.waitForTimeout(500); home = await page.evaluate(() => (document.getElementById('homeJobs') || document.body).innerText); }
  ok(!/PageProof set aside/.test(home), 'Home: no set-aside line (taken off Home, 2026-12-10)');
  ok(/Weekly spot check: was PageProof right to set these 3 aside\?/.test(home), 'Home: the weekly spot check');
  const spot = await page.evaluate(() => ({ ...PP_ASIDE.spot, wk: PP_ASIDE.weekOf() }));
  ok(spot && spot.ids.length === 3 && spot.week === spot.wk, 'the spot check picked this week\'s 3 set-aside copies');
  // the spot check on Copies found
  await page.goto(url('app.html#found?spot=1')); await page.waitForTimeout(2500);
  t = await page.evaluate(() => ({ rows: document.querySelectorAll('.frow.crow').length, body: document.querySelector('#view').innerText, right: document.querySelectorAll('[data-act="spotright"]').length }));
  ok(t.rows === 3 && t.right === 3 && /Weekly spot check · 0 of 3 done/.test(t.body), 'spot check rows with Right and Bring back ' + JSON.stringify({ rows: t.rows, right: t.right }));
  await page.click(`[data-act="spotright"]`); await page.waitForTimeout(1200);
  t = await page.evaluate(() => ({ body: document.querySelector('#view').innerText, ans: Object.values(PP_ASIDE.spot.ans) }));
  ok(/1 of 3 done/.test(t.body) && t.ans.join() === 'right', 'Right is saved and counted');
  ok(await page.evaluate(() => document.querySelectorAll('.frow.crow').length) === 2, 'the answered copy leaves the spot check list');
  // 2026-12-04 (Ben): a picked copy that left Set aside some other way (here: marked Stolen) counts
  // as done, so the spot check never says copies are left when none show.
  await page.evaluate(async () => {
    const sp = PP_ASIDE.spot, id = sp.ids.find(x => !sp.ans[x]);
    const c = await FC.DB.get('copies', id); c.status = 'stolen'; c.answered = new Date().toISOString();
    await FC.DB.putMany('copies', [c]); FC.touch('copies');
  });
  await page.goto(url('app.html#home')); await page.goto(url('app.html#found?spot=1')); await page.waitForTimeout(2500);
  t = await page.evaluate(() => ({ rows: document.querySelectorAll('.frow.crow').length, body: document.querySelector('#view').innerText }));
  ok(t.rows === 1 && /2 of 3 done/.test(t.body) && !/more on the/.test(t.body), 'a copy no longer set aside counts as done ' + JSON.stringify({ rows: t.rows }));
  await page.click(`[data-act="spotright"]`); await page.waitForTimeout(1200);
  t = await page.evaluate(() => ({ rows: document.querySelectorAll('.frow.crow').length, body: document.querySelector('#view').innerText, fin: !!PP_ASIDE.spot.finished }));
  ok(t.rows === 0 && /3 of 3 done/.test(t.body) && /All done, nothing left to check this week/.test(t.body) && t.fin, 'the last answer finishes it');
  await page.goto(url('app.html#home')); await page.reload();
  home = '';
  await page.waitForTimeout(3000); home = await page.evaluate(() => (document.getElementById('homeJobs') || document.body).innerText);
  ok(!/Spot check done/.test(home) && !/Weekly spot check/.test(home), 'Home drops the spot check once it is done (2026-12-10)');

  // ---- 4. the suggested answer
  await page.goto(url('app.html#found?filter=New')); await page.waitForTimeout(2500);
  t = await page.evaluate(ids => {
    const row = id => [...document.querySelectorAll('.frow.crow')].find(r => r.dataset.v === id);
    const g = row(ids.g), h = row(ids.h), k = row(ids.k);
    return { g: g && g.querySelector('.sugg') && g.querySelector('.sugg').textContent.trim(), gl: g && (g.querySelector('.sugline') || {}).innerText, h: h && h.querySelector('.sugg') && h.querySelector('.sugg').textContent.trim(), k: k && !k.querySelector('.sugg') && !k.querySelector('.sugline') };
  }, ids);
  ok(t.g === 'Stolen' && /same photo, your client's credit was taken off/.test(t.gl || ''), 'the Stolen button is outlined, with the reason ' + JSON.stringify(t));
  ok(t.k, 'nothing suggested for the 75% Maybe');
  await page.goto(url('app.html#found?open=' + encodeURIComponent(ids.h))); await page.waitForTimeout(2500);   // weak Maybes sit in their fold at the bottom
  ok(await page.evaluate(() => { const b = document.querySelector('.dans .sugg b'); return b && b.textContent.trim(); }) === 'Remove', 'the panel outlines Remove for the weak Maybe');   // the label only: the button also shows its key letter
  const foot = await page.evaluate(() => { const f = document.querySelector('.sugfoot'); return f ? f.innerText + ' | ' + f.title : ''; });
  ok(/Suggested:\s*Remove\s+Press Enter \| Because only 40% lines up/.test(foot), 'the window says the suggestion and that Enter takes it, and why when you point at it (' + foot.replace(/\s+/g, ' ') + ')');
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await page.keyboard.press('Enter'); await page.waitForTimeout(2000);
  ok(await page.evaluate(async id => (await FC.DB.get('copies', id)).status, ids.h) === 'removed', 'Enter took the suggested Remove');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
