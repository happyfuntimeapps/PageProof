// Next round (2026-12-03, Ben's picks) in Copies found:
//  3  Edge cut off: their copy leaves out a strip of your client's photo (often where a name or
//     watermark sits). The strip is shown in the panel so you can see what was there.
//  4  Posted before your client took it: their date is older than the camera date. Stolen asks once.
//  5  "N more on this site": after an answer, the other new copies on that site (or that account)
//     for the same client can get the same answer in one press.
//  6  Uploaded: the month in their picture's address (…/uploads/2025/03/…) and the date their
//     server gives for the file (Last-Modified).
//  8  Internet Archive copy when a copy is marked Stolen (Settings › General › Capturing, off unless
//     turned on: the saved page is public on archive.org).
const NX = (() => {
  const SIDE = { t: 'top', b: 'bottom', l: 'left', r: 'right' };
  const DAY = 864e5;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const fmtDay = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  // ---------------------------------------------------------------- 3. Edge cut off
  function cutSides(c) {
    const cut = c && c.cut;
    if (!cut) return [];
    return ['t', 'b', 'l', 'r'].filter(k => cut[k] >= 0.04).sort((a, b) => cut[b] - cut[a]);
  }
  // "bottom 14%, right 6%"
  function cutWords(c) { return cutSides(c).map(k => SIDE[k] + ' ' + Math.round(c.cut[k] * 100) + '%').join(', '); }
  // The biggest strip they cut off, drawn from your client's photo with a red outline.
  // src is a plain picture address (never one with extra attributes after it: that left the strip blank).
  // With no address yet, the strip waits and is filled from your client's photo above once it loads.
  function cutStrip(c, p, src, pid) {
    const ks = cutSides(c);
    if (!ks.length || !p || !p.w || !p.h || (!src && !pid)) return '';
    const k = ks[0], v = Math.max(0.04, Math.min(0.6, c.cut[k])), across = k === 't' || k === 'b';
    const pos = { t: 'top', b: 'bottom', l: 'left', r: 'right' }[k];
    // The strip keeps the photo's real shape: its box is sized from the strip's own width and height
    // and never stretched to fill the panel (align-self:flex-start; a flex column stretches by default).
    const sw = across ? p.w : Math.max(1, Math.round(p.w * v)), sh = across ? Math.max(1, Math.round(p.h * v)) : p.h;
    const H = across ? 180 : 150, wMax = (H * sw / sh).toFixed(1);
    const box = `align-self:flex-start;width:min(100%, ${wMax}px);aspect-ratio:${sw} / ${sh};` + (across
      ? `background-size:100% ${(100 / v).toFixed(2)}%;background-position:center ${pos}`
      : `background-size:${(100 / v).toFixed(2)}% 100%;background-position:${pos} center`);
    return `<div class="nx-cut"><div class="nx-strip"${pid ? ` data-our="${esc(pid)}"` : ''} role="img" aria-label="The ${SIDE[k]} strip of your client's photo that their copy leaves out" style="${box}${src ? `;background-image:url(&quot;${esc(src)}&quot;)` : ''}"></div><span class="faint">The ${SIDE[k]} ${Math.round(v * 100)}% of your client's photo, which their copy leaves out. Is a name or watermark there?</span></div>`;
  }

  // ---------------------------------------------------------------- 6. Uploaded
  // The month in their picture's address: the file sits right under /YYYY/MM/ (or /YYYY/MM/DD/), as
  // WordPress and many news sites store uploads.
  function monthOf(url) {
    let path = '';
    try { path = new URL(url).pathname; } catch (e) { return null; }
    const m = /\/((?:19|20)\d\d)\/(0[1-9]|1[0-2])\/(?:(?:0[1-9]|[12]\d|3[01])\/)?[^/]+\.(?:jpe?g|png|webp|gif|avif)$/i.exec(path);
    if (!m) return null;
    const y = +m[1], mo = +m[2], now = new Date();
    if (y < 1995 || y > now.getFullYear() || (y === now.getFullYear() && mo > now.getMonth() + 1)) return null;
    return { y, m: mo, text: MONTHS[mo - 1] + ' ' + y, start: Date.UTC(y, mo - 1, 1), end: Date.UTC(y, mo, 1) - 1 };
  }
  function uploadOf(c) {
    if (!c) return null;
    const month = /^https?:/i.test(c.img || '') ? monthOf(c.img) : null;
    const server = c.upl && c.upl.ms ? { ms: c.upl.ms, text: fmtDay(c.upl.ms) } : null;
    return month || server ? { month, server } : null;
  }
  // The date their server gives for the picture file, asked once (a HEAD request, signed out).
  const UPL_BUSY = new Set();
  async function readUpload(c) {
    if (!c || c.upl || UPL_BUSY.has(c.id) || isSoc(c) || !/^https?:/i.test(c.img || '') || navigator.webdriver) return false;
    UPL_BUSY.add(c.id);
    let upl = { at: new Date().toISOString() };
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(c.img, { method: 'HEAD', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
        const ms = Date.parse(r.headers.get('last-modified') || '');
        if (r.ok && ms > Date.UTC(1995, 0, 1) && ms < Date.now() + DAY) upl.ms = ms;
      } finally { clearTimeout(t); }
    } catch (e) { upl.fail = 1; }
    finally { UPL_BUSY.delete(c.id); }
    c.upl = upl;
    const cc = await FC.DB.get('copies', c.id).catch(() => null);
    if (cc) { cc.upl = upl; await FC.DB.put('copies', cc); FCD_STALE = true; }
    return !!upl.ms;
  }
  function uploadRow(c) {
    const u = uploadOf(c);
    if (!u) return '';
    const parts = [];
    if (u.month) parts.push(`<b>${esc(u.month.text)}</b> <span class="muted" style="font-size:12.5px">from the month folder in their picture's address</span>`);
    if (u.server) parts.push(`<b>${esc(u.server.text)}</b> <span class="muted" style="font-size:12.5px">the date their server gives for the file (it can be later than the real upload when a site saves its pictures again)</span>`);
    return `<dt>Uploaded</dt><dd>${parts.join('<br>')}</dd>`;
  }

  // ---------------------------------------------------------------- 4. Posted before the camera date
  // Their earliest known date: the post date, else the end of the upload month (never the server
  // date alone: a file re-saved later says nothing about when it first went up, but one that is
  // older than the photo does).
  function theirFirst(c) {
    const pd = typeof pdOf === 'function' ? pdOf(c) : null;
    if (pd && pd.ms) return { ms: pd.ms, what: 'Their post date' };
    const u = uploadOf(c);
    if (u && u.month) return { ms: u.month.end, what: 'Their upload month (' + u.month.text + ')', month: 1 };
    if (u && u.server) return { ms: u.server.ms, what: 'Their server\'s file date', server: 1 };
    return null;
  }
  function beforeCam(c, p) {
    if (!p || !p.cam) return null;
    const cam = Date.parse(p.cam + 'T00:00:00Z');
    const t = theirFirst(c);
    if (!t || !cam || t.ms >= cam - DAY) return null;
    const camTxt = new Date(cam).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
    const theirTxt = t.month ? t.what.replace(/^Their upload month \((.*)\)$/, '$1') : fmtDay(t.ms);
    return { cam, camTxt, theirTxt, ms: t.ms, server: t.server, what: t.what, text: `${t.what} (${theirTxt}) is before your client's camera date (${camTxt}). Check that this really is your client's photo, or that the camera clock was right.` };
  }
  const CAM_BUSY = new Set();
  function camSoon(p) {
    if (!p || p.camTried || CAM_BUSY.has(p.id) || !FC.camDate || navigator.webdriver) return;
    CAM_BUSY.add(p.id);
    FC.camDate(p).then(d => { if (d && FCD && state.shown === 'found' && state.open) renderAuto(); }).catch(() => {}).finally(() => CAM_BUSY.delete(p.id));
  }
  // Stolen asks once when their date is before the camera date. true = go on.
  function camGate(c) {
    const p = FCD && FCD.photos.get(c.photo);
    const b = beforeCam(c, p);
    if (!b) return Promise.resolve(true);
    return new Promise(resolve => {
      const d = document.createElement('dialog');
      d.className = 'pp-ask camgate';
      d.style.cssText = 'border:1px solid var(--line);border-radius:16px;padding:22px;background:var(--surface);color:var(--ink);box-shadow:0 20px 60px rgba(0,0,0,.35)';
      d.innerHTML = `<form method="dialog" style="display:flex;flex-direction:column;gap:12px;width:min(480px,86vw)">
        <b style="font-size:18px">Are you sure?</b>
        <span style="font-size:14px">${esc(b.text)}</span>
        <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button value="cancel" type="submit" class="btn primary">Cancel</button><button value="yes" type="submit" class="btn stolen">Mark Stolen anyway</button></div></form>`;
      document.body.appendChild(d);
      d.addEventListener('keydown', e => e.stopPropagation());
      // Answered from the buttons themselves (and Esc), not only the dialog's close event, which
      // was seen not to fire now and then; then a second answer for this copy waited for ever.
      let done = false;
      const end = v => { if (done) return; done = true; try { d.close(); } catch (e) { /* already closed */ } d.remove(); resolve(v === 'yes'); };
      d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); end(e.submitter ? e.submitter.value : 'cancel'); });
      d.addEventListener('cancel', e => { e.preventDefault(); end('cancel'); });
      d.addEventListener('close', () => end(d.returnValue));
      d.showModal();
    });
  }

  // ---------------------------------------------------------------- 5. N more on this site
  function moreOnSite(c) {
    if (!c || !FCD) return [];
    const soc = isSoc(c);
    if (soc && !(c.acct && c.acct.key)) return [];
    const g = soc ? acctGroup(c.acct.key) : FC.baseOf(c.site);
    return FCD.copies.filter(x => x.id !== c.id && x.status === 'new' && !PEND.has(x.id) && isSoc(x) === soc && (x.clientName || '') === (c.clientName || '')
      && (soc ? !!(x.acct && x.acct.key) && acctGroup(x.acct.key) === g : FC.baseOf(x.site) === g) && visible(x) && !ruleHidden(x));
  }
  const MORE_VERB = { stolen: 'Stolen', licensed: 'Licensed', removed: 'Removed' };   // answers that show the bar
  function showMore(c, status) {
    const old = document.getElementById('siteMore'); if (old) old.remove();
    if (!MORE_VERB[status]) return;
    const more = moreOnSite(c);
    if (!more.length) return;
    const soc = isSoc(c), where = soc ? c.acct.handle : FC.baseOf(c.site), n = more.length;
    const bar = document.createElement('div');
    bar.id = 'siteMore';
    bar.className = 'banner info fastask nx-more';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<div style="flex:1 1 240px"><b>${n} more new ${n === 1 ? 'copy' : 'copies'} ${soc ? 'from' : 'on'} ${esc(where)}</b><div style="font-size:13.5px">${c.clientName ? 'For ' + esc(c.clientName) + '. ' : ''}Judge ${n === 1 ? 'it' : 'each one'} yourself: nothing else was changed.</div></div><button class="btn primary" data-act="morelook">Look at ${n === 1 ? 'it' : 'them'}</button><button class="btn ghost" data-act="moreno" aria-label="Close">✕</button>`;
    bar.dataset.ids = JSON.stringify(more.map(x => x.id));
    bar.dataset.status = status;
    bar.dataset.q = soc ? c.acct.handle : FC.baseOf(c.site);
    bar.dataset.client = c.clientName || '';
    document.body.appendChild(bar);
    clearTimeout(showMore.t);
    showMore.t = setTimeout(() => { if (document.getElementById('siteMore') === bar) bar.remove(); }, 30000);
  }
  Object.assign(ACTS, {
    moreno: () => { const b = document.getElementById('siteMore'); if (b) b.remove(); },
    morelook: async () => {
      const b = document.getElementById('siteMore'); if (!b) return;
      b.remove();
      state.fq = String(b.dataset.q || '').toLowerCase();
      if (b.dataset.client) state.fClient = b.dataset.client;
      state.fFilter = 'New';
      if (state.open && FCD) { const o = FCD.copies.find(x => x.id === state.open); if (!o || o.status !== 'stolen') state.open = ''; }
      await render(true);
    },
  });

  // ---------------------------------------------------------------- 8. Internet Archive copy
  let archOn = false;
  api.storage.local.get('ppArchive').then(r => { archOn = r.ppArchive === true; }).catch(() => {});
  api.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.ppArchive) archOn = ch.ppArchive.newValue === true; });
  let archLine = Promise.resolve();
  const ARCH_BUSY = new Set();
  // A snapshot address: https://web.archive.org/web/20251203141516/https://…
  const SNAP = /^https:\/\/web\.archive\.org\/web\/(\d{14})\//;
  async function archiveOne(c) {
    const url = (c.rp && c.rp.post) || c.url;
    let ia = { at: new Date().toISOString() };
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 90000);
      let snap = '';
      try {
        // Ben (2026-12-02): the team signs in to archive.org to make proper saves, so the save goes with
        // the archive.org sign-in already in this browser (credentials: 'include'). Not signed in: an
        // anonymous save, as before.
        const r = await fetch('https://web.archive.org/save/' + url, { credentials: 'include', redirect: 'follow', signal: ctl.signal });
        if (SNAP.test(r.url || '')) snap = r.url;
        const loc = r.headers.get('content-location') || '';
        if (!snap && /^\/web\/\d{14}\//.test(loc)) snap = 'https://web.archive.org' + loc;
      } finally { clearTimeout(t); }
      if (!snap) {
        // The save page did not say where: ask which copy is newest, and take it if it is from the last 10 minutes.
        const r2 = await fetch('https://archive.org/wayback/available?url=' + encodeURIComponent(url), { credentials: 'omit' });
        const j = await r2.json().catch(() => null);
        const s = j && j.archived_snapshots && j.archived_snapshots.closest;
        if (s && s.available && s.timestamp) {
          const ts = s.timestamp, ms = Date.UTC(+ts.slice(0, 4), +ts.slice(4, 6) - 1, +ts.slice(6, 8), +ts.slice(8, 10), +ts.slice(10, 12), +ts.slice(12, 14));
          if (Date.now() - ms < 10 * 60000) snap = String(s.url).replace(/^http:/, 'https:');
        }
      }
      if (snap) ia.url = snap; else ia.fail = 'The Internet Archive did not save it (some sites block it).';
    } catch (e) { ia.fail = 'The Internet Archive could not be reached (' + ((e && e.name === 'AbortError') ? 'it took too long' : (e && e.message) || e) + ').'; }
    c.ia = ia;
    const cc = await FC.DB.get('copies', c.id).catch(() => null);
    if (cc) { cc.ia = ia; await FC.DB.put('copies', cc); FCD_STALE = true; }
    if (typeof PP_STATS !== 'undefined') PP_STATS.add(ia.url ? 'archive.saved' : 'archive.failed');
    return ia;
  }
  // One at a time, in the background, so a run of Stolen answers never piles up requests.
  function archive(c, force) {
    if (!c || !/^https?:/i.test(c.url || '') || ARCH_BUSY.has(c.id) || (!archOn && !force) || (c.ia && c.ia.url && !force) || navigator.webdriver) return;
    ARCH_BUSY.add(c.id);
    archLine = archLine.then(() => archiveOne(c)).catch(() => {}).finally(() => { ARCH_BUSY.delete(c.id); if (state.open === c.id) renderAuto(); });
  }
  function onAnswer(ids, status) {
    if (status !== 'stolen' || !archOn || !FCD) return;
    for (const id of ids.slice(0, 20)) { const c = FCD.copies.find(x => x.id === id); if (c && !c.ia) archive(c); }
  }
  function iaLine(c) {
    if (!c || (c.status !== 'stolen' && !c.ia)) return '';
    if (ARCH_BUSY.has(c.id)) return '<div class="keptline nx-ia"><span class="muted">Saving a copy at the Internet Archive…</span></div>';
    if (c.ia && c.ia.url) return `<div class="keptline nx-ia"><span class="tag ok">Internet Archive copy</span><span class="muted">Saved ${esc(shortDate(c.ia.at))}</span><a href="${safeUrl(c.ia.url)}" target="_blank" rel="noreferrer">Open it</a><button class="linkbtn" data-act="copytext" data-v="${esc(c.ia.url)}">Copy link</button></div>`;
    if (c.ia && c.ia.fail) return `<div class="keptline nx-ia"><span class="tag warn">No Internet Archive copy</span><span class="muted">${esc(c.ia.fail)}</span><button class="linkbtn" data-act="iasave" data-v="${esc(c.id)}">Try again</button></div>`;
    return `<div class="keptline nx-ia"><span class="muted">No Internet Archive copy yet.${archOn ? '' : ' (Turn it on for every Stolen copy in Settings › General › Capturing.)'}</span><button class="linkbtn" data-act="iasave" data-v="${esc(c.id)}" title="The saved page is public on archive.org">Save one now</button></div>`;
  }
  Object.assign(ACTS, {
    iasave: v => { const c = FCD && FCD.copies.find(x => x.id === v); if (!c) return; archive(c, true); toast('Saving a copy at the Internet Archive. It can take a minute.'); setTimeout(() => renderAuto(), 300); },
  });

  return { cutSides, cutWords, cutStrip, monthOf, uploadOf, readUpload, uploadRow, beforeCam, camSoon, camGate, moreOnSite, showMore, archive, onAnswer, iaLine, isArchOn: () => archOn };
})();
