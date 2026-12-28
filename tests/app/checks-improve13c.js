// Improvement picks of 2026-12-22, part 3 (clients and settings):
// 4. Clients: Stolen per 1,000 photos searched, and a hint to give a ★ (yours to accept or dismiss);
// 12. Settings › Health: helpers you haven't switched on, each with "Not for us".
// Made-up clients and copies only.
process.env.NP = process.env.NP || '9000'; process.env.NC = process.env.NC || '60';
const { start } = require('./h.js'); const { seed } = require('./seed.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 2000, height: 1000 });
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  await seed(page);
  const open = async (h, sel) => { await page.goto(url('app.html#help')); await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForSelector(sel); await page.waitForTimeout(900); };

  // ---- the numbers
  const r = await page.evaluate(() => {
    const C = (name, o = {}) => ({ name, searching: true, ...o });
    const cs = [C('Client A'), C('Client B'), C('Client C'), C('Client D', { priority: true }), C('Client E'), C('Client F'), C('Client G', { searching: false })];
    // [searched with Google, can be searched, can't, any search]
    const by = { 'Client A': [200, 5000, 0, 1000], 'Client B': [200, 5000, 0, 1000], 'Client C': [10, 5000, 0, 60], 'Client D': [200, 5000, 0, 1000], 'Client E': [200, 5000, 0, 1000], 'Client F': [990, 1000, 0, 1000] };
    const st = (client, n, photos) => Array.from({ length: n }, (_, i) => ({ status: 'stolen', client, photo: client + (i % photos) }));
    const S = stolenRates(cs, by, [...st('Client A', 12, 5), ...st('Client B', 1, 1), ...st('Client C', 3, 3), ...st('Client D', 12, 6), ...st('Client E', 20, 1), ...st('Client F', 15, 9), { status: 'licensed', client: 'Client A', photo: 'z' }]);
    return { a: S.by['Client A'].rate, b: S.by['Client B'].rate, c: S.by['Client C'].rate, g: S.by['Client G'], best: S.best.join(), few: stCell(S, cs[2]).replace(/<[^>]*>/g, ''), fewSay: stCell(S, cs[2]), say: [rateSay(14.24), rateSay(0), rateSay(8)].join() };
  });
  ok(r.a === 12 && r.b === 1 && r.g === undefined, 'Stolen copies for every 1,000 photos searched: ' + r.a + ' and ' + r.b);
  ok(r.c === undefined && r.few === '–' && /Too few searched yet/.test(r.fewSay), 'Under 100 searched photos: a dash, with why when pointed at');
  ok(r.best === '', 'Nobody is suggested when nobody is far above the rest');
  const best = await page.evaluate(() => {
    const cs = Array.from({ length: 10 }, (_, i) => ({ name: 'Client ' + i, searching: true, priority: i === 1 })), by = Object.fromEntries(cs.map(c => [c.name, [200, 5000, 0, 1000]])); by['Client 3'] = [990, 1000, 0, 1000];
    const st = (n, k, ph) => Array.from({ length: k }, (_, i) => ({ status: 'stolen', client: 'Client ' + n, photo: 'p' + n + (i % ph) }));
    return stolenRates(cs, by, [...st(0, 16, 6), ...st(1, 12, 6), ...st(2, 12, 1), ...st(3, 12, 6), ...st(4, 18, 4)]).best.join();
  });
  ok(best === 'Client 4,Client 0', 'Suggested: far above the rest, most photos waiting, no star yet, and not from one single photo (' + best + ')');

  // ---- the page
  await page.evaluate(async () => {
    const ps = []; await FC.DB.each('photos', part => { for (const p of part) ps.push(p); });
    const D = ps.filter(p => p.client === 'Client D Media'), G = ps.filter(p => p.client === 'Client G Media');
    for (const p of ps) { p.searches = 0; p.quickAt = '2026-12-01T00:00:00.000Z'; }
    await FC.DB.putMany('photos', ps);
    const all = await FC.DB.all('copies'), t = all[0], out = [];
    for (const c of all) if (c.status === 'stolen') { c.status = 'licensed'; out.push(c); }
    for (const [i, p] of [...D.slice(0, 6), ...G.slice(0, 5)].entries()) out.push({ ...t, id: p.id + '|made' + i + '.test/a', photo: p.id, client: p.client, url: `https://made${i}.test/a`, key: `made${i}.test/a`, site: `made${i}.test`, status: 'stolen' });
    await FC.DB.putMany('copies', out); FC.touch('copies'); FC.touch('photos');
    await FC.coverage(true).catch(() => {});
  });
  await open('clients', '#clientList .clr2');
  const text = sel => page.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }, sel);
  const L = await page.evaluate(() => {
    const at = e => Math.round(e.getBoundingClientRect().left), h = document.querySelector('.clh2'), rw = document.querySelector('.clr2[data-name="Client D Media"]');
    return { head: h.lastElementChild.textContent, order: at(h.children[5]) < at(h.lastElementChild) && at(h.lastElementChild) < at(h.children[6]), lined: at(h.lastElementChild) === at(rw.lastElementChild), cell: rw.lastElementChild.textContent, wide: document.documentElement.scrollWidth <= innerWidth };
  });
  ok(L.head === 'Stolen per 1,000' && L.order && L.lined && L.wide, 'The new column sits between Copies and New, in line with its heading');
  ok(L.cell === '20', '6 Stolen from 300 searched photos = 20 per 1,000 (' + L.cell + ')');
  const hint = await text('#starHint');
  ok(/^2 clients find far more Stolen copies than the rest\. Client D Media and Client G Media have most of their photos still waiting\./.test(hint) && /Give both a ★/.test(hint) && /Not now/.test(hint), 'The hint: ' + hint);
  const stars = () => page.evaluate(async () => (await FC.DB.all('clients')).filter(c => c.priority).map(c => c.name).join());
  const was = await stars();
  await page.click('#starHint [data-act="starno"]'); await page.waitForTimeout(700);
  ok(!(await text('#starHint')) && (await stars()) === was, 'Not now takes it away and changes no client');
  await page.evaluate(() => chrome.storage.local.remove('ppStarNo')); await open('clients', '#starHint');
  await page.click('#starHint [data-act="starall"]'); await page.waitForTimeout(900);
  ok(/Client D Media/.test(await stars()) && /Client G Media/.test(await stars()) && !(await text('#starHint')), 'Give both a ★ makes them priority clients');
  await page.evaluate(() => [...document.querySelectorAll('#toast button')].find(b => /Undo/.test(b.textContent)).click()); await page.waitForTimeout(900);
  ok((await stars()) === was, 'Undo takes both stars away again');
  for (const w of [1301, 1536, 1100]) { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(250); ok(await page.evaluate(() => { const r = document.querySelector('.clr2'), b = r.getBoundingClientRect(); return [...r.children].every(e => { const x = e.getBoundingClientRect(); return !x.width || x.right <= b.right + 1; }) && document.documentElement.scrollWidth <= innerWidth; }), 'The list fits a ' + w + ' px wide window'); }
  await page.setViewportSize({ width: 2000, height: 1000 });

  // ---- 12: helpers
  await page.evaluate(() => FC.setClients(['Client A Media', 'Client B Media', 'Client C Media'], { priority: false }));
  await open('health', '#sxHelpers');
  const H = await page.evaluate(() => [...document.querySelectorAll('.sx-helprow')].map(e => [e.dataset.k, e.querySelector('.tag').textContent, e.querySelector('a').getAttribute('href')].join(' ')));
  ok(H.join('|') === 'star 0 of 24 clients #clients|sells Nothing listed #clients|regs None typed in #clients?reg=none|fewer Off for every client #bigtest', 'Four helpers nobody uses yet, each with its button: ' + H.join(' | '));
  await page.click('.sx-helprow[data-k="fewer"] [data-act="helperno"]'); await page.waitForTimeout(1200);
  await page.evaluate(() => FC.setClients(['Client A Media'], { priority: true }));
  await open('health', '#sxHelpers');
  const K = await page.evaluate(() => [...document.querySelectorAll('.sx-helprow')].map(e => e.dataset.k).join());
  ok(K === 'sells,regs', '"Not for us" stays away for good, and a helper in use leaves the list: ' + K);
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'All improvement (clients and settings) checks passed');
  process.exit(fails ? 1 : 0);
})();
