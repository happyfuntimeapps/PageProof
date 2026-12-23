// 2026-12-10 (Ben): an "Embed" tag on a copy whose page pulls the picture straight from another
// website (a scraper showing nypost.com's picture). Pictures on cloud hosting or an image service
// the site uses (CloudFront, S3, imgix, wp.com ...), on the site's own cdn, or with the site's own
// name in their address are the site's own copy: no tag.
const { start } = require('./h.js');
process.env.NP = 4; process.env.NC = 1;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  const CASES = [
    ['scraper.example', 'https://nypost.com/wp-content/uploads/2025/01/012225-family.jpg', 'embedded', 'nypost.com'],
    ['scraper.example', 'https://cdn.nypost.com/a.jpg', 'embedded', 'nypost.com'],
    ['scraper.example', 'https://i0.wp.com/nypost.com/wp-content/uploads/a.jpg', 'embedded', 'nypost.com'],
    ['harbornews.com', 'https://i0.wp.com/harbornews.com/wp-content/uploads/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://d1abc.cloudfront.net/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://bucket.s3.us-east-1.amazonaws.com/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://harbor.imgix.net/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://res.cloudinary.com/x/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://storage.googleapis.com/x/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://images.harbornews.com/a.jpg', 'copied', ''],
    ['nytimes.com', 'https://static01.nyt.com/images/a.jpg', 'copied', ''],
    ['bostonglobe.com', 'https://bostonglobe-prod.cdn.arcpublishing.com/a.jpg', 'copied', ''],
    ['harbornews.com', 'https://harborcdn.com/a.jpg', 'copied', ''],
  ];
  const r = await page.evaluate(cases => cases.map(([site, img]) => { const c = { site, url: 'https://' + site + '/p', img }; c.use = FC.useOf(c); return [c.use, FC.embedFrom(c)]; }), CASES);
  CASES.forEach(([site, img, use, from], i) => ok(r[i][0] === use && r[i][1] === from, `${site} with ${img}: ${r[i].join(' ')}`));
  // On Copies found: the scraper row has an Embed · nypost.com tag; the cloud-hosted one has none.
  const v = await page.evaluate(async () => {
    const pid = 'd:Test Client/2026/Q4/a.jpg', now = new Date().toISOString();
    await FC.DB.put('clients', { name: 'Test Client', searching: true, licensed: [], photos: 1 });
    await FC.DB.put('photos', { id: pid, client: 'Test Client', name: 'a.jpg', rel: '', searches: 1 });
    for (const c of await FC.allCopies()) await FC.DB.del('copies', c.id);
    const C = (site, img) => ({ id: pid + '|' + site, photo: pid, client: 'Test Client', url: 'https://' + site + '/p', key: site + '/p', site, img, thumb: '', engines: ['bing'], match: 'same', pct: 96, inl: 200, tiles: 60, str: 0.9, firstSeen: now, status: 'new' });
    await FC.DB.put('copies', C('scraperone.example', 'https://nypost.com/wp-content/uploads/a.jpg'));
    await FC.DB.put('copies', C('harbornews.com', 'https://d1abc.cloudfront.net/a.jpg'));
    location.hash = '#found'; await new Promise(r => setTimeout(r, 800)); FCD = null; await loadFC(); state.fTab = 'web'; state.fView = 'list'; state.open = ''; render(true);
    await new Promise(r => setTimeout(r, 800));
    const out = {};
    for (const r of document.querySelectorAll('.crow:not(.calmhdr)')) { const b = (r.closest('.sbox') || r).querySelector('.ssn'); if (b) out[b.textContent] = [...r.querySelectorAll('.l1 .tag'), ...(r.closest('.sbox') || r).querySelectorAll('.stg .tag')].map(t => t.textContent.trim()).join('|'); }
    return out;
  });
  ok(/Embed · nypost\.com/.test(v['scraperone.example'] || ''), 'the scraper row says Embed · nypost.com: ' + v['scraperone.example']);
  ok(v['harbornews.com'] !== undefined && !/Embed/.test(v['harbornews.com']), 'a picture on CloudFront has no Embed tag: ' + v['harbornews.com']);
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
