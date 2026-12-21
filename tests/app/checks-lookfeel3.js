// 2026-12-21 look and feel picks, part 3: one set of sizes, titles that stay put, one drop-down look.
process.env.NP = process.env.NP || '300'; process.env.NC = process.env.NC || '80';
const H = require('./h.js'), { seed } = require('./seed.js'), fs = require('fs'), path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const SIZES = [12, 13, 14, 16, 20, 28];
(async () => {
  // The style files themselves: no new in-between text size sneaks in (tiny symbols and the two hero numbers aside)
  const ui = path.resolve(__dirname, '../../extension/ui'), odd = [];
  for (const f of fs.readdirSync(ui).filter(f => f.endsWith('.css'))) for (const m of fs.readFileSync(path.join(ui, f), 'utf8').replace(/@media print\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '').split('\n').filter(l => !l.includes('btprinting')).join('\n').matchAll(/font-size:\s*([\d.]+)px/g)) if (+m[1] >= 10 && +m[1] < 40 && !SIZES.includes(+m[1])) odd.push(f + ' ' + m[1]);
  ok(!odd.length, 'Text sizes in the style files are 12, 13, 14, 16, 20 or 28' + (odd.length ? ', but: ' + odd.slice(0, 6).join(', ') : ''));
  const { ctx, url } = await H.start({ viewport: { width: 1900, height: 1000 }, reducedMotion: 'reduce' });
  await ctx.route(/^https:\/\/(?!.*happyfuntimeapps)/, r => r.abort());
  const page = await ctx.newPage(); page.on('pageerror', e => { console.log('PAGE ERROR ' + e); bad++; });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800); await seed(page);
  const go = async r => { await page.goto(url('app.html#' + r)); await page.reload(); await page.waitForSelector('#view h1', { timeout: 30000 }); await page.addStyleTag({ content: '*{animation:none!important;transition:none!important}' }); await page.waitForTimeout(700); };
  const tops = {}, tall = new Set();
  for (const r of ['home', 'found', 'review', 'keep', 'clients', 'library', 'weekly', 'tools', 'settings', 'health', 'files']) {
    await go(r); const x = await page.evaluate(() => { const h = document.querySelector('#view h1').getBoundingClientRect(); return { t: Math.round(h.top), b: [...document.querySelectorAll('#view .btn')].filter(e => e.offsetHeight && e.textContent.trim()).map(e => Math.round(e.offsetHeight)) }; });
    tops[r] = x.t; x.b.forEach(b => tall.add(b));
  }
  const T = Object.values(tops); ok(Math.max(...T) - Math.min(...T) <= 2, 'The page title stays in the same spot: ' + JSON.stringify(tops));
  ok([...tall].filter(h => ![28, 32, 44].includes(h)).length <= 2, 'Button heights: ' + [...tall].sort((a, b) => a - b).join(', '));
  // The drop-down: PageProof's menu, same keys, and a letter typed in it never answers a copy
  await go('clients');
  const sel = page.locator('[data-act="csort"]'); await sel.click(); await page.waitForTimeout(200);
  const d = await page.evaluate(() => { const s = document.querySelector('[data-act="csort"]'); return { base: getComputedStyle(s).appearance, open: s.matches(':open'), h: s.options[1].offsetHeight }; });
  ok(d.base === 'base-select' && d.open && d.h >= 28, 'The drop-down opens as PageProof\'s own menu');
  await page.evaluate(() => { window.__k = 0; addEventListener('keydown', () => { window.__k++; }); });
  await page.keyboard.press('m'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Escape');
  ok(await page.evaluate(() => window.__k === 0 && !document.querySelector('[data-act="csort"]').matches(':open')), 'Keys typed in an open list stay in the list, Escape closes it');
  await sel.click(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => state.cSort || document.querySelector('[data-act="csort"]').value) === 'new', 'Picking with the keyboard still sorts the list');
  console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); await ctx.close(); process.exit(bad ? 1 : 0);
})();
