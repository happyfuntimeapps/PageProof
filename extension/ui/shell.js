// The frame around every page of the full PageProof page: the left menu, the top bar with the
// light/dark switch, little pop-up notes ("toasts"), and the hover help on words like "Lines up".
const ppApi = globalThis.browser || globalThis.chrome;
const ic = (n, s, w) => ppIcon(n, s, w);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- the menu ----------
// Each page has an id (the part after # in the address). ROUTES says which menu item and sub-item it lights up.
const PP_MENU = [
  { id: 'home', label: 'Home', href: 'home' },
  { id: 'find', label: 'Copies found', href: 'found', badgeKey: 'newCopies', icon: 'copies',
    subs: [['All copies', 'found'], ['Keep searching', 'keep'], ['New search', 'search'], ['All searches', 'searches'], ['Credit search', 'credit'], ['Watching', 'watching'], ['Video search', 'video'], ['Site owners', 'owners']],
    // 2026-12-02 page walk pick 3: three small headings so the pages are easy to scan.
    heads: { found: 'Answer', keep: 'Find more', owners: 'Look up' } },
  { id: 'clients', label: 'Clients', href: 'clients', icon: 'people', subs: [['Clients and photos', 'clients'], ['Skipped photos', 'skipped']] },
  { id: 'library', label: 'Evidence', href: 'library',
    subs: [['All evidence', 'library'], ['Overview', 'capture'], ['Weekly summary', 'weekly']] },
  { id: 'tools', label: 'Tools', href: 'tools', icon: 'tools',
    subs: [['All tools', 'tools'], ['Inspect a photo', 'inspect'], ['Compare two photos', 'compare'], ['Mark up a copy', 'markup'], ['Open or convert files', 'files'], ['Verify a pack', 'verify']] },
  { id: 'settings', label: 'Settings', href: 'settings',
    subs: [['General', 'settings'], ['Searching', 'ssearch'], ['Site lists', 'hidden'], ['Backups and team', 'backups'], ['Health', 'health'], ['Help and about', 'help']] },
];
// 4.14: the menu went from 9 items to 5. Every older page still has its address and lights up the
// item it now lives under.
const PP_ROUTES = {
  home: ['home'], search: ['find', 'search'], searches: ['find', 'searches'], results: ['find', 'searches'], found: ['find', 'found'], review: ['find', 'found'], keep: ['find', 'keep'], connect: ['find', 'found'], credit: ['find', 'credit'], watching: ['find', 'watching'], video: ['find', 'video'],
  clients: ['clients', 'clients'], photos: ['clients', 'clients'], owners: ['find', 'owners'], who: ['find', 'owners'], skipped: ['clients', 'skipped'], folders: ['clients', 'clients'], regs: ['clients', 'clients'],
  library: ['library', 'library'], tocapture: ['library', 'library'], capture: ['library', 'capture'], verify: ['tools', 'verify'], weekly: ['library', 'weekly'],
  tools: ['tools', 'tools'], inspect: ['tools', 'inspect'], compare: ['tools', 'compare'], markup: ['tools', 'markup'], training: ['tools', 'tools'], bigtest: ['tools', 'tools'], files: ['tools', 'files'], openfiles: ['tools', 'files'],
  settings: ['settings', 'settings'], health: ['settings', 'health'], stats: ['settings', 'stats'], hidden: ['settings', 'hidden'], browser: ['settings', 'browser'], setup: ['settings', 'browser'], help: ['settings', 'help'],
  computer: ['settings', 'settings'], whatsnew: ['settings', 'settings'], reconnect: ['settings', 'settings']
};
const PP_CRUMBS = {
  results: 'Search results', credit: 'Credit search', watching: 'Watching', video: 'Video search', regs: 'Registrations',
  home: 'Home', tools: 'Tools', capture: 'Evidence › Overview', search: 'New search', searches: 'All searches', found: 'All copies found',
  review: 'All copies found', clients: 'Clients and photos', folders: 'Client folders', photos: 'Clients and photos', owners: 'Site owners',
  who: 'Who\'s behind this site', keep: 'Keep searching', connect: 'Connect your photos', weekly: 'Evidence › Weekly summary', tocapture: 'Evidence › All evidence',
  inspect: 'Tools › Inspect a photo', compare: 'Tools › Compare two photos', markup: 'Tools › Mark up a copy', training: 'Tools › Training round', bigtest: 'Tools › Search fewer photos', files: 'Tools › Open or convert files',
  openfiles: 'Tools › Open or convert files', library: 'Evidence › All evidence', verify: 'Tools › Verify a pack', browser: 'Toolbar', settings: 'Settings',
  hidden: 'Settings › Site lists', computer: 'Settings › Searching', whatsnew: 'Settings › Help and about › What\'s new', health: 'Settings › Health', stats: 'Settings › Health › Stats', skipped: 'Skipped photos', setup: 'First-time setup', help: 'Settings › Help and about'
};
const PP_BADGES = {};
const PP_STATUS = { html: '', bad: false };   // the last status line drawn (4.40: it sits in the menu)

