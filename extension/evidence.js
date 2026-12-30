// The Evidence report: one PDF page for one copy (one use) of a client's photo.
// The client's photo (solid blue edge) and their copy (dashed orange) side by side, the answer
// first, where and when it was found, the copyright registration, the hidden data compared,
// who is behind the site (only facts actually found), and SHA-256 fingerprints of both files.
// Their copy is downloaded again when the report is made, so it shows what is online now.
// Always printed light. Needs pdf.js, report.js and meta.js on the page.
const PP_EVIDENCE = (() => {
  const api = globalThis.browser || globalThis.chrome;
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const sha256 = async bytes => hex(await crypto.subtle.digest('SHA-256', bytes));
  const niceBytes = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' kB';
  const dayText = d => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const nowText = d => d.toLocaleString(undefined, { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
  const ENG = { google: 'Google Lens', yandex: 'Yandex', bing: 'Bing' };
  // US Letter, 8.5 x 11 in. The layout is 1240 units across; S = 2 makes 2480 x 3210 pixels,
  // 300 dots per inch on paper. LETTER_PT is the page size in PDF points.
  const S = 2, LETTER_H = Math.round(1240 * 11 / 8.5), LETTER_PT = { ptW: 612, ptH: 792 };
  const matchId = async (hash, url) => 'PP-S-' + (await sha256(new TextEncoder().encode(hash + '|' + url))).slice(0, 8).toUpperCase();

  async function grab(urls) {
    for (const [u, which] of urls) {
      if (!u) continue;
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
        const r = await (typeof ppCalmFetch === 'function' ? ppCalmFetch(u, 'pic', { signal: ctl.signal }) : fetch(u, { credentials: 'omit', signal: ctl.signal }));
        clearTimeout(t);
        if (!r.ok) continue;
        const bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length > 40e6) continue;
        const bmp = await createImageBitmap(new Blob([bytes]));
        let meta = null; try { meta = await PP_META.read(bytes); } catch (e) { /* not readable */ }
        return { bytes, bmp, which, src: u, meta, sha: await sha256(bytes), at: new Date() };
      } catch (e) { /* try the next one */ }
    }
    return null;
  }
  // Their copy right now (the full picture, else the search site's preview).
  const grabCopy = async c => grab([[c.pic && c.pic.url, 'full'], [c.img, 'full'], [typeof FC !== 'undefined' ? await FC.thumbOf(c) : c.thumb, 'preview']]);

  // Does their copy still carry the photographer / copyright line that the client's photo has?
  function credit(om, cm) {
    const had = om && (om.copyright || om.creator || om.credit);
    if (!had) return '';
    if (!cm) return '';
    const keeps = cm.copyright || cm.creator || cm.credit;
    return keeps ? 'kept' : 'removed';
  }

  // ours: { blob, name, w, h, hash, client, path, reg, use }
  // copy: { url, site, title, img, thumb, engines, firstSeen, lastSeen, times, by, match, pct, inl, mid, w, h, online }
  // opts: { caseNo, collector, owner: { name, kind, how[], clues[] }, report: true }
  async function page(ours, copy, opts = {}) {
    // Printed on US Letter (8.5 x 11 in) at 300 dots per inch: the layout is drawn in units
    // (1240 across) and the canvas is S times bigger, so text and photos print sharp.
    const W = 1240, H = LETTER_H, M = 64, G = 32, CW = (W - 2 * M - G) / 2, FOOT = H - 124;
    const pages = [];
    let c, x;
    const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
    const font = (px, bold) => { x.font = (bold ? 'bold ' : '') + px + 'px ' + FONT; };
    const wrap = (t, maxW, maxLines = 6) => {
      const out = []; let line = '';
      for (const word of String(t || '').split(/(\s+)/)) {
        if (x.measureText(line + word).width <= maxW) { line += word; continue; }
        if (line.trim()) { out.push(line.trim()); line = ''; }
        let w = word.trimStart();
        while (x.measureText(w).width > maxW) { let k = w.length; while (k > 1 && x.measureText(w.slice(0, k)).width > maxW) k--; out.push(w.slice(0, k)); w = w.slice(k); }
        line = w;
      }
      if (line.trim()) out.push(line.trim());
      if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] += '…'; }
      return out;
    };
    const INK = '#111827', MUTED = '#4B5563', BLUE = '#2A4BE0', ORANGE = '#C2410C', RED = '#B91C1C', GREEN = '#047857', LINE = '#D1D5DB';
    let title = '', id = '';
    // A new white page. A follow-on page gets a small heading so a loose sheet still says
    // which report it belongs to. Returns where its content starts.
    const newPage = cont => {
      c = new OffscreenCanvas(W * S, H * S); x = c.getContext('2d'); x.scale(S, S);
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); pages.push(c);
      if (!cont) return 0;
      font(15, true); x.fillStyle = MUTED; x.fillText('PAGEPROOF · EVIDENCE OF USE · CONTINUED', M, 70);
      font(24, true); x.fillStyle = INK; x.fillText(wrap(title, 820, 1)[0], M, 104);
      font(15); x.fillStyle = MUTED; x.textAlign = 'right'; x.fillText('Match ID ' + id, W - M, 70); x.textAlign = 'left';
      return 160;
    };
    function postedRows(copy) {
      const P = typeof PP_POSTDATE !== 'undefined' ? PP_POSTDATE : null;
      const r = P ? P.ofCopy(copy) : null;
      if (!r) return [];
      if (r.disagree && !r.picked) return [['Posted on', { t: 'Dates disagree: ' + r.sources.map(s => P.long(s.ms, s.day) + ' (' + s.how + ')').join('; ') + '. None is used until someone picks one.', color: ORANGE, max: 4 }]];
      const site = P.hides(copy.url) ? (/linkedin/i.test(copy.url) ? 'LinkedIn' : 'Facebook') : '';
      const others = r.sources.filter(s => s.from !== r.from && Math.abs(s.ms - r.ms) <= 1.5 * 864e5);
      const how = (site ? site + ' hides this date on the post. ' : '') + 'Read from ' + r.how + (copy.pdate && copy.pdate.at && r.from !== 'link' && r.from !== 'tags' ? ' on ' + dayText(copy.pdate.at) : '') + '.'
        + (others.length ? ' The same date is in ' + others.map(s => s.how).join(' and ') + '.' : '') + (r.picked ? ' Two dates disagreed; this one was picked by hand.' : '');
      return [['Posted on', { t: P.long(r.ms, r.day) + (r.ways > 1 ? '  (checked ' + r.ways + ' ways)' : ''), color: r.ways > 1 ? GREEN : undefined }], ['', { t: how, color: MUTED, max: 4 }]];
    }
    // A table: label column + one or two value columns. Returns the new y. A row is never cut
    // in half: when it doesn't fit above the footer it goes onto a new page (the table's name
    // is repeated with "continued"), so nothing is ever left out of the report.
    const table = (y, title, rows, cols) => {
      rows = rows.filter(r => r && r[1]);
      if (!rows.length) return y;
      const LW = 230, LH = 24, n = cols || 1, cw = (W - 2 * M - LW) / n;
      const setFont = val => { font(val.mono ? 15 : 17, !!val.bold); if (val.mono) x.font = (val.bold ? 'bold ' : '') + '15px ui-monospace, Consolas, monospace'; };
      const laid = rows.map(([k, ...vals]) => {
        const cells = vals.slice(0, n).map(v => { const val = v && typeof v === 'object' ? v : { t: v }; setFont(val); return { val, ls: wrap(val.t, cw - 12, val.max || 4) }; });
        return { k, cells, h: Math.max(1, ...cells.map(o => o.ls.length)) * LH + 10 };
      });
      // A table that fits on one page is kept whole: when it doesn't fit in what is left of
      // this page it starts on the next one, so its rows (and column headings) stay together.
      const all = 40 + laid.reduce((t, l) => t + l.h, 0);
      if (y + all > FOOT && 160 + all <= FOOT) y = newPage(true);
      let drawn = 0, headed = false;
      for (const { k, cells, h } of laid) {
        if (y + (headed ? 0 : 40) + h > FOOT) { y = newPage(true); headed = false; }
        if (!headed) {
          font(21, true); x.fillStyle = INK; x.fillText(title + (drawn ? ' (continued)' : ''), M, y); y += 14;
          x.strokeStyle = LINE; x.lineWidth = 1.5; x.beginPath(); x.moveTo(M, y); x.lineTo(W - M, y); x.stroke(); y += 26;
          headed = true;
        }
        font(17, true); x.fillStyle = MUTED; x.fillText(k, M, y);
        cells.forEach(({ val, ls }, i) => { x.fillStyle = val.color || INK; setFont(val); ls.forEach((t, j) => x.fillText(t, M + LW + i * cw, y + j * LH)); });
        y += h; drawn++;
      }
      return y + 14;
    };

    // A video client's use (Credit search): V = { title, verdict, still, first:[rows], how, noPic }.
    // ours.blob is then a still of the client's video, or missing when none is kept.
    const V = opts.video || null;
    const copyNow = await grabCopy(copy);
    let om = ours.meta;
    if (V) om = null; else if (om === undefined) { try { om = (await PP_META.read(new Uint8Array(await ours.blob.arrayBuffer()))).summary; } catch (e) { om = null; } }
    const cm = copyNow && copyNow.meta ? copyNow.meta.summary : null;
    const cr = credit(om, cm);
    id = await matchId(ours.hash, copy.url); const made = new Date();
    const same = copy.match === 'same';
    title = V ? V.title : (same ? 'Same photo found on ' : 'Possible copy found on ') + copy.site;
    newPage(false);
    // Header: logo, title, case details on the right.
    x.fillStyle = BLUE; x.beginPath(); x.roundRect ? x.roundRect(M, 52, 54, 54, 12) : x.rect(M, 52, 54, 54); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(M + 16, M + 15); x.lineTo(M + 24, M + 23); x.lineTo(M + 39, M + 6); x.stroke();
    font(15, true); x.fillStyle = '#6B7280'; x.fillText('PAGEPROOF · EVIDENCE OF USE', M + 74, 70);
    font(30, true); x.fillStyle = INK;
    x.fillText(wrap(title, 640, 1)[0], M + 74, 104);
    font(15); x.fillStyle = MUTED; x.textAlign = 'right';
    const metaLines = [opts.caseNo ? 'Case ' + opts.caseNo : 'No case number', 'Match ID ' + id, nowText(made), opts.collector ? 'Collected by ' + opts.collector : ''].filter(Boolean);
    metaLines.forEach((t, i) => { font(15, i < 2); x.fillText(t, W - M, 66 + i * 21); });
    x.textAlign = 'left';
    let y = 160;

    // The answer first.
    const vb = [V ? V.verdict : same ? 'Same photo' : 'Possible copy'];
    x.fillStyle = same ? '#FEF2F2' : '#FFFBEB'; x.strokeStyle = same ? RED : '#B45309'; x.lineWidth = 2;
    x.beginPath(); x.roundRect ? x.roundRect(M, y, W - 2 * M, 74, 12) : x.rect(M, y, W - 2 * M, 74); x.fill(); x.stroke();
    font(30, true); x.fillStyle = same ? RED : '#92400E'; x.fillText(vb[0], M + 24, y + 47);
    let vx = M + 24 + x.measureText(vb[0]).width + 34;
    font(18); x.fillStyle = INK;
    const bits = [];
    if (copy.pct >= 0 && copy.pct != null) bits.push(copy.pct + '% of the shared area lines up');
    if (V) bits.push(...(V.bits || []));
    const cw2 = copyNow ? copyNow.bmp.width : copy.w, ch2 = copyNow ? copyNow.bmp.height : copy.h;
    if (cw2 && ours.w && !V) { const a = (cw2 * ch2) / (ours.w * ours.h); bits.push('Their copy is ' + (Math.abs(cw2 / ch2 - ours.w / ours.h) / (ours.w / ours.h) > 0.06 ? 'cropped' : a > 1.15 ? 'bigger' : a < 0.85 ? 'smaller' : 'the same size') + ' (' + cw2 + ' × ' + ch2 + ')'); }
    if (cr === 'removed') bits.push('Credit removed');
    for (const b of bits) { if (vx + x.measureText(b).width > W - M - 20) break; x.fillText(b, vx, y + 45); vx += x.measureText(b).width + 30; }
    y += 108;

    // The two pictures. The boxes are only as tall as the pictures need (no empty grey bands
    // to waste ink), so more of the report fits on the first page.
    const ourImg = ours.blob ? await createImageBitmap(ours.blob) : null;
    const needH = img => img ? img.height * (CW - 24) / img.width + 24 : 0;
    const BH = Math.max(260, Math.min(470, Math.max(needH(ourImg), needH(copyNow && copyNow.bmp))));
    const box = async (img, x0, label, col, dashed, cap) => {
      if (img) { const s = Math.min((CW - 24) / img.width, (BH - 24) / img.height); const w = img.width * s, hh = img.height * s; x.drawImage(img, x0 + (CW - w) / 2, y + (BH - hh) / 2, w, hh); }
      else { font(17); x.fillStyle = MUTED; x.textAlign = 'center'; x.fillText(dashed ? 'Their ' + (V ? 'picture' : 'copy') + ' could not be downloaded now.' : 'No still of the video is kept in PageProof.', x0 + CW / 2, y + BH / 2); x.textAlign = 'left'; }
      x.strokeStyle = col; x.lineWidth = 4; x.setLineDash(dashed ? [14, 8] : []); x.strokeRect(x0 + 2, y + 2, CW - 4, BH - 4); x.setLineDash([]);
      font(16, true); x.fillStyle = col; x.fillText(label, x0, y + BH + 28);
      font(15); x.fillStyle = MUTED; wrap(cap, CW, 2).forEach((t, i) => x.fillText(t, x0, y + BH + 50 + i * 20));
    };
    await box(ourImg, M, V ? V.still : 'Your client\'s photo', BLUE, false, [ours.name, ours.client, ours.w ? ours.w + ' × ' + ours.h : ''].filter(Boolean).join(' · '));
    if (ourImg && ourImg.close) ourImg.close();
    await box(copyNow && copyNow.bmp, M + CW + G, V ? 'Picture on their page' : 'Their copy', ORANGE, true, [copy.url, cw2 ? cw2 + ' × ' + ch2 : ''].filter(Boolean).join(' · '));
    y += BH + 104;

    if (V) y = table(y, 'First publication', V.first);
    const reg = ours.reg;
    const seen = copy.times > 1 ? 'Seen ' + copy.times + ' times, last on ' + dayText(copy.lastSeen) : 'Not yet. Copies marked stolen are checked again every week.';
    y = table(y, 'Where and when', [
      ['Page', { t: copy.url, mono: true, max: 3 }],
      copy.title ? ['Page title', copy.title] : null,
      copy.pic && copy.pic.url ? ['Their picture', { t: (copy.pic.slide && copy.pic.slide.n ? 'Slide ' + copy.pic.slide.n + (copy.pic.slide.of ? ' of ' + copy.pic.slide.of : '') + ':  ' : '') + copy.pic.url, mono: true, max: 3 }] : null,
      copy.pic && copy.pic.exp ? ['', { t: 'The site signs this picture link, so it stops working on ' + dayText(copy.pic.exp) + '. The picture as downloaded today is fingerprinted below.', color: MUTED }] : null,
      copy.acct && copy.acct.handle ? ['Posted by', { t: (copy.acctInfo && copy.acctInfo.ok && copy.acctInfo.name && copy.acctInfo.name !== copy.acct.handle ? copy.acctInfo.name + ' (' + copy.acct.handle + ')' : copy.acct.handle) + (copy.acct.url ? '  ' + copy.acct.url : ''), mono: true, max: 2 }] : null,
      copy.pubMs ? ['Published', dayText(copy.pubMs)] : null,
      ...(V ? V.rows : []),
      // 4.94 : when the post went up, and how PageProof knows (Facebook and LinkedIn hide it).
      ...postedRows(copy),
      // Next round picks 6 and 8: when their picture was uploaded, and the Internet Archive copy.
      ...(typeof NX !== 'undefined' ? (u => u ? [['Uploaded', { t: [u.month ? u.month.text + ' (the month folder in their picture\'s address)' : '', u.server ? dayText(new Date(u.server.ms).toISOString()) + ' (the date their server gives for the file)' : ''].filter(Boolean).join('; '), max: 3 }]] : [])(NX.uploadOf(copy)) : []),
      copy.ia && copy.ia.url ? ['Internet Archive', { t: copy.ia.url + '  (saved ' + dayText(copy.ia.at) + ')', mono: true, max: 3 }] : null,
      copy.acctInfo && copy.acctInfo.ok ? ['The account', { t: [
        copy.acctInfo.followers != null ? copy.acctInfo.followers.toLocaleString('en-US') + ' ' + copy.acctInfo.fw + ' on ' + dayText(copy.acctInfo.at) : '',
        { blue: 'Verified', paid: 'Paid check (bought, not verification)', gold: 'Verified organisation (gold check)', grey: 'Government account (grey check)', meta: 'Instagram/Facebook check (paid or earned)', yes: 'Verified by the site', no: 'No check' }[copy.acctInfo.verified] || '',
        copy.acctInfo.type ? copy.acctInfo.type + (copy.acctInfo.typeSure === 'guess' ? ' (going by the profile)' : '') + (copy.acctInfo.category ? ': ' + copy.acctInfo.category : '') : '',
        copy.acctInfo.company ? 'Company: ' + copy.acctInfo.company + (copy.acctInfo.address ? ', ' + copy.acctInfo.address : '') : '',
        copy.acctInfo.country ? 'Based in ' + (copy.acctInfo.place || copy.acctInfo.country) : ''].filter(Boolean).join('. '), max: 3 }] : null,
      V ? null : reg ? ['Registration', [reg.va ? reg.va + ' (registered)' : '', reg.app ? 'application ' + reg.app : ''].filter(Boolean).join(' · ')] : ['Registration', { t: 'No registration number found in the client\'s folders', color: MUTED }],
      ours.path ? ['Client\'s file', { t: ours.path, mono: true, max: 3 }] : null,
      copy.use ? ['How it\'s used', copy.use] : null,
      // Discovery date = when this report is made (Ben 2026-12-02: the team reviews the copy and
      // enters it in the portal when they print the report), so it matches the portal card.
      ['Discovery date', nowText(made)],
      copy.by || (copy.engines && copy.engines.length) ? ['Found by', (copy.by || 'PageProof') + (copy.engines && copy.engines.length ? ' (' + copy.engines.map(e => ENG[e] || e).join(', ') + ')' : '')] : null,
      V ? null : ['Seen again', seen],
    ]);
    // About this use: dates, damages, the credit line on their page and signs it was on purpose.
    const ck = opts.checks;
    if (ck) {
      const pf = ck.pf && ck.pf.ok ? ck.pf : null, dm = ck.damages;
      const dmCol = dm && dm.lvl === 'bad' ? RED : dm && dm.lvl === 'warn' ? ORANGE : dm && dm.lvl === 'ok' ? GREEN : MUTED;
      y = table(y, 'About this use', [
        ck.pub ? ['First published', dayText(ck.pub.date) + ' (from ' + ck.pub.from + ')'] : null,
        dm && dm.lvl ? ['Damages', { t: dm.title + '. ' + dm.text, color: dmCol }] : null,
        pf ? ['Credit on their page', pf.credit ? '"' + pf.credit + '"' : { t: 'No credit line next to the photo', color: MUTED }] : null,
        ck.purpose && ck.purpose.length ? ['Signs it was on purpose', { t: ck.purpose.join(' · '), color: RED }] : null,
        ck.kind ? ['Kind of site', ck.kind] : null,
      ]);
    }
    if (!V && (om || cm)) {
      const rm = { t: 'Removed', color: RED, bold: true };
      const pair = (k, a, b) => a || b ? [k, a || '—', b || (a ? rm : '—')] : null;
      y = table(y, 'Hidden data compared', [
        ['', { t: 'Your client\'s', color: BLUE, bold: true }, { t: copyNow ? 'Theirs' : 'Theirs (not downloaded)', color: ORANGE, bold: true }],
        pair('Photographer', om && om.creator, cm && cm.creator), pair('Copyright', om && om.copyright, cm && cm.copyright), pair('Credit', om && om.credit, cm && cm.credit),
        pair('Camera', om && om.camera, cm && cm.camera), pair('Taken', om && om.taken, cm && cm.taken),
      ].filter(Boolean), 2);
    }
    const ow = opts.owner;
    if (ow && (ow.name || (ow.clues && ow.clues.length))) {
      y = table(y, 'Who\'s behind this site', [
        ow.name ? ['Probably run by', ow.name + (ow.kind ? ' (' + ow.kind + ')' : '')] : null,
        ow.how && ow.how.length ? ['How PageProof knows', ow.how.join(' · ')] : null,
        ...(ow.clues || []).slice(0, 5).map(cl => [cl.title, cl.value + (cl.src ? ' (' + cl.src + ')' : '')]),
      ]);
    }
    y = table(y, 'Fingerprints (SHA-256)', [
      ours.hash && ours.blob ? [V ? 'Client\'s still' : 'Your client\'s file', { t: ours.hash, mono: true }] : null,
      [V ? 'Their picture (today)' : 'Their copy (today)', copyNow ? { t: copyNow.sha + (copyNow.which === 'preview' ? '  (the search site\'s preview: the full picture would not download)' : ''), mono: true } : { t: 'Could not be downloaded when this report was made', color: MUTED }],
      copyNow ? ['Downloaded from', { t: copyNow.src.startsWith('data:') ? '(shown inside the search page)' : copyNow.src, mono: true, max: 2 }] : null,
    ]);
    // 4.47 (pick): the last page, the match itself.
    let ov = null;
    if (copyNow && ours.blob && opts.overlay !== false && !(V && !V.match)) { try { ov = await matchPage(ours, copyNow.bmp, copy, id, opts, pages.length + 1); } catch (e) { console.warn('PageProof: no match picture', e); } }
    // Footers, now the number of pages is known. Kept well inside the edge so a printer's
    // unprintable border never cuts the page number off.
    const total = pages.length + (ov ? 1 : 0);
    pages.forEach((pc, i) => {
      x = pc.getContext('2d');
      x.strokeStyle = LINE; x.lineWidth = 1.5; x.beginPath(); x.moveTo(M, H - 104); x.lineTo(W - M, H - 104); x.stroke();
      font(15); x.fillStyle = MUTED;
      if (i === 0) x.fillText(wrap('Made by PageProof ' + api.runtime.getManifest().version + ' on this computer. Nothing was uploaded. ' + (V ? 'The pictures were downloaded and compared on this computer.' : 'Each result was downloaded and lined up with the client\'s photo on this computer.'), W - 2 * M, 1)[0], M, H - 78);
      x.textAlign = 'right'; x.fillText('Match ID ' + id + '  ·  Page ' + (i + 1) + ' of ' + total, W - M, H - 54); x.textAlign = 'left';
    });
    if (copyNow && copyNow.bmp.close) copyNow.bmp.close();
    return { pages, id, credit: cr, copySha: copyNow && copyNow.sha, match: ov };
  }

  // 4.47 (pick): the match picture. Your client's photo with their copy laid over it in the
  // same place (the Compare line-up, worked out again here at full size), the matching details
  // marked and the shared area outlined, and one plain sentence under it. Returns
  // { canvas, details, pct } or null when the two can't be lined up.
  async function matchPage(ours, theirs, copy, id, opts, pageNo) {
    const N = opts.video ? 'still' : 'photo';
    if (typeof PP_ALIGN === 'undefined') return null;
    await PP_ALIGN.ready;
    const big = await createImageBitmap(ours.blob);
    const f = Math.min(1, 1400 / Math.max(big.width, big.height));
    const A = f < 1 ? await createImageBitmap(big, { resizeWidth: Math.round(big.width * f), resizeHeight: Math.round(big.height * f), resizeQuality: 'high' }) : big;
    // The line-up is worked out on A (at most 1400 pixels, as before, so the numbers don't
    // change); the full-size photo is what gets printed, in exactly the same place.
    try {
      const best = await PP_ALIGN.align(A, theirs, undefined, { pts: true });
      if (!best || best.sc.lines < 0.3) return null;
      const W = 1240, H = LETTER_H, M = 64;
      const c = new OffscreenCanvas(W * S, H * S), x = c.getContext('2d'); x.scale(S, S);
      const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
      const font = (px, bold) => { x.font = (bold ? 'bold ' : '') + px + 'px ' + FONT; };
      const INK = '#111827', MUTED = '#4B5563', BLUE = '#2A4BE0', ORANGE = '#C2410C', LINE = '#D1D5DB';
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
      font(15, true); x.fillStyle = '#6B7280'; x.fillText('PAGEPROOF · EVIDENCE OF USE · THE MATCH', M, 70);
      font(30, true); x.fillStyle = INK; x.fillText('How the two pictures line up', M, 106);
      font(15); x.fillStyle = MUTED; x.textAlign = 'right'; x.fillText('Match ID ' + id, W - M, 70); x.textAlign = 'left';
      // The picture: your photo, their copy over it at half strength, in the place it fits.
      // No grey band around it: the picture sits right under the heading.
      const BW = W - 2 * M, top = 140;
      const k = Math.min(BW / A.width, 1000 / A.height), ox = M + (BW - A.width * k) / 2, oy = top, BH = A.height * k;
      x.drawImage(big, ox, oy, A.width * k, A.height * k);
      x.save();
      x.beginPath(); x.rect(ox, oy, A.width * k, A.height * k); x.clip();
      x.translate(ox, oy);
      x.globalAlpha = 0.5; PP_ALIGN.drawCopy(x, theirs, best, k); x.globalAlpha = 1;
      // The shared area: where their copy sits on your photo.
      x.strokeStyle = ORANGE; x.lineWidth = 4; x.setLineDash([14, 8]); PP_ALIGN.drawCopy(x, theirs, best, k, 0, 0, true); x.setLineDash([]);
      // The matching details.
      const pts = best.pts || [];
      for (const [px, py] of pts) { x.beginPath(); x.arc(px * k, py * k, 4.5, 0, Math.PI * 2); x.fillStyle = '#22C55E'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke(); }
      x.restore();
      x.strokeStyle = BLUE; x.lineWidth = 4; x.strokeRect(ox, oy, A.width * k, A.height * k);
      const pct = Math.round(best.sc.lines * 100), details = best.inliers || pts.length;
      let y = top + BH + 56;
      font(24, true); x.fillStyle = INK;
      x.fillText(details ? `${details.toLocaleString('en-US')} details line up across ${pct}% of the shared area.` : `${pct}% of the shared area lines up.`, M, y);
      y += 40; font(18); x.fillStyle = MUTED;
      const lines = [
        "Blue edge: your client's " + (opts.video ? 'video still' : 'photo') + ". Dashed orange: where their copy sits on it once lined up" + (best.flip ? ' (their copy is mirrored)' : '') + '.',
        'Their copy is laid over the ' + N + ' at half strength, so anything that differs shows as a double image.',
        details ? 'Green dots: matching details, the same small points found in both pictures, in the same places.' : '',
        "Lettering, logos or a headline put over the copy don't count against the match: only the " + (opts.video ? 'picture' : 'photo') + " itself is compared.",
        'Worked out on this computer when this report was made, with the copy as downloaded today. Anyone can repeat it on the Compare page.',
      ].filter(Boolean);
      // Every sentence printed in full, wrapped onto a second line when it is long.
      const wrapLine = t => { const out = []; let line = ''; for (const w of t.split(' ')) { const tr = line ? line + ' ' + w : w; if (line && x.measureText(tr).width > W - 2 * M) { out.push(line); line = w; } else line = tr; } if (line) out.push(line); return out; };
      for (const t of lines) { for (const l of wrapLine(t)) { x.fillText(l, M, y); y += 27; } y += 5; }
      x.strokeStyle = LINE; x.lineWidth = 1.5; x.beginPath(); x.moveTo(M, H - 104); x.lineTo(W - M, H - 104); x.stroke();
      font(15); x.fillStyle = MUTED; x.textAlign = 'right'; x.fillText('Match ID ' + id + '  ·  Page ' + (pageNo || 2) + ' of ' + (pageNo || 2), W - M, H - 54); x.textAlign = 'left';
      return { canvas: c, details, pct };
    } finally { A.close && A.close(); if (A !== big) big.close && big.close(); }
  }

  // Make the PDF. Returns { blob, name, id }.
  async function make(ours, copy, opts = {}) {
    const pg = await page(ours, copy, opts);
    const pages = [];
    for (const cv of [...pg.pages, ...(pg.match ? [pg.match.canvas] : [])]) {
      const j = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
      pages.push({ jpeg: new Uint8Array(await j.arrayBuffer()), width: cv.width, height: cv.height, ...LETTER_PT });
    }
    const pdf = makePdf(pages,
      { title: 'PageProof evidence report', subject: ours.name + ' found on ' + copy.url });
    const base = ours.name.replace(/\.[a-z0-9]+$/i, '').replace(/[^\w.-]+/g, '_').slice(0, 40);
    const name = 'PageProof_evidence_' + (opts.caseNo ? opts.caseNo.replace(/[^\w.-]+/g, '_') + '_' : '') + base + '_' + copy.site.replace(/[^\w.-]+/g, '_') + '_' + pg.id + '.pdf';
    return { blob: pdf, name, id: pg.id, credit: pg.credit, copySha: pg.copySha, match: pg.match ? { details: pg.match.details, pct: pg.match.pct } : null };
  }
  // Ask for the case number when saving (it is never kept in a box, so it can't be left on the
  // wrong case). Resolves with the number ('' if left empty) or null if cancelled.
  function ask(what = 'Save evidence report') {
    return new Promise(resolve => {
      const d = document.createElement('dialog');
      d.className = 'pp-ask';
      d.innerHTML = '<form method="dialog" style="display:flex;flex-direction:column;gap:12px;min-width:min(420px,86vw)">' +
        '<b style="font-size:18px"></b><label style="display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600">Case number <span style="font-weight:400;opacity:.75">from the legal portal. Leave it empty if there is none yet.</span>' +
        '<input name="c" autocomplete="off" style="font:inherit;font-size:16px;padding:9px 12px;border-radius:10px;border:1px solid var(--line,#ccd);background:var(--surface,#fff);color:var(--ink,#111)"></label>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end"><button value="cancel" type="submit" class="btn">Cancel</button><button value="ok" type="submit" class="btn primary">Save</button></div></form>';
      d.querySelector('b').textContent = what;
      d.style.cssText = 'border:1px solid var(--line,#ccd);border-radius:16px;padding:22px;background:var(--surface,#fff);color:var(--ink,#111);box-shadow:0 20px 60px rgba(0,0,0,.35)';
      document.body.appendChild(d);
      const input = d.querySelector('input');
      d.addEventListener('close', () => { const v = d.returnValue === 'ok' ? input.value.trim().slice(0, 80) : null; d.remove(); resolve(v); });
      d.showModal(); input.focus();
    });
  }
  return { make, matchId, grabCopy, credit, ask };
})();
