// Checks for 2026-12-16 (Ben: kanotie.com, an adult site, showed as a "Shown from another site"
// copy; picks 1, 2, 3): a page that is only a "Checking your browser" screen hides a copy whose
// picture lives on another website ("Hidden page"); adult signs on their page (adult label, age
// check, adult words) hide it as "Adult site"; sites on the adult and gambling lists are hidden
// too. Stolen copies are never hidden. Pretend sites only (the internet is never used).
const { start } = require('./h.js');
process.env.NP = 200; process.env.NC = 40;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const html = (body, title = 'A story', head = '') => `<html><head><title>${title}</title>${head}</head><body>${body}</body></html>`;
  const STORY = '<article><h1>Big story</h1><p>' + 'Words of a real story. '.repeat(40) + '</p><p>b</p><img src="/img/x.jpg" width="800" height="600"></article>';
  const PAGES = {
    '/mat6ube': [200, html('<h1>Checking your browser</h1><p>This takes a moment and happens only once. Please wait…</p><noscript>JavaScript is required to access this site.</noscript>', 'Checking your browser…', '<meta name="robots" content="noindex, nofollow">')],
    '/cf': [403, html('<h1>Just a moment...</h1><p>Enable JavaScript and cookies to continue</p>', 'Just a moment...')],
    '/rta': [200, html(STORY, 'Hot clips', '<meta name="rating" content="RTA-5042-1996-1400-1577-RTA">')],
    '/agegate': [200, html('<div class="age-gate"><h2>Are you 18 or older?</h2><button>I am 18 or older</button><button>Leave</button></div>' + STORY, 'Welcome')],
    '/words': [200, html(STORY, 'Free porn videos and XXX clips', '<meta name="description" content="nsfw tube">')],
    '/news': [200, html(STORY, 'Porn star sues over leaked photo', '<meta name="description" content="A court story about age verification laws">')],
    '/plain': [200, html(STORY, 'Big story')],
  };
  await ctx.route(/^https:\/\/(cloaked\.example|adultish\.example|newsy\.example|listed\.example|betsite\.example)\//, route => {
    const u = new URL(route.request().url());
    if (/\.jpg$/.test(u.pathname)) return route.fulfill({ status: 404, body: '' });
    const p = PAGES[u.pathname];
    return route.fulfill({ status: p ? p[0] : 404, contentType: 'text/html', body: p ? p[1] : 'no' });
  });
  const app = await ctx.newPage();
  app.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e.stack || e).slice(0, 600)); });
  await app.goto(url('app.html#help')); await app.waitForTimeout(1300);
  await seed(app); await app.reload(); await app.waitForTimeout(1000);

  // ---- 1. the page reader's two new answers
  const r = await app.evaluate(() => {
    const d = h => new DOMParser().parseFromString(h, 'text/html');
    const art = '<article><h1>Big story</h1><p>' + 'Words of a real story. '.repeat(40) + '</p><img src="https://x.example/a.jpg" width="800" height="600"></article>';
    return {
      wall: [PP_CHECKS.wallPage(d('<title>Checking your browser…</title><h1>Checking your browser</h1><p>Please wait…</p>')), PP_CHECKS.wallPage(d('<title>Just a moment...</title><p>Enable JavaScript and cookies to continue</p>')), PP_CHECKS.wallPage(d('<title>Please wait for the vote count</title>' + art)), PP_CHECKS.wallPage(d('<title>Story</title><p>Hello</p>'))].join(','),
      adult: [PP_CHECKS.adultSigns(d('<title>Clips</title>'), '<meta name="rating" content="RTA-5042-1996-1400-1577-RTA">').length, PP_CHECKS.adultSigns(d('<h2>Are you 18 or older?</h2><button>Enter</button>'), '').length, PP_CHECKS.adultSigns(d('<title>Free porn videos, XXX</title>'), '').length,
        PP_CHECKS.adultSigns(d('<title>Porn star sues over leaked photo</title><meta name="description" content="age verification laws">'), '').length, PP_CHECKS.adultSigns(d('<title>Big story</title>' + art), '').length].join(','),
    };
  });
  ok(r.wall === 'true,true,false,false', '"Checking your browser" screens are told from real pages (' + r.wall + ')');
  ok(r.adult === '1,1,1,0,0', 'adult label, age check and two adult words count; a news headline with one such word does not (' + r.adult + ')');

  // ---- 2. Copies found reads each new copy's page once and hides what it should
  const s = await app.evaluate(async () => {
    await PP_BAD.load({ 'blp-porn': 'listed.example\n', 'ut1-gambling': 'betsite.example\n' });
    const p = (await FC.allCopies())[0].photo, photo = await FC.DB.get('photos', p);
    const now = new Date().toISOString();
    const IMG = 'https://bigpaper.example/wp-content/uploads/2025/10/Some-Photo-Name.jpg';
    const mk = (id, site, path, extra = {}) => ({ id, photo: p, client: photo.client || '', url: 'https://' + site + path, key: 'k' + id, site, title: '', thumb: '', img: IMG, engines: ['yandex'], pct: 100, tiles: 40, match: 'same', w: 800, h: 600, firstSeen: now, lastSeen: now, times: 1, by: 'Keep searching', status: 'new', online: 'up', ...extra });
    const xs = [mk('a1', 'cloaked.example', '/mat6ube'), mk('a2', 'cloaked.example', '/cf'), mk('a3', 'adultish.example', '/rta'), mk('a4', 'adultish.example', '/agegate'), mk('a5', 'adultish.example', '/words'),
      mk('a6', 'newsy.example', '/news'), mk('a7', 'newsy.example', '/plain'), mk('a8', 'adultish.example', '/rta', { status: 'stolen' }), mk('a9', 'listed.example', '/plain'), mk('b1', 'betsite.example', '/plain'), mk('b2', 'listed.example', '/plain', { status: 'stolen' }),
      mk('b3', 'newsy.example', '/mat6ube', { img: 'https://newsy.example/uploads/Some-Photo-Name.jpg' })];
    for (const c of xs) { c.country = FC.countryOf(c.site); c.use = FC.useOf(c); }
    await FC.DB.putMany('copies', xs);
    globalThis.PP_SWEEP_ON = true;
    for (let i = 0; i < 300 && PAGESWEEP_BUSY; i++) await new Promise(r => setTimeout(r, 200));
    const ids = new Set(xs.map(c => c.id));
    await pageSweep((await FC.allCopies()).filter(c => ids.has(c.id)), new Map([[p, photo]]));
    const every = await FC.allCopies();
    await PP_BAD.prepare(every.map(c => c.site));
    const marks = FC.spamMarks(every.filter(c => ids.has(c.id)).map(c => ({ ...c })));
    const out = { use: xs[0].use + '/' + xs[11].use };
    for (const c of xs) { const cc = await FC.DB.get('copies', c.id); out[c.id] = (marks.get(c.id) || ['-'])[0] + '|' + (cc.pageWall ? 'wall' : '') + (cc.pageAdult ? 'adult' : '') + '|' + cc.status; }
    const cOf = id => ({ ...every.find(c => c.id === id), spam: marks.get(id) });
    out.tags = [spamTag(cOf('a1')), spamTag(cOf('a3')), spamTag(cOf('a9'))].map(t => (t.match(/>([^<]+)</) || [])[1] || '-').join(',');
    const aside = (await PP_ASIDE.asideList()).filter(x => ids.has(x.c.id)).map(x => x.c.id + ':' + x.k).sort().join(',');
    out.aside = aside;
    out.W = FC.WALL_WHY; out.A = FC.ADULT_WHY; out.LA = FC.LIST_ADULT_WHY; out.LG = FC.LIST_GAMBLE_WHY;
    return out;
  });
  const W = s.W, A = s.A;
  ok(s.use.startsWith('embedded/') && !/embedded$/.test(s.use.split('/')[1]), 'the pretend copies are "Shown from another site" (and one from its own site: ' + s.use + ')');
  ok(s.a1 === W + '|wall|new' && s.a2 === W + '|wall|new', '"Checking your browser" page (also a 403 one), photo from another site: hidden as Hidden page, nothing answered (' + s.a1 + ' / ' + s.a2 + ')');
  ok(s.b3 === '-||new', 'the same screen on a site that holds the picture itself: left alone (' + s.b3 + ')');
  ok(s.a3 === A + '|adult|new' && s.a4 === A + '|adult|new' && s.a5 === A + '|adult|new', 'adult label, age check, adult words: hidden as Adult site (' + [s.a3, s.a4, s.a5].join(' / ') + ')');
  ok(s.a6 === '-||new' && s.a7 === '-||new', 'a news story with one adult word in its headline, and a plain page: left alone (' + s.a6 + ' / ' + s.a7 + ')');
  ok(s.a8 === '-||stolen' && s.b2 === '-||stolen', 'Stolen copies are never read again or hidden (' + s.a8 + ' / ' + s.b2 + ')');
  ok(s.a9 === s.LA + '||new' && s.b1 === s.LG + '||new', 'sites on the adult and gambling lists are hidden too (' + s.a9 + ' / ' + s.b1 + ')');
  ok(s.tags === 'Hidden page,Adult site,-', 'tags: grey Hidden page, red Adult site, list sites keep their own red tag (' + s.tags + ')');
  ok(/a1:wall/.test(s.aside) && /a3:adult/.test(s.aside) && /a9:adult/.test(s.aside) && /b1:gamble/.test(s.aside), 'Set aside says why (' + s.aside + ')');

  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
