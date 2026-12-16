// Second check-up (pick 13): the Case binder.
// All evidence › Group: Case number has a "Case binder (PDF)" button on each case heading. It makes
// one PDF index for the lawyer: page 1 lists every evidence pack of the case as Exhibit A, B, C…
// (site and address, capture time, Capture ID, the zip's fingerprint and its trusted timestamps),
// then one page per exhibit with the first screen of the capture, your client's photo beside their
// copy, the match % and the pack's file name. It is only a list: the packs stay the evidence.
// Made on this computer from what PageProof already keeps; nothing is sent anywhere.
const PP_BINDER = (() => {
  const W = 1240, H = 1754, M = 72;
  const FONT = 'system-ui, "Segoe UI", Arial, sans-serif', INK = '#111827', MUTED = '#4B5563', LINE = '#D1D5DB', BLUE = '#2563EB';
  const letter = i => { let s = ''; i++; while (i > 0) { const k = (i - 1) % 26; s = String.fromCharCode(65 + k) + s; i = Math.floor((i - 1) / 26); } return s; };
  const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }); };
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return String(u || ''); } };
  async function pic(src) {
    if (!src || /icons\/icon48\.png$/.test(src)) return null;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(src, { credentials: 'omit', signal: ctl.signal, referrerPolicy: 'no-referrer' });
      clearTimeout(t);
      return r.ok ? await createImageBitmap(await r.blob()) : null;
    } catch (e) { return null; }
  }
  function sheet() {
    const c = new OffscreenCanvas(W, H), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
    const font = (px, bold, mono) => { x.font = (bold ? '600 ' : '') + px + 'px ' + (mono ? 'Consolas, "Courier New", monospace' : FONT); };
    const wrap = (t, maxW, maxLines = 3) => {
      const out = []; let line = '';
      for (const word of String(t || '').split(/(\s+|(?<=[/?&=.-]))/).filter(Boolean)) {
        if (x.measureText(line + word).width <= maxW) { line += word; continue; }
        if (line.trim()) out.push(line.trim());
        line = word.trimStart();
        while (x.measureText(line).width > maxW) { let k = line.length; while (k > 1 && x.measureText(line.slice(0, k)).width > maxW) k--; out.push(line.slice(0, k)); line = line.slice(k); }
      }
      if (line.trim()) out.push(line.trim());
      if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/.$/, '…'); }
      return out;
    };
    const text = (t, X, Y, px, o = {}) => { font(px, o.bold, o.mono); x.fillStyle = o.color || INK; x.textAlign = o.align || 'left'; x.fillText(t, X, Y); x.textAlign = 'left'; };
    const rule = (Y, color = LINE, w = 1.5) => { x.strokeStyle = color; x.lineWidth = w; x.beginPath(); x.moveTo(M, Y); x.lineTo(W - M, Y); x.stroke(); };
    const fit = (b, X, Y, bw, bh, msg) => {
      x.fillStyle = '#F3F4F6'; x.fillRect(X, Y, bw, bh);
      if (!b) { text(msg || 'Not kept in this browser', X + bw / 2, Y + bh / 2, 18, { color: MUTED, align: 'center' }); return; }
      const k = Math.min(bw / b.width, bh / b.height), w = b.width * k, h = b.height * k;
      x.drawImage(b, X + (bw - w) / 2, Y + (bh - h) / 2, w, h);
      x.strokeStyle = LINE; x.lineWidth = 1; x.strokeRect(X + .5, Y + .5, bw - 1, bh - 1);
    };
    const head = (title, pg, of) => {
      x.fillStyle = BLUE; x.beginPath(); x.moveTo(M + 22, 70); x.lineTo(M + 44, 80); x.lineTo(M + 44, 100); x.quadraticCurveTo(M + 44, 120, M + 22, 128); x.quadraticCurveTo(M, 120, M, 100); x.lineTo(M, 80); x.closePath(); x.fill();
      text(title, M + 62, 110, 34, { bold: 1 });
      text('Page ' + pg + ' of ' + of, W - M, 110, 18, { color: MUTED, align: 'right' });
      rule(146, BLUE, 3);
    };
    const foot = t => { rule(H - 74); text(t, M, H - 40, 15, { color: MUTED }); };
    return { c, x, font, wrap, text, rule, fit, head, foot };
  }
  // ex: [{ x: log entry, s: the last save, c: the copy, p: the client's photo, client }]
  async function make(caseNo, ex, reps, who) {
    ex = ex.filter(r => r.s).slice().sort((a, b) => String(a.x.time).localeCompare(String(b.x.time)));
    if (!ex.length) throw new Error('No evidence packs are saved for this case yet.');
    const made = new Date(), PER1 = 9, PER = 13;
    const idxPages = ex.length <= PER1 ? 1 : 1 + Math.ceil((ex.length - PER1) / PER);
    const total = idxPages + ex.length, pages = [];
    const clients = [...new Set(ex.map(r => r.client).filter(Boolean))];
    const title = 'Case binder · ' + caseNo;
    // The index.
    let i = 0;
    for (let pg = 1; pg <= idxPages; pg++) {
      const S = sheet(); S.head(title, pg, total);
      let y = 196;
      if (pg === 1) {
        const kv = (k, v) => { S.text(k, M, y, 19, { color: MUTED }); S.text(v, M + 260, y, 19, { bold: 1 }); y += 34; };
        if (clients.length) kv(clients.length === 1 ? 'Client' : 'Clients', clients.join(', ').slice(0, 80));
        kv('Made', when(made.toISOString()) + (who ? ' by ' + who : ''));
        kv('In this binder', ex.length + (ex.length === 1 ? ' evidence pack' : ' evidence packs') + (reps.length ? ', ' + reps.length + (reps.length === 1 ? ' evidence report' : ' evidence reports') : ''));
        kv('Where the packs are', 'Your Downloads folder (each file name is on its exhibit page)');
        y += 20;
      }
      const C = [M, M + 150, M + 600, M + 820];
      S.text('Exhibit', C[0], y, 16, { bold: 1, color: MUTED }); S.text('Site and page', C[1], y, 16, { bold: 1, color: MUTED }); S.text('Captured · Capture ID', C[2], y, 16, { bold: 1, color: MUTED }); S.text('Zip fingerprint · timestamps', C[3], y, 16, { bold: 1, color: MUTED });
      y += 14; S.rule(y); y += 34;
      const end = Math.min(ex.length, pg === 1 ? PER1 : i + PER);
      for (; i < end; i++) {
        const r = ex[i], top = y;
        S.text('Exhibit ' + letter(i), C[0], y, 19, { bold: 1 });
        S.text(host(r.x.url), C[1], y, 19, { bold: 1 });
        S.font(14); const ul = S.wrap(r.x.url, C[2] - C[1] - 24, 2);
        ul.forEach((l, k) => S.text(l, C[1], y + 26 + k * 20, 14, { color: MUTED }));
        S.text(when(r.x.time), C[2], y, 16);
        S.text(r.x.captureId || '', C[2], y + 26, 14, { mono: 1, color: MUTED });
        S.text(r.s.sha256 ? String(r.s.sha256).slice(0, 24) + '…' : 'No fingerprint', C[3], y, 15, { mono: 1 });
        const ts = evStamps(r.s).map(t => t.replace(/\s+\d{4}-.*$/, '').replace(/\s*\(.*$/, ''));
        S.font(14); S.wrap(ts.length ? ts.join(', ') : 'No trusted timestamps', W - M - C[3], 2).forEach((l, k) => S.text(l, C[3], y + 26 + k * 20, 14, { color: ts.length ? '#15803D' : '#B45309' }));
        y = Math.max(top + 26 + ul.length * 20, top + 66) + 18; S.rule(y - 22, '#E5E7EB', 1); y += 14;
      }
      if (pg === idxPages && reps.length && y < H - 260) {
        y += 10; S.text('Evidence reports for this case', M, y, 19, { bold: 1 }); y += 32;
        for (const o of reps.slice(0, Math.floor((H - 200 - y) / 28))) { S.text((o.r.id || '') + '  ·  ' + (o.r.site || host(o.r.url)) + '  ·  ' + (o.r.file || ''), M, y, 15, { color: MUTED }); y += 28; }
      }
      S.foot('A list only: the packs are the evidence. Each zip\'s fingerprint can be checked with Verify a pack in PageProof (Tools).');
      pages.push(S.c);
    }
    // One page per exhibit.
    for (const [k, r] of ex.entries()) {
      const S = sheet(); S.head('Exhibit ' + letter(k) + ' · ' + host(r.x.url), idxPages + k + 1, total);
      let y = 196;
      const kv = (key, v, o = {}) => { S.text(key, M, y, 18, { color: MUTED }); S.font(o.px || 18, o.bold, o.mono); const ls = S.wrap(v, W - 2 * M - 230, o.lines || 2); ls.forEach((l, j) => S.text(l, M + 230, y + j * 26, o.px || 18, o)); y += 26 * ls.length + 12; };
      kv('Address', r.x.url, { lines: 3, px: 16 });
      if (r.x.title) kv('Page title', r.x.title);
      kv('Captured', when(r.x.time) + (r.s.collector ? ' by ' + r.s.collector : ''));
      if (r.x.captureId) kv('Capture ID', r.x.captureId, { mono: 1 });
      kv('Evidence pack', r.s.file || '', { bold: 1, px: 16 });
      if (r.s.sha256) kv('Zip fingerprint', r.s.sha256, { mono: 1, px: 15 });
      const ts = evStamps(r.s); kv('Trusted time', ts.length ? ts.join('; ') : 'None', { px: 15 });
      y += 10;
      // the first screen of the capture
      let thumb = null;
      try { let t = await PP_DB.get('thumb-' + r.x.id); if (!t) { const rec = await PP_DB.get(r.x.id); if (rec) t = await PP_DB.makeThumb(rec); } thumb = t && t.src ? await pic(t.src) : null; } catch (e) { /* not kept */ }
      S.text('First screen of the capture', M, y + 8, 18, { bold: 1 }); y += 24;
      const fh = 560; S.fit(thumb, M, y, W - 2 * M, fh, 'Not kept in this browser any more. The evidence pack holds every screen.'); y += fh + 44;
      if (r.c) {
        const bw = (W - 2 * M - 32) / 2, bh = 420;
        S.text('Your client\'s photo' + (r.p && r.p.name ? ' · ' + r.p.name : ''), M, y, 17, { bold: 1 });
        S.text('Their copy', M + bw + 32, y, 17, { bold: 1 }); y += 16;
        const ours = r.p ? await pic(await FC.thumbOf(r.p).catch(() => '')) : null, theirs = await pic(evCopyPic(r.c));
        S.fit(ours, M, y, bw, bh); S.fit(theirs, M + bw + 32, y, bw, bh); y += bh + 36;
        S.text(r.c.pct != null && r.c.pct >= 0 ? Math.round(r.c.pct) + '% lines up (the photo check in Copies found)' : 'Match % not worked out', M, y, 18, { bold: 1 });
      } else S.text('This capture was not made from a copy in Copies found, so there are no photos to compare.', M, y, 17, { color: MUTED });
      S.foot('Exhibit ' + letter(k) + ' of ' + caseNo + '. A list only: the evidence pack named above is the evidence.');
      pages.push(S.c);
    }
    const out = [];
    for (const c of pages) { const j = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }); out.push({ jpeg: new Uint8Array(await j.arrayBuffer()), width: c.width, height: c.height }); }
    const blob = makePdf(out, { title: 'PageProof case binder ' + caseNo, subject: ex.length + ' evidence packs' });
    const name = 'PageProof_case_binder_' + String(caseNo).replace(/[^\w.-]+/g, '_').slice(0, 40) + '_' + made.getFullYear() + '-' + String(made.getMonth() + 1).padStart(2, '0') + '-' + String(made.getDate()).padStart(2, '0') + '.pdf';
    return { blob, name, pages: total };
  }
  return { make, letter };
})();
ACTS.evbinder = async v => {
  try {
    toast('Making the case binder…');
    const D = await evData();
    const ex = D.items.filter(r => r.saved && (r.caseRef || '') === v), reps = D.reports.filter(o => (o.r.caseNo || '') === v);
    const r = await PP_BINDER.make(v, ex, reps, (typeof getName === 'function' ? await getName().catch(() => '') : '') || '');
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.blob); a.download = r.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    if (typeof PP_STATS !== 'undefined') PP_STATS.add('binder.made');
    toast('Saved ' + r.name + ' in your Downloads folder.');
  } catch (e) { toast('The case binder could not be made: ' + (e.message || e)); }
};
