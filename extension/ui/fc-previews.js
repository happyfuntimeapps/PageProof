// Bring back missing preview pictures in Copies found.
// The small pictures live in the browser. When PageProof is moved or reinstalled under a new ID
// (4.6.0 fixed the ID, so this is a one-time thing) they are gone, and the copies brought back from
// found-copies.txt have only the page link. This quietly rebuilds them, one at a time:
//  - your client's photo: read again from Google Drive;
//  - their copy: from the picture's address when it is known, otherwise PageProof opens their page,
//    looks at its pictures and keeps the one that lines up with your photo (the same check as
//    "Same photo"). If none lines up well enough, the placeholder stays: a wrong picture is worse.
// Each copy is tried at most once a week. Nothing is uploaded anywhere.
// Then (4.31) copies still waiting for an answer get the newer photo check once (recheck below).
const FC_PREV = (() => {
  let running = false, worker = null, wid = 1;
  const waits = new Map();
  const AGAIN = 7 * 864e5, MIN_PCT = 35, MAX_CANDIDATES = 24;
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function smallJpeg(blob, max = 240) {
    const bmp = await createImageBitmap(blob);
    const f = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * f)), Math.max(1, Math.round(bmp.height * f)));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    const b = await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
    return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
  }
  async function get(url, ms = 15000, image = true) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await (typeof ppCalmFetch === 'function' ? ppCalmFetch(url, image ? 'pic' : 'text', { referrerPolicy: 'no-referrer', signal: ctl.signal }) : fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal }));
      if (!r.ok) return null;
      const type = (r.headers.get('content-type') || '').toLowerCase();
      if (image && type && !type.startsWith('image/')) return null;
      if (!image && type && !/html|xml/.test(type)) return null;
      return image ? await r.blob() : await r.text();
    } catch (e) { return null; } finally { clearTimeout(t); }
  }
  // The pictures on their page, most likely first (the page's share picture, then big pictures).
  function candidates(html, base) {
    const doc = new DOMParser().parseFromString(ppInertHtml(html), 'text/html'), out = [];
    const add = u => { if (!u) return; try { const x = new URL(u.trim(), base).href; if (/^https?:/i.test(x) && !/\.svg(\?|$)/i.test(x) && !out.includes(x)) out.push(x); } catch (e) { /* bad link */ } };
    for (const s of ['meta[property="og:image"]', 'meta[property="og:image:url"]', 'meta[name="twitter:image"]', 'meta[name="twitter:image:src"]']) doc.querySelectorAll(s).forEach(m => add(m.getAttribute('content')));
    doc.querySelectorAll('link[rel="image_src"]').forEach(l => add(l.getAttribute('href')));
    for (const img of doc.querySelectorAll('img, source')) {
      const set = img.getAttribute('srcset') || img.getAttribute('data-srcset');
      if (set) { const biggest = set.split(',').map(s => s.trim().split(/\s+/)).sort((a, b) => (parseFloat(b[1]) || 0) - (parseFloat(a[1]) || 0))[0]; if (biggest) add(biggest[0]); }
      for (const a of ['data-src', 'data-lazy-src', 'data-original', 'src']) add(img.getAttribute(a));
      if (out.length >= MAX_CANDIDATES) break;
    }
    return out.slice(0, MAX_CANDIDATES);
  }
  // How well a picture lines up with your photo, 0-100 (score-worker.js, the "Same photo" check).
  function ask(msg, transfer) {
    if (!worker) {
      worker = new Worker('score-worker.js');
      worker.onmessage = e => { const r = waits.get(e.data.id); if (r) { waits.delete(e.data.id); r(e.data); } };
      worker.onerror = () => { for (const r of waits.values()) r({ err: 'stopped' }); waits.clear(); try { worker.terminate(); } catch (x) { /* gone */ } worker = null; };
    }
    if (!('id' in msg)) { worker.postMessage(msg, transfer); return Promise.resolve(); }
    return new Promise(res => {
      waits.set(msg.id, res); worker.postMessage(msg, transfer);
      setTimeout(() => { if (waits.has(msg.id)) { waits.delete(msg.id); res({ err: 'slow' }); try { worker.terminate(); } catch (x) { /* gone */ } worker = null; } }, 30000);
    });
  }
  const bitmap640 = async blob => { const b = await createImageBitmap(blob); const f = Math.min(1, 640 / Math.max(b.width, b.height)); if (f >= 1) return b; const s = await createImageBitmap(b, { resizeWidth: Math.round(b.width * f), resizeHeight: Math.round(b.height * f), resizeQuality: 'high' }); b.close && b.close(); return s; };
  async function lineUp(key, blob) {
    try {
      const bmp = await bitmap640(blob);
      if (Math.min(bmp.width, bmp.height) < 80) { bmp.close && bmp.close(); return 0; }
      const r = await ask({ type: 'check', id: wid++, key, bmp }, [bmp]);
      return r && r.out && !r.out.none ? Math.round(r.out.lines * 100) : 0;
    } catch (e) { return 0; }
  }

  async function photoFile(id) {
    const p = await FC.DB.get('photos', id);
    if (p && p.rel) return { p, file: await FC.fileFor(p) };
    if (!String(id).startsWith('d:') || String(id).startsWith('d:+')) return { p: null, file: null };
    return { p: null, file: await FC.fileFor({ rel: String(id).slice(2) }) };
  }

  async function fixOne(c) {
    let changed = false, ours = null;
    // Your client's photo.
    try {
      const { p, file } = await photoFile(c.photo);
      if (file) {
        ours = file;
        if (p && !p.thumb && !p.th) { const pic = await smallJpeg(file); const now = await FC.DB.get('photos', p.id); if (now && !now.thumb && !now.th) { await FC.setThumb('photos', now, pic); changed = true; } }
      }
    } catch (e) { /* Drive not reachable for this one */ }
    // Their copy.
    let blob = null, from = '';
    if (/^https?:/i.test(c.img || '')) { blob = await get(c.img); from = c.img; }
    if (!blob && ours && /^https?:/i.test(c.url || '')) {
      const html = await get(c.url, 20000, false);
      if (html) {
        const key = 'o' + wid++;
        try {
          const ob = await bitmap640(ours);
          await ask({ type: 'orig', key, bmp: ob }, [ob]);
          let best = 0;
          for (const u of candidates(html, c.url)) {
            const b = await get(u, 12000);
            if (!b || b.size < 3000) continue;
            const pct = await lineUp(key, b);
            if (pct > best) { best = pct; blob = b; from = u; }
            if (pct >= 70) break;
          }
          if (best < MIN_PCT) { blob = null; from = ''; }
        } finally { ask({ type: 'forget', key }); }
      }
    }
    let pic = '';
    if (blob) { try { pic = await smallJpeg(blob); } catch (e) { /* not a picture after all */ } }
    // Read the copy again right before saving and change only the picture fields, so an answer
    // given meanwhile (Stolen, Licensed…) is never written over.
    const fresh = await FC.DB.get('copies', c.id);
    if (!fresh) return changed;
    fresh.thTried = new Date().toISOString();
    if (pic) {
      if (from && !fresh.img) fresh.img = from;
      await FC.setThumb('copies', fresh, pic);
      FC.keepSoon([fresh]);   // also keep their file again, for evidence
      return true;
    }
    await FC.DB.put('copies', fresh);
    return changed;
  }

  // 4.31: copies found before the "only logos / same place" check are checked once more, with
  // the same check as new searches. Another photo of the same place moves to Removed (Put back
  // works). Copies you already answered or added by hand are never touched.
  // 4.38: checked once more for "only a seal or crest / a small slice / a pattern" (SHOT_CHECK 7).
  const SHOT_CHECK = 7;
  let RECHECK_WAIT = 15000;
  async function recheckOne(c) {
    const { file } = await photoFile(c.photo);
    if (!file) return null;
    const blob = await get(c.img);
    if (!blob) return null;
    const key = 'r' + wid++;
    try {
      const ob = await bitmap640(file);
      await ask({ type: 'orig', key, bmp: ob }, [ob]);
      const bmp = await bitmap640(blob);
      if (Math.min(bmp.width, bmp.height) < 80) { bmp.close && bmp.close(); return { none: true }; }
      const r = await ask({ type: 'check', id: wid++, key, bmp }, [bmp]);
      return r && r.out ? r.out : null;
    } catch (e) { return null; } finally { ask({ type: 'forget', key }); }
  }
  // Which copies had the check, kept apart from the copies themselves (no rewrite of every row,
  // so the list doesn't redraw while you look at it): copy id -> version, or the date it failed.
  async function recheck() {
    await sleep(RECHECK_WAIT);                         // let Copies found settle first
    if (!document.body.isConnected) return;
    const now = Date.now(), done = (await FC.meta.get('shotChecked')) || {};
    const old = (await FC.allCopies()).filter(c => c.status === 'new' && !/by hand/.test(c.by || '') && /^https?:/i.test(c.img || '')
      && done[c.id] !== SHOT_CHECK && !(typeof done[c.id] === 'string' && now - Date.parse(done[c.id]) < AGAIN));
    let gone = 0, n = 0;
    for (const c of old) {
      if (document.hidden) await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
      const out = await recheckOne(c);
      const fresh = await FC.DB.get('copies', c.id);
      if (!fresh || fresh.status !== 'new') continue;          // answered meanwhile: leave it
      done[c.id] = out ? SHOT_CHECK : new Date().toISOString();
      if (out && !out.none && (out.logos || out.place || out.backdrop || out.spot || out.art)
        && await FC.checkerRemove(c.id, out.photo !== null && out.photo !== undefined ? Math.round(out.photo * 100) : undefined, out.art)) gone++;
      if (++n % 10 === 0) await FC.meta.set('shotChecked', done);
      await sleep(400);
    }
    if (n) await FC.meta.set('shotChecked', done);
    if (gone && typeof toast === 'function') toast(gone + (gone === 1 ? ' copy was another photo' : ' copies were other photos') + ' (only logos, a seal, a pattern or the building lined up), so ' + (gone === 1 ? 'it was' : 'they were') + ' moved to Removed. Put back is still there.');
  }

  // 2026-12-18 (Ben): your clients' Sun and Moon photos. Copies found before the sky check are
  // checked once more, but only for photos that are a sky photo (looked at on the photo alone, so
  // no other copy is downloaded again). The Sun or Moon another moment moves to Removed (Put back
  // works); the rest get the "Sun or Moon photo" tag and are never more than a Maybe.
  async function skyRecheck() {
    if (!document.body.isConnected || typeof PP_ALIGN === 'undefined' || !PP_ALIGN.skyOf) return;
    const now = Date.now(), done = (await FC.meta.get('skyChecked')) || {};
    const old = (await FC.allCopies()).filter(c => c.status === 'new' && !c.sky && !/by hand/.test(c.by || '') && /^https?:/i.test(c.img || '') && c.match !== 'no');
    const byPhoto = new Map();
    for (const c of old) if (!(c.photo in done) || (typeof done[c.photo] === 'string' && now - Date.parse(done[c.photo]) >= AGAIN)) { if (!byPhoto.has(c.photo)) byPhoto.set(c.photo, []); byPhoto.get(c.photo).push(c); }
    let gone = 0, n = 0;
    for (const [pid, cs] of byPhoto) {
      if (document.hidden) await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
      let sky = null;
      // the small copy kept with the finds is enough (no Drive read); the file itself only without one
      try {
        const p = await FC.DB.get('photos', pid);
        let src = p && (p.thumb || (p.th && await FC.pics.fresh(p.id)));
        const blob = src ? await (await fetch(src)).blob() : (await photoFile(pid)).file;
        if (blob) { const b = await bitmap640(blob); sky = !!PP_ALIGN.skyOf(b).sky; b.close && b.close(); }
      } catch (e) { /* not readable now: tried again later */ }
      if (sky === null) { done[pid] = new Date().toISOString(); continue; }
      done[pid] = sky ? 2 : 1;
      if (sky) for (const c of cs) {
        const out = await recheckOne(c);
        const fresh = await FC.DB.get('copies', c.id);
        if (!fresh || fresh.status !== 'new') continue;          // answered meanwhile: leave it
        if (out && !out.none && out.spot) { if (await FC.checkerRemove(c.id, out.photo != null ? Math.round(out.photo * 100) : undefined)) gone++; continue; }
        fresh.sky = 1; if (fresh.match === 'same') fresh.match = 'maybe';
        await FC.DB.put('copies', fresh); FC.touch('copies');
        await sleep(400);
      }
      if (++n % 10 === 0) await FC.meta.set('skyChecked', done);
    }
    if (n) await FC.meta.set('skyChecked', done);
    if (gone && typeof toast === 'function') toast(gone + (gone === 1 ? ' copy was another photo' : ' copies were other photos') + ' of the Sun or the Moon (taken at another moment), so ' + (gone === 1 ? 'it was' : 'they were') + ' moved to Removed. Put back is still there.');
  }

  // 2026-12-21 (Ben): artwork on a screen, posters, signs, logos, flags and banners in your clients'
  // photos. Copies found before that check are checked once more, but only those that can be one: a
  // picture with another shape than the photo (a full copy has the same shape) and no "Edge cut off"
  // answer that says they show 60% or more, or one on a page older than the photo.
  // Version 2 (2026-12-22): once more for logos, also ones that run past the edge of the photo.
  const ART_CHECK = 2;
  const cutShows = c => c.cut ? (1 - (c.cut.t || 0) - (c.cut.b || 0)) * (1 - (c.cut.l || 0) - (c.cut.r || 0)) : 0;
  async function artRecheck() {
    if (!document.body.isConnected) return;
    const now = Date.now(), done = (await FC.meta.get('artChecked')) || {};
    const old = (await FC.allCopies()).filter(c => c.status === 'new' && !(c.cov >= 0.6) && !c.backIn && !/by hand/.test(c.by || '') && /^https?:/i.test(c.img || '') && c.match !== 'no'
      && done[c.id] !== ART_CHECK && !(typeof done[c.id] === 'string' && now - Date.parse(done[c.id]) < AGAIN));
    const shape = new Map(), photos = new Map();
    let gone = 0, n = 0;
    for (const c of old) {
      if (document.hidden) await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
      if (!shape.has(c.photo)) {
        let s = 0;
        try {
          const p = await FC.DB.get('photos', c.photo); photos.set(c.photo, p);
          const src = p && (p.thumb || (p.th && await FC.pics.fresh(p.id)));
          if (src) { const b = await createImageBitmap(await (await fetch(src)).blob()); s = b.width / b.height; b.close && b.close(); }
        } catch (e) { /* no small copy: the shape is not known */ }
        shape.set(c.photo, s);
      }
      const s = shape.get(c.photo), older = typeof NX !== 'undefined' && !!NX.beforeCam(c, photos.get(c.photo));
      const full = c.cut ? cutShows(c) >= 0.6 : c.cov === undefined && (s && c.w && c.h && Math.abs(c.w / c.h / s - 1) < 0.03);
      if (full && !older) { done[c.id] = ART_CHECK; n++; continue; }
      const out = await recheckOne(c), fresh = await FC.DB.get('copies', c.id);
      done[c.id] = out ? ART_CHECK : new Date().toISOString();
      if (++n % 10 === 0) await FC.meta.set('artChecked', done);
      if (!fresh || fresh.status !== 'new') continue;          // answered meanwhile: leave it
      if (out && !out.none) {
        if (out.art && await FC.checkerRemove(c.id, out.photo != null ? Math.round(out.photo * 100) : undefined, 1)) { gone++; continue; }
        if (typeof out.overlapA === 'number') fresh.cov = +out.overlapA.toFixed(3);
        if (out.inset) { fresh.inset = 1; if (fresh.match === 'same') fresh.match = 'maybe'; }
        await FC.DB.put('copies', fresh); FC.touch('copies');
      }
      await sleep(400);
    }
    if (n) await FC.meta.set('artChecked', done);
    if (gone && typeof toast === 'function') toast(gone + (gone === 1 ? ' copy was only artwork, a sign, a logo or a flag that is in your client\'s photo, so it was' : ' copies were only artwork, a sign, a logo or a flag that is in your clients\' photos, so they were') + ' moved to Set aside. Bring back is there if you disagree.');
  }

  async function start() {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      const all = await FC.allCopies();
      // First your clients' photos that have no preview (read from Drive; quick).
      const pids = [...new Set(all.filter(c => c.status !== 'removed').map(c => c.photo))];
      let made = 0;
      for (const p of (await FC.DB.getMany('photos', pids)).filter(p => p && p.rel && !p.thumb && !p.th)) {
        try { const pic = await smallJpeg(await FC.fileFor(p)); const now = await FC.DB.get('photos', p.id); if (now && !now.thumb && !now.th) { await FC.setThumb('photos', now, pic); made++; } } catch (e) { /* Drive not reachable */ }
        if (made && made % 10 === 0) FC.touch('photos');
      }
      if (made % 10) FC.touch('photos');
      const need = all.filter(c => c.status !== 'removed' && !c.thumb && !c.th && !(c.thTried && now - Date.parse(c.thTried) < AGAIN))
        .sort((a, b) => (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || String(b.firstSeen || '').localeCompare(String(a.firstSeen || '')));
      let n = 0;
      for (const c of need) {
        if (document.hidden) await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
        if (await fixOne(c)) n++;
        if (n && n % 4 === 0) FC.touch('copies');   // show what's back so far
        await sleep(800);
      }
      if (n % 4) FC.touch('copies');
      await recheck();
      await skyRecheck();
      await artRecheck();
    } catch (e) { /* try again next time Copies found opens */ }
    finally { running = false; if (worker) { try { worker.terminate(); } catch (x) { /* gone */ } worker = null; } }
  }
  // 4.32: which of these pictures is your client's photo? Used to find the exact post on an
  // account page. Lines each one up with your photo (or, when Drive can't be read, with the small
  // copy of theirs). Returns { i, pct } for the best one, or null.
  async function bestOf(c, urls, enough = 70) {
    let orig = null;
    try { const { file } = await photoFile(c.photo); if (file) orig = file; } catch (e) { /* Drive not reachable */ }
    if (!orig && /^data:image/.test(c.thumb || '')) { try { orig = await (await fetch(c.thumb)).blob(); } catch (e) { /* no small copy */ } }
    if (!orig) return null;
    const key = 'b' + wid++;
    let best = null;
    try {
      const ob = await bitmap640(orig);
      await ask({ type: 'orig', key, bmp: ob }, [ob]);
      for (let i = 0; i < urls.length; i++) {
        const b = await get(urls[i], 12000);
        if (!b || b.size < 2500) continue;
        const pct = await lineUp(key, b);
        if (!best || pct > best.pct) best = { i, pct };
        if (pct >= enough) break;
      }
    } finally { ask({ type: 'forget', key }); }
    return best;
  }
  return { start, artRecheck, candidates, bestOf, set recheckWait(ms) { RECHECK_WAIT = ms; } };
})();
