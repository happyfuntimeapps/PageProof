// Outside HTML is made harmless before it is parsed (pp-inert.js): no onclick= / onerror= style
// attribute may survive, however oddly the page writes its tags (2026-12-11, Ben's Extensions page
// showed "Executing inline event handler violates Content Security Policy"). Random tag soup is
// parsed by the real browser after ppInertHtml, and no on... attribute may be left in it.
const { start } = require('./h.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  const csp = [];
  page.on('console', m => { if (/inline event handler/i.test(m.text())) csp.push(m.text()); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(1000);
  const r = await page.evaluate(() => {
    const parts = ['<img', '<a', '<div', '<svg>', '<set', ' ', '/', '"', "'", '=', 'onerror', 'ONclick', 'x', '>', 'alt', "Ben's", '\n', '<!--', '-->', '<script>', '</script>', '<style>', '</style>', '<title>', '</title>', '`', '<', 'on', 'load'];
    const left = []; let seed = 7; const rnd = m => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % m;
    for (let t = 0; t < 8000 && left.length < 3; t++) {
      let s = ''; const L = 3 + rnd(25); for (let q = 0; q < L; q++) s += parts[rnd(parts.length)];
      const d = new DOMParser().parseFromString(ppInertHtml(s), 'text/html');
      if ([...d.querySelectorAll('*')].some(el => [...el.attributes].some(a => /^on[a-z]/i.test(a.name)))) left.push(s);
    }
    const kept = ppInertHtml('<p title="a onclick=b">on text onclick=x</p><script>var a="<img onerror=x>"</script>');
    const apos = ppInertHtml("<img alt=Ben's onerror=x src=y>");
    return { left, kept, apos };
  });
  ok(!r.left.length, 'No on... attribute survives in 8000 random tag soups ' + JSON.stringify(r.left));
  ok(r.kept === '<p title="a onclick=b">on text onclick=x</p><script>var a="<img onerror=x>"</script>', 'Text, quoted values and script insides are left exactly as they are');
  ok(/data-pp-onerror=x/.test(r.apos), 'An unquoted value with an apostrophe no longer hides the next attribute (' + r.apos + ')');
  ok(!csp.length, 'No inline event handler errors while parsing (' + csp.slice(0, 2).join(' | ') + ')');
  await ctx.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1); });
