// 2026-12-11 (Ben): a site written in other letters (скачатьвидеосютуба.рф, coded as
// xn--80aaademhwo0czaihgp8c1exb.xn--p1ai) could not be hidden: Hide did nothing and its copies
// came back. Its name also showed as the xn-- code. Checks Hide sticks and the name reads right.
const { start } = require('./h.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const CODED = 'xn--80aaademhwo0czaihgp8c1exb.xn--p1ai', READ = 'скачатьвидеосютуба.рф';
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#found')); await page.waitForTimeout(1500);
  const r = await page.evaluate(async ([CODED, READ]) => {
    const out = {};
    out.show = RS_SITE.show(CODED);
    out.plain = RS_SITE.show('bbc.co.uk');
    out.bad = RS_SITE.show('xn--zzzz.com');
    out.tidy = RS_SITE.tidy('https://www.' + CODED + '/watch/e7S_pE9Uie0');
    out.tidyTyped = RS_SITE.tidy(READ);
    out.tidyHost = RS_SITE.tidy(CODED);
    await RS_LISTS.load();
    out.added = await RS_LISTS.add('hidden', CODED);
    out.hidden = RS_LISTS.isHidden(CODED, 'https://' + CODED + '/watch/x');
    await RS_LISTS.remove('hidden', CODED);
    out.shown = siteShown(CODED);
    return out;
  }, [CODED, READ]);
  ok(r.show === READ, 'Coded site name reads as ' + READ + ' (' + r.show + ')');
  ok(r.plain === 'bbc.co.uk' && r.bad === 'xn--zzzz.com', 'Plain names and broken codes stay as they are (' + r.plain + ', ' + r.bad + ')');
  ok(r.tidyHost === CODED && r.tidyTyped === CODED, 'The coded site and the name typed in its own letters both tidy to the site (' + r.tidyHost + ', ' + r.tidyTyped + ')');
  ok(r.tidy === CODED + '/watch/e7s_pe9uie0', 'A full link tidies to the site and part (' + r.tidy + ')');
  ok(r.added === true && r.hidden === true, 'Hide saves the site and its copies count as hidden (' + r.added + ', ' + r.hidden + ')');
  ok(r.shown.includes(READ) && r.shown.includes(CODED), 'Copies found shows the readable name with the coded address on hover');
  await ctx.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
