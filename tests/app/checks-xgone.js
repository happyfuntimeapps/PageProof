// Checks for 2026-12-10 (Ben: an X post in Copies found said "This post is from a suspended
// account") and 2026-12-29 (X closed the answer it read): each New or Check later X post copy is asked
// whether it is still up (X's public oEmbed answer). A post X can't find is opened in a quiet tab, and
// X's own words decide: suspended or deleted. A New copy is then hidden and listed in Set aside.
// Stolen and other answered copies are never asked. Other words, a sign-in page or a hiccup never
// hide a post. Pretend answers only (the real X is never asked).
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 20;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const asked = [], opened = [];
  // post ids: 1001 suspended, 1002 and 1004 deleted, 1003 up, 1005 X can't find it but its page wants a
  // sign-in, 1006 server error, 1007 Stolen, 1008 Licensed, 1009 X can't find it: age-restricted
  const idIn = u => (/status\/21022075625777(\d+)/.exec(decodeURIComponent(u)) || [])[1] || '';
  await ctx.route(/^https:\/\/cdn\.syndication\.twimg\.com\//, route => { fails++; console.log('FAIL the closed X answer is still asked'); route.fulfill({ status: 403, body: '' }); });
  await ctx.route(/^https:\/\/publish\.(twitter|x)\.com\//, route => {
    const id = idIn(route.request().url()); asked.push(id);
    if (id === '1003') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: 'https://x.com/someone3/status/21022075625777' + id, author_url: 'https://x.com/someone3', author_name: 'S', html: '<p>hi</p>' }) });
    if (id === '1006') return route.fulfill({ status: 500, body: 'oops' });
    return route.fulfill({ status: 404, contentType: 'text/html', body: 'Nothing to see here' });
  });
  // The post's page, served on this computer: the quiet tab is sent here instead of to X.
  const srv = require('http').createServer((q, r) => {
    const id = idIn(q.url); if (id) opened.push(id);
    const say = { 1001: 'This post is from a suspended account. Learn more', 1002: 'Hmm...this page doesn\u2019t exist. Try searching for something else.', 1004: 'Hmm...this page doesn\u2019t exist. Try searching for something else.', 1005: 'Log in or sign up for X', 1009: 'Age-restricted adult content. Learn more' }[id] || '';
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end('<!doctype html><main>' + say + '</main>');
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const LOCAL = 'http://127.0.0.1:' + srv.address().port + '/?u=';
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1200);
  await seed(app); await app.reload(); await app.waitForTimeout(1000);

  const r = await app.evaluate(async LOCAL => {
    const p = (await FC.allCopies())[0].photo;
    const day = d => new Date(Date.now() - d * 864e5).toISOString();
    const mk = (n, extra = {}) => ({ id: 'x' + n, photo: p, client: '', url: 'https://x.com/someone' + n + '/status/21022075625777' + (1000 + n), key: 'kx' + n, site: 'x.com', use: 'social', title: '', thumb: '', img: '', engines: ['google'], pct: 92, tiles: 40, match: 'same', firstSeen: day(1), lastSeen: day(1), times: 1, by: 'Keep searching', status: 'new', online: 'up', ...extra });
    const xs = [1, 2, 3, 4, 5, 6].map(n => mk(n)).concat([mk(7, { status: 'stolen' }), mk(8, { status: 'licensed' }), mk(9)]);
    await FC.DB.putMany('copies', xs);
    const out = {};
    out.ids = [PP_SOCIAL.xIdOf('https://twitter.com/a/status/12345'), PP_SOCIAL.xIdOf('https://x.com/a'), PP_SOCIAL.xIdOf('https://www.x.com/a/status/987654?s=20')].join(',');
    globalThis.PP_SWEEP_ON = true; globalThis.PP_SITE_GAP = 0; globalThis.PP_XLOOK_MS = 150;
    await api.storage.local.set({ fcAcctLimits: {} });
    FC.quietOK = async () => ({ ok: true });
    const openQ = PP_SOCIAL.openQuiet; PP_SOCIAL.openQuiet = u => openQ(LOCAL + encodeURIComponent(u));
    for (let i = 0; i < 100 && XSWEEP_BUSY; i++) await new Promise(r => setTimeout(r, 100));
    out.n = await xSweep((await FC.allCopies()).filter(c => /^x\d$/.test(c.id)));
    for (const c of xs) { const cc = await FC.DB.get('copies', c.id); out[c.id] = [cc.status, cc.xGone ? cc.xGone.k : '', cc.xChk ? cc.xChk.state : ''].join('/'); }
    out.again = await xSweep((await FC.allCopies()).filter(c => /^x\d$/.test(c.id)));
    for (const [id, k] of [['x7', 'suspended'], ['x8', 'suspended']]) { const c = await FC.DB.get('copies', id); c.xGone = { k, at: day(20), said: '' }; await FC.DB.put('copies', c); }   // tags from before
    const all = await FC.allCopies(), marks = FC.spamMarks(all), by = id => all.find(c => c.id === id);
    out.marks = ['x1', 'x2', 'x3', 'x7', 'x8'].map(id => (marks.get(id) || ['-'])[0]).join('|');
    out.aside = ['x1', 'x2', 'x3', 'x7', 'x8'].map(id => (PP_ASIDE.asideOf(by(id), marks.get(id) || null) || {}).label || '-').join('|');
    for (const id of ['x1', 'x7', 'x8']) { const c = by(id); c.spam = marks.get(id) || null; out["tag" + id] = (xGoneTag(c) + spamTag(c)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
    // paused: only noted as missing, looked at after Resume
    const h = mk(11, { url: 'https://x.com/a/status/210220756257771001' }); h.id = 'xh'; await FC.DB.put('copies', h);
    const only = async () => (await FC.allCopies()).filter(c => c.id === 'xh');
    FC.quietOK = async () => ({ ok: false, why: 'paused' });
    await xSweep(await only()); const h1 = await FC.DB.get('copies', 'xh');
    FC.quietOK = async () => ({ ok: true }); h1.xChk.at = day(1); await FC.DB.put('copies', h1);
    await xSweep(await only()); const h2 = await FC.DB.get('copies', 'xh');
    out.held = h1.xChk.state + '/' + ((h1.xGone || {}).k || '') + '/' + ((h2.xGone || {}).k || '');
    const D = PP_REPORT.lastDays(1)[0];
    out.alarm = PP_SELF.readerAlerts({ [D]: { c: { 'rd.xup.x.n': 8, 'rd.xup.x.blank': 8 } } }).map(a => a[1]).join('|');
    // a week later the post is up again (account back): the tag goes
    const c1 = await FC.DB.get('copies', 'x1'); c1.xChk.at = day(8); c1.url = 'https://x.com/someone3/status/210220756257771003'; await FC.DB.put('copies', c1);
    await xSweep((await FC.allCopies()).filter(c => c.id === 'x1'));
    out.back = !(await FC.DB.get('copies', 'x1')).xGone;
    return out;
  }, LOCAL);
  ok(r.ids === '12345,,987654', 'post numbers read from x.com and twitter.com links, none from an account page (' + r.ids + ')');
  ok(r.x1 === 'new/suspended/suspended', 'suspended account: marked, nothing answered (' + r.x1 + ')');
  ok(r.x2 === 'new/deleted/deleted', 'deleted post: marked (' + r.x2 + ')');
  ok(r.x3 === 'new//up', 'post still up: left alone (' + r.x3 + ')');
  ok(r.x4 === 'new/deleted/deleted', 'a second deleted post: marked (' + r.x4 + ')');
  ok(r.x5 === 'new//unknown' && r.x6 === 'new//unknown', 'a sign-in page, or a server error: never hidden (' + r.x5 + ', ' + r.x6 + ')');
  ok(r.x9 === 'new//unknown', 'other X notices (age-restricted): left alone (' + r.x9 + ')');
  ok(r.x7 === 'stolen//' && r.x8 === 'licensed//' && !asked.some(n => n === '1007' || n === '1008'), 'Stolen and Licensed copies are never asked (' + r.x7 + ', ' + r.x8 + ')');
  ok(r.n === 3 && r.again === 0, 'three changed, nothing asked again the same week (' + r.n + ', ' + r.again + ')');
  ok(r.marks === 'The X account was suspended|The X post was deleted|-|-|The X account was suspended', 'New suspended/deleted copies are hidden with the spam blogs, Stolen never (' + r.marks + ')');
  ok(r.aside === 'Account suspended|Post deleted|-|-|-', 'Set aside lists them as Account suspended / Post deleted (' + r.aside + ')');
  ok(/Account suspended/.test(r.tagx1) && /Account suspended/.test(r.tagx7) && !/Spam blog/.test(r.tagx1 + r.tagx8), 'rows show an Account suspended tag, Stolen too (' + r.tagx7 + ')');
  ok(!opened.includes('1003') && !opened.includes('1006') && ['1001', '1002', '1004', '1005', '1009'].every(n => opened.includes(n)), 'only posts X cannot find are opened (' + opened.join(',') + ')');
  ok(r.held === 'missing//suspended', 'while quiet work is paused nothing is opened or hidden, then it is looked at (' + r.held + ')');
  ok(r.alarm.includes('still up'), 'X giving no clear answers raises an alarm (' + r.alarm + ')');
  ok(r.back, 'a post that is up again a week later loses the tag');

  // the details panel says it in words, and the row says nothing about "Not in the post"
  const t = await app.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.id === 'x2');
    c.postChk = { v: 2, state: 'notSeen' };
    return { nip: notInPost(c) };
  });
  ok(t.nip === false, 'a deleted post is not also called "Not in the post"');

  srv.close(); await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