function ppRenderSide(route) {
  const [sec, sub] = PP_ROUTES[route] || PP_ROUTES.home;
  const pinned = ppSidePinned();
  // 2026-12-23 (Ben): the pin keeps the menu open on this computer (see "the folding menu" below).
  let h = `<a class="brand" href="#home" style="text-decoration:none;color:inherit"><img src="icons/icon48.png" width="36" height="36" alt=""><b>PageProof</b></a><button class="sidepin" id="sidePin" type="button" aria-pressed="${pinned}" aria-label="Keep the menu open" title="${pinned ? 'Fold the menu to a strip of icons when you are not using it' : 'Keep the menu open'}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 3h6l-1 6 4 4v2H6v-2l4-4z"/><path d="M12 15v6"/></svg></button>`;
  for (const it of PP_MENU) {
    const on = it.id === sec, badge = it.badgeKey && PP_BADGES[it.badgeKey];
    // 4.40 (UI overhaul 1): soft blue / amber numbers; solid only when something is urgent.
    const tone = it.badgeKey === 'toCapture' ? 'amber' : 'blue', loud = PP_BADGES[it.badgeKey + 'Urgent'];
    h += `<a class="nav${on ? ' on' : ''}" href="#${it.href}"${on ? ' aria-current="page"' : ''}>${ic(it.icon || it.id)}<span class="t"><b>${it.label}</b></span>${badge ? `<span class="pill-n ${tone}${loud ? ' loud' : ''}"${loud ? ` title="${esc(loud)}"` : ''} data-short="${esc(Number(badge) ? ppTabShort(Number(badge)) : badge)}">${badge}</span>` : ''}</a>`;
    if (on && it.subs) h += `<div class="subs">${it.subs.map(([l, r]) => `${it.heads && it.heads[r] ? `<span class="subh" aria-hidden="true">${it.heads[r]}</span>` : ''}<a href="#${r}" class="${r === sub ? 'on' : ''}">${l}</a>`).join('')}</div>`;
  }
  // Calm look: the status (Drive, Keep searching, search sites) left the menu. It is one small pill
  // at the top right of every page (ppPlaceStatus below).
  document.getElementById('side').innerHTML = h;
  // Check-up fix 13 (2026-11-29): the browser tab names the page, so several PageProof tabs
  // can be told apart. Copies found pages also show the new-copies number.
  try {
    const subOf = [].concat(...PP_MENU.map(m => m.subs || [])).find(x => x[1] === route);
    const name = (subOf && subOf[0]) || String(PP_CRUMBS[route] || '').split(' › ').pop() || 'Home';
    // 2026-12-17 (Ben, pick 5): the copies waiting for an answer lead the name on every page, so
    // hovering over the pinned PageProof tab shows the exact number.
    const n = PP_BADGES.newCopies ? `(${Number(PP_BADGES.newCopies).toLocaleString()}) ` : '';
    document.title = n + name + ' · PageProof';
  } catch (e) { /* keep the old title */ }
  ppTabIcon(PP_BADGES.newCopies);
  if (typeof ppSideLive === 'function') ppSideLive();
  ppPlaceStatus();
}

