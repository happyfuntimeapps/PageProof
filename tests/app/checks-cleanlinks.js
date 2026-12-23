// 2026-12-03 (Ben): tracking tags a search site adds to a link (?utm_medium=organic&utm_source=
// yasmartcamera, yclid, gclid, fbclid, ved ...) come off before a copy is saved, so one page never
// shows twice. Tags that pick the content stay. Copies saved before are cleaned once and the same
// page joins into one row, keeping the answer (Stolen wins). The address the search site gave is
// kept as "Link as found". Pretend pages only.
const { start } = require('./h.js');
process.env.NP = 40; process.env.NC = 10;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1500);
  const c = await page.evaluate(() => [
    RS_UTIL.clean('https://mignews.com/news/a.html?utm_medium=organic&utm_source=yasmartcamera'),
    RS_UTIL.clean('https://x.example/a?id=5&yclid=123&p=2&gclid=z&fbclid=q'),
    RS_UTIL.clean('https://x.example/a?ved=2ahUK&ei=x&msclkid=1#:~:text=hello'),
    RS_UTIL.clean('https://x.example/a?story=9&page=2'),
    RS_UTIL.clean('https://x.example/#/route?x=1'),
    FC.cleanLink({ url: 'https://x.example/b?utm_source=fb', key: 'k' }),
  ]);
  ok(c[0] === 'https://mignews.com/news/a.html', 'utm tags come off: ' + c[0]);
  ok(c[1] === 'https://x.example/a?id=5&p=2', 'yclid, gclid, fbclid off, id and p kept: ' + c[1]);
  ok(c[2] === 'https://x.example/a', 'ved, ei, msclkid and #:~:text off: ' + c[2]);
  ok(c[3] === 'https://x.example/a?story=9&page=2' && c[4] === 'https://x.example/#/route?x=1', 'Content tags and page routes stay');
  ok(c[5].url === 'https://x.example/b' && c[5].orig === 'https://x.example/b?utm_source=fb', 'A cleaned link keeps the address the search site gave');

  const r = await page.evaluate(async () => {
    const p = (await FC.DB.all('photos')).find(x => x.hash);
    const now = new Date().toISOString();
    const mk = (u, st, first) => ({ id: p.id + '|' + u, photo: p.id, client: p.client, url: u, key: u, site: RS_SITE.of(u), title: '', engines: ['yandex'], pct: 90, match: 'same', firstSeen: first || now, lastSeen: now, times: 1, status: st, online: 'up' });
    const list = [
      mk('https://mig-test.example/news/story.html', 'new', '2026-12-02T10:00:00Z'),
      mk('https://mig-test.example/news/story.html?utm_medium=organic&utm_source=yasmartcamera', 'stolen', '2026-12-03T10:00:00Z'),
      mk('https://mig-test.example/news/other.html?yclid=55', 'new'),
      mk('https://mig-test.example/news/item?id=7&utm_source=x', 'new'),
      mk('https://mig-test.example/news/item?id=8', 'new'),
      mk('https://both-test.example/a?utm_source=1', 'stolen'), mk('https://both-test.example/a', 'licensed'),
    ];
    await FC.DB.putMany('copies', list);
    await FC.meta.set('urlClean', '');
    const res = await FC.cleanAddresses();
    const again = await FC.cleanAddresses();
    const left = (await FC.copiesOf(p.id)).filter(x => /(mig|both)-test/.test(x.url));
    const story = left.filter(x => /story/.test(x.url));
    return { res, again, n: left.length, story, urls: left.map(x => x.url).sort(), pk: story[0] && story[0].pk === FC.pageKey(story[0].url), id: p.id };
  });
  ok(r.story.length === 1 && r.story[0].status === 'stolen' && r.story[0].url === 'https://mig-test.example/news/story.html', 'Ben\'s example: the two addresses become one row, the Stolen answer kept, clean address');
  ok(r.story[0] && r.story[0].orig === 'https://mig-test.example/news/story.html?utm_medium=organic&utm_source=yasmartcamera' && r.story[0].firstSeen === '2026-12-02T10:00:00Z' && r.pk, 'It keeps the link as found and the earliest first-seen date');
  ok(r.urls.includes('https://mig-test.example/news/other.html') && r.urls.includes('https://mig-test.example/news/item?id=7') && r.urls.includes('https://mig-test.example/news/item?id=8'), 'Other copies are cleaned, id=7 and id=8 stay two pages');
  ok(r.urls.filter(u => /both-test/.test(u)).length === 2, 'A page answered both Stolen and Licensed is left as two rows');
  ok(r.res.cleaned === 4 && r.res.merged === 1 && r.again.cleaned === 0 && r.again.merged === 0, 'Runs once (' + JSON.stringify(r.res) + ')');

  // The copy window shows the link as found.
  await page.goto(url('app.html#found?filter=Stolen')); await page.waitForTimeout(1500);
  await page.fill('#ppSearch', 'mig-test'); await page.waitForTimeout(1200);
  await page.evaluate(() => { const row = document.querySelector('.frow[data-act="openrow"]'); if (row) row.click(); }); await page.waitForTimeout(1500);
  await page.click('.cp-more[data-v="sum"]'); await page.waitForTimeout(400);   // under More of Their copy
  const panel = await page.evaluate(() => document.body.innerText);
  ok(/Link as found/.test(panel) && /yasmartcamera/.test(panel), 'The copy window shows "Link as found" with the original address');
  // Stolen before links (Ben): an exact page on the list matches a found copy even with Yandex's
  // tracking tags, http vs https, www and the end slash, and that copy stays out of New and the number.
  const sb = await page.evaluate(async () => {
    const p = (await FC.DB.all('photos')).find(x => x.hash);
    const now = new Date().toISOString();
    const mk = (u, o) => ({ id: p.id + '|sb|' + u, photo: p.id, client: p.client, url: u, orig: o, key: u, site: RS_SITE.of(u), title: '', engines: ['yandex'], pct: 95, match: 'same', firstSeen: now, lastSeen: now, times: 1, status: 'new', online: 'up', country: FC.countryOf(RS_SITE.of(u)), use: 'copied' });
    const cl = FC.cleanLink({ url: 'https://pursued-test.example/news/story-1.html?utm_medium=organic&utm_source=yasmartcamera' });
    await FC.DB.putMany('copies', [mk(cl.url, cl.orig), mk('https://www.pursued-test.example/news/story-2/', ''), mk('https://pursued-test.example/news/story-3.html', '')]);
    await FC.touch('copies');
    const before = await FC.countNew();
    RS_STOLEN.items = ['http://www.pursued-test.example/news/story-1.html/', 'pursued-test.example/news/story-2?utm_source=x'];
    await RS_STOLEN.save();
    await new Promise(r => setTimeout(r, 300));
    return { before, after: await FC.countNew() };
  });
  ok(sb.after === sb.before - 2, 'The new-copies number leaves out the 2 pages already pursued (' + sb.before + ' -> ' + sb.after + ')');
  await page.goto(url('app.html#found?filter=New')); await page.waitForTimeout(1800);
  await page.evaluate(() => { state.fView = 'site'; state.fFilter = 'New'; });
  const ids = () => page.evaluate(() => LIST.map(x => (typeof x === 'string' ? x : x.id)).join(' '));
  await page.fill('#ppSearch', 'pursued-test'); await page.waitForTimeout(1200);
  let t = await ids();
  ok(!/story-1/.test(t) && !/story-2/.test(t) && /story-3/.test(t), 'New hides the two pursued pages and shows the third page on that site: ' + t);
  const known = await page.evaluate(() => FCD.copies.filter(c => /pursued-test/.test(c.url)).map(c => !!c.known).join());
  ok(known === 'true,true,false' || known.split(',').filter(x => x === 'true').length === 2, 'Both pursued pages count as Stolen before (' + known + ')');
  await page.click('.fltb'); await page.waitForTimeout(400); await page.click('.fwin input[data-v="known"]'); await page.waitForTimeout(900);
  t = await ids();
  ok(/story-1/.test(t) && /story-2/.test(t), 'Stolen before in the Filter window shows them again');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e); process.exit(1); });
