const { start } = require('./h.js');
process.env.NP = 600; process.env.NC = 400;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
// Speed, 2026-12-16: with a long Stolen before links list (tens of thousands of links) and a
// long hidden sites list, every PageProof page that opened read both list files line by line,
// wrote both lists into the browser again (which made every other open page read them again),
// and worked out every stolen link's page key. Now an unchanged list costs nothing, and a list
// changed by hand or in PageProof is still picked up exactly as before.
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page);
  const N = 6000;
  await page.evaluate(async N => {
    const st = []; for (let i = 0; i < N; i++) st.push('https://www.stolen' + (i % 900) + '.com/news/' + i + '/a-title/?utm_source=x');
    await chrome.storage.local.set({ rsStolen: st });
    const docs = await RS_DB.get('handles', 'docs');
    const f = await docs.getFileHandle('stolen-links.txt', { create: true }); const w = await f.createWritable(); await w.write(RS_STOLEN.HEAD + st.join('\n') + '\n'); await w.close();
  }, N);
  // (a real fresh open each time: going from one # address to another does not reload the page)
  const open = async (r, ms) => { await page.goto(url('app.html#' + r)); await page.reload(); await page.waitForTimeout(ms || 1800); };
  // A few page opens settle everything (the list files are made, read once and remembered).
  for (const r of ['home', 'found', 'home', 'found']) await open(r, 2200);
  // A second page watches what gets written while other pages open.
  const watch = await ctx.newPage();
  await watch.goto(url('app.html#help')); await watch.waitForTimeout(1500);
  await watch.evaluate(() => { window.WROTE = []; chrome.storage.onChanged.addListener(ch => { for (const k of Object.keys(ch)) if (/^rs(Hidden|Allowed|Stolen)$/.test(k)) window.WROTE.push(k); }); });
  for (const r of ['found', 'home', 'watching', 'hidden']) {
    await open(r);
    const n = await page.evaluate(async () => {
      let n = 0; const a = RS_LISTS.parse, b = RS_STOLEN.parse;
      RS_LISTS.parse = t => { n++; return a(t); }; RS_STOLEN.parse = t => { n++; return b(t); };
      RS_LISTS._seen = {}; RS_STOLEN._t = null;               // as a newly opened page
      await RS_LISTS.load(); await RS_STOLEN.load();
      RS_LISTS.parse = a; RS_STOLEN.parse = b; return n;
    });
    ok(n === 0, 'opening ' + r + ': unchanged list files are not read line by line again (' + n + ')');
  }
  const wrote = await watch.evaluate(() => window.WROTE.slice());
  ok(wrote.length === 0, 'opening pages writes no list into the browser again (' + wrote.join(', ') + ')');
  const same = await page.evaluate(async N => {
    await RS_STOLEN.load();
    const keys = await FC.stolenKeys(RS_STOLEN.items);
    const right = RS_STOLEN.items.every((u, i) => keys[i] === FC.pageKey(u));
    const ix = RS_STOLEN.index();
    return { n: RS_STOLEN.items.length, right, pages: ix.pages.size, has: ix.pages.has('stolen5.com/news/5/a-title'), sites: ix.sites.get('stolen5.com') };
  }, N);
  ok(same.n === N && same.right, 'every stolen link keeps the same page key as before (' + same.n + ')');
  ok(same.pages === N && same.has && same.sites > 1, 'the stolen before index holds every page and counts links per site (' + same.pages + ', ' + same.sites + ')');
  const many = await page.evaluate(() => {
    const f = RS_SITE.ofMany(), T = ['https://www.a.com/x', 'http://M.Facebook.com', 'https://user:pw@www2.b.co.uk:8080/p?q=1', 'https://a.com?x=/y', 'https://a.com#h', 'https://a.com\\b', 'HTTPS://WWW.X.COM/a', 'ftp://a.com/x', 'notaurl', 'https://[::1]/x', 'https://a.com:99999/x', 'https://mobile.x.com./y', 'https://www.a.com/other'];
    return T.filter(u => f(u) !== RS_SITE.of(u));
  });
  ok(many.length === 0, 'the quick site lookup for long lists gives the same site as the usual one ' + many.join(' '));
  // The kept page keys are really used by a newly opened page (marked here to tell).
  await page.evaluate(async () => { const r = await FC.meta.get('stolenKeys'); r.keys[0] = 'marked-by-the-check'; await FC.meta.set('stolenKeys', r); });
  await open('home');
  const kept = await page.evaluate(async () => (await FC.stolenKeys((await chrome.storage.local.get('rsStolen')).rsStolen))[0]);
  ok(kept === 'marked-by-the-check', 'a page that opens reads the kept page keys instead of working them out');
  // A copy on a stolen before page stays out of New, before and after the list changes.
  const flow = await page.evaluate(async () => {
    const c = (await FC.newShown())[0];
    const before = await FC.countNew();
    await RS_STOLEN.load(); RS_STOLEN.items.push(c.url); await RS_STOLEN.save();
    await new Promise(r => setTimeout(r, 400));
    const after = await FC.countNew();
    const rec = await FC.meta.get('stolenKeys');
    return { before, after, first: rec.keys[0], last: rec.keys[rec.keys.length - 1], pk: FC.pageKey(c.url), url: c.url };
  });
  ok(flow.after === flow.before - 1, 'a link added to the list takes its copy out of New at once (' + flow.before + ' -> ' + flow.after + ')');
  ok(flow.first !== 'marked-by-the-check' && flow.last === flow.pk, 'a changed list has its page keys worked out afresh');
  // Hand edits of the files are still picked up by the next page that opens.
  await page.evaluate(async () => {
    const docs = await RS_DB.get('handles', 'docs');
    const add = async (name, line) => { const f = await docs.getFileHandle(name); const t = await (await f.getFile()).text(); const w = await f.createWritable(); await w.write(t + line + '\n'); await w.close(); };
    await add('hidden-sites.txt', 'https://www.Typed-By-Hand.com/\nx.com');
    const c = (await FC.newShown())[0]; window.NEXT = c.url;
    await add('stolen-links.txt', c.url);
    await chrome.storage.local.set({ checkNext: c.url });
  });
  await open('home'); await open('found', 2500);
  const hand = await page.evaluate(async () => {
    const st = await chrome.storage.local.get(['rsHidden', 'rsStolen', 'checkNext', 'ppSocialUnhid']);
    const shown = (await FC.newShown()).some(c => c.url === st.checkNext);
    const docs = await RS_DB.get('handles', 'docs');
    const file = await (await (await docs.getFileHandle('hidden-sites.txt')).getFile()).text();
    return { hid: st.rsHidden.includes('typed-by-hand.com'), x: st.rsHidden.includes('x.com'), unhid: (st.ppSocialUnhid || []).includes('x.com'), xFile: /^x\.com$/m.test(file), stolen: st.rsStolen.includes(st.checkNext), shown, is: !!RS_SITE.entryFor('typed-by-hand.com', 'https://typed-by-hand.com/a', RS_LISTS.hidden) };
  });
  ok(hand.hid && hand.is, 'a site typed into hidden-sites.txt by hand is hidden when the next page opens');
  ok(!hand.x && hand.unhid && !hand.xFile, 'a whole social site typed into the file is still taken out again');
  ok(hand.stolen && !hand.shown, 'a link typed into stolen-links.txt by hand counts when the next page opens');
  // Hiding a site in PageProof still reaches the file and the next page.
  await page.evaluate(async () => { await RS_LISTS.load(); await RS_LISTS.add('hidden', 'hidden-in-app.com'); });
  await open('home');
  const app = await page.evaluate(async () => {
    await RS_LISTS.load();
    const docs = await RS_DB.get('handles', 'docs');
    const file = await (await (await docs.getFileHandle('hidden-sites.txt')).getFile()).text();
    return { list: RS_LISTS.hidden.includes('hidden-in-app.com') && RS_LISTS.hidden.includes('typed-by-hand.com'), file: /^hidden-in-app\.com$/m.test(file) };
  });
  ok(app.list && app.file, 'a site hidden in PageProof is in the list, in the file and on the next page');
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await ctx.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
