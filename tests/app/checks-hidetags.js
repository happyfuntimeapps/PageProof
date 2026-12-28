// 2026-12-16 (Ben): "Need a filter option to remove embeds and or other tags we give copies found."
// Picks 1 Hide tags button, 2 hiding line, 3 click a row tag, 4 Hide embeds quick filter, 6 One at a
// time skips them, 7 keep hiding next time, 8 Social media keeps its own list, 9 the quick filter is
// called Embed and uses the row tag's rule. Stolen copies never hide.
const { start } = require('./h.js');
process.env.NP = 4; process.env.NC = 1;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const { ctx, url } = await start({ viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const pid = 'd:Test Client/2026/Q4/a.jpg', now = new Date().toISOString();
    await FC.DB.put('clients', { name: 'Test Client', searching: true, licensed: [], photos: 1 });
    await FC.DB.put('photos', { id: pid, client: 'Test Client', name: 'a.jpg', rel: '', searches: 1 });
    for (const c of await FC.allCopies()) await FC.DB.del('copies', c.id);
    const C = (site, img, status = 'new', use) => ({ id: pid + '|' + site, photo: pid, client: 'Test Client', url: 'https://' + site + '/p', key: site + '/p', site, img, thumb: '', engines: ['bing'], match: 'same', pct: 96, inl: 200, tiles: 60, str: 0.9, firstSeen: now, status, use });
    await FC.DB.put('copies', C('scraperone.com', 'https://nypost.com/wp-content/uploads/a.jpg'));
    await FC.DB.put('copies', C('scrapertwo.com', 'https://dailymail.co.uk/i/a.jpg'));
    await FC.DB.put('copies', C('stolenembed.com', 'https://nypost.com/wp-content/uploads/b.jpg', 'stolen'));
    await FC.DB.put('copies', Object.assign(C('harbornews.com', 'https://d1abc.cloudfront.net/a.jpg'), { match: 'maybe', pct: 62 }));
    await FC.DB.put('copies', C('shopsite.com', 'https://shopsite.com/a.jpg', 'new', 'shop'));
    // 2026-12-28: no publish date, registered 10 months after both copies went up = Actual Damages.
    const act = 'd:Test Client/VA 1-111-111 reg 7.25.18/rds_1.jpg', pf = { ok: true, sells: {}, ads: [], published: '2017-09-07T12:00:00Z' };
    await FC.DB.put('photos', { id: act, client: 'Test Client', name: 'rds_1.jpg', folder: 'Test Client/VA 1-111-111 reg 7.25.18', rel: '', searches: 1 });
    await FC.DB.put('copies', Object.assign(C('actualnew.com', 'https://actualnew.com/a.jpg'), { id: act + '|actualnew.com', photo: act, pf }));
    await FC.DB.put('copies', Object.assign(C('actualstolen.com', 'https://actualstolen.com/a.jpg', 'stolen'), { id: act + '|actualstolen.com', photo: act, pf }));
    await chrome.storage.local.remove('fcHideTags');
  });
  const go = async h => { await page.goto(url('app.html#' + h)); await page.reload(); await page.waitForTimeout(2500); };
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.sbox .ssn')].map(b => b.textContent).sort().join(','));
  await go('found');
  await page.evaluate(() => { state.fView = 'list'; render(true); }); await page.waitForTimeout(800);
  ok(/scraperone/.test(await rows()), 'embeds show to start: ' + await rows());
  // 9: the quick filter is called Embed, with the same count as the tags (2 new embeds).
  await page.click('.fltb'); await page.waitForTimeout(400);
  const q = await page.evaluate(() => [...document.querySelectorAll('.fwin .frw')].map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  ok(q.some(t => /^Embeds ?Only ?2$/.test(t)), 'Filter › Leave out has Embeds with their number and Only: ' + q.join(' | '));
  ok(!q.some(t => /Shown from another site/.test(t)), 'no "Shown from another site" quick filter');
  // 1: Leave out › Other tags lists the other tags with counts.
  await page.click('.fwin [data-act="fsetup"][data-v="tags"]'); await page.waitForTimeout(500);
  const menu = await page.evaluate(() => [...document.querySelectorAll('.fwset .fwtags label')].map(l => l.textContent.replace(/\s+/g, ' ').trim()));
  ok(menu.some(t => /^Maybe the same\s?1$/.test(t)), 'Hide tags menu: ' + menu.join(' | '));
  await page.click('.fwin input[data-act="qtoggle"][data-v="hideembed"]'); await page.waitForTimeout(900);
  let r = await rows();
  ok(!/scraperone|scrapertwo/.test(r) && /harbornews/.test(r) && /shopsite/.test(r), 'Embed ticked: embeds gone, others stay: ' + r);
  ok(await page.evaluate(() => !!document.getElementById('fltWin')), 'the Filter window stays open after a tick');
  ok(await page.evaluate(() => document.querySelector('.fwin [data-v="hideembed"]').checked), 'the box is ticked when embeds are left out');
  // 2: the line.
  const line = await page.evaluate(() => (document.querySelector('.outw') || {}).textContent.replace(/\s+/g, ' '));
  ok(/2 left out/.test(line) && /Embeds ?2/.test(line), 'the left out note counts them: ' + line);
  await page.keyboard.press('Escape');
  // Stolen embeds still show on Stolen.
  await page.evaluate(() => { state.fFilter = 'Stolen'; render(true); }); await page.waitForTimeout(800);
  ok(/stolenembed/.test(await rows()), 'a Stolen embed never hides');
  await page.evaluate(() => { state.fFilter = 'New'; render(true); }); await page.waitForTimeout(800);
  // Show them / Hide them again.
  await page.click('.outw > summary'); await page.click('.outrow[data-k="tags"] button'); await page.waitForTimeout(800);
  ok(/scraperone/.test(await rows()), 'Show them brings them back');
  if (!await page.evaluate(() => document.querySelector('.outw').open)) await page.click('.outw > summary');
  ok(/Nothing left out/.test(await page.textContent('.outsum')) && /Leave out again/.test(await page.textContent('.outrow[data-k="tags"]')), 'the note says nothing is left out and offers Leave out again');
  await page.click('.outrow[data-k="tags"] button'); await page.waitForTimeout(800);
  ok(!/scraperone/.test(await rows()), 'Hide them again');
  // 7: kept after a reload (keep is on to start).
  await go('found');
  await page.evaluate(() => { state.fView = 'list'; render(true); }); await page.waitForTimeout(800);
  ok(!/scraperone/.test(await rows()), 'still hidden after reopening (Keep hiding these next time)');
  // 8: Social media has its own list.
  ok(await page.evaluate(() => htList('social').length === 0 && htList('web')[0] === 'Embed'), 'Social media keeps its own list');
  // 4: the Hide embeds chip turns it off again.
  await page.click('.fltb'); await page.waitForTimeout(300); await page.click('.fwin input[data-v="hideembed"]'); await page.waitForTimeout(800); await page.keyboard.press('Escape');
  ok(/scraperone/.test(await rows()), 'Hide embeds quick filter off: embeds back');
  // 3: click the Embed tag on a row: menu, Hide every copy tagged Embed.
  await page.click('.frow .tag.tagbtn[data-v="Embed"]'); await page.waitForTimeout(300);
  const pop = await page.evaluate(() => (document.getElementById('htpop') || {}).textContent || '');
  ok(/Hide every copy tagged Embed/.test(pop) && /Show only copies tagged Embed/.test(pop), 'row tag menu: ' + pop.replace(/\s+/g, ' ').slice(0, 160));
  await page.click('#htpop [data-act="htonly"]'); await page.waitForTimeout(800);
  r = await rows();
  ok(/scraperone/.test(r) && !/harbornews|shopsite/.test(r), 'Show only copies tagged Embed: ' + r);
  await page.evaluate(() => { ACTS.unfilter('fOnlyTag'); }); await page.waitForTimeout(800);
  await page.click('.frow .tag.tagbtn[data-v="Embed"]'); await page.waitForTimeout(300);
  await page.click('#htpop [data-act="htadd"]'); await page.waitForTimeout(800);
  ok(!/scraper/.test(await rows()), 'Hide every copy tagged Embed from the row menu');
  // 7 off: not kept.
  await page.click('.fltb'); await page.waitForTimeout(300); await page.click('.fwin [data-act="fsetup"][data-v="tags"]'); await page.waitForTimeout(400);
  await page.click('.fwset input[data-act="htkeep"]'); await page.waitForTimeout(600);
  await go('found');
  await page.evaluate(() => { state.fView = 'list'; render(true); }); await page.waitForTimeout(800);
  ok(/scraperone/.test(await rows()), 'with Keep hiding off, reopening shows everything');
  // 2026-12-28 (Ben passes on 99% of these): Actual Damages can be left out, off to start, never a Stolen copy.
  ok(/actualnew/.test(await rows()) && await page.evaluate(() => !htList('web').includes('Actual Damages')), 'Actual Damages copies show to start');
  await page.click('.frow .tag.tagbtn[data-v="Actual Damages"]'); await page.waitForTimeout(300);
  await page.click('#htpop [data-act="htadd"]'); await page.waitForTimeout(800);
  r = await rows();
  ok(!/actualnew/.test(r) && /harbornews/.test(r), 'Leaving out Actual Damages takes only those off: ' + r);
  await page.click('.fltb'); await page.waitForTimeout(300); await page.click('.fwin [data-act="fsetup"][data-v="tags"]'); await page.waitForTimeout(400);
  ok(await page.evaluate(() => [...document.querySelectorAll('.fwset .fwtags label')].some(l => /Actual Damages/.test(l.textContent) && l.querySelector('input').checked)), 'Filter › Other tags has it, ticked');
  await page.keyboard.press('Escape'); await page.evaluate(() => { state.fFilter = 'Stolen'; render(true); }); await page.waitForTimeout(800);
  ok(/actualstolen/.test(await rows()), 'a Stolen Actual Damages copy never hides');
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  await ctx.close(); process.exit(fails ? 1 : 0);
})();
