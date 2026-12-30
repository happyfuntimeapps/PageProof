// Credit search reads all your lists, and a site is hidden or approved right from a result (Ben,
// 2026-12-30). Pages marked Stolen always stay. Made-up names and sites only.
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CONSOLE', m.text().slice(0, 300)); });
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.goto(url('app.html#help')); await page.waitForTimeout(600);
  await page.evaluate(async () => { const V = chrome.runtime.getManifest().version; await chrome.storage.local.set({ ppSetupDone: true, ppTourDone: true, ppSeenVersion: V, ppReconnectVer: V, ppCheckup: { ver: V, at: Date.now(), items: [], ok: true, seen: true } }); });

  ok(await page.evaluate(() => PP_VIDEO.shown('Storm &amp;mdash; it&#8217;s &quot;big&quot; &eacute;t&eacute; &unknown; R&D') === 'Storm \u2014 it\u2019s "big" \u00e9t\u00e9 &unknown; R&D' && PP_VIDEO.shown('\u2026#8220;Hail') === '\u2026Hail' && PP_VIDEO.shown('Hail &#82\u2026') === 'Hail \u2026'), 'codes such as &amp;mdash; show as signs, also half of one at a cut');

  await page.evaluate(async () => {
    const mk = (site, st, o) => ({ k: site + '/a', url: 'https://' + site + '/a', site, title: 'Hail &amp;mdash; ' + site, quote: 'by &#8220;Dana&#8221;', kind: 'credit', at: Date.now(), pub: Date.now() - 5 * 864e5, st, src: [], ...o });
    const l = [mk('open.example.com', 'new'), mk('hidden.com', 'new'), mk('okall.com', 'new'), mk('mine.com', 'new'), mk('known.com', 'new'), mk('far.de', 'new'), mk('hidden.com', 'stolen', { k: 'hidden.com/s', url: 'https://hidden.com/s' }), mk('news.com', 'new'), mk('news.com', 'stolen', { k: 'news.com/s', url: 'https://news.com/s' }), mk('byhand.com', 'new', { hand: 1 })];
    await FC.DB.put('clients', { name: 'Skyline Storm', licensed: [], photos: 0, searching: null });
    const c = await PP_VIDEO.add('Skyline Storm');
    await PP_VIDEO.edit(c.id, q => { q.ok = ['mine.com']; });
    await FC.meta.set('vidRes:' + c.id, { items: Object.fromEntries(l.map(x => [x.k, x])), seen: {}, runs: [], hand: [] });
    await RS_LISTS.load(); await RS_LISTS.add('hidden', 'hidden.com'); await RS_LISTS.add('allowed', 'okall.com');
    await RS_STOLEN.load(); RS_STOLEN.items = RS_STOLEN.parse('https://known.com/a'); await RS_STOLEN.save();
    await PP_WATCH.creditState().then(async s => { s.nomatch = ['hidden.com', 'okall.com', 'plain.com'].map(h => ({ url: 'https://' + h + '/p', title: h, client: 'Skyline Storm', words: 'x', at: new Date().toISOString(), pics: 1 })); await FC.meta.set('creditState', s); });
  });
  const go = async h => { await page.goto(url('app.html#help')); await page.goto(url('app.html' + h)); await page.waitForTimeout(900); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('#csList > .cs-li')].map(r => r.dataset.v.split('|')[1]).sort().join());
  await go('#video?tab=results'); await page.click('.cs-ch[data-v^="v"]'); await page.waitForSelector('[data-rest="out"]'); await page.waitForTimeout(400);
  let t = await page.evaluate(() => document.querySelector('[data-rest="out"]').innerText);
  console.log(await rows(), '|', t);
  ok(/5 left out/.test(t) && /1 on a hidden site/.test(t) && /2 on approved sites/.test(t) && /1 on your Stolen before list/.test(t) && /1 from a country/.test(t), 'pages on every list are left out, and one line says how many and why');
  ok(await page.evaluate(() => { const r = [...document.querySelectorAll('#csList > .cs-li')]; return r.length === 3 && r.some(x => /news\.com/.test(x.textContent) && /1 stolen before/.test(x.textContent)) && r.some(x => /Hail \u2014 open/.test(x.textContent)); }), 'the others stay, with "stolen before" where a page there is Stolen, and no codes in the text');
  await page.click('[data-act="csunfold"][data-v="out"]'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.querySelectorAll('[data-rest="out"] .cs-li').length === 5), 'Show lists the pages left out');
  await page.click('[data-act="csunfold"][data-v="out"]'); await page.waitForTimeout(400);

  const menu = async (site, act = 'cshide') => { await page.click(`.cs-li[data-v$="|${site}/a"]`); await page.waitForFunction(k => document.getElementById('csDetail').dataset.k === k, site + '/a'); await page.waitForTimeout(150); await page.click(`#csDetail [data-act="${act}"]`); await page.waitForSelector('#rowMenu'); return page.evaluate(() => document.getElementById('rowMenu').innerText); };
  t = await menu('open.example.com', 'csok') + await page.evaluate(() => { closeRowMenu(); return document.querySelector('#csDetail q').innerText; }) + await menu('open.example.com');
  ok(/by \u201cDana\u201d/.test(t) && /For Skyline Storm only/.test(t) && /For every client/.test(t) && /Only open\.example\.com/.test(t) && /All of example\.com/.test(t), 'the row menu has the same Hide and Approve choices as All copies');
  await page.click('#rowMenu [data-act="vshide"][data-v="example.com"]'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => RS_LISTS.hidden.includes('example.com') && !document.querySelector('.cs-li[data-v$="open.example.com/a"]')), 'Hide puts the site on the one shared Hidden sites list and it goes from the results');
  await page.click('#toast button'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => !RS_LISTS.hidden.includes('example.com') && !!document.querySelector('.cs-li[data-v$="open.example.com/a"]')), 'Undo brings it back');
  await menu('byhand.com'); await page.click('#rowMenu [data-act="vshide"]'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => !document.querySelector('.cs-li[data-v$="byhand.com/a"]')), 'a page added by hand can be hidden too');
  await menu('news.com'); await page.click('#rowMenu [data-act="vshide"]'); await page.waitForTimeout(700);
  ok(await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0], v = await PP_VIDEO.visible(c, (await PP_VIDEO.results(c.id)).items); return !v['news.com/a'] && v['news.com/s'].st === 'stolen' && v['hidden.com/s'].st === 'stolen'; }), 'pages marked Stolen on a hidden site always stay');
  await menu('open.example.com', 'csok'); await page.click('#rowMenu [data-act="vsokay"][data-v^="one"]'); await page.waitForTimeout(900);
  ok(await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0], p = await FC.DB.get('clients', c.name); return c.ok.includes('example.com') && p.licensed.includes('example.com') && (await PP_VIDEO.results(c.id)).items['open.example.com/a'].st === 'licensed'; }), 'Approve for this client: on both cards, and the page is Licensed');
  await page.click('#toast button'); await page.waitForTimeout(900);
  ok(await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0], p = await FC.DB.get('clients', c.name); return !c.ok.includes('example.com') && !p.licensed.includes('example.com') && (await PP_VIDEO.results(c.id)).items['open.example.com/a'].st === 'new'; }), 'and Undo takes all of it back');
  ok(await page.evaluate(async () => { const c = (await PP_VIDEO.clients())[0], a = await PP_VIDEO.approvals(c), w = async u => (await PP_VIDEO.checkPage(c.id, u)).why; return a('okall.com', 'https://okall.com/x') && !a('plain.com', 'https://plain.com/x') && await w('https://known.com/a') !== 'notlisted'; }), 'a new search and "why was this page not found" use the same lists');

  t = (await page.evaluate(() => PP_VIDEO.statLines(30))).find(l => /Hidden from a result/.test(l)) || '';
  ok(/Hidden from a result 3, approved from a result 1/.test(t) && /hidden 3/.test(t), 'the stats count it: ' + t.trim());
  await go('#credit?tab=nophoto'); await page.click('.cs-ch[data-v="p:Skyline Storm"]'); await page.waitForTimeout(500);
  t = await rows();
  ok(t === 'plain.com/p', 'photo clients: Credit but no photo leaves out hidden and approved sites: ' + t);
  await page.click('#csDetail [data-act="cshide"]'); await page.click('#rowMenu [data-act="vshide"]'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => RS_LISTS.hidden.includes('plain.com')) && !(await rows()), 'and has the same Hide');

  // ---- speed with long lists
  const ms = await page.evaluate(async () => {
    RS_LISTS.hidden = RS_LISTS.hidden.concat(Array.from({ length: 16000 }, (_, i) => 'site' + i + '.com')); await RS_LISTS.save();
    RS_STOLEN.items = await RS_STOLEN.parseSlow(Array.from({ length: 50000 }, (_, i) => 'https://st' + (i % 9000) + '.com/p' + i).join('\n')); await RS_STOLEN.save();
    const c = (await PP_VIDEO.clients())[0], items = Object.fromEntries(Array.from({ length: 400 }, (_, i) => ['z' + i, { k: 'z' + i, url: 'https://z' + i + '.com/a', site: 'z' + i + '.com', st: 'new' }]));
    const t0 = performance.now(); await PP_VIDEO.sift(c, items); const t1 = performance.now(); await PP_VIDEO.sift(c, items); return [t1 - t0, performance.now() - t1].map(Math.round);
  });
  ok(ms[1] < 400, '400 pages against 16,000 hidden sites and 50,000 stolen links: first ' + ms[0] + ' ms, then ' + ms[1] + ' ms');
  await go('#video?tab=results');
  for (const w of [1700, 1100, 420]) { await page.setViewportSize({ width: w, height: 950 }); await page.waitForTimeout(250); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'fits ' + w); }
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
