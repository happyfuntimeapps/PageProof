// The full PageProof page: one tab with the menu on the left. Each page lives after the # in the
// address (app.html#settings). Older tools (Inspect, Compare, Mark up, Open files, Verify, reverse
// search) open inside this frame, so the menu stays put.
const api = ppApi;
const view = document.getElementById('view');
const VERSION = api.runtime.getManifest().version;
const route = () => (location.hash.slice(1).split('?')[0] || 'home');
const V = {};        // pages: V[route]() returns the page's HTML (other files add more pages)
const ACTS = {};     // buttons: data-act="name" runs ACTS[name](value, element)
const state = { hidTab: 'hidden', hidQ: '', hidKind: 'All', setup: 0, tour: -1 };
const routeArg = k => new URLSearchParams(location.hash.split('?')[1] || '').get(k);

// ---------- pages that are older tools, shown inside the frame ----------
const FRAMES = {
  search: 'revsearch.html', searches: 'revsearch.html?view=past',
  inspect: 'inspect.html', compare: 'compare.html', markup: 'markup.html',
  files: 'convert.html', openfiles: 'convert.html?open=1', verify: 'verify.html',
  results: 'revsearch.html' // a search's results; see LIVE below
};
// Results of a search that is running or was just opened (#results?job=ID). Each one lives in its
// own frame that is kept (hidden) while you look at other PageProof pages, so the search carries
// on. Closing the PageProof tab stops it, as closing its window used to.
const LIVE = new Map();
// Check-up fix 6: inside PageProof the frame's own title line is hidden (the page title above it
// says the same). A title line that also holds buttons keeps the buttons.
function ppFrameInApp(f) {
  try {
    const d = f.contentDocument; if (!d || d.getElementById('ppInApp')) return;
    d.documentElement.classList.add('inapp');
    const st = d.createElement('style'); st.id = 'ppInApp';
    // Page walk pick 8 (2026-12-02): the page inside lines up with every other page (cards end
    // 16 px from the right like All copies, no solid band behind the title).
    st.textContent = '.inapp .nhead:not(:has(button,a.btn,.nbtn,select,input)){display:none!important}.inapp .nhead h1{display:none!important}.inapp,.inapp body,.inapp #content{background:transparent!important}'
      + '.inapp body.vcalm #main.vmain,.inapp body.icalm>#iRoot,.inapp body.ccalm>#cRoot,.inapp body.mcalm>#mRoot,.inapp body.fcalm,.inapp body.plain #main:has(> .nnew){padding-right:16px!important}';
    d.head.append(st);
  } catch (e) { /* not the same origin */ }
}
function showLive(id) {
  const box = document.getElementById('live');
  if (id && !LIVE.has(id)) {
    const f = document.createElement('iframe');
    f.className = 'tool'; f.title = 'Search results'; f.src = 'revsearch.html?job=' + encodeURIComponent(id);
    box.append(f); LIVE.set(id, f);
    // Keep at most 4 open; drop the oldest that isn't busy (a search still running is never dropped).
    const busy = fr => { try { return !!(fr.contentWindow && fr.contentWindow.ppBusy && fr.contentWindow.ppBusy()); } catch (e) { return false; } };
    while (LIVE.size > 4) {
      const old = [...LIVE.entries()].find(([k, fr]) => k !== id && !busy(fr));
      if (!old) break;
      old[1].remove(); LIVE.delete(old[0]);
    }
  }
  for (const [k, f] of LIVE) f.hidden = k !== id;
  box.style.display = id ? '' : 'none'; view.style.display = id ? 'none' : '';
}

// Only the newest redraw is put on screen. Drawing a page can take a moment (reading thousands of
// copies), so a redraw that started earlier, for example one from Keep searching, could finish
// after the one that follows a click and put old rows back (4.9.1). An older one now waits for the
// newest instead.
let RENDER_N = 0, RENDER_P = null;
// auto = a redraw nobody clicked for (Keep searching, a check finishing in the background). Copies
// found keeps exactly what you are looking at then (4.60).
// 2026-12-01 (Ben: the picture slider was laggy and let go of the mouse): while someone holds a
// picture slider, background redraws wait. Redrawing threw the slider away mid-drag, so the mouse
// button no longer held anything. The waiting redraw runs once, when the button comes up.
let PP_HOLD = false, PP_HELD_REDRAW = false;
function ppHoldStart() { PP_HOLD = true; }
function ppHoldEnd() { PP_HOLD = false; if (PP_HELD_REDRAW) { PP_HELD_REDRAW = false; render(true, true); } }
// 2026-12-23 (Ben: tabs still open slowly while Keep searching runs): every PageProof tab shares one main
// thread, so a tab nobody is looking at that redraws itself holds up the one being clicked. A tab in the
// background now redraws once, when you come back to it.
let PP_BACK_REDRAW = false;
document.addEventListener('visibilitychange', () => { if (!document.hidden && PP_BACK_REDRAW) { PP_BACK_REDRAW = false; setTimeout(renderAuto, 50); } });
// How long the last background redraw took. A slow page or computer gets more rest between them.
let PP_AUTO_MS = 0, PP_AUTO_AT = 0;
const ppAutoRest = () => Math.max(0, PP_AUTO_AT + Math.min(20000, PP_AUTO_MS * 10) - Date.now());
function render(keep, auto) {
  if (auto && PP_HOLD) { PP_HELD_REDRAW = true; return RENDER_P || Promise.resolve(); }
  if (auto && document.hidden) { PP_BACK_REDRAW = true; return RENDER_P || Promise.resolve(); }
  const me = ++RENDER_N;
  const stop = auto ? null : ppLoading(me, !!keep);
  if (!keep && !auto) PP_LAPS.start();
  const t0 = performance.now(), p = render1(keep, me, !!auto);
  RENDER_P = p;
  if (auto) p.then(() => { PP_AUTO_MS = performance.now() - t0; PP_AUTO_AT = Date.now(); }, () => {});
  if (!keep && !auto) p.then(() => { if (me === RENDER_N && !FRAMES[route()] && document.visibilityState === 'visible') requestAnimationFrame(() => setTimeout(() => { try { const ms = performance.now() - t0; FC.perf(state.shown === 'found' ? 'openAllCopies' : 'openPage', ms); ppSlowOpen(ms, PP_LAPS.end('putting it on screen')); } catch (e) { /* not important */ } }, 0)); }, () => {});
  // the glass look's helpers (ui/glass-extras.js): client chip, jump rail, panel slide-in
  p.then(() => { if (me === RENDER_N && typeof PP_GLASS !== 'undefined') PP_GLASS.after(); }, () => {});
  if (stop) p.then(stop, stop);
  return p;
}
// 2026-11-30 (a lag opening Keep searching and All copies): a page that takes a moment to draw
// never looks frozen. Opening a page: after a fifth of a second its title shows with "Opening…"
// and a spinner. A click on a page already showing: a thin moving line at the top. Background
// redraws show nothing.
let PP_BUSY = 0;   // the redraw the moving line belongs to
function ppLoading(me, keep) {
  const timer = setTimeout(() => {
    if (me !== RENDER_N) return;
    const r = route();
    if (FRAMES[r]) return;
    PP_BUSY = me; document.body.classList.add('ppbusy');
    if (keep) return;
    const name = String(PP_CRUMBS[r] || 'the page').split(' › ').pop().replace(/^All copies found$/, 'All copies');
    view.classList.remove('still');
    view.innerHTML = head('', esc(name)) + `<div class="pploading" role="status" aria-live="polite"><span class="ppspin" aria-hidden="true"></span><b>Opening ${esc(name)}…</b><span class="pplwhy" id="ppLoadWhy">Reading your photos and copies.</span></div>` + (document.documentElement.classList.contains('glass') ? `<div class="gl-skel" aria-hidden="true">${'<i></i>'.repeat(8)}</div>` : '');
    if (typeof ppPlaceStatus === 'function') ppPlaceStatus();
    // Still going after 4 seconds: say why, so nobody presses again.
    setTimeout(() => { const w = document.getElementById('ppLoadWhy'); if (w && me === RENDER_N) w.textContent = 'A big library takes a few seconds the first time. Next time it opens straight away.'; }, 4000);
  }, 200);
  // The line goes when the redraw it belongs to is done, also when a newer one took over from it. (A
  // background redraw taking over used to leave it moving for good: All copies always looked busy.)
  return () => { clearTimeout(timer); if (PP_BUSY === me) { PP_BUSY = 0; document.body.classList.remove('ppbusy'); } };
}
const renderAuto = () => render(true, true);
// Speed numbers for "Copy details for support" and the stats file (2026-12-23): how long until a
// page or an answer is really on screen, counted from the press, and how long PageProof froze.
// Only times are kept: never what was pressed or on which copy.
function ppShownIn(name) {
  const ev = globalThis.event, t0 = ev && ev.isTrusted && ev.timeStamp ? ev.timeStamp : performance.now();
  if (document.visibilityState !== 'visible') return;
  requestAnimationFrame(() => setTimeout(() => { try { FC.perf(name, performance.now() - t0); } catch (e) { /* not important */ } }, 0));
}
// Pages that took over half a second to open, with where the time went (the last 12).
async function ppSlowOpen(ms, laps) {
  if (ms < 500) return;
  const one = { at: Date.now(), ms: Math.round(ms), page: PP_CRUMBS[state.shown] || state.shown, open: Math.round(performance.now() / 1000), v: VERSION, laps };
  try { const old = (await api.storage.local.get('ppOpens')).ppOpens || []; await api.storage.local.set({ ppOpens: [one, ...old].slice(0, 12) }); } catch (e) { /* not important */ }
}
FC.freezeWatch(() => PP_CRUMBS[state.shown] || state.shown || 'PageProof starting');
// The row at the top of the screen stays at the same height after a redraw, even when rows above
// it came or went (4.60).
function ppAnchor(root) {
  const out = [];
  for (const el of root.querySelectorAll('.crow[data-v], .morerow[data-v]')) {
    const r = el.getBoundingClientRect();
    if (r.height && r.bottom > 60) { out.push([el.className.split(' ')[0] + '|' + el.dataset.v, r.top]); if (out.length >= 12) break; }
  }
  return out.length && window.scrollY > 0 ? out : null;
}
function ppAnchorIn(box) {
  const top = box.getBoundingClientRect().top;
  for (const el of box.children) { const r = el.getBoundingClientRect(); if (r.height && r.bottom > top + 4) return [el, r.top]; }
  return null;
}
function ppReanchor(root, anc) {
  const els = new Map([...root.querySelectorAll('.crow[data-v], .morerow[data-v]')].map(el => [el.className.split(' ')[0] + '|' + el.dataset.v, el]));
  for (const [k, top] of anc) { const el = els.get(k); if (!el) continue; const d = el.getBoundingClientRect().top - top; if (Math.abs(d) > 1) window.scrollBy(0, d); return; }
}
// 2026-12-02 (Ben: clicking or answering a copy in All copies lagged, and the list jumped while
// extra details loaded): a redraw used to throw the whole page away and build it again (about
// 13,000 pieces and every picture for 250 copies), even when only one row or the panel changed.
// Pages that say so (V.found.morph) now keep every piece that is exactly the same as last time
// and only swap what changed: one row, the panel, a heading. Pictures stay loaded, the panel keeps
// its scroll, and open dropdowns stay open. `sel` names the boxes whose insides are compared piece
// by piece (the list, its groups, the panel); everything else is swapped whole when it changed.
const PP_SRC = new WeakMap();   // piece on screen -> the exact HTML it was made from
// A preview picture is written three ways as it loads (a blank with data-th, its full text, then a
// short blob: address). Those count as the same picture, so a row is not rebuilt just for that.
const ppSrcOf = n => n.nodeType === 1 ? n.outerHTML.replace(/ src="(?:data:|blob:)[^"]*"/g, ' src=""').replace(/ data-(?:th|fb)="[^"]*"/g, '') : '\u0001' + n.nodeType + n.nodeValue;
const ppKeyOf = n => n.tagName + '#' + n.id + '.' + String(n.getAttribute('class') || '').split(' ')[0] + '|' + (n.getAttribute('data-for') || '');
function ppMorphInto(view, html, sel, keep) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  if (!keep) { ppMorphMark(tpl.content, sel); view.replaceChildren(tpl.content); return; }
  ppMorph(view, tpl.content, sel);
}
// Pieces put on screen remember what they were made from (inside the compared boxes too).
// A compared box is never written out whole (that was the same 1 MB of text again at every level):
// it only remembers that it is a box, and its pieces are compared.
const ppBox = (n, sel) => n.nodeType === 1 && n.matches(sel);
const ppSrcIn = (n, sel) => ppBox(n, sel) ? '\u0003' + ppKeyOf(n) : ppSrcOf(n);
function ppMorphMark(parent, sel) {
  for (const n of parent.childNodes) {
    if (!PP_SRC.has(n)) PP_SRC.set(n, ppSrcIn(n, sel));
    if (ppBox(n, sel)) ppMorphMark(n, sel);
  }
}
function ppMorph(live, next, sel) {
  const L = [...live.childNodes], N = [...next.childNodes], ns = N.map(n => ppSrcIn(n, sel));
  const byS = new Map();
  for (const n of L) { const s = PP_SRC.get(n); if (s == null) continue; const a = byS.get(s); if (a) a.push(n); else byS.set(s, [n]); }
  const out = new Array(N.length), used = new Set();
  // 1. exactly the same as last time: kept as it is
  N.forEach((n, i) => { if (ns[i][0] === '\u0003') return; const a = byS.get(ns[i]); if (a && a.length) { const m = a.shift(); out[i] = m; used.add(m); } });
  // 2. a box whose insides changed: kept, and its insides compared the same way
  N.forEach((n, i) => {
    if (out[i] || n.nodeType !== 1 || !n.matches(sel)) return;
    const k = ppKeyOf(n), m = L.find(x => !used.has(x) && x.nodeType === 1 && PP_SRC.has(x) && ppKeyOf(x) === k);
    if (!m) return;
    used.add(m);
    for (const a of [...m.attributes]) if (!n.hasAttribute(a.name)) m.removeAttribute(a.name);
    for (const a of n.attributes) if (m.getAttribute(a.name) !== a.value) m.setAttribute(a.name, a.value);
    ppMorph(m, n, sel);
    PP_SRC.set(m, ns[i]); out[i] = m;
  });
  // 3. new pieces
  N.forEach((n, i) => { if (!out[i]) { out[i] = n; PP_SRC.set(n, ns[i]); if (ppBox(n, sel)) ppMorphMark(n, sel); } });
  for (const x of L) if (!used.has(x)) x.remove();
  let cur = live.firstChild;
  for (const n of out) { if (n === cur) cur = cur.nextSibling; else live.insertBefore(n, cur); }
}
async function render1(keep, me, auto) {
  const old = () => me !== RENDER_N;
  let r = route();
  if (!V[r] && !FRAMES[r]) r = 'home';
  ppRenderSide(r);
  document.getElementById('crumb').innerHTML = `<b>PageProof</b> › ${PP_CRUMBS[r] || ''}`;
  document.body.classList.toggle('framed', !!FRAMES[r]);
  document.body.dataset.page = r;   // the elegant look (ui/elegant.css) sets some pages narrower
  if (V[r] && V[r].guard) { const g = await V[r].guard(); if (g) r = g; }
  if (old()) return RENDER_P;
  state.shown = r; // the page really on screen (a guard can show setup under another page's address)
  if (r === 'results') {
    const id = routeArg('job') || state.liveJob;
    if (!id) { location.hash = 'searches'; return; }
    state.liveJob = id; showLive(id);
    document.getElementById('side').classList.remove('open');
    return;
  }
  showLive(null);
  if (FRAMES[r]) {
    const want = FRAMES[r];
    const f = view.querySelector('iframe.tool');
    // Check-up fix 6 (2026-11-29): New search, All searches and the tool pages get the same
    // page title and status tiles as every other page. The title is drawn here, and the page's own
    // smaller title inside the frame is hidden (ppFrameInApp).
    if (!f || f.dataset.src !== want) {
      const title = String(PP_CRUMBS[r] || '').split(' › ').pop();
      view.innerHTML = head('', esc(title)) + `<iframe class="tool" data-src="${want}" src="${want}" title="${esc(PP_CRUMBS[r])}"></iframe>`;
      const nf = view.querySelector('iframe.tool');
      nf.addEventListener('load', () => ppFrameInApp(nf));
    }
    if (typeof ppToolFrame === 'function') ppToolFrame(r, view.querySelector('iframe.tool'));   // Opened lately, and files handed over from All tools
  } else {
    view.classList.toggle('still', !!keep);
    // Keep every scroll position (the page and boxes that scroll inside it, like the folder list)
    // when a page is drawn again after a click.
    // 2026-12-03: also Client folders' folder list, Your clients and the folder-by-folder table
    // (Ben: opening a folder on the left jumped the list back to the top). Matched by name, not
    // place, so a box that appears or goes away doesn't hand its scroll to another one.
    const SCROLLERS = '.cpick, .scroll, .pgrid, .fdtree, .fdbasket, .fdctbl';
    const skey = list => { const n = {}; return list.map(e => { const k = e.id || String(e.className).split(' ')[0]; n[k] = (n[k] || 0) + 1; return k + '#' + n[k]; }); };
    const sy = window.scrollY, main = document.querySelector('.main'), my = main ? main.scrollTop : 0;
    const inner = {};
    if (keep) { const l = [...view.querySelectorAll(SCROLLERS)]; skey(l).forEach((k, i) => { inner[k] = [l[i].scrollTop, l[i].scrollLeft]; }); }
    const anc = keep ? ppAnchor(view) : null;
    // The copy panel: what you are reading stays put when details above it fill in.
    const dsc = keep && V[r].morph ? view.querySelector('#dscroll') : null, dAnc = dsc && dsc.scrollTop > 0 ? ppAnchorIn(dsc) : null;
    state.draw = { auto, keep: !!keep };   // read by the page as it starts drawing
    PP_STEP('building the page');
    PP_LAPS.lap('starting');
    const html = await V[r]();
    PP_LAPS.lap('building the page');
    if (old()) return RENDER_P;
    // Building a page and putting it on screen are two turns, so a click gets in between (2026-12-24).
    if (!keep) { await FC.breath(); if (old()) return RENDER_P; }
    PP_STEP('putting the page on screen');
    if (typeof ppParkLive === 'function') ppParkLive(view);   // their page stays live while the panel is redrawn
    if (V[r].morph) ppMorphInto(view, html, V[r].morph, !!keep); else view.innerHTML = html;
    if (typeof ppLoadPics === 'function') ppLoadPics(view);
    if (keep) {
      window.scrollTo(0, sy);
      if (main) main.scrollTop = my;
      { const l = [...view.querySelectorAll(SCROLLERS)]; skey(l).forEach((k, i) => { if (inner[k]) { l[i].scrollTop = inner[k][0]; l[i].scrollLeft = inner[k][1]; } }); }
      if (anc) ppReanchor(view, anc);
      if (dAnc && dAnc[0].isConnected && dsc.isConnected && dAnc[0].parentNode === dsc) { const d = dAnc[0].getBoundingClientRect().top - dAnc[1]; if (Math.abs(d) > 1) dsc.scrollTop += d; }
    }
    ppAddHelp(view); ppTidyHead(view);
    PP_STEP('finishing the page');
    if (V[r].after) V[r].after();
  }
  document.getElementById('side').classList.remove('open');
  if (!keep) window.scrollTo(0, 0);
  if (state.tour >= 0) drawTour();
  if (typeof ppTopBar === 'function') ppTopBar();
  ppBadges();
}
window.addEventListener('hashchange', () => render());
// Second check-up (pick 11): the 3-year time limit. A US copyright claim generally has to be
// filed within 3 years. PageProof only knows the day it first found a copy, so it counts from that
// day (the real start date is a question for the firm, and the tag says so). Only Stolen copies not
// sent to legal (or closed) count, and only in their last 6 months (or once the 3 years are up).
const PP_LIMIT_MS = 3 * 365.25 * 86400000, PP_LIMIT_WARN = PP_LIMIT_MS / 6;
// 2026-12-16 (Ben): a copy marked Stolen has already gone to legal (no "sent to legal" step any
// more), so no Stolen copy waits on the 3-year limit here. The legal team keeps track of it.
const PP_LIMIT_OFF = true;
function ppLimit(c, claims) {
  if (PP_LIMIT_OFF) return null;
  if (!c || c.status !== 'stolen' || !c.firstSeen) return null;
  const cl = (claims || (typeof PP_CLAIMS !== 'undefined' ? PP_CLAIMS : null) || {})[c.id] || {};
  if (cl.sent || cl.closed) return null;
  const t = Date.parse(c.firstSeen);
  if (isNaN(t)) return null;
  const left = t + PP_LIMIT_MS - Date.now();
  return left > PP_LIMIT_WARN ? null : { left, end: t + PP_LIMIT_MS };
}
function ppLimitWords(left) {
  if (left <= 0) return '3-year limit passed';
  const d = Math.ceil(left / 86400000);
  if (d < 45) return `3-year limit: ${d} ${d === 1 ? 'day' : 'days'} left`;
  return `3-year limit: ${Math.round(d / 30.44)} months left`;
}
// 2026-11-30: the mouse is over a menu item: start reading what that page needs, so it opens faster.
document.getElementById('side').addEventListener('pointerover', e => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || a.dataset.warm) return;
  a.dataset.warm = '1';   // once per menu drawing
  const to = a.getAttribute('href');
  try {
    if (to === '#found' && typeof warmFC === 'function') warmFC();
    else if ((to === '#keep' || to === '#clients') && FC.coverageSoft) FC.coverageSoft().catch(() => {});
  } catch (x) { /* only a head start */ }
});
const ppDaysSince = iso => { const t = Date.parse(iso || ''); return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 86400000)); };
// The number of new copies next to Find copies in the menu.
// The background works the number out again 2 seconds after each change (ppPopNums), so a tab
// in the background (the pinned one) shows the new number without redrawing its page.
api.storage.onChanged.addListener(ch => {
  const v = ch.ppPopNums && ch.ppPopNums.newValue;
  if (!v || typeof v.nNew !== 'number' || PP_BADGES.newCopies === v.nNew) return;
  PP_BADGES.newCopies = v.nNew;
  try { ppRenderSide(PP_ROUTES[route()] ? route() : 'home'); } catch (e) { /* drawn on the next page */ }
});
async function ppBadges() {
  try {
    const n = await FC.countNew();
    // Calm look: the Evidence item has no number any more (Needs a capture is gone).
    if (PP_BADGES.newCopies !== n) { PP_BADGES.newCopies = n || 0; ppRenderSide(PP_ROUTES[route()] ? route() : 'home'); }
  } catch (e) { /* no copies yet */ }
}
// Another PageProof page (the search window, Keep searching) changed something: redraw.
let redrawT = null;
// Keep searching writes a heartbeat every 30 seconds. Only what you can see counts as a change.
const statusLook = s => (s ? [s.state, s.text, s.current && s.current.id].join('|') : '');
api.storage.onChanged.addListener(ch => {
  if (ch.fcEngines && ['home', 'health'].includes(state.shown)) { clearTimeout(redrawT); redrawT = setTimeout(() => renderAuto(), 600); return; }
  if (!ch.fcChanged && !ch.fcStatus) return;
  if (!ch.fcChanged && statusLook(ch.fcStatus.oldValue) === statusLook(ch.fcStatus.newValue)) return;
  if (ch.fcStatus && !['keep', 'home'].includes(state.shown)) return;
  // All copies: a photo was searched and no copy changed, so there is nothing new to draw.
  if (state.shown === 'found' && ch.fcChanged && FC.notCopies(ch.fcChanged.newValue)) return;
  // Don't redraw under someone typing. A ticked checkbox or a pressed button keeps focus too, but
  // must not stop the page from showing what changed (4.6.1).
  const fe = document.activeElement;
  if (fe && (fe.tagName === 'TEXTAREA' || fe.tagName === 'SELECT' || (fe.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|range|color|file)$/i.test(fe.type)))) return;
  if (document.querySelector('dialog[open]')) return;
  clearTimeout(redrawT);
  // state.shown, not route(): a guard can show another page (setup) under this address (see 4.0.10).
  redrawT = setTimeout(() => { const s = state.shown || route(); if (!FRAMES[route()] && V[s] && !V[s].noAutoRedraw) renderAuto(); }, Math.max(ppAutoRest(), ch.fcStatus ? 400 : Math.max(1500, typeof ppOwnWait === 'function' ? ppOwnWait() + 50 : 0)));
});
document.getElementById('themeBtn').onclick = () => ppTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
document.getElementById('menuBtn').onclick = () => document.getElementById('side').classList.toggle('open');
api.storage.onChanged.addListener(ch => { if (ch.ppTheme) ppTheme(); });

// ---------- shared data ----------
const getName = async () => (((await api.storage.local.get('lastCase')).lastCase || {}).collector || '');
const setName = async n => { const lc = (await api.storage.local.get('lastCase')).lastCase || {}; await api.storage.local.set({ lastCase: { ...lc, collector: n } }); };
const getLog = async () => ((await api.storage.local.get('log')).log || []);
async function recentSearches(n) {
  try { return await RS_DB.recentJobs(n, j => !j.selftest); } catch (e) { return []; }
}

// The website tab you were on before opening PageProof (the newest normal web page in this window).
async function lastWebTab() {
  const tabs = await api.tabs.query({ currentWindow: true });
  const web = tabs.filter(t => /^https?:/.test(t.url || ''));
  web.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  return web[0] || null;
}

