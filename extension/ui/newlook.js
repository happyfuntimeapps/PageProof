// The 4.2 look: the top bar (search, Undo with its list, light/dark, Capture), the small
// "Searching now" card in the menu, the Tools page, the ⋯ menu on each copy, and the picture
// of their page in the copy details panel.

// ---------------------------------------------------------------- top bar
const $id = id => document.getElementById(id);
function ppTopBar() {
  const u = $id('undoBtn');
  if (!u) return;
  const n = typeof HIST === 'undefined' ? 0 : HIST.length;
  u.disabled = !n;
  u.dataset.why = 'Nothing to undo yet. After you answer a copy, Undo puts it back.';
  u.setAttribute('aria-label', 'Undo');
  u.innerHTML = `${ic('undo', 17)}${n > 1 ? ` <span class="caret-d" data-undolist="1" title="Your last answers">▾</span>` : ''}`;
  u.title = n ? 'Undo: ' + HIST[n - 1].label + ' (U)' : 'Nothing to undo yet';
  const s = $id('ppSearch');
  if (s && document.activeElement !== s && s.value !== (state.fq || '')) s.value = state.fq || '';
}
function undoMenu(show) {
  const m = $id('undoMenu');
  if (!show || !HIST.length) { m.hidden = true; return; }
  const last = HIST.slice(-10).map((h, i, a) => [h, HIST.length - a.length + i]).reverse();
  m.innerHTML = `<small>Your last ${last.length === 1 ? 'answer' : last.length + ' answers'}</small>` +
    last.map(([h, i]) => `<button data-undo="${i}"><span>${esc(h.label)}</span><b>Undo</b></button>`).join('');
  m.hidden = false;
}
// Take back one answer from the list, wherever it is in the list.
async function undoAt(i) {
  const h = HIST[i];
  if (!h) return;
  HIST.splice(i, 1);
  await h.undo();
  if (typeof dropFC === 'function') dropFC();
  toast('Undone: ' + h.label + '.');
  render(true);
}
document.addEventListener('DOMContentLoaded', () => {
  $id('topSearchIc').innerHTML = ic('find', 16);
  $id('capBtn').innerHTML = `${ic('cam', 16)}<span>Capture <b id="capSite" style="font-weight:400;opacity:.85"></b></span>`;
  // 2026-12-02 (Ben): the top Capture button captures the last website tab, and says which site.
  const capName = async () => { try { const t = await lastWebTab(); const el = $id('capSite'); if (el) el.textContent = t ? site(t.url) : 'a page'; } catch (e) { /* no tabs */ } };
  capName(); window.addEventListener('focus', capName); document.addEventListener('visibilitychange', () => { if (!document.hidden) capName(); });
  const sb = $id('topSearch'); if (sb && !sb.querySelector('.kbd')) sb.insertAdjacentHTML('beforeend', '<span class="kbd" title="Press / to search">/</span>');
  $id('undoBtn').addEventListener('click', e => {
    if (e.target.closest('[data-undolist]')) { undoMenu($id('undoMenu').hidden); return; }
    undoMenu(false); undoLast();
  });
  $id('undoMenu').addEventListener('click', e => { const b = e.target.closest('[data-undo]'); if (b) { undoMenu(false); undoAt(+b.dataset.undo); } });
  let t = null;
  $id('ppSearch').addEventListener('input', e => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.fq = e.target.value.trim().toLowerCase(); state.more = 250; state.open = '';
      if (state.fq && state.fFilter === 'New') state.fFilter = 'All';   // a search looks at every copy, answered or not
      if (route() !== 'found') location.hash = 'found'; else render(true);
    }, 220);
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.undo-wrap')) undoMenu(false);
    if (!e.target.closest('.tmenu') && !e.target.closest('[data-act="rowmenu"],[data-act="dmore"],[data-act="boxmenu"],[data-act="clientmenu"],[data-act="vsmenu"],[data-act="cshide"],[data-act="csok"],[data-act="csgrp"]')) closeRowMenu();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { undoMenu(false); closeRowMenu(); } });
});