// ---------- the folding menu (2026-12-23, Ben's picks 17 and 18) ----------
// On every page the menu is a strip of icons, so the page gets the room. Point at it (or reach it with
// Tab) and it opens over the page; the short wait means passing over it on the way somewhere else
// doesn't open it. The pin keeps it open beside the page, remembered on this computer. Windows of
// 900 px and less keep the ☰ button.
const ppSidePinned = () => { try { return localStorage.getItem('ppSidePin') === '1'; } catch (e) { return false; } };
let ppSideT = 0, ppSideHeld = false;
function ppSideOpen(on, wait = 0) {
  clearTimeout(ppSideT);
  const go = () => { if (on || !ppSideHeld) document.body.classList.toggle('side-over', on); };
  if (wait) ppSideT = setTimeout(go, wait); else go();
}
// The tour points at the menu's names, so it holds the menu open until it ends.
function ppSideHold(on) { if (on === ppSideHeld) return; ppSideHeld = on; ppSideOpen(on); }
(() => {
  const side = document.getElementById('side');
  if (!side || !document.querySelector('.app')) return;
  document.body.classList.toggle('side-pinned', ppSidePinned());
  side.addEventListener('mouseenter', () => ppSideOpen(true, 140));
  side.addEventListener('mouseleave', () => { if (!side.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) ppSideOpen(false, 220); });
  side.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) ppSideOpen(true); });
  side.addEventListener('focusout', e => { if (!side.contains(e.relatedTarget) && !side.matches(':hover')) ppSideOpen(false, 60); });
  side.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('side-over')) { e.stopPropagation(); document.activeElement.blur(); ppSideOpen(false); } });
  side.addEventListener('click', e => {
    if (!e.target.closest('#sidePin')) return;
    const on = !ppSidePinned();
    try { localStorage.setItem('ppSidePin', on ? '1' : '0'); } catch (er) { /* not remembered */ }
    document.body.classList.toggle('side-pinned', on);
    const b = document.getElementById('sidePin');
    b.setAttribute('aria-pressed', on); b.title = on ? 'Fold the menu to a strip of icons when you are not using it' : 'Keep the menu open';
    dispatchEvent(new Event('resize'));   // the page got wider or narrower
  });
})();

// ---------- the number on the tab's icon (2026-12-17, Ben picks 2a, 3 blue, 4 short) ----------
// A pinned tab shows only its icon, so the copies waiting for an answer are drawn on it: a blue
// pill at the bottom right. Big numbers are shortened (386, 1.3k, 12k); the tab's name has the
// exact number. Nothing waiting: the plain logo. (The toolbar icon stays without a number.)
const ppTabShort = n => n < 1000 ? String(n) : n < 10000 ? (Math.round(n / 100) / 10 + 'k').replace('.0k', 'k') : Math.floor(n / 1000) + 'k';
let ppTabIconWas = null, ppTabIconImg = null;
function ppTabIcon(n) {
  try {
    const link = document.querySelector('link[rel="icon"]');
    if (!link || !document.getElementById('side')) return;   // the app pages only
    n = Math.max(0, Number(n) || 0);
    if (n === ppTabIconWas) return;
    ppTabIconWas = n;
    if (!n) { link.href = 'icons/icon32.png'; return; }
    const draw = () => {
      if (ppTabIconWas !== n) return;
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d');
      x.drawImage(ppTabIconImg, 0, 0, 32, 32);
      const t = ppTabShort(n);
      x.font = (t.length > 2 ? 'bold 15px' : 'bold 18px') + ' "Segoe UI", Arial, sans-serif';
      const w = Math.min(32, Math.max(19, x.measureText(t).width + 8)), h = 19, l = 32 - w, tp = 32 - h;
      const pill = (px, py, pw, ph, r) => { x.beginPath(); if (x.roundRect) x.roundRect(px, py, pw, ph, r); else x.rect(px, py, pw, ph); x.fill(); };
      x.fillStyle = '#fff'; pill(l - 1.5, tp - 1.5, w + 3, h + 3, 11);
      x.fillStyle = '#2563EB'; pill(l, tp, w, h, 9.5);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, l + w / 2, tp + h / 2 + 1);
      link.href = c.toDataURL('image/png');
    };
    if (ppTabIconImg && ppTabIconImg.complete) return draw();
    ppTabIconImg = new Image(); ppTabIconImg.onload = draw; ppTabIconImg.src = 'icons/icon32.png';
  } catch (e) { /* keep the plain logo */ }
}

