// What the glass look adds besides its looks (2026-12-21, Ben's glass picks, part 2).
//   22 the wallpaper's corner glows amber or red when something needs you (newlook.js sets data-glstat)
//   23 filtered to one client: the wallpaper takes that client's colour, with a "Working in" chip
//   24 drop a file anywhere in PageProof: frosted targets for each tool
//   26 "Who's behind this site" peeks in over the right half of the copy window instead of leaving the list
//   28 a jump rail on the right edge of All copies: one mark per client, red where strong claims are
//   29 the Stolen steps and "Stop searching" open beside the button you pressed
//   33 the copy panel slides in (glass.css; only the first time it opens, not on every copy)
// The looks only show while the glass look is on (html.glass); the time-savers (23 chip, 24, 26,
// 28, 29) work on every level, in plain colours when glass is Off.

// 35: the last 14 days (up to a day) for the small lines on number tiles.
// fcDays = searches and new copies a day (fc-store.js dayLog, 21 days kept).
const glDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function gl14(end = new Date()) { return Array.from({ length: 14 }, (_, i) => { const d = new Date(end); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 13 + i); return glDay(d); }); }
async function glSearchDays(end) {
  const all = (await api.storage.local.get('fcDays')).fcDays || {}, first = Object.keys(all).sort()[0];
  const per = f => gl14(end).map(k => all[k] ? all[k][f] || 0 : first && k > first ? 0 : null);
  return { searched: per('full'), found: per('found') };
}
// Nothing to draw (no numbers yet) = no line, never a flat one.
const glLine = (vals, col, label) => vals && vals.some(v => v) && vals.filter(v => v != null).length > 1 ? `<span class="gl-spark" style="--c:${col}" title="The last 2 weeks, day by day">${ssSpark(vals, '', label)}</span>` : '';