// ---------------------------------------------------------------- "Searching now" in the menu
let SIDE_LIVE = '';
async function ppSideLive() {
  const el = $id('sideLive');
  if (!el) return;
  el.innerHTML = SIDE_LIVE;
  try {
    const d = await FC.drive();
    if (!d.done) { SIDE_LIVE = ''; el.innerHTML = ''; return; }
    const [k, st] = [await FC.keep(), await api.storage.local.get(['fcStatus', 'fcPause', 'fcToday'])];
    const alive = st.fcStatus && Date.now() - st.fcStatus.beat < 90000;
    const today = st.fcToday && st.fcToday.day === new Date().toDateString() ? st.fcToday : { searched: 0, found: 0 };
    const [label, on] = !k.on ? ['Keep searching is off', 0] : st.fcPause ? ['Search paused', 0] : alive && st.fcStatus.state === 'running' ? ['Searching now', 1] : alive ? ['Keep searching is on', 1] : ['Keep searching is on', 1];
    SIDE_LIVE = `<a class="sidelive" href="#keep"><b><span class="ldot${on ? ' on' : ''}"></span>${label}</b><span>${today.searched} ${today.searched === 1 ? 'photo' : 'photos'} searched today${today.found ? ', ' + today.found + ' new' : ''}</span></a>`;
    const now = $id('sideLive'); if (now) now.innerHTML = SIDE_LIVE;
  } catch (e) { /* nothing to show yet */ }
}

// Tools › All tools lives in ui/pp-tools.js (calm look, step 17).

// ---------------------------------------------------------------- the ⋯ menu on a copy
function closeRowMenu() { const m = $id('rowMenu'); if (m) m.remove(); }
function openRowMenu(el, html) {
  closeRowMenu();
  const m = document.createElement('div');
  m.className = 'tmenu rowmenu'; m.id = 'rowMenu'; m.setAttribute('role', 'menu'); m.innerHTML = html;
  m.dataset.y = window.scrollY;
  document.body.appendChild(m);
  const r = el.getBoundingClientRect(), h = m.offsetHeight, w = m.offsetWidth;
  // A button near the left edge (the ••• of a site) opens its menu to the right, not over the menu on the left.
  m.style.left = Math.max(8, Math.min(r.right - w < 76 ? r.left : r.right - w, innerWidth - w - 8)) + 'px';
  m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
}
// A real scroll closes the row menu. A scroll event with no movement since the menu opened (the
// page settling after a small redraw, or the event of a scroll that ended just before the click)
// and a scroll inside the menu itself do not.
document.addEventListener('scroll', e => {
  const m = $id('rowMenu'), t = e.target;
  if (!m) return;
  if (t && t.nodeType === 1 && t.closest && t.closest('#rowMenu')) return;
  if (t === document && Math.abs(window.scrollY - (+m.dataset.y || 0)) <= 2) return;
  closeRowMenu();
}, true);

