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
    // 2026-12-11: a Cloud Run site comes back under a new version name; hiding it covers them all.
    const RUN = 'n7b2jlqp---app-b2ctx63wlq-lz.a.run.app', NEXT = 'q9zz01ab---app-b2ctx63wlq-lz.a.run.app';
    out.uv = RS_SITE.unversioned(RUN);
    out.uvPlain = [RS_SITE.unversioned('example.com'), RS_SITE.unversioned('app-b2ctx63wlq-lz.a.run.app'), RS_SITE.unversioned('v2-dot-myapp.appspot.com')];
    out.choices = hideChoices({ site: RUN, url: 'https://' + RUN + '/articles/2025/06/23/a-story' }).map(x => x[0] + (x[3] ? '!' : ''));
    await RS_LISTS.add('hidden', out.choices[0]);
    out.nextHidden = RS_LISTS.isHidden(NEXT, 'https://' + NEXT + '/articles/x');
    out.otherShown = !RS_LISTS.isHidden('other-zz99-lz.a.run.app', 'https://other-zz99-lz.a.run.app/');
    out.copyHidden = FC.hiddenCopy({ site: NEXT, url: 'https://' + NEXT + '/a', status: 'new' }, RS_LISTS.hidden);
    await RS_LISTS.remove('hidden', out.choices[0]);
    return out;
  }, [CODED, READ]);
  ok(r.show === READ, 'Coded site name reads as ' + READ + ' (' + r.show + ')');
  ok(r.plain === 'bbc.co.uk' && r.bad === 'xn--zzzz.com', 'Plain names and broken codes stay as they are (' + r.plain + ', ' + r.bad + ')');
  ok(r.tidyHost === CODED && r.tidyTyped === CODED, 'The coded site and the name typed in its own letters both tidy to the site (' + r.tidyHost + ', ' + r.tidyTyped + ')');
  ok(r.tidy === CODED + '/watch/e7s_pe9uie0', 'A full link tidies to the site and part (' + r.tidy + ')');
  ok(r.added === true && r.hidden === true, 'Hide saves the site and its copies count as hidden (' + r.added + ', ' + r.hidden + ')');
  ok(r.shown.includes(READ) && r.shown.includes(CODED), 'Copies found shows the readable name with the coded address on hover');
  ok(r.uv === 'app-b2ctx63wlq-lz.a.run.app', 'Cloud Run site without its version part (' + r.uv + ')');
  ok(r.uvPlain[0] === '' && r.uvPlain[1] === '' && r.uvPlain[2] === 'myapp.appspot.com', 'Only versioned names change (' + JSON.stringify(r.uvPlain) + ')');
  ok(r.choices[0] === 'app-b2ctx63wlq-lz.a.run.app' && r.choices[1] === 'run.app!', 'Hide offers this site (every version) first, and all of run.app with a warning (' + r.choices.join(', ') + ')');
  ok(r.nextHidden && r.copyHidden && r.otherShown, 'A new version name of the hidden site stays hidden; other Cloud Run sites still show (' + [r.nextHidden, r.copyHidden, r.otherShown] + ')');
  await ctx.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
