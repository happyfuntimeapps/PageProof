// Checks for 2026-12-10 (Ben: an X post in Copies found said "This post is from a suspended
// account"): each X post copy is asked once (X's public embed answer) whether it is still up.
// Suspended or deleted: a New copy is hidden and listed in Set aside, an answered one is only
// tagged, a Stolen one is never hidden. A hiccup or a 404 the oEmbed answer doesn't back up never
// hides a post. Pretend answers only (the real X is never asked).
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 20;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const TOMB = t => JSON.stringify({ __typename: 'TweetTombstone', tombstone: { text: { text: t } } });
  const asked = [];
  // tweet ids: 1001 suspended, 1002 deleted (tombstone), 1003 up, 1004 404 + oEmbed 404,
  // 1005 404 but oEmbed fine (a hiccup), 1006 server error, 1007 suspended but Stolen,
  // 1008 suspended but Licensed, 1009 age-restricted (left alone)
  await ctx.route(/^https:\/\/cdn\.syndication\.twimg\.com\//, route => {
    const id = String(new URL(route.request().url()).searchParams.get('id')).replace(/^21022075625777/, ''); asked.push(id);
    const json = b => route.fulfill({ status: 200, contentType: 'application/json', body: b });
    if (id === '1001' || id === '1007' || id === '1008') return json(TOMB('This post is from a suspended account. Learn more'));
    if (id === '1002') return json(TOMB('This Post was deleted by the Post author. Learn more'));
    if (id === '1003') return json(JSON.stringify({ __typename: 'Tweet', id_str: id, text: 'hi' }));
    if (id === '1009') return json(TOMB('Age-restricted adult content. Learn more'));
    if (id === '1006') return route.fulfill({ status: 500, body: 'oops' });
    return route.fulfill({ status: 404, contentType: 'text/html', body: 'Nothing to see here' });
  });
  await ctx.route(/^https:\/\/publish\.twitter\.com\//, route => {
    const u = decodeURIComponent(route.request().url());
    return /\/210220756257771004/.test(u) ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, contentType: 'application/json', body: '{"html":"<p>hi</p>"}' });
  });
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1200);
  await seed(app); await app.reload(); await app.waitForTimeout(1000);

  const r = await app.evaluate(async () => {
    const p = (await FC.allCopies())[0].photo;
    const day = d => new Date(Date.now() - d * 864e5).toISOString();
    const mk = (n, extra = {}) => ({ id: 'x' + n, photo: p, client: '', url: 'https://x.com/someone' + n + '/status/21022075625777' + (1000 + n), key: 'kx' + n, site: 'x.com', use: 'social', title: '', thumb: '', img: '', engines: ['google'], pct: 92, tiles: 40, match: 'same', firstSeen: day(1), lastSeen: day(1), times: 1, by: 'Keep searching', status: 'new', online: 'up', ...extra });
    const xs = [1, 2, 3, 4, 5, 6].map(n => mk(n)).concat([mk(7, { status: 'stolen' }), mk(8, { status: 'licensed' }), mk(9)]);
    await FC.DB.putMany('copies', xs);
    const out = {};
    out.ids = [PP_SOCIAL.xIdOf('https://twitter.com/a/status/12345'), PP_SOCIAL.xIdOf('https://x.com/a'), PP_SOCIAL.xIdOf('https://www.x.com/a/status/987654?s=20')].join(',');
    globalThis.PP_SWEEP_ON = true;
    for (let i = 0; i < 100 && XSWEEP_BUSY; i++) await new Promise(r => setTimeout(r, 100));
    out.n = await xSweep((await FC.allCopies()).filter(c => /^x\d$/.test(c.id)));
    for (const c of xs) { const cc = await FC.DB.get('copies', c.id); out[c.id] = [cc.status, cc.xGone ? cc.xGone.k : '', cc.xChk ? cc.xChk.state : ''].join('/'); }
    out.again = await xSweep((await FC.allCopies()).filter(c => /^x\d$/.test(c.id)));
    const all = await FC.allCopies(), marks = FC.spamMarks(all), by = id => all.find(c => c.id === id);
    out.marks = ['x1', 'x2', 'x3', 'x7', 'x8'].map(id => (marks.get(id) || ['-'])[0]).join('|');
    out.aside = ['x1', 'x2', 'x3', 'x7', 'x8'].map(id => (PP_ASIDE.asideOf(by(id), marks.get(id) || null) || {}).label || '-').join('|');
    for (const id of ['x1', 'x7', 'x8']) { const c = by(id); c.spam = marks.get(id) || null; out["tag" + id] = (xGoneTag(c) + spamTag(c)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
    // a week later the post is up again (account back): the tag goes
    const c1 = await FC.DB.get('copies', 'x1'); c1.xChk.at = day(8); c1.url = 'https://x.com/someone3/status/210220756257771003'; await FC.DB.put('copies', c1);
    await xSweep((await FC.allCopies()).filter(c => c.id === 'x1'));
    out.back = !(await FC.DB.get('copies', 'x1')).xGone;
    return out;
  });
  ok(r.ids === '12345,,987654', 'post numbers read from x.com and twitter.com links, none from an account page (' + r.ids + ')');
  ok(r.x1 === 'new/suspended/suspended', 'suspended account: marked, nothing answered (' + r.x1 + ')');
  ok(r.x2 === 'new/deleted/deleted', 'deleted post: marked (' + r.x2 + ')');
  ok(r.x3 === 'new//up', 'post still up: left alone (' + r.x3 + ')');
  ok(r.x4 === 'new/deleted/deleted', '"not found" that the oEmbed answer backs up: deleted (' + r.x4 + ')');
  ok(r.x5 === 'new//unknown' && r.x6 === 'new//unknown', 'a 404 the oEmbed answer does not back up, or a server error: never hidden (' + r.x5 + ', ' + r.x6 + ')');
  ok(r.x9 === 'new//unknown', 'other X notices (age-restricted): left alone (' + r.x9 + ')');
  ok(r.x7 === 'stolen/suspended/suspended' && r.x8 === 'licensed/suspended/suspended', 'answered copies are tagged, answers unchanged (' + r.x7 + ', ' + r.x8 + ')');
  ok(r.n === 5 && r.again === 0, 'five changed, nothing asked again the same week (' + r.n + ', ' + r.again + ')');
  ok(r.marks === 'The X account was suspended|The X post was deleted|-|-|The X account was suspended', 'New suspended/deleted copies are hidden with the spam blogs, Stolen never (' + r.marks + ')');
  ok(r.aside === 'Account suspended|Post deleted|-|-|-', 'Set aside lists them as Account suspended / Post deleted (' + r.aside + ')');
  ok(/Account suspended/.test(r.tagx1) && /Account suspended/.test(r.tagx7) && !/Spam blog/.test(r.tagx1 + r.tagx8), 'rows show an Account suspended tag, Stolen too (' + r.tagx7 + ')');
  ok(r.back, 'a post that is up again a week later loses the tag');

  // the details panel says it in words, and the row says nothing about "Not in the post"
  const t = await app.evaluate(async () => {
    const c = (await FC.allCopies()).find(x => x.id === 'x2');
    c.postChk = { v: 2, state: 'notSeen' };
    return { nip: notInPost(c) };
  });
  ok(t.nip === false, 'a deleted post is not also called "Not in the post"');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
