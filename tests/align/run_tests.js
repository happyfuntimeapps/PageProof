// Runs PP_ALIGN (extension/align.js) on every test copy and checks it lands within 8 pixels.
// Usage: python3 tests/align/make_test_copies.py /tmp/copies && node tests/align/run_tests.js /tmp/copies
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const DIR = process.argv[2], filter = process.argv[3] || '';
// A 4th argument like 2/4 runs only the 2nd of 4 equal parts, so parts can run side by side.
const [part, parts] = (process.argv[4] || '1/1').split('/').map(Number);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.setContent('<html><body></body></html>');
  await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, '../../extension/align.js'), 'utf8') + ';window.PP_ALIGN=PP_ALIGN;' });
  const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'))).filter(m => m.copy.includes(filter)).filter((m, i) => i % parts === part - 1);
  let pass = 0, fail = [], tms = 0;
  for (const m of man) {
    const da = 'data:image/png;base64,' + fs.readFileSync(path.join(DIR, m.orig)).toString('base64');
    const dc = 'data:image/png;base64,' + fs.readFileSync(path.join(DIR, m.copy)).toString('base64');
    const r = await p.evaluate(async ([da, dc, G]) => {
      const bm = async s => createImageBitmap(await (await fetch(s)).blob());
      const A = await bm(da), B = await bm(dc), t0 = performance.now();
      const T = await PP_ALIGN.align(A, B);
      const ms = performance.now() - t0;
      if (!T) return { ms, none: true };
      let errs = [];
      if (G) {
        for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
          const u = B.width * i / 10, v = B.height * j / 10;
          const gx = G[0][0] * u + G[0][1] * v + G[0][2], gy = G[1][0] * u + G[1][1] * v + G[1][2];
          if (gx < 0 || gy < 0 || gx > A.width || gy > A.height) continue;
          const q = PP_ALIGN.mapPoint(T, B, u, v), px = q.x, py = q.y;
          errs.push(Math.hypot(px - gx, py - gy));
        }
      }
      errs.sort((x, y) => x - y);
      const C = PP_ALIGN.changes(A, B, T), Rp = PP_ALIGN.repeats(A, B, T), Sh = PP_ALIGN.shot(A, B, T), Sc = PP_ALIGN.screen(A, B, T), In = PP_ALIGN.inset(A, B, T);
      return { ms, how: T.how, inl: T.inliers, s: T.s, w: T.w, r: T.r, k: T.k, flip: T.flip, lines: T.sc.lines, str: T.sc.strength, same: C.sameShare, untouched: C.untouchedLines, rep: [Rp.unique, Rp.repeated, Rp.plain], backdrop: Rp.backdropOnly && Sh.graphic >= 0.6, sh: Sh, scr: Sc, ins: In, med: errs[errs.length >> 1], max: errs[errs.length - 1], n: errs.length };
    }, [da, dc, m.G]);
    tms += r.ms;
    const tol = 0.012 * Math.max(...[800]);
    let ok, verdict;
    const lines = r.lines || 0;
    // A photo of a TV and the video itself (tv-): found out when the copy is seen to sit on a
    // screen in the photo (never more than a Maybe, see PP_VERDICT).
    // Different photos: low score and (almost) no area marked as the same photo.
    // Another shot of the same place / only logos lining up counts as found out too.
    if (!m.G) { ok = (!r.lines || r.lines < 0.25) && !(r.same > 0.1) || !!r.backdrop || !!(r.sh && (r.sh.logos || r.sh.place || r.sh.emblem || r.sh.slice || r.sh.pattern || r.sh.skyOther)) || !!(r.scr && r.scr.screen) || !!(r.ins && r.ins.sure); verdict = 'negative';
      // Artwork, a logo, a flag or a banner that is IN the photo (art-): must be thrown out as that.
      if (/^art-/.test(m.copy)) ok = !!(r.ins && r.ins.sure) || !!(r.sh && (r.sh.logos || r.sh.emblem || r.sh.slice)); }
    // AI-edited post (big added object + caption band): the untouched part must show as the same photo.
    else if (m.copy.includes('ai-added')) ok = !r.none && r.n > 0 && r.max < 8 && r.same >= 0.3 && r.same <= 0.9 && r.untouched >= 0.6;
    else if (m.copy.includes('perspective')) ok = !r.none && lines >= 0.5;
    else ok = !r.none && r.n > 0 && r.max < 8 && lines >= 0.25;
    if (m.G && r.ins && r.ins.sure) ok = false;   // a real cut-out must never be called 'only artwork in the photo'
    if (m.G && r.backdrop) ok = false;   // a real copy must never be called 'only the backdrop'
    if (m.G && r.sh && (r.sh.logos || r.sh.place || r.sh.emblem || r.sh.slice || r.sh.pattern || r.sh.skyOther)) ok = false;   // ...nor another shot / only logos
    // Known limit: another shot of a building or scene, shrunk to a tiny thumbnail or taken a step
    // away, can still look like a copy (too little detail left to see the parallax). Shown, not failed.
    // Two photos of the full Moon on different nights can be the same craters pixel for pixel: no
    // picture check can tell them apart. Shown as a sky photo (never more than a Maybe), not failed.
    const known = !m.G && !ok && (/^(court-|stereo-)/.test(m.copy) && /tiny|close/.test(m.copy) || /^moon-other/.test(m.copy) && !!(r.sh && r.sh.sky))
      // A drawn flag's stripes and stars repeat perfectly, like a press wall (the older repeats check).
      || /^art__flag/.test(m.copy) && !!r.backdrop && !(r.ins && r.ins.sure);
    if (ok || known) pass++; else fail.push(m.copy);
    console.log((ok ? 'PASS ' : known ? 'KNOWN' : 'FAIL ') + m.copy.padEnd(42) + ' ' + JSON.stringify({ ins: r.ins && [r.ins.sure, r.ins.maybe, r.ins.logo, r.ins.parts, r.ins.off && +r.ins.off.toFixed(2), r.ins.r && +r.ins.r.toFixed(3)], scr: r.scr && [r.scr.screen, r.scr.sides],  how: r.how, inl: r.inl, s: r.s && +r.s.toFixed(3), w: r.w && +r.w.toFixed(3), r: r.r && +r.r.toFixed(2), k: r.k && +r.k.toFixed(3), flip: r.flip, lines: +(lines).toFixed(2), rep: r.rep, bd: r.backdrop, same: r.same != null ? +r.same.toFixed(2) : undefined, untouched: r.untouched != null ? +r.untouched.toFixed(2) : undefined, str: r.str && +r.str.toFixed(2), sh: r.sh && [r.sh.logos ? 'LOGOS' : r.sh.emblem ? 'EMBLEM' : r.sh.slice ? 'SLICE' : r.sh.pattern ? 'PATTERN' : r.sh.place ? 'PLACE' : r.sh.skyOther ? 'SKY-OTHER' : r.sh.sky ? 'SKY' : '-', +r.sh.shareA.toFixed(2), +r.sh.shareB.toFixed(2), +r.sh.spot.toFixed(2), r.sh.outM + '/' + r.sh.outT, +r.sh.area.toFixed(2), 'u' + (+(r.sh.uniqueLines || 0).toFixed(2)) + '/p' + (+(r.sh.patternShare || 0).toFixed(2)), +r.sh.graphic.toFixed(2), +r.sh.detailLines.toFixed(2), +r.sh.moved.toFixed(2), +r.sh.fit.toFixed(2)], med: r.med && +r.med.toFixed(1), max: r.max && +r.max.toFixed(1), ms: Math.round(r.ms) }));
  }
  console.log(`\n${pass}/${man.length} passed, avg ${Math.round(tms / man.length)} ms`); if (fail.length) console.log('failed:', fail.join(', '));
  await b.close();
})();
