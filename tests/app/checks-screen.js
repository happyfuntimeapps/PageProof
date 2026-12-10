// Checks for "Photo of a screen" (Ben, 2026-12-10): a client photo of a courtroom TV matched a
// news channel's frame of the same video call as Same 85%. When the copy is only what was on a
// screen in the photo, it is at most a Maybe, with a grey tag and a Why Maybe line.
// (The screen spotting itself is checked by tests/align: tv-other-frame, tv__screen-crop.)
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const v = await page.evaluate(() => {
    const S = PP_VERDICT.score, l = { pct: 85, inl: 133, tiles: 120, str: 0.85, mid: 0.76, n: 312, cov: 0.3, skew: 0 };
    const f = PP_VERDICT.fields({ inliers: 133, sc: { lines: 0.85, matched: 120, strength: 0.85, midTex: 100, midMatched: 76, inside: 312, overlapA: 0.3 }, screen: 1 }, 7);
    const c = { match: 'maybe', status: 'new', scr: 1, pct: 85, inl: 133, w: 1280, h: 720 };
    return { plain: S(l), scr: S({ ...l, scr: 1 }), low: S({ ...l, scr: 1, pct: 10, inl: 3 }), close: PP_VERDICT.close({ ...l, scr: 1 }),
      field: f.scr, fieldOff: PP_VERDICT.fields({ inliers: 1, sc: { lines: 0.5, matched: 1, strength: 1 } }, 7).scr,
      why: typeof ppMaybeWhy === 'function' ? ppMaybeWhy(c) : 'missing', tag: typeof ppRowTags === 'function' ? ppRowTags(c) : 'missing' };
  });
  ok(v.plain === 'same' && v.scr === 'maybe' && v.low === 'no', 'a copy that is only what was on a screen in the photo is at most a Maybe: ' + [v.plain, v.scr, v.low].join(' '));
  ok(!v.close, 'it gets no full-size second look (that could only make it Same)');
  ok(v.field === 1 && v.fieldOff === undefined, 'the line-up result keeps the screen mark: ' + v.field + ' ' + v.fieldOff);
  ok(/TV or screen/.test(v.why), 'Why Maybe says the photo shows a screen: ' + v.why);
  ok(/Photo of a screen/.test(v.tag), 'the row shows a grey Photo of a screen tag');
  await ctx.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
  process.exit(fails ? 1 : 0);
})();
