// 2026-12-21 look and feel picks, part 2: tutorial, What's new, empty pages, Tools, forms, Large rows.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '80';
const H = require('./h.js'), { seed } = require('./seed.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
(async () => {
  const { ctx, url } = await H.start({ viewport: { width: 2533, height: 1272 }, reducedMotion: 'reduce' });
  await ctx.route(/^https:\/\/(?!.*happyfuntimeapps)/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => { console.log('PAGE ERROR ' + e); bad++; });
  const open = async (r, sel) => { await page.goto(url(r.includes('.html') ? r : 'app.html#' + r)); await page.reload(); await page.waitForSelector(sel, { timeout: 30000 }); await page.waitForTimeout(600); };
  // 11 empty pages, before there is any data
  const look = () => page.evaluate(() => { const e = document.querySelector('.ppempty'), h = e.querySelector('h2'); return [e.querySelector('.ksq').offsetWidth, getComputedStyle(h).fontSize, getComputedStyle(e).textAlign].join(' '); });
  const seen = [];
  for (const r of ['bn', 'watching', 'library', 'training', 'capture']) { await open(r, '.ppempty'); seen.push(await look()); }
  ok(new Set(seen).size === 1 && seen[0] === '64 20px center', 'Empty pages share one design: ' + [...new Set(seen)].join(' | '));
  // 7 the tutorial
  await open('help.html?d=tutorial', '#toc a');
  let t = await page.evaluate(() => ({ dashes: /(^|\n)\s*---/.test(document.getElementById('doc').innerText), toc: document.querySelectorAll('#toc a').length, h2: document.querySelectorAll('#doc h2').length, left: getComputedStyle(document.querySelector('#doc p')).textAlign, old: /green check\)/.test(document.getElementById('doc').textContent), wide: document.documentElement.scrollWidth <= innerWidth }));
  ok(!t.dashes && t.toc === t.h2 && t.toc > 15 && t.left !== 'center' && !t.old && t.wide, 'Tutorial: a list of its ' + t.toc + ' sections, no stray --- marks, today\'s wording');
  await page.click('#toc a:nth-of-type(6)'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelectorAll('#toc a.on').length === 1 && document.querySelector('#toc a:nth-of-type(6)').classList.contains('on')), 'Tutorial: the section you read is marked');
  await seed(page).catch(() => {}); await open('help', '#sxNews'); await seed(page);
  // 8 What's new
  await open('whatsnew', '#wnFind');
  const w = await page.evaluate(() => ({ rows: document.querySelectorAll('#wnList .sx-news').length, total: NEWS.length, open: document.querySelectorAll('.wn-m[open]').length, months: document.querySelectorAll('.wn-m').length, days: document.querySelectorAll('.wn-d').length, h: document.querySelector('.wn-d h2').textContent, full: NEWS.filter(n => n[3]).every(n => /^\d+\.\d+\.\d+$/.test(n[2]) && /^\d{4}-\d\d-\d\d$/.test(n[3])) }));
  ok(w.rows === w.total && w.open === 1 && w.months > 1 && w.days > 10 && w.full, `What's new: ${w.total} changes on ${w.days} days, only the newest month open (${w.h})`);
  await page.fill('#wnFind', 'pinterest'); await page.waitForTimeout(200);
  const f = await page.evaluate(() => ({ shown: [...document.querySelectorAll('#wnList .sx-news')].filter(e => e.offsetHeight).length, all: NEWS.filter(n => /pinterest/i.test(n[0] + ' ' + n[1])).length, c: document.getElementById('wnCount').textContent }));
  ok(f.shown > 0 && f.shown === f.all && f.c.startsWith(String(f.all)), 'Find a change: ' + f.c);
  await page.fill('#wnFind', ''); ok(await page.evaluate(() => document.querySelectorAll('.wn-m[open]').length === 1), 'Clearing the box folds the older months again');
  // 12 Tools
  await open('tools', '#pdTile');
  const g = await page.evaluate(() => { const c = [...document.querySelector('#tlTiles').children].map(e => e.getBoundingClientRect()); return { n: c.length, w: new Set(c.map(r => Math.round(r.width))).size, rows: new Set(c.map(r => Math.round(r.top))).size, open: !!document.getElementById('pdtUrl') }; });
  ok(g.n === 8 && g.w === 1 && g.rows === 2 && !g.open, 'Tools: eight cards of one size in two rows');
  await page.click('#pdTile'); await page.waitForSelector('#pdtUrl'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.activeElement.id === 'pdtUrl' && document.getElementById('pdTile').getAttribute('aria-expanded') === 'true'), 'Post date finder opens its paste box, ready to type');
  // 13 the Big shoots test form
  await open('bigtest', '#fwMore');
  await page.click('#fwMore summary'); await page.waitForSelector('#btStart', { state: 'visible' });
  ok(await page.evaluate(() => { const l = document.querySelector('#btStart .btul').getBoundingClientRect(), r = document.querySelector('#btStart .btradios').getBoundingClientRect(), c = document.getElementById('btStart').getBoundingClientRect(); return r.left > l.right && r.right > c.right - 60 && c.height < 520; }), 'Big shoots test: steps on the left, choices on the right');
  // 15 Large rows
  await open('found', '.frow.crow');
  const size = () => page.evaluate(() => { const i = document.querySelector('.frow.crow:not(.calmhdr) .cpair img').getBoundingClientRect(); return { w: i.width, t: [...document.querySelectorAll('.ltitle, .srows .ttl')].some(e => e.offsetWidth > 20 && e.textContent.trim()) }; });
  const s0 = await size();
  await page.click('[data-dd="view"] summary'); await page.click('[data-dd="view"] [data-act="fdense"][data-v="2"]'); await page.waitForTimeout(900);
  const s1 = await size(); await page.reload(); await page.waitForSelector('.cbody.large'); const s2 = await size();
  ok(s1.w > s0.w * 1.4 && s1.t && s2.w === s1.w, `Large rows: photos ${s0.w} to ${s1.w} px wide, the title shows, remembered`);
  const al = await page.evaluate(() => { const a = document.querySelector('.calmhdr .cinfo').getBoundingClientRect().left, b = document.querySelector('.frow.crow:not(.calmhdr) .cinfo').getBoundingClientRect().left; return Math.abs(a - b); });
  ok(al < 24, 'Large rows: the column titles still line up (' + Math.round(al) + ' px)');
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); await ctx.close(); process.exit(bad ? 1 : 0);
})();