// ---------- the status tiles (calm look) ----------
// One element, kept for the whole life of the page and put back at the top right of whatever page
// is showing: beside the page title, or in the top bar when a page has no title line.
const PP_STATUS_EL = (() => {
  const d = document.createElement('div');
  d.id = 'statusLine'; d.className = 'stiles'; d.hidden = true;
  d.setAttribute('role', 'status'); d.setAttribute('aria-label', 'PageProof status');
  return d;
})();
function ppPlaceStatus() {
  const view = document.getElementById('view');
  if (!view) return;
  const head = view.querySelector('.head');
  let home = head && head.querySelector('.headact');
  if (head && !home) { home = document.createElement('div'); home.className = 'row headact'; head.appendChild(home); }
  if (!home) home = document.querySelector('.top .topr');
  if (home && (PP_STATUS_EL.parentNode !== home || home.firstChild !== PP_STATUS_EL)) home.prepend(PP_STATUS_EL);
}
try {
  new MutationObserver(() => { if (!PP_STATUS_EL.isConnected || !PP_STATUS_EL.closest('.head, .topr')) ppPlaceStatus(); else if (PP_STATUS_EL.closest('.topr') && document.querySelector('#view .head')) ppPlaceStatus(); })
    .observe(document.getElementById('view'), { childList: true, subtree: true });
} catch (e) { /* no page yet */ }

// ---------- light / dark ----------
async function ppTheme(next) {
  if (next) { await ppApi.storage.local.set({ ppTheme: next }); document.documentElement.dataset.theme = next; }
  const t = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const b = document.getElementById('themeBtn');
  if (b) { b.innerHTML = ic(t === 'dark' ? 'sun' : 'moon', 18); b.title = t === 'dark' ? 'Switch to light' : 'Switch to dark'; }
}

// ---------- little notes at the bottom ----------
let ppToastTimer;
function toast(msg, undo) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  if (undo) {
    const b = document.createElement('button');
    b.className = 'btn'; b.style.cssText = 'min-height:28px;margin-left:8px;padding:0 10px';
    b.textContent = '↶ Undo'; b.onclick = () => { el.classList.remove('show'); undo(); };
    el.append(' ', b);
  }
  el.classList.add('show');
  clearTimeout(ppToastTimer);
  ppToastTimer = setTimeout(() => el.classList.remove('show'), undo ? 6000 : 2600);
}