// ---------------------------------------------------------------- a picture of their page
// The copy details panel shows their page live in a small window (about 3 times smaller), and
// keeps one small picture of it (about 30 KB) as a record in case the page changes later. Websites normally refuse to be shown inside another page; for the PageProof
// tab only, that refusal is taken off, and the small window can't open pop-ups or leave.
const PAGE_RULE = 9142;
let pageRuleOn = false;
async function allowFraming() {
  if (pageRuleOn) return true;
  try {
    const tab = await api.tabs.getCurrent();
    await api.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [PAGE_RULE],
      addRules: [{ id: PAGE_RULE, priority: 1,
        action: { type: 'modifyHeaders', responseHeaders: ['x-frame-options', 'content-security-policy', 'content-security-policy-report-only'].map(h => ({ header: h, operation: 'remove' })) },
        condition: { resourceTypes: ['sub_frame'], tabIds: [tab.id] } }],
    });
    pageRuleOn = true;
  } catch (e) { pageRuleOn = false; }
  return pageRuleOn;
}
const pageAuto = async () => (await api.storage.local.get('fcPageAuto')).fcPageAuto !== false;
function pageBoxHtml(c) {
  return `<section class="dsec"><div class="dsh">Their page</div><div class="pgbox" id="pgbox" data-id="${esc(c.id)}"><div class="pgwait pgload">Looking for a saved picture…</div></div></section>`;
}
let pageBusy = '';
// Their live page fills the room it has in the copy window: drawn as wide as a normal screen
// (1280, or the room itself when that is wider) and made smaller to fit.
function pgFit() {
  const live = document.querySelector('#pgbox .pglive'), f = live && live.querySelector('iframe');
  if (!f || !live.clientWidth) return;
  const k = Math.min(1, live.clientWidth / 1280);
  f.style.width = Math.round(live.clientWidth / k) + 'px'; f.style.height = Math.round(live.clientHeight / k) + 'px';
  f.style.transform = k < 1 ? `scale(${k})` : 'none';
}
addEventListener('resize', pgFit);
// Ben (2026-12-01): their page must stay a live page while you look at it. It used to show live
// once, keep a small picture, and then every redraw of the panel (which happens every few seconds
// while PageProof works) swapped the live page for that still picture. Now:
//  - the live page is always what shows (the kept picture is only a record, and a fallback);
//  - when the panel is drawn again, the same live window is lifted out and put back, so it does
//    not reload or lose where you scrolled (Chrome 133 and newer; elsewhere it reloads, still live);
//  - if a site will not show here, it says so plainly with Open in a new tab.
let PG_PARK = null;            // { id, el } the live window, kept while the panel is redrawn
let PG_PARK_T = null;
const canMove = () => typeof Element !== 'undefined' && typeof Element.prototype.moveBefore === 'function';
function pgHolder() {
  let h = document.getElementById('pgpark');
  if (!h) { h = document.createElement('div'); h.id = 'pgpark'; h.setAttribute('aria-hidden', 'true'); h.style.cssText = 'position:fixed;left:-20000px;top:0;width:600px;height:400px;overflow:hidden;visibility:hidden;pointer-events:none'; document.body.appendChild(h); }
  return h;
}
// Called just before a page is drawn again: keep the live window aside.
function ppParkLive(view) {
  try {
    const box = view && view.querySelector('#pgbox'), live = box && box.querySelector('.pglive');
    if (!live || !canMove()) return;
    const h = pgHolder();
    h.moveBefore(live, null);
    PG_PARK = { id: box.dataset.id, el: live, foot: box.querySelector('.pgfoot') ? box.querySelector('.pgfoot').outerHTML : '' };
    clearTimeout(PG_PARK_T);
    // Not wanted back (the panel closed or moved to another copy): let it go.
    PG_PARK_T = setTimeout(() => { if (PG_PARK && PG_PARK.el.parentNode === h) { PG_PARK.el.remove(); PG_PARK = null; } }, 1500);
  } catch (e) { PG_PARK = null; }
}
function pgOpenLink(c, label) { return `<a class="btn sm" href="${safeUrl(c.url)}" target="_blank" rel="noreferrer">${ic('ext', 14)} ${label || 'Open in a new tab'}</a>`; }
async function ppPagePic(force, showSaved) {
  const box = $id('pgbox');
  if (!box || typeof FCD === 'undefined' || !FCD) return;
  const id = box.dataset.id, c = FCD.copies.find(x => x.id === id);
  if (!c) return;
  // The same live page as a moment ago: put it straight back (no reload, same scroll).
  if (!force && !showSaved && PG_PARK && PG_PARK.id === id && PG_PARK.el.isConnected) {
    try { box.textContent = ''; box.moveBefore(PG_PARK.el, null); box.insertAdjacentHTML('beforeend', PG_PARK.foot); PG_PARK = null; pgFit(); return; }
    catch (e) { PG_PARK = null; }
  }
  if (PG_PARK && PG_PARK.id !== id) { PG_PARK.el.remove(); PG_PARK = null; }
  const saved = await FC.pages.get(id).catch(() => null);
  if ($id('pgbox') !== box) return;                       // the panel moved on while we looked
  const auto = await pageAuto();
  const foot = more => `<div class="pgfoot"><span class="faint">${more}</span><label class="pgauto"><input type="checkbox" data-act="pageauto" ${auto ? 'checked' : ''}> Show pages by themselves</label></div>`;
  const hasLink = /^https?:/i.test(c.url || '');
  // The kept picture: only when asked for, or when the live page is switched off.
  if (saved && saved.pic && (showSaved || (!auto && !force))) {
    box.innerHTML = `<a class="pgshot" href="${safeUrl(c.url)}" target="_blank" rel="noreferrer" title="Open the page"><img src="${safeImg(saved.pic)}" alt="A picture of their page"></a>${foot('Saved picture from ' + shortDate(saved.at) + ', not live · <button class="linkbtn" data-act="pageagain">Show the live page</button>')}`;
    return;
  }
  if (!auto && !force) { box.innerHTML = `<button class="btn" data-act="pageagain" style="align-self:flex-start">${ic('eye', 16)} Show their page</button>${foot('Loads their live page in a small window here.')}`; return; }
  if (!hasLink) { box.innerHTML = '<div class="pgwait">This copy has no page link.</div>'; return; }
  if (!(await allowFraming())) { box.innerHTML = `<div class="pgwait">Your browser won't show their page inside PageProof. ${pgOpenLink(c)}</div>`; return; }
  if ($id('pgbox') !== box) return;
  pageBusy = id;
  const savedNote = saved && saved.pic ? ` · <button class="linkbtn" data-act="pagesaved">Saved picture (${shortDate(saved.at)})</button>` : '';
  box.innerHTML = `<div class="pglive" tabindex="0" aria-label="Their page, scroll with the arrow keys"><iframe id="pgframe" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer" loading="eager" title="Their page, live" src="${safeUrl(c.url)}"></iframe><div class="pgcover" id="pgcover">Loading their page…</div></div>${foot(`Their page, live. Scroll inside it to look around. · <a class="linkbtn" href="${safeUrl(c.url)}" target="_blank" rel="noreferrer">Open in a new tab</a>${savedNote}`)}`;
  const f = $id('pgframe'), live = box.querySelector('.pglive');
  pgFit();
  let done = false;
  // Slow or refusing sites: say so plainly, with a way to open the page itself.
  const giveUp = setTimeout(() => {
    const cover = live.querySelector('.pgcover');
    if (!done && f.isConnected && cover) cover.innerHTML = `<div>This site is slow, or won't show inside PageProof.<br><br>${pgOpenLink(c)}</div>`;
  }, 20000);
  f.addEventListener('load', () => {
    if (!f.isConnected) return;
    clearTimeout(giveUp);
    const cover = live.querySelector('.pgcover'); if (cover) cover.remove();
    if (saved && saved.pic && !force) { done = true; return; }   // a record is already kept
    // Give pictures on their page a moment, then keep one small picture of it as a record.
    // The live page stays where it is.
    setTimeout(async () => {
      if (done || !f.isConnected || document.hidden) return;
      done = true;
      try {
        const pic = await snapFrame(f);
        const at = new Date().toISOString();
        if (pic) {
          await FC.pages.put(id, { pic, at });
          const sp = live.parentNode && live.parentNode.querySelector('.pgfoot .faint');
          if (sp && !sp.querySelector('[data-act="pagesaved"]')) sp.insertAdjacentHTML('beforeend', ` · <button class="linkbtn" data-act="pagesaved">Saved picture (${shortDate(at)})</button>`);
        }
      } catch (e) { /* the live view is still there */ }
      if (pageBusy === id) pageBusy = '';
    }, 2500);
  }, { once: true });
}
// A picture of what the small window shows: a photo of the PageProof tab, cut to the window.
async function snapFrame(f) {
  const r = f.getBoundingClientRect();
  if (r.width < 40 || r.top < 0 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) return '';   // not fully on screen
  const shot = await api.tabs.captureVisibleTab({ format: 'jpeg', quality: 80 });
  const img = await createImageBitmap(await (await fetch(shot)).blob());
  const k = img.width / innerWidth;
  const w = 640, h = Math.round(w * r.height / r.width);
  const cv = new OffscreenCanvas(w, h);
  cv.getContext('2d').drawImage(img, r.left * k, r.top * k, r.width * k, r.height * k, 0, 0, w, h);
  img.close && img.close();
  const blob = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.62 });
  return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(''); fr.readAsDataURL(blob); });
}
Object.assign(ACTS, {
  pageagain: () => ppPagePic(true),
  pagesaved: () => ppPagePic(false, true),
  pageauto: async (v, el) => { await api.storage.local.set({ fcPageAuto: !!el.checked }); if (el.checked) ppPagePic(); },
});