// =====================================================================================
// Home
// =====================================================================================
V.home = async () => {
  const [name, seen] = [await getName(), (await api.storage.local.get('ppSeenVersion')).ppSeenVersion];
  const hr = new Date().getHours(), hello = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const fc = await homeFinds();
  // 2026-12-10 Home redesign (Ben's picks 2, 3, 4, 5, 6, 8, 10, 11, 13, 14): every line used to be
  // the same big box. Now each kind has its own place: a red box only when something is broken,
  // Needs you (hidden when empty), one card for answering new copies, the daily routine, and the
  // most copied photos. Lines Ben took off Home are left out here (HOME_OFF).
  const all = fc.jobs.filter(j => !HOME_OFF.has(j.id) && !(j.id === 'jobSpot' && j.lvl === 'ok'));
  const probs = all.filter(homeIsProb), routine = all.filter(j => HOME_ROUTINE.has(j.id));
  const needs = all.filter(j => !homeIsProb(j) && !HOME_ROUTINE.has(j.id) && !HOME_WORK.has(j.id) && j.id !== 'checkupOk');
  // Only the first button on the page stays solid blue, in the order the page shows them.
  let mainUsed = false;
  const demote = j => { if (j.btn && j.btn.main) { if (mainUsed) j.btn = { ...j.btn, main: 0 }; mainUsed = true; } return j; };
  probs.forEach(demote); needs.forEach(demote);
  routine.forEach(j => { if (j.btn) j.btn = { ...j.btn, main: 0 }; });
  // Pick 10: the update banner and "everything checked" are one line at the very top.
  const ck = fc.jobs.find(j => j.id === 'checkupOk'), ckc = ck ? ((await api.storage.local.get('ppCheckup')).ppCheckup || {}) : null;
  const upd = seen !== VERSION || ck ? `<div class="hupd" id="homeUpdate" role="status"><i class="hudot" aria-hidden="true"></i><span><b>Updated to ${VERSION}.</b> ${ck && ckc.items ? `The check-up passed (${ckc.items.length} of ${ckc.items.length}). ` : ''}All your captures, settings and lists are still here.</span><a href="#whatsnew">What's new</a><button class="hux" data-act="homeupdok" aria-label="Close" title="Close">✕</button></div>` : '';
  // Pick 2: problems only when something is broken, above everything else.
  const prob = probs.length ? `<section class="hprob" id="homeProb" aria-label="Problems"><div class="hph">${ic('warn', 18)}<span>${probs.length === 1 ? 'Something needs fixing.' : probs.length + ' things need fixing.'} Fix ${probs.length === 1 ? 'it' : 'these'} first, everything else can wait.</span></div>${probs.map(jobRow).join('')}</section>` : '';
  // Pick 4: Needs you, only when there is something in it.
  const need = needs.length ? hSec('homeNeeds', 'Needs you', '', `<section class="hcard">${needs.map(jobRow).join('')}</section>`) : '';
  // 2026-12-28 (Ben): Home leads with what is going on. Searching now and the day's routine on top, the most
  // copied photos as large pictures, then three lists. Answering copies lives in All copies only.
  const W = fc.work || { top: [] };
  const cl = (W.top || []).map(([n, v]) => { const st = (W.strongBy || {})[n] || 0; return `<tr><td><a href="#found?client=${encodeURIComponent(n)}">${esc(n)}</a></td><td class="num"><b>${Number(v).toLocaleString()}</b></td><td class="num">${st ? `<a class="hstr" href="#found?strong=1&amp;client=${encodeURIComponent(n)}">${st.toLocaleString()}</a>` : '–'}</td></tr>`; }).join('');
  const clients = hSec('homeClients', 'Clients with the most', '<a href="#clients">All clients</a>', cl ? `<table class="hwtbl"><thead><tr><th>Client</th><th class="num">New</th><th class="num" data-gloss="Strong claim">Strong</th></tr></thead><tbody>${cl}</tbody></table>${W.more ? `<a class="hwmore" href="#clients">+${W.more} more ${W.more === 1 ? 'client' : 'clients'}</a>` : ''}`
    : '<p class="hnone">No new copies right now. They show here as Keep searching finds them.</p>');
  const body = fc.stats ? `<div class="hr1">${await homeSearching(fc.stats)}${await homeDay(routine)}</div>
  ${fc.most ? hSec('homeMost', 'Most copied photos', '<a href="#found">All copies</a>', fc.most) : ''}
  <div class="hr3">${clients}${await homeTakers(fc.takers)}${await homeNewWork()}</div>` : '';
  const find = `<button class="hfind" data-act="homefind" id="homeFind">${ic('find', 24)}<span><b>Find copies of a photo</b><span>Drop or paste one here to search for it</span></span><u>Choose a photo</u></button>`;
  return `${upd}
  <div class="hhead"><div><h1>${hello + (name ? ', ' + esc(name.split(' ')[0]) : '')}</h1><p>${esc(today)}</p></div>${find}</div>
  <div class="hnew hv2" id="homeJobs">${prob}${need}${body}</div>${await homePhotoPanel()}`;
};
const hSec = (id, title, right, body) => `<section class="hsec" id="${id}" aria-label="${title}"><div class="hch"><h2>${title}</h2>${right}</div>${body}</section>`;
// Searching now: the photo being searched (or the last one), the last 14 days, how many photos have had
// their first search, and the last ten photos searched.
async function homeSearching(s) {
  const [k, st] = [await FC.keep(), await api.storage.local.get(['fcStatus', 'fcPause', 'fcRecent'])];
  const S = st.fcStatus, alive = S && Date.now() - S.beat < 90000, L = alive ? keepLanes(S) : null;
  const mode = !k.on ? 'off' : st.fcPause ? 'paused' : alive ? S.state : S && S.state === 'closed' ? 'closed' : 'starting';
  const cur = L && mode === 'running' ? L.g.cur || L.f.cur : null, both = cur && L.g.cur && L.f.cur && L.g.cur.id === L.f.cur.id;
  const rec = (st.fcRecent || []).filter(r => r && r.at), last = rec[0];
  const ENG = e => FC.ENGINE_NAME[e] || e;
  const x = cur ? { name: cur.name, client: cur.client != null ? cur.client : String(cur.sub || '').split(' · ')[0], thumb: cur.thumb, on: both ? 'on Google Lens, Yandex and Bing' : L.g.cur ? 'on Google Lens' : 'on Yandex and Bing' }
    : last ? { name: last.name, client: last.client, thumb: last.thumb, on: 'last searched ' + (new Date(last.at).toDateString() === new Date().toDateString() ? 'at ' + new Date(last.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'on ' + new Date(last.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ((last.eng || []).length ? ' on ' + last.eng.map(ENG).join(' and ') : '') } : null;
  const [word, dot] = mode === 'running' ? ['Working', 'ok'] : mode === 'off' ? ['Off', ''] : mode === 'paused' ? ['Paused', ''] : mode === 'closed' ? ['Stopped', 'bad'] : ['waiting', 'idle'].includes(mode) ? ['Between photos', 'ok'] : [(STATE_TAG[mode] || ['Starting'])[0], 'warn'];
  const pic = (t, alt = '') => t ? `<img src="${safeImg(t)}" alt="${esc(alt)}">` : `<span class="hnopic" aria-hidden="true">${KI.photo}</span>`;
  const F = s.first || {}, pct = F.total ? Math.floor(F.done / F.total * 100) : null;
  const d = (s.days && s.days.searched) || [], mx = Math.max(1, ...d.map(v => v || 0)), day0 = new Date(Date.now() - 13 * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const bars = d.some(v => v) ? `<div class="hbars" role="img" aria-label="Photos searched each day, the last 14 days">${d.map((v, i) => { const w = new Date(Date.now() - (13 - i) * 864e5).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); return `<i style="height:${v ? Math.max(3, Math.round(v / mx * 100)) : 1}%" title="${esc(w)}: ${(v || 0).toLocaleString()}"></i>`; }).join('')}</div><div class="hax"><span>${esc(day0)}</span><span>Today</span></div>` : '';
  return hSec('homeSearch', cur ? 'Searching now' : 'Searching', '<a href="#keep">Keep searching</a>', `<div class="hpan" id="homeTiles">
    <div class="hsn${x ? '' : ' none'}">${x ? `<div class="hsnp">${pic(x.thumb, x.name)}</div>` : ''}<div>
      <div class="hsnt"><div>${x ? `<b title="${esc(x.name)}">${esc(x.name)}</b><span>${esc([x.client, x.on].filter(Boolean).join(', '))}</span>` : `<b>${mode === 'off' ? 'Keep searching is off' : 'No photo searched yet'}</b><span>${mode === 'off' ? 'Turn it on and PageProof searches your clients\' photos while you work.' : 'The first one shows here as soon as its search starts.'}</span>`}</div><span class="hst"><i class="${dot}"></i>${esc(word)}</span></div>
      <div class="hbig"><b class="hn num">${s.searched.toLocaleString()}</b><span>${s.searched === 1 ? 'photo' : 'photos'} searched today</span></div>${bars}</div></div>
    <a class="hcov" href="#keep?tab=progress" id="homeFirstTile"><span>Every photo searched once</span><span class="hsbar" aria-hidden="true"><i style="width:${pct || 0}%"></i></span><b class="hn num">${pct == null ? '…' : pct + '%'}</b><span class="hs">${homeFirstLine(F, s.doneBy)}</span></a>
    ${rec.length > 1 ? `<div class="hjs"><h3>Just searched</h3><div>${rec.slice(0, 10).map(r => `<span title="${esc(r.name + (r.client ? ', ' + r.client : '') + ': ' + (r.fresh > 0 ? plural(r.fresh, 'new copy', 'new copies') : r.links > 0 ? 'only copies seen before' : 'nothing found'))}">${pic(r.thumb, r.name)}</span>`).join('')}</div></div>` : ''}</div>`);
}
// Daily routine (with a tick once a line is done), and this week's numbers next to last week's.
async function homeDay(routine) {
  const todo = routine.filter(j => j.lvl !== 'ok').length;
  let week = '';
  try {
    const now = FC.weekKey(), before = FC.weekKey(new Date(new Date(now + 'T00:00:00').getTime() - 864e5));
    const [a, b] = [(await FC.week(now)) || {}, (await FC.week(before)) || {}], reps = (await api.storage.local.get('fcReports')).fcReports || [];
    const rep = k => reps.filter(r => r.at && FC.weekKey(new Date(r.at)) === k).length, n = v => Number(v || 0).toLocaleString();
    week = `<div class="hwk" id="homeWeek"><div class="hch"><h2>This week</h2><a href="#weekly">Weekly summary</a></div>${[['Photos searched', a.searched, b.searched], ['Marked Stolen', a.stolen, b.stolen], ['Marked Licensed', a.licensed, b.licensed], ['Evidence reports', rep(now), rep(before)]].map(([l, x, y]) => `<div class="hln"><span>${l}</span><b class="num">${n(x)}</b><small class="num">${n(y)} last week</small></div>`).join('')}</div>`;
  } catch (e) { week = ''; }
  return hSec('homeRoutine', 'Daily routine', `<span>${todo ? todo + ' to do' : 'All done'}</span>`, `<div class="hpan">${routine.length ? `<div class="hrout">${routine.map(jobRow).join('')}</div>` : '<p class="hnone">Nothing to do today.</p>'}${week}</div>`);
}
// Three small photos beside a line. A photo with no preview yet gets a quiet picture sign.
const hStack = ps => `<span class="hstk" aria-hidden="true">${ps.slice(0, 3).map(p => p && (p.thumb || p.th) ? `<img src="${oursImg(p)}" alt="">` : `<span class="hnopic">${KI.photo}</span>`).join('')}</span>`;
// Websites with a copy marked Stolen for two or more clients.
async function homeTakers(list) {
  list = list || [];
  const ps = new Map((await FC.DB.getMany('photos', list.flatMap(t => t.ph)).catch(() => [])).filter(Boolean).map(p => [p.id, p]));
  return hSec('homeTakers', 'Sites that keep taking', '<a href="#owners">Site owners</a>', list.length ? list.map(t => `<button class="hln" data-act="homesite" data-v="${esc(t.site)}" title="See the ${plural(t.n, 'copy', 'copies')} marked Stolen on ${esc(t.site)}">${hStack(t.ph.map(i => ps.get(i)))}<b>${esc(t.site)}</b><small>${t.cl} clients</small></button>`).join('')
    : '<p class="hnone">A website shows here once you mark it Stolen for two clients.</p>');
}
// New work from your clients: the last photos that landed in each client's folder in Google Drive.
async function homeNewWork() {
  let rows = [];
  try {
    const known = new Set((await FC.DB.all('clients')).filter(c => !c.removed).map(c => c.name)), seen = new Set();
    rows = ((await FC.newWork()) || []).filter(w => known.has(w.client) && !seen.has(w.client) && seen.add(w.client)).slice(0, 4);
  } catch (e) { rows = []; }
  const ps = new Map((await FC.DB.getMany('photos', rows.flatMap(w => w.ids)).catch(() => [])).filter(Boolean).map(p => [p.id, p]));
  const day = t => { const d = new Date(t), y = new Date(Date.now() - 864e5); return d.toDateString() === new Date().toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
  return hSec('homeNew', 'New work from your clients', '<a href="#clients">Clients and photos</a>', rows.length ? rows.map(w => {
    const got = w.ids.map(i => ps.get(i)).filter(Boolean).sort((a, b) => (b.thumb || b.th ? 1 : 0) - (a.thumb || a.th ? 1 : 0)), fs = w.folders || [], where = fs.length === 1 ? fs[0] : fs.length > 1 ? fs.length + ' folders' : '';
    return `<a class="hln" href="#photos?client=${encodeURIComponent(w.client)}">${hStack(got.length ? got : [null])}<span class="hl2"><b>${esc(w.client)}</b><span title="${esc(fs.join(', '))}">${esc([where, plural(w.n, 'photo')].filter(Boolean).join(', '))}</span></span><small>${esc(day(w.at))}</small></a>`; }).join('')
    : '<p class="hnone">Photos a client adds to Google Drive show here.</p>');
}
// 2026-12-10 (Ben): lines taken off Home. The capture reminder, 3-year limit, register in time,
// goal, While you were away, set aside, weak Maybes, photos moved, first search done, tab reopened,
// "checking the new version" and "spot check done" (jobSpot once done) lines. Folders Google Drive can't open show on
// Clients › Client folders instead (jobUnread).
const HOME_OFF = new Set(['jobCapture', 'jobLimit', 'jobRegister', 'jobGoal', 'jobSince', 'jobAside', 'jobWeak', 'jobMoved', 'firstDone', 'keepReopened', 'checkupRun', 'jobUnread']);
const HOME_PROB = new Set(['jobConnect', 'jobDriveOff', 'jobAllow', 'jobKeepStopped', 'jobStats', 'jobClock', 'checkupBad', 'jobMissing', 'jobDrivePaused', 'jobBackup']);
const homeIsProb = j => HOME_PROB.has(j.id) || /^jobEngine/.test(j.id || '');
const HOME_ROUTINE = new Set(['jobSpot', 'jobQuiet']);
const HOME_WORK = new Set(['jobStrong', 'jobNew']);
const homeFirstLine = (F, by) => F && F.total ? F.done.toLocaleString() + ' of ' + F.total.toLocaleString() + (F.never ? (by && by !== 'Done' ? ' · done ' + esc(String(by).replace(/^~ /, 'about ')) : '') : ' · all done') : 'Counting your photos';
// Small chips for clients and sites inside a job line.
const homeChips = list => `<span class="hchips">${list.join('')}</span>`;
const homeChip = (label, n, href) => `<a class="hchip" href="${href}">${esc(label)}${n != null ? ` <b>${Number(n).toLocaleString()}</b>` : ''}</a>`;
// One line of Home's "What to do now" list: a coloured dot, what it is, and one button.
function jobRow(j) {
  const b = j.btn ? (j.btn.href ? `<a class="btn${j.btn.main ? ' primary' : ''}" href="${j.btn.href}"${j.btn.act ? ` data-act="${j.btn.act}"` : ''}>${j.btn.label}</a>` : `<button class="btn${j.btn.main ? ' primary' : ''}" data-act="${j.btn.act}"${j.btn.v != null ? ` data-v="${esc(j.btn.v)}"` : ''}>${j.btn.label}</button>`) : '';
  const b2 = j.btn2 ? `<button class="btn ghost" data-act="${j.btn2.act}"${j.btn2.v != null ? ` data-v="${esc(j.btn2.v)}"` : ''}>${j.btn2.label}</button>` : '';
  return `<div class="job lvl-${j.lvl}"${j.id ? ` id="${j.id}"` : ''}${j.lvl === 'bad' ? ' role="alert"' : ''}><span class="jdot">${ic(j.icon || (j.lvl === 'ok' ? 'check' : 'warn'), 16, j.lvl === 'ok' ? 3 : 2)}</span><div class="jt"><b>${j.title}</b>${j.sub ? `<span>${j.sub}</span>` : ''}</div><div class="jb">${b}${b2}</div></div>`;
}
// Home's jobs (most urgent first) and the small cards under them: Keep searching, every photo
// searched once, most copied photos.
// 4.45 (pick): Home opens instantly, however big the lists get. What Home needs from every
// copy found (counts by client, most copied photos, strong claims, stolen copies still to capture)
// is kept as a small summary and only worked out again when copies, hidden sites or captures change.
let HOME_SET = '';   // the countries and switches the numbers were counted with
async function homeSum() {
  const got = await api.storage.local.get(['fcChanged', 'ppHomeSum', 'fcShownCountries', 'fcPursueSites', 'ppShowGov', 'ppShowReposts', 'ppShowPerson', 'fcSpam', 'fcHtOut']), log = await getLog();
  // Check-up fix 2: the shown countries and Show switches change which new copies count, so they are in the key.
  const key = ['v6', JSON.stringify([got.fcShownCountries || '', got.fcPursueSites || '', !!got.ppShowGov, !!got.ppShowReposts, !!got.ppShowPerson, got.fcSpam || '', (got.fcHtOut && got.fcHtOut.at) || 0]), (got.fcChanged && got.fcChanged.at) || 0, RS_LISTS.hidden.length, log.length, log.reduce((n, e) => n + ((e.saves || []).length), 0), new Date().toDateString()].join('|');
  const old = got.ppHomeSum, set = HOME_SET = key.split('|').slice(0, 2).join('|') + new Date().toDateString();
  if (old && old.key === key && Date.now() - old.at < 30 * 60000) { if (typeof PP_STATS !== 'undefined') PP_STATS.add('home.sumCached'); return old; }
  const t0 = Date.now();
  const copies = await FC.allCopies();
  const saved = new Set();
  for (const e of log) if (e.saves && e.saves.some(x => x.at)) saved.add(FC.pageKey(e.url));
  const vis = copies.filter(c => !FC.hiddenCopy(c, RS_LISTS.hidden));
  const stolenBases = new Set(vis.filter(c => c.status === 'stolen').map(c => FC.baseOf(c.site)));
  // Check-up fix 2 (2026-11-29): Home counts exactly the new copies Copies found and the menu
  // number show (hidden countries, spam blogs, reposts, personal and government accounts left out).
  const shownNew = new Set((await FC.newShown()).map(c => c.id));
  const by = {}, per = new Map(), dayAgo = Date.now() - 86400000;
  let nNew = 0, newToday = 0, strong = 0, answered = 0;
  const todayStr = new Date().toDateString();
  const strongBy = {}, take = new Map();
  for (const c of vis) {
    if (c.status === 'new' && shownNew.has(c.id)) {
      nNew++; by[c.client || 'Client unknown'] = (by[c.client || 'Client unknown'] || 0) + 1;
      if (Date.parse(c.firstSeen || '') > dayAgo) newToday++;
      if (typeof FC_RULES !== 'undefined' && FC_RULES.isStrong(c, stolenBases)) { strong++; strongBy[c.client || 'Client unknown'] = (strongBy[c.client || 'Client unknown'] || 0) + 1; }
    }
    if (c.status !== 'new' && c.answered && new Date(c.answered).toDateString() === todayStr) answered++;
    // Websites marked Stolen for more than one client. A free host's sub-sites (name.blogspot.com) count apart.
    if (c.status === 'stolen' && c.use !== 'social' && c.client) { const b = bxSite(c.site), t = take.get(b) || { site: b, n: 0, by: new Set(), ph: new Set() }; t.n++; t.by.add(c.client); t.ph.add(c.photo); take.set(b, t); }
    if (c.status !== 'removed' && c.status !== 'licensed') per.set(c.photo, (per.get(c.photo) || 0) + 1);
  }
  const claims = (await FC.meta.get('claims').catch(() => null)) || {};
  const lim = vis.map(c => ppLimit(c, claims)).filter(Boolean).sort((a, b) => a.left - b.left);
  // Check-up pick 14 (2026-11-29): photos that have copies, no registration number yet, and a
  // 3-month window that closes in the next 14 days (after that only actual damages are possible).
  const regWin = { n: 0, by: {}, end: '' };
  if (typeof PP_CHECKS !== 'undefined' && typeof regSync === 'function') {
    try {
      const regs = (await FC.meta.get('regs')) || {}, soon = Date.now() + 14 * 864e5;
      const pids = [...new Set(vis.filter(c => c.status === 'stolen' || c.status === 'later' || (c.status === 'new' && shownNew.has(c.id))).map(c => c.photo))].slice(0, 5000);
      // Speed check round 3: the photos are read in one go (one at a time took over a second).
      const got = await FC.DB.getMany('photos', pids).catch(() => []);
      for (const p0 of got) {
        const p = p0 || null, pub = p && PP_CHECKS.pubDate(p);
        if (!pub) continue;
        const d = PP_CHECKS.damages(pub, regSync(p, regs));
        if (d.lvl !== 'warn' || !d.end || d.end.getTime() > soon) continue;
        regWin.n++; const cl = p.client || 'Client unknown'; regWin.by[cl] = (regWin.by[cl] || 0) + 1;
        if (!regWin.end || d.end.toISOString() < regWin.end) regWin.end = d.end.toISOString();
      }
    } catch (e) { console.warn('PageProof register in time:', e); }
  }
  const up = copies.filter(c => c.status === 'stolen' && !c.packAt && !FC.hiddenCopy(c, RS_LISTS.hidden) && ![c.url, ...(c.alts || []), c.rp && c.rp.post].filter(Boolean).some(u => saved.has(FC.pageKey(u))))
    .sort((a, b) => String(a.answered || a.firstSeen).localeCompare(String(b.answered || b.firstSeen)));
  const sum = { key, set, at: Date.now(), regWin, nNew, newToday, answered, strong, strongBy, top: Object.entries(by).sort((a, b) => b[1] - a[1]),
    most: [...per.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 6),
    takers: [...take.values()].filter(t => t.by.size > 1).sort((a, b) => b.by.size - a.by.size || b.n - a.n || a.site.localeCompare(b.site)).slice(0, 4).map(t => ({ site: t.site, n: t.n, cl: t.by.size, ph: [...t.ph].slice(0, 3) })),
    lim: { n: lim.length, soonest: lim.length ? lim[0].end : 0 },
    caps: { n: up.length, oldest: up.length ? (up[0].answered || up[0].firstSeen) : '', sites: [...new Set(up.map(c => c.site))].slice(0, 3) } };
  await api.storage.local.set({ ppHomeSum: sum }).catch(() => {});
  if (typeof FC.perf === 'function') FC.perf('homeSummary', Date.now() - t0, copies.length);
  return sum;
}
// Opening Home shows the last saved numbers when new ones take longer than a moment (2026-12-24); the new
// ones are drawn as soon as they are in. Numbers saved with other countries or switches are not used.
async function homeSumSoft() {
  const open = state.draw && !state.draw.keep && !state.draw.auto, old = open ? (await api.storage.local.get('ppHomeSum')).ppHomeSum : null;
  const fresh = homeSum();
  if (!old || !old.set || Date.now() - old.at > 864e5) return fresh;
  const quick = await Promise.race([fresh, new Promise(r => setTimeout(() => r(null), 300))]);
  if (quick || old.set !== HOME_SET) return quick || fresh;
  fresh.then(() => { if (state.shown === 'home') renderAuto(); }).catch(() => {});
  return old;
}
// The stats alerts for Home, worked out at most every 15 minutes (they read a week of stats).
async function homeAlerts() {
  const c = (await api.storage.local.get('ppHomeAlerts')).ppHomeAlerts;
  if (c && Date.now() - c.at < 15 * 60000) return c.al;
  const al = typeof PP_REPORT !== 'undefined' ? (await PP_REPORT.model('7', { light: true })).alerts : [];
  await api.storage.local.set({ ppHomeAlerts: { at: Date.now(), al } }).catch(() => {});
  return al;
}
async function homeFinds() {
  const jobs = [];
  const sum = await homeSumSoft().catch(e => { console.warn('PageProof Home summary:', e); return null; });
  PP_LAPS.lap('the Home numbers');
  const caps = sum ? { up: { length: sum.caps.n, oldest: sum.caps.oldest, sites: sum.caps.sites } } : await needsCapture().catch(() => ({ up: [] }));
  const d = await FC.drive();
  if (!d.done) {
    jobs.push({ lvl: 'warn', id: 'jobConnect', icon: 'find', title: 'Connect your clients\' photos', sub: 'One-time setup so PageProof can search the shared Google Drive all day.', btn: { href: '#connect', label: 'Connect them', main: 1 } });
    if (caps.up.length) jobs.push(capJob(caps.up));
    return { jobs, more: '' };
  }
  const [st, k, store] = [(await api.storage.local.get('fcStatus')).fcStatus, await FC.keep(), await api.storage.local.get(['fcToday', 'fcDriveBack', 'fcDriveOffline', 'fcPause', 'fcFirst', 'fcFirstSeen'])];
  const hw = await ppHardware();
  const S = sum || { nNew: 0, newToday: 0, strong: 0, strongBy: {}, top: [], most: [] };
  const nNew = S.nNew, top = S.top;
  const today = store.fcToday && store.fcToday.day === new Date().toDateString() ? store.fcToday : { searched: 0, found: 0 };
  const alive = st && Date.now() - st.beat < 90000;
  const ds = await FC.driveState(false);
  // 1. things that are stopped
  if (store.fcDriveOffline) jobs.push({ lvl: 'bad', id: 'jobDriveOff', title: 'Can\'t reach Google Drive, so searching is paused', sub: 'Drive for desktop is signed out or not running. Searching picks up where it left off.', btn: { href: '#keep', label: 'Keep searching', main: 1 } });
  else if (ds === 'prompt') jobs.push({ lvl: 'warn', id: 'jobAllow', title: 'One click needed: let PageProof read your photos again', sub: 'Your browser asks once after it restarts. Pick “Allow on every visit” and it stops asking.', btn: { act: 'driveallow', label: 'Allow', main: 1 } });
  if (k.on && !store.fcPause && st && st.state === 'closed') jobs.push({ lvl: 'bad', id: 'jobKeepStopped', title: 'Keep searching is stopped', sub: 'Its pinned PageProof tab was closed, so no new photos are being searched.', btn: { act: 'keepshow', label: 'Start it again', main: 1 } });
  // 2026-12-10 (pick 9): a client's photos in Google Drive dropped a lot at once. Held, not lost.
  try {
    for (const h of await FC.dropHeldList()) jobs.push({ lvl: 'bad', id: 'jobDrop', icon: 'files', title: esc(h.name) + ' went from ' + h.was.toLocaleString() + (h.was === 1 ? ' photo' : ' photos') + ' to ' + h.now.toLocaleString() + ' in Google Drive',
      sub: 'Seen ' + new Date(h.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + '. The folder may have been moved or renamed, or Google Drive gave a short list while it was starting up. PageProof keeps searching the ' + h.n.toLocaleString() + ' missing photos until you say the change is real.',
      btn: { href: '#folders', label: 'Look at the folder', main: 1 }, btn2: { act: 'dropok', v: h.name, label: 'The change is real' } });
  } catch (e) { /* only a help */ }
  // 2026-12-10 (pick 10): a capture whose self-check found a problem, in the last 3 days.
  try {
    const cc = ((await api.storage.local.get('ppCapCheck')).ppCapCheck || []).filter(x => !x.ok && !x.seen && Date.now() - x.at < 3 * 864e5);
    if (cc.length) { const x = cc[cc.length - 1]; jobs.push({ lvl: 'warn', id: 'jobCapCheck', icon: 'files', title: cc.length === 1 ? '1 capture did not pass its self-check' : cc.length + ' captures did not pass their self-check',
      sub: esc(x.host) + ', captured ' + new Date(x.at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ': ' + esc(x.bad.join('; ')) + '. Capture it again while the page is still up.',
      btn: { act: 'capcheckagain', v: x.id, label: 'Capture again', main: 1 }, btn2: { act: 'capcheckok', label: 'OK' } }); }
  } catch (e) { /* only a help */ }
  // How PageProof is doing: something changed a lot compared with this computer's usual numbers.
  try {
    const al = await homeAlerts();
    if (al.length) jobs.push({ lvl: al.some(a => a[0] === 'bad') ? 'bad' : 'warn', id: 'jobStats', title: al.length === 1 ? al[0][1] : al.length + ' things look off in PageProof\'s stats', sub: al.length === 1 ? al[0][2] : al.map(a => a[1]).slice(0, 3).join('. ') + '.', btn: { href: '#stats', label: 'See the stats' } });
  } catch (e) { /* stats are only a help */ }
  const engWhy = await FC.engines().catch(() => ({}));
  for (const [e, until] of Object.entries(await FC.brokenEngines())) jobs.push({ lvl: 'bad', id: 'jobEngine' + e, title: `${FC.ENGINE_NAME[e]} ${(engWhy[e] || {}).why === 'unread' ? 'changed its page' : (engWhy[e] || {}).why === 'word' ? 'did word searches, not picture searches' : 'may have stopped working'}`, sub: `${(engWhy[e] || {}).why === 'word' ? 'On this computer it searched for guessed words instead of the photo (deleting its saved data in Chrome usually ends this)' : (engWhy[e] || {}).why === 'unread' ? 'It showed results PageProof could not read (a copy is in Documents › PageProof › problems for Claude)' : (engWhy[e] || {}).why === 'fails' ? 'It failed ' + FC.FAIL_WARN + ' or more photos in a row' + ((engWhy[e] || {}).lastWhy ? ' (last time: ' + esc(engWhy[e].lastWhy) + ')' : '') : 'It gave nothing for many photos in a row'}, so it rests until ${new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. The other search sites carry on.`, btn: { href: '#health', label: 'See details' } });
  // 2026-12-10 (Ben, "checks and balances"): a search site failing photo after photo shows here at the
  // 3rd failure in a row (2nd if it never worked on this computer), with the reason, long before it rests.
  try {
    for (const [e, w] of Object.entries(await FC.engineWarnings())) jobs.push({ lvl: 'bad', id: 'jobEngineWarn' + e, title: `${FC.ENGINE_NAME[e]} ${w.never ? 'has not worked once on this computer' : 'failed ' + w.fails + ' photos in a row'}`,
      sub: (w.why ? 'Last time: ' + esc(w.why) + '. ' : '') + 'The other search sites carry on. A copy of the page is in Documents › PageProof › problems: tell Claude.', btn: { href: '#health', label: 'See details' } });
  } catch (e) { /* only a help */ }
  // 4.15: the searching tab came back by itself, and the computer clock check.
  const reo = (await api.storage.local.get('fcReopened')).fcReopened;
  if (reo && reo.at && !reo.seen && Date.now() - reo.at < 3 * 3600000) jobs.push({ lvl: 'info', id: 'keepReopened', icon: 'check', title: 'The searching tab was closed, so PageProof opened it again', sub: `It's the small pinned tab at the far left, and it carried on where it was at ${new Date(reo.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Nothing was lost.`, btn: { act: 'reopenok', label: 'OK' }, btn2: { act: 'reopenpause', label: 'Pause searching' } });
  const clk = (await api.storage.local.get('ppClockOff')).ppClockOff;
  if (clk && Math.abs(clk.off) > 120 && Date.now() - clk.at < 14 * 86400000) jobs.push({ lvl: 'bad', id: 'jobClock', title: `This computer's clock is ${Math.round(Math.abs(clk.off) / 60)} minutes ${clk.off > 0 ? 'fast' : 'slow'}`, sub: 'Times written in your evidence won\'t match the trusted timestamp. ' + (PP_OS.mac ? 'Fix: Apple menu › System Settings › General › Date &amp; Time › turn on "Set time and date automatically".' : 'Fix: Windows Settings › Time &amp; language › Date &amp; time › turn on "Set time automatically" and press "Sync now".'), btn: { href: '#health', label: 'Details' } });
  // 2. copies that need you
  // 4.45 (pick): the strongest claims first, one click from Home.
  if (S.strong) {
    const sb = Object.entries(S.strongBy).sort((a, b) => b[1] - a[1]);
    jobs.push({ lvl: 'bad', icon: 'copies', id: 'jobStrong', title: `${S.strong.toLocaleString()} ${S.strong === 1 ? 'copy looks' : 'copies look'} like a strong claim`,
      sub: 'Same photo, and a site that was stolen from before, sells something or took the credit off.' + homeChips(sb.slice(0, 4).map(([n, v]) => homeChip(n, v, '#found?strong=1&client=' + encodeURIComponent(n)))), btn: { href: '#found?strong=1', label: 'Look at these first', main: 1 } });
  }
  // Second check-up (pick 11): Stolen copies near the 3-year time limit.
  if (S.lim && S.lim.n) {
    const left = S.lim.soonest - Date.now();
    jobs.push({ lvl: 'bad', icon: 'warn', id: 'jobLimit', title: `${S.lim.n.toLocaleString()} stolen ${S.lim.n === 1 ? 'copy is' : 'copies are'} near the 3-year time limit`,
      sub: `${left <= 0 ? 'The oldest is past 3 years.' : 'The soonest ends ' + esc(new Date(S.lim.soonest).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })) + '.'} Counted from the day PageProof found ${S.lim.n === 1 ? 'it' : 'them'}, so the real date may be earlier. Send ${S.lim.n === 1 ? 'it' : 'them'} to legal soon.`,
      btn: { href: '#found?lim=1', label: 'See them', main: 1 } });
  }
  if (caps.up.length) jobs.push(capJob(caps.up));
  // Check-up pick 14: register in time.
  const RW = S.regWin;
  if (RW && RW.n) {
    const by = Object.entries(RW.by).sort((a, b) => b[1] - a[1]), endTxt = new Date(RW.end).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    jobs.push({ lvl: 'warn', icon: 'clock', id: 'jobRegister', title: `${RW.n.toLocaleString()} ${RW.n === 1 ? 'photo with copies needs' : 'photos with copies need'} registering, the first by ${esc(endTxt)}`,
      sub: 'Filing within 3 months of publishing keeps statutory damages. After that, only actual damages are possible.' + homeChips(by.slice(0, 4).map(([n, v]) => homeChip(n, v, '#clients?client=' + encodeURIComponent(n)))), btn: { href: '#regs', label: 'Registrations' } });
  }
  if (nNew) jobs.push({ lvl: 'warn', icon: 'copies', id: 'jobNew', title: S.strong ? `${(nNew - S.strong).toLocaleString()} other new ${nNew - S.strong === 1 ? 'copy' : 'copies'} to answer` : `${nNew.toLocaleString()} new ${nNew === 1 ? 'copy' : 'copies'} to answer`,
    sub: homeChips([...top.slice(0, 4).map(([n, v]) => homeChip(n, v, '#found?client=' + encodeURIComponent(n))), ...(top.length > 4 ? [`<a class="hchip hmore" href="#clients">+${top.length - 4} more clients</a>`] : [])]),
    btn: { href: '#found?start=1', label: 'Start', main: 1 } });
  // 3. good news and updates
  const fin = (await FC.firstNotes()).filter(n => n.at > (store.fcFirstSeen || '') && Date.now() - Date.parse(n.at) < 14 * 86400000);
  if (fin.length) jobs.push({ lvl: 'info', id: 'firstDone', icon: 'check', title: fin.length === 1 ? esc(fin[0].name) + ': every photo searched at least once' : fin.length + ' clients now have every photo searched at least once',
    sub: esc(fin.map(n => n.name + ' (' + n.n.toLocaleString() + ' photos)').slice(0, 4).join(', ')) + (fin.length > 4 ? ' and more' : '') + '. New photos still get their first search when they arrive.', btn: { href: '#keep', label: 'See progress' }, btn2: { act: 'firstseen', label: 'OK' } });
  // 4. all is well: one quiet line saying searching is running
  // (calm look: "Keep searching is running" left the list, the status tile at the top says it)
  // (2026-12-02: "Keep searching is off" left the list too; the status tile at the top says it.)
  // The small cards under the jobs.
  const most = S.most;
  let mostHtml = '';
  if (most.length) {
    const ps = await FC.DB.getMany('photos', most.map(m => m[0]));
    mostHtml = `<div class="hmost" id="mostCopied">
      ${most.map(([id, n], i) => { const p = ps[i] || { id, name: 'Photo' };
        return `<button class="hmc${state.homePhoto === id ? ' hsel' : ''}" data-act="homephoto" data-v="${esc(id)}" aria-label="${esc(p.name || 'Photo')}, on ${n} pages"><img src="${oursImg(p)}" alt=""><b title="${esc(p.name || 'Photo')}">${esc(p.name || 'Photo')}</b><span><span>${esc(p.client || 'Client unknown')}</span><span class="num">On ${n.toLocaleString()} pages</span></span></button>`; }).join('')}
    </div>`;
  }
  // The clients board: every client being searched, most new copies first, with how much of
  // its photos have had their first search.
  let board = '';
  try {
    const cls = (await FC.DB.all('clients')).filter(c => c.searching !== false);
    if (cls.length) {
      const nBy = Object.fromEntries(top), F = store.fcFirst || {};
      const rows = cls.map(c => { const f = (F.clients || {})[c.name]; return { name: c.name, n: nBy[c.name] || 0, pri: !!c.priority, pct: f && f[1] > 0 ? Math.floor(f[0] / f[1] * 100) : null }; }).sort((x, y) => y.n - x.n || (y.pri ? 1 : 0) - (x.pri ? 1 : 0) || x.name.localeCompare(y.name));
      const MAXB = 30, tot = rows.reduce((x, r) => x + r.n, 0);
      board = `<section id="hBoard" aria-label="Clients"><div class="hch"><h2>Clients</h2><span class="faint">${rows.length.toLocaleString()} being searched · ${tot.toLocaleString()} new ${tot === 1 ? 'copy' : 'copies'} · most new first · bar = photos searched once</span><a href="#clients" class="hsee">See all</a></div><div class="hbgrid">
        ${rows.slice(0, MAXB).map(r => `<a class="hbc${r.n ? '' : ' zero'}" href="#found?client=${encodeURIComponent(r.name)}" title="See ${esc(r.name)}'s copies"><span class="hbn">${r.pri ? '<i class="hstar" title="Priority client">★</i>' : ''}${esc(r.name)}</span><span class="hbv"><b>${r.n ? r.n.toLocaleString() : '—'}</b><span>${r.n ? 'new' : 'nothing new'}</span></span>${r.pct == null ? '<span class="hbbar" title="Not counted yet"></span><span class="hbs" title="Photos searched once: not counted yet">—</span>' : `<span class="hbbar" title="${r.pct}% of photos searched once"><i style="width:${r.pct}%"></i></span><span class="hbs" title="${r.pct}% of photos searched once">${r.pct}%</span>`}<span class="hchev" aria-hidden="true">›</span></a>`).join('')}
        ${rows.length > MAXB ? `<a class="hbc hbmore" href="#clients"><span class="hbn">+${rows.length - MAXB} more clients</span><span class="hbs"></span><span class="hchev" aria-hidden="true">›</span></a>` : ''}</div></section>`;
    }
  } catch (e) { board = ''; }
  let doneBy = '';
  try { const F = store.fcFirst; if (F && F.never) { const x = await homeSpeed(); doneBy = firstDoneBy(F.never, firstPerDay(k, hw, F.week, x.sp, x.lad)) || ''; } } catch (e) { doneBy = ''; }
  const stats = { days: await glSearchDays().catch(() => null), nNew, newToday: S.newToday, caps: caps.up.length, oldest: caps.up.length ? ppDaysSince(caps.up.oldest || (caps.up[0] && (caps.up[0].answered || caps.up[0].firstSeen))) : 0, searched: today.searched || 0, found: today.found || 0, first: store.fcFirst, answered: S.answered || 0, doneBy };
  return { jobs, stats, most: mostHtml, takers: S.takers || [], board, more: '', work: { nNew, strong: S.strong || 0, top: top.slice(0, 4), more: Math.max(0, top.length - 4), strongBy: S.strongBy || {} } };
}
function capJob(up) {
  const days = up.length ? ppDaysSince(up.oldest || (up[0] && (up[0].answered || up[0].firstSeen))) : 0;
  const sites = (up.sites || [...new Set(up.map(c => c.site))]).slice(0, 3);
  return { lvl: days >= 3 ? 'bad' : 'warn', icon: 'capture', id: 'jobCapture', title: `${up.length.toLocaleString()} stolen ${up.length === 1 ? 'copy needs' : 'copies need'} a capture`,
    sub: (days >= 1 ? `<b class="hwait">The oldest has waited ${days} ${days === 1 ? 'day' : 'days'}.</b> ` : '') + 'Capture them before the sites take them down.' + homeChips(sites.map(x => homeChip(x, null, '#library?filter=Waiting%20for%20a%20capture'))), btn: { href: '#library?filter=Waiting%20for%20a%20capture', label: 'Capture them', main: 1 } };
}
// Home card: every photo searched once. Uses the small copy saved by the last count, so Home
// never reads every photo; a count older than an hour is redone after Home has drawn.
// This week's speed and the speed ladder's steps, for the done-by date (Speed-ups).
async function homeSpeed() { try { return { sp: await FC.speed(), lad: (await api.storage.local.get('fcLadder')).fcLadder || null }; } catch (e) { return {}; } }
let NEW_WORK_T = 0;
V.home.after = async () => {
  try {
    const F = (await api.storage.local.get('fcFirst')).fcFirst;
    if ((await FC.drive()).done && (!F || Date.now() - F.at > 3600000)) {
      await FC.coverage();
      const n = (await api.storage.local.get('fcFirst')).fcFirst;
      const tl = document.getElementById('homeFirstTile');
      if (tl && n && n.total && state.shown === 'home') { const p = Math.floor(n.done / n.total * 100); tl.querySelector('.hn').textContent = p + '%'; tl.querySelector('.hs').textContent = n.done.toLocaleString() + ' of ' + n.total.toLocaleString() + (n.never ? '' : ' · all done'); const bar = tl.querySelector('.hsbar i'); if (bar) bar.style.width = p + '%'; }
    }
  } catch (e) { /* counted next time */ }
  // The first time only: what each client sent last is read from the photo list, client by client.
  // It waits until Home has been open a moment, so it never holds up the first clicks.
  if (!NEW_WORK_T) NEW_WORK_T = setTimeout(async () => { try { if ((await FC.drive()).done && await FC.newWorkFirst() && state.shown === 'home') renderAuto(); } catch (e) { /* next visit */ } }, 8000);
};

// Home › Most copied photos: a panel for one photo (four boxes, its newest copies, See all,
// Stop searching this photo). Opened by a click on a row.
async function homePhotoPanel() {
  const id = state.homePhoto;
  if (!id) return '';
  let cs = [], p = null;
  try { await loadFC(); cs = FCD.copies.filter(c => c.photo === id && visible(c)); p = (await FC.DB.getMany('photos', [id]))[0]; } catch (e) { return ''; }
  if (!p && !cs.length) { state.homePhoto = ''; return ''; }
  p = p || { id, name: 'Photo' };
  const n = st => cs.filter(c => c.status === st).length, livePages = cs.filter(c => c.status !== 'removed' && c.status !== 'licensed').length;
  const seen = new Set(), top = [];
  for (const c of cs.filter(c => c.status !== 'removed').sort((a, b) => String(b.firstSeen).localeCompare(String(a.firstSeen)))) { if (seen.has(c.site)) continue; seen.add(c.site); top.push(c); if (top.length === 5) break; }
  const src = p.thumb ? esc(p.thumb) : (cs[0] && cs[0].photoThumb) ? esc(cs[0].photoThumb) : p.th ? (FC.pics.seen(p.id) || `data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-th="${esc(p.id)}`) : 'icons/icon48.png';
  const ST = { new: 'Needs an answer', stolen: 'Stolen', licensed: 'Licensed', later: 'Check later' };
  const stopped = !!p.stopped || !!p.noSearch;
  return `<div class="hscrim" data-act="homephotox"></div><aside id="hPhoto" aria-label="Photo details" role="dialog">
    <div class="hph"><h2>Most copied photo</h2><button class="hx" data-act="homephotox" aria-label="Close" title="Close">✕</button></div>
    <div class="hpbig"><img src="${src}" alt=""></div>
    <div class="hpname"><b>${esc(p.name || 'Photo')}</b><span>${esc(p.client || (cs[0] && cs[0].clientName) || 'Client unknown')}</span></div>
    <div class="hpnums"><div><b class="num">${livePages}</b><span>pages</span></div><div><b class="num">${n('new')}</b><span>to answer</span></div><div><b class="num">${n('stolen')}</b><span>Stolen</span></div><div><b class="num">${n('removed')}</b><span>Removed</span></div></div>
    ${top.length ? `<div class="hpsec">Newest copies</div>
    <div class="hplist">${top.map(c => `<a class="hprow" href="#found?open=${encodeURIComponent(c.id)}"><img src="${safeImg(c.thumb || c.img)}" alt="" loading="lazy"><span><b>${esc(c.site)}</b><span>${ST[c.status] || esc(c.status)}</span></span><span class="hpm num">${c.pct >= 0 && c.pct != null ? c.pct + '%' : ''}</span><span class="hchev" aria-hidden="true">›</span></a>`).join('')}</div>` : ''}
    <div class="hpbtns"><a class="btn primary hpgo" href="#found?photo=${encodeURIComponent(id)}">See all ${cs.length.toLocaleString()} ${cs.length === 1 ? 'copy' : 'copies'} in Copies found</a>
    ${cs.length ? `<div class="hpstop"><button class="btn hpstopb" data-act="stopphoto" data-v="${esc(cs[0].id)}">${stopped ? 'Search this photo again' : 'Stop searching this photo'}</button><span>${stopped ? 'This photo is not searched any more.' : `For a photo that matches too much or isn't worth pursuing. Its ${n('new')} unanswered ${n('new') === 1 ? 'copy moves' : 'copies move'} to Removed. Stolen ones stay. You can undo it.`}</span></div>` : ''}</div>
  </aside>`;
}
// Find copies of a photo, from Home: the photo goes to New search, which waits for you to press Search.
const homeSearchFor = files => { const pics = [...files].filter(f => /^image\//.test(f.type) || PP_TOOLS.isPhoto(f)); if (pics.length) PP_TOOLS.give('search', pics); else if (files.length) toast('Find copies takes photos. That file is not a photo.'); return pics.length; };
document.addEventListener('paste', e => {
  if (state.shown !== 'home' || (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) || document.querySelector('dialog[open]')) return;
  const fs = [...((e.clipboardData || {}).files || [])]; if (fs.length) { e.preventDefault(); homeSearchFor(fs); }
});
Object.assign(ACTS, {
  homefind: () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true; i.onchange = () => homeSearchFor(i.files); i.click(); },
  // A site in "Sites that keep taking": its Stolen copies in All copies.
  homesite: v => { if (state.fTab !== 'web' && typeof switchTab === 'function') switchTab('web'); state.fq = String(v).toLowerCase(); state.fFilter = 'Stolen'; state.fClient = 'Any'; state.more = 250; state.open = ''; location.hash = 'found'; },
  homephoto: v => { state.homePhoto = state.homePhoto === v ? '' : v; render(true); },
  // Home's update line: ✕ closes it for this version (and the check-up's "everything checked").
  homeupdok: async () => { const c = (await api.storage.local.get('ppCheckup')).ppCheckup; await api.storage.local.set({ ppSeenVersion: VERSION, ...(c && c.ver === VERSION && c.at ? { ppCheckup: { ...c, seen: true } } : {}) }); render(true); },
  homephotox: () => { state.homePhoto = ''; render(true); },
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.shown === 'home' && state.homePhoto) { state.homePhoto = ''; render(true); } });

// =====================================================================================
// Capture a page
// =====================================================================================
// The page itself (now Evidence › Overview) is in ui/pp-overview.js (calm look step 15).

// =====================================================================================
// Evidence library
// =====================================================================================
function libRows(log) {
  const rows = [];
  for (const e of [...log].reverse()) {
    const saves = e.saves && e.saves.length ? e.saves : [{}];
    for (const s of saves) rows.push({ e, s });
  }
  return rows;
}
// All evidence itself is in ui/pp-evidence.js (calm look step 14).
ACTS.libview = async v => { state.libView = v; try { await api.storage.local.set({ ppLibView: v }); } catch (e) { /* only this time */ } render(true); };
// Fill in each card's picture: the small picture saved when the capture was opened, or one made
// now from the capture itself while the browser still holds it (it keeps the last 10).
async function capThumbs() {
  for (const el of document.querySelectorAll('[data-capthumb]')) {
    if (!['library', 'capture'].includes(state.shown)) return;
    const id = el.dataset.capthumb;
    try {
      let t = await PP_DB.get('thumb-' + id);
      if (!t) { const rec = await PP_DB.get(id); if (rec) t = await PP_DB.makeThumb(rec); }
      if (t && t.src) el.innerHTML = `<img src="${safeImg(t.src)}" alt="">`;
    } catch (e) { /* the letter stays */ }
  }
}

// =====================================================================================
// Evidence › Needs a capture (4.14): stolen copies with no evidence pack yet
// =====================================================================================
// A copy counts as captured when an evidence pack was saved from a capture of it (Capture on the
// copy), when a saved pack in the log is of the same page (any of its addresses), or when you
// said it was captured another way.
async function needsCapture() {
  const [copies, log] = await Promise.all([FC.allCopies(), getLog()]);
  const saved = new Set();
  for (const e of log) if (e.saves && e.saves.some(s => s.at)) saved.add(FC.pageKey(e.url));
  const list = copies.filter(c => c.status === 'stolen' && !c.packAt && !FC.hiddenCopy(c, RS_LISTS.hidden) && ![c.url, ...(c.alts || []), c.rp && c.rp.post].filter(Boolean).some(u => saved.has(FC.pageKey(u))))
    .sort((a, b) => String(a.answered || a.firstSeen).localeCompare(String(b.answered || b.firstSeen)));
  return { up: list };   // 4.15: no "still online" check any more, so no Gone group
}
ACTS.capdone = async v => {
  const undo = await FC.markCaptured(v, 'hand');
  render(true);
  toast('Taken off the waiting list.', undo ? async () => { await undo(); render(true); } : null);
};

async function libCsv() {
  const head = ['Captured', 'Capture ID', 'Web address', 'Page title', 'Case / ref', 'Collected by', 'Evidence pack saved', 'Pack SHA-256', 'Trusted timestamps', 'Notes'];
  const rows = libRows(await getLog()).map(({ e, s }) => [fmtDate(e.time), e.captureId || '', e.url, e.title || '', s.caseRef || '', s.collector || '',
    s.at ? fmtDate(s.at) + ' - ' + s.file : '(not saved)', s.sha256 || '', s.timestamps || (s.timestamp ? s.timestamp + ' (' + s.tsa + ')' : ''), s.notes || '']);
  // Spreadsheet programs run cells that start with = + - @ as formulas, so those get a ' first.
  const q = v => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = 'PageProof_evidence_list.csv'; a.click();
}

// =====================================================================================
// Settings
// =====================================================================================
// Text size: the browser's own zoom, set for every PageProof page at once (the browser keeps it
// per site, and all of PageProof counts as one site), so layouts stay right at every size.
const TEXT_SIZES = [['normal', 'Normal', 1], ['large', 'Large', 1.1], ['larger', 'Larger', 1.25]];
async function ppZoomKey() {
  let z = 1;
  try { z = await api.tabs.getZoom(); } catch (e) { /* not available: say Normal */ }
  return TEXT_SIZES.reduce((best, t) => Math.abs(t[2] - z) < Math.abs(best[2] - z) ? t : best)[0];
}
ACTS.textsize = async v => {
  const t = TEXT_SIZES.find(x => x[0] === v); if (!t) return;
  try { await api.tabs.setZoom(t[2]); await api.storage.local.set({ ppTextSize: v }); toast('Text size: ' + t[1] + '.'); }
  catch (e) { toast('Could not change the size here. Hold Ctrl and press + instead.'); }
  render(true);
};
// The Settings pages themselves (General, Searching, Backups and team) are drawn in ui/pp-settings.js.
Object.assign(ACTS, {
  popnow: async () => { const p = PP_POP.refresh(true); render(true); const r = await p; toast(r.err ? 'The popularity list could not download: ' + r.err : 'Popularity list ready: ' + (r.n || 0).toLocaleString() + ' sites.'); if (typeof dropFC === 'function') dropFC(); render(true); },
  adsnow: async () => { const p = PP_ADS.refresh(true); render(true); const r = await p; toast(r.err ? 'Google\'s list of ad sellers could not download: ' + r.err : 'Google\'s list is ready: ' + (r.n || 0).toLocaleString() + ' names' + (r.sites ? ', checked against ' + r.sites.toLocaleString() + (r.sites === 1 ? ' site.' : ' sites.') : '.')); if (typeof dropFC === 'function') dropFC(); render(true); },
  badnow: async () => { const p = PP_BAD.refresh(true); render(true); const r = await p; toast(r.errs && r.errs.length ? 'Some lists could not download: ' + r.errs.join('; ') : 'Known bad site lists ready.'); if (typeof dropFC === 'function') dropFC(); render(true); },
});

// =====================================================================================
// Hidden and approved sites
// =====================================================================================
const kindOf = s => s.startsWith('.') ? 'Ending' : s.includes('/') ? 'Account or part' : s.split('.').length > 2 && !/\.(co|com|org|net|gov|ac)\.[a-z]{2}$/.test(s) ? 'Sub-site' : 'Whole site';
// The Site lists page itself is drawn in ui/pp-settings.js (calm look); the buttons' work is below.
Object.assign(ACTS, {
  keyhelp: () => { if (window.ppKeyHelp) window.ppKeyHelp(true); },
  themeset: async v => { await ppTheme(v); render(true); },
  socadd: async v => {
    const site = RS_SITE.tidy(state.hidQ || '').split('/')[0];
    if (!site || site.startsWith('.')) return toast('Type a site, like photoverse.social');
    await PP_SOCIAL.setMine(site, v); FC.backupSoon(); state.hidQ = '';
    toast(site + (v === 'social' ? ' goes on the Social media tab now.' : ' goes on the Websites tab now.')); render(true);
  },
  lightpages: async (v, el) => { await api.storage.local.set({ ppLightPages: !!(el && el.checked) }); toast(el && el.checked ? 'Search pages load without videos, fonts and ads.' : 'Search pages load as normal.'); render(true); },
  acctread: async (v, el) => { await api.storage.local.set({ ppAcctRead: !!(el && el.checked) }); toast(el && el.checked ? 'PageProof reads account details by itself.' : 'Account details are only read when you ask.'); },
  socforget: async v => { await PP_SOCIAL.setMine(v, ''); FC.backupSoon(); toast('Forgot your choice for ' + v + '.'); render(true); },
});
document.getElementById('hidLoad').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const kind = state.hidTab === 'allowed' ? 'allowed' : state.hidTab === 'stolen' ? 'stolen' : 'hidden';
  const L = kind === 'stolen' ? RS_STOLEN : RS_LISTS;
  await L.load();
  const arr = RS_IMPORTS.arr(kind), have = new Set(arr), added = [], text = await f.text();
  for (const s of (kind === 'stolen' ? RS_STOLEN.parse(text) : RS_IMPORTS.parseFile(text))) if (!have.has(s) && !(kind !== 'stolen' && RS_LISTS.wholeSocial(s))) { have.add(s); arr.push(s); added.push(s); }
  await L.save();
  if (added.length) await RS_IMPORTS.record({ op: 'add', kind, name: f.name, sites: added });
  const n = added.length;
  toast(n.toLocaleString() + ' ' + (kind === 'stolen' ? (n === 1 ? 'link' : 'links') : n === 1 ? 'site' : 'sites') + ' added', n ? async () => { const l = await RS_IMPORTS.all(); if (l[0]) await RS_IMPORTS.toggle(l[0].id); render(true); } : null);
  render(true);
});
// 4.22: take out the sites a file added (for files added before PageProof remembered imports).
document.getElementById('hidUnload').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const kind = state.hidTab === 'allowed' ? 'allowed' : state.hidTab === 'stolen' ? 'stolen' : 'hidden';
  const L = kind === 'stolen' ? RS_STOLEN : RS_LISTS;
  await L.load();
  const { added, before } = RS_IMPORTS.fromFile(await f.text(), RS_IMPORTS.arr(kind));
  if (!added.length) return toast('None of the sites in ' + f.name + ' were added to this list by that file.');
  const n = RS_IMPORTS.takeOut(kind, added);
  await L.save();
  await RS_IMPORTS.record({ op: 'remove', kind, name: f.name, sites: added });
  toast('Took out ' + n.toLocaleString() + ' sites added by ' + f.name + (before.length ? '. ' + before.length.toLocaleString() + ' were there before it, so they stay.' : '.'), async () => { const l = await RS_IMPORTS.all(); if (l[0]) await RS_IMPORTS.toggle(l[0].id); render(true); });
  render(true);
});

// =====================================================================================
// What's new, help
// =====================================================================================
const NEWS = [
  ['Credit search: Websites and Social media, and buttons for the account', 'Credit search has Websites and Social media tabs now, like All copies. Social media posts lead with who posted them, Hide and Approve work on that account, and reposts of your client, your client\'s own accounts and search pages are put aside with the reason.', '4.190.0', '2026-12-31'],
  ['A whole social network can\'t be approved any more', 'Approve could cover all of youtube.com or facebook.com, which marked every post there Licensed. Now only accounts can be approved. If a whole network was approved, a yellow bar on Credit search and All copies puts what it marked back to review in one press, with Undo.', '4.190.0', '2026-12-31'],
  ['Adding a video client is one form', 'Add a client on Credit search opens one form: name, other names, and a labelled box for each social network. Links or handles both work, a wrong one is marked under its own box, and one button adds the client and starts the search.', '4.189.0', '2026-12-31'],
  ['Weekly searches: photo and video clients on one page', 'Credit search has a Weekly searches button. It opens one page with your video clients and your photo clients, a switch beside each name, how often each video client is searched, and Turn all on.', '4.189.0', '2026-12-31'],
  ['Credit search: the buttons of the open page stay in view', 'When you scroll far down the list in Credit search, Hide this site, Approve and Open the page no longer slip under the top bar, and Stolen, Licensed and Remove stay in view too. Only the middle of the open page scrolls.', '4.188.1', '2026-12-31'],
  ['Evidence report: the way to the right page is the first step', 'When a Stolen page in Credit search only links to the real story, Use that story is now the first step, in blue, and the ⋯ menu moves it and makes the report in one go. A capture of the wrong page no longer counts as done.', '4.188.1', '2026-12-31'],
  ['Credit search is one page: search, look and answer without changing tabs', 'Credit search has a new flow. The list is on the left, fewest days left first, and one page is open large on the right with its first publication and Stolen, Licensed and Remove under it (keys S, L and R). The next page opens by itself. After Stolen the next steps show right there: first publication, capture their page, evidence report. Photo and video clients are in one list with a button and a count for each client. A running search is one slim line. The same story on several websites can be answered together. When all is answered, tick clients to search them one after another. Your results, answers and lists carry over.', '4.188.0', '2026-12-30'],
  ['Evidence report on Credit search results, and the right page', 'A Stolen page of a video client now has Evidence report, the same PDF as in All copies: your client\'s still beside their picture, the first publication with its link and date, their page, how it was found and how the two pictures line up. PageProof also checks that the page is the right one. A picture that is only a link to another story now points to that story, and a page older than the video says so. No report is made for a wrong page. Put in the right page in the ⋯ menu lets you paste the address yourself.', '4.187.0', '2026-12-30'],
  ['First publication on every Credit search result', 'Results for video clients now show the first publication, your client\'s own post behind the page, with its date and a link to open it and cross check. It comes from the post embedded or linked on their page, or from the video whose picture found the page. When PageProof does not know it, it says so, and Find it lets you paste the link or pick one of your client\'s videos. The ⋯ menu changes it or copies its link.', '4.186.0', '2026-12-30'],
  ['Hide or approve a site right from a Credit search result', 'Every Credit search result has a ⋯ menu now with the same Hide and Approve choices as All copies, on the same shared lists. Credit search also reads all your lists: hidden and approved sites and accounts, Stolen before, adult and gambling sites, spam blogs and the countries you show. Pages they leave out are counted in one line at the bottom with a Show button, and pages you marked Stolen always stay. Odd codes in the text, such as &mdash;, are gone.', '4.185.0', '2026-12-30'],
  ['One Credit search page for every client, and any kind of channel link works', 'Credit search and Video search are one page now. Pick any photo or video client, choose the wordings and how far back, and press Search now. Your wordings, past results and weekly searches are all still there. On a video client\'s card you can paste any link to their account, or just type a YouTube channel\'s name, and PageProof finds the channel and shows its real name. New videos on X are read from the profile itself, and an account that can\'t be read now says why.', '4.184.0', '2026-12-30'],
  ['The check after an update waits for Google Drive', 'If Google Drive for desktop is closed right after an update, the check of the new version no longer says that opening a photo failed. It tries again by itself when Drive is back.', '4.183.1', '2026-12-30'],
  ['Video search with pictures: find pages that never name your client', 'New tab Their videos in Video search. Add a post\'s link or drop the original video in, and PageProof picks the cover and the clearest stills and looks for them on Google Lens, Yandex and Bing. Pages with the same picture show in Results, with your client\'s still beside theirs. A dropped-in video never leaves your computer.', '4.183.0', '2026-12-30'],
  ['New videos of your video clients on one shelf', 'Their videos in Video search now shows each client\'s newest videos by itself. PageProof looks at every Instagram, TikTok, Facebook, YouTube and X account on their card once a day while Keep searching is on. Tick the videos worth it and press Search. You can switch the daily look off for each client.', '4.183.0', '2026-12-30'],
  ['Video search: find articles that use your video clients\' clips', 'New page under Copies found. Put all of a video client\'s names and handles on one card, press Search now, and PageProof searches Google and Bing, opens every page it finds and sorts them by how sure it is. It looks at the past 2 months unless you choose otherwise, can repeat every week, and Is it working? shows what it finds, what it misses and what would help.', '4.182.0', '2026-12-30'],
  ['Breaking News searching is gone', 'The Breaking News page, its morning search, the portal fill box, the check-in alert and the look back in the papers are removed: the results were too inconsistent. Your clients\' photos are still searched by Keep searching as before, and photos already tagged Published keep their tag. What Breaking News found before is kept: Settings › Backups and team › Old records saves it as a spreadsheet.', '4.181.0', '2026-12-30'],
  ['Google Drive being off no longer looks like missing folders', 'When Google Drive for desktop is closed, signed out or still starting, PageProof now says that Drive isn\'t answering. It no longer says that your clients\' folders can\'t be found, and Save changes on Client folders waits for Drive, so no client can drop off your list.', '4.180.2', '2026-12-30'],
  ['Suspended and deleted X posts are spotted again', 'X closed the page PageProof used to see whether a post is still up, so suspended and deleted posts stayed in New. It now asks X another way, and Home warns you if X ever stops answering again. Only New and Check later copies are checked, never Stolen ones.', '4.180.1', '2026-12-29'],
  ['See every folder of a client and switch any of them on', 'Open a client on Clients › Client folders to see all of its folders, also the ones next to its Registered images folder. Each folder (and the folders inside it) has a switch: Search anyway adds it to that client\'s search, and Save changes starts it.', '4.180.0', '2026-12-29'],
  ['X posts show the account that really posted them', 'Search sites sometimes link an X post as x.com/twitter/…, so posts were listed under @twitter. PageProof now asks X who really posted each one, shows the real account and link, and tags reposts with the original poster. Copies already in your list are put right too, and your answers stay.', '4.179.1', '2026-12-29'],
  ['Clients without a star get their turn', '1 in 5 first searches now goes to clients without a ★, starting with the client that has waited longest. Before, they waited until every ★ client\'s photos were done. The "Done by" dates count with it.', '4.179.0', '2026-12-29'],
  ['Plainly different social posts go straight to Set aside', 'A social media post whose picture is plainly a different photo now goes straight to Set aside as "Different picture", and PageProof no longer opens the post to look for more pictures. That leaves the daily page limits of Facebook and the others for the strong matches. Bring back puts such a post in New and has every picture in it checked.', '4.178.5', '2026-12-28'],
  ['The client stays picked between Websites and Social media', 'Pick a client on All copies and switch between Websites and Social media: the same client stays picked. Show every client on one tab, and the other shows every client too. All other filters still belong to their own tab.', '4.178.4', '2026-12-28'],
  ['Plainly different social media posts stay out of New', 'When a search site lists a Facebook, Instagram or other social post and its picture is plainly a different photo, the post no longer sits in New as "Maybe the same, 0%". It waits under Set aside while PageProof looks at the other pictures in the post, and goes to New by itself only if your client\'s photo is one of them. A real find now shows the picture that matched. Set aside also says when a post could not be opened. Bring back always sticks, and Stolen copies are never touched.', '4.178.3', '2026-12-28'],
  ['No more "new folders appeared" on Home', 'Home no longer tells you when a new folder shows up in Google Drive, and PageProof no longer looks for them once a week. You choose which clients and folders are searched in Clients › Client folders, as before.', '4.178.2', '2026-12-28'],
  ['Actual Damages is easy to see again', 'All copies and the copy window now say Actual Damages in red when the dates prove it. Photos with no first publication date get an answer too, when the registration date and the day their copy went up settle it. Tired of seeing them? Filter, Leave out, Other tags, Actual Damages takes them off the list (off to start, Stolen copies always stay). A copy from before the registration is still fine when the photo was registered within 3 months of publishing.', '4.178.1', '2026-12-28'],
  ['Breaking News: results from the first minutes, and several days at once', 'Each client shows up as soon as their articles are read, so you can start right away instead of waiting for the whole search. Refreshing or closing the page no longer throws the search away: it carries on with the clients still to do. After a weekend or days off, up to 3 days next to each other are searched together, in about half the Google searches. The wait between Google searches stays the same, so Google does not ask "are you a robot?".', '4.178.0', '2026-12-28'],
  ['Bing no longer brings the searching window up', 'When Bing checks that you are not a robot, Keep searching now waits quietly, because that check often passes by itself. If it doesn\'t, you get a small notice to click instead of a window popping up. Google and Yandex also get 15 seconds to clear before their check is shown.', '4.177.3', '2026-12-28'],
  ['Old websites without https are read again', 'Version 4.177.1 stopped background tabs from opening old http pages. That was not what brought the searching window up, so those pages can be opened in the background again and copies on them are not missed.', '4.177.3', '2026-12-28'],
  ['Right-click search works every time', 'Right-click › Find copies of it now hands Google Lens, Yandex and Bing the photo itself instead of only its web address. Google sometimes could not open that address and said "No image at the URL".', '4.177.2', '2026-12-28'],
  ['The searching window no longer pops up for old websites', 'The background tabs now only open secure (https) pages, so the browser\'s "no secure connection" warning should no longer bring the searching window up. A site with no secure version counts as not readable there.', '4.177.1', '2026-12-28'],
  ['A calmer, more elegant look and a new Home', 'Every page has fewer boxes, softer text and color only where it means something, with the same glass background everywhere. Home now shows what is being searched, your daily routine and this week, large pictures of the most copied photos, the clients with the most, sites that keep taking, and new work from your clients. You can drop, paste or choose a photo on Home to find its copies. PageProof no longer suggests an answer: it shows you what it knows, and you decide.', '4.177.0', '2026-12-28'],
  ['The registration date shows in the copy window', 'Under Your client\'s photo, the copy window now shows the date of registration. When PageProof doesn\'t know it, it says "Not known" with a small box right there: type the date, press Enter, and it is saved for every photo of that registration. Change fixes a wrong one.', '4.176.0', '2026-12-24'],
  ['A second short drive letter reaches the last long photos', 'Some photos were still too long with the S: drive. The short drive letter file now asks which shared drive has your client folders and gives that one a letter, which makes the address shorter still. PageProof can use more than one letter.', '4.175.6', '2026-12-24'],
  ['Home and the search pages open faster', 'Working out the damages of every copy is many times faster, so Home and the first read of the copies no longer take seconds. Home shows its last numbers at once, New search and All searches no longer freeze while they open, and Settings › Health no longer waits for Google Drive.', '4.175.5', '2026-12-24'],
  ['Site owners, Keep searching and Health open faster', 'Site owners now opens from the last list at once and refreshes behind it. Keep searching no longer waits for new progress numbers, Settings › Health asks for everything at the same time, and moving the mouse over the menu no longer slows down Home.', '4.175.4', '2026-12-24'],
  ['Support details say if the short drive letter is connected', 'Copy details for support now says if the short drive letter is connected, and how often photos were read through it.', '4.175.3', '2026-12-24'],
  ['"Get the file" saves the short drive letter file', 'The "1. Get the file" button on Skipped photos opened the file as text in a tab. Now it saves it to your Downloads folder.', '4.175.3', '2026-12-24'],
  ['Photos that can\'t be opened don\'t hold up the search', 'When a photo can\'t be opened, Keep searching now goes on to the next one right away instead of waiting up to 30 seconds, and the daily batch still gets its full number of photos.', '4.175.3', '2026-12-24'],
  ['All copies opens faster in a new tab', 'All copies used to work out the tags of every copy again each time a new tab opened, which took about 4 seconds on a big library. It now keeps them, shows the list at once and checks it right behind. The first open after this update still takes the old time once.', '4.175.2', '2026-12-24'],
  ['Copies open faster, with fewer freezes', 'The compare window opens right away, also for clients with tens of thousands of photos. The first open of All copies, Watching and a big client\'s photos no longer hold up your other PageProof tabs for long. Copy details for support now says which step was behind a freeze.', '4.175.1', '2026-12-24'],
  ['Photos in folders with very long names can be read', 'Windows only lets a browser open a photo when its whole address is under about 260 letters. PageProof can now use a short drive letter (like S:) as a second way in, so those photos are searched without renaming any folder. Nothing in Google Drive changes. See Clients, Skipped photos: it takes two steps, once per computer.', '4.175.0', '2026-12-24'],
  ['Skipped photos say the right reason', 'Photos that Google Drive still has, but whose folder address is too long for Windows, were still listed as "moved or deleted" when an older version had skipped them. The recheck now looks in the folder\'s own list and moves them to "Can\'t be reached", so "Moved or deleted" only counts photos that are really not in their folder.', '4.175.0', '2026-12-24'],
  ['PageProof is quick right after an update too', 'After an update, your PageProof tabs open again. They all started at the same moment, so the first pages you opened took 2 to 3 seconds. Now the tabs you are not looking at take turns, and one you go to starts at once. The numbers for Search fewer photos no longer freeze PageProof for half a second either.', '4.174.6', '2026-12-23'],
  ['Photos are no longer skipped by mistake', 'A photo was put on the Skipped photos list as "moved or deleted" when Google Drive said once that it wasn\'t there. PageProof now looks a second time and checks the folder\'s own list first. A skipped photo that is still in its folder, or was moved to another one, goes back to the line by itself. PageProof looks for the skipped ones again every work day. A photo Google Drive shows but Windows can\'t open (its folder address is too long) now says so.', '4.174.5', '2026-12-23'],
  ['A PageProof tab no longer freezes for a moment as it opens', 'Each PageProof tab checked every copy for spam and hidden sites in one go as it opened, and everything waited for that. The checking now pauses for your clicks. The support details also show what happened on the version you have now, so it is easy to see what an update changed.', '4.174.4', '2026-12-23'],
  ['Keep searching no longer trips when its list changes', 'Sometimes Keep searching picked its next photo at the same moment its list of photos was being made again. That try failed with an error on the browser\'s Extensions page, and it waited for the next one. Now it carries on with the list it has.', '4.174.4', '2026-12-23'],
  ['No more "Hide this site?" questions', 'All copies no longer asks to hide a site after you remove several copies on it. You can still hide any site yourself from a copy\'s Hide button or in Settings › Site lists.', '4.174.3', '2026-12-23'],
  ['Tabs open quickly while Keep searching runs', 'Every PageProof tab used to wait while Keep searching read all your photos. That reading now happens off to the side, so a click no longer waits for it. The loading line on All copies stops when the page is ready, and tabs you are not looking at rest until you come back to them.', '4.174.2', '2026-12-23'],
  ['PageProof keeps going by itself', 'Things that could stop quietly now carry on. A search that hangs starts again by itself, a stuck big search no longer blocks the ones behind it, and dragging a browser tab no longer costs a photo its turn. A Hide, Approve or Remove is never lost when the Documents folder can\'t be reached. The daily batch still starts when you open your browser after its time. The daily check no longer says "Bing found nothing" when Bing only turned the test photo down.', '4.174.1', '2026-12-23'],
  ['Bigger photos in the copy window', 'The copy window now fills more of your screen, and both photos get the room: on a big screen they are up to four times as tall as before. It no longer says which part of the photo they cut off. What to look at stands beside "Same photo", and the small buttons stand beside each heading. On a laptop, click a warning to see why.', '4.174.0', '2026-12-23'],
  ['One at a time is gone, and the Maybe pile lives in All copies', 'One at a time is gone, because the copy window does the same job better: answer a copy there and the next one comes up by itself. Start on Home now opens that window on the first new copy. The Maybe pile moved into All copies: on the New tab, press Maybe pile to see the copies PageProof is not sure about as pictures, 18 at a time.', '4.173.0', '2026-12-23'],
  ['Remove clients, and a Clients page that opens at once', 'On Clients and photos, point at a client and press the bin (or tick several and press Remove). It leaves the list, is not searched any more, and its photos stop slowing the other pages down. Its Stolen and Licensed copies and captures stay, and the Removed tab puts it back any time. The page now shows your clients at once and fills in the slower numbers after, which helps most with very big photo libraries.', '4.172.0', '2026-12-23'],
  ['All copies, much simpler, and a menu that folds away', 'The top of All copies now has four tabs (New, Check later, Stolen, More), one Filter button, one View button and one note that says how many copies are left out, with See to show them. Each site stands in one box: its name, warnings and owner once on the left, its copies beside it with the headline first. Under each client, sites with stolen copies before come first, then the best matches, then everything else A to Z, unless you pick another sort in View. The menu on the left folds to a strip of icons on every page and opens when you point at it. Press the pin to keep it open. The colored bar on the right no longer covers the list and is as tall as the list.', '4.171.0', '2026-12-23'],
  ['Look-alike photos are no longer skipped or matched by mistake', 'PageProof used a quick look to spot doubles in a client\'s folder, and to add copies from Credit search and Watching. Photos that only looked alike could be skipped, or listed as copies. Now the full photo check decides. Photos skipped before are back in line to be searched, and real doubles are found again in the background, slowly while you use your PC.', '4.170.1', '2026-12-23'],
  ['Copy details open in a window in the middle of the screen', 'The copy details are no longer a panel on the right. A copy now opens in a window in the middle that sizes itself to your screen: big pictures on top with a magnifier on both, a big "See it on their website" button, and three clear columns under it (Your client\'s photo with the registration or application number, Their copy with the picture\'s own link, and The site). The answer buttons always stay in the same place. Close it with Esc or a click beside it.', '4.170.0', '2026-12-23'],
  ['The "photos are in two clients\' folders" box is gone', 'The box on Clients and photos that asked whose photo it is has been removed, because it paired photos that look nothing alike. Any photo an earlier answer left out of searching is searched again, for the client whose folder it is in. Nothing in Google Drive was changed.', '4.169.3', '2026-12-23'],
  ['The status menu opens on top of the page', 'Pressing "All working" at the top right could open its list half hidden behind the page. It now always opens on top.', '4.169.3', '2026-12-23'],
  ['Remove no longer asks why', 'The "Why?" question with five reasons after Remove is gone, and so are the counts on the Removed tab. You only see the short "removed" note with Undo.', '4.169.2', '2026-12-23'],
  ['Priority clients keep their ★', 'Saving Client folders (or going through setup) could take the ★ off every priority client, and a ★ given while PageProof was reading your photo folders could be undone. Both are fixed: only a ★ you click yourself changes. On/off, approved sites, where a client sells and its big shoots choice are also kept when they change during a read.', '4.169.1', '2026-12-23'],
  ['Drop a photo to find its copies, and one status light', 'Drag a photo over almost any PageProof page and drop it on "Find copies": New search opens with the photo in it, and you press Search when you are ready. At the top right, one light says "All working" instead of three. When something needs you it says what, with the button to fix it. Press the light to see all three. On team laptops the drop screen is also easier to read.', '4.169.0', '2026-12-23'],
  ['Easier to read on the glass look', 'While a copy is open, the other rows step back by their pictures and buttons, and their words stay easy to read. Zero tiles, paused clients and the round client letters are easier to read too. The question after Stolen no longer shows a scroll bar, the keyboard help no longer lets the page show through, and the Hide tags menu stays off the menu on the left on laptops, and the Settings heading no longer slides over the top bar while you scroll.', '4.168.4', '2026-12-23'],
  ['No more error when Google Drive is slow to start', 'When Google Drive was still starting up, the browser\'s Extensions page could show "PageProof chores [object DOMException]", and the quiet background jobs (site owners, countries) skipped a turn. PageProof now asks again, waits 5 minutes if Drive is not ready, and carries on with everything else.', '4.168.3', '2026-12-23'],
  ['Test this client gives an answer you can trust', 'Tools › Search fewer photos now works out its answer for the whole shoot, also when only part of it was searched, so some numbers go down. Test this client picks 10 shoots and 15 photos from all over each, only stops early when the answer is clear, can go on with 10 more shoots, and works for every client.', '4.168.2', '2026-12-23'],
  ['Hover help can be read again', 'The small help box that comes up when you rest the mouse on an ⓘ had dark words on a dark box (and white on white in light mode) with the glass look. Its words are clear again in both.', '4.168.1', '2026-12-23'],
  ['YouTube subscriber counts are read again', 'YouTube now often shows a small icon in place of the word "subscribers", so PageProof found no count and the daily check said "YouTube: no followers found". It reads the new page now.', '4.168.1', '2026-12-23'],
  ['Google searches the right photos, and looks in new ways', 'Google now really follows the photo years that find copies, and photos that had a Stolen copy are searched again every 7 days. When you mark a copy Stolen, the thief\'s version is searched too. Photos where Google finds nothing sometimes get a second try in four ways, and each way is counted. For Breaking News clients, PageProof looks back 3 years for photos that were in the paper and searches those first.', '4.168.0', '2026-12-23'],
  ['PageProof pages and answer buttons are quicker', 'All copies opens in about half the time, pressing Stolen, Licensed or Remove no longer makes the list stutter right after, and Keep searching no longer freezes the PageProof page you are using while it sorts photos. Nothing looks different.', '4.167.1', '2026-12-23'],
  ['Clearer copies in All copies', 'Each copy is still one row, but its signs (Suspicious site, Selling it, Why Maybe, Suggested) now stand in their own lined-up column on a wide screen. Group: Photo shows your client\'s photo once, big. Group: Site says the site\'s name once. New Group choice: When found.', '4.167.0', '2026-12-23'],
  ['Names from Google ads: who gets the site\'s ad money', 'Google publishes a list of the accounts it pays for ads, and about 3 in 10 show a name. PageProof now looks up the ad number on each site (its pages and its ads.txt file) in that list, so a site that names nobody can still give you a company to check. Find the company has a new "Who gets the ad money" card with Use as the company, and rows in Copies found say "Ads paid to: …" when nothing else names a company. It is a name to check: it can be a company, a person, or someone who runs the ads. The list is about 107 MB and downloads by itself once a week while Keep searching runs, or press Download now in Settings › Site lists. Also fixed: the Archive URL line for the legal portal now gives the Internet Archive copy when there is one (it always said "None made").', '4.166.0', '2026-12-23'],
  ['Could not check: exact matches that were hidden', 'Copies found has a new tab, Could not check. It lists pages Google calls an exact match but PageProof could not open to compare, with the reason. Press It is a copy or Not a copy.', '4.165.0', '2026-12-22'],
  ['Helpers you haven\'t switched on', 'Settings › Health lists helpers that are built but not in use yet, each with a button. Not for us takes a line away for good.', '4.165.0', '2026-12-22'],
  ['Blocked news pages get one more try', 'When a website turns PageProof away, the page is opened once in a quiet tab and its pictures are compared. At most 40 a day. If the site asks "are you a robot?", the tab closes and that site is left alone for the day. The switch is in Keep searching › Settings.', '4.165.0', '2026-12-22'],
  ['You removed this before', 'A small grey tag shows when you already removed other photos on the same page, or every copy so far from that site or account. It is only a reminder: nothing is answered or hidden.', '4.165.0', '2026-12-22'],
  ['See which clients pay off most', 'Clients has a new column: Stolen copies per 1,000 photos searched. When a client is far above the rest and most of its photos still wait, a hint offers to give it a ★. You decide.', '4.165.0', '2026-12-22'],
  ['Say why you removed it (if you like)', 'After Remove, five short reasons show for a few seconds. Press one, or keys 1 to 5, or ignore them. The Removed tab counts them.', '4.165.0', '2026-12-22'],
  ['Country of X accounts you marked Stolen', 'PageProof reads the country from X\'s "About this account" page, only for X accounts with a Stolen copy.', '4.165.0', '2026-12-22'],
  ['What is around a logo now counts', 'A band\'s logo on the stage screen no longer makes every page showing that logo a match. When a logo is all that lines up and the people, instruments or room around it in your client\'s photo are missing, it is a different picture. This also works when the logo runs past the edge of the photo. Your unanswered copies are checked once more by themselves.', '4.164.1', '2026-12-22'],
  ['Credit search slows down when it finds nothing', 'After 4 weeks without a copy, Credit search runs once a month instead of once a week, and says so. The first copy it finds puts it back. You can also keep it weekly.', '4.164.0', '2026-12-22'],
  ['Pick your hours by finish date', 'Keep searching › Progress shows how long until every photo is searched once with work hours, with evenings and weekends too, or all day and night. Press Use this to switch.', '4.164.0', '2026-12-22'],
  ['Photos without a small preview are checked too', 'The Whole library check now also reads photos with no small preview inside. It does this only after 5 minutes without mouse or keys, at most 500 a day, and only reads them.', '4.164.0', '2026-12-22'],
  ['What pausing costs', 'Keep searching › Progress shows how many hours were searched and paused in the last 7 days, and about how many Google searches the pauses held back.', '4.164.0', '2026-12-22'],
  ['Pause until you step away', 'Pause has a new first choice, Until I step away. Searching starts by itself 5 minutes after your last click or key, and pauses again when you come back.', '4.164.0', '2026-12-22'],
  ['First searches go to the years that find copies', 'Progress shows which photo years find copies. 2 of every 3 first searches now go to those years and 1 to the newest photos. One switch goes back to mostly newest.', '4.164.0', '2026-12-22'],
  ['Google Lens no longer pauses when it simply has no matches', 'Google sometimes answers "No matches for your search" for one photo. PageProof took that for a blank page and rested Google Lens. Now Google carries on, and that photo is asked once more a few hours later before it counts as "nothing found". Google only rests if it says this for 4 different photos in a row.', '4.163.1', '2026-12-22'],
  ['Search fewer photos', 'Tools › Search fewer photos (the new name of Big shoots test) shows in one sentence how many photos of each shoot are worth searching, worked out from searches already done, with a plain answer for every client. Turn it on for a client and the first 5 photos of each shoot are searched first: a copy opens the whole shoot, and the photos left over are searched last, never dropped. 1 in 10 of those shoots is still searched in full to check it stays right. Test this client gives an answer for a new client in about 2 hours.', '4.163.0', '2026-12-21'],
  ['Bing no longer gets the same refused photos over and over', 'Some photos are refused by Bing every time, and Keep searching kept sending them again every hour. Now it waits 2 hours, then a day, then a week, and after the fourth try it leaves Bing out for that photo, so new photos get those turns. Google and Yandex still search the photo as usual.', '4.162.1', '2026-12-21'],
  ['X and LinkedIn posts are read better', 'Links to one picture of an X post now open the post itself, so its pictures are found. A post with only words now says so instead of counting as "could not read", and LinkedIn pages that no longer exist show as gone.', '4.162.1', '2026-12-21'],
  ['One set of sizes and one drop-down', 'Text and buttons now use the same few sizes on every page (there were 26 text sizes and 25 button heights), page titles stay in the same spot as you move around, and every drop-down list is PageProof\'s own menu, in light and dark, with the same keys as before.', '4.162.0', '2026-12-21'],
  ['PageProof fits smaller screens', 'Home and One at a time now fit a laptop screen, with every answer button showing. The whole menu fits too, one line per name. Pages no longer scroll when there is nothing more to see, button icons that were blue on blue are back, and Same photo is green everywhere (red is kept for Stolen and problems).', '4.162.0', '2026-12-21'],
  ['Tidier pages, What\'s new by day, and Large rows', 'What\'s new is grouped by day and version, with a box to find a change. The tutorial has a list of its sections. Every empty page looks the same and has a button to start. All tools are the same kind of card (press Post date finder to open its box). Big shoots test uses the whole page. All copies › Columns has a Large row size with bigger photos and the article\'s title.', '4.162.0', '2026-12-21'],
  ['Internet back is noticed by every part at once', 'When the internet came back, one part of PageProof could carry on while another still said "Internet is down" for up to half a minute. They now share one check, so they all carry on together.', '4.162.0', '2026-12-21'],
  ['Artwork, logos, flags and signs no longer match as copies', 'When your client\'s photo shows a poster, an album cover on a big screen, a logo, a flag, a banner or a sign, websites that only show that artwork are now thrown out. A real copy cropped to that part still counts. Doubtful ones are a Maybe with a grey "Artwork or sign" tag, and Stolen is never suggested when their page is older than the photo.', '4.161.2', '2026-12-21'],
  ['Company names on sites are the site\'s own', 'The green Company tag could show a company that has nothing to do with the site, like "2011-2014 Twitter, Inc.", because PageProof also read notes hidden inside the website\'s code. It now reads only the words a visitor can see. A company a page only mentions no longer gets the tag. Wrong names already saved are taken off when you open PageProof.', '4.161.1', '2026-12-21'],
  ['Tidier boxes with the glass look', 'With the glass look on, number tiles all read the same way (small label on top, big number, change below) and the Weekly summary tiles get a small line of the last 2 weeks, with the change in green or red. Health rows fit on one line with a status word by the dot, and their full sentence (plus the small print under Search sites, Social media and Daily batch) sits behind a small (i) you can hover or tab to. The copy panel\'s fact actions are small pill buttons with lines between facts, empty boxes say one line with the button that fixes them, and Home\'s "Copies waiting" box lists the first three copies in line with both pictures.', '4.161.0', '2026-12-21'],
  ['Glass look: small things put right', 'Read again inside the "Who\'s behind this site" sheet now refreshes the sheet itself. On laptop screens Home\'s "Copies waiting" words no longer get squeezed into a thin column. The red marks on the jump rail count strong claims the same way Home does. A problem still glows in the corner while you work in one client. On Auto, the blur rests while a big search runs. The "PageProof searching" window and the Registrations, client, photo and Keep in touch side panels have the glass look too. The red "Google Drive isn\'t answering" bar keeps saying what happened when a second PageProof tab is open.', '4.161.0', '2026-12-21'],
  ['Glass that saves clicks', 'With the glass look on, All copies has a jump rail on the right edge (one mark per client, red where strong claims are), "Who\'s behind this site" opens beside the copy panel instead of leaving the list, and the Stolen steps open right by the button you pressed. Drop a file anywhere in PageProof to pick a tool, filter to one client to see a "Working in" chip in that client\'s colour, and answered copies show a red or green edge. The list steps back while a copy is open, the hover picture card is twice as big, pages show soft rows while they open, and the wallpaper\'s corner glows amber or red when something needs you.', '4.160.0', '2026-12-21'],
  ['The glass look', 'PageProof now sits on a soft coloured wallpaper with frosted glass cards, a floating glass menu and a glass copy panel, in the style of Windows 11 and Apple. Copy rows, long lists, the top bar and warnings stay solid so they read clearly and scroll smoothly. Settings › General › Look › Glass picks Auto (the default: the full look on fast computers, a lighter look with no blur on the others), Full, Light or Off, and Wallpaper tint picks Blue, Violet, Teal, Rose or Plain.', '4.159.0', '2026-12-21'],
  ['See both photos when one is in two clients\' folders', 'The "in two clients\' folders" box on Clients and photos now shows both photos side by side, big, with each client and folder under it. Compare closely opens both full-size photos in Compare, and a new Not the same photo answer keeps each photo with its own client when they only look alike.', '4.158.0', '2026-12-21'],
  ['All copies keeps the order you opened it in', 'While you answer copies, site, owner and account headings no longer move down as their copies are answered, and a site\'s other copies no longer jump when you answer its first one. Changing a filter, the sort or the tab still gives a fresh order.', '4.157.4', '2026-12-18'],
  ['Sun and Moon photos no longer match everyone\'s', 'Another photo of the same Sun or Moon (an eclipse a few minutes later, the same sunspots) is now called Different. A Sun or Moon photo that lines up all over is never more than a Maybe and gets a grey "Sun or Moon photo" tag, since everyone\'s Moon shows the same craters. Copies already found are checked once more. The "Edge cut off" strip in a copy\'s details shows your client\'s photo again instead of a blank box.', '4.157.3', '2026-12-18'],
  ['Rows no longer show through the top bar', 'While scrolling Copies found, rows no longer peek through behind the search bar and the column titles. The top bar is solid again and the column titles sit right under it.', '4.157.2', '2026-12-17'],
  ['One odd Google page no longer rests Google', 'Google sometimes loses the picture mid-search and shows "Image not found". PageProof read that as Google limiting you: it rested Google for 20 minutes and slowed the pace. PageProof now knows that page. And as a permanent guard, one blank Google page of any kind never rests Google or slows the pace: that photo is simply searched again later and the page is saved to your problems folder. Only two blank pages in a row count as Google limiting.', '4.157.1', '2026-12-17'],
  ['Five small improvements from the bug hunts', 'Five things you picked. The New copies number in the menu, on the Websites tab, in the pop-up and on Home now counts what the list shows, so copies you hide with Hide tags no longer inflate it. The "Hiding 0 copies" line is gone when the ticked tag hides nothing on that tab. "Make the video" and "Make all 3 for me" no longer save a Compare video when PageProof could not line the two pictures up: the question box says so and Compare stays open so you can line them up by hand. The update bar now turns yellow after 3 days behind instead of 3 updates behind, and says how many updates are waiting. The Stolen questions show each button\'s key: Enter, Y for Yes, A for Make all 3, Esc for Cancel.', '4.157.0', '2026-12-17'],
  ['A pinned PageProof tab for everyone, with the copies waiting on it', 'Everyone now gets a pinned PageProof Home tab at the far left: it is added when the browser starts and after every update if there isn\'t one already (never a second one), and finishing the first-time setup pins that tab. Its icon shows how many copies are waiting for an answer on a small blue number (big numbers shortened, like 1.3k), and hovering over the tab shows the exact number. The toolbar icon still has no number.', '4.156.0', '2026-12-17'],
  ['Finds every company behind a site, and tags copies that name one', 'Find the company now keeps every company a site\'s Terms, Privacy, About and Contact pages name, with the sentence it came from, and says what each one is: likely owner, maybe the owner (a parent company), a ™ / ® brand mark, their lawyer, or a service company (hosting, web design / SEO, payments) that works for the site but doesn\'t own it. Service companies are greyed out and sorted last. The site\'s own Facebook Page transparency is now read by itself, and Instagram accounts you marked Stolen also get "About this account" read. Copies found shows a green "Company: …" tag on rows where a company is named, and a new "Company named" quick filter.', '4.155.0', '2026-12-17'],
  ['Open pages no longer stutter while Keep searching runs', 'Every time Keep searching finished a photo, each open PageProof page read all your copies again, and the progress numbers read every photo in one go. Both froze the page for a moment. Pages now keep the copies list when no copy changed, and the photo library is read in small parts. Nothing looks or works differently.', '4.154.2', '2026-12-17'],
  ['Bug check 6: the 3-month registration deadline', 'A second bug hunt fixed two date mistakes. For a photo published on the last days of a month, the 3 months to register could run two days long: published November 30, PageProof counted to March 2 instead of February 28, so a registration on March 1 to 3 was called "registered in time". It now ends on the last day of the shorter month. Other publish dates are unchanged. Also, Keep searching\'s goal said "done about" one day late when you looked in the evening.', '4.154.1', '2026-12-17'],
  ['Keep searching starts on Faster', 'Keep searching now starts on the Faster pace, and a computer that was on Steady moves to Faster with this update (a smaller computer is still held to what it can take). If Google asks "are you a robot?", Google drops to the Steady pace for the rest of that day and starts on Faster again the next morning. You can still pick Steady or Gentle in Keep searching › Settings.', '4.154.0', '2026-12-17'],
  ['Bug check: 6 small fixes', 'A bug hunt through today\'s updates fixed six things. Pressing Enter right after Stolen no longer cancels the three questions (the keys now start on the button, not on Cancel). The update bar on a Mac names the Mac update file. Spreadsheets and case binders saved in the evening are named for today, not tomorrow. A photo you said belongs to another client is searched again if that client\'s copy is later removed. Account details and other quiet work no longer stay on hold after the internet comes back, and the Schedules list no longer goes red while the internet is down.', '4.153.4', '2026-12-16'],
  ['Every page opens and redraws quicker with long lists', 'With a long Stolen before links list or hidden sites list, PageProof went through both lists again every time a page opened, and read the Stolen before list again on every click. It now remembers them until they change, so every page opens and answers quicker. Nothing looks or works differently.', '4.153.3', '2026-12-16'],
  ['All copies opens quickly again', 'Since 4.152, All copies could take a minute or two to open, because it went back over every new copy\'s page to look for adult sites and opened your client\'s photo from Google Drive again for each one. Now it only reads the pages again (your photo is not opened for copies it already checked), and only after the page has been open for 20 seconds, so opening the list is never held up.', '4.153.2', '2026-12-16'],
  ['Approve takes all of that site\'s copies off the list at once', 'Approving a site or a social account (for one client or for every client) now takes all its New copies off the list the moment you click, not just the one you were looking at. Before, a social account\'s other posts stayed on the list until you left the page and came back.', '4.153.1', '2026-12-16'],
  ['Hide copies by their tag', 'Copies found has a Hide tags button next to Filters. Tick a tag (Embed, Suspicious site, Worth a look, Maybe the same and the rest) and those copies leave the list and One at a time, with a line saying how many are hidden. Click a tag on any row to hide it or show only it. A Hide embeds quick filter does it in one press, and the old "Shown from another site" quick filter is now called Embed and counts the same copies as the row tag. Websites and Social media keep their own lists, it is remembered next time (untick Keep hiding these next time to stop that), and Stolen copies always show.', '4.153.0', '2026-12-16'],
  ['Adult sites kept out of Copies found', 'Copies on adult sites are now hidden with the spam blogs: PageProof looks for adult signs on their page (an "Are you 18?" check, the adult-site label, adult words), hides pages that only show a "Checking your browser" screen while the photo comes from another site, and hides sites on the adult and gambling lists. Show them brings them back. Stolen copies are never hidden.', '4.152.0', '2026-12-16'],
  ['Edge cut off picture keeps its shape', 'The "Edge cut off" picture in a copy\'s details now shows the left or right strip of your client\'s photo at its real shape, instead of stretched across the whole panel.', '4.151.1', '2026-12-16'],
  ['Make all 3 for me, a title card on Compare videos, and photos filed under two clients', 'When you press Stolen, "Make all 3 for me" saves the full page capture, makes the evidence report and records the Compare video one after another, then marks the copy Stolen (if one fails it stops and says why). Every Compare video now opens with a 3-second title card (the client\'s photo and their copy, the client, registration, their page and the time) and keeps a thin caption bar with the same facts. Clients and photos now spots the same photo filed under two clients and asks whose it is; the other copy is left out of searching and its copies say whose photo it is.', '4.151.0', '2026-12-16'],
  ['Stolen asks 3 quick questions, then it\'s done', 'Pressing Stolen now asks three things before the copy moves to Stolen: is the full page evidence captured (Yes, or Capture it now), is the PageProof evidence report on the case (Yes, or Make the report), and is the Compare video on the case (Yes, or Make the video, which lines the pictures up and saves the video by itself). After the last Yes it moves to Stolen and the next copy opens. There is no "To send to legal" tab or "Mark sent to legal" button any more: marking Stolen means it has gone to legal. Cancel leaves the copy where it was.', '4.150.0', '2026-12-16'],
  ['Update bar', 'When a new PageProof is out, a bar at the top of every PageProof page (and in the toolbar pop-up) says so and tells you to double-click Update-PageProof.cmd in Documents › PageProof. Show me how gives the steps, What\'s new lists what changed, and Later hides it until tomorrow morning. It turns yellow when you\'re 3 or more updates behind and red for an important fix. Once the update file has run, the bar turns green: press Finish update and PageProof restarts on the new version, with no trip to the extensions page. PageProof only reads the version number from the downloads page; it never downloads or installs anything itself.', '4.149.0', '2026-12-16'],
  ['Every copy is judged on its own', 'After you answer a copy, the bar about other new copies on that site (or from that account) no longer has a button that gives them all the same answer. It only points them out, with Look at them, so a stray click can never answer a copy you haven\'t looked at.', '4.148.1', '2026-12-15'],
  ['Searching waits while the internet is down', 'PageProof now notices when the internet itself goes down, not only Google Drive. Keep searching and big searches pause and say "Internet is down", then carry on by themselves when it is back. Search sites that gave no answer during the outage are not blamed or put to rest, and the photo is searched there again later.', '4.148.0', '2026-12-15'],
  ['Teammate lists, YouTube check and "no answer" streaks', 'A teammate\'s shared list that Google Drive is slow to hand over now gets a second, longer try, and Settings › Team lists says when a teammate\'s file in the folder could not be read yet. The daily YouTube check waits for the subscriber count again (YouTube now shows it a moment later). When all three search sites give no answer for the same photo at once, that is the PC or internet pausing, so it no longer counts against the sites or makes them rest.', '4.147.10', '2026-12-15'],
  ['Facebook and LinkedIn account details read again, and fewer false "changed its page" alarms', 'Facebook and LinkedIn stopped putting the account\'s name in a heading, so most profiles came back blank (the red "Account details came back blank on Facebook" note). PageProof now finds the name in the new layout, and TikTok names read again too. Accounts that are gone are no longer counted as broken reads. Pictures on websites built inside one big form (like many art and shop sites) are found again, an X post that only shares a link is no longer counted as blank, and when Bing turns one photo down or Google shows a short server error, that photo is searched there again later instead of the site being rested as "changed its page". Yandex gets the picture a second time when it stays on its start page.', '4.147.9', '2026-12-15'],
  ['Hiding a Cloud Run site hides every version of it', 'Sites on Google Cloud Run (names like abc---app-123-lz.a.run.app) and App Engine come back under a new name each time their owner puts up a new version, so hiding one let the next one in. Hide now offers "This site, every version", which keeps all of them out. Hiding all of run.app is still offered, with a warning.', '4.147.8', '2026-12-11'],
  ['LinkedIn no longer cools down after every page', 'LinkedIn answers "999" to any read from a browser that isn\'t signed in, and PageProof took that as "too many requests", so LinkedIn rested after every single page. Now only a real "too many requests" makes LinkedIn rest, and any rest left from the old rule ends after this update.', '4.147.7', '2026-12-11'],
  ['LinkedIn personal profiles never show', 'Links to someone\'s personal LinkedIn profile (linkedin.com/in/...) are now dropped from every search, and ones found before are cleared out of Copies found (ones you already marked Stolen stay). LinkedIn company pages and posts still show.', '4.147.7', '2026-12-11'],
  ['Google speeds back up after a hiccup', 'Keep searching only stays slower for the day after a real "are you a robot?" check. A blank Google page now slows it by one step, and it speeds up again after the next calm hour. Today\'s slow-down is undone once by this update.', '4.147.6', '2026-12-11'],
  ['No more PageProof errors on the Extensions page', 'Saving a page\'s HTML copy no longer reloads its pictures (which made Chrome log "inline event handler" errors), outside pages are cleaned more carefully before they are read, and a Drive folder PageProof can\'t open is only listed under Clients › Folders left out instead of also showing as an error.', '4.147.5', '2026-12-11'],
  ['Hide works on sites written in other letters', 'Sites whose web address is in other letters (Russian .рф sites and similar) can now be hidden; before, Hide did nothing and their copies kept coming back. Their names also read normally (скачатьвидеосютуба.рф) instead of the xn-- code; point at the name to see the coded address.', '4.147.4', '2026-12-11'],
  ['Google Lens works on Chrome again', 'On some Chrome PCs Google dropped every picture search and showed its home page, because PageProof jumped to Exact matches while Google was still setting the search up. PageProof now waits for Google\'s own page and uses its Exact matches link, which works on every browser. If Google ever drops a search like that again, PageProof says so straight away.', '4.147.3', '2026-12-10'],
  ['Google Lens works again after Google moved its tabs, and a failing search site is flagged much sooner', 'Google changed its Lens page: "Visual matches" moved to a new spot and the old spot became the "All" page, which PageProof could hardly read. PageProof now finds Exact matches and Visual matches by their names. When a search site fails, Home and Health now say so at the 3rd failure in a row (2nd if it has never worked on that computer) with the reason, instead of only after the 8th, and a copy of the stuck page goes to Documents › PageProof › problems. The daily check no longer gets skipped on busy days.', '4.147.2', '2026-12-10'],
  ['Clients no longer show as a number', 'When a client\'s client_info.txt holds only a number (client_id=5555), the client is now called by its folder\'s name, and the number stays as its ID. Clients that showed as a number join their named client by themselves, with their on/off, priority, photos and copies.', '4.147.1', '2026-12-10'],
  ['PageProof now checks itself and tells you when something quietly breaks', 'When a site changes its page and PageProof starts coming back blank (like X did), Home now says so the same day. A daily check reads one famous account and two old posts on each social site, Settings › Health lists everything PageProof does by itself and turns red when one is late, backups turn yellow after 2 work days and are test-opened every week, a sudden drop in a client\'s Drive photos waits for your OK, every capture checks itself after saving, and broken pages are saved to Documents › PageProof › problems for Claude.', '4.147.0', '2026-12-10'],
  ['A calmer Home page', 'Home now puts each kind of message in its own place. A red box shows at the top only when something is broken. "Needs you" shows only when something does. New copies get one card with "Start with the strong claims" and the clients with the most new copies. Breaking News, the weekly spot check and the Keep in touch check-in are under Daily routine. The numbers are one slim line and the update notice is one line you can close. Taken off Home: the capture reminder, the 3-year limit, register in time, the goal, While you were away, the set-aside summary, weak Maybes, photos moved, a client\'s first search done, the reopened tab, "checking the new version", "spot check done" and the Clients board. "Google Drive can\'t open N folders" now shows on Clients › Client folders.', '4.146.0', '2026-12-10'],
  ['Photos of a TV screen are no longer called Same', 'When your client\'s photo shows a TV or screen (for example a courtroom video call) and the copy is only what was on that screen, it is usually the video itself, another frame, not your client\'s photo. These are now never called Same: they show as Maybe with a grey "Photo of a screen" tag and a Why Maybe line. Compare says the same. Copies found before this update keep their old answer.', '4.145.1', '2026-12-10'],
  ['Video controls show when the post went up', 'The Video controls panel on Instagram and Facebook Reels now shows the post\'s publish date and time, in your computer\'s time zone (Instagram from the post code, Facebook from its own post data when you\'re signed in). It says "Not found" when the page doesn\'t say, never a guess. Copy time and Save this frame carry the date too.', '4.145.0', '2026-12-10'],
  ['Breaking News finds every article Google lists', 'Breaking News was finding only 1 or 2 articles per photographer even when Google listed 6. After the first link or two, Google shows a short "Verifying your request" wait before the rest; PageProof gave up on those. Now it waits them out, only for links on the news site, and reads Google\'s next page while the site still shows. The photo buttons now say "Not theirs" instead of "Not hers".', '4.144.2', '2026-12-10'],
  ['X posts from suspended accounts are set aside', 'PageProof now asks X once whether each X post copy is still up. A post from a suspended account, or a deleted post, is hidden from New and listed in Set aside (Account suspended or Post deleted, with Bring back). Stolen and other answered copies just get the tag, so you know the post can\'t be seen any more. Copies already found are checked too, and New, Check later and Stolen ones again once a week.', '4.144.1', '2026-12-10'],
  ['Google Lens gets its own box on Keep searching', 'Keep searching › Now shows the two search lanes side by side: Google Lens and Yandex + Bing. Each box has the photo it is searching, its own Skip for now, a countdown to its next photo and its own Up next. While Google waits for its turn, its box shows the next photo and what the last Google search found.', '4.144.0', '2026-12-10'],
  ['Copy pictures that come up broken load again by themselves', 'Right after an update, a copy picture in Copies found could show a broken picture until the page was refreshed. A broken picture is now read again from PageProof\'s own saved copy, and if the browser is busy for a moment the pictures wait and load instead of breaking.', '4.143.2', '2026-12-10'],
  ['X account types work again (gold check = Business)', 'X changed its web page, so PageProof could no longer read X profiles and most X accounts showed "Not known". It reads the new page now (name, check, category, place, website, followers), and every X account is read once more by itself. A gold check (an organisation X verified) now counts as a Business, or News or media when it is a news account. The Account type menu also counts hidden personal and government accounts, so Person no longer says 0. New early warning: if a social site\'s profiles open but PageProof finds no name or followers on most of them, Home and Is everything working say so, so a site changing its page is caught within days.', '4.143.1', '2026-12-10'],
  ['Weak Facebook and Instagram matches are weeded out', 'Google only shows a small preview of social media posts, so PageProof checks the post\'s own picture. When that picture is a different photo (even in a Facebook group it can\'t open), when the post is dated before the camera date, or when it is under 90% and the post never showed the photo, the copy goes to Set aside (Bring back is one click). A post whose own picture lines up well is now marked Same photo.', '4.143.0', '2026-12-10'],
  ['Embed tag on copies', 'A copy whose page shows the picture straight from another website (for example a small site pulling the picture from nypost.com) now has an "Embed · nypost.com" tag. Pictures on cloud hosting or an image service the site uses, on its own picture server, or on a sister site don\'t get it.', '4.142.0', '2026-12-10'],
  ['Bing\'s word search told plainly', 'On some computers Bing searches for words it guesses from the photo instead of the photo itself. PageProof called that "Bing changed its page". Now it tries Bing\'s Visual Matches tab once, and if that is words too it says so plainly (3 in a row rest Bing for 6 hours, with how to end it). Bing\'s Visual matches also give the site\'s own page now.', '4.141.1', '2026-12-10'],
  ['Smart big shoots search more where they could miss', 'After the first Big shoots test (registered selects, where Smart missed a page in a 2-photo set), Smart big shoots now search more where they could miss. Sets of 2 or 3 search every photo. A shoot where nearly every photo is different (hand-picked selects) searches everything. A photo rests only when it looks at least 90% like its set\'s lead. Turn this off in Clients and photos › Big shoot settings ("Search more where Smart could miss"). The Big shoots test\'s "What if" replays a finished Full check with these rules on or off, and its "Why Smart searches these" counts each rule.', '4.141.0', '2026-12-10'],
  ['Daily check: no more false "needs a look" when the browser opens', 'The daily search site check now waits 5 minutes after the browser starts, and a site that gives no answer gets a second try 30 minutes later before you are told. Settings › Health shows what went wrong.', '4.140.1', '2026-12-10'],
  ['Folders left out, listed on the client\'s page', 'A folder Google Drive can\'t open for PageProof (its address is too long for Chrome and Edge) no longer warns on Home every day. It is simply left out, and the bottom of that client\'s page lists every folder left out and why, so the missing photos make sense.', '4.140.0', '2026-12-09'],
  ['Fewer wasted steps and fewer social media Maybes', 'The "Google said exact: read their page" step is switched off (in a week on three computers it ran 71 times, about 17 seconds each, and found nothing). Social media matches the checker calls Maybe with a score under 90% are now quietly thrown out, since the team removed every one of them. Same photo matches, posts still waiting for their post check and anything you marked as a copy are kept.', '4.139.2', '2026-12-09'],
  ['Sites on free or shared hosting no longer show "Top 10K"', 'A copy on a customer\'s sub-site of a hosting company (like c95179kt.beget.tech) used to borrow the hosting company\'s popularity and show "Top 10K". Now such sub-sites never get the host\'s rank or its bad-site tag, and they show a grey "Shared hosting" tag instead. Sub-sites with made-up names (letters and numbers mixed) don\'t borrow the main site\'s rank either.', '4.139.1', '2026-12-09'],
  ['Big photo libraries: the next photo is worked out far less often', 'On a library of hundreds of thousands of photos, Keep searching used to work out its whole "next photo" line again after every photo searched (about 14 seconds and a lot of memory each time, close to 2 hours a day). It now keeps the line and only makes it again every 10 minutes, every hour, or right away when flags, clients or folders change. The stats file also no longer scrambles numbers when a client folder is named with a number, a save refused while Chrome closes is no longer a red "could not save" alarm, and Photos covered also shows photos looked at by Yandex and Bing.', '4.139.1', '2026-12-09'],
  ['Google Visual matches stop scrolling after the top 60', 'Google\'s Visual matches get less alike further down, and PageProof only keeps the top 60. The search page now stops scrolling once those 60 have loaded, so each Google search finishes a little sooner. The stats file also shows where in the Visual list (1-10, 11-20, 21-40, 41-60) real copies turn up.', '4.139.0', '2026-12-07'],
  ['Google Lens skips its default results page', 'PageProof\'s Google Lens searches now go straight to Exact matches and Visual matches, without loading Google\'s default results page first. Each Google search is a few seconds quicker and asks Google for one page less.', '4.138.1', '2026-12-07'],
  ['Stats show what each search site finds alone', 'How PageProof is doing (and the stats file) now shows the kept copies that only one search site found, first searches next to repeat searches, and how often the close-crop second try finds a copy. This tells us where searching time pays off.', '4.138.0', '2026-12-07'],
  ['Faster searching: Yandex and Bing speed, no waiting on page reads, fewer crop tries', 'Yandex and Bing now go at their own speed on every pace (one step faster after each calm hour, down to 1 photo every 30 seconds; slower again after a robot check). A search site takes the next photo as soon as its own tab is done, while the last photo\'s pages are still read. The close-crop second try runs on 1 in 5 photos that found nothing (every one again for 30 days after it finds a copy), with a switch and a count in Keep searching › Settings. The stats file also shows where each Google search\'s time goes, step by step.', '4.138.0', '2026-12-07'],
  ['Bug check: Breaking News Check by hand, catching up, robot check window', 'Breaking News: when a day is finished after a robot check, articles that could not be opened stay "Check by hand", so that client no longer gets a wrong No Image Found row. Catching up after a search site rests now leaves out Skip for now photos and clients whose searching is off. When a robot check is not answered in time, the searching window is only minimized, without pulling the browser in front of what you are doing.', '4.137.3', '2026-12-07'],
  ['Search pages stay in the minimized searching window', 'After you answer Google\'s robot check, the searching window is minimized again and your own window gets the focus back. A search page no longer lands pinned in your own window, or fails with "Could not open a tab", when the searching window has just closed: PageProof makes it again first.', '4.137.2', '2026-12-04'],
  ['Breaking News searches like the team does by hand', 'Breaking News now searches Google the way the team does by hand, "Robert Miller" NYPOST with the date set to the day, one client at a time and up to 3 pages of results (it found far fewer articles with site:nypost.com and 4 clients per search). An article Google listed that cannot be opened is read in a tab like a person would; still unreadable, that client shows "Check by hand" instead of a No Image Found row. Each client also shows how many links Google listed.', '4.137.1', '2026-12-04'],
  ['Keep searching shows Google\'s robot check for you to answer', 'When Google asks "are you a robot?" during Keep searching and you used the computer in the last 2 minutes, the Google tab comes to the front for you to answer yourself, and searching carries on. Not answered in 5 minutes, or you are away: Google rests as before. Breaking News now shows a countdown to its next Google search, and a search stopped by a page refresh says so instead of sitting at 4%.', '4.137.0', '2026-12-04'],
  ['Facebook post pop-ups capture cleanly, with every comment open', 'Capturing a Facebook post opened in its pop-up window no longer adds a wide empty strip beside the post in the scroll box section, and PageProof now presses Facebook\'s own "View replies", "View more comments" and "See more" buttons first so every comment reads in full. The capture notes say how many it pressed.', '4.136.3', '2026-12-04'],
  ['Posts made before the photo was taken are set aside', 'An Instagram post that went up before your client\'s photo was taken can\'t hold it (Google matched a picture elsewhere on that page, often the account\'s "More posts" row). These now go to Set aside by themselves, with Bring back and the weekly spot check. Instagram posts also get their exact post date from the link.', '4.136.2', '2026-12-04'],
  ['Big shoots test: printed report shows full tile text', 'On paper and in a saved PDF, the number tiles of a test report now sit 3 to a row and their text wraps instead of being cut off ("5% fe…"). A test deleted while it was still reading its photos no longer comes back.', '4.136.1', '2026-12-04'],
  ['Savings across the whole library', 'Tools › Big shoots test has a new card: Savings across the whole library. Pick the folder whose subfolders are your clients. PageProof counts every photo by file name only (no photo is opened, nothing is written), then sorts a random sample of about 60 big shoots the Smart way, with no searching. The one-page report gives the searches, hours and dollars Smart big shoots would save across the library, with a range, and how many copy pages it might miss based on your finished tests. "Only Registered folders" counts photos inside any folder with "Registered" in its name; a client without one counts all its photos.', '4.136.0', '2026-12-04'],
  ['Big shoots test page updates by itself while it searches', 'The test\'s page now checks every 5 seconds and redraws when a search has finished, so the progress and the report keep up without refreshing. Right after Start, while the last photos still get ready, the page also shows the searching progress and the report under the getting-ready line.', '4.135.1', '2026-12-04'],
  ['Big shoots test: test one shoot, and see why Smart searches each photo', 'A test folder that holds several shoots now asks which shoot to test, after reading it. Shoots are split by subfolder and by the camera time inside each photo (more than 2 hours apart starts a new shoot), with a few small pictures of each; the big ones are ticked, or you can test the whole folder. The plan and the report also show "Why Smart searches these": how many photos are lead photos, which "likely" tags (cropped, renamed, edited…) and small shoots add the rest, and how many rested.', '4.135.0', '2026-12-04'],
  ['Breaking News: Try anyway while Google rests', 'While Google rests after a robot check, the day card has a Try anyway button that searches right away. If Google asks "are you a robot?", that page opens in a tab in front of you to answer yourself; once Google shows results there, the search carries on and the rest ends. Closing the tab stops it as before.', '4.134.0', '2026-12-04'],
  ['Big shoots tests finish in your work day', 'Big shoots tests are much faster. Look-alike sets are now grouped by moment (frames taken within about a minute of each other), so Smart searches fewer frames, for tests and for real clients. A Quick check can sample 1 in 5 or 1 in 10 of the other frames. The plan gives a finish time that counts only the hours your PC is on, and the running test shows any overnight pause. Photos get ready while you read the plan, so the searching starts the moment you press Start. Test searches run at the quick pace; if Google needs a rest, the other sites carry on and Google catches up on those photos after its rest. You get Smart\'s answer (and a Windows notice) as soon as its side is done, before the rest of the test.', '4.133.0', '2026-12-04'],
  ['Big shoots test: "All tests" works and pages stay quick while a test reads its folder', 'While a Big shoots test read its folder, the whole page was redrawn about twice a second, so clicks could get lost and other pages felt slow, and "‹ All tests" did nothing. Now only the progress line and bar change, other pages are never redrawn by the test, and "All tests" and the test links go where they say. The test keeps reading while you use other PageProof pages.', '4.132.4', '2026-12-04'],
  ['Breaking News: a robot check never marks clients "No Image Found"', 'When Google asks "are you a robot?" during the Breaking News search, the clients Google did not search now stay "Not searched yet" (no No Image Found row) and the day stays unfinished until they are done. The next try, after Google\'s rest, searches only those clients. Clients on the same news site now share one Google search, pages are 45 to 90 seconds apart, and the " - Ben" ending of a client name is left out of the search.', '4.132.3', '2026-12-04'],
  ['Weekly spot check counts right and finishes', 'The weekly spot check no longer says copies are left when none are. A picked copy that left Set aside some other way (answered elsewhere, brought back, its site hidden) now counts as done, answered copies no longer show again, and when all are done the Home card says so for a day and then goes away.', '4.132.2', '2026-12-04'],
  ['Clearer folder notices on Home', '"Google Drive can\'t open one folder" now says how long the folder\'s address is and which folder name on the way is the longest, so you know the smallest change that fixes it (Chrome and Edge can\'t open addresses over 260 letters, and no extension can get around that). "A new folder appeared" now shows the folder\'s own name, with its client ID after it, instead of only the client ID (like "116.").', '4.132.1', '2026-12-04'],
  ['Big shoots test: quick check, plan first, tests in line, cost, year, combined report and more', 'The Big shoots test got 14 improvements. A Quick check searches the Smart frames and then 1 in 5 of the other frames, so a big folder finishes in about a third of the time, and the report estimates the misses with a range (Full check still searches every frame). After sorting, the test shows the plan (photos, look-alike sets, searches and about how long) and waits for Start. You can line up several folders; a stopped test carries on with one click because its folder is remembered (read only). "Test goes first" makes Keep searching wait until the test is done, and Windows tells you when a test finishes. The report now shows the cost of a paid search tool (price per 1,000 searches, $3.50 to start), a year of shoot photos worked out, real look-alike sets with the lead frame marked, why each missed page was skipped, and a what-if switch that replays a Full check with 1, 2 or 3 lead frames per set (and can use that setting for real searches). Print a one-page summary or the full report, download the numbers or the copies list as CSV files, and tick several tests for one combined report.', '4.132.0', '2026-12-04'],
  ['Registration dates read in more wordings, and you can type them in', 'Folder names like "6389 pics reg by Neil on 2.3.15" now give the registration date: up to four words may sit between "reg" and the date, and "filed", "EDR" and "effective date" count too. When a folder has a number, a date range and one other date, PageProof asks "Registration date: maybe …?" for you to confirm. The Copyright registration box in the copy panel now shows the date and where it came from, with a box to type it in or fix it (it counts for every photo of that registration). The publish date says when it is the first day of a date range, and the registration date is never mistaken for it.', '4.131.0', '2026-12-03'],
  ['Sister sites sit together in All copies', 'Copies of the same client on sister sites (websites with one owner) now sit one under the other in All copies, under a quiet "Sister sites" line naming the owner and saying when it is the same photo. Sure copies still come before Maybes.', '4.130.0', '2026-12-03'],
  ['Pages on your Stolen before list stay out of New', 'A copy found on an exact page from your Stolen before links list is matched even when Yandex, Google or Bing add tracking tags, or the link differs by http/https, www or the end slash. You already pursued those pages, so they no longer show in New, One at a time or the new-copies number. Press the Stolen before quick filter to see them.', '4.129.0', '2026-12-03'],
  ['Evidence reports print cleanly', 'The Evidence report is now US Letter size and printed at 300 dots per inch, so text and photos are sharp on paper. Nothing is left out any more: when a report is long, the rest (like the SHA-256 fingerprints) goes onto a follow-on page instead of being dropped. No more empty grey bands around the photos, and the page number sits safely inside the printable area.', '4.128.2', '2026-12-03'],
  ['Big shoots test says Step 1 of 2 and Step 2 of 2', 'The Big shoots test now says which step it is on: step 1 reads each photo\'s small preview, step 2 downloads each full photo to get it ready to search. Before, step 2 looked like the test had started over.', '4.128.1', '2026-12-03'],
  ['Tracking tags taken off found links', 'Links found by Google, Yandex and Bing lose the tracking tags on the end (like ?utm_source=yasmartcamera, yclid, gclid, fbclid), so the same page no longer shows twice. Links found before are cleaned once too, and repeats of one page become one row with your answer kept (Stolen wins). The copy panel shows the address exactly as the search site gave it under "Link as found".', '4.128.0', '2026-12-03'],
  ['Google Lens keeps searching after a Breaking News robot check', 'Google asks "are you a robot?" much sooner on plain text searches (the Breaking News and Credit searches) than on Google Lens. A robot check there used to stop Google Lens for an hour too, though Lens still worked. Now it only rests those text searches (an hour, longer if it happens again the same day), and Keep searching carries on with Google Lens. Breaking News also waits 20 to 40 seconds between Google pages, like a person would. A robot check on Google Lens itself now rests it 30 minutes first, then longer if Google asks again the same day. PageProof still never tries to get past a robot check.', '4.127.2', '2026-12-03'],
  ['Big shoots test reads photos faster', 'The Big shoots test now reads 8 photos from Drive at once (and gets 3 ready to search at once), and shows about how long is left.', '4.127.1', '2026-12-03'],
  ['Big shoots test with a printable report', 'Tools › Big shoots test checks Smart big shoots on a folder you pick by hand. PageProof sorts the folder the Smart way, searches the Smart frames first, then every other frame once, and shows what Smart caught or missed, with the searches and time saved. Print or save the report as a PDF for the team. The test photos are never added to a client, Keep searching or the daily batch, and nothing in Drive is changed.', '4.127.0', '2026-12-03'],
  ['Catching up after a search site rests', 'When Google (or Yandex or Bing) rests after a robot check or blank pages, the photos searched without it are remembered. Once the rest is over, Keep searching searches them on that site, every other turn so new photos keep moving. A big search such as the daily batch goes back in the line by itself and finishes that site\'s skipped photos (at most 3 times, never after you press Stop). The Search sites card and Health show how many photos are left to catch up. "Search the rest" now also adds the new finds of photos that were already added.', '4.126.0', '2026-12-03'],
  ['The folder list keeps its place', 'Clients › Client folders: opening a folder in the list on the left no longer jumps the list back to the top. Your clients and the folder-by-folder list keep their place too.', '4.125.1', '2026-12-03'],
  ['Smart big shoots', 'Shoots with over 100 photos now go Smart by themselves: frames that look almost the same are grouped into look-alike sets, one lead frame searches for each set, and likely frames (edited, captioned, rated, cropped, renamed, or in a Selects/Final folder) are always searched. The other frames rest, with one quick Yandex and Bing look a year. A copy found for a lead frame wakes its whole set. Change it per client on Clients and photos (Smart, Search every frame, Only likely frames).', '4.125.0', '2026-12-03'],
  ['Search sites say why they are resting', 'The Search sites card no longer says "Asked are you a robot?" for every Google rest. It now says what really happened and where: a robot check in Google Lens, in a Credit search or in the Breaking News search, or Google sending blank pages (busy, not a robot check). A blank page gets a second look before Google is rested, and the first blank rest is 20 minutes instead of an hour. Robot words inside a search result no longer count as a robot check. Copy details for support and the stats file now list why each site rested and what the page said, so a wrong robot check can be spotted. PageProof still never tries to get past a real one.', '4.124.1', '2026-12-03'],
  ['PageProof on a Mac', 'PageProof now works on a Mac too (Chrome, Edge or Brave). On a Mac its pages say Finder instead of File Explorer, show ⌘ keys, draw the Mac folder window for picking Google Drive (Locations › Google Drive, then Select) and write photo paths with /. New Update-PageProof.command on the downloads page installs and updates PageProof on a Mac with one double-click, like Update-PageProof.cmd on Windows.', '4.124.0', '2026-12-03'],
  ['Breaking News: search a date range', 'Back after days off or a holiday? Breaking News now has Search a date range: pick From and To (or Last 3 / 7 / 14 days, or Since the last day searched) and each day is searched one after another, saved as its own day with its own portal rows and Search Date. Days already searched are left alone unless you tick to search them again. Home offers it when 2 or more days were not searched. Days nobody searched no longer make a client look "time to check in": you are asked to search those days first.', '4.123.0', '2026-12-03'],
  ['Found while searching another photo needs a real photo check', 'A picture spotted while searching a different photo is only added when the real photo check agrees (it used to be added on its small fingerprint alone, so an unrelated product photo could show as Maybe 76%). Old fingerprint-only copies not answered yet move to Removed once; Put back still works.', '4.122.1', '2026-12-03'],
  ['A poster\'s artwork is not your photo, and one post is one row', 'A picture that only matches a small sign, poster or screen inside your photo (it has to be stretched or slanted to line up) no longer counts as a copy. When one post or page matches several frames of the same shoot, it now shows once with its best match, tagged "+N other frames"; the others move to Removed (Put back works).', '4.122.1', '2026-12-03'],
  ['Breaking News: time to check in', 'A Breaking News client with no article using one of their photos for over 7 days now shows on Home ("time to check in"), in the pop-up and at the top of Breaking News › Clients. Reach out, then press Checked in (with a note if you like) and their 7 days start again. The number of days can be changed on the Past days tab (0 turns it off).', '4.122.0', '2026-12-03'],
  ['See every folder\'s photo count', 'Clients › Client folders: open a ticked client to see every folder PageProof read, with how many photos it found in each one. Empty folders, folders that were skipped (and why), photos that won\'t open, a folder Google Drive can\'t open, and RAW, .psd or video files that aren\'t searched all show in the list. Count in Google Drive and compare checks it against Drive for that one client, Read this client again reads it again right away, and Copy the list or Download CSV keeps a record. Your clients shows each client\'s photo count.', '4.121.0', '2026-12-03'],
  ['Countries go by the web address ending, plus "We can pursue this site"', 'The countries filter now hides a website copy only when its web address ends in a country code you don\'t show (like .co.uk or .com.au). A country read from the site\'s page (its language or address) is still shown in the copy\'s details but never hides it. For a foreign site with a US company you can go after (like dailymail.co.uk), press "We can pursue this site" in its details, or add it under Filters › We can pursue: its copies always show.', '4.120.0', '2026-12-03'],
  ['Keep searching no longer says "stopped" while it starts', 'After the browser starts (or the search window opens again), Keep searching now says "Starting" straight away instead of "Keep searching is stopped" and "Stopped · Fix it" for about 30 seconds. The search window PageProof closes by itself after a browser start no longer shows "The search window was closed, so PageProof opened it again".', '4.119.1', '2026-12-03'],
  ['A clearer All copies page', 'Two review teams went over All copies. Sure copies now come before the Maybes, starred clients sit at the top, and "Not finished" is called "To send to legal", with one button per row for the thing still missing (Capture, Portal lines or Mark sent to legal). Each row has one match chip (green Same or yellow Maybe), no empty "Weak claim" line and no How it\'s used column. The pick bar can be read again and each client has Pick all. A line says how many copies other countries hide, quick filters at 0 hide, Roomy / Compact moved into Columns, the answer buttons show their keys, Removed can show only what PageProof removed by itself, and the filters are one row of pill buttons.', '4.119.0', '2026-12-03'],
  ['Set aside for you', 'PageProof now shows what it put away by itself. Home has one line saying how many copies it set aside (page gone, approved site, spam blog, not the same photo and so on) and how many new copies need you. Copies found has a new Set aside tab with the reason on every copy and a Bring back button. Once a week Home asks for a 2-minute spot check of 10 of them. New copies also get a suggested answer: the outlined button, with the reason underneath. Press Enter to take it. Nothing is ever answered for you.', '4.118.0', '2026-12-03'],
  ['Safer saved problem pages and update file', 'When Google, Yandex or Bing change their pages, the copy PageProof keeps in Documents › PageProof › problems now has all its code taken out, so it can\'t run if opened and an antivirus has nothing to worry about. The Update-PageProof file no longer asks Windows to skip its script safety setting (it never needed to).', '4.117.1', '2026-12-03'],
  ['Edge cut off, camera date check, more on this site, upload dates and more', 'A photo that found nothing gets one close-crop search. Copies that cut an edge off your client\'s photo say "Edge cut off" and show the strip. A red warning (and an "Are you sure?" on Stolen) when their date is before the camera date. After an answer, "N more on this site" offers the same answer for the rest. An Uploaded row reads the month from their picture address. Capture packs get a page with the photo boxed in red. Optional Internet Archive copy for Stolen pages (Settings, off unless turned on).', '4.117.0', '2026-12-02'],
  ['Fewer buttons, less text, no doubled ways in', 'A big trim of buttons that didn\'t make sense, extra text and doubled ways to the same place. Home has 2 tiles. The top bar\'s Capture button names the site it will capture, and Keys has a keyboard picture. "How to capture", the extra "How it works" buttons, the Registrations button, "See them" buttons and the One at a time Undo button are gone (U still undoes). Open files and Convert files are one tool. Keep searching has 3 tabs (Clients lives only in Clients and photos). Settings: "How hard this computer works", "While I use my PC: Ease off", one Files menu on Site lists, one Pick My Drive on Backups, shorter Health lines. Copies found has one Quick filters row, the copy panel\'s ••• menu only lists what\'s not already on screen, and empty filters, empty tabs and "Not named" words are hidden.', '4.116.0', '2026-12-02'],
  ['Stolen without the 5 steps, and a calmer copy panel', 'Pressing Stolen now works like Licensed: the answer is saved and the next copy opens. The 5 claim steps are gone. A Stolen copy\'s panel has two buttons: Portal lines (the legal portal lines, ready to copy) and Mark sent to legal. Not finished lists Stolen copies not sent to legal yet. The copy panel is calmer too: 2 tabs (This copy, The site), "Maybe the same" in the line under the pictures, the yellow box only for real problems, one Undo (on the note and the U key), small links on the Their picture row, and plain Evidence report and Capture buttons.', '4.115.0', '2026-12-02'],
  ['Copies found answers and opens copies faster, without jumping', 'Opening a copy, the arrows in the panel, closing it and answering inside the panel now only draw the panel (the next copy shows at once, the list catches up a moment later), and an answer on a row only takes that row away. Rows keep their pictures, One at a time only swaps what changed, the copy panel stays where you were reading while details fill in, and their page keeps its space while it loads. Clients and photos also redraws about 5 times faster.', '4.114.2', '2026-12-02'],
  ['Registration dates read from more folder names', 'The registration date after "reg" in a folder name is now read in many more ways (Reg 11.3.20, reg. 11/03/2020, reg 110320, registered 11-3-20, reg date: 11.3.20, reg Nov 3 2020 and more), from the photo\'s own folder and every folder above it. Copies that said "Damages: unknown, registration not found" get their answer straight away, with no new folder read needed. Shoot date ranges are still never taken as the registration date.', '4.114.1', '2026-12-02'],
  ['Skip photos in a big search', 'On a big search\'s page, every photo still waiting or being searched has a Skip button on its square, and tick boxes let you skip several at once with Skip ticked. A skipped photo is left out of this search only (its search tabs close and the search goes on to the next photo). It is not Stop searching this photo, and Search it again puts it back once the search is done.', '4.114.0', '2026-12-02'],
  ['Client names open on New', 'Clicking a client\'s name on Home (or on its client page, its "N new" tag, or the weekly summary) now opens Copies found on the New tab, so only copies nobody has answered yet show. It opens Websites or Social media, whichever has new ones.', '4.113.1', '2026-12-02'],
  ['Rumble counts as social media', 'Rumble is now one of the social media platforms, so Rumble copies show on the Social media tab instead of Websites. They group by channel (rumble.com/c/name or rumble.com/user/name), and a video page asks Rumble which channel posted it. Rumble copies found before move across by themselves.', '4.113.0', '2026-12-02'],
  ['Discovery date is the day you make the report', 'The Evidence report now shows the Discovery date as the date and time the report is made (when the team reviews it and enters it in the portal), not when PageProof first found the copy. The legal portal card\'s Discovery Date and note use the same day.', '4.112.1', '2026-12-02'],
  ['See what saved searches take up, Breaking News tries again after Google rests, faster Watching', 'Settings › Space used now shows Saved searches (the search copy of your photos and the results), so you can see what fills the space. A Breaking News day that Google skipped after a robot check stays "to do" and runs again by itself once Google\'s rest is over, keeping what it found. Watching and Credit search checks compare pictures faster.', '4.112.0', '2026-12-02'],
  ['Pages that answer "not found" are no longer kept as copies', 'When PageProof reads a website\'s page to check a match and the page answers "not found" (404) or "gone" (410), the match is now thrown out instead of being kept as a Maybe.', '4.111.0', '2026-12-02'],
  ['Copies whose page is gone or never showed the photo are weeded out', 'When a search site gives a picture that lives on another website (like a news site\'s own picture next to a copycat page), PageProof now reads the copycat page once and keeps the copy only if the photo is really on it. "Page not found" pages are thrown out. Copies already in New are checked once the same way: a gone page gets a grey Page gone tag and is hidden with the spam blogs, and a page that never showed the photo moves to Removed (Stolen copies are never touched). Four more free bad-site lists tag adult, dangerous (scam, phishing, malware) and gambling or dating sites.', '4.111.0', '2026-12-02'],
  ['Breaking News uses Google only, and keeps your answers when searched again', 'Breaking News no longer reads each news site\'s whole list of the day (hundreds of articles after Google was done): Google\'s results are enough. Search again now keeps your answers, file names, Saved and Entered marks. Saved pictures with see-through parts get a white background, the portal fill box attaches real JPEG files, and a Google results page that never answers can no longer hold up a search.', '4.110.2', '2026-12-02'],
  ['Evidence reports save just the PDF', 'Making an evidence report now saves only the report PDF (the printout of the match). The small "_timestamps.zip" that was saved next to it is no longer made. Capture evidence packs are unchanged.', '4.110.1', '2026-12-02'],
  ['Search site changes spotted early', 'PageProof now notices when Google, Yandex or Bing change their pages. A results page full of pictures that PageProof reads nothing from counts as "changed its page", never "found nothing": after 2 photos in a row that site rests and you get a notice, and a copy of the page is saved in Documents › PageProof › problems so Claude can fix it quickly. Once a day, before the first photo, a famous test photo (the Earth from space, on thousands of pages) goes to each search site; a site that finds nothing for it is reported straight away. Settings › Health shows the daily check.', '4.110.0', '2026-12-02'],
  ['Pinterest and Substack are gone', 'Pinterest and Substack are not worth pursuing, so PageProof no longer looks at them at all. They are off the Social media tab and the account finder, their links are dropped from every search, and copies found on them before are cleared out of Copies found (ones you already marked Stolen stay).', '4.109.6', '2026-12-02'],
  ['Site bar sits above its copies', 'When several copies come from one site or account, the bar with Fold, All stolen, All licensed and Remove all now sits at the top of the group, above the copies, instead of under them.', '4.109.5', '2026-12-02'],
  ['Google Lens results read again', 'Google started hiding every result behind a coded link, so PageProof read nothing off Google pages full of results and rested Google Lens as "found nothing". PageProof now reads each result\'s page, title and full-size picture from Google\'s own page details, and works out any coded link by asking Google where it goes (the website itself is not opened). Credit search and Breaking News read Google\'s coded links too.', '4.109.4', '2026-12-02'],
  ['Reinstalling keeps your ticked client folders', 'After a reinstall, picking the same top photos folder again now keeps the client folders brought back from your backup, instead of starting the ticks over.', '4.109.3', '2026-12-02'],
  ['Google Lens tabs opened the way Google expects', 'PageProof now moves between Google\'s Exact matches and Visual matches using Google\'s own tab links, like you do by hand. When Google still gives no links, Copy details for support (Settings › Is everything working) lists what those pages looked like (counts only), so the cause can be found.', '4.109.2', '2026-12-02'],
  ['Google Drive download link goes straight to the installer', 'The "Install Google Drive for desktop" step in first-time setup (and the moving-computers and help steps) now links to Google\'s Drive for desktop download page, which has the download button and doesn\'t ask you to sign in to Google first.', '4.109.1', '2026-12-02'],
  ['Breaking News helper', 'New page Copies found › Breaking News. Each morning it searches yesterday for every Breaking News client (Google with the date set to that day, plus each news site\'s own list of the day), finds the photos with their credit, saves them with the firm\'s file names, and gets the portal rows ready. Fill the portal for me types each row into the portal\'s Add URLs form; you check it and press ADD URL yourself.', '4.109.0', '2026-12-02'],
  ['Pauses and cool-downs in the stats', 'Settings › How PageProof is doing now lists every time a search site had to rest: robot checks, "too many requests", a site that stopped giving results, the speed ladder slowing down, a site\'s daily limit and Keep searching breaks. Each one shows when it happened, how long it rested, how many searches ran before it and which speed you had picked. Save stats for Claude includes them too, so the pace can be tuned from your stats.', '4.108.0', '2026-12-02'],
  ['Skip the photo being searched', 'Keep searching › Now has a Skip for now button under the photo being searched. It stops that photo\'s search and goes straight to the next one. The photo is not stopped for good: it stays in the line and is searched again about an hour later.', '4.107.0', '2026-12-02'],
  ['Google\'s blank pages are no longer "nothing found"', 'When Google limits your internet connection it can send empty results pages instead of asking "are you a robot". PageProof now spots those, rests Google Lens for an hour and says why, instead of saying Lens "found nothing" and "may have changed its page". Your photos are not marked as having no copies.', '4.106.2', '2026-12-02'],
  ['Keep in touch is in the daily backup', 'The daily Google Drive backup now includes Keep in touch (watched clients, check-ins, contact details and its settings), so moving to a new computer or restoring a backup brings it all back.', '4.106.1', '2026-12-02'],
  ['Monthly check-in with clients you haven\'t spoken to', 'The monthly Keep in touch check-in now also lists watched clients who are still sending work but nobody on the team has spoken with for over 30 days (the last Reached out, or since watching began). Change the days or switch it off in Settings › General › Keep in touch.', '4.106.0', '2026-12-02'],
  ['Menu headings stand out', 'The small headings in the Copies found menu (Answer, Find more, Look up) are now bold and bright, with a thin line and a little space above each group, so the groups are easy to tell apart.', '4.105.1', '2026-12-02'],
  ['Every page a little easier', 'Home shows one line per client with how many photos are searched once. The Copies found menu has small headings (Answer, Find more, Look up). All copies has a Roomy / Compact switch beside Columns. One at a time has a zoom lens that shows both pictures at the same spot (scroll to zoom more, hold Z to keep it). Keep searching shows a big Turn on button when it is off. "How it works" cards fold to one line after your first visit. Health lists every problem with its own button, and the Settings menu shows a number instead of a dot. A client\'s photo page says shared tags once on the folder line. New search, All searches and the tools sit in the same frame as every other page.', '4.105.0', '2026-12-02'],
  ['Keep in touch with quiet clients', 'Switch on Keep in touch for the clients you want to hear from. When a watched client\'s newest published photo (the date at the start of the file name) is over a month old, Home says they\'ve gone quiet, with a list to work through: Reached out (saved with your name for the team), Snooze, their contact details and a ready message to copy. Once a month Home turns it into a check-in, and each client page shows photos published per month and their usual rhythm. More file name dates are read now too, like 11302026 and 20261130.', '4.104.0', '2026-12-02'],
  ['Every copy shows, nothing folds by itself', 'Copies no longer hide by themselves. Several copies from one site or account, and "2 of your photos on this page" or "Same story" groups, now show every copy, with a bar or button to fold them or answer them all at once. Weak Maybes, spam blogs and reposts still wait folded as before.', '4.103.2', '2026-12-01'],
  ['Video play / pause works first time', 'PageProof\'s play / pause button on Instagram and Facebook Reels now presses the site\'s player only once and waits for the video to really start or stop, and when PageProof held a video back itself (videos wait for you, stop at the end) it simply plays it. Before, the first click sometimes seemed to do nothing, or two presses cancelled each other out.', '4.103.1', '2026-12-01'],
  ['A new Client folders page', 'Changing which client folders are searched now has its own calm page (Clients › Client folders, from the ⋯ menu on Clients and photos). Folders sit on the left, the open folder in the middle, and Your clients on the right with the folder check on each line. Every folder says in plain words what gets searched, open a client to switch folders on or off and click years to leave them out, find any client by name or ID, and a ticked folder that was renamed or moved says "Can\'t find this folder" with Find it. Nothing changes until you press Save changes (Undo changes puts it all back), and Change top folder first shows the 3 clicks to make in the Windows folder window.', '4.103.0', '2026-12-01'],
  ['Video controls in a side panel next to the video', 'On Instagram and Facebook, PageProof\'s video controls now sit in a small panel in the empty space to the LEFT of the video instead of on top of it, so they never cover the site\'s own buttons, captions or the picture. If the window is too narrow for that, the panel sits just inside the video\'s left edge.', '4.102.0', '2026-12-01'],
  ['First-time setup installs Google Drive before picking Drive folders', 'First-time setup now asks you to install Google Drive for desktop right after Documents (step 3), before Back up and share and Pick your clients, which pick folders in Google Drive. A new "Check that Drive is installed" button makes sure Google Drive is really there and says "Install Google Drive first" if it isn\'t. Only capturing pages? Press Skip Google Drive for now.', '4.101.5', '2026-12-01'],
  ['Their page stays live', 'Their page in a copy\'s panel now stays a live page you can keep scrolling. It no longer turns into a still picture after a few seconds. The small picture is still kept as a record (Saved picture), and a site that won\'t show inside PageProof says so with Open in a new tab.', '4.101.4', '2026-12-01'],
  ['The picture slider keeps hold and moves smoothly', 'The slider that fades between your client\'s photo and the copy (Slide in the copy panel, Swipe in One at a time) no longer lets go of the mouse while PageProof updates in the background. Press anywhere on the picture and drag, even past its edge. The Compare page\'s sliders and dragging the copy are smoother too.', '4.101.3', '2026-12-01'],
  ['Teammates can pick the PageProof Team folder', 'Picking the PageProof Team folder no longer says "That folder is part of your photos folder" when your photos folder is the whole Google Drive or the team folder is a shortcut. Team lists now shows which folder it uses, with a Change folder button, and the team folder can also be a shared drive of its own called PageProof Team (no shortcuts needed).', '4.101.2', '2026-12-01'],
  ['"Drive needs one click" goes away once Drive works', 'After an update the pop-up could keep saying "Drive needs one click" (and Health\'s Keep searching line could keep asking for Allow) while Google Drive was already connected and searching ran fine. Now, as soon as any PageProof page reads Google Drive, the note clears everywhere. If Drive really needs a click, the warning still shows.', '4.101.1', '2026-12-01'],
  ['Quick PDF button in the pop-up', 'The blue Capture this page card now has a small Quick PDF button on its right. It captures the whole page the same way (banner, scroll boxes) but only saves a plain PDF in Downloads › PageProof › Quick PDFs: no evidence pack, fingerprints, timestamps or capture log. Use it for quick captures of details.', '4.101.0', '2026-12-01'],
  ['Video bar play and pause work on Instagram and Facebook', 'The play / pause button on PageProof\'s video bar now presses Instagram\'s or Facebook\'s own player the way a mouse does, so it really plays and pauses (before, it did nothing on Instagram and pause did nothing on Facebook). If the site tries to undo your play or pause straight away, PageProof puts it back.', '4.100.1', '2026-12-01'],
  ['Export all lists and Stolen copies as spreadsheets', 'Settings › Site lists has a new Export all lists button: one spreadsheet with every Hidden, Approved (every client and one client), Stolen, Licensed and Stolen before site or account, with a List column to sort by. All copies › Download now also offers Stolen copies, with claim details (sent to legal, case number, evidence report). Download list on the Approved for one client and Rejected links tabs now gives that tab\'s own list (it gave the Hidden list).', '4.100.0', '2026-12-01'],
  ['Damages only says what PageProof is sure of', 'When no registration number or date is found, the Damages tag now says Unknown (hover to see what is missing) instead of Actual only, and the claim line says "Damages unknown". Registration dates are read from folder names like "... 1-1234567890 - reg 11.3.20" and checked against the 3-month rule and their post\'s date. Photos still inside their 3 months say "Not registered yet, still time" instead of a Register by date. Press Look for new photos once so every folder\'s numbers are read again.', '4.99.5', '2026-12-01'],
  ['Video controls: one play button, the site\'s own sound (Instagram and Facebook)', 'On Instagram Reels the video controls no longer add a second play button in the middle, and Play / Space now go through Instagram\'s own player, so Instagram\'s play button and PageProof\'s always agree. PageProof\'s bar now sits along the top of the video, so Instagram\'s own mute button at the bottom is never hidden, and PageProof no longer changes the sound (its sound button, volume slider and the M key are gone), so Instagram\'s mute button is always right. On Facebook Reels the same goes for Facebook\'s own player, and the bar sits along the bottom there instead, because Facebook\'s mute button is at the top left.', '4.99.4', '2026-12-01'],
  ['Copies found reads its list about a third faster', 'From the fifth speed check. Each time Copies found read its list (on opening, and after Keep searching found something), it worked out again for every copy which media group its site belongs to, and read every copy\'s address apart three times. Those answers are now kept, so the read takes about 0.8 seconds instead of 1.2 on a library with 20,000 copies.', '4.99.3', '2026-12-01'],
  ['Searching a photo no longer re-reads your whole library each time', 'From the fourth speed check. Each photo search checked its results against every photo in your library ("Found while searching another photo"), and to do that it read every photo again, about 2 seconds of work per photo searched on a library of 100,000 photos. That list is now kept and shared by every search, so it takes about 0.06 seconds. Keep searching with a goal no longer re-counts every photo after each search (once every 10 minutes is enough), and stopping a search no longer reads every saved item, like the whole capture log.', '4.99.2', '2026-12-01'],
  ['Home, Copies found, Site owners and All evidence open faster on big libraries', 'From the third speed check (timed with 100,000 photos and 20,000 copies). Home\'s first look after a change takes under half a second instead of about 2 seconds (the photos it needs are read in one go). Copies found no longer pastes every picture\'s full text into the page on each redraw (5 MB down to under 1 MB), and the hidden-site check for each copy is remembered. Site owners opens about 8 times faster, and All evidence about a third faster.', '4.99.1', '2026-12-01'],
  ['Claim strength on every row', 'Every copy in Copies found now shows 1 to 5 dots and the reasons in words: registered in time, US site, popular site, credit removed, sells it, company checked (and what is missing). The sort "Best to act on" is now "Best claims first" and uses it.', '4.99.0', '2026-12-01'],
  ['Maybe pile as a picture grid', 'One at a time has a new tab, Maybe pile: 18 Maybes on one screen, your photo and theirs side by side. Click the ones that really are your client\'s photo (or press 1 to 9), then one button removes the rest. The ones you picked become "Same photo" and stay in New for Stolen or Licensed. Undo works.', '4.99.0', '2026-12-01'],
  ['The picture\'s own page in the pack, and timestamped reports', 'A capture started from a copy in Copies found now also opens the picture\'s own address and saves image-url.pdf (the address, the server\'s answer and the picture) and the picture file in the same pack, fingerprinted and timestamped with the rest (for the portal\'s "Image URL Screenshot"). Evidence reports now get trusted timestamps too: after the report PDF, a small "..._timestamps.zip" is saved next to it with the report, its fingerprints and the timestamps. All evidence › Evidence reports shows how many timestamps each report has.', '4.99.0', '2026-12-01'],
  ['Training round', 'A practice round for new team members: 20 made-up copies to answer, then a list of where the answers differ from the trainer\'s and why. Nothing real changes. Turn it on in Settings › Backups and team (it is off until you do); it then shows in Tools. The words "team lead" are now "trainer" everywhere in PageProof.', '4.99.0', '2026-12-01'],
  ['Credit search full check', 'When a page prints your client\'s credit but its pictures don\'t match on the quick look (a tight crop, a resized picture), the page\'s pictures now get the full photo check against that client\'s photos from the 2 weeks before the article was published. A match is added to Copies found like any credit search find, marked "full photo check".', '4.98.0', '2026-12-01'],
  ['A Maybe says why', 'Every Maybe in Copies found now says in one line why PageProof isn\'t sure: their copy is cropped tight, maybe the next frame, a small picture, only a few matching details, only the search site\'s preview could be checked, or it was matched by its small fingerprint only.', '4.98.0', '2026-12-01'],
  ['Where each client sells', 'Each client\'s page (Clients and photos › a client) has a new card, "Where this client sells": the picture agencies and sites that sell or show that client\'s photos with permission. Adding a site marks the copies already there Licensed (Undo works), later copies there are Licensed by themselves, and searches no longer download pictures from those sites for that client (saves time and failed downloads).', '4.98.0', '2026-12-01'],
  ['Whole library check', 'Every search now also spots copies of your OTHER photos. Each photo gets a small fingerprint from the preview the camera stores inside it (only the first 64 KB is read from Drive, never the whole photo), a few at a time while Keep searching runs, slower while you use the PC, and it waits when Drive is slow. A picture a search finds that matches a different photo is added to that photo as a Maybe, tagged "Found while searching another photo". Fingerprints are also sharper now (each square is averaged), so the small preview and the full photo agree. Turn it off in Keep searching › Settings. Progress shows there and under Extra searches.', '4.98.0', '2026-12-01'],
  ['Copies found redraws faster, and finished searches free their memory', 'From the second speed check. Copies found redraws faster with thousands of copies (dates, site names and the spam blog check are no longer worked out again for every row on every redraw). A finished search page left open now lets go of its photo checkers a minute after the last check, so it stops holding memory (and the graphics card\'s) until you close it.', '4.97.1', '2026-12-01'],
  ['Every shoot gets a first look', 'Photos never searched before now go shoot by shoot: 2 photos of every shoot (one folder, one day) are searched before the rest of any shoot. When a first search finds the same photo, the rest of that shoot goes next. Keep searching › Progress shows how many shoots have been looked at.', '4.97.0', '2026-12-01'],
  ['Pause for a while', 'Pause now asks how long: 15 minutes, 1 hour, until tomorrow morning, or until you press Resume. A yellow bar on Keep searching says when it starts again by itself, with Add 1 hour and Resume now. The pop-up asks the same.', '4.97.0', '2026-12-01'],
  ['Google Drive can\'t freeze PageProof any more, and a faster pop-up', 'From the big bug and speed check. When Google Drive stops answering (Drive for desktop stuck, or the computer just woke up), Keep searching no longer freezes on "Reading every folder" or on one photo until the tab is closed: each Drive question now has a time limit, the folder or photo is tried again later, and the rest carries on. Preview pictures keep loading too. The toolbar pop-up opens straight away instead of after about a second, and its "To capture" number now matches Home. The Weekly summary now counts an evidence report made on a Sunday evening in its own week (it went into the next week), and searches that finish at the same moment in two tabs both count in "searched today" and the week (one was sometimes lost).', '4.96.15', '2026-12-01'],
  ['Stolen before filter shows every Stolen before copy', 'The Stolen before quick filter now shows every copy with a Stolen before tag: pages on your stolen before list and copies on sites you already marked Stolen (or that are on your list). Its number counts only the tab you are on, so it matches what shows. The site tag now says "Site stolen before" so you can tell it from an exact page on your list.', '4.96.14', '2026-11-30'],
  ['Sites and owners start open too', 'Grouped by site or by owner on the Websites tab, every site now starts open, big ones too. Click a site\'s heading to fold it. Weak Maybes still waits folded at the bottom.', '4.96.13', '2026-11-30'],
  ['Fixes from the full bug check', 'Approving an account for one client (Approve per account) is no longer forgotten the next time PageProof reads your photo folders, so that account\'s posts stop coming back as new copies. Home now tells you when Google Drive can\'t open a folder inside a client, and why (a name ending in a dot or space, or a folder address too long for Windows), so you can rename it and its photos get searched. The check-up after an update no longer says Google Drive is broken when the photo it tried was just moved. Page crashes are now written down with where they happened, so they can be found and fixed.', '4.96.12', '2026-11-30'],
  ['Accounts start open on Social media', 'Grouped by account, every account on the Social media tab now starts open, big ones too. Click an account\'s heading to fold it.', '4.96.11', '2026-11-30'],
  ['"Today\'s 50" is now called Daily batch, and every search is saved before its page closes', 'Today\'s 50 is renamed Daily batch everywhere (All searches, Keep searching, Home, Settings, help), so the name fits any size you pick. A search page used to close a moment before its last photo was fully saved, so stats missed most photos, the daily batch\'s photos were not counted at all, and a searched photo could be picked again. Pages now wait until every photo is saved. A page crash in the stats now says which file and line.', '4.96.10', '2026-11-30'],
  ['A big search says when Pause is holding it', 'When Keep searching is paused, big searches (New search, Daily batch, photos you picked) wait too. New search, the search\'s own page and All searches now say so in a yellow bar, with a Resume button right there, instead of just showing every photo as Waiting.', '4.96.9', '2026-11-30'],
  ['Percent fits inside the progress rings', 'The percent in Today\'s progress ring on Keep searching sat half outside the ring. It now sits in the middle and shrinks to fit, from 0% to 100%, on every progress ring. Greyed-out main buttons (like Check now while a check is running) are now plain grey with readable words.', '4.96.8', '2026-11-30'],
  ['Year folders straight inside a client folder are one client', 'Some clients keep their years (2023, 2024, 2025…) straight inside their own folder, with no Registered images folder. Ticking those year folders used to list each year as its own client called "2025", "2026". Now every ticked year of one client folder is ONE client, named by that folder (or its client_info.txt). Clients already saved as a year are joined into it by themselves: on/off, priority, approved sites, photos, search history and copies all move over. A whole client folder with no Registered images folder no longer searches its Case Evidence folder. Nothing in Google Drive is changed.', '4.96.7', '2026-11-30'],
  ['Today\'s batch: "Which photos" explained', 'Settings › Today\'s batch › Which photos now says what each choice does. "Next in line" is renamed "Usual order" (the photos Keep searching would do next, with a share of never-searched ones). "Never searched first" spends the batch on photos never searched yet. ⚑ High priority photos always go first.', '4.96.6', '2026-11-30'],
  ['Not finished always shows the real next step', 'A claim in Copies found › Not finished now always names the step it is really on, even when you did steps without pressing Finish later or had a finished step open. A saved capture of the post itself (when the link was the account page) now ticks Capture and takes the copy off the waiting-for-a-capture list.', '4.96.5', '2026-11-30'],
  ['The sweep of Stolen sites is gone', 'The background sweep that read a Stolen site\'s own list of pictures is removed. In 30 days it checked 2,786 pictures and found no copies, so it was only extra work for your computer. Credit search, Watching and the Stolen before tags stay as they were.', '4.96.4', '2026-11-30'],
  ['Answers show at once', 'Stolen, Licensed, Remove, Check later and Stop searching this photo now change the match the moment you click. Saving happens behind, Undo is ready straight away, and if a save ever fails the match goes back and a note says so. In One at a time, Stop searching this photo moves on to the next match.', '4.96.3', '2026-11-30'],
  ['New home for downloads', 'PageProof downloads now come from the PageProof downloads page. Get the new Update-PageProof.cmd once from there; the old one stops working when the code page goes private.', '4.96.2', '2026-11-30'],
  ['Help pages open inside PageProof', 'The Tutorial, Checking a pack and How this works now open as pages inside PageProof instead of a website. They work offline and always match the version you have.', '4.96.2', '2026-11-30'],
  ['Icons sit in the middle of their squares', 'The coloured icon squares on Keep searching, Credit search, Clients, Registrations, Weekly summary and Progress had their icon stuck at the top. Every icon is now centered, level with its text, with a clear gap. Today\'s card buttons also wrap in a narrow window instead of spilling out.', '4.96.1', '2026-11-30'],
  ['Video controls on Instagram and Facebook Reels', 'Hold your mouse over an Instagram video (or a Facebook Reel) and PageProof\'s own bar shows: play / pause, a seek bar you can drag, one frame back / on, the exact time, speed from 0.25× to 2× and sound. The camera button saves the frame as a JPG in Downloads › PageProof › Video frames (with "Search this frame"), the clock button copies "0:14 into <link>". Videos now wait for you instead of playing by themselves, and stop at the end instead of looping. Keys while the mouse is over a video: Space, ← →, comma and full stop, M, 0 to 9 and ?. Switch any of it off in Settings › General › Videos. The bar is never in a capture or the HTML backup.', '4.96.0', '2026-11-30'],
  ['Capture them one by one, case binder, 3-year time limit, and 7 fixes', 'All evidence has Capture them one by one: tick the waiting pages, add case numbers, press Start, and PageProof captures and saves each pack, stopping to ask when a page looks wrong. Each case number heading has Case binder (PDF), an exhibit list for the lawyer. Stolen copies near the 3-year time limit get a red tag and a Home warning. Also fixed: client heading counts, quick filter numbers with a search, reports past 2,000, Clients page at 1366 wide, keyboard folds, the pop-up Off sentence and cut-off Found dates.', '4.95.0', '2026-11-30'],
  ['Each PC picks its own speed level', 'A speed level picked by hand in Settings › Searching now stays with the computer it was picked on. Settings brought in from another computer\'s backup keep "Let PageProof decide", so every team PC still sizes itself.', '4.94.2', '2026-11-30'],
  ['Drive stops asking to be allowed again and again', 'Allow in the toolbar menu now opens the Reconnect page in a normal tab, where the browser can show its question properly. That page shows the browser\'s box with "Allow on every visit" marked (the one choice that stops the asking after updates and restarts), says why it asked (an update, a restart, or every PageProof tab closed), how often it asked this week, and when the browser remembered it by itself. When Google Drive just isn\'t answering yet, Try again comes first (it also tries by itself every 20 seconds) and picking the folder again is only the second choice.', '4.94.1', '2026-11-30'],
  ['Hidden post dates on Facebook and LinkedIn', 'PageProof now shows when a post really went up, even when Facebook (Reels) or LinkedIn hides it. LinkedIn, X and TikTok dates come out of the post number in the link. Facebook dates are read from the post in a quiet tab where you are signed in, and from the reel\'s video page as a backup. The date shows on the capture banner, in the evidence pack, in a new Posted column, in the damages check and the portal card\'s Date of Infringement. Tools has a Post date finder. Two dates that disagree are never used until you pick one.', '4.94.0', '2026-11-30'],
  ['Websites no longer block your browser after searches', 'PageProof now reads every website calmly (one page every 3 seconds per website, at most 2 pictures at once, each page read only once per search). When a website shows a robot check, to PageProof or in your own tab, PageProof leaves that whole website alone for 6 hours (longer if it happens again). This stops news sites like detroitnews.com showing "Access Restricted" in your own browser.', '4.93.6', '2026-11-30'],
  ['Searches use less memory on smaller PCs', 'A big search no longer keeps every one of your photos open while it runs: only the last few are kept (3 on most PCs, 8 on a Strong one), so a 100-photo search uses up to about 100 MB less. While little memory is free, photo checks also stay off built-in graphics, which borrow the computer\'s own memory.', '4.93.5', '2026-11-30'],
  ['Keep searching keeps going on 8 GB laptops', 'On a computer with little memory, Keep searching no longer stands still when under 10% of the memory is free. It carries on with one photo check and one search tab, and only waits when under 5% is free. With very little memory free it also keeps to the Steady pace. Intel Arc B370 and B390 graphics, built into newer Intel laptop chips, are no longer mistaken for a separate graphics card.', '4.93.4', '2026-11-30'],
  ['Smarter speed level for 4-core laptops', 'A laptop with a 4-core processor and 12 GB of memory is now a Normal computer instead of Strong, so it opens fewer search tabs at once. When little memory is free, every computer opens fewer search tabs and photo checks until memory frees up. How PageProof is doing now tells Windows laptops with two graphics chips how to let the browser use the stronger one.', '4.93.3', '2026-11-30'],
  ['How PageProof is doing counts every searched photo', 'The stats file was missing most searched photos: a search page closed before its last numbers were saved. They are now saved before it closes. Time spent working gently is now added up as it goes, the graphics card\'s kind (separate or built in) is found as soon as a search starts, and the stutter meter notices smaller hiccups (60 ms instead of 120 ms).', '4.93.2', '2026-11-30'],
  ['No more "inline event handler" errors', 'When PageProof reads a website\'s page to look for your photo, some pages hid click and load code without a space in front of it, and Chrome listed that as an error on the extensions page. Nothing ever ran, but now that code is renamed before the page is read, so the errors are gone.', '4.93.1', '2026-11-30'],
  ['Your PC stays smooth while searches run', 'Searches now work gently while you use the mouse or keyboard and go back to full speed a minute after you step away. How gently depends on the computer: a strong PC keeps 2 photo checks going, a smaller one does 1 at a time with short rests, and built-in graphics are never used while you work. Every computer still does every search, just at its own pace. Search sites now open a few seconds apart, PageProof\'s own search tabs skip videos, fonts and ads, and Settings › Searching has a new "While I\'m using my PC" choice (Gentle, Full speed or Pause Keep searching) plus a "Lighter search pages" switch. How PageProof is doing now counts any stutter and what was running at the time.', '4.93.0', '2026-11-30'],
  ['Keep searching and All copies open faster', 'Keep searching and All copies no longer stall for a few seconds when you open them. They show straight away with the last numbers and copies, and fresh ones appear a moment later. A page that still needs a moment says "Opening …" with a spinner, so it never looks frozen.', '4.92.2', '2026-11-30'],
  ['No more red dot on the toolbar icon', 'The PageProof icon in the toolbar no longer shows a red dot for new copies, because there are nearly always new copies and the dot never went away. Hover the icon to see how many are waiting. The red "!" still shows when Google Drive needs its one click.', '4.92.1', '2026-11-30'],
  ['Check-up fixes after the calm look', 'Stolen copies always show, even from countries you don\'t show (with a grey country tag). Home counts the same new copies as Copies found. Evidence › Overview says Stolen copies are not captured by themselves and shows your real capture shortcut. New search, All searches and the tools have the usual page title. Short "How it\'s used" words, the Damages column hides when empty, the browser tab names the page, and Home tells you which photos with copies must be registered in the next 14 days.', '4.92.0', '2026-11-29'],
  ['"Worth a look" only when it\'s worth it', 'The yellow "Worth a look" tag showed on too many sites. A hidden owner no longer counts on its own (most sites hide it now, big newspapers too), names like news18.com or a radio station\'s number are fine, and sites in the top 100,000 most visited are never yellow. The tag now says why, for example "Worth a look: .info ending".', '4.91.1', '2026-11-26'],
  ['Capture page: blue Save, one row, Real size', 'On the capture page, Save evidence pack is blue, and Copy, Mark up, PDF and HTML sit in one row under "Or just one part". When no timestamp service answers, an amber bar says so in plain words, with what each service said folded underneath. Above the preview, Fit the window / Real size switches how big the capture shows, with its size in pixels. What gets saved is exactly the same.', '4.91.0', '2026-11-26'],
  ['Not finished shows the step, and Continue', 'In Copies found, a claim that isn\'t finished shows which step it is on (for example "3 of 5 · Capture their page") and a Continue button that opens it right there. Change answer moved into the ··· menu. The "Check this site for more photos?" questions now fold into one line, "3 sites could be swept", with Look at them to open them.', '4.90.0', '2026-11-26'],
  ['Finish this claim in the new look', 'The claim steps now look like Settings: a card at the top says which step you are on (Step 1 of 5) with one bar, each step is a row that folds open, and Part 2 stays locked until Part 1 is done. In the legal portal form, each line\'s Copy button turns into Copied and the top counts how many lines you have copied.', '4.89.0', '2026-11-26'],
  ['The calm look, step 20: page names match everywhere', 'Hints, the tour and the tutorial now use the new Settings names: General, Searching, Site lists, Backups and team, Health and Help and about. The tour has a stop for Tools.', '4.88.1', '2026-11-26'],
  ['Stats in the calm look, with new charts', 'Settings › Health › Stats has new charts. On top: slim bars for anything that looks off, and four tiles with a trend and a two-week line. Jump to takes you to one of five groups: What it found, Search sites, The checker, This computer, Extra searches and helpers. From search to copy is four steps in a line with a column for each day. Each search site has its own card. Speed is drawn as bars on one scale. The checker test and Photos covered are rings. Keep searching is a week grid with a square for each hour. Tables became rows with a coloured dot. Every card has a "What is this?" line. Saving a weekly stats file is now a switch at the bottom, and Save stats for Claude stays on top.', '4.88.0', '2026-11-26'],
  ['Settings in the calm look: Health', 'Settings › Health is now one calm page with three tabs. Right now shows a bar on top that says what needs you first, then every light as a row with a green, amber, red or grey dot, grouped as Your computer, Searching, Search sites and Sign-ins. Where the time goes is folded away under Searching. Stats is the middle tab. Space used shows how much room PageProof takes, what it is, and Free up space with tick boxes. Copies you marked Stolen are never deleted there.', '4.87.0', '2026-11-26'],
  ['Settings in the calm look: Site lists and Help and about', 'Settings › Site lists has the calm look: the popularity list and the known bad site lists on top, six tabs in one line, one line of buttons (Hide a site, Add from a file, Download list, Take out a file\'s sites), and a calm list that says who added each site (you, a teammate, or a file). Settings › Help and about shows the version, the five newest changes with a row to see them all, five learn tiles and the keyboard keys. Hiding, approving, files and undo work as before.', '4.86.0', '2026-11-26'],
  ['Settings in the calm look: six tidy pages and Find a setting', 'Settings has six pages in the menu now: General, Searching, Site lists, Backups and team, Health, and Help and about. Every setting is one row with its switch or button on the right, and longer notes fold away. A Find a setting box at the top jumps straight to any setting. In your browser moved into General, Your computer into Searching, and Backups, Team lists, your folders and Moving to a new computer share one page. A small dot in the menu shows when Health or Backups need a look.', '4.85.0', '2026-11-26'],
  ['The calm look, step 17: Convert files and Open odd files', 'Tools › Convert files has the new look, and Open odd files is now its second tab. Add more files and Start over sit on the line with the two tabs. The column on the right is numbered steps: 1 What do you want to do, 2 the choices for that job, 3 How to save them, then the big button. With nothing open you get one box to drop files in and a short list of what the tab can do. Open odd files lists the kinds of file it opens. Converting, joining, splitting and opening work as before, and your files are never changed.', '4.84.0', '2026-11-26'],
  ['The calm look, step 17: Compare two photos and Mark up a copy', 'Tools › Compare two photos and Mark up a copy have the new look. Compare: the original and the copy sit on one line next to Line them up automatically, with a round button to swap them. The picture is on the left with the view bar (fade slider, Overlay, Difference, Colour check, Side by side, Show changes) floating at its bottom. On the right is the result, then three folds: Move the copy, Size and shape, Compare a spot. Mark up: one toolbar runs across the top of the picture with the tools, colours, sizes, Undo, Redo, Delete and Clear all, and it stays in view while you scroll a long capture. What both tools do, and the files they save, have not changed.', '4.83.0', '2026-11-26'],
  ['The calm look, step 17: Inspect a photo', 'Tools › Inspect a photo has the new look. The file sits on one line with its buttons, the picture is on the left, and on the right is What the file says with five yes or no chips (creator, copyright notice, camera and date, place, Content Credentials) and one row per fact, with Not saved where the file has nothing. Save evidence pack now opens Case details first so the case number isn\'t forgotten, press it again to save. Copy the details is new and copies every row with the whole fingerprint. Save as PDF, Copy the picture and Download the original file moved under More. What Inspect reads and what goes into the pack have not changed.', '4.82.0', '2026-11-26'],
  ['The calm look, step 17: All tools and Verify a pack', 'Tools › All tools now shows only the six real tools (Inspect a photo, Compare two photos, Mark up a copy, Convert files, Open odd files, Verify a pack), each saying what it takes. The ten cards that only jumped to other tabs are gone, they are in their own menus. On top is one box: drop any file there (or press Choose a file) and PageProof opens the right tool, a photo opens Inspect, two photos open Compare, an evidence pack (.zip) opens Verify, a capture PDF opens Mark up, and anything else opens Convert. Opened lately lists the files you opened in a tool, with the tool and the time, and Open again. That list is kept only on this computer and is not part of the backup. Verify a pack moved into the Tools menu and has the new look: one big answer (green Nothing has changed since it was made, yellow when there are no timestamps, red when something was changed), four tiles (files that match, timestamps signed, when it was captured, same zip as in your capture log), the capture details as rows, the trusted timestamps as rows, and the file names in a fold that opens by itself when a file does not match. The checking itself has not changed, and the checker placed inside every evidence pack keeps its plain look.', '4.81.0', '2026-11-26'],
  ['The calm look, step 16: Weekly summary', 'Evidence › Weekly summary has the new look and now uses the whole window. On top is a week picker: the arrows step one week back or forward, and a click on the week opens a list of the last weeks with how many copies each found. Six tiles in one row show photos searched, new copies found, marked stolen, licensed, removed and evidence reports, each with an up or down arrow against the week before (while a week is still running it says "vs all of last week"). A new chart shows the copies found in each of the last 8 weeks, stolen in red, and a click on a bar opens that week. By client is now a table you can sort by clicking a column heading; it shows the top 14 with Show all, and a click on a client opens its copies in Copies found. Under it one line names the clients that were not searched that week. On the right are Every photo searched once and the week\'s evidence reports, each with its case number or a yellow No case number. Save as PDF now makes the same summary on paper: the six tiles, the 8 week chart, every client (on more pages when needed), first searches and the evidence reports, with who made it and page numbers.', '4.80.0', '2026-11-26'],
  ['The calm look, step 15: Evidence › Overview', 'Evidence › Capture a page is now Evidence › Overview. It no longer is a tool, it shows what you have captured: captures this month, evidence packs saved, how many are fully timestamped and how many still wait for a pack, a chart of captures per week for the last 12 weeks, a Needs you list (packs not saved, packs with fewer timestamps, no case number), your newest captures as picture cards, where your captures come from (Stolen copies, the PageProof icon, the keyboard shortcut, right-click), the sites and cases you capture most, how captures went (average time, page length, scroll boxes, pop-ups closed) and how often each trusted time service answered. Capturing itself has not changed: a copy you mark Stolen is still captured by itself, and for any other page you click the PageProof icon › Capture or press the shortcut. The How to capture button on top, and the blue Capture a page button in the top bar, open the three steps and your last tab with Capture this page. From this version on each capture also notes where it was started and how it went, in PageProof\'s own list only. The capture, the banner and the evidence pack are exactly the same as before.', '4.79.0', '2026-11-26'],
  ['The calm look, step 14: All evidence', 'Evidence › All evidence has the new look. Two tabs on top: Captures and Evidence reports. Captures show as bigger picture cards grouped by week and month (or as a list), each with a badge on the picture: green Pack saved, or yellow Pack not saved, No case number or No timestamps. Quick filters next to the find box show only the ones that still need something. Click a capture to open a panel on the right with its case number, who captured it, the pack\'s fingerprint and trusted time stamps, the Stolen copy it belongs to, and buttons to open the capture, check the pack or save it again. Sort has a new choice, Group: Case number, which puts every capture and report of one case together. Evidence reports show the photo pair and a Match ID you can copy with one click. Needs a capture is no longer its own page, because marking a copy Stolen captures it straight away. Copies that are still waiting show in a bar on top of All evidence, behind the Waiting for a capture filter, on Copies found › Not finished and on Home, each saying how long the oldest has waited. Verify a pack now lives only under Tools, and the Evidence menu item no longer carries a number.', '4.78.0', '2026-11-26'],
  ['The calm look, step 13: Skipped photos, and TIFF and HEIC photos are searched', 'PageProof now reads TIFF and HEIC photos itself, so they are searched like any other photo. It only reads them: no copy is saved and nothing in Google Drive is changed. Ones skipped before go back to the line by themselves, once. A TIFF or HEIC that is too big or an unusual kind is simply left out. Skipped photos has the new look: four cards on top say why photos were skipped in plain words (TIFF or HEIC, Moved or deleted, Empty file, Won\'t open) and clicking one filters the list. Under them: a find box, Group, Sort, Download list (a spreadsheet file) and Try all again. Photos are grouped under their client. Tick photos to get a small floating bar. Click a photo for a panel that says what to do, with Try again now, Copy folder path and Take off this list (the file itself is never touched, and Undo puts it back). On Clients and photos, a client with skipped photos shows a small "N skipped" chip that opens this page on that client.', '4.77.0', '2026-11-26'],
  ['The calm look, step 12: Clients and photos, with Registrations inside', 'Clients and photos has the new look, and Registrations now lives inside it instead of being its own menu item. The client list has five tiles on top (one opens Registrations, one opens Skipped photos), a tidy command bar, and one calm line per client with new columns for Done by and Registration. Clients that are switched off sit grey at the bottom. Tick clients to get a small floating bar. Press Registrations (it shows how many photos need a number) to open a panel on the right: three tabs, one number box per folder with Save, a find box, a client pick and Copy for the registrar. Registered lately now says where each number was found and when. A client\'s own page has a back arrow, a Searching switch and a Priority button, four tiles, folders that show which have a VA number, an application or no number, a Registrations card for that client, filters (High priority, Popular, Has copies, Not searched yet, Not searched any more, Doubles), a sort and a picture size. Photos are grouped under their folder. Click a photo to open a new panel with its details, its copies, Search now and Stop searching this photo. Change folder moved into the ⋯ menu.', '4.76.0', '2026-11-26'],
  ['The calm look, step 11: the pop-up', 'The small window behind the PageProof toolbar button has the new look. Capture this page is now the one blue button and names just the site, with the keyboard shortcut shown on it. The three numbers (New copies, To capture, Searched today) are a tidy list with coloured icons. "Photos on this page" is gone. In its place is a row of five tool buttons: Inspect, Compare, Mark up, Convert and Open file, and they also work on browser pages. Keep searching is one row with its switch on the right and Pause as a small link. Open full PageProof and the light/dark button moved to a bar at the bottom. Warnings are slim bars, and when two show at once they fold to one line each, so the window never grows past what the browser can show (it used to be cut off).', '4.75.0', '2026-11-26'],
  ['The calm look, step 10: Home', 'Home has the new look. The four tiles at the top now lead with their number, and two of them say more: how many copies you answered today, and how long the oldest Stolen copy has waited for its capture (red after 3 days). What to do now and Most copied photos sit side by side on one level. Clients and sites are shown as small chips you can click, instead of long sentences. "Since you were last here" is now one folded line, While you were away, with Show and OK. A new Clients board under the jobs shows every client being searched with its new copies and how far its first search is. Click a most copied photo to open a panel on the right with its numbers, its newest copies, a button to see all its copies, and Stop searching this photo. Gone: the Start row of buttons and the "Keep searching is running" line (the tile at the top right already says it).', '4.74.0', '2026-11-26'],
  ['The calm look, step 9: Site owners moves under Copies found', 'Site owners now lives in the menu under Copies found and has the new look. Two tabs: Owners, and Look up a site (the old Who\'s behind this site page). The owner list has columns for Sites, Copies, New and Stolen, a find box, a pick of kinds (media groups, same company, linked by an ID, sub-sites, has Stolen) and a sort. The chosen owner shows four tiles you can click to see those copies, why PageProof thinks they are one owner with the proof next to each reason, their sites in a table with Look up on each, what their sites say grouped without repeats, and which clients they copied. New: Copy owner details copies all of that as plain text. Fixed: initials no longer read "G(" for names with brackets, and owners linked by an Analytics or ad ID are no longer called sub-sites.', '4.73.0', '2026-11-26'],
  ['The calm look, step 8: Watching, now with turns', 'Watching has the new look and new workings. Four tabs (All, Websites, Social accounts, Not watching), a Checking now card with a new Stop button, a Needs a look card for accounts that ask you to log in, four number tiles, named columns with a picture per platform, a ⋯ menu per row, and a panel per site with its last 5 checks. New: turns. A site is checked every week, every month or every 3 months, and PageProof says why. After 3 checks with nothing new a site moves to monthly by itself, and a new copy puts it straight back on weekly. Quiet turns read fewer posts and only the main picture. Watching also keeps to a time limit per computer (3, 6 or 12 minutes an hour) and shares one slot with sweeps and Credit search, so a slower PC never bogs down. At most 5 social accounts are opened an hour. If you like, sites on your stolen before list with 2 or more links can be watched every 3 months: PageProof asks first.', '4.72.0', '2026-11-26'],
  ['The calm look, step 7: Credit search', 'Credit search is now three short tabs instead of one very long page. Overview shows a search that is running (with a new Stop button), how Google and Bing are doing, four number tiles, the last searches in columns, and a new list of the wordings that find the most copies. Clients lists every client with their wordings as small chips: find a client, show only On, Off or the ones with their own wordings, and click a client to open a panel where you add or remove wordings one at a time. New: Change the usual wordings changes them for every client without their own, in one place. Credit but no photo has its own tab with Open page, Look closer (opens that page\'s pictures in Inspect a photo) and Take off.', '4.71.0', '2026-11-26'],
  ['The calm look, step 6: All searches', 'All searches has the calm look. A bar at the top has New search, buttons for All, New searches, Daily batch and Keep searching with a count on each, a tick for only the searches that found copies, and Find a photo or client. The last 7 days show as four tiles and a small chart. A search that is running gets its own card with a progress bar, its photos and Open and Stop. The list has named columns (When, Search, Photos, Sites, Took, Same photo, Maybe, New), a heading for each day with its totals, real thumbnails and plain numbers. Keep searching\'s one-photo searches open as a grid of photos. Tick the searches you want gone and press one Delete (Undo still brings them back). A search that did not finish says so and has a Search the last N button.', '4.70.0', '2026-11-26'],
  ['The calm look, step 5: New search and Search results', 'New search and Search results have the calm look. New search shows your photos on the left as real thumbnails (the squashed dots are gone), with Add photos, From my clients\' photos, Paste a link and Clear all above them, and Search on, Speed and one big Search button on the right. The button says about how long the search takes, or what is missing. Search results has one card for how far the search is, with what went to Copies found, what was thrown out and a light per search site. Every photo in the search is a real picture with what it found, the picked photo lists its facts, each search site and the copies found, and Thrown out is one folded line.', '4.69.0', '2026-11-26'],
  ['The calm look, step 4: Keep searching', 'Keep searching is now four short tabs instead of one long page. Now shows the photo being searched, the next five photos in line and why each is next, every search site and social site with a light, today\'s count and when a resting site comes back, four number tiles, the last searches with what each one found, Daily batch and the extra searches. Progress has the ring for every photo searched once, the goal line, how up to date each group is and a chart of the last 7 days. Clients lists every client and can be searched, filtered and sorted. Settings has every switch in tidy rows, and each search site can now be switched on or off there. The On switch, Pause and Show search window sit on the tab line.', '4.68.0', '2026-11-26'],
  ['The calm look, step 3: One at a time', 'One at a time has its calm layout. One control line holds the tabs, All / Websites / Social media, your progress, Undo and the view switch. The two pictures fill a card with their names on them, and under them are five big answer buttons (Stolen in red, Licensed in green) and a row for Compare, Evidence report, Capture, Approve and Hide. A side card names the site, shows how well the photo lines up, and has the Page link and the Picture link, each with open and copy, plus two tabs: Their page and About this copy. By site and company is now a simple list. Also fixed: on a big library, answering or skipping quickly could show the same copy again.', '4.67.0', '2026-11-26'],
  ['The calm look, step 2: All copies and the copy panel', 'All copies has its calm layout. The title is short, the Websites and Social media tabs sit beside it, and one command bar holds Group, Filters, Sort, Download and Columns. The column names show once above the list (click Match or Found to sort), each copy is a card you click to open, and a tick box above the list picks every copy showing. The copy panel has three tabs (This copy, Claim, The site), a line of facts under the two pictures, and you can drag its left edge to make it wider. Check later moved from a clock button on each row into the row\'s ⋯ menu.', '4.66.0', '2026-11-25'],
  ['The calm look, step 1: Windows 11 colours, one font, status at the top right', 'PageProof starts its new calm look. Every page now uses one easy-to-read font (Lexend), the Windows 11 colours in light and a softer grey dark mode, Windows buttons, tick boxes and switches, and a menu with coloured icons and a cogwheel for Settings. Google Drive, Keep searching and Search sites moved from the bottom of the menu to three small tiles at the top right of every page. The pages get their own calmer layouts one by one in the next updates, so for a short while some pages look newer than others.', '4.65.0', '2026-11-25'],
  ['Side panel removed', 'The side panel (PageProof kept open beside a website) is gone, as it wasn\'t worth using. Click the PageProof icon for the pop-up instead: it has the same Capture button, photos on the page, new copies and Keep searching switch.', '4.64.1', '2026-11-25'],
  ['Everything carries on after an update', 'After an update (Update-PageProof.cmd, then Reload) PageProof now picks up whatever was running. Keep searching, big searches (each from the photo it had reached), Daily batch, a Credit search "Search now" (from the wording it had reached), the weekly folder check (from the client it had reached), sweeps, the watch list and the site lists all carry on by themselves. PageProof pages you had open come back at the same place, so Copies found\'s post checks, account details and previews carry on too. Anything you paused stays paused. A small "Picked up after the update" note says what carried on.', '4.64.0', '2026-11-25'],
  ['Social sites no longer say "too many requests"', 'PageProof was reading Instagram posts very quickly in the background, so Instagram blocked /p/ post links for a while (HTTP ERROR 429), even in your own browser. Now every social site has a safe pace for all of PageProof together: Instagram, Threads and LinkedIn one page every 30 seconds, Facebook 20, X and TikTok 15, Pinterest and Tumblr 10, YouTube 5, with a daily most. If a site still says "too many requests" (in PageProof or in your own tabs), PageProof leaves it alone for 1 hour (longer if it happens again the same day). Searches never wait for this: a social link that can\'t be read right now stays a Maybe and Copies found checks the post later.', '4.63.1', '2026-11-25'],
  ['Press Stolen, then finish the claim right there', 'Marking a copy Stolen now opens "Finish this claim" in the same panel. Part 1 checks it\'s a good case (right photo and on their page, then the site is viable and has an owner) before Part 2 builds it (capture, evidence report, legal portal boxes). Sent to legal saves the date and your name and opens the next copy. Finish later keeps it in the new Not finished tab. One at a time opens the same steps.', '4.63.0', '2026-11-25'],
  ['Stopping a photo also removes its matches', 'When you choose "Stop searching this photo", its matches you haven\'t answered yet (New and Check later) move to Removed too. Matches you marked Stolen or Licensed stay. Undo, or "Search again" on the client\'s photos page, brings them back.', '4.62.0', '2026-11-25'],
  ['Searches run in their own minimized window', 'Every search tab (Keep searching, Google Lens, Yandex, Bing and owner checks) now opens in one separate "PageProof searching" window that stays minimized, so your own window has no pinned search tabs. If a site asks "are you a robot?", clicking the notice opens that window on the right tab. Closed by mistake? A new one opens the next time PageProof searches. It closes by itself with your last browser window. To go back to pinned tabs: Keep searching › How it searches › Where searches run › Pinned tabs.', '4.61.0', '2026-11-25'],
  ['Copies found stays put while you look', 'Copies found no longer jumps while Keep searching and the background checks run. New copies wait behind a "N new copies came in" button at the top instead of pushing rows down, the row you are looking at stays at the same place, and a row a background check changed stays until you click something. One at a time keeps the copy on screen until you answer it, skip it or press Next copy.', '4.60.2', '2026-11-25'],
  ['"Who\'s behind it" box taken off the capture page', 'The capture page no longer shows the "Who\'s behind it" box that offered to add the site\'s About, Contact and Privacy pages into the pack. The evidence pack now holds only the page you captured. The Who\'s behind this site page in Copies found is unchanged.', '4.60.1', '2026-11-25'],
  ['How popular each site is, and known bad sites', 'Website copies now show how popular their site is (Top 1K, Top 10K, Top 100K, Top 1M), from the free Tranco list of the world\'s most visited websites. Big sites (top 10K) get a gold tag and a gold edge, and there is a "Big sites" quick filter, a "Site popularity" filter and a "Most popular site" sort. PageProof also checks copies against free lists of known piracy, scam, phishing and malware sites (The Block List Project, URLhaus, OpenPhish): those get a red tag, count as Suspicious, and have their own "Known bad sites" quick filter. The lists download by themselves and are kept on this computer, so no site name is sent anywhere. See them in Settings › Lists.', '4.60.0', '2026-11-25'],
  ['Just hidden list folded away', 'The row of sites you just hid on Copies found is now folded into a small "Just hidden (N)". Click it to see the sites and bring one back.', '4.59.0', '2026-11-25'],
  ['Sites that no longer exist are hidden', 'When a copy is found, PageProof checks once whether its website still exists. If the address leads nowhere (like a site that was shut down), the copy gets a grey Site gone tag and is hidden along with the spam blogs. Show them brings them back. Copies you already have are checked a few dozen at a time while you use Copies found.', '4.59.0', '2026-11-25'],
  ['More spam pages caught', 'The Spam blogs filter now also catches made-up search pages named by words joined with + (like site.com/name+onlyfans+nude), and any copy on an ending used almost only by spam sites (.run, .fit, .forum, .makeup, .cfd, .sbs and similar). Real news articles, even about adult topics, are left alone.', '4.59.0', '2026-11-25'],
  ['Resume shows at once on the Keep searching tab', 'Pressing Resume on the Keep searching tab now changes it from Paused straight away. Before, it could still say Paused for a few seconds (or until the next half-minute check) while it started again.', '4.58.1', '2026-11-25'],
  ['Check later', 'Not sure about a copy yet? Press Check later (or the C key) in One at a time, the copy details panel, a row\'s clock button or the ⋯ menu. The copy leaves New and waits in the new Check later tab in Copies found until you answer it. Undo (U) puts it back.', '4.58.0', '2026-11-25'],
  ['More spam blog sites caught', 'The Spam blogs filter now also catches made-up addresses joined to a word (uqumo2us-amphtml.beauty-glam.makeup), made-up site names on throwaway endings (fw65mw.fit) and "amphtml" spam pages (talkcorner.forum/amphtml/...). Copies you already have are checked again by themselves.', '4.57.1', '2026-11-25'],
  ['One first-time setup, with your photo folders and computer explained', 'First-time setup now does everything in one go (9 steps). It shows a picture of how the client photo folders should look (client, Registered images, year, quarter with the VA or 1- number, and what gets skipped), then connects Google Drive and lets you tick your clients, then checks each client folder: photos there, year folders, and a registration number for every quarter. A new "What this computer can do" step shows how many photo checks and search tabs this computer runs at once, the fastest pace, about how long the daily batch takes, and Light / Normal / Strong side by side. Only capturing pages? Press Skip photos for now. Connect your photos step 4 has the same folder check.', '4.57.0', '2026-11-25'],
  ['One at a time: Websites or Social media', 'One at a time has a new switch at the top: All, Websites or Social media, each with how many are waiting. PageProof remembers your choice, and the One at a time button on the Websites or Social media tab of Copies found starts on that kind.', '4.56.0', '2026-11-25'],
  ['Update file works even when the download page hiccups', 'The Update PageProof file now tries the download 3 times and, if the Latest build page is missing, takes the newest numbered version instead. The release build also retries when GitHub has a hiccup, so the download page is never left empty.', '4.55.1', '2026-11-25'],
  ['Stop searching a photo while you review', 'Found a photo you don\'t want searched any more? While looking at one of its copies, click "Stop searching this photo" (in the Summary tab, the ⋯ menu, or One at a time), tick "I understand" and confirm. Keep searching and the daily batch skip it from now on, and its copies found so far stay. Press U to undo, or turn it back on with "Search again" on the client\'s photos page.', '4.55.0', '2026-11-25'],
  ['Checker tuned on your answers', 'Three changes from your own answers. A "Same photo" with only a few matching details (mostly small news pictures, which you always removed) is now a Maybe, unless the full-size look finds enough. Website Maybes under 60% fold into "Weak Maybes" at the bottom of All copies found. And every kind of answer (Stolen, Licensed, Remove) now keeps a small test pair in Documents\\PageProof\\checker-tests, so the checker can be tuned on real examples. Social posts whose cover is another picture now show that cover and "Checking…" instead of a low %, and go to Removed unless the post check finds your photo in the post.', '4.54.0', '2026-11-25'],
  ['All searches keeps your big searches', 'All searches used to keep only the last 40 searches, so an hour of Keep searching pushed every bigger search out of the list. Big searches (New search, Daily batch, photos you picked) are now kept for 90 days, and Keep searching\'s one-photo searches for 2 days, apart from each other. Copies found was never affected.', '4.53.1', '2026-11-25'],
  ['Save as Breaking News photo is gone', 'The "Save as Breaking News photo…" right-click item and its page are removed. Checking for recycled photos by hand was faster, and your platform already checks the dates in file names. POOL photos are still skipped by Keep searching.', '4.53.0', '2026-11-25'],
  ['Legal portal card says which drop-down choice to pick', 'The portal card now shows the portal\'s own drop-down choices: Discovery Method (Reverse Image Search), Infringement Type (Website, Social Media or Embed), Infringer Use (Commercial or Editorial, when PageProof can tell), Paid Ads and Sells Product (Yes or No) and Damages (Statutory, Actual or Cannot Determine Damages), each marked Pick with the reason underneath.', '4.52.3', '2026-11-25'],
  ['Fewer wasted slow looks on Google matches', 'Google\'s "exact match" links that plainly show another picture no longer get a slow full-size second look, and reading their page is capped at 3 links a photo. Your stats showed these looks found almost nothing, so photos finish checking sooner.', '4.52.2', '2026-11-25'],
  ['Keep searching flag counts fairly', 'The yellow "Keep searching" flag in How PageProof is doing no longer counts big searches you start or pauses you make, and only counts hours PageProof was recording. It now says what held it up.', '4.52.1', '2026-11-25'],
  ['Legal portal card, Credit search on Google and Bing with its own progress, and stats for the extra searches', 'A Stolen copy\'s Claim tab has the legal portal\'s Add Infringement form, box for box in the portal\'s order: click a line to copy it. Credit search now asks Google and Bing; a page both find is read once. Search now on Credit search runs right there with a progress bar and a finished summary. Keep searching has a new Extra searches card (sweeps, Credit search, Watching: what each is doing now and its last 7 days), and How PageProof is doing says whether each one is worth the time.', '4.52.0', '2026-11-25'],
  ['Close-ups of a podium seal no longer count as copies', 'A picture that shows only a seal, crest or emblem from your photo (for example a close-up of the seal on a podium at another event) is no longer called "Maybe the same". It goes to "Thrown out by the checker", where "It is a copy" still brings it back. Real tight crops of your photo still count.', '4.51.3', '2026-11-25'],
  ['Two searches never pick the same photos', 'A search started while another one is still running (or still checking its matches) now skips that search\'s photos, so Daily batch "Next in line" and "Never searched first" started minutes apart get different photos. Keep searching skips them too.', '4.51.2', '2026-11-25'],
  ['Fewer errors on the extensions page', 'Folders inside a ticked client that someone set aside ("Image not to use", "recycled", "should not have been in this reg") are now skipped and show as Skipped in setup; tick one by hand to search it anyway. "No longer monitoring" folders are still searched. A folder Google Drive can\'t open now says why. Pages read in the background no longer trip the browser\'s safety rules, and the "powerPreference" warning no longer fills the list on Windows.', '4.51.1', '2026-11-25'],
  ['Credit search, Watching, Registrations and finding the company', 'Four new tools. Credit search asks Google for pages that print a client\'s photo credit and checks their pictures. Watching reads only the new posts of sites and accounts with 2 or more Stolen copies, once a week. Clients › Registrations lists photos with copies but no VA number yet. Who\'s behind this site now gathers every name the site goes by (Terms of service too), follows the firm\'s research steps (names, brand to company, is it active, Delaware last) and keeps a company card with the firm\'s own fields and status: Seemingly viable, Not a viable entity or Not checked yet.', '4.51.0', '2026-11-24'],
  ['Searches run at full speed in the background, and fewer copies are missed', 'PageProof\'s search tabs sit in the background, where the browser made every short wait take a full second and never loaded the pictures lower down the results. They now use PageProof\'s own clock and load every picture, so Google, Yandex and Bing should each answer in about half the time and far fewer links say "No picture". When Google says a page is an exact match but its small preview doesn\'t line up, PageProof now checks the pictures on that page itself. A post with several pictures (a carousel, an album, TikTok slides) whose first picture is another photo is kept as "Checking the post" for the post check, instead of being thrown out. Plainly different Yandex and Bing links no longer get a slow second look, and a second look reuses the picture already downloaded. The stats file for Claude now has the checker\'s numbers for every copy you answered (numbers only), so the checker can be tuned on your real answers.', '4.50.0', '2026-11-24'],
  ['Stopped searches say so, and years mix better', 'A search you stop now says "Stopped by you" (not "skipped"), and the photo shows as not finished. A stopped search lets the next big search start after 3 minutes instead of keeping it waiting. Never-searched photos now mix in older years across the whole line, so a batch of 10 is no longer all this year.', '4.49.3', '2026-11-24'],
  ['Personal X accounts are no longer called Business', 'On X anyone can switch on a "professional category" (like "Entertainment & Recreation") with one tap, personal accounts included. PageProof used to call any account with one of these a Business. Now the category alone counts for nothing (unless it says creator, news, fan page or organisation): an X account is only Business with a gold check, a registered company, or two or more real business signs (a shop category, its own website, a business word, an email or phone). A personal account like this is now a Person and is hidden until you tick "Show personal accounts". Accounts already read are sorted again without a new read.', '4.49.2', '2026-11-24'],
  ['Copies inside collages are found', 'A copy that is only part of a bigger picture (your photo side by side with another one, stacked above or below it, in the middle of three panels, or with another photo pasted over one corner) is now called the same photo. Before, the other picture pulled the score down, and a picture-in-picture copy could even be thrown out as "only a seal or emblem matches". PageProof now looks for one straight-edged box where nothing lines up while everything else does, and leaves that box out. Compare shows it as a grey "Added part, left out" box. Seals, crests, press walls and fences are still thrown out. Links you have not answered yet are checked once more.', '4.49.1', '2026-11-24'],
  ['Searching goes much faster', 'Keep searching now speeds up by itself while the search sites stay calm (the speed ladder: 1 photo every 2 minutes, then 90, 60 and 40 seconds), and slows down again after any robot check. Yandex and Bing get their own lane and give every never-searched photo a quick look, so nothing waits months for a first check. Look-alike frames from one shoot share a search (every find is checked against them too). Normal and Light computers may search faster. Clients and photos and Keep searching show this week\'s speed and a done-by date for each client, and first searches mix in photos from random older years.', '4.49.0', '2026-11-24'],
  ['Search pages filled out', 'A search\'s page now uses the whole width of a big screen. A strip of small squares shows every photo at a glance (click one to open it), a fourth tile says about how long is left, and the picked photo shows big with its client, folder and how often it was searched, one card per search site, and the copies it found as small pictures. A "What\'s happening" column lists what the search just did. All searches shows this week in numbers, sorts searches under day headings, folds Keep searching\'s one-photo searches into one line, and shows a few pictures from each search. Blocked pictures in Thrown out no longer flash on every refresh. In Copies found, the small warning icons next to a site\'s name now say what they mean: Suspicious site, Worth a look, Maybe the same, Credit removed, Selling it, Stolen before.', '4.48.0', '2026-11-24'],
  ['Search a Skipped folder anyway', 'A folder marked Skipped (it has client_info_ignore.txt) inside a ticked client can now be ticked in folder setup. It shows Searched anyway and its photos are searched. The file stays as it is, so your other tool still skips it.', '4.47.5', '2026-11-24'],
  ['Photo counts update while folders are read', 'While PageProof reads your photo folders, Clients and photos now updates after each client, so you no longer need to refresh the page to see what it found.', '4.47.4', '2026-11-24'],
  ['Untick folders inside a client', '"No longer monitoring" folders are searched again like any other folder. In folder setup you can now untick any folder inside a ticked client to leave it out (it shows Left out), and tick it again to put it back.', '4.47.3', '2026-11-24'],
  ['Every year of a client\'s photos is read', 'A client whose first folder read was cut short (page closed, Drive busy) only showed its two newest quarters. Now any client not yet read all the way through gets a full read of every year at the next hourly look. Folders called "No longer monitoring" are skipped, and one folder Drive can\'t open no longer stops the whole read.', '4.47.2', '2026-11-24'],
  ['Search pages: full speed, rows light up, list keeps its scroll', 'Big searches no longer slow themselves down: the busy check counted PageProof\'s own photo checks as a busy processor. Now only nearly-full memory or a laptop on low battery slows searching. In All searches and on a search\'s results page, the row under the mouse turns light blue with a blue edge, and while a search runs the photo list and the Thrown out list stay where you scrolled them.', '4.47.1', '2026-11-24'],
  ['The photo checker takes a second look, gives Google\'s exact matches a second chance, and learns from your answers', 'Close "Same photo" calls are now checked a second time at full size before they reach Copies found, and links Google lists as "Exact matches" are never thrown out without a full-size check. Every time you remove a Same photo or press "It is a copy", a small pair is kept in Documents\\PageProof\\checker-tests (this computer only) and the Checker test runs on those real pairs too. How PageProof is doing shows where the checker goes wrong by kind of site, and every Evidence report gets a second page showing the match.', '4.47.0', '2026-11-24'],
  ['Pop-up, side panel and capture card in the new look', 'The toolbar pop-up\'s Capture card now shows the site\'s letter and the name of the page you\'re on, with three small tiles under it (new copies, stolen copies to capture, photos searched today) that open those lists. Keep searching is one line with an on/off switch, and Photos on this page shows the first few photos as small pictures (click one to inspect it). The side panel adds a bar for today\'s searching. While a page is being captured, the card on the website shows four steps and "Screen 6 of 14", has a calmer Stop button and follows your light or dark choice. It is still left out of every screenshot.', '4.46.0', '2026-11-24'],
  ['Settings, health and help in the new look', 'Settings is now in sections (You, Look, Capturing, Searching, Backups and team, Lists, Help) with a small index on the left, one setting per line and switches for everything that is on or off, plus Light / Dark next to Text size. Is everything working starts with one big summary ("Everything is working" or what needs a look, with its button) and shows the lights as tiles in three groups. How PageProof is doing shows "From search to copy" as a funnel, Hidden sites use normal letters with coloured kind chips, and Help is five even tiles including Keyboard keys.', '4.46.0', '2026-11-24'],
  ['Tools has its own place in the menu', 'Tools is now its own menu item with Inspect a photo, Compare two photos, Mark up a copy and Convert files under it, and the Tools page has coloured groups and a "Used lately" row. Inspect, Compare, Mark up and Convert now look like the rest of PageProof: a page heading with the main buttons on the right, blue main buttons (grey with a reason when they can\'t be used yet) and one "drop here" card. Compare has the Original and Copy above the picture and a floating bar for Overlay, Difference and the slider; Inspect starts with a plain sentence and six fact cards; Mark up has its tools in a slim column beside the picture; Convert shows what it can do as tiles.', '4.46.0', '2026-11-24'],
  ['Home opens at once, strongest claims first, and who\'s behind it in the same pack', 'Home now opens straight away however many copies there are, puts the copies that look like strong claims in a line of their own ("Look at these first"), tells you what changed since you were last here, and warns when a ★ priority client is falling behind. When you capture a page, PageProof offers to add who\'s behind it (the About and Contact pages, or the account\'s profile) into the same evidence pack, with the same fingerprints and trusted timestamps.', '4.45.0', '2026-11-24'],
  ['Clients, photos and site owners in the new look', 'Clients and photos shows a coloured initials badge per client, a plain ★ to make a priority client, and a "Searched once" bar; click anywhere on a row to open that client\'s photos. The photos page is headed by the client itself (switch client from its name), ⚑ and ★ sit on the corner of each picture, tags are small coloured dots, pictures not loaded yet show a striped tile, and resting the mouse on a photo shows a bigger preview. Site owners get coloured initials, green ticks for why they are one owner, and letter badges on their sites.', '4.44.0', '2026-11-24'],
  ['Cleaner Copies found page', 'Copies found has one grey bar for New, Stolen, Licensed, Removed and All, a coloured "90% match" pill on each row, client headings with initials and a fold arrow, and a dark bar that floats at the bottom when you tick rows. The details panel has a tidy top, one joined answer strip, and Previous / Next by the answers. One at a time shows the pictures on a soft stage with a thicker progress bar, and an empty list now says "All caught up".', '4.44.0', '2026-11-24'],
  ['Evidence pages in the new look', 'Needs a capture has a "Capture the oldest" button, a "Waiting 9 days" chip on every row (amber after 3 days, red after 7) and only one solid Capture button. Capture a page shows your last tab with a big green button, the four steps as picture cards, and your last captures as small pictures with "Pack saved" and "Timestamped" ticks. The Weekly summary has six tiles compared with last week and coloured bars per client, and Verify a pack shows a big green "Nothing has changed" banner.', '4.44.0', '2026-11-24'],
  ['New search, All searches and Keep searching in the new look', 'New search is three cards (pick photos, search on, speed and start) and the Search button says why it can\'t start yet. All searches is one tidy row per search with a progress ring and red/amber chips, and Search results shows three number tiles and one row per photo with a light for Google, Yandex and Bing. Keep searching has a live card with the photo being searched and a light per search site ("rests until 3:40 PM"), and the long explanations moved into ⓘ notes.', '4.44.0', '2026-11-24'],
  ['Fewer copies to answer by hand', 'Copies found now suggests rules from your answers (hide a site you keep removing, approve a partner you keep licensing, the client\'s own site), shows one row when one page uses several of your photos or one story runs on many sites, puts weak Maybes nobody answered for 30 days away by themselves, and can sweep a site you marked Stolen for more of the client\'s photos using the site\'s own list of pictures.', '4.43.0', '2026-11-24'],
  ['Searching never stops, and new photos go first', 'Keep searching now carries on (at half speed) while the daily batch or another big search runs, and Yandex and Bing search another photo while Google is still busy. Photos that just arrived in Drive are searched within the hour and again on day 3, 7 and 14. You can set a goal date ("every photo searched once by...") and PageProof works out the pace and says if you\'re on track. When you mark a copy Stolen, the rest of that shoot is searched next. Near-identical burst frames wait until everything else had its first search. Photos with no year in their folders use the camera\'s date. Home tells you when new folders (new clients?) appear in Google Drive.', '4.42.0', '2026-11-24'],
  ['Safety nets: nothing lost, nothing broken in silence', 'PageProof now has room to grow (unlimited browser storage, and a red warning if a save ever fails), backups keep which photos were searched, photos moved or renamed in Google Drive keep their copies and history, a ticked folder that goes missing is flagged on Home, timestamps are retried with two spare services, problems are kept in an error diary for "Save stats for Claude", and every update gets a 1-minute check-up.', '4.41.0', '2026-11-24'],
  ['Cleaner menu, top bar and Home', 'Home now opens with four number tiles (new copies, waiting for a capture, searched today, every photo searched once), only one big blue button, coloured edges on urgent jobs and a "New copies by client" card. The status line moved to the bottom of the menu, menu numbers are calmer (orange when a stolen copy has waited a week for a capture), and the top bar buttons sit together in one group.', '4.40.0', '2026-11-24'],
  ['Seals, crests and patterns no longer count as copies', 'A different photo that only shares a seal on a podium, a crest on the wall, a small corner of the picture, or a pattern like a chain-link fence or a checkered floor is now called "Different photo" with a low %, in new searches, in Copies found (unanswered copies are checked once more) and in Compare.', '4.39.0', '2026-11-24'],
  ['Far fewer "Picture blocked" links', 'Most "Picture blocked" links were never blocked: Google had not loaded their small picture yet when PageProof read the page, or the picture sat beside a second link (a Facebook group, an X account). PageProof now scrolls through the whole results list so every picture loads, finds pictures next to those links, and when a search site still gives no picture it reads the page itself and checks its own pictures. Links with nothing to check now say "No picture" instead of "Picture blocked". New: Settings › Is everything working? now shows whether this browser is signed in to Facebook, Instagram and X (and the optional sites), because those sites hide posts from anyone signed out and PageProof checks posts in your browser.', '4.38.0', '2026-11-24'],
  ['Bing finds copies again', 'Bing now also brings back its "Visual matches" (top 60), each with the picture\'s own address, so PageProof\'s checker compares them and keeps only real copies. Before this, Bing came back empty whenever it listed no "Pages with this image". If Bing opens the picture in a pop-up box first, PageProof now goes on to Bing\'s results page instead of reading the page behind the box.', '4.37.1', '2026-11-24'],
  ['How PageProof is doing', 'A new page, Settings › How PageProof is doing, keeps day-by-day stats for this computer: what searches found, how fast each step is, links thrown out and why, each search site (including how many of its pictures could not be checked), Keep searching on-time and pauses, Google Drive speed, photos covered and computer strain. A one-click Checker test runs made-up test pictures through the photo checker. "Save stats for Claude" saves one file (numbers and website names only, never client names, photo names or links), and a weekly file is saved by itself on Fridays. Anything that looks off shows at the top, on Home and on Is everything working.', '4.37.0', '2026-11-24'],
  ['Social media number counts only what you can see', 'The number on the Social media tab and the Quick filter numbers no longer count copies hidden by Show government, Show reposts and shares or Show personal accounts. "Accounts still being read" now counts only accounts with a copy waiting for your answer.', '4.36.2', '2026-11-24'],
  ['Bing only brings back real matches', 'When Bing found no pages with your photo, PageProof used to read every link on Bing\'s page instead, which is Bing\'s "look-alike photos" grid (other players, other games). Those showed as "Picture blocked" with a grey box. Now only Bing\'s "Pages with this image" list is read, and a Bing search that finds nothing no longer counts against Bing as "may have stopped working".', '4.36.1', '2026-11-24'],
  ['Personal accounts hidden, politicians caught more often, link previews are not copies', 'Social media copies from someone\'s own account (just a person\'s name, no company, website or contact details: a Facebook profile with friends, a LinkedIn /in/ profile, an X account with only a name) are hidden until you tick "Show personal accounts". Stolen copies always stay, and "Type is wrong?" in About this account sets the type by hand. Politicians are also caught by "serving … District", "(R-Ohio)", committee badges, @Rep… handles and "Rep." in the post title, even before the profile is read. A match that is only the picture in a link preview card (a LinkedIn, X or Facebook post sharing an article) is thrown out during the search, or moved to Removed ("Only in a link preview"; Put back works).', '4.36.0', '2026-11-24'],
  ['The photo must be on their page itself', 'Every Google match is now checked against their page before it shows up. It only counts when your client\'s photo is one of the page\'s own pictures: comments, link previews, "related posts", sidebars and "More posts from…" grids don\'t count. For Facebook, Instagram and X, PageProof opens the post in a quiet pinned tab of your signed-in browser and looks at every picture (albums too) before removing a match. A page that can\'t be read stays a Maybe.', '4.35.0', '2026-11-24'],
  ['Reddit and forums taken out', 'Your team never goes after forums, so Reddit is gone: it is no longer a social media platform (16 now), and links from reddit.com, old.reddit.com, redd.it, i.redd.it and preview.redd.it are dropped from searches. Clear forum addresses go too: forum.*, forums.* or boards.* sites, and pages under /forum/, /forums/ or /threads/ or made by phpBB, vBulletin or Discourse. Reddit and forum copies found before are off Copies found. Copies you already marked Stolen stay.', '4.34.0', '2026-11-24'],
  ['Picture links, and TikTok slideshows read slide by slide', 'Every copy now shows the web address of their picture itself (Picture link, with Copy link and Open) when PageProof knows it, and the Evidence report lists it. TikTok photo posts (slideshows) are opened and every slide is checked, so a photo on slide 3 is found and shown as "Slide 3 of 4" with that slide\'s link. Right-click any picture for the new "Copy picture link", and a Capture of a TikTok slideshow lists every slide\'s link in post-pictures.txt. TikTok\'s picture links stop working after about two days, so save the picture to keep it.', '4.33.0', '2026-11-24'],
  ['One-click update file for the whole team', 'Update-PageProof.cmd is now on the download page next to PageProof.zip. Keep it in Documents › PageProof and double-click it to install or update PageProof, then press Reload. It works for anyone on the team.', '4.32.1', '2026-11-24'],
  ['Reposts and shares spotted', 'When an account only shared, reposted, quoted or reblogged someone else\'s post (Facebook shares, X reposts and quotes, Instagram, Threads, TikTok and Bluesky reposts, Tumblr reblogs), the copy now says "Share of …" or "Repost of …", names the original poster as the lead with buttons to open the original post and account, and is hidden on the Social media tab until you tick "Show reposts and shares". When the search only linked an account\'s main page, PageProof scrolls that page in a small background tab, finds the exact post that holds the photo, and Capture captures that post. Nothing is answered for you.', '4.32.0', '2026-11-24'],
  ['New versions arrive faster', 'A finished fix or feature now reaches the download page about a minute after it is done (it used to take about 20 minutes), and the download page title shows the version number.'],
  ['Logos and buildings no longer count as copies', 'Two different photos can line up where they show the same printed things: the sponsor wall behind a coach, a red carpet backdrop, a shop sign, or a famous building. The photo check now looks at what lines up. If it is only logos, signs or lettering, it says "Different photo, only the logos match". If the scene lines up but things at different distances shift against each other (columns and the wall behind them, a pole), it says "Different photo of the same place". Both are thrown out of searches, and their % now shows only what lines up of the photo itself, so they show low. Copies already in Copies found that you have not answered are checked again quietly while the page is open; the ones that turn out to be another photo move to Removed, where Put back still works.'],
  ['Pause really stops everything', 'Pause (or switching Keep searching off) now stops at once: the photo being searched, a big search like the daily batch, and the account details reader. Any search or profile tab it had open closes. Press Resume and it picks up where it stopped. The account details reader now only reads accounts with copies still to review (or the one you open), keeps what it read for 90 days, works only in your Keep searching hours, and has hard limits per site so sites like X don\'t block you: X at most one profile every 2 minutes and 30 a day, and a site that shows empty pages is left alone for 6 hours. For X, Instagram and Threads only the profile itself is opened ("About this account" is skipped). Its on/off switch is on the Keep searching page.'],
  ['X account details fixed', 'Followers, the check mark and the account type on X now come from the account itself. Before, PageProof could pick up your own account\'s numbers (so it said 0 followers), a check it didn\'t have, and "2026 X Corp." from the bottom of X\'s page as a company, which also made people show as Business. Every account is read again once by itself, X ones first.'],
  ['Check marks drawn like the site draws them', 'X: blue check = Paid (anyone can buy it), gold check = Verified organisation, grey check = Government. Instagram and Facebook: Meta check (Meta uses the same check for paid Meta Verified and earned verification). TikTok, YouTube and others: Verified. The Verified filter has "Really verified (not bought)".'],
  ['Government accounts hidden', 'Anyone in or running for public office (Congresswoman, Councilman, "for Council", campaign or .gov websites, a grey check or a government label) is now the account type Government. Their copies are hidden from Copies found and the new-copies number. Tick "Show government" on the Social media tab to see them.'],
  ['Real names on social accounts', 'Accounts now show their real name (like "Matt Thibodeau") with the number or handle from the link in small grey beside it. Works for Facebook number links, YouTube channel/UC… links and the rest. The search box finds accounts by name too. A country is also filled in from Facebook\'s Page transparency or the place on the profile (like Boston, MA, United States).'],
  ['Countries: pick the ones to show', 'Websites now show copies only from the countries you pick: United States and Puerto Rico to start. Add another with "+ Show a country", and press the ✕ on a country to stop showing it. Sites whose country isn\'t known (most .com sites) always show.'],
  ['Social media means the 17 main platforms only', 'Only YouTube, Facebook, Instagram, TikTok, X, LinkedIn, Pinterest, Threads, Reddit, Snapchat, Tumblr, Bluesky, Substack, Nextdoor, Truth Social, Vimeo and Behance go on the Social media tab (with their mobile and short links, like m.facebook.com, youtu.be, twitter.com and threads.com). Every other site, like Naver Blog, note, Twitch, Quora, Medium or Flickr, now shows on the Websites tab like any website: country filter, and Hide site hides the whole site again. Copies found before moved over by themselves. Sites on your hidden list that were shown again in 4.9.5 because they counted as social are hidden again. The list is in Settings › Hidden and approved sites › Social sites.'],
  ['Spam blogs hidden', 'Copies on spam blog farms (random addresses on throwaway sites, like ab3cd9.madeupname.blog) are now kept out of Copies found and One at a time, and get a grey Spam blog tag. A line above the list says how many are hidden, with Show them, Only them, and Hide all of those sites (the whole site, so its next made-up addresses stay out too, with Undo). Nothing is answered for you.'],
  ['Take out the sites in a file: takes out all of them', 'Take out the sites in a file now takes out every page that came from the file. Only whole sites (like patch.com) that were hidden before the file stay, since those are the ones you hide by hand. Before, it guessed from the order of the list and left most of a big file in.'],
  ['Stolen before links', 'Bring in your list of links stolen before: Settings › Hidden and approved sites › Stolen before links › Add from a file. A copy found on one of those exact pages gets a red Stolen before tag in Copies found, and other pages on the same site (or by the same social account) count as a repeat offender and come first. The Stolen before quick filter shows only them, and More filters can hide them. Nothing is answered by itself.'],
  ['Quick again with a long hidden list', 'A hidden sites list with tens of thousands of pages made every PageProof page slow: each copy was checked against every page on the list. Now it is looked up in one step, about 100 times faster, so a big list no longer slows down clicks, scrolling or Copies found.'],
  ['Undo a file you added', 'Hidden and approved sites now lists every file you added with "Add from a file", each with Undo this import. Undo takes out only the sites that file added, so sites that were on the list before stay. For a file added before this version, press "Take out the sites in a file" and pick the same file. A line with several links separated by commas now counts as several links.'],
  ['Searching matched to your computer', 'The computer check now sets every part of a search on this computer: photo checks at a time (up to 6 on a very strong computer), search tabs open, and found pictures downloaded and opened at once. A new speed level in Settings › Your computer counts from the next search. How often the search sites are asked does not change, so a stronger computer never means more robot checks.'],
  ['Big searches ease off when you are busy', 'While the computer is flat out, memory is nearly full or a laptop is low on battery, the daily batch and searches you start slow down to one photo check and one search tab instead of carrying on at full speed. They still finish, and go back to full speed a minute after the computer calms down. Is everything working shows how often it happened.'],
  ['Owner checks stay out of your way', 'When PageProof opens an account or post in your browser to see who is behind it, it now opens as a small pinned tab at the far left with the PageProof logo and "checking owner". It stays in the background, never jumps in front of your work, and closes by itself when the check is done.'],
  ['Full-page captures on tricky sites', 'Details panels that slide in from the side (like a business search result) no longer leave a narrow strip with blank space beside it: the page is kept as it looks and the panel is written out in full as a numbered section. Boxes that fade or slide in as you scroll, late pictures, sticky headings and column titles, "Add to cart" and cookie bars at the bottom, pop-up windows and pages that grow as pictures load now come out whole, with nothing blank or doubled.'],
  ['Daily backup to your own Google Drive', 'Once a day (Monday to Friday, 8 to 6) PageProof saves a copy of your work into My Drive › PageProof Backup: copies found, answers, hidden and approved sites, clients, settings and the capture log. Only you can see it. The last 14 are kept. Settings › Backups has Back up now and the time of the last backup, which turns red after 3 work days without one.'],
  ['Safe restore', 'Pick any backup by date and see what would change before anything does. Your data right now is saved first as a "Before a restore" backup, so you can always go back.'],
  ['Team lists', 'Share hidden and approved sites and accounts with your team through one PageProof Team folder on Google Drive. Each person\'s PageProof saves only its own file, so nobody\'s answers get lost. Hidden and approved sites says who on the team added each one, and Show for me shows a site a teammate hid on your computer only.'],
  ['When the team disagrees', 'If one person hid a site and another approved it, PageProof flags it on Home and in Settings › Team lists so you can pick the answer everyone uses.'],
  ['Google Drive isn\'t syncing', 'If Google Drive for desktop stops answering, Home says so plainly. Your backup and team changes wait and go out by themselves when Drive is back.'],
  ['Moving to a new computer', 'Settings › Backups › Moving to a new computer walks you through it: back up on the old one, install, restore on the new one. First-time setup has a new Back up and share step too.'],
  ['Uses your graphics card', 'On computers with a graphics card, PageProof now uses it to find the details in each found picture, pair them up and line up real copies. Each computer tests itself on its first few pictures and only keeps the graphics card where it is quicker. Settings › Is everything working? shows whether it is in use.'],
  ['A faster photo checker', 'The part that checks each found picture against your photo now runs in WebAssembly, a faster language built into Chrome and Edge. Same answers as before, worked out about twice as fast (the pairing-up step about 5 times). Nothing to install.'],
  ['Mirror check with half the work', 'To catch copies flipped left to right, PageProof now flips your photo once and reuses it, instead of flipping every found picture and starting over.'],
  ['Hidden sites are not checked', 'Links on your hidden sites are no longer downloaded or checked, since you never see them. Show a site again and its links are checked then. Links on approved sites are checked last.'],
  ['Where the time goes', 'Settings › Is everything working? now shows how long the search sites, downloads and photo checks take on this computer, and which one is the slow part.'],
  ['A check before you save', 'Pressing Save evidence pack first checks what people forget: an empty case number or name, a page that looks blocked, your photo missing from the capture, or a wrong computer clock. If all is fine it saves straight away; if not, you see a short list with Fix buttons and Save anyway.'],
  ['Is your photo on the capture?', 'When you capture a page from Copies found, PageProof looks for your client\'s photo on the captured screens and ticks it off ("on screen 2"), or warns you before you save if it isn\'t there.'],
  ['Blocked page warning', 'If a capture shows a login wall, "page not found", "access denied", a robot check or an empty page, a red box says so straight away, with Capture again.'],
  ['Computer clock check', 'Each capture compares this computer\'s clock with the trusted timestamp. More than 2 minutes off shows on Home and Is everything working, with the Windows steps to fix it.'],
  ['Hands off during a capture', 'If you switch tabs or minimise the window mid-capture, PageProof pauses and carries on when you come back (it used to photograph the wrong tab). Scrolling the page mid-capture no longer spoils the joins.'],
  ['Closed the searching tab by mistake? It comes back', 'The pinned Keep searching tab reopens by itself and carries on, with a note on Home and a Pause button if you meant to stop. Its tab now says "leave open", and asks before closing.'],
  ['Stolen copies are protected', 'Hiding a site or account, or removing a group of picked copies, never hides or removes copies you marked Stolen.'],
  ['No more racing through by accident', 'Holding a key down gives one answer, not one after another. After 12 answers in 20 seconds PageProof offers a quick look at them, with Change on each.'],
  ['Clear notes when ticking folders', 'Ticking a year or quarter folder, or a big group folder, in Connect your photos now explains how it will be used, with Untick it and Yes, use it.'],
  ['Greyed-out buttons explain themselves', 'Point at a switched-off button to see why it is off and what to do.'],
  ['"Still online" checks removed', 'PageProof no longer revisits Stolen pages every week to see if they are still up, so no computer time is spent on it. The Still online card, Back online and Gone tags and filters are gone.'],
  ['A shorter menu', 'Five items instead of nine: Home, Copies found, Clients, Evidence and Settings. Keep searching is under Copies found, the photo tools and Verify are under Evidence, and Is everything working, hidden sites and Help are under Settings.'],
  ['Home is a list of what to do now', 'The most urgent job comes first, each with one button: a stopped search, new copies to answer, stolen copies that need a capture. When nothing needs you, it says All done.'],
  ['Pop-ups are closed before a capture', 'Cookie notices, newsletter boxes and "allow notifications" boxes are closed with the site\'s own button before the first screen, and the capture log says what was closed. Turn it off in Settings › Capturing a page.'],
  ['One row for one page', 'A page found under several addresses (its phone version, share links, tracking bits on the end) is now one copy with "+2 addresses", so you answer once.'],
  ['Needs a capture', 'Evidence › Needs a capture lists every copy you marked Stolen that has no evidence pack yet, oldest first, with a Capture button. Saving its pack takes it off the list.'],
  ['A status line at the bottom', 'Every page shows whether Drive is connected, Keep searching is running and the search sites are working. Anything stopped turns red with a Fix it button.'],
  ['Evidence library with pictures', 'Each capture shows a small picture with its case number and site. Switch to List for the old table.'],
  ['No more update notices', 'PageProof no longer checks GitHub for new versions or shows an Update button. New versions now come straight from your team lead.'],
  ['Big searches run quietly in the pinned tab', 'A search you start (New search, Daily batch, or photos picked in Your photos) now runs in the small pinned PageProof tab, the same one Keep searching uses. No new tab opens in front of you, and you can close the PageProof page while it works. To see how far it is, open All searches (or the search itself). If a search site wants a quick "are you a robot" check, a small notice pops up instead of jumping to that tab. Daily batch at its set time no longer opens a PageProof page either.'],
  ['Followers, verified and account type on social copies', 'PageProof reads each account\'s profile by itself (in a background tab of your browser, one account at a time, once a month): followers, the check mark, and what kind of account it is. The Social media tab gets Verified, Followers, Account type and Country filters, Sort by Most followers, and the Accounts list shows and sorts by them.'],
  ['Spots business accounts by itself', 'When a site doesn\'t say what kind of account it is, PageProof adds up the signs: a shop or company word, a Shop now or Contact button, an email or phone number, its own website and whether that site sells things. Two or more signs = Business (guess). A company named on Facebook\'s Page transparency, or the country in Instagram\'s and X\'s About this account, shows on the account, with ready-made business register and trademark searches.'],
  ['Every photo gets searched at least once', 'Before, older photos that were never searched could wait forever behind newer and priority photos. Now 1 in 3 searches (you can pick 1 in 4 or 1 in 2 on Keep searching) goes to a photo that was never searched, until there are none left. ⚑ High priority photos still go first. ★ Priority clients get their first searches first, then the clients take turns, newest photos first. New photos you add to Drive join by themselves.'],
  ['See what has been searched', 'Keep searching shows how many photos were searched at least once (for example 12,400 of 18,000), how many are left, the first searches this week and a "done by" date at your pace, plus a table client by client, lowest first. Photos that can\'t be searched (POOL, TIFF, HEIC, broken) are counted apart. Home has the same bar, and a note when a client reaches 100%. The weekly summary says how many photos had their first search.'],
  ['Daily batch can pick never-searched photos', 'On Keep searching › Daily batch, choose "Never searched first" to spend the whole batch on photos that have never been searched.', '4.96.10', '2026-11-30'],
  ['Social sites: only accounts can be hidden', 'A whole social site like x.com or instagram.com can no longer be hidden, only the accounts on it. Any social site you hid before shows again, with a note on Copies found.'],
  ['Keep searching starts fresh after every update', 'After an update (or Reload), the old pinned Keep searching tab could keep running old code and quietly stop searching. Now PageProof closes the old Keep searching tab and any search tabs left over from before, and opens a fresh Keep searching tab by itself. If an old tab is still around, it notices it is out of date and loads itself again.'],
  ['Reloading a big search carries on', 'Reloading the page of a running search (like the daily batch) no longer leaves its old search tabs frozen in the tab bar and opens new ones on top. The old tabs close, and the search carries on with the photos it had not finished. Photo checks of one search also no longer wait for another open search (or Keep searching) to finish its own checks, so photos move past "Checking matches" sooner.'],
  ['An answer always takes the copy off the list', 'In Copies found, pressing Stolen, Licensed, Remove, Hide site, "All N stolen" or an answer in the details panel now takes the row off the list straight away, every time. Before, a page redraw that was already under way (for example while Keep searching was running) could put the answered row back. Clicking answers quickly on several rows also works now: none is lost. Undo still brings a row back.'],
  ['Websites and Social media tabs', 'Copies found now has two tabs. On Social media each copy leads with the account that posted it, with one chip per platform, Group by account and an Accounts list. Each tab keeps its own filters.'],
  ['Stolen, Hide and Approve work per account', 'Marking a social post Stolen remembers the account: its next posts say "Marked stolen before" and come first. Hide and Approve on social posts are for that one account. A whole social site can never be hidden.'],
  ['The account, even when the link hides it', 'For Instagram /p/ links, TikTok short links and Facebook share links, PageProof follows the link, asks the site\'s public post info and reads the post page. Still missing? "Look in your browser" or paste the profile link.'],
  ['The post instead of the live preview', 'Social sites block the live page preview, so social copies show the caption, date, likes and comments with Open post and Capture buttons.'],
  ['New social sites caught', 'About 80 social sites are known. A new one (links like /@name/1234) is asked about once. Change any site in Settings › Hidden and approved sites › Social sites.'],
  ['The same account elsewhere', 'The Account tab shows the same photo posted on other platforms, accounts with the same name elsewhere, and quick links to look for the name. "Same person" joins accounts so stolen counts add up.'],
  ['Big searches keep going in the background', 'A search of many photos (like the daily batch) slowed to a stop when its page was not on screen, and Keep searching then started its one-photo searches in the middle of it. The search now keeps its own clock, so it carries on while you work in other tabs or pages, and the browser may not put it to sleep. Keep searching waits until it has really finished. If its page is closed or reloaded halfway, opening it again carries on where it stopped.'],
  ['PageProof logo on every search tab', 'Some pinned search tabs showed the Yandex or Bing picture icon instead of the PageProof logo. The logo now goes on as soon as the tab opens and stays on. Search tabs that fail now close too (they used to stay as sleeping tabs, which lost the logo); the tab button on the results page opens that page again.'],
  ['No more matches on the same press wall', 'Two different shots in front of the same sponsor wall (the same logos printed over and over) could line up on the logos and show as a copy. The photo check now looks at what lines up: if it is only logos that repeat elsewhere on the wall, it is a different photo. Compare says "Different photo, same backdrop". Copies already in your list are not changed, so remove the wrong ones once.'],
  ['Missing pictures come back by themselves', 'After moving or reinstalling PageProof, Copies found showed the logo instead of the pictures. It now rebuilds them quietly in the background while Copies found is open: your client\'s photo from Google Drive, and their copy from its picture address or, if only the page link was kept, from the picture on their page that lines up with your photo. If nothing on their page lines up, the logo stays rather than a wrong picture. found-copies.txt now also keeps each copy\'s picture address, so a future reinstall gets them straight back.'],
  ['Folder list in Connect your photos shows again', 'In step 3 of Connect your photos the list of folders had shrunk to a tiny faint box, so there was nothing to tick. It is back to full size. And choosing the same top folder again (after a reinstall) now keeps the folders you had ticked instead of starting over. Pages also no longer wait for you to click somewhere else before showing what changed after you tick a box.'],
  ['Compare spots AI edits', 'After lining up, Compare draws a green line round the part that is your photo and tints red what was added or redrawn (a new object, changed faces, a headline). Turn it off with Show changes. Heavily edited copies get their own verdict, "Same photo, heavily edited", and the big number then only judges the part that was not painted over.'],
  ['Compare one face at a time', 'In Compare, click Pick a spot, then click a face or detail (or drag a box round it). PageProof cuts it from both pictures and scores it on its own, and says if it moved. Every spot goes in the PDF.'],
  ['Which shot did they use?', 'Took many shots of one scene? In Compare, click Check nearby shots and pick them all. PageProof lines each one up with the copy and puts the best one in box 1, or says when two are too close to call.'],
  ['A calmer details panel', 'The copy details panel now shows the pictures first, then a short "Look at these" list with only the things that need you. Everything else sits in four small tabs: Summary, Their page, Claim and Site. Stolen, Licensed, Remove, Skip and Undo stay pinned at the bottom, and Approve site and Hide site are in the More menu.'],
  ['Slide between the two pictures', 'Under the pictures, pick Side by side, Slider (drag across to compare) or Their page (a live look at their page). PageProof remembers your choice.'],
  ['Copies found at a glance', 'Number tiles at the top (New, Found today, Suspicious sites, Back online, Published in the last 3 months) filter the list with one click. Group, Found, Match and Sort are now small dropdowns on one line, and the other quick filters are under Filters.'],
  ['New columns, your choice', 'Rows now show a coloured Lines up bar, the Client, and a Damages column (Statutory, Register by a date, or Actual only). Small icons replace the coloured warning tags; hover one to read it. Pick the columns you want from the Columns menu. Group headings stay at the top while you scroll.'],
  ['Hidden countries work again', 'Copies from countries you hide (like France or Lithuania) are hidden again, and the Country column shows the country from the web address ending (.fr, .lt, .com.tr). Endings used all over the world, like .com, .io, .co, .tv, .me and .ai, never count as a country.'],
  ['The side panel shows again', 'The PageProof side panel (beside the page in Chrome and Edge) opened empty, because it borrowed a name from the main page\'s left menu and was slid out of sight on narrow screens. It now shows Capture this page, Photos on this page and Copies found again. If it ever can\'t load, it says why instead of staying blank.'],
  ['Home lines up', 'The boxes on Home now sit in the same three columns as the three big cards at the top, so every edge lines up. On a narrow window they stack in one column.'],
  ['One PageProof folder', 'PageProof can now live in the same folder as your saved work: the program goes in Documents › PageProof › Install, and your finds, settings and lists stay in Documents › PageProof. PageProof never writes inside Install, and it refuses that folder if you pick it by mistake. From this version PageProof also keeps the same ID wherever its folder is, so moving or reinstalling it no longer loses what is stored in the browser.'],
  ['Symbols in the right-click menu', 'Every PageProof item in the right-click menu now starts with a small symbol, like 📸 Capture this page or 🔍 Find copies of it, so you can tell them apart at a glance.'],
  ['A red dot instead of a number', 'The PageProof icon in the toolbar now shows a small red dot in its top-right corner when new copies are waiting, so the logo stays visible. Hover the icon to see how many.'],
  ['PageProof fills wide screens', 'Every page now uses the whole window. On a big screen the copy details panel is wider, the pictures on each Copies found row are bigger, each row shows Lines up, Use, Country and Found in lined-up columns, and Home spreads into three columns.'],
  ['Capture a copy, get the match report too', 'When you capture a copy\'s page from Copies found and save the evidence pack, the Evidence report PDF (the match PageProof found, side by side, with its Match ID) is saved next to it as its own file, with the same case number.'],
  ['Hover preview no longer gets stuck', 'The picture that pops up when you hover a row now always goes away when you move off it, scroll, click or change page.'],
  ['Keep searching lives in a pinned tab', 'No more separate window or taskbar icon: Keep searching now runs in a small pinned PageProof tab that stays awake and closes with the browser. If you close that tab, Home and Keep searching show "Keep searching is stopped" with a Start it again button.'],
  ['The Keep searching window closes with the browser', 'When you close your last browser window, the small Keep searching window closes too, so nothing is left in the taskbar. It opens again, minimised, with your next browser window.'],
  ['Search tabs show the PageProof logo', 'The small pinned Google Lens, Yandex and Bing tabs now show the PageProof logo and name, so they are easy to tell apart from your own tabs. The red Google Drive bar also clears the moment you press Allow.'],
  ['A rule check before you mark Stolen', 'Pick what kind of site it is (company, church, public university, person, user-posted article and more). PageProof stops and asks before marking Stolen on uses that usually can\'t be pursued, like YouTube embeds or embeds from outside the U.S. You can still go ahead, or Remove it instead.'],
  ['Their page, read for you', 'The copy details now show the photo credit next to the picture on their page, signs it was on purpose (prices, Add to cart, ads), the date first published (from the photo\'s file name), a damages hint, and a Ready for legal checklist. The Evidence report gets a new "About this use" box.'],
  ['Research steps on Who\'s behind this site', 'A 12-step tick list (their pages, site owners, Justia, USPTO, OpenCorporates, state and Delaware business search, WHOIS, the Wayback Machine, court records, Google, LinkedIn). Your ticks are kept per site.'],
  ['Save as Breaking News photo', 'Right-click a newspaper photo › PageProof › Save as Breaking News photo. It names the file the firm\'s way (11.23.26_Subject_Lastname.jpg, with POOL for pool photos) and checks it against that photographer\'s photos first: New, or Recycled with the earlier file name.'],
  ['POOL photos are not searched', 'Photos with _POOL_ in their name are shared with other papers, so Keep searching skips them. They show a "POOL, not searched" tag.'],
  ['Reconnect your folders after an update', 'The first time you open PageProof after an update, it checks your Google Drive photos folder and Documents › PageProof first, with an Allow or Pick again button right there if the browser needs one.'],
  ['When Google Drive isn\'t answering, PageProof says why', 'The red bar now shows what Drive actually answered, and has a "Pick the photos folder again" button. Pick the same top folder as before: your ticked folders and photos stay.'],
  ['Pages open fast again', 'Pages no longer wait for Google Drive. PageProof checks Drive in the background by asking for one of your ticked folders (not the whole shared drive list, which can take a minute), and only shows "Google Drive isn\'t answering" when it really doesn\'t answer.'],
  ['Pages open even when Google Drive is stuck', 'When Google Drive for desktop stopped answering, Home, Copies found, Clients and photos, Keep searching and Settings stayed blank while they waited for it. Now they wait 8 seconds at most, then open with a red "Google Drive isn\'t answering" bar and a Try again button.'],
  ['Main page and update notice fixed', 'The main PageProof page could stay blank (only the top bar showed) while your browser was slow to answer a question about your folders. It now always opens within a few seconds. The toolbar menu no longer offers an update to the version you already have.'],
  ['Your Drive photos: read only, double-checked', 'PageProof only ever reads your Google Drive photos. It never changes, moves, renames, deletes or adds anything there. Now it also refuses to use a folder inside your photos for its own lists, and the search sites get a clean copy of each photo with no hidden data and a plain name (photo.jpg).'],
  ['Finding copies is faster and steadier', 'The photo check is about a third faster on copies and almost twice as fast on the many different photos a search turns up, with the same answers. On slower computers, good checks are no longer stopped and shown as "Can\'t check". The hourly look for new photos only opens this and last quarter\'s folders again, also inside a folder that holds several clients. Keep searching no longer tries photos that are not due yet, and its small window no longer opens and closes by itself during the weekly folder check.'],
  ['Capture page: a proof checklist and two clear steps', 'The Capture page shows four green ticks as the proof is made (whole page, pictures, fingerprints, trusted timestamps), then step 1 Case details and step 2 Save. Every button is still there.'],
  ['One at a time matches Copies found', 'A progress bar, Undo, big Stolen / Licensed / Remove / Skip buttons, the page link in view, and Their page on the right. Compare, Evidence report, Capture and Approve site sit underneath.'],
  ['Dark mode all the way through, with matching icons', 'Inspect, Compare, Markup, Convert and New search are now dark inside as well, not only their side panels. Their buttons use the same line icons as the rest of PageProof.'],
  ['See the space PageProof uses', 'Settings › Is everything working? shows what takes room and lets you free some. Copies you marked Stolen are never deleted there.'],
  ['Keyboard help and bigger text', 'Press ? for every key. New keys in Copies found: up and down arrows move between copies, Enter opens one, / jumps to the search box. Settings › Text size makes everything bigger.'],
  ['Every page double-checked', 'The older tools (Inspect, Compare, Markup, Convert, Verify, New search) now match the new look, in light and dark. PageProof no longer squashes into a thin strip in a narrow window. One blue to match the shield, and old menu names are gone from page titles.'],
  ['No more false "100% lines up"', 'The photo check could shrink a found picture to a dot and call two different photos a 100% match. It now needs a real shared area. Wrong matches it had let in, that you had not answered yet, were moved to Removed.'],
  ['A new look', 'A shorter menu, a search box and Undo at the top, a Tools page for everything else, and a new shield logo. Nothing was taken away: Tools has every older page.'],
  ['Answer right on the row', 'Copies found has Stolen, Licensed and Remove on every row, with the page link in view. The ⋯ menu has Approve site, Hide site, Compare, Evidence report and Capture.'],
  ['Quick filters', 'One-click chips (Back online, Repeat offenders, Suspicious sites and more), plus Found (today, this week, this month), Match (exact, strong, loose) and the photo\'s year and quarter.'],
  ['Many copies on one site fold up', 'The first shows, the rest wait under "N more from this site", with buttons to answer them all in one go. After Stolen, PageProof offers the same article on sister sites.'],
  ['A picture of their page', 'The details panel shows their page in a small window and keeps one small picture of it (about 30 KB), so it is there next time. Untick "Show pages by themselves" to load it only when you ask.'],
  ['Their picture is kept when found', 'PageProof saves their copy of the photo (up to 4 MB) with its fingerprint the moment it is found, in case they take it down. It is deleted a week after you remove a copy.'],
  ['Undo list', 'The ▾ next to Undo lists your last ten answers. Take back any one of them, not only the last.'],
  ['Most copied photos', 'Home shows the photos with the most copies. Click one to see all of its copies.'],
  ['Told when there is an update', 'PageProof tells you when a newer version is out. Settings › Is everything working? has the download button and the three steps.'],
  ['Is everything working?', 'Green, yellow and red lights for Google Drive, Keep searching, each search site and your backup. "Copy details for support" copies numbers only, never names.'],
  ['A broken search site is spotted', 'If Google, Yandex or Bing suddenly gives nothing for many photos in a row, PageProof rests it, tells you, and does not count those empty results against your photos.'],
  ['Skipped photos', 'Find copies › Skipped photos lists every photo that could not be searched, with the reason and a Try again button.'],
  ['Repeat offenders first', 'A new copy on a site (or site owner) you already marked Stolen gets a "stolen before" badge and comes first in Review.'],
  ['Approve a site', 'In a copy\'s panel, Approve site lets a site use one client\'s photos or every client\'s. Its copies are marked Licensed by themselves from then on.'],
  ['Lighter and faster', 'Preview pictures now live in their own small store, so big lists use far less memory.'],
  ['Find copies, all day', 'Connect the shared Google Drive once. Keep searching then looks for copies of your clients\' photos one at a time, gently, and the daily batch runs a bigger batch.'],
  ['All copies found', 'Every copy in one list: group by client, photo, site or site owner, filter by how it\'s used, suspicious sites or credit removed, and hover for a quick side-by-side.'],
  ['Answer and move on', 'Stolen, Licensed, Remove or Skip opens the next copy. Every answer can be undone (U or Ctrl+Z).'],
  ['Registration numbers and Drive paths', 'Each copy shows the VA or application number found in the folders, and the exact Drive path of your client\'s photo.'],
  ['Evidence report', 'One PDF per copy, with both photos, the match check, hidden data compared and fingerprints. The case number is asked when you save.'],
  ['Site owners and Who\'s behind this site', 'Sites run by one company are put together, and each site is read for names, contacts and domain facts.'],
  ['Weekly summary', 'What was searched, found and marked each week, as a page or a PDF.'],
  ['A new home for everything', 'One PageProof page with the menu on the left: Collect evidence, Look closer, Keep and prove.'],
  ['Light and dark', 'Switch at the top right. Both are softer on the eyes. Reports always print white.'],
  ['New toolbar menu and side panel', 'Capture is the big button. Keep PageProof open beside any website.'],
  ['Tidier right-click menu', 'One PageProof item with Inspect, Find copies (Google Lens, Yandex, Bing or all three), Save biggest copy and Capture.'],
  ['Hidden and approved sites page', 'Search thousands of hidden sites, filter by kind, and bring any back with one click.'],
  ['Your computer', 'PageProof checks how strong your computer is and sets its own limits.'],
  ['Hover help', 'Hover a word with a dotted underline to see what it means.'],
  ['Batch capture removed', 'It wasn\'t reliable. Capture pages one at a time from the icon or the right-click menu.'],
];
// After every update: reconnect the folders first (the browser can lose its permission or its
// link to a folder when PageProof is replaced). the chosen idea, 4.3.7.
V.reconnect = async () => {
  const rc = state.rc || {};
  const row = (title, what, st, btns) => {
    const look = st === 'ok' ? ['ok', 'Connected'] : st === 'checking' ? ['grey', 'Checking…'] : st === 'none' ? ['grey', 'Not set up'] : st === 'offline' ? ['bad', 'Not answering'] : ['bad', 'Needs you'];
    return `<div class="row" style="gap:14px;align-items:flex-start;padding:14px 0;border-bottom:1px solid var(--line)"><div style="flex:1 1 260px;min-width:0"><b>${title}</b><div class="muted" style="font-size:14px">${what}</div></div><span class="tag ${look[0]}">${look[1]}</span>${st === 'ok' || st === 'checking' ? '' : btns}</div>`;
  };
  const d = rc.drive || 'checking', o = rc.docs || 'checking';
  // 4.95: "not answering" is almost always Drive for desktop still starting (or stuck), not a lost
  // folder. So Try again comes first (and runs by itself every 20 seconds); picking the folder
  // again is only the second choice.
  const driveRow = row('Your photos on Google Drive', d === 'prompt' ? 'Your browser wants one click before PageProof may read the photos again.' : d === 'offline' ? 'Google Drive isn\'t answering yet. It\'s usually Drive for desktop still starting: PageProof tries again every 20 seconds. Only if it keeps failing, pick the same top folder as before (for example H:\\Shared drives). Your ticked folders and photos stay.' + (rc.why ? '<br><span class="mono" style="font-size:13px">' + esc(rc.why) + '</span>' : '') : 'PageProof only ever reads this folder.',
    d, d === 'prompt' ? '<button class="btn primary" data-act="driveallow">Allow</button>' : d === 'offline' ? '<button class="btn primary" data-act="driveretry">Try again</button><button class="btn" data-act="drivepick">Pick the folder again</button>' : '<button class="btn primary" data-act="drivepick">Pick the folder again</button>');
  const docsRow = row('Documents › PageProof', o === 'prompt' ? 'Your browser wants one click before PageProof may save its lists and backup there.' : o === 'none' ? 'Where PageProof keeps its lists and a backup of your settings. Pick (or make) a PageProof folder in Documents.' : 'Lists of hidden and approved sites, and a backup of your settings.',
    o, o === 'prompt' ? '<button class="btn primary" data-act="docsallow">Allow</button>' : '<button class="btn primary" data-act="docschoose">Pick folder</button>');
  const done = d === 'ok' && (o === 'ok' || o === 'none');
  const updated = rc.cause === 'update' || (rc.verSeen != null && rc.verSeen !== VERSION);
  const sub = updated ? 'PageProof was updated to ' + VERSION + '. Browsers ask again for the folders after an update, so this is checked first.'
    : rc.cause === 'restart' ? 'Your browser started again, so it asks once more before PageProof may read your folders.'
    : 'Your browser asks again when every PageProof tab was closed for a moment.';
  return `${head('Settings', 'Reconnect your folders', sub)}
  <section class="card pad">${driveRow}${docsRow}
    <div class="row" style="margin-top:16px;gap:10px">${done ? `<b style="color:var(--ok)">All connected.</b>` : ''}<button class="btn${done ? ' primary' : ''}" style="margin-left:auto" data-act="rcdone">${done ? 'Continue' : 'Skip for now'}</button></div></section>
  ${rcEveryVisit(rc)}`;
};
// 4.95 ("Drive constantly needs to be allowed"): the browser's own box has a choice that
// stops the asking for good. A picture of that box, with the choice to press marked.
function rcEveryVisit(rc) {
  const n = rc.asked7 || 0;
  const kept = rc.kept ? 'Your browser remembered it by itself after the last ' + (rc.kept.after === 'update' ? 'update' : 'restart') + ' (' + new Date(rc.kept.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + '), so “Allow on every visit” is on.' : '';
  const btn = (t, on) => `<span style="display:inline-block;padding:7px 14px;border-radius:18px;font-size:13px;${on ? 'background:#0B57D0;color:#fff;outline:3px solid #F59E0B;outline-offset:3px;font-weight:600' : 'border:1px solid #C4C7C5;color:#0B57D0;background:#fff'}">${t}</span>`;
  return `<section class="card pad" style="margin-top:16px"><h3 style="margin:0 0 6px">Stop the asking: pick “Allow on every visit”</h3>
    <p class="muted" style="font-size:14px;margin:0 0 12px">When you press Allow, your browser shows a small box at the top of the page. It looks something like this. Pick the middle choice, <b>Allow on every visit</b>, and it stops asking after updates and restarts. (“Allow this time” only lasts until every PageProof tab closes.)</p>
    <div aria-hidden="true" style="max-width:420px;border-radius:12px;background:#fff;color:#1F1F1F;box-shadow:0 2px 10px rgba(0,0,0,.25);padding:16px 18px;font-family:'Segoe UI',system-ui,sans-serif">
      <div style="font-size:14px;margin-bottom:6px"><b>PageProof</b> wants to view files</div>
      <div style="font-size:13px;color:#444;margin-bottom:14px">📁 Shared drives</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${btn('Allow this time')}${btn('Allow on every visit', 1)}${btn('Don\'t allow')}</div>
    </div>
    <p class="muted" style="font-size:13px;margin:12px 0 0">${kept || ((n ? 'Your browser asked ' + n + ' time' + (n === 1 ? '' : 's') + ' in the last 7 days. ' : '') + 'If the box has no “Allow on every visit”, your browser stopped offering it after the box was closed without a choice a few times. Ask for help to reset it.')}</p></section>`;
}
V.reconnect.after = async () => {
  if (state.rcBusy) return;
  state.rcBusy = true;
  try {
    const was = JSON.stringify(state.rc || {});
    const dr = (await FC.drive()).done ? await FC.driveStateSoft(true) : 'none';
    const docs = await RS_DOCS.state();
    const m = await api.storage.local.get(['fcDriveWhy', 'fcNeedsAllowWhy', 'fcAllowLog', 'fcAllowKept', 'ppReconnectVer']);
    const why = dr === 'offline' ? ((m.fcDriveWhy || {}).why || '') : '';
    const asked7 = (m.fcAllowLog || []).filter(e => e.lost && Date.now() - e.at < 7 * 86400000).length;
    state.rc = { drive: dr === 'granted' ? 'ok' : dr, docs: docs === 'granted' ? 'ok' : docs, why, cause: m.fcNeedsAllowWhy || '', asked7, kept: m.fcAllowKept || null, verSeen: m.ppReconnectVer || '' };
    if (dr === 'granted') api.storage.local.set({ fcNeedsAllow: 0 }).catch(() => {});
    if (JSON.stringify(state.rc) !== was && state.shown === 'reconnect') render(true);
    // Drive not answering yet: look again in 20 seconds while this page is open.
    clearTimeout(state.rcRetry);
    if (dr === 'offline') state.rcRetry = setTimeout(() => { if (state.shown === 'reconnect') V.reconnect.after(); }, 20000);
  } finally { state.rcBusy = false; }
};
// What's new and Help and about are drawn in ui/pp-settings.js (calm look).

// =====================================================================================
// First-time setup (opens by itself after installing)
// =====================================================================================
// 4.56 (picks): one setup for everything. The photo folder steps of Connect your photos
// (fc-photos.js) are part of it now, after a picture of how the folders should look, and the
// computer step says plainly what this computer can do. A step can carry:
//   .wide   a wider card          .pick / .check   the folder-ticking / folder-check step
//   .next   runs before moving on (false = stay)   .nextLabel   the main button's words
//   .photos one of the photo steps ("Skip photos for now" jumps to the last step)
const SETUP = [
  async () => `<h2 style="font-size:20px">Welcome to PageProof</h2>
    <p class="muted" style="margin:0">A few quick steps. You can change everything later in Settings.</p>
    <label class="field" for="suName">Your name<input id="suName" placeholder="For example, Alex" value="${esc(await getName())}"></label>
    <p class="faint" style="margin:0;font-size:13px">It goes on every evidence pack and report as "Collected by".</p>`,
  async () => { const s = await RS_DOCS.state(); return `<h2 style="font-size:20px">Where should PageProof keep its lists?</h2>
    <p class="muted" style="margin:0">Your hidden sites, copies found and settings are kept as small text files in Documents › PageProof, so they survive updates and reinstalls.</p>
    ${s === 'granted' ? `<span class="tag ok" style="align-self:flex-start">${ic('check', 13, 3)} Folder ready</span>${(state.backup = await FC.readBackup()) ? `<div class="banner info" style="padding:10px 12px"><span style="flex:1;font-size:14px"><b>Found your PageProof settings from ${fmtDate(state.backup.saved)}</b><br><span class="muted">Your name, clients, flags, countries shown and copies found. Bring them back?</span></span><button class="btn primary" data-act="surestore">Bring them back</button></div>` : ''}` : s === 'prompt' ? `<button class="btn primary" style="align-self:flex-start" data-act="docsallow">Allow PageProof to use it</button>` : `<button class="btn primary" style="align-self:flex-start" data-act="docschoose">Pick Documents</button><span class="faint" style="font-size:13px">In the window that opens, click Documents, then Select Folder. If Chrome says it can't use Documents, make a new folder called PageProof inside it and pick that.</span>`}`; },
  // 4.101.x (Ben): Google Drive for desktop comes right after Documents, before any step that
  // picks a Google Drive folder (Back up and share, Pick your clients): without it, Google Drive
  // and Shared drives aren't in the folder window at all. The browser can't look at drive letters
  // by itself, so "Check that Drive is installed" opens the folder window once: picking Google
  // Drive (or My Drive / Shared drives) passes; anything else says "Install Google Drive first".
  Object.assign(async () => {
    const ok = await suDriveSeen();
    return `<h2 style="font-size:20px">Install Google Drive for desktop</h2>
    <p class="muted" style="margin:0">Do this first. The next steps pick folders in Google Drive (your backup and your clients' photos), and those folders only show up on this computer once Drive for desktop is installed and signed in.</p>
    ${(await csBody(0, () => '')).replace(/<h2>1\. Install Google Drive for desktop<\/h2>\s*<p[^]*?<\/p>/, '<b>1. Install it</b>').replace(/<div class="banner info"[^]*?<\/div>/, '')}
    ${(await csBody(1, () => '')).replace(/<h2>2\. Set Drive to stream files<\/h2>/, '<b style="margin-top:6px">2. Set it to stream files</b>')}
    <div class="ppchk" id="suDrive"><div class="row"><b>3. Check that Drive is installed</b>${ok ? `<span class="tag ok" style="margin-left:auto">${ic('check', 13, 3)} Google Drive found${ok.label ? ' (' + esc(ok.label) + ')' : ''}</span>` : ''}</div>
      ${ok ? '<span class="muted" style="font-size:14px">All set. Click Next.</span>' : `<span class="muted" style="font-size:14px">Press the button. In the window that opens, click <b>Google Drive</b> on the left (${PP_OS.mac ? 'under <b>Locations</b>' : 'it has a drive letter, usually <b>G:</b> or <b>H:</b>'}), then <b>${PP_OS.select}</b>. PageProof only looks at the folder names, nothing is read or changed. If the browser asks, press <b>View files</b> (or Allow).</span>
      <div class="row" style="gap:8px"><button class="btn primary" data-act="sudrive">${ic('files', 16)} Check that Drive is installed</button></div>`}
      ${state.suDriveErr ? `<div class="banner bad" role="alert" style="padding:10px 12px;margin:0;font-size:14px"><span>${state.suDriveErr}</span></div>` : ''}</div>`;
  }, { wide: true, drive: true, extra: '<button class="btn ghost" data-act="setup" data-v="skipdrive" title="Backups and your clients\' photos need Google Drive. You can connect them later from Home.">Skip Google Drive for now</button>', next: async () => {
    if (await suDriveSeen()) return true;
    state.suDriveErr = '<b>Install Google Drive first.</b> Follow steps 1 and 2 above, then press Check that Drive is installed. Only capturing pages? Press Skip Google Drive for now.';
    return false;
  } }),
  Object.assign(async () => {
    const h = await ppHardware(), L = h.limits, me = h.level;
    const card = lv => { const x = ppHwLimits(lv, 8, 16), y = lv === me ? L : x;
      return `<div class="hwlv${lv === me ? ' me' : ''}"><div class="row" style="gap:6px"><b style="font-size:16px">${lv}</b>${lv === me ? '<span class="tag ok">This computer</span>' : ''}</div>
        <span class="faint" style="font-size:13px">${lv === 'Light' ? 'Under 4 cores or under 4 GB' : lv === 'Normal' ? '4+ cores and 4+ GB' : '8+ cores and 8+ GB'}</span>
        <dl><dt>Photo checks</dt><dd>${y.checks}</dd><dt>Search tabs</dt><dd>${y.tabs}</dd><dt>Fastest pace</dt><dd>${y.pace}</dd><dt>Daily batch</dt><dd>${y.fifty.replace('about ', '~')}</dd></dl></div>`; };
    return `<h2 style="font-size:20px">What this computer can do</h2>
    <p class="muted" style="margin:0">PageProof checked this computer so searching never slows down your other work. Nothing to do here.</p>
    <div class="ofacts"><div class="ofact"><span>Processor</span><b>${h.cores} cores</b></div><div class="ofact"><span>Memory</span><b>${h.memGB} GB</b></div>${h.freeGB !== null ? `<div class="ofact"><span>Free right now</span><b>${h.freeGB} GB</b></div>` : `<div class="ofact"><span>System</span><b>${esc(h.system)}</b></div>`}<div class="ofact"><span>Level</span><b style="color:var(--accent)">${me}${h.choice !== 'auto' ? ' (picked by hand)' : ''}</b></div></div>
    <b style="margin-top:4px">What that means</b>
    <div class="hwlim">
      <div><b>${L.checks}</b><span>photo ${L.checks > 1 ? 'checks' : 'check'} at once</span></div>
      <div><b>${L.tabs}</b><span>search ${L.tabs > 1 ? 'tabs' : 'tab'} at once</span></div>
      <div><b>${L.pace}</b><span>fastest search pace</span></div>
      <div><b>${L.fifty.replace('about ', '~')}</b><span>for the daily batch</span></div></div>
    <span class="muted" style="font-size:14px">PageProof uses ${L.ram} of memory while searching. One processor core is always left free for you.</span>
    <b style="margin-top:4px">How it compares</b>
    <div class="hwlvs">${['Light', 'Normal', 'Strong'].map(card).join('')}</div>
    <div class="banner info" style="padding:10px 12px;font-size:14px"><span><b>It slows down by itself</b> when the memory is almost full or a laptop battery is under 30%. <b>It never</b> searches Google, Yandex or Bing faster than is safe, on any computer, so you don't get robot checks.</span></div>
    <label class="field" style="max-width:360px">Change the level by hand (most people leave this)<select data-act="suhw">${[['auto', `Let PageProof decide (${h.auto})`], ['Light', 'Light: older or busy computer'], ['Normal', 'Normal'], ['Strong', 'Strong: fast computer']].map(([k, l]) => `<option value="${k}" ${h.choice === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
  }, { wide: true }),
  Object.assign(async () => `<h2 style="font-size:20px">How your photo folders should look</h2>
    <p class="muted" style="margin:0">PageProof works out each client, the year and the registration number from the folder names in the shared Google Drive. Set them up like this and it all works by itself. Other layouts still work; this is just the easiest.</p>
    ${ppFolderGuide()}`, { wide: true, photos: true, nextLabel: 'Got it' }),
  Object.assign(async () => (await csBody(2, () => '')).replace(/<h2>3\. Pick your clients<\/h2>/, '<h2 style="font-size:20px">Pick your clients</h2>'),
    { wide: true, photos: true, pick: true, next: async () => {
      if (!(state.csPick || new Set()).size && !(await FC.extraHandles()).length) { toast('Tick at least one client folder, or press Skip photos for now.'); return false; }
      return ACTS.cssave('quiet');
    } }),
  Object.assign(async () => (await csBody(3, () => '')).replace(/<h2>4\. Check your folders and start<\/h2>/, '<h2 style="font-size:20px">Checking your folders</h2>'),
    { wide: true, photos: true, check: true, nextLabel: 'Start searching', next: async () => {
      if (!(state.csClients || []).some(c => c.searching)) { toast('No clients ticked. Go back, or press Skip photos for now.'); return false; }
      await ACTS.csstart('setup'); return true;
    } }),
  async () => `<div style="text-align:center;display:flex;flex-direction:column;gap:10px;align-items:center"><span class="tag ok" style="font-size:14px;padding:4px 12px">✓ You're set</span><h2 style="font-size:20px">Two things to keep it handy</h2></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">
      <div class="card pad" style="display:flex;flex-direction:column;gap:6px"><b>1. Pin the icon</b><span class="muted" style="font-size:14px">Click the jigsaw piece next to the address bar, then the pin beside PageProof.</span></div>
      <div class="card pad" style="display:flex;flex-direction:column;gap:6px"><b>2. Capture in one key press</b><span class="muted" style="font-size:14px">Alt+Shift+P captures the page you're on straight away.</span></div>
    </div>
    ${(await FC.drive()).done ? '' : '<p class="faint" style="margin:0;font-size:13px;text-align:center">Photos not connected yet. Home has a Connect them button whenever you\'re ready.</p>'}`
];
// Has Google Drive for desktop been seen on this computer? Yes once the check above passed, or
// when a Google Drive folder (photos or backup) is already linked, for example after a reinstall.
async function suDriveSeen() {
  const s = (await api.storage.local.get('ppDriveSeen')).ppDriveSeen;
  if (s) return s;
  try { if ((await FC.drive()).done || await FC.rootHandle()) return { label: '' }; } catch (e) { /* not linked */ }
  return null;
}
// Does a picked folder look like Google Drive for desktop? Its drive (holds My Drive or Shared
// drives), or one of those two folders, or a folder inside a shared drive's own list.
const SU_DRIVE_NAMES = /^(my drive|shared drives|google drive|other computers)$/i;
async function suLooksLikeDrive(dir) {
  if (SU_DRIVE_NAMES.test(dir.name)) return true;
  try {
    const seen = await RS_LATE((async () => { let n = 0; for await (const [name, h] of dir.entries()) { if (h.kind === 'directory' && /^(my drive|shared drives)$/i.test(name)) return true; if (++n > 400) break; } return false; })().catch(() => false), 8000, false);
    return !!seen;
  } catch (e) { return false; }
}
ACTS.sudrive = async () => {
  let dir;
  try { dir = await window.showDirectoryPicker({ id: 'pageproof-drivecheck', mode: 'read' }); }
  catch (e) { if (e && e.name === 'AbortError') { state.suDriveErr = 'No folder picked. Don\'t see <b>Google Drive</b> on the left of the folder window? Then it isn\'t installed yet: <b>install Google Drive first</b> (step 1), sign in, and try again.'; return render(true); } state.suDriveErr = 'The browser didn\'t open that folder (' + esc(e && e.message || e) + '). Pick <b>Google Drive</b> itself, the drive with My Drive and Shared drives inside.'; return render(true); }
  if (await suLooksLikeDrive(dir)) {
    state.suDriveErr = '';
    await api.storage.local.set({ ppDriveSeen: { at: Date.now(), label: /^google ?drive($|-)/i.test(dir.name) ? '' : dir.name } });
    toast('Google Drive for desktop is installed');
  } else {
    state.suDriveErr = `<b>Install Google Drive first.</b> "${esc(dir.name)}" isn't Google Drive: it has no My Drive or Shared drives inside. If there is no <b>Google Drive</b> in the folder window, Drive for desktop isn't installed or signed in yet (steps 1 and 2).`;
  }
  render(true);
};
V.setup = async () => {
  const step = SETUP[state.setup], n = SETUP.length, last = state.setup === n - 1;
  const body = await step();
  return `${head('Welcome', 'First-time setup', '')}
  <div class="desk"><section class="card pad wiz${step.wide ? ' wide' : ''}" style="display:flex;flex-direction:column;gap:14px;padding:28px">
    <div class="wdots" aria-hidden="true">${SETUP.map((_, i) => `<i class="${i <= state.setup ? 'on' : ''}"></i>`).join('')}</div>
    ${last ? '' : `<div class="eyebrow" style="margin:0">Step ${state.setup + 1} of ${n}${step.photos ? ' · Your clients\' photos' : ''}</div>`}
    ${body}
    <div class="row" style="gap:8px;margin-top:6px">${state.setup > 0 ? '<button class="btn" data-act="setup" data-v="-1">Back</button>' : ''}${step.photos ? '<button class="btn ghost" data-act="setup" data-v="skipphotos" title="Only capturing pages? You can connect the photos later from Home.">Skip photos for now</button>' : ''}${step.extra || ''}<button class="btn primary" style="margin-left:auto" data-act="setup" data-v="${last ? 'done' : '1'}">${state.setup === 0 ? 'Start' : last ? 'Open PageProof' : step.nextLabel || 'Next'}</button></div>
  </section></div>`;
};
V.setup.noAutoRedraw = true;

// =====================================================================================
// The tour
// =====================================================================================
const TOUR = [
  ['home', 'Home', 'Your jobs for today, most urgent first, each with one button. When nothing needs you, it says All done.'],
  ['found', 'Copies found', 'Everything PageProof has found for your clients. The number shows new ones. Keep searching, Watching and Site owners live here too.'],
  ['clients', 'Clients', 'Pick which clients you search for, star the ones that matter most, flag photos, and see registrations and skipped photos.'],
  ['library', 'Evidence', 'Every capture and evidence report, an overview of your captures, and the weekly summary.'],
  ['tools', 'Tools', 'Inspect a photo, compare two photos, mark up a copy, convert files and verify an evidence pack.'],
  ['settings', 'Settings', 'Your name and the look, how searching runs, site lists, backups and team, Health, and Help.'],
]
function drawTour() {
  document.querySelectorAll('.tourring,.tourtip').forEach(x => x.remove());
  ppSideHold(state.tour >= 0);
  if (state.tour < 0) return;
  const [href, t, d] = TOUR[state.tour];
  const el = document.querySelector(`#side a[href="#${href}"]`);
  const r = el && el.offsetParent !== null ? el.getBoundingClientRect() : null;
  const ring = document.createElement('div'); ring.className = 'tourring';
  if (r && r.width) ring.style.cssText = `left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px`;
  else ring.style.cssText = 'left:50%;top:40%;width:0;height:0';
  const tip = document.createElement('div'); tip.className = 'tourtip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-label', 'Tour');
  tip.innerHTML = `<span class="faint" style="font-size:12px">${state.tour + 1} of ${TOUR.length}</span><b style="font-size:16px">${t}</b><span class="muted" style="font-size:14px">${d}</span>
    <div class="row" style="gap:6px;margin-top:4px"><button class="btn ghost" data-act="tourend" style="min-height:34px">Skip</button>${state.tour > 0 ? '<button class="btn" data-act="tourback" style="min-height:34px;margin-left:auto">Back</button>' : ''}<button class="btn primary" data-act="tournext" style="min-height:34px;${state.tour > 0 ? '' : 'margin-left:auto'}">${state.tour < TOUR.length - 1 ? 'Next' : 'Done'}</button></div>`;
  document.body.append(ring, tip);
  const W = tip.offsetWidth, H = tip.offsetHeight;
  let x, y;
  if (r && r.width) { x = r.right + 18; y = r.top; if (x + W > innerWidth - 12) { x = Math.max(12, Math.min(r.left, innerWidth - W - 12)); y = r.bottom + 14; } if (y + H > innerHeight - 12) y = Math.max(12, r.top - H - 14); }
  else { x = (innerWidth - W) / 2; y = (innerHeight - H) / 2; }
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
  if (innerWidth < 900) document.getElementById('side').classList.add('open');
}

// =====================================================================================
// Buttons
// =====================================================================================
async function openCapture(id) {
  const rec = await PP_DB.get(id).catch(() => null);
  if (!rec) return toast('This capture is no longer in the browser. Look for its evidence pack in your Downloads.');
  api.tabs.create({ url: api.runtime.getURL('viewer.html?id=' + encodeURIComponent(id)) });
}
async function act(a, v, el) {
  if (a === 'tour') { state.tour = 0; if (route() !== 'home') location.hash = 'home'; else drawTour(); }
  else if (a === 'tournext') { state.tour = state.tour < TOUR.length - 1 ? state.tour + 1 : -1; drawTour(); if (state.tour < 0) { api.storage.local.set({ ppTourDone: true }); document.getElementById('side').classList.remove('open'); } }
  else if (a === 'tourback') { state.tour = Math.max(0, state.tour - 1); drawTour(); }
  else if (a === 'tourend') { state.tour = -1; drawTour(); api.storage.local.set({ ppTourDone: true }); document.getElementById('side').classList.remove('open'); }
  else if (a === 'opencap') openCapture(v);
  else if (a === 'capturelast') {
    const t = await lastWebTab();
    if (!t) return toast('Open the web page you want in another tab first.');
    await api.tabs.update(t.id, { active: true });
    api.runtime.sendMessage({ type: 'captureTab', tabId: t.id, src: 'app' });
  }
  else if (a === 'libcsv') libCsv();
  else if (a === 'shortcuts') api.tabs.create({ url: /Edg\//.test(navigator.userAgent) ? 'edge://extensions/shortcuts' : 'chrome://extensions/shortcuts' });
  else if (a === 'docschoose') { try { await RS_DOCS.choose(); await RS_LISTS.load(); await RS_LISTS.save(); toast('PageProof folder ready'); } catch (e) { if (e.name === 'PhotosFolder' || e.name === 'InstallFolder') toast(e.message); else if (e.name !== 'AbortError') toast('Chrome refused that folder. Make a new folder called PageProof inside Documents and pick that.'); } render(true); }
  else if (a === 'docsallow') { await RS_DOCS.allow(); render(true); }
  else if (a === 'hidtab') { state.hidTab = v; state.hidQ = ''; state.hidMore = 0; render(true); }
  else if (a === 'hidkind') { state.hidKind = v; render(true); }
  else if (a === 'hidmore') { state.hidMore = (state.hidMore || 100) + 200; render(true); }
  else if (a === 'hidadd') {
    const kind = state.hidTab;
    const s = RS_SITE.tidy(state.hidQ);
    if (!s) return toast('Type a site like patch.com, x.com/examplenews or .gov');
    if (RS_LISTS.wholeSocial(s)) return toast('A whole social site can\'t be ' + (kind === 'hidden' ? 'hidden' : 'approved') + '. Type an account instead, like ' + s + '/examplenews');
    await RS_LISTS.load(); await RS_LISTS.add(kind, s);
    state.hidQ = '';
    toast(s + (kind === 'hidden' ? ' hidden' : ' approved for every client'), async () => { await RS_LISTS.load(); await RS_LISTS.remove(kind, s); render(true); });
    render(true);
  }
  else if (a === 'hidremove') {
    await RS_LISTS.load();
    if (state.hidTab === 'client') {
      const [site, who] = v.split(' | ');
      await FC.licenseSite(who, site, false);
      toast(site + ' is no longer approved for ' + who, async () => { await FC.licenseSite(who, site, true); render(true); });
    } else if (state.hidTab === 'stolen') {
      await RS_STOLEN.load(); RS_STOLEN.items = RS_STOLEN.items.filter(x => x !== v); await RS_STOLEN.save();
      toast('Taken off the stolen before list', async () => { await RS_STOLEN.load(); RS_STOLEN.items.push(v); await RS_STOLEN.save(); render(true); });
    } else if (state.hidTab === 'rejected') {
      const r = RS_REJECT.items.find(x => x.url === v);
      RS_REJECT.items = RS_REJECT.items.filter(x => x !== r); await RS_REJECT.save();
      toast('Brought back', async () => { await RS_LISTS.load(); RS_REJECT.items.push(r); await RS_REJECT.save(); render(true); });
    } else {
      const kind = state.hidTab;
      await RS_LISTS.remove(kind, v);
      toast(kind === 'hidden' ? v + ' shows again' : v + ' is no longer approved', async () => { await RS_LISTS.load(); await RS_LISTS.add(kind, v); render(true); });
    }
    render(true);
  }
  else if (a === 'hidsave') {
    // 2026-12-01: each tab downloads its own list (Approved for one client and Rejected links
    // used to give the Hidden list).
    await RS_LISTS.load();
    const tab = state.hidTab;
    let text, name;
    if (tab === 'stolen') { await RS_STOLEN.load(); text = RS_STOLEN.text(); name = RS_STOLEN.FILE; }
    else if (tab === 'rejected') { await RS_REJECT.load(); text = RS_REJECT.text(); name = RS_REJECT.FILE; }
    else if (tab === 'client') {
      const rows = [];
      for (const c of await FC.DB.all('clients')) for (const x of c.licensed || []) rows.push(x + ' | ' + c.name);
      text = '# PageProof sites approved for one client, one per line: site | client\n' + rows.sort().join('\n') + '\n'; name = 'approved-for-one-client.txt';
    }
    else { const kind = tab === 'allowed' ? 'allowed' : 'hidden'; text = RS_LISTS.text(kind); name = RS_LISTS.FILES[kind]; }
    const a2 = document.createElement('a');
    a2.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a2.download = name; a2.click();
  }
  else if (a === 'hidload') document.getElementById('hidLoad').click();
  else if (a === 'hidunload') document.getElementById('hidUnload').click();
  else if (a === 'impundo') {
    const l = await RS_IMPORTS.all(), e = l.find(x => x.id === v);
    if (!e) return;
    const out = (e.op === 'add') === !e.undone;
    const n = await RS_IMPORTS.toggle(v);
    toast((out ? 'Took out ' : 'Put back ') + n.toLocaleString() + ' sites from ' + e.name, async () => { await RS_IMPORTS.toggle(v); render(true); });
    render(true);
  }
  else if (a === 'surestore') {
    if (!state.backup) return;
    await FC.restore(state.backup); state.backup = null;
    toast('Your settings are back. Connect your photos again in Clients and photos to pick up where you left off.');
    render(true);
  }
  else if (a === 'rcdone') { await api.storage.local.set({ ppReconnectVer: VERSION }); state.rc = null; location.hash = 'home'; }
  else if (a === 'newsseen') { await api.storage.local.set({ ppSeenVersion: VERSION }); location.hash = 'home'; }
  else if (a === 'suhw') { await api.storage.local.set({ ppHw: { choice: el.value } }); toast('Speed level saved'); render(true); }
  else if (a === 'setup') {
    const n = document.getElementById('suName');
    if (n) await setName(n.value.trim());
    if (v === 'done') { await api.storage.local.set({ ppSetupDone: true, ppSeenVersion: VERSION, ppReconnectVer: VERSION }); ppPinMe(); state.setup = 0; location.hash = 'home'; if (!(await api.storage.local.get('ppTourDone')).ppTourDone) setTimeout(() => act('tour'), 300); return; }
    if (v === 'skipphotos') { state.setup = SETUP.length - 1; return render(true); }
    // No Google Drive yet: skip Back up and share too (it needs Drive), on to the computer step.
    if (v === 'skipdrive') { state.suDriveErr = ''; state.setup = Math.min(SETUP.length - 1, SETUP.findIndex(x => x.drive) + 2); return render(true); }
    const step = SETUP[state.setup];
    if (v === '1' && step.next) {
      if (el) el.disabled = true;
      let go = false;
      try { go = await step.next(); } finally { if (el) el.disabled = false; }
      if (!go) return render(true);
    }
    // Going back onto the folder check: check again (the ticks may have changed).
    if (v === '-1' && (SETUP[state.setup - 1] || {}).pick) state.csCheck = null;
    state.setup = Math.max(0, Math.min(SETUP.length - 1, state.setup + Number(v)));
    render(true);
  }
  else if (ACTS[a]) await ACTS[a](v, el);
}
const ON_CHANGE = el => el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit)$/.test(el.type));
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b || ON_CHANGE(b)) return;
  if (b.dataset.act === 'openlink') return;      // a plain link inside a row you can click: just open it
  if (b.tagName === 'A') e.preventDefault();
  act(b.dataset.act, b.dataset.v, b);
});

// Lists, times and typed boxes act when they change, not when clicked.
document.addEventListener('change', e => {
  const b = e.target;
  if (b && b.dataset && b.dataset.act && ON_CHANGE(b)) act(b.dataset.act, b.dataset.v, b);
});

// Up to 6 tabs open again in the background after an update. All PageProof tabs share one line of
// work, so six of them starting at once made the one you look at take 2 to 3 seconds (2026-12-23).
// A tab you can't see waits its turn, 4 seconds apart. It starts at once when you go to it.
function ppBackTurn() {
  const m = /[?&]back=1&n=(\d+)/.exec(location.search);
  if (!m || !document.hidden) return Promise.resolve();
  return new Promise(r => {
    const go = () => { if (t && document.hidden) return; clearTimeout(t); document.removeEventListener('visibilitychange', go); r(); };
    let t = setTimeout(() => { t = null; go(); }, 4000 * (Math.min(+m[1], 5) + 1));
    document.addEventListener('visibilitychange', go);
  });
}
// Start once every page file has loaded.
document.addEventListener('DOMContentLoaded', async () => {
  await ppTheme();
  ppNotePage();            // noted before the wait, so another update meanwhile still opens it again
  await ppBackTurn();
  // 2026-12-17: sticky column titles sit exactly under the top bar, whatever its height, so no
  // strip of a row peeks through between them while scrolling (--top-h was never set, 61px guess).
  { const tb = document.querySelector('.top'); if (tb && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', Math.floor(tb.getBoundingClientRect().height) + 'px')).observe(tb); }
  // The glass look's Auto level (theme.js): the full look with blur on a Strong computer that has
  // memory to spare, the lighter look with no blur on the others (the three team laptops).
  ppHardware().then(h => { const v = h.level === 'Strong' && !h.limits.trim ? 'full' : 'light'; api.storage.local.get('ppGlassAuto').then(r => { if (r.ppGlassAuto !== v) api.storage.local.set({ ppGlassAuto: v }); }); }).catch(() => {});
  // Never let a slow folder keep the page blank: draw after 3 seconds at most, and again once the lists are in.
  let listsIn = false;
  const lists = RS_LISTS.load().catch(() => {}).then(() => { listsIn = true; });
  await Promise.race([lists, new Promise(r => setTimeout(r, 3000))]);
  if (!listsIn) lists.then(() => render(true));
  const st = await api.storage.local.get(['ppSetupDone', 'ppReconnectVer', 'fcDrive']);
  // 4.64: a page PageProof opened again after an update (app.html?back=1#…) stays where you were,
  // unless Google Drive needs its click again (then the reconnect page comes first, as before).
  const back = /[?&]back=1/.test(location.search);
  if (back) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* keep it */ } }
  const driveOK = back && st.fcDrive && st.fcDrive.done ? await Promise.race([FC.driveStateSoft(true).catch(() => ''), new Promise(r => setTimeout(() => r(''), 4000))]) === 'granted' : false;
  if (!st.ppSetupDone && (!location.hash || location.hash === '#home')) location.hash = 'setup';
  // First time the full page opens after an update: check the folders before anything else.
  else if (st.ppSetupDone && st.ppReconnectVer !== VERSION && st.fcDrive && st.fcDrive.done && !driveOK && !/^#(setup|reconnect)/.test(location.hash)) location.hash = 'reconnect';
  render();
  ppNotePage(); ppPickedUpNote();
  // A Credit search "Search now" that the update cut off carries on (fc-watch.js).
  if (typeof PP_WATCH !== 'undefined' && PP_WATCH.resumeRun) PP_WATCH.resumeRun().catch(e => console.warn('PageProof credit search resume:', e));
  if (typeof PP_VIDEO !== 'undefined') PP_VIDEO.resume().catch(e => console.warn('PageProof video search resume:', e));
  // One time after an update: preview pictures move to their own small database.
  // 4.1 kept a link to PageProof's own folder for the old self-updater. That is gone; forget the folder.
  try { RS_DB.del('handles', 'ppInstall').catch(() => {}); api.storage.local.remove('ppUpdated'); } catch (e) { /* none */ }
  FC.movePics().catch(e => console.warn('PageProof: moving preview pictures', e));
  FC.moveDirs().catch(e => console.warn('PageProof: moving folder lists', e));
  // A removed client whose photos were not all packed away yet (PageProof was closed): the rest now.
  setTimeout(() => FC.packAll().catch(e => console.warn('PageProof packing photos away:', e)), 20000);
  FC.mergeSamePages().then(n => { if (n) { toast(plural(n, 'copy was', 'copies were') + ' the same page as another copy (phone version or tracking bits on the address), so they are now one row each.'); render(true); } }).catch(e => console.warn('PageProof: same pages', e));
  // Once (2026-12-03): tracking tags off every saved copy's address, then the same page joins into one row.
  FC.cleanAddresses().then(r => { if (r && (r.cleaned || r.merged)) { toast([r.cleaned ? plural(r.cleaned, 'link', 'links') + ' had tracking tags taken off the end (like ?utm_source=…)' : '', r.merged ? plural(r.merged, 'copy was a repeat', 'copies were repeats') + ' of the same page, so they are now one row each (answers kept)' : ''].filter(Boolean).join(', and ') + '.'); render(true); } }).catch(e => console.warn('PageProof: clean addresses', e));
  // Once: TIFF and HEIC photos skipped before PageProof could read them go back to the line.
  FC.rawOnce().then(n => { if (n) { toast(plural(n, 'TIFF or HEIC photo goes', 'TIFF and HEIC photos go') + ' to the line. PageProof now reads these itself (read only, nothing in Drive changes).'); render(true); } }).catch(e => console.warn('PageProof: TIFF and HEIC photos', e));
  FC.rumbleToSocial().then(n => { if (n) { toast(plural(n, 'Rumble copy moved', 'Rumble copies moved') + ' to the Social media tab.'); render(true); } }).catch(e => console.warn('PageProof: Rumble to social', e));
  FC.foldFramesOnce().then(n => { if (n) { toast(plural(n, 'row', 'rows') + ' joined: one post or page matched to several frames of the same shoot now shows once, with its best match.'); render(true); } }).catch(e => console.warn('PageProof: one row per post', e));
  FC.dropLibGuesses().then(n => { if (n) { toast(plural(n, 'copy', 'copies') + ' found only by a small fingerprint while searching another photo moved to Removed (no real photo check backed them). Put back is still there.'); render(true); } }).catch(e => console.warn('PageProof: fingerprint-only copies', e));
  // Once (2026-12-21): company names that were read out of a site's code, not off its page.
  FC.fixSiteNames().then(n => { if (n) { toast('Wrong company names taken off ' + plural(n, 'site', 'sites') + '. PageProof reads those sites again by itself.'); render(true); } }).catch(e => console.warn('PageProof: company names', e));
  FC.dropDotMatches().then(n => { if (n) { toast(plural(n, 'wrong match was', 'wrong matches were') + ' moved to Removed (the photo check had scored them too high). Put back is still there.'); render(true); } }).catch(e => console.warn('PageProof: wrong matches', e));
});


// ---------- 4.64 : picking up after an update ----------
// This page notes which tab it is in and where it is (ppPage:<tab>), so that after an update (which
// closes every PageProof tab) the background opens it again at the same place (background.js
// reopenPages). Copies found's own checks (post checks, account details, previews) start again there.
// 2026-12-17 (Ben, pick 1): finishing the first-time setup pins this tab (it turns into Home), so
// every teammate has a pinned PageProof tab from day one. Not if one is pinned already.
async function ppPinMe() {
  try {
    const me = await api.tabs.getCurrent();
    if (!me || me.pinned) return;
    const own = api.runtime.getURL('app.html');
    const pinned = await api.tabs.query({ pinned: true });
    if (pinned.some(t => (t.url || t.pendingUrl || '').startsWith(own))) return;
    await api.tabs.update(me.id, { pinned: true });
  } catch (e) { /* not in a tab */ }
}
async function ppNotePage() {
  try {
    const me = await api.tabs.getCurrent();
    if (!me || me.id == null) return;
    await api.storage.local.set({ ['ppPage:' + me.id]: { hash: location.hash.replace(/^#/, ''), win: me.windowId, index: me.index, pinned: !!me.pinned, beat: Date.now() } });
  } catch (e) { /* not in a tab (side panel, frame) */ }
}
window.addEventListener('hashchange', ppNotePage);
document.addEventListener('visibilitychange', () => { if (!document.hidden) ppNotePage(); });
setInterval(ppNotePage, 5 * 60000);
// The small "Picked up after the update" note: what carried on by itself. Shown once (any page
// that shows it marks it seen), within 2 hours of the update.
async function ppPickedUpNote() {
  let n;
  try { n = (await api.storage.local.get('ppPickedUp')).ppPickedUp; } catch (e) { return; }
  if (!n || n.seen || Date.now() - (n.at || 0) > 2 * 3600000 || !(n.items || []).length || document.getElementById('ppPicked')) return;
  const box = document.createElement('div');
  box.id = 'ppPicked'; box.setAttribute('role', 'status');
  box.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:80;max-width:min(420px,calc(100% - 40px));background:var(--surface);color:var(--ink);border:1px solid var(--line);border-left:4px solid var(--ok);border-radius:12px;padding:14px 16px;box-shadow:0 8px 30px rgba(0,0,0,.18);font-size:14px;line-height:1.45';
  box.innerHTML = `<div style="display:flex;gap:10px;align-items:flex-start"><div style="flex:1;min-width:0"><b>Picked up after the update${n.to ? ' to ' + esc(n.to) : ''}</b>
    <ul style="margin:6px 0 0;padding-left:18px">${n.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
    ${n.paused ? '<div class="muted" style="margin-top:6px;font-size:13px">Paused things stay paused until you press Resume.</div>' : ''}</div>
    <button class="btn sm" type="button" data-pp-picked>OK</button></div>`;
  const done = () => { box.remove(); api.storage.local.set({ ppPickedUp: { ...n, seen: true } }).catch(() => {}); };
  box.querySelector('[data-pp-picked]').onclick = done;
  document.body.append(box);
  // Seen once it has been on screen for a while (so it doesn't come back on the next page).
  setTimeout(() => { if (box.isConnected && !document.hidden) api.storage.local.set({ ppPickedUp: { ...n, seen: true } }).catch(() => {}); }, 20000);
}
api.storage.onChanged.addListener(ch => {
  if (!ch.ppPickedUp) return;
  const v = ch.ppPickedUp.newValue;
  if (v && !v.seen) ppPickedUpNote();
});
// 2026-12-10 (pick 9): "The change is real" on Home's photo count drop.
ACTS.dropok = async v => { const n = await FC.dropConfirm(v); toast(n.toLocaleString() + ' photos of ' + v + ' are marked as no longer in Google Drive. Their copies and answers are kept.'); render(true); };
// 2026-12-10 (pick 10): the capture self-check card on Home.
ACTS.capcheckagain = async v => {
  const list = (await api.storage.local.get('ppCapCheck')).ppCapCheck || [], x = list.find(c => c.id === v);
  if (x) { x.seen = true; await api.storage.local.set({ ppCapCheck: list }); try { await api.runtime.sendMessage({ type: 'captureUrl', url: x.url }); } catch (e) { /* closed */ } }
  render(true);
};
ACTS.capcheckok = async () => { const list = (await api.storage.local.get('ppCapCheck')).ppCapCheck || []; for (const x of list) x.seen = true; await api.storage.local.set({ ppCapCheck: list }); render(true); };