// ---------- hover help ----------
const GLOSS = {
  'New': 'Found by a search and not answered yet.',
  'Stolen': 'You said this copy is used without permission.',
  'Licensed': 'You said they are allowed to use it. It stays green and won\'t ask again.',
  'Removed': 'You said you don\'t want it. Hidden for this photo.',
  'Lines up': 'How much of the shared area matches your client\'s photo, after lining the two up. 80% or more is almost always the same photo.',
  'Quiet': 'No copies after several searches, so it is searched less often. Any new find wakes it up.',
  'High priority': 'Searched next, then again every 3 days.',
  'Popular': 'Searched again every 7 days, because popular photos get copied most.',
  'Priority': 'Priority clients are searched right after High priority photos, before everyone else.',
  'Registered': 'The copyright office has registered this photo. This is the VA number.',
  'Application': 'The application (case) number from the copyright office.',
  'Same photo': 'PageProof lined the two up and they are the same picture.',
  'Same page': 'This page was also found under other addresses (its phone version, share links, tracking bits). They are one copy, so one answer covers them all.',
  'Maybe': 'A few details match. Worth a closer look with Compare.',
  'Light': 'An older or busy computer: PageProof does one thing at a time.',
  'Normal': 'A typical computer: two photo checks and two search tabs at once.',
  'Strong': 'A fast computer: up to four photo checks and three search tabs at once.',
  'Strong claim': 'Your client\'s same photo, on a site you marked Stolen before, that sells something, or that took the credit off.',
  'Gentle': '1 photo every 10 minutes. Barely noticeable.',
  'Steady': '1 photo every 5 minutes.',
  'Faster': '1 photo every 2 minutes, quicker after each calm hour. What PageProof starts on. It drops to Steady for the rest of the day if Google asks "are you a robot?".',
  'Fingerprint': 'A SHA-256 code worked out from the file. Change one dot in the file and the code changes completely.',
  'Trusted timestamp': 'An outside time service signs the fingerprints, proving the files existed at that moment.'
};
function ppAddHelp(root = document) {
  root.querySelectorAll('.tag,th,.tabs button,.seg button,.chip,[data-gloss]').forEach(el => {
    if (el.dataset.help) return;
    const first = el.childNodes[0];
    const t = (el.dataset.gloss || (first && first.nodeType === 3 ? first.textContent : el.textContent)).trim();
    if (GLOSS[t]) { el.dataset.help = GLOSS[t]; el.classList.add('hashelp'); }
  });
}
(() => {
  const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip);
  let t;
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-help]'); clearTimeout(t);
    if (!el) { tip.hidden = true; return; }
    t = setTimeout(() => {
      tip.textContent = el.dataset.help; tip.hidden = false;
      const b = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
      let x = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)), y = b.top - h - 8;
      if (y < 8) y = b.bottom + 8;
      tip.style.left = x + 'px'; tip.style.top = y + 'px';
    }, 250);
  });
  document.addEventListener('scroll', () => { tip.hidden = true; }, true);
  // Keyboard: a focused (i) shows its help like a hover does (the glass look's small print, 2026-12-21).
  document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('[data-help][tabindex]')) e.target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
})();

// ---------- small building blocks ----------
// The small line above a page title says where the page lives in the menu. Old section names
// (from before the short menu) map to today's, and a line that only repeats the title is left out.
// 4.14: every page starts the same way. The small line above the title is the menu item the page
// lives under (Home keeps its date), and the buttons on the right have at most ONE blue main
// button, always last (ppTidyHead, run after each page is drawn).
const ppSection = () => { const r = (location.hash.slice(1).split('?')[0] || 'home'); const m = PP_MENU.find(x => x.id === (PP_ROUTES[r] || [])[0]); return m && m.id !== 'home' ? m.label : ''; };
const head = (eyebrow, title, lede, right = '') => { const e = ppSection() || eyebrow; return `<div class="head"><div class="l"><div class="eyebrow">${e === title ? '' : esc(e)}</div><h1>${e && e === ppSection() && e !== title && !String(title).includes(e + ' ›') ? `<span class="bc">${esc(e)}</span><span class="bcs" aria-hidden="true">›</span>` : ''}${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>${right ? `<div class="row headact">${right}</div>` : ''}</div>`; };
function ppTidyHead(root) {
  const r = root.querySelector('.head > .headact'); if (!r) return;
  const btns = [...r.children].filter(b => b.classList.contains('btn'));
  const prim = btns.filter(b => b.classList.contains('primary'));
  prim.slice(0, -1).forEach(b => b.classList.remove('primary'));
  const main = prim[prim.length - 1];
  if (main && r.lastElementChild !== main) r.append(main);
}
const fmtDate = iso => { try { return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso || ''; } };
const site = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url || ''; } };
// Only web links and pictures go into the page (never javascript: or other odd addresses).
const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? esc(u) : '#');
const safeImg = u => (/^(https?:\/\/|data:image\/(png|jpe?g|webp|gif|avif);|blob:)/i.test(String(u || '')) ? esc(u) : 'icons/icon48.png');

