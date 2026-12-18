// Checks for Sun and Moon photos (Ben, 2026-12-18): a client's partial eclipse photo matched
// another photographer's eclipse shot "Maybe 64%" (same sunspots, the Moon's bite elsewhere), and
// the "Edge cut off" strip in the copy's details came out blank.
// (Spotting a sky photo and "the Sun another moment" is checked by tests/align: sun-*, moon-*.)
const { start } = require('./h.js');
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const { ctx, url } = await start();
  const page = await ctx.newPage();
  page.on('pageerror', e => { fails++; console.log('PAGEERROR', String(e).slice(0, 300)); });
  await page.goto(url('app.html#help')); await page.waitForTimeout(800);
  const v = await page.evaluate(async () => {
    const S = PP_VERDICT.score, l = { pct: 92, inl: 300, tiles: 120, str: 0.9, mid: 0.9, n: 312, cov: 0.8, skew: 0 };
    const f = PP_VERDICT.fields({ inliers: 300, sc: { lines: 0.92, matched: 120, strength: 0.9, midTex: 100, midMatched: 90, inside: 312, overlapA: 0.8 }, sky: 1 }, 9);
    const fw = PP_VERDICT.fromWorker({ inliers: 300, lines: 0.6, matched: 60, strength: 0.9, sky: 1, spot: true, photo: 0.1 });
    const c = { match: 'maybe', status: 'new', sky: 1, pct: 92, inl: 300, w: 1200, h: 800 };
    // a dark sky with one bright round thing, and a busy street-like picture
    const draw = (fn, w = 600, h = 400) => { const cv = new OffscreenCanvas(w, h), x = cv.getContext('2d'); fn(x, w, h); return createImageBitmap(cv); };
    const moon = await draw((x, w, h) => { x.fillStyle = '#060606'; x.fillRect(0, 0, w, h); x.fillStyle = '#ddd'; x.beginPath(); x.arc(300, 200, 120, 0, 7); x.fill(); for (let i = 0; i < 300; i++) { x.fillStyle = `rgb(${120 + (i * 37) % 120},${120 + (i * 37) % 120},${120 + (i * 37) % 120})`; const a = i * 2.4, r = 110 * Math.sqrt((i % 97) / 97); x.fillRect(300 + r * Math.cos(a), 200 + r * Math.sin(a), 6, 6); } });
    const busy = await draw((x, w, h) => { for (let i = 0; i < 2000; i++) { x.fillStyle = `hsl(${i * 47 % 360},60%,${20 + i * 13 % 60}%)`; x.fillRect(i * 31 % w, i * 17 % h, 24, 18); } });
    return { plain: S(l), sky: S({ ...l, sky: 1 }), low: S({ ...l, sky: 1, pct: 10, inl: 3 }), close: PP_VERDICT.close({ ...l, sky: 1 }),
      field: f.sky, fw: [fw.sky, fw.spot], other: PP_VERDICT.fields(fw, 9).pct,
      moon: PP_ALIGN.skyOf(moon).sky, busy: PP_ALIGN.skyOf(busy).sky,
      why: ppMaybeWhy(c), tag: ppRowTags(c),
      strip: NX.cutStrip({ cut: { r: 0.37, b: 0.12 } }, { id: 'p1', w: 651, h: 436 }, '', 'p1'),
      stripSrc: NX.cutStrip({ cut: { r: 0.37 } }, { id: 'p1', w: 651, h: 436 }, 'blob:abc', 'p1') };
  });
  ok(v.plain === 'same' && v.sky === 'maybe' && v.low === 'no', 'a Sun or Moon photo that lines up all over is at most a Maybe: ' + [v.plain, v.sky, v.low].join(' '));
  ok(!v.close, 'it gets no full-size second look (that could only make it Same)');
  ok(v.field === 1 && v.fw[0] === 1 && v.fw[1] === true && v.other === 10, 'the sky mark is kept, and "another moment" shows only what lines up of the photo: ' + JSON.stringify(v));
  ok(v.moon === true && v.busy === false, 'a lone round thing on a dark sky is a sky photo, a busy picture is not: ' + v.moon + ' ' + v.busy);
  ok(/Sun or the Moon/.test(v.why), 'Why Maybe says it is a Sun or Moon photo: ' + v.why);
  ok(/Sun or Moon photo/.test(v.tag), 'the row shows a grey Sun or Moon photo tag');
  ok(/data-our="p1"/.test(v.strip) && !/background-image/.test(v.strip), 'the Edge cut off strip waits for the photo instead of showing a broken picture');
  ok(/background-image:url\(&quot;blob:abc&quot;\)/.test(v.stripSrc) && !/data-th|data-pid/.test(v.stripSrc), 'the strip gets a plain picture address');
  // the strip fills in from your client's photo once it loads
  const filled = await page.evaluate(async () => {
    const cv = new OffscreenCanvas(40, 30); cv.getContext('2d').fillRect(0, 0, 40, 30);
    const u = URL.createObjectURL(await cv.convertToBlob());
    const d = document.createElement('div'); d.innerHTML = NX.cutStrip({ cut: { r: 0.37 } }, { id: 'p9', w: 40, h: 30 }, '', 'p9') + '<img data-our="p9">'; document.body.appendChild(d);
    const img = d.querySelector('img'); img.src = u; await new Promise(r => { img.onload = r; setTimeout(r, 2000); }); await new Promise(r => setTimeout(r, 50));
    return d.querySelector('.nx-strip').style.backgroundImage;
  });
  ok(/blob:/.test(filled), 'the strip shows your client\'s photo once the big picture above it loads: ' + filled);
  await ctx.close();
  console.log(fails ? `\n${fails} check(s) failed` : '\nAll checks passed');
  process.exit(fails ? 1 : 0);
})();