const PP_GLASS = (() => {
  const root = document.documentElement;
  const glassOn = () => root.classList.contains('glass');
  const motionOK = () => { try { return !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };

  // ------------------------------------------------------------ 23 working in one client
  function clientMark() {
    const top = document.querySelector('.top'); if (!top) return;
    let chip = document.getElementById('glClient');
    const name = state.shown === 'found' && route() === 'found' && state.fClient && state.fClient !== 'Any' ? state.fClient : '';
    if (!name) { if (chip) chip.remove(); root.style.removeProperty('--gl-ctint'); delete root.dataset.glclient; return; }
    const col = typeof avColor === 'function' ? avColor(name) : '#0F6CBD';
    root.style.setProperty('--gl-ctint', col); root.dataset.glclient = '1';
    const html = `${typeof avatar === 'function' ? avatar(name, 22) : ''}<span>Working in <b>${esc(name)}</b></span><button class="glc-x" data-act="glclient" aria-label="Show every client" title="Show every client">✕</button>`;
    if (!chip) {
      chip = document.createElement('span'); chip.id = 'glClient'; chip.className = 'gl-chip'; chip.setAttribute('role', 'status');
      const s = top.querySelector('#topSearch'); if (s) s.after(chip); else top.prepend(chip);
    }
    if (chip.dataset.n !== name) { chip.dataset.n = name; chip.innerHTML = html; }
  }
  ACTS.glclient = () => { state.fClient = 'Any'; render(true); };

  // ------------------------------------------------------------ 28 the jump rail on All copies
  // 2026-12-23 (Ben): the bar is exactly as tall as the part of the list on the screen (from the column
  // names, or the top bar once you scroll, to the end of the list), stands clear of it, and its marks
  // and blue part are places in the list, not in the whole page.
  let railT = 0, railRaf = 0, railH = 0;
  const railList = () => view.querySelector('.found-card .cbody');
  function rail() {
    let r = document.getElementById('glRail');
    const heads = state.shown === 'found' && route() === 'found' && state.fView === 'client' ? [...view.querySelectorAll('.ghead.chead')] : [];
    const H = heads.length < 3 ? 0 : document.documentElement.scrollHeight;
    const list = railList();
    if (heads.length < 3 || H < innerHeight * 2.5 || !list) { if (r) r.remove(); document.body.classList.remove('has-rail'); return; }
    document.body.classList.add('has-rail');
    if (!r) {
      r = document.createElement('nav'); r.id = 'glRail'; r.className = 'gl-rail'; r.setAttribute('aria-label', 'Jump to a client');
      r.innerHTML = '<i class="glr-thumb" aria-hidden="true"></i><div class="glr-marks"></div><div class="glr-tip" role="tooltip" hidden></div>';
      document.body.appendChild(r);
      r.addEventListener('click', e => { const m = e.target.closest('.glr-m'); if (!m) return; const h = view.querySelector(`.ghead.chead[data-v="${CSS.escape(m.dataset.k)}"]`); if (!h) return;
        const topH = parseFloat(getComputedStyle(root).getPropertyValue('--top-h')) || 64;
        // (the heading sticks under the column names, so its first copy says how far it still is)
        const list = h.nextElementSibling, stick = getComputedStyle(h).position === 'sticky' ? parseFloat(getComputedStyle(h).top) || 0 : 0;
        const off = () => stick && list ? list.getBoundingClientRect().top - h.offsetHeight - stick : h.getBoundingClientRect().top - topH - 8, go = behavior => window.scrollTo({ top: off() + scrollY, behavior });
        // Rows further down are only measured once they come on screen, so the place can shift a
        // little on the way: put right when the scroll ends (unless you scroll yourself).
        let again = 0;
        const settle = () => { if (h.isConnected && Math.abs(off()) > 3 && again++ < 6) { go('auto'); requestAnimationFrame(() => requestAnimationFrame(settle)); } };
        const fix = () => { stop(); settle(); }, stop = () => { removeEventListener('scrollend', fix); removeEventListener('wheel', stop); clearTimeout(t); }, t = setTimeout(stop, 2000);
        addEventListener('scrollend', fix); addEventListener('wheel', stop, { passive: true });
        go(motionOK() && glassOn() ? 'smooth' : 'auto'); });
      r.addEventListener('mouseover', e => { const m = e.target.closest('.glr-m'); const t = r.querySelector('.glr-tip'); if (!m) { t.hidden = true; return; }
        t.innerHTML = m.dataset.tip; t.hidden = false; t.style.top = (m.offsetTop - 14) + 'px'; });
      r.addEventListener('mouseleave', () => { r.querySelector('.glr-tip').hidden = true; });
    }
    // The same rule Home counts with: a site you marked Stolen before makes a claim strong too.
    const known = typeof FCD !== 'undefined' && FCD && typeof FC_RULES !== 'undefined';
    const by = new Map(known ? FCD.copies.map(c => [c.id, c]) : []), bases = new Set(known ? FCD.copies.filter(c => c.status === 'stolen').map(c => FC.baseOf(c.site)) : []);
    const strongOf = ids => { let s = 0; for (const id of ids || []) { const c = by.get(id); if (c && FC_RULES.isStrong(c, bases)) s++; } return s; };
    // A heading stuck to the top of the screen says where it stands now, not where its client starts,
    // so its place is read from the copies under it.
    const box0 = list.getBoundingClientRect(); railH = box0.height;
    let end = box0.top;
    const place = h => { const n = h.nextElementSibling, hh = h.offsetHeight; let y = end; if (n && n.matches('.clist')) { const b = n.getBoundingClientRect(); y = b.top - hh; end = b.bottom; } else end += hh; return Math.max(0, Math.min(1, (y - box0.top) / (railH || 1))); };
    const marks = heads.map(h => {
      const k = h.dataset.v || '', nm = k.replace(/^cc:/, ''), ids = typeof GROUP_IDS !== 'undefined' ? GROUP_IDS.get(k) : null;
      const n = ids ? ids.length : 0, strong = strongOf(ids), y = place(h);
      const tip = `<b>${esc(nm)}</b> · ${n ? plural(n, 'copy', 'copies') : 'copies'}${strong ? ` · <span class="glr-s">${plural(strong, 'strong claim')}</span>` : ''}<span class="glr-k">click to jump</span>`;
      return `<button class="glr-m${strong ? ' s' : ''}" style="top:${(y * 100).toFixed(2)}%" data-k="${esc(k)}" data-tip="${esc(tip)}" aria-label="${esc(nm)}${strong ? ', ' + plural(strong, 'strong claim') : ''}"></button>`;
    }).join('');
    const box = r.querySelector('.glr-marks'); if (box.dataset.h !== marks) { box.dataset.h = marks; box.innerHTML = marks; }
    railThumb();
  }
  function railThumb() {
    const r = document.getElementById('glRail'), list = r && railList(); if (!list) return;
    const b = list.getBoundingClientRect(), topBar = document.querySelector('.top');
    const top = Math.max(b.top, topBar ? topBar.getBoundingClientRect().bottom : 0), bot = Math.min(b.bottom, innerHeight - 8);
    r.style.top = Math.round(top) + 'px'; r.style.height = Math.max(0, Math.round(bot - top)) + 'px';
    r.classList.toggle('off', bot - top < 80);
    const t = r.querySelector('.glr-thumb'), H = b.height || 1, h = Math.max(2, (bot - top) / H * 100);
    t.style.top = Math.min(100 - h, (top - b.top) / H * 100).toFixed(2) + '%'; t.style.height = h.toFixed(2) + '%';
    // rows are measured as they come on screen, so the list's length changes a little while scrolling
    if (Math.abs(b.height - railH) > 60) { railH = b.height; clearTimeout(railT); railT = setTimeout(rail, 200); }
  }
  addEventListener('scroll', () => { if (!railRaf) railRaf = requestAnimationFrame(() => { railRaf = 0; railThumb(); }); }, { passive: true });
  addEventListener('resize', () => { clearTimeout(railT); railT = setTimeout(rail, 200); });
  // The page slides in by 4 px while it fades in: a bar measured on the way is put right when it stands still.
  for (const ev of ['animationend', 'animationcancel']) view.addEventListener(ev, e => { if (e.animationName === 'pagein') railThumb(); });

  // ------------------------------------------------------------ 33 the copy window eases in once
  let hadDrawer = false;
  function drawerWatch() {
    const d = view.querySelector(':scope > #drawer');
    if (d && !hadDrawer && glassOn() && motionOK()) { d.classList.add('gl-enter'); setTimeout(() => d.classList.remove('gl-enter'), 260); }
    hadDrawer = !!d;
  }
  new MutationObserver(drawerWatch).observe(view, { childList: true });

  // ------------------------------------------------------------ 29 questions beside the button
  let lastBtn = null, lastAt = 0, lastBox = null;   // lastBox: where it was, in case the list is drawn again before the question opens
  document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('button,a,[data-act]'); if (b) { lastBtn = b; lastAt = Date.now(); lastBox = b.getBoundingClientRect(); } }, true);
  document.addEventListener('keydown', e => { if (/^[yY]$/.test(e.key) && !(e.target.closest && e.target.closest('input,textarea,select,[contenteditable]'))) {
    const b = document.querySelector('#drawer [data-act="dverdict"][data-v="stolen"]') || view.querySelector('.frow.crow.on [data-act="rowans"][data-v^="stolen|"]');
    if (b) { lastBtn = b; lastAt = Date.now(); lastBox = b.getBoundingClientRect(); } } }, true);
  function place(d) {
    const b = lastBtn;
    if (!b || Date.now() - lastAt > 3000) return;
    const r = b.isConnected ? b.getBoundingClientRect() : lastBox; if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
    const go = () => {
      const w = d.offsetWidth, h = d.offsetHeight, gap = 12;
      if (w > innerWidth - 24 || h > innerHeight * 0.85) { d.classList.remove('gl-anchor'); d.style.left = d.style.top = d.style.margin = ''; return; }
      let left = Math.min(innerWidth - w - 12, Math.max(12, r.right - w)), top = r.bottom + gap, below = true;
      if (top + h > innerHeight - 12) { top = r.top - gap - h; below = false; }
      top = Math.max(12, top);
      d.classList.add('gl-anchor'); d.classList.toggle('up', !below);
      d.style.margin = '0'; d.style.left = left + 'px'; d.style.top = top + 'px';
      d.style.setProperty('--gl-ax', Math.max(18, Math.min(w - 18, r.left + r.width / 2 - left)) + 'px');
    };
    go();
    if (window.ResizeObserver) { const ro = new ResizeObserver(go); ro.observe(d); d.addEventListener('close', () => ro.disconnect(), { once: true }); }
  }
  new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches('dialog.stolenask, dialog.stopask')) requestAnimationFrame(() => place(n)); })
    .observe(document.body, { childList: true });

  // ------------------------------------------------------------ 24 drop a file anywhere
  const DROP_TOOLS = () => (typeof PP_TOOL_LIST !== 'undefined' ? PP_TOOL_LIST : []).map(t => ({ k: t[0], name: t[1], takes: t[3], col: t[4], i: t[5] }));
  // Finding copies is what PageProof is for, so it comes first (2026-12-23, Ben's pick 41). It is not a tool page: New search opens with the photos in it.
  const DROP_ALL = () => [{ k: 'search', name: 'Find copies', takes: 'Search the web for it', col: '#005FB8', i: 'find' }, ...DROP_TOOLS()];
  let drop = null, depth = 0;
  const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  const dropHere = () => !['tools', 'search', 'setup', 'connect', 'reconnect'].includes(route()) && !(typeof FRAMES !== 'undefined' && FRAMES[route()]);
  function guess(e) {
    const it = [...(e.dataTransfer.items || [])].filter(i => i.kind === 'file'), img = it.filter(i => /^image\//.test(i.type));
    if (it.length === 2 && img.length === 2) return 'compare';
    if (it.length === 1 && img.length === 1) return 'inspect';
    if (it.length === 1 && /zip/.test(it[0].type)) return 'verify';
    return '';
  }
  function showDrop(e) {
    if (drop) return;
    const g = guess(e), ic = typeof TLI !== 'undefined' ? TLI : {};
    drop = document.createElement('div'); drop.className = 'gl-drop'; drop.setAttribute('role', 'dialog'); drop.setAttribute('aria-label', 'Drop a file on a tool');
    drop.innerHTML = `<div class="gld-in"><b class="gld-h">Drop it on a tool</b><span class="gld-s">Your file is never changed. Drop it anywhere else and PageProof picks the tool for you.</span>
      <div class="gld-ts">${DROP_ALL().map(t => `<div class="gld-t${t.k === g ? ' hint' : ''}" data-tool="${t.k}"><span class="ksq" style="--c:${t.col};width:52px;height:52px">${ic[t.i] || ''}</span><b>${esc(t.name)}</b><span>${esc(t.takes)}</span></div>`).join('')}</div></div>`;
    document.body.appendChild(drop);
  }
  const hideDrop = () => { depth = 0; if (drop) { drop.remove(); drop = null; } };
  addEventListener('dragenter', e => { if (!hasFiles(e) || !dropHere()) return; depth++; showDrop(e); });
  addEventListener('dragleave', () => { if (drop && --depth <= 0) hideDrop(); });
  addEventListener('dragover', e => {
    if (!drop) return; e.preventDefault();
    for (const t of drop.querySelectorAll('.gld-t')) t.classList.toggle('over', t.contains(e.target));
  });
  addEventListener('drop', e => {
    if (!drop) return;
    e.preventDefault();
    const t = e.target.closest && e.target.closest('.gld-t'), files = e.dataTransfer.files;
    hideDrop();
    if (!files || !files.length || typeof PP_TOOLS === 'undefined') return;
    if (t && t.dataset.tool === 'search') {
      const pics = [...files].filter(f => /^image\//.test(f.type) || PP_TOOLS.isPhoto(f));
      return pics.length ? PP_TOOLS.give('search', pics) : toast('Find copies takes photos. That file is not a photo.');
    }
    if (t) PP_TOOLS.give(t.dataset.tool, files); else PP_TOOLS.take(files);
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && drop) hideDrop(); });

  // ------------------------------------------------------------ 26 peek: Who's behind this site
  let peek = null;
  async function peekWho(id) {
    const c = FCD && FCD.copies.find(x => x.id === id); if (!c) return false;
    state.who = { site: c.site, url: c.url, copy: c.id };
    let html = '';
    try { html = await V.who(); } catch (e) { return false; }
    closePeek();
    peek = document.createElement('aside'); peek.className = 'gl-peek'; peek.setAttribute('aria-label', 'Who\'s behind this site');
    peek.innerHTML = `<div class="glp-h"><b>Who's behind this site</b><span class="sp"></span><a class="btn sm" href="#who" data-act="glpeekfull">Open the full page</a><button class="btn sm icon" data-act="glpeekclose" aria-label="Close">✕</button></div><div class="glp-b">${html}</div>`;
    peek.dataset.h = html;
    document.body.appendChild(peek);
    if (glassOn() && motionOK()) { peek.classList.add('gl-enter'); setTimeout(() => peek && peek.classList.remove('gl-enter'), 260); }
    return true;
  }
  // A button inside the sheet (Read again, a tick) redraws the page behind it, so the sheet redraws too.
  async function freshPeek() {
    const p = peek, box = p && p.querySelector('.glp-b'); if (!box) return;
    const html = await V.who(); if (p !== peek || p.dataset.h === html) return;
    p.dataset.h = html; const y = box.scrollTop; box.innerHTML = html; box.scrollTop = y;
  }
  function closePeek() { if (peek) { peek.remove(); peek = null; } }
  ACTS.glpeekclose = () => closePeek();
  ACTS.glpeekfull = () => { closePeek(); location.hash = 'who'; };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && peek) { e.preventDefault(); e.stopImmediatePropagation(); closePeek(); } }, true);
  addEventListener('hashchange', closePeek);

  // ------------------------------------------------------------ after every page draw
  function after() {
    try { clientMark(); } catch (e) { /* only a look */ }
    // Speed (2026-12-23): measuring the list for the rail held up every redraw, so it follows after the page is on screen.
    clearTimeout(railT);
    if (state.shown === 'found') railT = setTimeout(() => { try { rail(); } catch (e) { /* only a helper */ } }, 120);
    else try { rail(); } catch (e) { /* only a helper */ }
    try { drawerWatch(); } catch (e) { /* only a look */ }
    if (peek && !(state.shown === 'found' && document.getElementById('drawer'))) closePeek();
    if (peek) freshPeek().catch(() => {});
  }
  return { after, peekWho, closePeek };
})();
