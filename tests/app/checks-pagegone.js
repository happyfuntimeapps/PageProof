// Checks for 2026-12-02 (Ben: copies whose page is a 404, or a scraper page that never showed the
// photo, often "Shown from another site"): a search reads their page once when the picture lives
// on another website; 404, 410 and "Page not found" pages are thrown out; Copies found reads each
// new website copy's page once (Page gone tag, Not on their page -> Removed); the new bad-site
// lists (adult, dangerous, gambling or dating). Pretend sites only (the internet is never used).
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 40;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await page.goto(url('revsearch.html?job=none')); await page.waitForTimeout(800);

  const pics = await page.evaluate(async () => {
    const draw = async seedN => { let s = seedN; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const cv = new OffscreenCanvas(800, 600), g = cv.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 800, 600); for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${rnd() * 360},70%,${25 + rnd() * 50}%)`; g.fillRect(rnd() * 800, rnd() * 600, 8 + rnd() * 50, 8 + rnd() * 50); } return cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); };
    const b64 = async b => btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer())));
    const ours = await draw(7), other = await draw(99);
    window.__ours = ours;
    return { ours: await b64(ours), other: await b64(other) };
  });
  const IMG = { ours: Buffer.from(pics.ours, 'base64'), other: Buffer.from(pics.other, 'base64') };
  const html = (body, title = 'A story') => `<html><head><title>${title}</title></head><body>${body}</body></html>`;
  const PAGES = {
    '/gone404': [404, html('<h1>Oops! Page not found</h1>', 'Page not found')],
    '/gone410': [410, html('gone')],
    '/soft404': [200, html('<h1>404</h1><p>Oops! Page not found</p><a href="/">Return to home</a>', 'Page not found – Scraper')],
    '/names-it': [200, html('<article><h1>Big story</h1><p>a</p><p>b</p><img src="https://bigpaper.example/wp-content/uploads/2025/10/100325presser8RMJPEG-e1759519725465.jpg?w=800"></article>')],
    '/own-copy': [200, html('<article><h1>Big story</h1><p>a</p><p>b</p><img src="/img/ours.jpg" width="800" height="600"></article>')],
    '/other-pic': [200, html('<article><h1>Big story</h1><p>a</p><p>b</p><img src="/img/other.jpg" width="800" height="600"></article>')],
    '/blocked': [403, html('no')],
    '/missing-hiker': [200, html('<article><h1>Missing hiker not found after search</h1><p>a</p><p>b</p><img src="/img/other.jpg" width="800" height="600"></article>', 'Missing hiker not found after search')],
  };
  await ctx.route(/^https:\/\/(scraper\.example|copier\.example|locked\.example|bigpaper\.example)\//, route => {
    const u = new URL(route.request().url());
    if (/ours\.jpg|100325presser/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'image/jpeg', body: IMG.ours });
    if (/other\.jpg/.test(u.pathname)) return route.fulfill({ status: 200, contentType: 'image/jpeg', body: IMG.other });
    const p = PAGES[u.pathname];
    return route.fulfill({ status: p ? p[0] : 404, contentType: 'text/html', body: p ? p[1] : 'no' });
  });

  // ---- 1. a search: the picture lives on another website (bigpaper), the page is the scraper's
  const r = await page.evaluate(async () => {
    job = { id: 't', pics: [{ i: 0, name: 'ours.jpg', blob: __ours, links: [], runs: {} }], engines: ['yandex'] };
    const IMG = 'https://bigpaper.example/wp-content%2Fuploads%2F2025%2F10%2F100325presser8RMJPEG-e1759519725465.jpg?quality%3D90';
    const mk = path => ({ url: 'https://scraper.example' + path, key: path, site: 'scraper.example', pic: 0, title: '', thumb: '', img: IMG, engines: ['yandex'] });
    const out = {};
    for (const path of ['/gone404', '/gone410', '/soft404', '/names-it', '/own-copy', '/other-pic', '/blocked']) {
      const l = mk(path);
      await scoreLink(l);
      if (l.from !== 'preview' && embeddedPic(l)) l.evNeed = 1;
      const before = verdict(l);
      if (needsEmbed(l)) await embedCheck(l);
      out[path] = [before, verdict(l), l.onPage || ''];
    }
    // the picture on the page's own website is not "another site": nothing extra is read
    const own = { url: 'https://bigpaper.example/story', site: 'bigpaper.example', img: IMG };
    out.own = embeddedPic(own);
    out.keys = [picKey(IMG), picKey('https://scraper.example/wp-content/uploads/2025/11/Some-Story-768x512.webp'), picKey('https://x.example/image.jpg')];
    out.saved = SAVE_FIELDS.includes('evNeed') && SAVE_FIELDS.includes('ev');
    return out;
  });
  ok(r['/gone404'][0] === 'pending' && r['/gone404'][1] === 'no', 'picture on another site, page answers 404: waits for the page, then thrown out (' + r['/gone404'].join(' ') + ')');
  ok(r['/gone410'][1] === 'no', 'page answers 410 (gone): thrown out (' + r['/gone410'].join(' ') + ')');
  ok(r['/soft404'][1] === 'no', '"Page not found" page that answers OK: thrown out (' + r['/soft404'].join(' ') + ')');
  ok(r['/names-it'][1] === 'same' && r['/names-it'][2] === 'seen', 'page whose code names the picture\'s file: kept (' + r['/names-it'].join(' ') + ')');
  ok(r['/own-copy'][1] === 'same' && r['/own-copy'][2] === 'seen', 'page showing the photo from its own server: kept (' + r['/own-copy'].join(' ') + ')');
  ok(r['/other-pic'][1] === 'no' && r['/other-pic'][2] === 'notSeen', 'page whose pictures are all another photo: thrown out (' + r['/other-pic'].join(' ') + ')');
  ok(r['/blocked'][1] === 'same' && r['/blocked'][2] === 'unknown', 'page that could not be read (403): kept as before (' + r['/blocked'].join(' ') + ')');
  ok(r.own === false, 'a picture on the page\'s own website is not "from another site"');
  ok(r.keys[0] === '100325presser8rmjpeg' && r.keys[1] === 'some-story' && r.keys[2] === '', 'the picture\'s file name is read without size endings (' + r.keys.join(', ') + ')');
  ok(r.saved, 'the page-check marks are saved with the link\'s scores');
  const sg = await page.evaluate(() => {
    const d = h => new DOMParser().parseFromString(h, 'text/html');
    return [softGone(d('<title>Page not found – X</title>')), softGone(d('<title>Missing hiker not found after search</title><h1>Missing hiker not found</h1>')), softGone(d('<title>Story</title><h1>404 Error</h1>')), softGone(d('<title>Story</title><article><h1>404 Media story</h1><p>a</p><p>b</p></article>'))].join(',');
  });
  ok(sg === 'true,false,true,false', '"Page not found" pages are told from real stories (' + sg + ')');

  // ---- 2. Copies found: each new website copy's page is read once
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR app', String(e.stack || e).slice(0, 600)); });
  const go = async h => { await app.goto(url('app.html#' + h)); await app.waitForTimeout(1300); };
  await go('help'); await seed(app); await app.reload(); await app.waitForTimeout(1000);
  const s = await app.evaluate(async b64 => {
    const p = (await FC.allCopies())[0].photo;
    const photo = await FC.DB.get('photos', p);
    const day = d => new Date(Date.now() - d * 864e5).toISOString();
    const IMG = 'https://bigpaper.example/wp-content/uploads/2025/10/100325presser8RMJPEG-e1759519725465.jpg';
    // (another pretend site than the search used: a 403 there made it rest, as it should)
    const mk = (id, path, extra = {}) => ({ id, photo: p, client: photo.client || '', url: (path === '/blocked' ? 'https://locked.example' : 'https://copier.example') + path, key: 'k' + id, site: path === '/blocked' ? 'locked.example' : 'copier.example', title: '', thumb: '', img: IMG, engines: ['yandex'], pct: 100, tiles: 40, match: 'same', w: 800, h: 600, firstSeen: day(0), lastSeen: day(0), times: 1, by: 'Keep searching', status: 'new', online: 'up', ...extra });
    const xs = [mk('g1', '/gone404'), mk('g2', '/soft404'), mk('g3', '/names-it'), mk('g4', '/other-pic'), mk('g5', '/blocked'), mk('g6', '/other-pic', { status: 'stolen' }), mk('g7', '/own-copy')];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = FC.useOf(c); }
    await FC.DB.putMany('copies', xs);
    const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
    window.ourBlob = async () => new Blob([bytes], { type: 'image/jpeg' });
    globalThis.PP_SWEEP_ON = true;
    for (let i = 0; i < 300 && PAGESWEEP_BUSY; i++) await new Promise(r => setTimeout(r, 200));   // the sweep Copies found started by itself
    const all = (await FC.allCopies()).filter(c => /^g\d$/.test(c.id));
    const n = await pageSweep(all, new Map([[p, photo]]));
    const out = { n, use: xs[0].use };
    for (const c of xs) { const cc = await FC.DB.get('copies', c.id); out[c.id] = [cc.status, cc.removedBy || '', cc.pageGone ? 'gone' : '', cc.pgChk || 0].join('/'); }
    const again = await pageSweep((await FC.allCopies()).filter(c => /^g\d$/.test(c.id)), new Map([[p, photo]]));
    out.again = again;
    const marks = FC.spamMarks(await FC.allCopies());
    out.tag = (marks.get('g1') || [])[0] === FC.PAGE_GONE_WHY && (marks.get('g2') || [])[0] === FC.PAGE_GONE_WHY && !marks.get('g3');
    return out;
  }, pics.ours);
  ok(s.use === 'embedded', 'the pretend copies are "Shown from another site"');
  ok(/^new\/\/gone\/2$/.test(s.g1) && /^new\/\/gone\/2$/.test(s.g2), '404 and "Page not found" pages get Page gone, nothing answered (' + s.g1 + ', ' + s.g2 + ')');
  ok(s.tag, 'Page gone copies are hidden with the spam blogs (Page gone tag)');
  ok(s.g3 === 'new///2' && s.g7 === 'new///2', 'page naming the picture, or showing the photo itself: left alone (' + s.g3 + ', ' + s.g7 + ')');
  ok(s.g4 === 'removed/pagecheck//2', 'page whose own pictures are another photo: moved to Removed (' + s.g4 + ')');
  ok(s.g5 === 'new///2', 'page that could not be read (blocked): left alone, and not read again (' + s.g5 + ')');
  ok(/^stolen\/\/\/0$/.test(s.g6), 'a Stolen copy is never touched (' + s.g6 + ')');
  ok(s.again === 0, 'pages already read are not read again');

  // ---- 3. the new bad-site lists
  const b = await app.evaluate(async () => {
    await PP_BAD.load({ 'blp-porn': '# Title: test\nadultvids.example\n', 'hagezi-nsfw': 'nsfw.example\n', 'hagezi-tif': 'cryptofake.example\n', 'ut1-gambling': 'bets.example\n', 'ut1-dating': 'flirt.example\n' });
    const sites = ['adultvids.example', 'www.nsfw.example', 'cryptofake.example', 'sub.cryptofake.example', 'bets.example', 'flirt.example', 'fine.example'];
    await PP_BAD.prepare(sites);
    return sites.map(x => (PP_BAD.of(x) || {}).label || '-').concat((PP_BAD.of('adultvids.example', 500) || {}).label || '-');
  });
  ok(b.join('|') === 'Known adult site|Known adult site|Known dangerous site|Known dangerous site|Gambling or dating site|Gambling or dating site|-|Known adult site', 'adult, dangerous and gambling or dating lists tag their sites, a big adult site too (' + b.join('|') + ')');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