// Their copy, kept from the moment it was found.
// 2026-12-02 (Ben): a small link on the Their picture row, not a line of its own.
function keptBoxHtml(c) { return `<span class="keptline" id="keptline" data-id="${esc(c.id)}"></span>`; }
async function ppKeptLine() {
  const el = $id('keptline');
  if (!el) return;
  const k = await FC.kept.get(el.dataset.id).catch(() => null);
  if ($id('keptline') !== el) return;
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  el.innerHTML = k ? `<button class="linkbtn" data-act="keptsave" data-v="${esc(el.dataset.id)}" title="${esc('Their copy, kept on this computer ' + shortDate(k.at).toLowerCase() + ' (' + kb(k.size) + ')')}"><span class="lg">Download kept copy</span><span class="sm" aria-hidden="true">Kept copy</span></button>`
    : `<button class="linkbtn" data-act="keptnow" data-v="${esc(el.dataset.id)}" title="Save their copy of the picture on this computer">Keep a copy</button>`;
}
Object.assign(ACTS, {
  keptnow: async v => {
    const c = FCD && FCD.copies.find(x => x.id === v);
    toast('Downloading their copy…');
    const ok = c && await FC.keepOriginal(c);
    toast(ok ? 'Their copy is kept on this computer.' : 'Their site would not give the photo. The small preview is still kept.');
    ppKeptLine();
  },
  keptsave: async v => {
    const k = await FC.kept.get(v);
    if (!k) return;
    const c = FCD && FCD.copies.find(x => x.id === v);
    const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' })[k.type] || 'jpg';
    const a = document.createElement('a'); a.href = URL.createObjectURL(k.blob);
    a.download = 'their-copy_' + String(c ? c.site : 'site').replace(/[^a-z0-9.-]+/gi, '_') + '_' + k.sha.slice(0, 8) + '.' + ext; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
});
// Once a day: tidy kept pictures of copies removed more than a week ago.
document.addEventListener('DOMContentLoaded', () => setTimeout(async () => {
  try {
    const last = (await api.storage.local.get('fcPruned')).fcPruned || 0;
    if (Date.now() - last > 864e5) { await FC.pruneKept(); await api.storage.local.set({ fcPruned: Date.now() }); }
  } catch (e) { /* next time */ }
}, 15000));

// ---------------------------------------------------------------- the status line (4.14)
// One thin line at the bottom of every PageProof page: is the photos folder connected, is Keep
// searching running, are the search sites working, is an update ready. Anything stopped turns
// red with a Fix it button, so you never have to go looking for what is wrong.
let STATUS_T = null, STATUS_HTML = '';
// "Yandex is resting until 2:40 PM". The time only when every resting site is back today.
function ppRestLine(names, until) {
  const back = new Date(Math.max(...until)), today = back.toDateString() === new Date().toDateString();
  return (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + ' are' : names[0] + ' is') + ' resting' + (today ? ' until ' + back.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');
}
async function ppStatusLine() {
  // One small pill at the top right (2026-12-23, Ben's pick 43): "All working" when all is well, and
  // the problem by name with its button when not. Press it for the three tiles (a sign, a name, one line).
  // Each item: [level, name, what it says, button, the same in one sentence for the pill].
  const el = PP_STATUS_EL;
  if (!document.getElementById('view')) return;   // the pop-up has no page frame
  ppPlaceStatus();
  const items = [];
  try {
    const d = await FC.drive();
    const st = await api.storage.local.get(['fcStatus', 'fcPause', 'fcPauseAway', 'fcDriveOffline', 'fcToday']);
    if (!d.done) items.push(['grey', 'Your photos', 'Photos not connected', { href: '#connect', label: 'Connect' }, 'Photos not connected']);
    else {
      const ds = st.fcDriveOffline ? 'offline' : await RS_LATE(FC.driveStateSoft(false), 2000, 'granted');
      if (ds === 'offline') items.push(['bad', 'Google Drive', 'Can\'t reach Google Drive', { href: '#keep', label: 'Fix it' }, 'Can\'t reach Google Drive']);
      else if (ds === 'prompt') items.push(['warn', 'Google Drive', 'Needs one click', { act: 'driveallow', label: 'Allow' }, 'Google Drive needs one click']);
      else items.push(['ok', 'Google Drive', 'Connected']);
      const k = await FC.keep(), s = st.fcStatus;
      const alive = s && Date.now() - s.beat < 90000;
      const today = st.fcToday && st.fcToday.day === new Date().toDateString() ? st.fcToday : { searched: 0, found: 0 };
      if (!k.on) items.push(['grey', 'Keep searching', 'Off', { href: '#keep', label: 'Turn on' }, 'Keep searching is off']);
      else if (st.fcPause) items.push(['warn', 'Keep searching', st.fcPauseAway ? 'Paused while you work' : 'Paused', { href: '#keep', label: 'Open' }, st.fcPauseAway ? 'Searching waits while you work' : 'Keep searching is paused']);
      else if (s && s.state === 'closed') items.push(['bad', 'Keep searching', 'Stopped', { act: 'keepshow', label: 'Fix it' }, 'Keep searching stopped']);
      else items.push([alive ? 'run' : 'grey', 'Keep searching', (alive && s.state !== 'starting' ? 'Searching' : 'Starting') + ` · ${today.searched} today${today.found ? ', ' + today.found + ' new' : ''}`, { href: '#keep' }, 'Keep searching is starting']);
      const rest = await FC.brokenEngines(), broken = Object.keys(rest);
      if (broken.length) items.push(['bad', 'Search sites', broken.map(e => FC.ENGINE_NAME[e]).join(', ') + ' resting', { href: '#health', label: 'Fix it' }, ppRestLine(broken.map(e => FC.ENGINE_NAME[e]), broken.map(e => rest[e]))]);
      else items.push(['ok', 'Search sites', 'All working']);
    }
  } catch (e) { return; }
  const bad = items.some(i => i[0] === 'bad');
  const SIGN = { ok: '✓', run: '●', grey: '–', warn: '!', bad: '!' };
  const fixOf = b => b && b.label ? (b.href ? `<a class="sfix" href="${b.href}"${b.act ? ` data-act="${b.act}"` : ''}>${b.label}</a>` : `<button class="sfix" data-act="${b.act}">${b.label}</button>`) : '';
  const tiles = items.map(([lvl, name, text, b]) => {
    const fix = fixOf(b);
    const t = `<span class="sico" aria-hidden="true">${SIGN[lvl] || ''}</span><span class="stx"><b>${esc(name)}</b><span>${esc(text)}${fix ? ' ' + fix : ''}</span></span>`;
    return b && b.href && !b.label ? `<a class="si stile s-${lvl}" href="${b.href}">${t}</a>` : `<span class="si stile s-${lvl}">${t}</span>`;
  }).join('');
  // The worst one leads; the rest are counted. "Searching" and "Connected" are both simply fine.
  const RANK = { bad: 0, warn: 1, grey: 2 }, wait = items.filter(i => i[0] in RANK).sort((a, b) => RANK[a[0]] - RANK[b[0]]), top = wait[0], lvl = top ? top[0] : 'ok';
  const html = !items.length ? '' : `<details class="ddw right spd"><summary class="spill s-${lvl}" title="Google Drive, Keep searching and the search sites"><span class="sico" aria-hidden="true">${SIGN[lvl]}</span><span class="spt">${esc(top ? top[4] : 'All working')}</span>${wait.length > 1 ? `<span class="spn">+${wait.length - 1} more</span>` : ''}</summary><div class="ddm spm">${tiles}</div></details>${top ? fixOf(top[3]) : ''}`;
  // Only redrawn when it changed: a redraw above a scrolled page nudges the page, which would close an open row menu.
  if (html !== STATUS_HTML || (html && !el.firstChild)) {
    const was = el.querySelector('.spd'), open = !!(was && was.open), held = !!(was && was.firstChild === document.activeElement);
    STATUS_HTML = html; el.innerHTML = html;
    const now = el.querySelector('.spd'); if (now && open) now.open = true; if (now && held) now.firstChild.focus({ preventScroll: true });
  }
  PP_STATUS.html = html; PP_STATUS.bad = bad;
  el.classList.toggle('bad', bad);
  // the glass look (22): the wallpaper's top corner glows amber when something waits, red when something stopped
  document.documentElement.dataset.glstat = bad ? 'bad' : items.some(i => i[0] === 'warn') ? 'warn' : '';
  el.hidden = !items.length;
}
function ppStatusSoon() { clearTimeout(STATUS_T); STATUS_T = setTimeout(ppStatusLine, 800); }
api.storage.onChanged.addListener(ch => { if (ch.fcStatus || ch.fcPause || ch.fcDriveOffline || ch.fcKeep || ch.fcEngines || ch.fcNeedsAllow || ch.fcDrive || ch.fcToday) ppStatusSoon(); });
setInterval(ppStatusLine, 30000);
// The pill stays while pages change under it, so its list closes when you go somewhere, or on Esc.
const ppStatusShut = () => { const d = PP_STATUS_EL.querySelector('.spd[open]'); if (d) d.open = false; return d; };
addEventListener('hashchange', ppStatusShut);
PP_STATUS_EL.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const d = ppStatusShut(); if (d) { e.stopPropagation(); d.firstChild.focus({ preventScroll: true }); } });
ppStatusSoon();
