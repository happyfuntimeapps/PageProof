// The photo checker's answer rules, shared by the search results page (revsearch.js) and the
// Checker test (Settings › How PageProof is doing), so the test gives exactly the answers a real
// search would. Nothing here downloads or reads anything.
const FEW_SAME = 40;
const COV_SMALL = 0.2, SKEW_BIG = 0.06;
const PP_VERDICT = {
  // A line-up result (align.js, or the photo-check worker's answer) turned into the numbers kept
  // for each found picture.
  fields(best, sv) {
    // Only logos line up, or another shot of the same place: the % shown is what lines up of the
    // photo itself (without the logos / the parts that shift), so these show low, not 50-77%.
    const other = !!(best && (best.logos || best.place || best.spot || best.art) && best.photo !== null && best.photo !== undefined);
    return {
      pct: best ? Math.max(0, Math.min(100, Math.round((other ? best.photo : best.sc.lines) * 100))) : 0,
      inl: best && best.inliers || 0,                       // matching details found in both pictures
      tiles: best ? best.sc.matched : 0,                    // small squares that line up
      str: best ? +best.sc.strength.toFixed(2) : 0,         // how closely they line up
      // Share of the middle of your picture (where the subject usually is) that lines up.
      mid: best && best.sc.midTex >= 8 ? +(best.sc.midMatched / best.sc.midTex).toFixed(2) : null,
      n: best ? best.sc.inside || 0 : 0,                   // small squares compared at all (the shared area)
      // 4.121: share of YOUR photo the copy covers, and how much it had to be stretched or slanted.
      cov: best && typeof best.sc.overlapA === 'number' ? +best.sc.overlapA.toFixed(3) : undefined,
      skew: best ? +(typeof best.skew === 'number' ? best.skew : PP_VERDICT.skew(best)).toFixed(3) : undefined,
      // Only a repeating press wall (the same logos printed over and over) lines up.
      wall: best && best.backdrop ? 1 : 0,
      logos: best && best.logos ? 1 : 0,                    // only printed logos / lettering line up
      place: best && best.place ? 1 : 0,                    // another shot of the same place (parallax)
      spot: best && best.spot ? 1 : 0,                      // only a seal / crest, a small slice, or a pattern (fence, floor)
      cut: best && best.cut ? best.cut : undefined,         // next round pick 3: what the copy cut off of your photo
      scr: best && best.screen ? 1 : undefined,             // 2026-12-10: your photo shows a screen and the copy is what was on it
      sky: best && best.sky ? 1 : undefined,                // 2026-12-18: your photo is the Sun or the Moon on a plain sky
      art: best && best.art ? 1 : undefined,                // 2026-12-21: only artwork, a sign, a logo or a flag IN your photo lines up
      inset: best && best.inset ? 1 : undefined,            // ...or it could be: at most a Maybe
      sv,
    };
  },
  // The worker's answer (score-worker.js) as a line-up result for fields().
  skew: T => Math.max(Math.abs((T.w || 1) / (T.h || 1) - 1), Math.abs(T.k || 0)),
  fromWorker(w) { return w && !w.none ? { inliers: w.inliers, sc: w, skew: w.skew, backdrop: w.backdrop, logos: w.logos, place: w.place, spot: w.spot, photo: w.photo, cut: w.cut, screen: w.screen, sky: w.sky, art: w.art, inset: w.inset } : null; },
  // 4.47 (pick): a Same photo with a thin margin (few matching details, under 85%, or the
  // middle only just lining up) gets a second, slower look at full size before it reaches
  // Copies found. About 1 in 4 Same answers were removed by hand, and they were mostly these.
  close(l) {
    if (PP_VERDICT.fewSame(l)) return true;
    if (PP_VERDICT.score(l) !== 'same') return false;
    return l.pct < 85 || l.inl < 20 || (l.mid !== null && l.mid !== undefined && l.mid < 0.55);
  },
  // What the second look decides. fast = the first numbers, deep = the second look's numbers
  // (null when it could not run). exact = Google listed it under "Exact matches".
  // Returns the numbers to keep and what happened: 'kept' (the second look agrees), 'maybe' (it
  // was only a Maybe), 'out' (thrown out after all), 'saved' (an exact match the fast check missed).
  second(fast, deep, exact) {
    const v0 = PP_VERDICT.score(fast);
    if (!deep || PP_VERDICT.score(deep) === 'cant') return { keep: fast, how: '' };
    const v1 = PP_VERDICT.score(deep);
    if (PP_VERDICT.fewSame(fast)) return v1 === 'same' ? { keep: deep, how: 'kept' } : v1 === 'maybe' ? { keep: fast, how: 'maybe' } : { keep: deep, how: 'out' };
    if (v0 === 'same') {
      if (v1 === 'same') return { keep: fast, how: 'kept' };
      return { keep: deep, how: v1 === 'maybe' ? 'maybe' : 'out' };
    }
    if (exact && (v1 === 'same' || v1 === 'maybe')) return { keep: deep, how: 'saved' };
    return { keep: fast, how: exact ? 'exactNo' : '' };
  },
  // 4.52: would be Same but for too few matching details (see score).
  fewSame(l) { return PP_VERDICT.score(l) === 'maybe' && PP_VERDICT.score({ ...l, inl: FEW_SAME }) === 'same' && l.inl < FEW_SAME; },
  // Same photo, Maybe or Different, from the numbers alone ('cant' = could not be checked).
  // See revsearch.js (baseVerdict) for how these limits were found.
  score(l) {
    if (l.pct === null || l.pct < 0) return 'cant';
    if (l.n != null && l.n < 40) return 'no';   // shared area too small to say anything
    if (!(l.tiles >= 12)) return 'no';           // too few matching squares, whatever the %
    if (l.wall) return 'no';                     // only the repeating logos behind the people line up
    if (l.logos || l.place) return 'no';         // only logos / lettering, or another shot of the same place
    if (l.spot) return 'no';                     // only a seal or crest, a small slice of both, or a fence / tiled floor
    // (Ben, 2026-12-21): a concert photo with an album cover on the big screen matched every site
    // showing that cover "Same 98%". The copy is the artwork (or a sign, logo, flag, banner) itself:
    // it doesn't sit as exactly on your photo as a real cut-out of it does (align.js inset).
    if (l.art) return 'no';
    // 4.121 (Ben, 2026-12-03): a poster's artwork posted on its own matched the protest sign in
    // the photo (52%): it covered 9% of the photo and had to be stretched 16% and slanted 11% to
    // line up. A copy cut from your photo is only resized, so a small shared part that needs
    // stretching or slanting is a flat thing IN your photo (sign, poster, screen), not your photo.
    if (l.cov != null && l.cov < COV_SMALL && l.skew >= SKEW_BIG) return 'no';
    if (l.mid !== null && l.mid !== undefined && l.mid < 0.35) return 'no';
    const midOk = l.mid === null || l.mid === undefined || l.mid >= 0.42;
    // Most of the shared area must line up. Copies with a big headline over them (about 55%)
    // land in Maybe, as do different shots in front of the same logo wall (about 50%).
    if (midOk && l.str >= 0.8 && ((l.pct >= 75 && l.inl >= 15 && l.tiles >= 20) || (l.pct >= 85 && l.inl >= 10))) {
      // 4.52 (pick): a Same with under 40 matching details is a Maybe. In the team lead's answers every
      // such Same (mostly small news pictures, 75-98%) was removed; every kept copy had 200 or more.
      // These still get the full-size second look, which makes them Same when it finds enough.
      // (Ben, 2026-12-10): a photo of a courtroom TV matched a news channel's frame of the
      // same video call "Same 85%". It was another frame (he had moved). When your photo shows a
      // screen and the copy is only what was on that screen, it is at most a Maybe: it may be the
      // video itself, and the team rarely pursues these. A real copy cut to the screen stays Maybe.
      if (l.scr) return 'maybe';
      // (Ben, 2026-12-18): clients with countless Moon and Sun photos. Everyone's photo of the full
      // Moon shows the same craters, so a sky photo that lines up all over is at most a Maybe too.
      // (The Sun or Moon another moment, where the fine detail doesn't line up, is Different: align.js skyOther.)
      if (l.sky) return 'maybe';
      // Probably only the artwork or sign in your photo, but a real cut-out can't be ruled out.
      if (l.inset) return 'maybe';
      return l.inl >= FEW_SAME ? 'same' : 'maybe';
    }
    // A high % on its own means nothing: two different photos can "line up" over a tiny shared patch.
    if (l.inl >= 11 && l.tiles >= 12 && l.pct >= 40) return 'maybe';
    return 'no';
  },
};