// ---------- second check-up (pick 8): keyboard for folds ----------
// Rows that open or fold something ("1 more from …", client headings) are reached with Tab.
// Enter or Space works like a click, and the focus comes back to the same row after the page redraws.
document.addEventListener('keydown', e => {
  const t = e.target;
  if (!(t instanceof HTMLElement) || (e.key !== 'Enter' && e.key !== ' ') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (t.matches('button, a, input, select, textarea, summary') || t.getAttribute('role') !== 'button' || !t.hasAttribute('tabindex') || !t.dataset.act) return;
  e.preventDefault(); e.stopPropagation();
  const act = t.dataset.act, v = t.dataset.v;
  t.click();
  const back = () => { const el = document.querySelector(`[data-act="${CSS.escape(act)}"]${v != null ? `[data-v="${CSS.escape(v)}"]` : ''}[tabindex]`); if (el && document.activeElement !== el) el.focus({ preventScroll: true }); };
  setTimeout(back, 60); setTimeout(back, 400);
}, true);
// A Settings fold's switch sits over its heading (outside it): keep it lined up with the stand-in.
function ppSxCtl() {
  for (const o of document.querySelectorAll('.sx-hold > .sx-ctlout')) {
    const h = o.parentElement, g = h.querySelector(':scope > .sx-det > summary .sx-ghost');
    if (!g) continue;
    const w = Math.ceil(o.getBoundingClientRect().width);
    if (w && g.style.width !== w + 'px') g.style.width = w + 'px';
    const a = g.getBoundingClientRect(), b = h.getBoundingClientRect();
    if (!a.height) continue;
    o.style.top = Math.round(a.top - b.top) + 'px'; o.style.height = Math.round(a.height) + 'px';
    o.style.right = Math.round(b.right - a.right) + 'px';
  }
}
new MutationObserver(() => { if (document.querySelector('.sx-ctlout')) requestAnimationFrame(ppSxCtl); }).observe(document.documentElement, { childList: true, subtree: true });
addEventListener('resize', () => requestAnimationFrame(ppSxCtl));

// While a drop-down is open, its keys belong to it: typing a letter jumps in the list and never
// answers a copy (the open list's entries hold the cursor, not the box itself).
addEventListener('keydown', e => { if (e.target && e.target.closest && e.target.closest('option')) e.stopPropagation(); }, true);

// A drop-down never opens past the edge of the page. On a laptop "Hide tags" sits at the start of the
// second line, and its menu opened over the menu on the left. --dd-in is how far it slides back in.
document.addEventListener('toggle', e => {
  const d = e.target; if (!d.matches || !d.matches('details.ddw') || !d.open) return;
  const m = d.querySelector(':scope > .ddm'), root = document.documentElement; if (!m) return;
  root.style.setProperty('--dd-in', '0px');
  const r = m.getBoundingClientRect(), v = document.getElementById('view'), lo = Math.max(8, v ? v.getBoundingClientRect().left : 0), hi = root.clientWidth - 8;
  root.style.setProperty('--dd-in', Math.round(r.left < lo ? lo - r.left : r.right > hi ? Math.max(lo - r.left, hi - r.right) : 0) + 'px');
}, true);
