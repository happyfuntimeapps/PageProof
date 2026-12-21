// Checks for 4.94 hidden post dates (Ben's picks 1-10): LinkedIn, X and TikTok dates read from
// the post number, Facebook's date read from the post's own data (the one next to THIS post's
// number, never a comment's), dates that disagree are never used, the Posted column, the post
// card, the damages box, the portal card's Date of Infringement and Tools › Post date finder.
// Pretend pages and copies only; the quiet Facebook tab is stubbed (the network is never used).
const fs = require('fs');
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 60;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const LI = 'https://www.linkedin.com/feed/update/urn:li:activity:7302405936957806215/';   // 3 Mar 2025 19:14:07.512 UTC
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1700, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 900)); });
  const go = async h => { await page.goto(url('app.html#' + h)); await page.waitForTimeout(1300); };
  await go('help'); await seed(page); await page.reload(); await page.waitForTimeout(1000);

  // 1, 2: dates from the link.
  const L = await page.evaluate(() => ({
    li: PP_POSTDATE.fromLink('https://www.linkedin.com/feed/update/urn:li:activity:7302405936957806215/'),
    li2: PP_POSTDATE.fromLink('https://www.linkedin.com/posts/harbor-studio_spring-activity-7302405936957806215-AbCd?utm_source=share'),
    li3: PP_POSTDATE.fromLink('https://www.linkedin.com/feed/update/urn%3Ali%3Ashare%3A7302405936957806215'),
    x: PP_POSTDATE.fromLink('https://x.com/someone/status/1932438097228726371'),
    tt: PP_POSTDATE.fromLink('https://www.tiktok.com/@someone/video/7541169720813158477'),
    fb: PP_POSTDATE.fromLink('https://www.facebook.com/reel/1093847562019384'),
    junk: PP_POSTDATE.fromLink('https://www.linkedin.com/in/someone/'),
    vp: PP_POSTDATE.videoPage('https://www.facebook.com/reel/1093847562019384/'),
  }));
  const iso = o => o ? new Date(o.ms).toISOString() : 'none';
  ok(iso(L.li) === '2025-03-03T19:14:07.512Z' && iso(L.li2) === iso(L.li) && iso(L.li3) === iso(L.li), 'LinkedIn post, share and /posts/ links give the exact time (' + iso(L.li) + ')');
  ok(iso(L.x) === '2025-06-10T14:02:00.000Z' && iso(L.tt) === '2025-08-21T22:30:00.000Z', 'X and TikTok post numbers give their time (' + iso(L.x) + ', ' + iso(L.tt) + ')');
  ok(!L.fb && !L.junk, 'Facebook links and profile links give no date from the link');
  ok(L.vp === 'https://www.facebook.com/watch/?v=1093847562019384', 'A reel has a plain video page to try next (' + L.vp + ')');

  // 10: dates more than a day apart are never used until someone picks one.
  const C = await page.evaluate(() => {
    const a = { ms: Date.UTC(2025, 1, 12, 21, 41), from: 'data', how: 'data' }, b = { ms: Date.UTC(2025, 1, 15), from: 'tags', how: 'tag' }, c = { ms: Date.UTC(2025, 1, 12, 23), from: 'video', how: 'video' };
    return { bad: PP_POSTDATE.combine([a, b]), pick: PP_POSTDATE.combine([a, b], 'tags'), two: PP_POSTDATE.combine([a, c]) };
  });
  ok(C.bad.disagree && C.bad.ms === null && C.pick.ms === Date.UTC(2025, 1, 15) && C.pick.picked, 'Dates 3 days apart: none used, until one is picked');
  ok(!C.two.disagree && C.two.ways === 2 && C.two.from === 'data', 'Two sources the same day agree: "checked 2 ways", post data first');

  // 3: the Facebook reader inside a pretend reel page. Facebook's data holds many dates (comments,
  // other reels); only the one next to this reel's own number counts.
  const src = fs.readFileSync(require('path').resolve(__dirname, '../../extension/postdate.js'), 'utf8');
  const pad = 'x'.repeat(4000);
  await ctx.route('https://www.facebook.com/reel/1093847562019384', r => r.fulfill({ status: 200, contentType: 'text/html', body: `<html><body><div role="main">Reel</div>
    <script type="application/json">{"comment":{"id":"555","creation_time":1600000000}}${pad}{"video":{"id":"1093847562019384","owner":{"name":"Page"},"creation_time":1739396460}}${pad}{"other_reel":{"id":"9988776655443322","creation_time":1700000000}}</script></body></html>` }));
  await ctx.route('https://www.facebook.com/reel/2222222222222222', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><script type="application/json">{"comment":{"creation_time":1600000000}}</script></body></html>' }));
  const tp = await ctx.newPage();
  await tp.goto('https://www.facebook.com/reel/1093847562019384'); await tp.addScriptTag({ content: src });
  const fb = await tp.evaluate(() => PP_POSTDATE.readHere());
  const d = fb.found.find(x => x.from === 'data');
  ok(d && d.ms === 1739396460000 && /creation_time 1739396460/.test(d.how), 'Facebook: the date next to this reel\'s number is read, not a comment\'s (' + (d ? new Date(d.ms).toISOString() : 'none') + ')');
  await tp.goto('https://www.facebook.com/reel/2222222222222222'); await tp.addScriptTag({ content: src });
  const fb2 = await tp.evaluate(() => PP_POSTDATE.readHere());
  ok(!fb2.found.length, 'Facebook data with no date next to the post: nothing is guessed');
  await tp.close();

  // Copies: a LinkedIn post (date from the link) and a Facebook reel (date found in a quiet tab).
  await page.evaluate(async () => {
    const p = (await FC.allCopies())[0].photo;
    const photo = await FC.DB.get('photos', p);
    const day = d => new Date(Date.now() - d * 864e5).toISOString();
    const mk = (id, u, extra = {}) => ({ id, photo: p, client: photo.client || '', url: u, key: RS_UTIL.key(u), site: RS_SITE.of(u), title: '', thumb: '', img: '', engines: ['google'], pct: 100, tiles: 40, match: 'same', w: 800, h: 600, firstSeen: day(0), lastSeen: day(0), times: 1, by: "today's 50", status: 'new', online: 'up', ...extra });
    const xs = [mk('pdli', 'https://www.linkedin.com/feed/update/urn:li:activity:7302405936957806215/'), mk('pdfb', 'https://www.facebook.com/reel/1093847562019384', { status: 'stolen' })];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = 'social'; }
    await FC.DB.putMany('copies', xs);
    // The quiet tab: the reel page holds no date, its video page does (pick 4).
    PP_SOCIAL.openQuiet = async u => ({ id: u });
    PP_SOCIAL.closeQuiet = () => {};
    FC.quietOK = async () => ({ ok: true });
    api.scripting.executeScript = async ({ target, files }) => files ? [{ result: true }] : [{ result: { at: new Date().toISOString(), found: /watch/.test(target.tabId) ? [{ ms: 1739396460000, from: 'video', how: 'the video page\'s data (creation_time 1739396460)' }] : [] } }];
  });
  const f = await page.evaluate(async () => {
    FCD = null; await loadFC();
    const c = FCD.copies.find(x => x.id === 'pdfb');
    const r = await findPostDate(c);
    const cc = await FC.DB.get('copies', 'pdfb');
    return { ok: r && r.ok, ms: (PP_POSTDATE.ofCopy(cc) || {}).ms, from: (PP_POSTDATE.ofCopy(cc) || {}).from };
  });
  ok(f.ok && f.ms === 1739396460000 && f.from === 'video', 'Find the hidden date: reel page had none, its video page did, and the copy keeps it (' + JSON.stringify(f) + ')');

  // 7: the Posted column and the post card.
  await go('found');
  const v = await page.evaluate(async () => {
    FCD = null; state.fTab = 'social'; state.fFilter = 'All'; await loadFC(); await render(true); await new Promise(r => setTimeout(r, 500));
    const row = [...document.querySelectorAll('.frow')].find(r => r.dataset.v === 'pdli' || r.querySelector('[data-v="pdli"]'));
    const head = document.getElementById('colHead');
    state.open = 'pdli'; await render(true); await new Promise(r => setTimeout(r, 600));
    const dr = document.getElementById('drawer');
    return { head: head ? head.textContent : '', cell: row && row.querySelector('.cc-posted') ? row.querySelector('.cc-posted').textContent : '', dot: !!(row && row.querySelector('.cc-posted .pdh')), card: dr ? dr.textContent.replace(/\s+/g, ' ') : '' };
  });
  ok(/Posted/.test(v.head) && /Mar 3, 2025/.test(v.cell) && v.dot, 'Social media tab: Posted column shows "Mar 3, 2025" with the hidden-date dot (' + v.cell + ')');
  ok(/Posted March 3, 2025/.test(v.card) && /Hidden date/.test(v.card) && /LinkedIn hides this date/.test(v.card) && /post number/.test(v.card), 'The post card says when it went up, that LinkedIn hides it, and where it was read');

  // 8: damages and the portal card use their post date.
  const dm = await page.evaluate(async () => {
    const pub = { date: new Date(2025, 0, 10), from: 'the file name' };
    const r1 = PP_CHECKS.damages(pub, { va: 'VA 1-111-111' }, new Date(), { ms: Date.UTC(2025, 2, 3, 19) });
    const r2 = PP_CHECKS.damages(pub, null, new Date(2025, 0, 20), { ms: Date.UTC(2024, 11, 1) });
    const c = FCD.copies.find(x => x.id === 'pdfb');
    const v = await ntPortalValues(c, FCD.photos.get(c.photo), null);
    return { t1: r1.text, l2: r2.lvl, t2: r2.title, inf: v.infDate, why: v.infDateWhy };
  });
  ok(/Their post went up March 3, 2025/.test(dm.t1) && /on or before March 3, 2025/.test(dm.t1), 'Damages box names their post date and what to check on the certificate');
  ok(dm.l2 === 'warn' && /their post came first/.test(dm.t2), 'Their post before the client\'s publish date: "Check the dates"');
  ok(dm.inf === new Date(1739396460000).toLocaleDateString('en-US') && /video page/.test(dm.why), 'Portal card fills Date of Infringement from their post (' + dm.inf + ')');

  // 6: the evidence pack's Posted on rows.
  const ev = await page.evaluate(() => { const r = PP_POSTDATE.ofCopy(FCD.copies.find(x => x.id === 'pdli')); return PP_POSTDATE.long(r.ms) + ' | ' + PP_POSTDATE.said(r); });
  ok(/March 3, 2025/.test(ev) && /LinkedIn post number/.test(ev), 'Evidence wording: ' + ev);

  // 9: Tools › Post date finder.
  await go('tools');
  await page.click('#pdTile'); await page.waitForSelector('#pdtUrl');   // one card like the other tools since 2026-12-21; it opens in place
  await page.fill('#pdtUrl', LI); await page.waitForTimeout(200);
  const t1 = await page.textContent('#pdtRes');
  await page.fill('#pdtUrl', 'https://www.facebook.com/reel/1093847562019384'); await page.waitForTimeout(200);
  const t2 = await page.textContent('#pdtRes');
  ok(/LinkedIn post/.test(t1) && /March 3, 2025/.test(t1) && /Copy the date/.test(t1), 'Post date finder: a LinkedIn link shows its date at once');
  ok(/Facebook links hold no date/.test(t2) && /Find the date/.test(t2), 'Post date finder: a Facebook link offers to read it in a quiet tab');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
