// Background photo checker for reverse image search. It lines one found picture up with
// yours (align.js, the same check the Compare page uses) away from the results page, so the
// page never freezes while hundreds of links are checked. Nothing leaves the computer.
importScripts('align.js');

// How far the copy had to be stretched or slanted to line up (0 = not at all). A copy cut from
// your photo is only resized; a poster or sign photographed at an angle needs both (4.121).
const skewOf = T => Math.max(Math.abs((T.w || 1) / (T.h || 1) - 1), Math.abs(T.k || 0));
const originals = new Map();   // picture number -> your picture (kept so its details are found once)

self.onmessage = async e => {
  const m = e.data;
  if (m.type === 'orig') { originals.set(m.key, m.bmp); return; }
  if (m.type === 'forget') { originals.delete(m.key); return; }   // not closed: a check may still be using it
  // While you're using a PC with room to spare, the graphics card is left to the screen (revsearch gpuOff).
  if (m.type === 'gpu') { self.PP_NO_GPU = !!m.off; return; }
  if (m.type !== 'check') return;
  await PP_ALIGN.ready;                       // the fast checker (WebAssembly) loads in a moment
  const A = originals.get(m.key);
  let out = null, err = null;
  try {
    if (!A) throw new Error('no original');
    // 4.47: m.deep = the slower, full-size second look (close calls, Google's exact matches).
    const best = await PP_ALIGN.align(A, m.bmp, undefined, { fast: !m.deep });
    out = best ? { lines: best.sc.lines, inliers: best.inliers || 0, matched: best.sc.matched, strength: best.sc.strength, midTex: best.sc.midTex, midMatched: best.sc.midMatched, inside: best.sc.inside, overlapA: best.sc.overlapA, skew: skewOf(best) } : { none: true };
    // Could count as a copy: check it isn't only a repeating press wall, a logo, or another shot
    // of the same building that lines up.
    if (best && best.sc.lines >= 0.3) {
      const Sh = PP_ALIGN.shot(A, m.bmp, best);
      out.uniq = Sh.rep.unique; out.rep = Sh.rep.repeated; out.backdrop = Sh.backdrop;
      // Another photo: only logos / lettering line up, only a seal or crest, only a small slice,
      // only a pattern (fence, tiled floor), or parts shift (another shot of the same place).
      out.logos = Sh.logos; out.place = Sh.place; out.spot = Sh.emblem || Sh.slice || Sh.pattern || Sh.skyOther; out.photo = Sh.photo;
      // 2026-12-18: your photo is the Sun or the Moon on a plain sky (thousands look alike)
      if (Sh.sky) out.sky = 1;
      // 2026-12-10: your photo shows a TV / screen and the copy is what was on it (see align.js screen)
      try { if (PP_ALIGN.screen(A, m.bmp, best).screen) out.screen = 1; } catch (x) { /* no answer */ }
      // next round picks 3 and 7: what the copy cut off of your photo,
      // and where your photo sits on the other picture.
      try { const cut = PP_ALIGN.edgeCut(A, m.bmp, best); if (cut) out.cut = cut; } catch (x) { /* no answer */ }
      if (m.where) try { out.where = PP_ALIGN.whereOn(A, m.bmp, best); } catch (x) { /* no answer */ }
    }
  } catch (x) { err = String(x && x.message || x); }
  try { m.bmp.close && m.bmp.close(); } catch (x) { /* already freed */ }
  self.postMessage({ id: m.id, out, err, fast: PP_ALIGN.fast(), gpu: PP_ALIGN.gpu(), gpuWhy: PP_ALIGN.gpuWhy(), gpuKind: PP_ALIGN.gpuKind() });
};
