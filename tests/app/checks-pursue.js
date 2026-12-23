// 2026-12-03: the countries filter hides a website copy only by its web address ending (.au,
// .co.uk ...). A country read from the site's page never hides it. Sites on the "We can pursue"
// list (a foreign site with a US company, like dailymail.co.uk) always show.
const { start } = require('./h.js');
process.env.NP = 60; process.env.NC = 20;
const { seed } = require('./seed.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  await seed(page); await page.reload(); await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const all = await FC.DB.all('copies');
    for (const c of all) if (c.status === 'new') { c.status = 'removed'; await FC.DB.put('copies', c); }
    const base = all[0];
    const mk = (id, site) => ({ ...base, id: base.photo + '|' + id, site, url: 'https://' + site + '/x/' + id, status: 'new', country: FC.countryOf(site), spam: false, match: 'same', pct: 95 });
    for (const [id, site] of [['dm', 'www.dailymail.co.uk'], ['au', 'news.example.com.au'], ['bg', 'bulgarian-news.com'], ['us', 'example.com']]) await FC.DB.put('copies', mk(id, site));
    // bulgarian-news.com's page says it is from Bulgaria: shown as a fact, never hides.
    await FC.DB.put('sites', { site: 'bulgarian-news.com', at: new Date().toISOString(), names: [], emails: [], phones: [], social: [], ids: [], pages: [], clues: [], partial: true, cc: 'Bulgaria', ccHow: 'the language of the site (bg)' });
    await chrome.storage.local.set({ fcShownCountries: ['United States', 'Puerto Rico'], fcPursueSites: [] });
    await FC.touch('test'); await new Promise(r => setTimeout(r, 300));
    const before = await FC.countNew();
    const keys = [FC.pursueKey('https://www.DailyMail.co.uk/news/x.html'), FC.pursueKey('dailymail.co.uk'), FC.pursueKey('not a site')];
    await FC.setPursueSites(['DailyMail.co.uk']);
    await new Promise(r => setTimeout(r, 300));
    return { before, after: await FC.countNew(), keys, saved: await FC.pursueSites(), hides: FC.countryHides('m.dailymail.co.uk', ['United States'], ['dailymail.co.uk']) };
  });
  ok(r.before === 2, 'Only the .co.uk and .com.au copies are kept out; the .com site whose page says Bulgaria shows (new count ' + r.before + ')');
  ok(r.keys[0] === 'dailymail.co.uk' && r.keys[1] === 'dailymail.co.uk' && r.keys[2] === '', 'A typed link or name becomes the site name (' + r.keys.join(', ') + ')');
  ok(r.saved.join() === 'dailymail.co.uk' && r.after === 3 && r.hides === '', 'After "We can pursue" dailymail.co.uk (and its sub-sites) shows (new count ' + r.after + ')');
  // Copies found: the pursue row, the hidden-by-country chip, and the details panel.
  await page.evaluate(() => chrome.storage.local.set({ fcPursueSites: [] }));
  await page.goto(url('app.html#found')); await page.waitForTimeout(1800);
  const rows = () => page.evaluate(() => [...document.querySelectorAll('.frow[data-act="openrow"]')].map(x => x.dataset.v).join(' '));
  let t = await rows();
  ok(/\|bg\b/.test(t) && /\|us\b/.test(t) && !/\|dm\b/.test(t) && !/\|au\b/.test(t), 'Copies found shows the Bulgarian-language .com site and hides .co.uk and .com.au');
  await page.evaluate(() => { const b = document.querySelector('[data-act="togglefilters"]'); if (b) b.click(); }); await page.waitForTimeout(800); await page.click('.fwin [data-act="fsetup"][data-v="pursue"]'); await page.waitForTimeout(500);
  const chip = await page.$('.countries.pursue [data-act="pursuesite"][data-v="dailymail.co.uk"]');
  ok(!!chip, 'Filter › Foreign sites we can pursue lists dailymail.co.uk under Left out by country with a pursue button');
  if (chip) { await chip.click(); await page.waitForTimeout(2000); }
  t = await rows();
  ok(/\|dm\b/.test(t) && !/\|au\b/.test(t), 'Pressing it shows the Daily Mail copy; the .com.au copy stays hidden');
  ok(await page.$('.countries.pursue [data-act="unpursue"][data-v="dailymail.co.uk"]') !== null, 'dailymail.co.uk is listed under We can pursue with an ✕');
  // Typing a site in the box works too.
  await page.fill('#pursueIn', 'https://news.example.com.au/story'); await page.press('#pursueIn', 'Enter'); await page.waitForTimeout(1500);
  ok((await page.evaluate(() => FC.pursueSites())).includes('example.com.au'), 'Typing a link in the box and pressing Enter adds example.com.au');
  // Details panel says where the country came from.
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const dm = await page.$('.frow[data-act="openrow"][data-v$="|dm"]');
  if (dm) { await dm.click(); await page.waitForTimeout(1200); }
  const panel = await page.evaluate(() => document.body.textContent);
  ok(!!dm && /We can pursue this site/.test(panel) && /Stop pursuing/.test(panel), 'The details panel says We can pursue this site with Stop pursuing');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
