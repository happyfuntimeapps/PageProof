// Reverse image search: search many pictures on Google Lens, Yandex and Bing at once.
// One page, three views:
//   revsearch.html                -> pick photos and press Search (shown inside the full PageProof page)
//   revsearch.html?job=ID         -> the results window (also runs the searches)
//   revsearch.html?view=past      -> all searches (shown inside the full PageProof page)
// Daily batch and Keep searching (photos from the shared Google Drive) live on the full PageProof
// page (app.html#keep); hidden and approved sites on app.html#hidden.
// The searches run in normal tabs of your own browser. rsearch.js (on the Google, Yandex
// and Bing pages) hands each picture over and reads the links back.
PP_STEP('the search page starting');
const api = globalThis.browser || globalThis.chrome;
const $ = id => document.getElementById(id);
// Timers come from a small worker (timer-worker.js): a hidden page's own timers are slowed to
// about once a minute, which made a big search stall when its page was not on screen.
const CLOCK = (() => {
  let w = null, n = 0;
  const cbs = new Map();
  try {
    w = new Worker('timer-worker.js');
    w.onmessage = e => { const c = cbs.get(e.data.id); if (c) { if (c.once) cbs.delete(e.data.id); c.fn(); } };
  } catch (e) { w = null; }
  return {
    after(ms, fn) { if (!w) return setTimeout(fn, ms); const id = ++n; cbs.set(id, { fn, once: true }); w.postMessage({ type: 'after', id, ms }); return id; },
    every(ms, fn) { if (!w) return setInterval(fn, ms); const id = ++n; cbs.set(id, { fn }); w.postMessage({ type: 'every', id, ms }); return id; },
  };
})();
const sleep = ms => new Promise(r => CLOCK.after(ms, r));
// Lets other work run for a moment without a timer: browsers slow timers right down while the
// window is minimized, which used to stall the photo checks for hours.
const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const rand = ([a, b]) => a + Math.random() * (b - a);
const PARAMS = new URLSearchParams(location.search);
const VIEW = PARAMS.get('job') ? 'results' : (PARAMS.get('view') || 'setup');
// Big searches you start yourself (4.11) run inside the pinned Keep searching tab, in a hidden
// frame (revsearch.html?job=ID&bg=1), so no PageProof tab has to stay open and nothing pulls you
// away from your work. Any results page you open for such a search only WATCHES it: it reads the
// saved search every 2 seconds and never runs or saves it itself.
const BG = PARAMS.get('bg') === '1';
const BG_LIST = 'fcBgJobs';
async function bgQueued(id) { try { return ((await api.storage.local.get(BG_LIST))[BG_LIST] || []).includes(id); } catch (e) { return false; } }
async function bgQueue(id) {
  const q = (await api.storage.local.get(BG_LIST))[BG_LIST] || [];
  if (!q.includes(id)) q.push(id);
  await api.storage.local.set({ [BG_LIST]: q });
  api.runtime.sendMessage({ type: 'fcBgStart' }).catch(() => {});
}

const ENGINES = {
  google: { name: 'Google Lens', short: 'Google', start: 'https://www.google.com/imghp?hl=en', what: 'exact matches', letter: '' },
  yandex: { name: 'Yandex', short: 'Yandex', start: 'https://yandex.com/images/search?rpt=imageview', what: 'sites with this picture', letter: 'Y' },
  bing: { name: 'Bing', short: 'Bing', start: 'https://www.bing.com/images', what: 'pages with this picture', letter: 'b' },
};
// "per": searches at the same time on each site. "gap": pause before the next one (ms).
const SPEED = {
  careful: { label: 'Careful', per: 1, gap: [6000, 10000], hint: 'Careful: one at a time per site, longer pauses. Slowest, safest.' },
  normal: { label: 'Normal', per: 2, gap: [3000, 6000], hint: 'Normal: 2 at a time per site (the 3 sites run side by side), short random pauses. Fewest robot checks for the speed.' },
  quick: { label: 'Quick', per: 3, gap: [1000, 2500], hint: 'Quick: 3 at a time per site, very short pauses. More likely to get a robot check.' },
};
const MAX_PICS = 50;
const TASK_TIMEOUT = 75000;
const GROUP_COLORS = ['blue', 'red', 'green', 'purple', 'orange', 'cyan', 'pink', 'yellow', 'grey'];

// ---------- tiny DOM helper (text from web pages always goes in as text, never as HTML) ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const fav = e => h('span', { class: 'fav ' + e, text: ENGINES[e].letter });
const plural = (n, word, many) => n + ' ' + (n === 1 ? word : (many || word + 's'));
function side(...kids) {
  $('side').replaceChildren(h('div', { class: 'brand' }, h('img', { src: 'icons/icon48.png', alt: '', width: 22, height: 22 }), ' PageProof'), ...kids.flat().filter(Boolean));
  backLink();
}
function banner(kids, cls) {
  const b = $('banner');
  if (!kids) { b.hidden = true; b.replaceChildren(); return; }
  b.className = cls || '';
  b.replaceChildren(...[].concat(kids).filter(Boolean));
  b.hidden = false;
}
function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const openTab = url => api.tabs.create({ url });
// Go to a search's results: switch to its tab if it is already open (a search keeps running
// in that tab, so we never open a second copy of it), otherwise open it.
async function goResults(id) {
  const hash = 'results?job=' + encodeURIComponent(id);
  // Inside the full PageProof page: just switch to that search there.
  try { if (window.top !== window && /\/app\.html$/.test(window.top.location.pathname)) { window.top.location.hash = hash; return; } } catch (e) { /* not inside PageProof */ }
  try {
    const o = (await api.storage.local.get('rsOpenJob')).rsOpenJob;
    if (o && o.id === id) {
      const t = await api.tabs.get(o.tab);                 // fails if that tab was closed
      await api.tabs.update(t.id, /app\.html/.test(t.url || '') ? { active: true, url: appUrl(hash) } : { active: true }); await api.windows.update(t.windowId, { focused: true });
      return;
    }
  } catch (e) { /* not open any more */ }
  openTab(appUrl(hash));
}
// On the other PageProof pages, offer a way back to the search that is open.
async function backLink() {
  if (VIEW === 'results') return;
  try {
    const o = (await api.storage.local.get('rsOpenJob')).rsOpenJob;
    if (!o || !o.tab) return;
    await api.tabs.get(o.tab);                             // still open?
    const links = document.querySelector('#side .links');
    if (!links || links.querySelector('.back')) return;
    links.prepend(h('a', { class: 'back', href: '#', text: '↩ Back to search results', onclick: e => { e.preventDefault(); goResults(o.id); } }));
  } catch (e) { /* ignore */ }
}
const page = q => api.runtime.getURL('revsearch.html' + (q ? '?' + q : ''));
// A page of the full PageProof page (app.html#route). Inside it, just switch page; in the
// results window, open it in a new tab.
const appUrl = r => api.runtime.getURL('app.html#' + r);
function goApp(r, e) {
  if (e) e.preventDefault();
  if (window.top !== window) { window.top.location.hash = r; return; }
  openTab(appUrl(r));
}
const appLink = (r, text) => h('a', { href: appUrl(r), text, onclick: e => goApp(r, e) });

async function getSettings() {
  const s = (await api.storage.local.get('rsSettings')).rsSettings || {};
  return { engines: { google: true, yandex: true, bing: true, ...(s.engines || {}) }, speed: SPEED[s.speed] ? s.speed : 'normal', closeTabs: true };   // always: every open search tab costs memory
}
const setSettings = s => api.storage.local.set({ rsSettings: s });

// ---------- the Documents\PageProof folder banner ----------
// Chrome will not let extensions use Documents itself (it calls it a "system" folder),
// but a folder inside Documents is fine, so we ask for a PageProof folder there.
const SETUP_STEPS = 'Press "Set up PageProof folder". The window opens in Documents: click "New folder", name it PageProof, then click "Select Folder". If you already have a PageProof folder, just pick it and your lists come back.';
async function docsBanner(after) {
  if (!RS_DOCS.supported) return false;
  const st = await RS_DOCS.state();
  if (st === 'granted') return false;
  if (sessionStorage.getItem('rsDocsLater') && VIEW !== 'lists' && VIEW !== 'folder') return false;
  const done = async () => { banner(null); await RS_LISTS.load(); if (after) after(); };
  if (st === 'prompt') {
    banner([h('span', {}, h('b', { text: 'One click needed: ' }), 'PageProof needs your OK to use its Documents\\PageProof folder (your hidden and approved sites, and your pictures folder).'),
      h('span', { class: 'sp' }), h('button', { text: 'Allow', onclick: async () => { if (await RS_DOCS.allow()) done(); } })]);
  } else {
    banner([h('span', {}, h('b', { text: 'Keep your site lists safe: ' }), 'PageProof saves your hidden and approved sites (and your pictures folder) in Documents\\PageProof, so updates and reinstalls never lose them. ' + SETUP_STEPS),
      h('span', { class: 'sp' }), h('button', { text: '📂 Set up PageProof folder', onclick: async () => { try { await RS_DOCS.choose(); done(); } catch (e) { if (e.name === 'PhotosFolder' || e.name === 'InstallFolder') banner([h('span', { text: e.message })], 'info'); /* else: closed the picker */ } } }),
      VIEW !== 'lists' && VIEW !== 'folder' ? h('button', { class: 'btn', text: 'Not now', onclick: () => { sessionStorage.setItem('rsDocsLater', '1'); banner(null); } }) : null], 'info');
  }
  return true;
}

// =====================================================================================
// Getting pictures ready
// =====================================================================================
const prepare = (file, extra) => RS_JOB.prepare(file, extra);

async function filesFromDrop(dt) {
  const out = [];
  const walk = async entry => {
    if (entry.isFile) { const f = await new Promise((res, rej) => entry.file(res, rej)).catch(() => null); if (f) out.push(f); return; }
    if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise(res => reader.readEntries(res, () => res([])));
        if (!batch.length) break;
        for (const e of batch) await walk(e);
      }
    }
  };
  const entries = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (entries.length) { for (const e of entries) await walk(e); } else out.push(...dt.files);
  return out.filter(f => /^image\//.test(f.type) || RS_UTIL.IMAGE_EXT.test(f.name));
}

async function fileFromUrl(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const b = await r.blob();
  if (!/^image\//.test(b.type)) throw new Error('not a picture');
  let name = decodeURIComponent((new URL(url).pathname.split('/').pop() || 'picture').slice(0, 80));
  if (!RS_UTIL.IMAGE_EXT.test(name)) name += '.' + (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  return new File([b], name, { type: b.type });
}

// Start a search with these photos: save it, then open the results window.
async function startJob(pics, opts) {
  const job = await RS_JOB.create(pics, opts);
  if (!job) { banner([h('b', { text: 'Tick at least one site to search on.' })], 'bad'); return null; }
  await RS_JOB.open(job);
  return job;
}

// =====================================================================================
// View 1: pick pictures
// =====================================================================================
const draft = [];
let draftNotes = [];

async function addToDraft(files) {
  const room = MAX_PICS - draft.length;
  const list = [...files].filter(f => /^image\//.test(f.type) || RS_UTIL.IMAGE_EXT.test(f.name));
  if (!list.length) return;
  draftNotes = [];
  if (list.length > room) draftNotes.push('Only ' + MAX_PICS + ' pictures fit in one search. ' + (list.length - room) + ' were left out.');
  renderSetup(true);
  for (const f of list.slice(0, room)) {
    const p = await prepare(f);
    if (p.error) draftNotes.push(p.error);
    else if (draft.some(d => d.hash === p.hash)) draftNotes.push(p.name + ' is already in the list.');
    else draft.push(p);
    renderSetup(true);
  }
  renderSetup();
}

// UI overhaul (batch 3): New search, All searches and Search results use the main PageProof look
// (page heading, cards, tiles) with no inner side panel of their own.
function plain(on, wide) { document.body.classList.toggle('plain', on); document.body.classList.toggle('with-side', !on); document.body.classList.toggle('wide', !!(on && wide)); }
// ---- calm look (batch 6): icons and small builders for New search and Search results.
// The icons are fixed drawings from this file; text from web pages still only goes in as text.
const NIC = {
  cal: '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5 1.8v2.4M11 1.8v2.4M5 9h1.5M7.3 9h1.5M9.6 9h1.5M5 11.3h1.5M7.3 11.3h1.5"/>',
  loop: '<path d="M13 6.5A5 5 0 0 0 3.6 5M3 9.5A5 5 0 0 0 12.4 11"/><path d="M3.3 2.4 3.6 5l2.6-.4M12.7 13.6l-.3-2.6-2.6.4"/>',
  trash: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>',
  star: '<path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
  up: '<path d="M4 10l4-4 4 4"/>',
  add: '<path d="M8 3v10M3 8h10"/>',
  photo: '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.5" cy="6.3" r="1.3"/><path d="m2 12 3.8-3.6 2.7 2.4 2.2-1.8L14 12"/>',
  folder: '<path d="M1.5 4.5a1 1 0 0 1 1-1h3.3l1.4 1.5h6.3a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/>',
  link: '<path d="M6.5 9.5 9.5 6.5M7 4.5l1.2-1.2a2.6 2.6 0 0 1 3.7 3.7L10.7 8.2M9 11.5l-1.2 1.2a2.6 2.6 0 0 1-3.7-3.7L5.3 7.8"/>',
  clear: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>',
  search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4 14 14"/>',
  x: '<path d="M4 4l8 8M12 4l-8 8"/>',
  tabs: '<rect x="1.5" y="4.5" width="13" height="9" rx="1.5"/><path d="M1.5 7.5h13M4 2.5h8"/>',
  check: '<path d="M3 8.5 6.5 12 13 4.5"/>',
  copies: '<rect x="2" y="4.5" width="8" height="9" rx="1"/><path d="M5 4.5V3a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-3"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1"/>',
  again: '<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2.5 2.5v2.6h2.6"/>',
  pdf: '<path d="M4 1.5h5.5L12.5 4.5v10h-8.5z"/><path d="M9.5 1.5v3h3M6 9h4.5M6 11.5h4.5"/>',
  sheet: '<rect x="2" y="2.5" width="12" height="11" rx="1"/><path d="M2 6h12M2 9.5h12M6 2.5v11"/>',
  review: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  chev: '<path d="m6 3.5 4.5 4.5L6 12.5"/>',
  dn: '<path d="M4 6l4 4 4-4"/>',
  clock: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/>',
  open: '<path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/>',
  compare: '<rect x="1.5" y="3" width="6" height="10" rx="1"/><rect x="8.5" y="3" width="6" height="10" rx="1"/>',
  info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.8v.1"/>',
  pin: '<path d="M6 2.5h4l-.6 4 2.1 2H4.5l2.1-2zM8 8.5v5"/>',
  play: '<path d="M5 3.2v9.6L12.6 8z"/>',
  pause: '<path d="M5.5 3.5v9M10.5 3.5v9"/>',
  skip: '<path d="M3.5 3.5 9 8l-5.5 4.5zM12 3.5v9"/>',
};
function ni(name, z = 16) {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 16 16" width="${+z}" height="${+z}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NIC[name] || ''}</svg>`;
  return t.content.firstChild;
}
const nbtn = (icon, text, cls, props) => h('button', { class: 'nbtn ' + (cls || ''), ...(props || {}) }, icon ? ni(icon) : null, text);
const nsq = (color, icon, z = 36) => h('span', { class: 'ksq', style: `--c:${color};width:${z}px;height:${z}px` }, ni(icon));
const NENG = { google: ['G', 'g'], yandex: ['Y', 'y'], bing: ['B', 'b'] };
const nbadge = (e, big) => h('span', { class: 'keng ' + NENG[e][1] + (big ? ' big' : ''), 'aria-hidden': 'true', text: NENG[e][0] });
const kn1 = (title, sub) => h('span', { class: 'kn1' }, h('b', {}, title), sub != null ? h('span', {}, sub) : null);
const nhead = (crumb, title, ...right) => h('div', { class: 'nhead' }, h('h1', {}, h('span', { class: 'bc', text: crumb + ' ›' }), ' ' + title), h('span', { class: 'sp' }), ...right);
const nthumb = (src, cls) => src ? h('img', { class: cls || '', src, alt: '' }) : h('span', { class: 'nnoimg ' + (cls || '') }, ni('photo', 22));
const SETUP = { link: false };

// Keep searching's Pause also holds every big search, because they run in the same small pinned
// tab. Ben saw a 10-photo search sit at 0% with every photo Waiting and no word why, so each page
// that starts or shows a big search says so, with a Resume button right there.
const KPAUSE = { on: false };
async function kpauseLoad() { try { KPAUSE.on = !!(await api.storage.local.get('fcPause')).fcPause; } catch (e) { KPAUSE.on = false; } }
async function kResume() {
  await api.storage.local.remove(['fcPause', 'fcPauseUntil', 'fcPauseAway']);
  api.runtime.sendMessage({ type: 'fcKeepWake' }).catch(() => {});
  api.runtime.sendMessage({ type: 'fcBgStart' }).catch(() => {});
}
function pauseBar(text) {
  if (!KPAUSE.on) return null;
  return h('div', { class: 'kbar warn pause', id: 'pauseBar', role: 'alert' }, h('span', { class: 'nbi' }, ni('pause', 20)),
    h('div', {}, h('b', { text: 'Searching is paused' }), h('span', { text: text })),
    h('span', { class: 'sp' }), nbtn('play', 'Resume', 'acc', { id: 'pauseResume', title: 'Resume Keep searching and big searches', onclick: kResume }));
}

let setupN = 0;     // only the newest drawing goes on screen
async function renderSetup(busy) {
  plain(true);
  const me = ++setupN;
  const s = await getSettings();
  let recentJobs = [];
  try { recentJobs = await RS_DB.recentJobs(3, j => !(j.kind === 'keep' && j.pics.length === 1)); } catch (e) { /* none yet */ }
  if (me !== setupN) return;
  const save = () => setSettings(s).then(() => renderSetup());
  const n = draft.length, nEng = Object.values(s.engines).filter(Boolean).length;
  const secs = Math.round(n * (SPEED[s.speed].gap[0] + SPEED[s.speed].gap[1]) / 2000 / SPEED[s.speed].per + 15);
  const notes = draftNotes.length ? h('div', { class: 'kbar info nnotes', role: 'status' }, h('span', { class: 'nbi' }, ni('info', 20)), h('div', {}, draftNotes.map(t => h('span', { text: t }))),
    h('button', { class: 'kx', title: 'Close', 'aria-label': 'Close', onclick: () => { draftNotes = []; renderSetup(); } }, ni('x', 12))) : null;
  const pick = () => $('filePick').click();
  const addLink = async input => {
    const u = input.value.trim();
    if (!/^https?:\/\//i.test(u)) { input.focus(); return; }
    SETUP.link = false;
    try { await addToDraft([await fileFromUrl(u)]); } catch (err) { draftNotes = ['Could not get a picture from ' + u.slice(0, 80) + ' (' + err.message + ')']; renderSetup(); }
  };
  const cmd = big => [
    nbtn('add', 'Add photos', (n ? '' : 'acc') + (big ? ' big' : ''), { disabled: n >= MAX_PICS, id: 'addPhotos', onclick: pick }),
    nbtn('folder', 'From my clients\' photos', big ? 'big' : '', { onclick: e => goApp('clients', e) }),
    nbtn('link', 'Paste a link', big ? 'big' : '', { id: 'pasteLink', disabled: n >= MAX_PICS, onclick: () => { SETUP.link = !SETUP.link; renderSetup().then(() => { const i = $('linkIn'); if (i) i.focus(); }); } })];
  const linkRow = SETUP.link ? h('form', { class: 'nlinkrow', onsubmit: e => { e.preventDefault(); addLink($('linkIn')); } },
    h('input', { type: 'url', id: 'linkIn', placeholder: 'https://… the address of a picture', 'aria-label': 'Address of a picture' }),
    nbtn('add', 'Add', 'acc', { type: 'submit' }), nbtn('', 'Cancel', 'ghost', { type: 'button', onclick: () => { SETUP.link = false; renderSetup(); } })) : null;
  const photos = n || busy
    ? h('section', { class: 'card npcard', 'aria-label': 'Photos' },
      h('div', { class: 'nph' }, h('h2', {}, busy ? 'Getting your pictures ready…' : 'Photos', ' ', h('span', { class: 'kfaint', text: n + ' of ' + MAX_PICS })), h('span', { class: 'sp' }),
        h('div', { class: 'ncmd' }, cmd(false), h('span', { class: 'cmdsep' }), nbtn('clear', 'Clear all', 'ghost', { id: 'clearAll', disabled: !n, onclick: () => { draft.length = 0; draftNotes = []; renderSetup(); } }))),
      linkRow,
      h('div', { class: 'ngrid', id: 'draftGrid' }, draft.map((p, i) => h('figure', { class: 'nt', title: p.name + ' · ' + p.w + ' × ' + p.h },
        h('div', { class: 'ni' }, h('img', { src: p.thumb, alt: '' }), h('span', { class: 'nbn', text: i + 1 }),
          h('button', { class: 'nx', title: 'Take this photo out', 'aria-label': 'Take ' + p.name + ' out', onclick: () => { draft.splice(i, 1); renderSetup(); } }, ni('x', 12))),
        h('figcaption', {}, h('b', { text: p.name }), h('span', { text: p.w.toLocaleString() + ' × ' + p.h.toLocaleString() })))),
        n < MAX_PICS ? h('button', { class: 'nt nadd', onclick: pick }, h('span', {}, ni('add', 28)), 'Add more') : null),
      h('div', { class: 'ndropline' }, ni('photo'), h('span', { text: 'Drop more photos or a whole folder anywhere on this page, or paste them with Ctrl+V.' })))
    : h('section', { class: 'card npcard isempty', 'aria-label': 'Photos' },
      h('div', { class: 'nph' }, h('h2', {}, 'Photos ', h('span', { class: 'kfaint', text: '0 of ' + MAX_PICS }))),
      h('div', { class: 'ndrop' }, h('span', { class: 'nbigic' }, ni('photo', 56)),
        h('h3', { text: 'Drop photos or a folder here' }), h('p', { class: 'kmuted', text: 'Up to ' + MAX_PICS + ' photos at once. JPG, PNG, HEIC, TIFF and AVIF.' }),
        h('div', { class: 'nbtns' }, cmd(true)), linkRow,
        h('p', { class: 'kfaint', text: 'You can also paste pictures or links with Ctrl+V.' })));
  const ENG_WHAT = { google: 'Full search of every photo. Finds exact matches.', yandex: 'Finds sites with this picture. Good at faces and crops.', bing: 'Finds pages with this picture. Good at news and shop sites.' };
  const sites = h('section', { class: 'card nset', id: 'searchOn', 'aria-label': 'Search on' }, h('h2', { class: 'kh2' }, 'Search on ', h('span', { class: 'kfaint', text: nEng + ' of 3' })),
    Object.entries(ENGINES).map(([k, e]) => h('label', { class: 'nsr' }, nbadge(k, true), kn1(e.name, ENG_WHAT[k]),
      h('span', { class: 'wswl', text: s.engines[k] ? 'On' : 'Off' }),
      h('span', { class: 'nsw' }, h('input', { type: 'checkbox', checked: s.engines[k], 'aria-label': e.name, onchange: ev => { s.engines[k] = ev.target.checked; save(); } }), h('i')))));
  const SP = { careful: 'One photo at a time on each site, longer pauses. Slowest, safest.', normal: '2 at a time on each site, short pauses. Fewest robot checks for the speed.', quick: '3 at a time on each site. More likely to get a robot check.' };
  const speed = h('section', { class: 'card nset', id: 'speedCard', role: 'radiogroup', 'aria-label': 'Speed' }, h('h2', { class: 'kh2', text: 'Speed' }),
    Object.entries(SPEED).map(([k, v]) => h('label', { class: 'nrad' + (s.speed === k ? ' on' : '') },
      h('input', { type: 'radio', name: 'speed', value: k, checked: s.speed === k, onchange: () => { s.speed = k; save(); } }), h('span', { class: 'wrad' }, h('i')),
      h('span', { class: 'kn1' }, h('b', {}, v.label, k === 'normal' ? h('span', { class: 'ktag', text: 'Best for most' }) : null), h('span', { text: SP[k] })))));
  const why = !n ? 'Add at least one photo first.' : !nEng ? 'Turn on at least one search site.' : '';
  const go = nbtn('search', 'Search ' + (n ? plural(n, 'photo') : 'photos'), 'acc huge', { id: 'goSearch', disabled: !!why, title: why, onclick: async () => {
    go.disabled = true;
    const job = await startJob(draft.slice());
    if (job) { draft.length = 0; draftNotes = ['Search started. You can add more photos for another search here.']; renderSetup(); }
    else go.disabled = false;
  } });
  const start = h('section', { class: 'card nstart' }, go,
    h('p', { class: 'kmuted nwhy' + (why ? ' pg-why' : ''), text: why || 'About ' + (secs < 90 ? secs + ' seconds' : Math.round(secs / 60) + ' minutes') + ' for ' + plural(n, 'photo') + ' on ' + plural(nEng, 'site') + '. The results show right here.' }));
  const howCard = h('section', { class: 'card nhow nhowstrip', 'aria-label': 'What happens when you press Search' }, h('h2', { class: 'kh2', text: 'What happens when you press Search' }),
    h('div', { class: 'nsteps' }, [['tabs', '#005FB8', 'Small search tabs open', 'Out of your way, a few at a time with short pauses. They close by themselves when done.'], ['compare', '#8764B8', 'Each picture is checked', 'Every picture found is laid over yours, detail for detail.'], ['copies', '#0F7B0F', 'Copies go to Copies found', 'Same photo or Maybe, each with its % match.']]
      .map(([ic, c, b, t]) => h('div', { class: 'nstep' }, nsq(c, ic), kn1(b, t)))),
    h('a', { class: 'nhowlink', href: 'help.html?d=tutorial#16-search-many-pictures-at-once-reverse-image-search', target: '_blank', text: 'How this works' }));
  const how = typeof ppHowDom === 'function' ? ppHowDom(howCard, 'newsearch', 'What happens when you press Search', ['Small search tabs open', 'Each picture is checked', 'Copies go to Copies found']) : howCard;   // page walk pick 7
  const KIND = { keep: 'Keep searching', fifty: 'Daily batch' };
  const recent = recentJobs.length ? h('section', { class: 'card nrecent', id: 'recentCard', 'aria-label': 'Recent searches' },
    h('h2', { class: 'kh2' }, 'Recent searches', h('a', { href: appUrl('searches'), onclick: e => goApp('searches', e), text: 'All searches ›' })),
    recentJobs.map(j => {
      let found = 0;
      for (const p of j.pics) for (const l of p.links || []) if (!RS_LISTS.isHidden(l.site, l.url) && ['same', 'maybe'].includes(verdict(l))) found++;
      const d = new Date(j.created), running = j.bg && !j.finished;
      const open = () => goResults(j.id);
      return h('div', { class: 'nrr', role: 'button', tabindex: 0, title: 'Open this search', onclick: open, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } },
        h('span', { class: 'nstack', 'aria-hidden': 'true' }, j.pics.filter(p => p.thumb).slice(0, 3).map(p => h('img', { src: p.thumb, alt: '' }))),
        kn1(plural(j.pics.length, 'photo') + (KIND[j.kind] ? ' · ' + KIND[j.kind] : ''), (d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })),
        h('span', { class: 'ktag' + (running || found ? ' acc' : ''), text: running ? 'Running' : found ? plural(found, 'copy', 'copies') + ' found' : 'Nothing found' }), ni('chev', 14));
    })) : null;
  $('main').replaceChildren(h('div', { class: 'nnew' }, nhead('Copies found', 'New search'), notes,
    pauseBar('Keep searching is paused, and a search you start here waits for it. It won\'t start until you press Resume.'),
    h('div', { class: 'ngridtop' }, h('div', { class: 'kstack' }, photos, how, recent), h('div', { class: 'kstack nright' }, sites, speed, start))));
}

function setupDropAndPaste(onFiles) {
  let depth = 0;
  document.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { depth++; document.body.classList.add('over'); } });
  document.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; document.body.classList.remove('over'); } });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', async e => {
    e.preventDefault(); depth = 0; document.body.classList.remove('over');
    onFiles(await filesFromDrop(e.dataTransfer));
  });
  document.addEventListener('paste', async e => {
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName)) return;
    const files = [...(e.clipboardData.files || [])];
    if (files.length) { onFiles(files); return; }
    const urls = (e.clipboardData.getData('text') || '').split(/\s+/).filter(u => /^https?:\/\//i.test(u));
    const got = [];
    for (const u of urls.slice(0, MAX_PICS)) {
      try { got.push(await fileFromUrl(u)); } catch (err) { draftNotes.push('Could not get a picture from ' + u.slice(0, 80) + ' (' + err.message + ')'); }
    }
    onFiles(got);
  });
}

// =====================================================================================
// View 2: results window (runs the searches)
// =====================================================================================
let job = null;
const R = { tasks: new Map(), paused: {}, captchas: {}, gaveUp: {}, queues: {}, stop: false, running: false, winId: null, myTab: null,
  groups: {}, prev: {}, sel: 0, filter: 'same', engineFilter: new Set(), text: '', showHidden: false, ticked: new Set(), skipTick: new Set(), skipAsk: new Set(), scoreQ: [], scoring: false, origBmp: new Map(), known: {}, parked: new Set() };

let saveTimer = null;
function saveJob(now) {
  if (R.watch) return;                              // the pinned tab saves it
  clearTimeout(saveTimer);
  const go = () => { PP_STEP('saving the search'); const r = RS_DB.put('jobs', job.id, job).catch(() => {}); PP_STEP('after saving the search'); return r; };
  if (now) return go();
  saveTimer = setTimeout(go, 4000);                 // the search holds your pictures, so saving it is not free
}
let renderTimer = null;
// Not drawn while nobody can see it (a background tab, a minimized window, or kept hidden inside
// PageProof while you look at another page): it catches up within a second of coming back.
// The search and the photo checks carry on either way.
function offScreen() {
  if (document.visibilityState === 'hidden') return true;
  try { const fe = window.frameElement; return !!fe && fe.getClientRects().length === 0; } catch (e) { return false; }
}
function renderSoon() { if (renderTimer) return; renderTimer = setTimeout(() => { renderTimer = null; if (offScreen()) renderSoon(); else renderResults(); }, 1000); }

const runList = p => job.engines.map(e => p.runs[e]);
const picDone = p => runList(p).every(r => !['wait', 'go', 'captcha'].includes(r.state));
const picBusy = p => runList(p).some(r => ['go', 'captcha'].includes(r.state));

async function picPayload(p, crop) {
  PP_STEP('handing your photo to a search site');
  const blob = crop && p.cropBlob ? p.cropBlob : p.blob;      // a second try, or a thief's version of the photo
  const dataUrl = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
  // A plain name: the search sites never see the photo's real file name.
  return { dataUrl, name: 'photo.jpg' };
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (VIEW !== 'results' || !msg || typeof msg.type !== 'string' || !msg.type.startsWith('rs') || !sender.tab) return false;
  const t = R.tasks.get(sender.tab.id);
  if (!t) return false;
  if (msg.type === 'rsHello') {
    (t.marks || (t.marks = [])).push(Date.now());   // 2026-12-07: each page the site loads, for the step times
    if (t.captcha) captchaCleared(t);
    if (t.stage === 'upload') { picPayload(t.p, t.crop).then(pic => sendResponse({ task: true, stage: 'upload', pic })); return true; }
    sendResponse({ task: true, stage: t.stage, ...(t.crop && t.p.crop === 'go' && t.p.cropWords ? { words: t.p.cropWords } : {}) });
    return false;
  }
  if (msg.type === 'rsStage') { t.stage = msg.stage; if (msg.more) t.deadline = Date.now() + TASK_TIMEOUT; }
  else if (msg.type === 'rsCaptcha') { if (!t.captcha) PP_STATS.restLog({ src: t.engine, why: 'robot', where: job.kind, ...(msg.seen || {}) }); onCaptcha(t); }
  else if (msg.type === 'rsLimited') blankPage(t, msg);
  else if (msg.type === 'rsNoMatch') noMatchPage(t, msg);
  else if (msg.type === 'rsResults') onResults(t, msg);
  else if (msg.type === 'rsFail' && msg.hiccup) { t.p.runs[t.engine].hiccup = true; PP_STATS.add('eng.' + t.engine + '.hiccup'); finishTask(t, 'fail', msg.why); }
  else if (msg.type === 'rsFail') { if (msg.page) { t.pageSaved = true; saveProblemPage(t.engine, msg.page); } finishTask(t, 'fail', msg.why || 'Something went wrong on the page'); }
  return false;
});

api.tabs.onRemoved.addListener(tabId => {
  const t = R.tasks.get(tabId);
  if (t) finishTask(t, 'fail', 'The tab was closed before the results were read');
});

// One group per picture. Searches for the same picture can start at the same moment, so
// they queue up here instead of each making its own group.
const groupLocks = {};
function groupTab(p, tabId) {
  groupLocks[p.i] = (groupLocks[p.i] || Promise.resolve()).then(() => groupTabNow(p, tabId));
  return groupLocks[p.i];
}
async function groupTabNow(p, tabId) {
  if (!api.tabs.group || !api.tabGroups) return;
  try {
    if (R.groups[p.i] != null) { await api.tabs.group({ groupId: R.groups[p.i], tabIds: [tabId] }); return; }
  } catch (e) { delete R.groups[p.i]; }
  try {
    const gid = await api.tabs.group({ tabIds: [tabId], createProperties: { windowId: R.winId } });
    R.groups[p.i] = gid;
    const short = p.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 18);
    await api.tabGroups.update(gid, { title: (p.i + 1) + ' · ' + short, color: GROUP_COLORS[p.i % GROUP_COLORS.length], collapsed: true });
  } catch (e) { /* tab groups not available (Firefox) */ }
}

async function runOne(p, engine) {
  const run = p.runs[engine];
  run.state = 'go'; delete run.why; renderSoon();
  if (!p.t0) p.t0 = Date.now();                     // for "Whole photo, start to done"
  if (!R.statPhoto) R.statPhoto = Date.now();
  let tab;
  try { tab = await ppOpenSearchTab(ENGINES[engine].start, R.winId); }   // searching window, or pinned (4.57)
  catch (e) { run.state = 'fail'; run.why = 'Could not open a tab'; renderSoon(); return; }
  run.tabId = tab.id; HIC.tabAt = Date.now();
  tagTab(tab.id); const light = ppLightTab(tab.id, ENGINES[engine].start);   // lighter search pages (pick)
  // Search tabs are pinned (small icons at the left of the tab bar) so they don't fill it. A
  // pinned tab can't be in a tab group, so the old coloured groups are no longer made.
  await new Promise(done => R.tasks.set(tab.id, { p, engine, tabId: tab.id, stage: 'upload', deadline: Date.now() + TASK_TIMEOUT, done, start: Date.now(), light, crop: !!run.crop }));
}

// Marks PageProof's own search tabs, so rsearch.js puts the PageProof logo on them straight away
// (even before this page answers it) and never on tabs you opened yourself.
// The mark holds the search's id, so a reloaded results page can find and close its own old tabs.
// A second mark (rsTabL:) is kept in local storage, which survives an update, so the background
// can close search tabs left over from before an update (session storage is wiped by one).
const tagTab = id => {
  try { api.storage.session && api.storage.session.set({ ['rsTab:' + id]: job.id }).catch(() => {}); } catch (e) { /* Firefox without session storage */ }
  api.storage.local.set({ ['rsTabL:' + id]: job.id }).catch(() => {});
};
const untagTab = id => {
  try { api.storage.session && api.storage.session.remove('rsTab:' + id).catch(() => {}); } catch (e) { /* ignore */ }
  api.storage.local.remove('rsTabL:' + id).catch(() => {});
};
function finishTask(t, state, why) {
  if (!R.tasks.has(t.tabId)) return;
  R.tasks.delete(t.tabId);
  const run = t.p.runs[t.engine];
  run.state = state; run.at = Date.now();          // for What's happening and Time left
  if (picDone(t.p) && !t.p.t1) t.p.t1 = Date.now();
  if (state === 'done' && t.start) timeAdd('search', Date.now() - t.start);
  statEngine(t, state, why);
  if (why) run.why = why; else delete run.why;
  if (t.captcha) { t.captcha = false; updatePause(t.engine); }
  if (picDone(t.p)) maybeIngest(t.p);
  saveJob(); renderSoon();
  // Search tabs are the big memory cost (each one is a full Google/Yandex/Bing page), so every
  // search tab closes when it is done, failed ones too (a failed tab put to sleep lost the
  // PageProof logo and showed the site's own icon among the pinned tabs). A failed one's address
  // is kept, so its "Yandex tab" button opens that page again.
  untagTab(t.tabId);
  const close = () => ppTabsFree(() => api.tabs.remove(t.tabId)).catch(() => {});
  // 2026-12-10: a search that failed without handing over its page (no answer, a page PageProof's
  // reader never ran on) still leaves a copy of where it got stuck in Documents › PageProof › problems.
  if (state === 'fail') api.tabs.get(t.tabId).then(async tab => {
    if (!run.pageUrl && tab && /^https?:/.test(tab.url || '')) { run.pageUrl = tab.url; saveJob(); }
    if (!t.pageSaved && tab && /^https?:/.test(tab.url || '')) await failCopy(t.engine, t.tabId);
  }).catch(() => {}).finally(close);
  else close();
  delete run.tabId;
  t.done();
}

// Each search site, for How PageProof is doing: searches, how long, links, empty, no answer.
function statEngine(t, state, why) {
  const k = 'eng.' + t.engine + '.';
  if (state === 'done' || state === 'fail') PP_STATS.ran(t.engine);
  if (state === 'done') {
    const n = t.p.runs[t.engine].count || 0;
    PP_STATS.add(k + 'n'); PP_STATS.add(k + 'links', n); if (!n) PP_STATS.add(k + 'empty');
    if (t.start) PP_STATS.time(k + 'ms', Date.now() - t.start);
    // 2026-12-07 (Ben: "why is Google so slow?"): where a search's time goes. open = until the
    // site's first page answered, pages = uploading and moving between its pages, read = waiting
    // for the results and scrolling through them so their pictures load, rest = reading the links.
    const m = t.marks || [];
    if (t.start && m.length) {
      const read = t.tm && t.tm.read >= 0 ? t.tm.read : 0, all = Date.now() - t.start;
      PP_STATS.time(k + 'step.open', m[0] - t.start);
      PP_STATS.time(k + 'step.pages', Math.max(0, m[m.length - 1] - m[0] - (t.tm && t.tm.read1 || 0)));
      PP_STATS.time(k + 'step.read', read);
      PP_STATS.time(k + 'step.rest', Math.max(0, all - (m[m.length - 1] - t.start) - (read - (t.tm && t.tm.read1 || 0))));
      PP_STATS.add(k + 'step.pageN', m.length);
    }
  } else if (state === 'fail') {
    PP_STATS.add(k + 'n'); PP_STATS.add(k + (/No answer/.test(why || '') ? 'noAnswer' : 'fail'));
    // No answer on a lighter page: after twice in 6 hours that site gets normal pages for a day.
    if (/No answer/.test(why || '') && t.light) Promise.resolve(t.light).then(on => { if (on) ppLightTrouble(ENGINES[t.engine].start); });
  } else if (state === 'skip' && /robot/.test(why || '')) PP_STATS.add(k + 'robotSkip');
}

function updatePause(engine) {
  R.paused[engine] = [...R.tasks.values()].some(x => x.engine === engine && x.captcha);
  if (![...R.tasks.values()].some(x => x.captcha)) banner(null);
}

const ROBOT_REST = [30 * 60000, 3600000, 2 * 3600000, 4 * 3600000];
async function onCaptcha(t) {
  if (t.captcha) return;
  PP_STATS.add('eng.' + t.engine + '.robot');
  // The speed ladder (Keep searching) steps down after any robot check on this site.
  try { const ra = (await api.storage.local.get('fcRobotAt')).fcRobotAt || {}; ra[t.engine] = Date.now(); await api.storage.local.set({ fcRobotAt: ra }); } catch (e) { /* only for the ladder */ }
  // 4.137 (Ben, 2026-12-04): "the tab that forces open for me to check not a robot worked. Can't we
  // do that for keep searching too?" When you are at the computer (used it in the last 2 minutes),
  // Keep searching now shows Google's robot check in front of you, like Breaking News' Try anyway.
  // You answer it yourself (PageProof never does) and the search carries on. Not answered in
  // 5 minutes, or you are away: the site rests as before.
  if (job.auto && !job.bigTest && !t.asked && await youAreHere()) {
    t.asked = true;
    // 2026-12-28 (Ben: "another random popup and minimized on its own"): some checks (Bing's most of
    // all) pass by themselves after a few seconds, so the window came up for nothing and went away
    // again. Now it waits quietly first, and only a check still there afterwards asks for you.
    t.captcha = true; t.captchaAt = Date.now();
    R.paused[t.engine] = true;
    t.p.runs[t.engine].state = 'captcha'; renderSoon();
    await new Promise(r => setTimeout(r, globalThis.PP_ROBOT_QUIET ?? 15000));
    if (!t.captcha || !R.tasks.has(t.tabId)) { if (/^(go|done)$/.test(t.p.runs[t.engine].state)) PP_STATS.add('eng.' + t.engine + '.robotSelf'); return; }
    PP_STATS.add('eng.' + t.engine + '.robotShown');
    askYou(t);
    setTimeout(() => { if (t.captcha && R.tasks.has(t.tabId)) { hideSearchWindow(t.tabId, false); t.captcha = false; restAfterRobot(t, true); } }, AUTO_ASK_MS);
    return;
  }
  if (job.auto || job.bigTest || job.fewer) return restAfterRobot(t);
  askYou(t);
}
const AUTO_ASK_MS = 5 * 60000;
async function youAreHere() {
  try {
    if ((await api.storage.local.get('rsAskRobot')).rsAskRobot === false) return false;   // turned off
    if (!api.idle || !api.idle.queryState) return false;
    return (await new Promise(r => api.idle.queryState(120, r))) === 'active';
  } catch (e) { return false; }
}
async function restAfterRobot(t, unanswered) {
  {
    if (unanswered) { PP_STATS.add('eng.' + t.engine + '.robotUnanswered'); banner(null); }
    // Nobody is watching: that site rests and the others carry on. A Big shoots test runs
    // unwatched too: its skipped photos are searched again with that site after the rest.
    // 4.127 (Ben, 2026-12-03): his own Lens searches still worked a few minutes after a robot
    // check, so the first rest is 30 minutes, then the next photo is the test. Another robot
    // check the same day rests longer each time: 1 h, 2 h, 4 h. Never tries to get past one.
    const st = await api.storage.local.get(['fcRest', 'fcRestWhy', 'fcRestAt', 'fcRobotN']);
    const rest = st.fcRest || {}, rwhy = st.fcRestWhy || {}, rat = st.fcRestAt || {}, rn = st.fcRobotN || {};
    const old = rn[t.engine] || {}, n = old.at && Date.now() - old.at < 24 * 3600000 ? (old.n || 0) + 1 : 1;
    const ms = ROBOT_REST[Math.min(n, ROBOT_REST.length) - 1];
    rn[t.engine] = { n, at: Date.now() };
    rest[t.engine] = Date.now() + ms; rwhy[t.engine] = 'robot'; rat[t.engine] = Date.now();
    PP_STATS.add('eng.' + t.engine + '.restMin', ms / 60000);
    PP_STATS.pause(t.engine, 'robot', { ms, n, job: job.kind });
    await api.storage.local.set({ fcRest: rest, fcRestWhy: rwhy, fcRestAt: rat, fcRobotN: rn });
    t.captcha = true;
    rememberRestRetry(t.engine);
    giveUp(t.engine);
    return;
  }
}
function askYou(t) {
  t.captcha = true; t.captchaAt = t.captchaAt || Date.now();
  PP_STATS.pause(t.engine, 'robotAsk', { job: job.kind });
  R.paused[t.engine] = true;
  R.captchas[t.engine] = (R.captchas[t.engine] || 0) + 1;
  t.p.runs[t.engine].state = 'captcha';
  renderSoon();
  const name = ENGINES[t.engine].short;
  const show = async () => {
    try {
      await ppShowTab(t.tabId);   // opens the minimized searching window too
      if (R.groups[t.p.i] != null && api.tabGroups) await api.tabGroups.update(R.groups[t.p.i], { collapsed: false });
    } catch (e) { /* tab gone */ }
  };
  banner([h('span', {}, h('b', { text: name + ' wants a quick check. ' }), 'Tick the box (or solve the puzzle) in the ' + name + ' tab and PageProof carries on by itself. ' +
      (job.engines.length > 1 ? 'The other sites keep searching meanwhile.' : '') + (R.captchas[t.engine] >= 3 ? ' ' + name + ' has asked ' + R.captchas[t.engine] + ' times now; you can skip it and try again later.' : '')),
    h('span', { class: 'sp' }), h('button', { text: 'Show me the tab', onclick: show }),
    h('button', { class: 'btn', text: 'Skip ' + name + ' for now', onclick: () => giveUp(t.engine) })]);
  // Keep searching never brings the window up for Bing: a notice to click instead (2026-12-28).
  if (job.auto ? t.engine !== 'bing' : !BG) { show(); if (job.auto && api.notifications) api.notifications.create('rsCaptcha:' + t.tabId, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: name + ' asks "are you a robot?"', message: 'Keep searching opened it for you. Tick the box (or solve the puzzle) in that tab and it carries on by itself. Leave it, and ' + name + ' rests as usual.', priority: 1 }); return; }
  // In the pinned tab nobody sees this page: a small notice instead of jumping to the tab, so you
  // are not pulled away from your work. Click it (or "Show me the tab" in All searches) when ready.
  saveJob(true);
  if (api.notifications) api.notifications.create('rsCaptcha:' + t.tabId, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: name + ' wants a quick check', message: 'Click here, then tick the box in the ' + name + ' tab. Your search carries on by itself. The other sites keep searching meanwhile.', priority: 1 });
}

// 4.106: Google sent a blank results page (it is limiting this internet connection, without a
// robot check). Not "found nothing": the photo is not marked empty, and the site is not called
// broken, and the speed ladder steps down.
// 4.125 (Ben, 2026-12-03): a blank page is not a robot check, so the first rest is short: 20
// minutes, then the next photo is the test. Blank again within 2 hours of the last one: an hour.
const LIMIT_REST = 3600000, LIMIT_TEST = 20 * 60000, LIMIT_AGAIN = 2 * 3600000;
// 2026-12-17 (Ben: "permanent fixes for these search issues"): one blank page proves nothing. It
// has been Google limiting (12-02), but also Google's own "Image not found" page (12-17), and
// each new page Google invents would look blank too. So ONE blank page never rests Google or
// slows the pace: that photo is searched there again later and a copy of the page is saved to the
// problems folder. Only a SECOND blank page in a row (no Google results in between, within 30
// minutes) is Google limiting, as before. A photo with results in between starts the count again.
const BLANK_PAIR = 30 * 60000;
async function blankPage(t, msg) {
  const d = msg.diag || {};
  let first = true;
  try {
    const one = (await api.storage.local.get('fcBlankOne')).fcBlankOne || {};
    first = !(Date.now() - (one[t.engine] || 0) < BLANK_PAIR);
    if (first) one[t.engine] = Date.now(); else delete one[t.engine];
    await api.storage.local.set({ fcBlankOne: one });
  } catch (e) { /* no note: treated as the first */ }
  if (first) {
    saveDiag(t.engine, 'blank once (no rest)', d);
    PP_STATS.add('eng.' + t.engine + '.blankOnce');
    if (msg.page) { t.pageSaved = true; saveProblemPage(t.engine, msg.page); }
    t.p.runs[t.engine].hiccup = true;
    finishTask(t, 'fail', ENGINES[t.engine].short + ' sent one page with nothing on it, so this photo is searched there again later. Only a second one in a row counts as ' + ENGINES[t.engine].short + ' limiting searches.');
    return;
  }
  saveDiag(t.engine, 'blank', d);
  PP_STATS.restLog({ src: t.engine, why: 'blank', where: job.kind, path: d.path, top: d.top, links: d.links, again: !!d.again });
  onLimited(t);
}
// 2026-12-22 (Ben's support details): Google's own "No matches for your search" page. Six of them
// in 14 minutes rested Google as "blank", yet other photos got results between five of the six, so
// Google was not holding back. It is about that photo:
// - The photo is not called "nothing found" on one such page. It is asked once more, 2 hours or
//   more later (FC.oweFail / oweUpdate), and the same answer then counts: searched, no copies.
// - It never rests Google or slows the pace, and never counts toward two blank pages in a row.
// - Lens's Visual matches lists look-alikes for nearly every photo, so NOMATCH_ROW different photos
//   in a row, with no results for any photo in between, is Google holding back quietly: it rests.
const NOMATCH_ROW = 4, NOMATCH_WINDOW = 2 * 3600000, NOMATCH_AGAIN = 100 * 60000;
async function noMatchPage(t, msg) {
  const p = t.p, run = p.runs[t.engine], now = Date.now(), id = p.fcId || p.hash || '?';
  let row = 1, again = false;
  try {
    const all = (await api.storage.local.get('fcNoMatch')).fcNoMatch || {}, m = all[t.engine] || {};
    const list = now - (m.at || 0) < NOMATCH_WINDOW ? (m.row || []) : [];
    if (!list.includes(id)) list.push(id);
    row = list.length;
    // Said before about this photo, and the only one since Google last gave results.
    const seen = m.seen || {};
    again = !t.crop && row === 1 && !!seen[id] && now - seen[id] >= NOMATCH_AGAIN;
    if (again) delete seen[id]; else if (!t.crop && !seen[id]) seen[id] = now;
    const ids = Object.keys(seen);
    if (ids.length > 500) for (const x of ids.sort((a, b) => seen[a] - seen[b]).slice(0, ids.length - 500)) delete seen[x];
    all[t.engine] = { at: now, row: list.slice(-20), seen };
    await api.storage.local.set({ fcNoMatch: all });
  } catch (e) { /* no note: treated as the first */ }
  const d = { ...(msg.diag || {}), pic: String(p.hash || '').slice(0, 6), crop: !!t.crop, ...(t.p.theirs ? { their: true } : t.crop ? { kind: t.p.cropOk } : {}), row };
  PP_STATS.add('eng.' + t.engine + '.noMatch');
  saveDiag(t.engine, 'no matches' + (t.p.theirs ? ' (stolen version)' : t.crop ? ' (second try)' : ''), d);
  if (row >= NOMATCH_ROW) {
    PP_STATS.restLog({ src: t.engine, why: 'nomatch', n: row, where: job.kind, path: d.path, top: d.top, links: d.links });
    onLimited(t, 'nomatch');
    return;
  }
  if (msg.tm) t.tm = msg.tm;
  run.pageUrl = msg.pageUrl;
  // The close crop found nothing more: the full search before it stands.
  if (t.crop) { finishTask(t, 'done'); return; }
  if (again && !job.selftest) { run.count = 0; run.pageOk = true; finishTask(t, 'done'); return; }   // Google's real page, so 0 is an answer, not a fault
  run.hiccup = true;
  finishTask(t, 'fail', ENGINES[t.engine].short + ' said it has no matches for this photo. It is asked once more later, and only the same answer again counts as "nothing found".');
}
// A search that gave links: the next blank page is a first one again.
function blankClear(engine) {
  api.storage.local.get('fcNoMatch').then(st => { const all = st.fcNoMatch, m = all && all[engine]; if (m && (m.row || []).length) { m.row = []; return api.storage.local.set({ fcNoMatch: all }); } }).catch(() => {});
  api.storage.local.get('fcBlankOne').then(st => { const one = st.fcBlankOne; if (one && one[engine]) { delete one[engine]; return api.storage.local.set({ fcBlankOne: one }); } }).catch(() => {});
}
async function onLimited(t, kind = 'blank') {
  const SENT = kind === 'nomatch' ? '"no matches" for one photo after another' : 'blank pages';
  PP_STATS.add('eng.' + t.engine + '.limited');
  let fresh = false, ms = LIMIT_REST;
  try {
    // 2026-12-11: a blank page drops the speed ladder one step (fcSoftAt), not two for the whole
    // day like a real robot check (fcRobotAt): it climbs back after the next calm hour.
    const st = await api.storage.local.get(['fcSoftAt', 'fcRest', 'fcRestWhy', 'fcRestAt', 'fcBlankAt']);
    const ra = st.fcSoftAt || {}, rest = st.fcRest || {}, why = st.fcRestWhy || {}, rat = st.fcRestAt || {}, ba = st.fcBlankAt || {};
    ms = Date.now() - (ba[t.engine] || 0) < LIMIT_AGAIN ? LIMIT_REST : LIMIT_TEST;
    ra[t.engine] = Date.now();
    fresh = !(rest[t.engine] > Date.now());
    if (fresh) PP_STATS.add('eng.' + t.engine + '.restMin', ms / 60000);
    PP_STATS.ran(t.engine);
    if (fresh) PP_STATS.pause(t.engine, kind, { ms, job: job.kind });
    if (fresh) { rat[t.engine] = Date.now(); ba[t.engine] = Date.now(); why[t.engine] = kind; }
    rest[t.engine] = Math.max(rest[t.engine] || 0, Date.now() + ms);
    await api.storage.local.set({ fcSoftAt: ra, fcRest: rest, fcRestWhy: why, fcRestAt: rat, fcBlankAt: ba });
  } catch (e) { /* the rest is only a courtesy */ }
  const name = ENGINES[t.engine].short;
  finishTask(t, 'skip', name + ' sent ' + (kind === 'nomatch' ? SENT : 'a blank page') + ': it is limiting searches from this internet connection for now. Not counted as "nothing found".');
  rememberRestRetry(t.engine);
  giveUp(t.engine);
  if (fresh && api.notifications) {
    try {
      api.notifications.create('fcLimited:' + t.engine, { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: name + ' is limiting searches for now',
        message: name + ' is sending ' + SENT + ' to your internet connection (too many searches). PageProof rests it for ' + (ms < LIMIT_REST ? '20 minutes, then tries one photo' : 'an hour') + '. Your photos are not marked "nothing found".', priority: 0 });
    } catch (e) { /* no notifications here */ }
  }
}

function captchaCleared(t) {
  t.captcha = false;
  if (t.captchaAt) { PP_STATS.time('pz.' + t.engine + '.askMs', Date.now() - t.captchaAt); t.captchaAt = 0; }
  t.p.runs[t.engine].state = 'go';
  t.deadline = Date.now() + TASK_TIMEOUT;
  updatePause(t.engine);
  if (R.myTab && !BG) api.tabs.update(R.myTab, { active: true }).catch(() => {});
  if (api.notifications) api.notifications.clear('rsCaptcha:' + t.tabId).catch(() => {});
  hideSearchWindow(t.tabId);
  saveJob(); renderSoon();
}

// 4.138 (Ben, 2026-12-04): after a robot check you answered, the searching window stayed open in
// front of you, so the next search pages kept showing up there. Once answered, it is minimized
// again and your own window gets the focus back.
// Bug check 4: not answered in time (you may be away or in another program): minimized only,
// without pulling the browser to the front over what you are doing.
async function hideSearchWindow(tabId, focusOwn = true) {
  try {
    const { sw, own } = await ppSearchPlaces();
    const tab = await api.tabs.get(tabId);
    if (sw == null || tab.windowId !== sw) return;
    if ((await api.windows.get(sw)).state === 'minimized') return;   // never came up: nothing to put away, and your window keeps its place
    await new Promise(r => setTimeout(r, 1500));          // let the page show its results first
    await api.windows.update(sw, { state: 'minimized' });
    if (focusOwn && own != null) await api.windows.update(own, { focused: true }).catch(() => {});
  } catch (e) { /* tab or window gone */ }
}

// 4.126 (Ben's pick 2): a big search (daily batch or one you started) whose search site was rested
// is remembered, so the pinned searching tab finishes that site's photos by itself once the rest
// is over (runner.js restRetryDue). At most 3 times for one search.
function rememberRestRetry(engine) {
  if (!job || job.kind === 'keep' || job.selftest) return;
  api.storage.local.get('fcRestRetry').then(st => {
    const list = (st.fcRestRetry || []).filter(r => !(r.job === job.id && r.engine === engine));
    list.push({ job: job.id, engine, at: Date.now() });
    return api.storage.local.set({ fcRestRetry: list.slice(-60) });   // a Big shoots test can have 60 searches
  }).catch(() => {});
}
function giveUp(engine) {
  R.gaveUp[engine] = true;
  for (const p of R.queues[engine] || []) { p.runs[engine].state = 'skip'; p.runs[engine].why = ENGINES[engine].short + ' was skipped. Use "Search the rest" later.'; }
  if (R.queues[engine]) R.queues[engine].length = 0;
  for (const t of [...R.tasks.values()]) if (t.engine === engine && t.captcha) finishTask(t, 'skip', ENGINES[engine].short + ' was skipped after a robot check');
  updatePause(engine);
  saveJob(); renderSoon();
}

function addLink(p, l, engine) {
  if (!l || !/^https?:/i.test(l.url || '')) return;
  // 2026-12-03: tracking tags off (?utm_source=yasmartcamera ...). The address the search site gave
  // is kept as orig, for the evidence trail.
  const raw = l.url, clean = RS_UTIL.clean(raw);
  if (clean !== raw) l = { ...l, url: clean };
  const key = RS_UTIL.key(l.url);
  let cur = p.links.find(x => x.key === key);
  if (!cur) {
    cur = { key, url: l.url, site: RS_SITE.of(l.url), title: '', thumb: '', img: '', engines: [], exact: false, firstSeen: R.prev[p.i] && R.prev[p.i].urls[key] || null };
    cur.isNew = !!(R.prev[p.i] && R.prev[p.i].lastSearched && !cur.firstSeen);
    p.links.push(cur);
  }
  if (l.url.length < cur.url.length && RS_UTIL.key(l.url) === key) cur.url = l.url;   // keep the tidier address
  if (clean !== raw && !cur.orig) cur.orig = String(raw).slice(0, 2000);
  if (!cur.engines.includes(engine)) cur.engines.push(engine);
  cur.exact = cur.exact || !!l.exact;
  if (engine === 'google' && l.exact) cur.gx = true;      // on Google's own "Exact matches" list
  if (engine === 'google' && !l.exact && l.vr > 0 && !cur.gvr) cur.gvr = l.vr;   // its place in Google's Visual matches
  if ((l.title || '').length > cur.title.length) cur.title = String(l.title).slice(0, 300);
  if (!cur.thumb && l.thumb) cur.thumb = String(l.thumb);
  if (!cur.img && l.img && /^https?:/.test(l.img)) cur.img = l.img;
  if (!cur.w && l.w > 0 && l.h > 0) { cur.w = l.w; cur.h = l.h; }
  cur.pic = p.i;
  if (cur.sv !== SCORE_VERSION && !knownScore(p, cur) && !R.scoreQ.includes(cur)) R.scoreQ.push(cur);
}

// 4.106.3: the last few Google pages PageProof read no links off (counts only), for Copy details for support.
async function saveDiag(engine, kind, diag) {
  if (!diag) return;
  try {
    const list = (await api.storage.local.get('fcEngineDiag')).fcEngineDiag || [];
    list.push({ engine, kind, ...diag });
    await api.storage.local.set({ fcEngineDiag: list.slice(-6) });
  } catch (e) { /* only for support */ }
}
// 4.111 (pick 4): a copy of a results page PageProof could not read goes to Documents ›
// PageProof › problems (at most one per site every 3 hours, the newest 12 kept), for Claude.
// 2026-12-03 safety check: a problem page is kept only so its layout can be looked at, so its
// code is taken out before it is saved. Google's and Bing's pages are full of packed-up code,
// which an antivirus may wrongly flag in a file in Documents, and opening the file by double-click
// would run it. Scripts, frames and plug-ins are removed, on...= code is renamed (pp-inert.js), and
// a rule at the top tells the browser never to run code in the file. Returns '' if it can't.
function defusePage(html) { return PP_SELF.defuse(html); }
async function saveProblemPage(engine, html) {
  // 2026-12-10: shared with the other readers (pp-selfcheck.js): search pages at most once per site
  // every 3 hours, all scripts taken out.
  return PP_SELF.saveProblem(engine, html, { every: 3 * 3600000 });
}
async function failCopy(engine, tabId) {
  try {
    if (!api.scripting || !api.scripting.executeScript) return;
    const [r] = await RS_LATE(api.scripting.executeScript({ target: { tabId }, func: () => ('<!-- PageProof copy of ' + location.href + ' at ' + new Date().toISOString() + ' -->\n' + document.documentElement.outerHTML).slice(0, 6e6) }), 4000, []) || [];
    if (r && r.result) await saveProblemPage(engine, r.result);
  } catch (e) { /* only for Claude */ }
}
function onResults(t, msg) {
  const p = t.p;
  if (msg.tm) t.tm = msg.tm;
  if (job.selftest && !msg.unreadable && !msg.wordSearch && !msg.refused) {            // the daily check only counts the links
    p.runs[t.engine].count = (msg.links || []).length; p.runs[t.engine].pageUrl = msg.pageUrl;
    finishTask(t, 'done');
    return;
  }
  if (msg.diag && !(msg.links || []).length) saveDiag(t.engine, msg.unreadable ? 'unreadable' : 'empty', msg.diag);
  if ((msg.links || []).length && t.engine === 'google') blankClear(t.engine);
  // 2026-12-15: Bing turned this one photo down ("Unable to process this search"). Nothing is
  // broken and nothing is held against Bing; the photo is searched there again later.
  if (msg.refused) {
    PP_STATS.add('eng.' + t.engine + '.refused');
    p.runs[t.engine].refused = true; p.runs[t.engine].pageUrl = msg.pageUrl;
    finishTask(t, 'fail', ENGINES[t.engine].short + ' could not take this photo (it said "Unable to process this search"), so it is searched there again later.');
    return;
  }
  // 2026-12-10: Bing did a word search, not a picture search (no matches to read, nothing broken in PageProof).
  if (msg.wordSearch) {
    PP_STATS.add('eng.' + t.engine + '.word');
    p.runs[t.engine].word = true; p.runs[t.engine].pageUrl = msg.pageUrl;
    finishTask(t, 'fail', ENGINES[t.engine].short + ' did a word search instead of a picture search, so it found no pages with this photo.');
    return;
  }
  if (msg.unreadable) {
    // Results on the page, none read: the site changed its page. Not "found nothing".
    PP_STATS.add('eng.' + t.engine + '.unread');
    p.runs[t.engine].unread = true; p.runs[t.engine].pageUrl = msg.pageUrl;
    saveProblemPage(t.engine, msg.page);
    finishTask(t, 'fail', ENGINES[t.engine].short + ' showed results that PageProof could not read: its page has changed. A copy of the page is saved for Claude.');
    return;
  }
  // The close crop (next round pick 1): links it adds are marked, so their copies say how they were found.
  const had = t.crop ? new Set(p.links.map(x => x.key)) : null;
  for (const l of (msg.links || []).slice(0, 150)) addLink(p, l, t.engine);
  if (had) for (const x of p.links) if (!had.has(x.key)) x.crop = p.cropOk || 1;
  const run = p.runs[t.engine];
  run.count = (msg.links || []).length;
  run.pageUrl = msg.pageUrl;
  run.pageOk = !!msg.pageOk;            // Bing showed its real results page (0 links = nothing found)
  rememberSeen(p);
  finishTask(t, 'done');
  scoreAll();
}

// Remember every link found for this picture, so next time new ones can be marked "New".
async function rememberSeen(p) {
  try {
    const rec = (await RS_MEM.get(p.hash)) || { urls: {} };
    const today = RS_UTIL.today();
    for (const l of p.links) if (!rec.urls[l.key]) rec.urls[l.key] = today;
    rec.lastSearched = job.created;
    addScores(rec, p);
    await RS_MEM.put(p.hash, rec);
  } catch (e) { /* ignore */ }
}
// Match results are remembered per picture, so a link already checked is never downloaded
// and compared again in a later search.
const SAVE_FIELDS = ['pct', 'inl', 'tiles', 'str', 'mid', 'w', 'h', 'from', 'onPage', 'pv', 'img', 'cover', 'coverImg', 'second', 'evNeed', 'ev', 'scr', 'sky', 'art', 'inset', 'cov'];   // 4.35: and what their page check found; 4.50: post covers
function addScores(rec, p) {
  rec.scores = rec.scores || {};
  for (const l of p.links) if (l.sv === SCORE_VERSION && l.pct >= 0 && !l.fromMemory) {
    const o = { sv: l.sv }; for (const k of SAVE_FIELDS) if (l[k] !== undefined && l[k] !== null) o[k] = l[k];
    rec.scores[l.key] = o;
  }
}
function knownScore(p, l) {
  const m = R.known[p.i] && R.known[p.i][l.key];
  if (!m || m.sv !== SCORE_VERSION) return false;
  for (const k of SAVE_FIELDS) if (m[k] !== undefined && (k !== 'w' && k !== 'h' || !l[k])) l[k] = m[k];
  if (m.mid === undefined) l.mid = null;
  l.sv = m.sv; l.fromMemory = true;
  return true;
}
const scoreSaveQ = new Set();
let scoreSaveT = null;
function saveScoresSoon(p) {
  scoreSaveQ.add(p);
  clearTimeout(scoreSaveT);
  scoreSaveT = setTimeout(async () => {
    const ps = [...scoreSaveQ]; scoreSaveQ.clear();
    for (const q of ps) {
      try { const rec = (await RS_MEM.get(q.hash)) || { urls: {} }; addScores(rec, q); await RS_MEM.put(q.hash, rec); } catch (e) { /* ignore */ }
    }
  }, 4000);
}

// ---------- % match: line up each found picture with yours (same work as the Compare page) ----------
// Your photos (640 pixels) are kept for a few photos only (the team: 8 GB laptops). A big
// search used to keep every one of its photos open (about 1 MB each, 50 to 100 MB for a 100-photo
// search); an older one is simply opened again from its file if needed. Fewer on a smaller PC.
const origKeep = () => (LIM.level === 'Strong' && !LIM.trim ? 8 : 3);
async function origBitmap(p) {
  const M = R.origBmp;
  if (M.has(p.i)) { const b = M.get(p.i); M.delete(p.i); M.set(p.i, b); return b; }   // most recent last
  while (M.size >= origKeep()) M.delete(M.keys().next().value);   // not closed: a check may still be copying it
  PP_STEP('opening your photo for the checks');
  const b = await createImageBitmap(p.blob);
  PP_STEP('shrinking your photo for the checks');
  const f = Math.min(1, 640 / Math.max(b.width, b.height));
  const s = await createImageBitmap(b, { resizeWidth: Math.max(1, Math.round(b.width * f)), resizeHeight: Math.max(1, Math.round(b.height * f)), resizeQuality: 'high' });
  b.close && b.close();
  M.set(p.i, s);
  return s;
}
// 4.47: your photo for the second, full-size look (close calls, Google's exact matches). Only
// the photo being checked is kept, so memory stays small.
const DEEP = 1200;
async function bigBitmap(p) {
  if (R.bigBmp && R.bigBmp.i === p.i) return R.bigBmp.bmp;
  PP_STEP('opening your photo for the second look');
  const b = await createImageBitmap(p.blob);
  PP_STEP('shrinking your photo for the second look');
  const f = Math.min(1, DEEP / Math.max(b.width, b.height));
  const s = f < 1 ? await createImageBitmap(b, { resizeWidth: Math.max(1, Math.round(b.width * f)), resizeHeight: Math.max(1, Math.round(b.height * f)), resizeQuality: 'high' }) : b;
  if (s !== b) b.close && b.close();
  if (R.bigBmp) try { R.bigBmp.bmp.close && R.bigBmp.bmp.close(); } catch (e) { /* freed */ }
  R.bigBmp = { i: p.i, bmp: s };
  return s;
}
async function fetchPicture(url, max) {
  // 4.94: at most 2 pictures at once per website, 0.4 s apart, none while it rests after a robot
  // check (pp-pace.js). The 7 seconds start when it is this picture's turn.
  const done = globalThis.PP_PACE ? await PP_PACE.picTurn(url) : () => {};
  if (!done) { PP_STATS.add('dl.resting'); return null; }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 7000);
  try {
    const t0 = Date.now();
    let r;
    try { r = await fetch(url, { signal: ctl.signal, credentials: 'omit' }); } finally { done(); }
    if (globalThis.PP_PACE) PP_PACE.note(r.url || url, r, 'pic');
    // "Problems by website" (How PageProof is doing): the website's plain name only, never the address.
    if (!r.ok) { const blocked = [401, 403, 429, 451].includes(r.status); PP_STATS.add(blocked ? 'dl.blocked' : 'dl.failed'); PP_STATS.site(url, blocked ? 'b' : 'f'); return null; }
    const b = await r.blob();
    timeAdd('dl', Date.now() - t0); PP_STATS.time('dl', Date.now() - t0);
    if (b.size > 25e6) { PP_STATS.add('dl.tooBig'); return null; }
    const out = await decodeTurn(() => shrinkPicture(b, max));
    if (!out) PP_STATS.add('dl.unreadable');
    else out.blob = b;               // 4.50: kept for the second look, so it isn't downloaded again
    return out;
  } catch (e) {
    const slow = ctl.signal.aborted;
    PP_STATS.add(slow ? 'dl.slow' : 'dl.failed'); PP_STATS.site(url, slow ? 's' : 'f');
    return null;
  } finally { clearTimeout(timer); }
}
// Downloads run several more at a time than the photo checks (the internet is the slow part of a
// download, not the computer), but opening a big picture takes 50-100 MB for a moment, so only a
// few are opened at once.
const DECODE = { busy: 0, wait: [] };
async function decodeTurn(fn) {
  while (DECODE.busy >= liveDecode()) await new Promise(r => DECODE.wait.push(r));
  DECODE.busy++;
  try { return await fn(); } finally { DECODE.busy--; const n = DECODE.wait.shift(); if (n) n(); }
}
// 2026-12-23: opened and shrunk in a worker of this page's own (pic-worker.js), so it never holds up a
// click in another PageProof tab. No worker, or no answer in 20 seconds: done here, as before.
const PICW = { w: null, n: 0, waits: new Map(), off: typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' };
function picWorkerStop() {
  PICW.off = true;
  try { PICW.w && PICW.w.terminate(); } catch (e) { /* gone */ }
  PICW.w = null;
  for (const f of [...PICW.waits.values()]) f(undefined);
}
function shrinkBeside(b, max) {
  if (PICW.off) return Promise.resolve(undefined);
  try {
    if (!PICW.w) {
      PICW.w = new Worker('pic-worker.js');
      PICW.w.onmessage = e => { const f = PICW.waits.get(e.data.id); if (f) f(e.data); else if (e.data.bmp) e.data.bmp.close(); };
      PICW.w.onerror = e => { if (e.preventDefault) e.preventDefault(); picWorkerStop(); };
    }
    const id = ++PICW.n;
    return new Promise(res => {
      const t = setTimeout(picWorkerStop, 20000);
      PICW.waits.set(id, v => { clearTimeout(t); PICW.waits.delete(id); res(v); });
      PICW.w.postMessage({ id, blob: b, max });
    });
  } catch (e) { picWorkerStop(); return Promise.resolve(undefined); }
}
async function shrinkPicture(b, max = 640) {
  const r = await shrinkBeside(b, max);
  if (r) return r.bad ? null : { bmp: r.bmp, w: r.w, h: r.h, px: r.px };
  try {
    // Shrink straight away and free the full-size copy: a big photo takes 50-100 MB of memory
    // once opened, and the check only ever looks at it 640 pixels wide.
    const big = await createImageBitmap(b);
    const f = Math.min(1, max / Math.max(big.width, big.height));
    if (f >= 1) return { bmp: big, w: big.width, h: big.height };
    const bmp = await createImageBitmap(big, { resizeWidth: Math.max(1, Math.round(big.width * f)), resizeHeight: Math.max(1, Math.round(big.height * f)), resizeQuality: 'high' });
    const out = { bmp, w: big.width, h: big.height };
    big.close && big.close();
    return out;
  } catch (e) { return null; }
}
const freePic = x => { try { x && x.bmp.close && x.bmp.close(); } catch (e) { /* already freed */ } };
// Line one found picture up with yours and note how well it fits.
// The checking itself runs in background workers (score-worker.js), one per spare processor
// core up to 4, so the results page stays smooth. A check that hangs (a strange picture) is
// stopped after 30 seconds and its worker replaced, so one bad picture can't freeze anything.
// If workers aren't available the check runs on the page as before.
const POOL = { list: [], next: 1, failed: false };
let POOL_SIZE = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));   // set to the computer's limit when a search opens
// This computer's limits (ui/hardware.js), read fresh each time a search opens, so a new speed
// level in Settings › Your computer counts from the next search on.
let LIM = { checks: POOL_SIZE, tabs: 3, dl: POOL_SIZE + 4, decode: POOL_SIZE + 1 };
// Easing off: while the computer is busy (memory nearly full, a
// laptop low on battery) a running search drops to ONE photo check, ONE picture opened and ONE
// search tab, and goes back to full speed a minute after the computer calms down. It never stops,
// so the daily batch still finishes. (Only the work on this computer changes; how fast the search sites
// are asked never goes up.)
const EASE = { on: false, why: '', calm: 0, st: {}, since: 0, timer: null };
// Gentle while you're using the PC (2026-11-30; ui/hardware.js ppGentle). GENTLE.on = you
// used the mouse or keyboard in the last minute and the setting isn't Full speed. GL = what
// "gently" means on this computer (ppGentleLimits: a strong one moves checks off the graphics
// card, a smaller one keeps it but rests after each check).
const GENTLE = { on: false, mode: 'gentle', since: 0 };
let GL = ppGentleLimits(navigator.hardwareConcurrency || 4, LIM);
// Keep searching (one photo every minute or so) never needs its checks done in a few seconds:
// at most 2 at once, and each worker rests as long as its check took, so the work is spread out
// instead of coming in spikes. Full speed (the setting) turns this off.
const keepSpread = () => !!(job && job.kind === 'keep' && GENTLE.mode !== 'full');
const liveChecks = () => (EASE.on ? 1 : GENTLE.on ? Math.min(GL.checks, POOL_SIZE) : keepSpread() ? Math.min(2, POOL_SIZE) : POOL_SIZE);
const liveDecode = () => (EASE.on || GENTLE.on ? 1 : Math.max(1, LIM.decode || POOL_SIZE + 1));
const liveDl = () => (EASE.on ? 2 : GENTLE.on ? GL.dl : Math.max(POOL_SIZE + 1, LIM.dl || POOL_SIZE + 4));
// The graphics card is left to the screen while you work, on a computer with room to spare.
// A smaller computer keeps a SEPARATE graphics card while you work (its processor has less room);
// built-in graphics (Intel, AMD APUs: they share the processor's memory and power) and any
// card that can't be told apart are never used while you work.
// Built-in graphics borrow the computer's own memory, so while little memory is free (LIM.trim,
// e.g. an 8 GB laptop) the checks stay on the processor; a separate card has its own memory.
const gpuOff = () => (GENTLE.on && !(GL.gpu && TIMES.gpuKind === 'separate')) || (!!LIM.trim && TIMES.gpuKind !== 'separate');
// How long a worker rests after a check that took ms (0 = straight on to the next).
const restFor = ms => ((GENTLE.on && GL.rest) || keepSpread() ? Math.min(1500, Math.max(0, ms)) : 0);
// The stutter meter (pick): counts the moments the computer was too busy to keep time and
// notes what this search was doing then (How PageProof is doing › Computer strain). One search
// page at a time runs it, so a moment is not counted twice.
// What kind of graphics this computer has, asked straight away without using it: the photo
// checker only learns it once it starts the card, and while someone works a built-in or unknown
// card is never started, so the kind stayed unknown (the team lead's 4.93.0 stats showed no kind).
async function gpuKindProbe() {
  PP_STEP('asking for the graphics card');
  try {
    if (TIMES.gpuKind || !navigator.gpu) return;
    const ad = await navigator.gpu.requestAdapter();
    const k = ad ? PP_ALIGN.gpuKind(ad.info || { vendor: '' }) : '';
    if (k && !TIMES.gpuKind) {
      TIMES.gpuKind = k;
      for (const w of POOL.list) try { w.worker.postMessage({ type: 'gpu', off: gpuOff() }); } catch (e) { /* gone */ }
      const st = (await api.storage.local.get('rsTiming')).rsTiming || { days: {} }; st.gpuKind = k; await api.storage.local.set({ rsTiming: st });
    }
  } catch (e) { /* no graphics card offered */ }
}
const HIC = { started: false, last: 0, tabAt: 0 };
function hiccupMeter() {
  if (HIC.started || typeof Worker === 'undefined' || !navigator.locks) return;
  HIC.started = true;
  navigator.locks.request('pageproof-stutter-meter', () => new Promise(() => {
    let w; try { w = new Worker('hiccup-worker.js'); } catch (e) { return; }
    w.onmessage = e => {
      if (!job || (!R.running && !R.scoring)) return;           // only while this search works
      const now = Date.now(); if (now - HIC.last < 1000) return;  // one per second at most
      HIC.last = now;
      PP_STATS.add('strain.hic'); PP_STATS.max('strain.hicMax', e.data.late);
      if (busyWorkers()) PP_STATS.add('strain.hic.checks');
      if (busyWorkers() && TIMES.gpu && !gpuOff()) PP_STATS.add('strain.hic.gpu');
      if (now - HIC.tabAt < 8000) PP_STATS.add('strain.hic.tabs');
      if (GENTLE.on) PP_STATS.add('strain.hic.gentle');
    };
  })).catch(() => {});
}
// Time spent working gently, added as it goes (a search page usually closes while still gentle,
// so counting only when gentle ended lost it: the team lead's 4.93.0 stats said 24 times, 0 min).
function gentleTime() {
  if (!GENTLE.since) return;
  const now = Date.now(); PP_STATS.add('strain.gentleSec', Math.round((now - GENTLE.since) / 1000)); GENTLE.since = GENTLE.on ? now : 0;
}
async function gentleTick() {
  const g = await ppGentle().catch(() => null);
  if (!g) return;
  const was = GENTLE.on; GENTLE.mode = g.mode;
  GENTLE.on = !!(g.gentle && job && (R.running || R.scoring));
  gentleTime();
  if (GENTLE.on !== was) {
    if (GENTLE.on) { GENTLE.since = Date.now(); PP_STATS.add('strain.gentle'); }
    else GENTLE.since = 0;
    for (const w of POOL.list) try { w.worker.postMessage({ type: 'gpu', off: gpuOff() }); } catch (e) { /* gone */ }
    freeWorker(); freeSlots(); const n = DECODE.wait.splice(0); n.forEach(f => f());
    trimWorkers(); renderSoon();
  }
}
const liveTabs = () => (EASE.on ? 1 : Math.max(1, LIM.tabs || 3));
async function easeTick() {
  if (!job || (!R.running && !R.scoring)) { EASE.st = {}; if (EASE.on) easeSet(false); return; }
  const why = await ppBusy(EASE.st);
  if (why) { EASE.calm = 0; EASE.why = why; if (!EASE.on) easeSet(true); }
  else if (EASE.on && ++EASE.calm >= 2) easeSet(false);
}
function easeSet(on) {
  EASE.on = on; EASE.calm = 0;
  if (on) { EASE.since = Date.now(); TIMES.eased++; timesSoon(); PP_STATS.add('strain.eased'); PP_STATS.add('strain.eased.' + (/memory/i.test(EASE.why) ? 'memory' : /battery/i.test(EASE.why) ? 'battery' : 'busy')); }
  else { EASE.why = ''; freeWorker(); freeSlots(); const n = DECODE.wait.splice(0); n.forEach(f => f()); }
  trimWorkers(); renderSoon();
}
// Workers above the live limit are closed when idle (each holds its own memory).
function trimWorkers() {
  for (const w of POOL.list.filter(x => !x.busy).slice(0, Math.max(0, POOL.list.length - liveChecks()))) {
    try { w.worker.terminate(); } catch (e) { /* gone */ }
    POOL.list.splice(POOL.list.indexOf(w), 1);
  }
}
function newWorker() {
  PP_STEP('starting a photo checker');
  const w = { worker: new Worker('score-worker.js'), busy: 0, sent: new Set(), waits: new Map() };
  // A worker that should rest (restFor) keeps its place until the rest is over, so fewer checks
  // run in that time and the computer gets breathing room.
  w.worker.onmessage = e => {
    const r = w.waits.get(e.data.id); if (!r) return;
    w.waits.delete(e.data.id); r(e.data);
    const rest = restFor(Date.now() - (w.t0 || Date.now()));
    if (rest > 0) { TIMES.rested = (TIMES.rested || 0) + rest; sleep(rest).then(() => { w.busy--; freeWorker(); }); }
    else { w.busy--; freeWorker(); }
  };
  w.worker.postMessage({ type: 'gpu', off: gpuOff() });
  w.worker.onerror = () => killWorker(w);
  return w;
}
function killWorker(w) {
  try { w.worker.terminate(); } catch (e) { /* gone */ }
  for (const r of w.waits.values()) r({ err: 'stopped' });
  w.waits.clear();
  const i = POOL.list.indexOf(w); if (i >= 0) POOL.list.splice(i, 1);
  freeWorker();
}
// Each worker gets ONE check at a time; the others wait here. (Before, several checks queued up
// inside one worker, and the 30-second "stuck" timer ran while they waited, so on a slower
// computer good checks were stopped and shown as "Can't check".)
const POOL_WAIT = [];
const busyWorkers = () => POOL.list.filter(x => x.busy).length;
function freeWorker() { while (POOL_WAIT.length && busyWorkers() < liveChecks() && (POOL.list.length < liveChecks() || POOL.list.some(x => !x.busy))) POOL_WAIT.shift()(); }
async function idleWorker() {
  for (;;) {
    if (busyWorkers() < liveChecks()) {
      while (POOL.list.length < liveChecks()) POOL.list.push(newWorker());
      const w = POOL.list.find(x => !x.busy);
      if (w) return w;
    }
    await new Promise(r => POOL_WAIT.push(r));
  }
}
async function checkInWorker(p, bmp, deep) {
  if (POOL.failed || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  let w;
  const tw = Date.now();
  try { w = await idleWorker(); } catch (e) { POOL.failed = true; return null; }
  const waited = Date.now() - tw;
  timeAdd('wait', waited); PP_STATS.time('chk.wait', waited);
  w.busy++;                                            // taken before any waiting below
  const key = deep ? 'big' + p.i : p.i;
  try {
    if (!w.sent.has(key)) {
      const o = deep ? await bigBitmap(p) : await origBitmap(p);
      const copy = await createImageBitmap(o);
      w.worker.postMessage({ type: 'orig', key, bmp: copy }, [copy]);
      w.sent.add(key);
      if (w.sent.size > origKeep()) { const old = w.sent.values().next().value; w.sent.delete(old); w.worker.postMessage({ type: 'forget', key: old }); }   // keep memory small
    } else { w.sent.delete(key); w.sent.add(key); }   // most recently used goes last
  } catch (e) { w.busy--; freeWorker(); throw e; }
  const id = POOL.next++, tc = Date.now();
  const res = await new Promise(resolve => {
    w.waits.set(id, resolve); w.t0 = Date.now();
    w.worker.postMessage({ type: 'check', id, key, bmp, deep: !!deep }, [bmp]);
    setTimeout(() => { if (w.waits.has(id)) killWorker(w); }, deep ? 60000 : 30000);
  });
  if (res.err) return { stuck: true };                // the picture was handed over, so no second try here
  timeAdd('check', Date.now() - tc);
  if (res.fast !== undefined) TIMES.fast = res.fast;
  if (res.gpu !== undefined && res.gpu !== null) { TIMES.gpu = res.gpu; TIMES.gpuWhy = res.gpuWhy || ''; }
  if (res.gpuKind && res.gpuKind !== TIMES.gpuKind) {   // now known: tell every worker again
    TIMES.gpuKind = res.gpuKind;
    for (const x of POOL.list) try { x.worker.postMessage({ type: 'gpu', off: gpuOff() }); } catch (e) { /* gone */ }
  }
  if (res.out) res.out._w = waited;
  return res.out;
}

async function measure(p, bmp, deep) {
  PP_STEP('checking a picture');
  const f = Math.min(1, (deep ? DEEP : 640) / Math.max(bmp.width, bmp.height));
  const small = f < 1 ? await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * f), resizeHeight: Math.round(bmp.height * f), resizeQuality: 'high' }) : bmp;
  const t0 = Date.now();
  try {
    const w = await checkInWorker(p, small, deep);
    if (w && w.stuck) { PP_STATS.add('chk.stuck'); return { pct: -1, sv: SCORE_VERSION }; }       // took too long: shown as "Can't check"
    let best = w ? PP_VERDICT.fromWorker(w)
      : await PP_ALIGN.align(deep ? await bigBitmap(p) : await origBitmap(p), small, undefined, { fast: !deep });
    if (best && !w && best.sc.lines >= 0.3) {
      const A = deep ? await bigBitmap(p) : await origBitmap(p);
      Object.assign(best, PP_ALIGN.marks(A, small, best));
      try { const cut = PP_ALIGN.edgeCut(A, small, best); if (cut) best.cut = cut; } catch (x) { /* no answer */ }
    }
    const out = PP_VERDICT.fields(best, SCORE_VERSION);
    if (!deep) statCheck(out, Date.now() - t0 - (w && w._w || 0)); else PP_STATS.time('chk.deep', Date.now() - t0 - (w && w._w || 0));
    return out;
  } catch (e) { PP_STATS.add('chk.error'); return { pct: 0, inl: 0, tiles: 0, str: 0, mid: null, sv: SCORE_VERSION }; }
}
// How long one photo check took, by its answer (Settings › How PageProof is doing).
function statCheck(m, ms) { const v = PP_VERDICT.score(m); PP_STATS.time('chk.' + v, ms); PP_STATS.time('chk.all', ms); }
// Quick first look with the search site's small preview (fast to download). A clear
// "different photo" stops there; anything else is checked again with the full picture.
async function scoreLink(l) {
  const p = job.pics[l.pic];
  await scoreLinkNow(p, l);
  markCover(p, l);
}
// 4.50: a downloaded picture's file is kept (fetchPicture), so the slower second look opens the
// same download again at full size (it used to be downloaded a second time).
const measureKeep = (p, pic) => measure(p, pic.bmp);
async function scoreLinkNow(p, l) {
  let tb = null;
  const seen = [];
  try { await scoreLinkInner(p, l, seen, x => { tb = x; }, () => tb); }
  finally { freePic(tb); libSpot(p, l, seen); }
}
// Whole library check (big batch #5): every picture a search downloads is fingerprinted (a
// 9x8 look, under a millisecond) and compared with the looks of the WHOLE library. A picture
// that is clearly another of your photos (not the one searched, not from its shoot) is added to
// that photo's copies as a Maybe, "Found while searching another photo". Off with the switch on
// Keep searching › Settings.
const libSee = (seen, pic) => { try { if (pic && Math.min(pic.w, pic.h) >= 120 && typeof FC !== 'undefined' && FC.lookOfBitmap) seen.push(pic.px ? FC.lookOfPixels(pic.px) : FC.lookOfBitmap(pic.bmp)); } catch (e) { /* not drawable */ } };
let LIB_ON = null;
async function libSpot(p, l, seen) {
  if (!seen.length || !p.fcId || !l.url || typeof FC_RULES === 'undefined') return;
  try {
    if (LIB_ON === null) LIB_ON = (await FC.keep()).libCheck !== false;
    if (!LIB_ON) return;
    const v = verdict(l);
    if (v === 'same' || v === 'maybe') return;               // it is the photo being searched
    for (const look of seen) {
      const hit = await FC.libMatch(look, p.fcId);
      if (!hit) continue;
      PP_STATS.add('lib.spotted');
      // 4.121 (Ben, 2026-12-03): a Gorilla Glue can on a white page showed as "Maybe 76%" for a
      // photo of a man in a suit. The small fingerprint (64 bits) alone is not proof: compared
      // with thousands of library photos, a few unrelated pictures land close by chance. Now the
      // real photo check (align.js) must say Same or Maybe before the copy is added.
      const f = await libCheck(hit.photo, l);
      if (!f) return;
      let site = l.site || ''; try { site = site || new URL(l.url).hostname.replace(/^www\./, ''); } catch (e) { /* keep */ }
      if (await FC_RULES.addFound(hit.photo, l.url, l.img || l.thumb || '', site, hit.dist, { by: 'a search of another photo (' + (p.name || 'photo') + ')', tag: { via: 'library', full: 1, match: f.v, pct: f.pct, inl: f.inl, tiles: f.tiles, str: f.str, mid: f.mid, n: f.n, sv: f.sv } })) PP_STATS.add('lib.found');
      return;
    }
  } catch (e) { console.warn('PageProof whole library check:', e); }
}
// The real photo check for a whole library hit: the library photo (from Drive, time-limited)
// against their picture (downloaded again; only for the rare fingerprint hits). Returns the
// check's numbers with v = 'same' | 'maybe', or null (different photo, or it could not be checked).
async function libCheck(photoId, l) {
  let pic = null;
  try {
    const ph = await FC.DB.get('photos', photoId);
    if (!ph) return null;
    const file = await RS_LATE(FC.fileFor(ph).catch(() => null), 20000, null);
    if (!file) { PP_STATS.add('lib.noCheck'); return null; }
    pic = (l.img && await fetchPicture(l.img)) || (l.thumb && await fetchPicture(l.thumb));
    if (!pic || Math.min(pic.w, pic.h) < 80) { PP_STATS.add('lib.noCheck'); return null; }
    const lp = { i: 'lib|' + photoId, blob: file, name: ph.name };
    const f = Math.min(1, 640 / Math.max(pic.bmp.width, pic.bmp.height));
    const small = await createImageBitmap(pic.bmp, { resizeWidth: Math.max(1, Math.round(pic.bmp.width * f)), resizeHeight: Math.max(1, Math.round(pic.bmp.height * f)), resizeQuality: 'high' });
    let best;
    try {
      const w = await checkInWorker(lp, small, false);
      if (w && w.stuck) { PP_STATS.add('lib.noCheck'); return null; }
      best = w ? PP_VERDICT.fromWorker(w) : await PP_ALIGN.align(await origBitmap(lp), small, undefined, { fast: true });
    } finally { R.origBmp.delete(lp.i); }
    const out = PP_VERDICT.fields(best, SCORE_VERSION);
    const v = PP_VERDICT.score(out);
    if (v !== 'same' && v !== 'maybe') { PP_STATS.add('lib.notSame'); return null; }
    if (!l.w) { out.w = pic.w; out.h = pic.h; }
    return { ...out, v };
  } catch (e) { PP_STATS.add('lib.noCheck'); return null; }
  finally { freePic(pic); }
}
async function scoreLinkInner(p, l, seen, setTb, getTb) {
  let quick = null, tb = null;
  {
    if (l.thumb && l.thumb !== l.img) {
      tb = await fetchPicture(l.thumb); setTb(tb); libSee(seen, tb);
      if (tb && Math.min(tb.w, tb.h) >= 80) quick = await measureKeep(p, tb);
      // 4.47: Google's exact matches are never thrown out on the small preview alone.
      if (quick && verdict(quick) === 'no' && !l.exact) { Object.assign(l, quick); return; }
    }
    if (l.img) {
      const full = await fetchPicture(l.img);
      if (full) {
        try {
          libSee(seen, full);
          if (!l.w) { l.w = full.w; l.h = full.h; }
          const m = await measureKeep(p, full);
          Object.assign(l, { from: 'image' }, await secondLook(p, l, m, { url: l.img, pic: full }));
        } finally { freePic(full); }
        return;
      }
    }
    // 4.35: only the search site's small preview was checked (Google never gives the picture's
    // own address). pageCheck() then looks for the photo on their page itself.
    if (quick) { Object.assign(l, { from: 'preview' }, await secondLook(p, l, quick, { url: l.thumb, pic: tb })); return; }
    if (!tb && l.thumb) { tb = await fetchPicture(l.thumb); setTb(tb); libSee(seen, tb); }
    if (tb) { const m = await measureKeep(p, tb); Object.assign(l, { from: 'preview' }, await secondLook(p, l, m, { url: l.thumb, pic: tb })); return; }
    // 4.37.2: the search site gave no picture that could be downloaded. Before giving up
    // ("Picture blocked"), read their page once (signed out, like anyone visiting) and check its
    // own pictures: the share picture first, then the pictures in the article.
    if (await ownPageCheck(l, p)) return;
    if (!l.cw) l.cw = tb || l.thumb ? 'picblocked' : 'noread';
    l.pct = -1; l.sv = SCORE_VERSION;
  }
}
// 4.50 (pick): a post with several pictures (an Instagram carousel, a Facebook album, TikTok
// slides, an X post with 4 photos). The search site shows the post's cover, so when your photo is
// picture 3 the cover is "a different photo" and the post used to be thrown out. When a search
// site listed the post itself as a match, it is kept, marked l.cover. Since 2026-12-28 (Ben) it goes
// straight to Set aside on All copies (FC.coverOut) and the post is not opened; Bring back checks it.
const POST_URL = /\/(p|reel|reels|tv|status|posts|videos?|permalink|photos?)\/[^/?#]+|story_fbid=|[?&]fbid=|\/share\/[pr]\//i;
const COVER_MAX = 8;
function markCover(p, l) {
  if (l.cover || !l.exact || l.rescued || l.sv !== SCORE_VERSION || baseVerdict(l) !== 'no' || userNo(l) || cardOf(l)) return;
  let host = '';
  try { host = new URL(l.url).hostname; } catch (e) { return; }
  if (!(globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(host)) || !POST_URL.test(l.url)) return;
  if (typeof RS_FORUM !== 'undefined' && RS_FORUM.is(l.site, l.url)) return;
  if ((p.covers = (p.covers || 0) + 1) > COVER_MAX) return;
  l.cover = 1; l.coverImg = l.img || ''; l.img = '';
  l.from = 'preview'; l.onPage = 'postOnly'; l.pv = PV;
  PP_STATS.add('chk.cover');
}
// 4.47 (picks): the second look. A Same photo with a thin margin, or a link Google listed
// under "Exact matches" that the fast check threw out, is checked again more slowly with both
// pictures at full size (up to 1200 pixels) before it is kept or thrown out. l.second says what
// happened: kept / maybe / out (a close Same that was not), saved (an exact match the fast check
// missed), page (4.50: found on their page), exactNo (still thrown out: "Google said exact").
// 4.50 (pick): Yandex and Bing mark every link as exact, so a plainly different photo from
// them (hardly any matching details) no longer gets the slow look.
// 4.52: Google's own exact list too: the team lead's stats showed about 1,750 such looks in a day and a half
// that saved none, and reading their page found 1 copy in 41 tries at about 22 seconds each.
const someDetails = m => (m.inl || 0) >= 6 || (m.tiles || 0) >= 6;
async function secondLook(p, l, m, have) {
  const v0 = PP_VERDICT.score(m);
  const missed = l.exact && (v0 === 'no' || v0 === 'cant') && !cardOf(l) && !userNo(l) && someDetails(m);
  const want = PP_VERDICT.close(m) || missed;
  if (!want || !p.blob) return m;
  let deep = null;
  for (const u of [l.img, l.thumb]) {
    if (!u) continue;
    // 4.50: the picture already downloaded for the first check is opened again at full size.
    const pic = have && have.url === u && have.pic && have.pic.blob ? await decodeTurn(() => shrinkPicture(have.pic.blob, DEEP)) : await fetchPicture(u, DEEP);
    if (!pic) continue;
    try {
      if (Math.min(pic.w, pic.h) < 60) continue;
      // measure() may hand the picture itself to the checker, so the checker gets a copy.
      deep = await measure(p, await createImageBitmap(pic.bmp), true);
    } finally { freePic(pic); }
    if (PP_VERDICT.score(deep) !== 'cant') break;
  }
  const r = PP_VERDICT.second(m, deep, !!l.exact);
  // 4.50 (pick): Google said exact, but its small preview still doesn't line up (a headline
  // over it, a crop). Google never gives the picture itself, so their page is read and its own
  // pictures are checked at full size (4.52: up to 3 such links a photo, 8 pictures each).
  // 2026-12-09 (Ben, team stats): switched off. It ran 71 times in a week on three PCs, found
  // nothing every time and took about 17 seconds each.
  if (EXACT_PAGE_ON && l.gx && !l.img && (r.how === 'exactNo' || (!r.how && missed))) {
    const hit = await exactOnPage(p, l);
    if (hit) { PP_STATS.add('chk.second.page'); return { ...hit.m, second: 'page', fastPct: m.pct, from: 'page', img: hit.u, onPage: hit.card ? 'card' : 'seen', pv: PV, ...(l.w ? {} : { w: hit.w, h: hit.h }) }; }
  }
  if (r.how) PP_STATS.add('chk.second.' + r.how);
  return { ...r.keep, second: r.how || undefined, fastPct: r.keep === m ? undefined : m.pct };
}
// 4.94 (2026-11-30: detroitnews.com blocked his own Edge): their page is read ONCE per search
// (the same page used to be read up to 3 times: own page, exact page, page check), at the
// website's calm pace (one page every 3 seconds per website, none while it rests after a robot
// check), and never with your cookies. Scripts are dropped before it is kept.
const PAGE_CACHE = new Map(), PAGE_KEEP = 10 * 60000;
function readTheirPage(url) {
  const hit = PAGE_CACHE.get(url);
  if (hit && Date.now() - hit.at < PAGE_KEEP) return hit.p;
  const p = (async () => {
    if (globalThis.PP_PACE && !(await PP_PACE.turn(url, 0))) throw new Error('paced');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: ctl.signal });
      if (globalThis.PP_PACE) PP_PACE.note(r.url || url, r);
      const html = r.ok && /html/i.test(r.headers.get('content-type') || 'html') ? (await r.text()).slice(0, 3e6).replace(/<script[\s\S]*?<\/script>/gi, '') : '';
      return { html, final: r.url || url, status: r.status };
    } finally { clearTimeout(t); }
  })();
  PAGE_CACHE.set(url, { at: Date.now(), p });
  while (PAGE_CACHE.size > 20) PAGE_CACHE.delete(PAGE_CACHE.keys().next().value);
  p.catch(() => PAGE_CACHE.delete(url));
  return p;
}
const EXACT_PAGE_ON = false, EXACT_PAGE_MAX = 3, EXACT_PAGE_PICS = 8;
async function exactOnPage(p, l) {
  if ((p.exactPages = (p.exactPages || 0) + 1) > EXACT_PAGE_MAX) return null;
  let social = false;
  try { social = !!(globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(new URL(l.url).hostname)); } catch (e) { return null; }
  if (social) return null;            // posts: the post check in your browser does this (markCover)
  const t0 = Date.now();
  let hit = null;
  try {
    const { html, final } = await readTheirPage(l.url);
    if (html) {
      const doc = await readDoc(html);
      for (const u of pagePictures(doc, final, false).slice(0, EXACT_PAGE_PICS)) {
        if (R.stop && !BG) break;
        const pic = await fetchPicture(u, DEEP);
        if (!pic) continue;
        let m;
        try { m = await measure(p, await createImageBitmap(pic.bmp), true); } finally { freePic(pic); }
        if (['same', 'maybe'].includes(PP_VERDICT.score(m))) { hit = { m, u, w: pic.w, h: pic.h }; break; }
      }
    }
  } catch (e) { if (!e || e.message !== 'paced') PP_STATS.site(l.url, 'f'); }
  PP_STATS.add('job.exact.n'); PP_STATS.add('job.exact.' + (hit ? 'ok' : 'fail')); PP_STATS.time('job.exact', Date.now() - t0);
  return hit;
}
async function ownPageCheck(l, p) {
  let social = false;
  try { social = !!(globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(new URL(l.url).hostname)); } catch (e) { return false; }
  // l.cw: why it could not be checked, for Copies found › Could not check (pp-cant.js).
  l.cw = social ? 'signin' : 'noread';
  const t0 = Date.now();
  let best = null, bestUrl = '', bw = 0, bh = 0;
  try {
    const { html, final, status } = await readTheirPage(l.url);
    if (!social && [401, 403, 429, 451, 503].includes(status)) l.cw = 'blocked';
    if (status === 404 || status === 410) l.cw = 'gone';
    if (!html) { PP_STATS.add('job.own.n'); PP_STATS.add('job.own.fail'); return false; }
    const doc = await readDoc(html);
    const own = pagePictures(doc, final, social).slice(0, 4);
    if (!social) l.cw = own.length ? 'picblocked' : 'nopics';
    for (const u of own) {
      if (R.stop && !BG) break;
      const pic = await fetchPicture(u);
      if (!pic) continue;
      const m = await measure(p, pic.bmp);
      if (!best || (m.pct || 0) > (best.pct || 0)) { best = m; bestUrl = u; bw = pic.w; bh = pic.h; }
      freePic(pic);
      if (['same', 'maybe'].includes(baseVerdict({ ...m }))) break;
    }
  } catch (e) { if (!social) l.cw = e && e.message === 'paced' ? 'rest' : 'noanswer'; if (!e || e.message !== 'paced') PP_STATS.site(l.url, 'f'); }
  PP_STATS.time('job.own', Date.now() - t0);
  if (!best) { PP_STATS.add('job.own.n'); PP_STATS.add('job.own.fail'); return false; }
  PP_STATS.add('job.own.n'); PP_STATS.add('job.own.ok');
  // A picture of their page itself: it counts as seen on the page (a link preview card still doesn't).
  Object.assign(l, best, { from: 'page', img: bestUrl, onPage: social && PP_SOCIAL.cardPic(bestUrl) ? 'card' : 'seen', pv: PV });
  if (!l.w) { l.w = bw; l.h = bh; }
  return true;
}

// Is it the same photo? Tested on real copies (cropped, resized, colour-graded, mirrored, tiny
// thumbnails, a headline printed over 40% of it) against different photos of the same kind:
// real copies share dozens of matching details (31 to 400+), different photos share under 10.
// Two different photos in front of the same backdrop (sponsor wall, logo pattern) line up
// around the edges but not in the middle: real copies 0.49 to 1.0 there (0.49 = headline over
// the middle), same-backdrop different photos about 0.3.
// Version 4: a copy shrunk to a dot no longer counts (it was compared over two tiny squares and
// could show 100%); at least 40 squares must be compared and 12 must match for Same photo.
const SCORE_VERSION = 11;   // 5: press-wall check (4.8.3); 6: only-logos + same-place check (4.31.0); 7: only a seal / slice / pattern; 8: collages (findCut); 9: Sun / Moon sky photos; 10: artwork, logos, flags and signs in the photo (inset); 11: only a logo lines up and the scene round it is missing
const userNo = l => !!(l.url && job && job.pics[l.pic] && RS_REJECT.notMatch(l.url, job.pics[l.pic].name));
function baseVerdict(l) {
  if (l.rescued) return 'maybe';          // you said it is a copy
  if (userNo(l)) return 'no';
  if (l.sv !== SCORE_VERSION) return l.pct === null ? 'cant' : 'pending';
  return PP_VERDICT.score(l);
}
// 4.35 : a match only counts when the photo is on their page itself, never only in a
// comment, a link preview, a "related posts" box or a suggested post. A match made on the search
// site's preview waits ("Checking…") until their page is read:
//   seen     the photo is one of the page's own pictures: kept, with that picture's address
//   notSeen  the page was read and none of its own pictures is the photo: thrown out
//   postOnly a social post whose main picture is different: kept as Maybe; Copies found then
//            looks at every picture of the post in your signed-in browser (multi-picture posts)
//   unknown  the page could not be read (login wall, blocked): kept, but only as Maybe
const PV = 1;
const needsPage = l => l.from === 'preview' && l.pv !== PV && !l.rescued && ['same', 'maybe'].includes(baseVerdict(l));
// 4.35 : on LinkedIn, X and Facebook a shared article shows as a link preview card with the
// article's picture. That picture is not posted by the account, so it never counts as a copy.
const cardOf = l => !l.rescued && globalThis.PP_SOCIAL && PP_SOCIAL.cardPic ? PP_SOCIAL.cardPic(l.img) : '';
// 2026-12-09 (Ben, team stats): on social media a Maybe under 90% was never a copy (a teammate
// removed all 19 in a week, nobody kept one), so it is quietly thrown out ("Social media Maybe,
// low score" in the stats). A post still waiting for its post check, a link you said is a copy,
// and Same photo are never touched.
const SOCIAL_MAYBE_MIN = 90;
function lowSocialMaybe(l) {
  if (l.rescued || l.cover || (l.pct || 0) >= SOCIAL_MAYBE_MIN) return false;
  try { return !!(globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(new URL(l.url).hostname)); } catch (e) { return false; }
}
function verdict(l) {
  const v = verdict0(l);
  return v === 'maybe' && lowSocialMaybe(l) ? 'no' : v;
}
function verdict0(l) {
  const v = baseVerdict(l);
  // 4.50: a post whose cover is another picture, listed by a search site: Maybe until the post check looks.
  if (v === 'no' && l.cover && !l.rescued && !userNo(l)) return l.onPage === 'notSeen' ? 'no' : 'maybe';
  if (['same', 'maybe'].includes(v) && cardOf(l)) return 'no';
  // 2026-12-02: the picture lives on another website: kept only once their page shows it.
  if (!l.rescued && l.evNeed && l.from !== 'preview' && ['same', 'maybe'].includes(v)) {
    if (l.ev !== EV) return 'pending';
    if (l.onPage === 'notSeen') return 'no';
  }
  if (l.rescued || l.from !== 'preview' || !['same', 'maybe'].includes(v)) return v;
  if (l.pv !== PV) return 'pending';
  if (l.onPage === 'notSeen' || l.onPage === 'card') return 'no';
  if (l.onPage === 'seen') return v;
  return 'maybe';
}
// The page's own pictures, best first: its share picture, then pictures in the article itself.
// Pictures in comments, sidebars, "related" boxes, menus and footers are not the page's own.
// 2026-12-15 (Ben's problem page from an art shop): many sites built with ASP.NET put the WHOLE page
// inside one <form>, so "pictures in a form are not the page's own" threw out every picture.
// Only a small form (a sign-up or search box, without the page's heading) is left out now.
const smallForm = im => { const f = im.closest('form'); return !!f && !f.querySelector('h1, main, article, [role="main"]'); };
const NOT_OWN = 'aside, nav, footer, [class*="related" i], [id*="related" i], [class*="sidebar" i], [id*="sidebar" i], [class*="widget" i], [class*="comment" i], [id*="comment" i], [class*="recommend" i], [class*="trending" i], [class*="popular" i], [class*="more-stories" i], [class*="newsletter" i], [class*="advert" i], [class*="promo" i]';
const JUNK_IMG = /(^data:|\.svg(\?|$)|\.gif(\?|$)|logo|icon|avatar|sprite|placeholder|blank|spacer|pixel|gravatar|emoji|badge|\/ads?\/)/i;
function pagePictures(doc, base, social) {
  const out = [];
  const add = u => { if (!u) return; try { const h = new URL(u.trim(), base).href; if (/^https?:/i.test(h) && !JUNK_IMG.test(h) && !out.includes(h)) out.push(h); } catch (e) { /* not an address */ } };
  const meta = n => { const m = doc.querySelector(`meta[property="${n}"], meta[name="${n}"]`); return m ? m.getAttribute('content') || '' : ''; };
  add(meta('og:image:secure_url') || meta('og:image')); add(meta('twitter:image')); add(meta('twitter:image:src'));
  const ls = doc.querySelector('link[rel="image_src"]'); if (ls) add(ls.getAttribute('href'));
  if (social) return out.slice(0, 3);          // a post page's own picture; the rest is the site around it
  const biggest = ss => { let best = '', bw = 0; for (const part of String(ss || '').split(',')) { const [u, w] = part.trim().split(/\s+/); const n = parseInt(w, 10) || 1; if (u && n >= bw) { best = u; bw = n; } } return best; };
  const main = doc.querySelector('article, main, [role="main"], .entry-content, .post-content, .article-body') || doc.body;
  const imgs = [...(main ? main.querySelectorAll('img, source') : []), ...doc.querySelectorAll('img')];
  for (const im of imgs) {
    if (out.length >= 10) break;
    if (im.closest(NOT_OWN) || smallForm(im) || (im.closest('header') && !im.closest('article, main, [role="main"]'))) continue;
    const w = parseInt(im.getAttribute('width'), 10), h = parseInt(im.getAttribute('height'), 10);
    if ((w && w < 150) || (h && h < 150)) continue;
    add(biggest(im.getAttribute('srcset') || im.getAttribute('data-srcset')) || im.getAttribute('data-src') || im.getAttribute('data-lazy-src') || im.getAttribute('data-original') || im.getAttribute('src'));
  }
  return out.slice(0, 8);
}
// Has the page any words or pictures of its own (not only code and styles waiting to draw it)?
function pageDrawn(doc) {
  if (!doc || !doc.body) return false;
  if (doc.body.querySelector('img, picture, video')) return true;
  let n = (doc.body.textContent || '').length;
  for (const el of doc.body.querySelectorAll('style, script, noscript, template')) n -= (el.textContent || '').length;
  return n > 200;
}
// A website's page as a document, in two turns: a long page held up every other PageProof tab.
async function readDoc(html) {
  PP_STEP('reading a website\u2019s page'); const safe = ppInertHtml(html); await FC.breath();
  PP_STEP('taking a website\u2019s page apart'); const doc = new DOMParser().parseFromString(safe, 'text/html'); PP_STEP('looking through a website\u2019s page');
  return doc;
}
async function pageCheck(l) {
  const p = job.pics[l.pic];
  let social = false;
  try { social = !!(globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(new URL(l.url).hostname)); } catch (e) { /* bad address */ }
  let state = 'unknown';
  const t0 = Date.now();
  try {
    // 4.64 : social sites are read at their own safe pace (Instagram one page every 30 seconds...)
    // and not at all while one rests after "too many requests". The search never waits for that: a
    // link whose site isn't free right now stays a Maybe, and Copies found checks the post later.
    // 4.94: every other website one page every 3 seconds (waits its turn), none while it rests.
    const { html, final, status } = await readTheirPage(l.url);
    // 2026-12-02 (Ben: copies whose page is a 404): a page that answers "not found" (404) or
    // "gone" (410) has nothing on it, so the match is thrown out, not kept as a Maybe.
    if (!social && (status === 404 || status === 410)) { state = 'notSeen'; PP_STATS.add('job.page.gone'); }
    const doc0 = html ? await readDoc(html) : null;
    if (doc0 && !social && softGone(doc0)) { state = 'notSeen'; PP_STATS.add('job.page.gone'); }
    else if (doc0) {
      const doc = doc0;
      const pics = pagePictures(doc, final, social);
      let tried = 0;
      for (const u of pics) {
        if (R.stop && !BG) break;
        const pic = await fetchPicture(u);
        if (!pic) continue;
        tried++;
        const m = await measure(p, pic.bmp);
        const w = pic.w, h = pic.h;
        freePic(pic);
        if (['same', 'maybe'].includes(baseVerdict({ ...m }))) {
          state = social && PP_SOCIAL.cardPic(u) ? 'card' : 'seen'; l.img = u; if (!l.w) { l.w = w; l.h = h; }
          if (m.pct > l.pct) Object.assign(l, m);
          break;
        }
      }
      if (state !== 'seen' && state !== 'card' && tried) state = social ? 'postOnly' : 'notSeen';
      TIMES.pages = (TIMES.pages || 0) + 1;
      // 2026-12-10 (pick 1): a page that opened but showed no picture at all is counted per site.
      // 2026-12-15: a page that only draws itself with code (TikTok sends an empty shell) never
      // showed anything to read, so it is not counted as a blank read.
      if (pics.length || pageDrawn(doc)) PP_SELF.reader('page', final || l.url, !pics.length, !pics.length && (await PP_SELF.wantPage('page', final || l.url)) ? html : '');
    }
  } catch (e) { /* their page did not answer (or Instagram has to wait): unknown */ if (!e || e.message !== 'paced') PP_STATS.site(l.url, 'f'); }
  l.onPage = state; l.pv = PV;
  PP_STATS.add('job.page.n'); PP_STATS.add('job.page.' + (state === 'unknown' ? 'fail' : 'ok')); PP_STATS.time('job.page', Date.now() - t0);
}
// 2026-12-02 (Ben: copies whose page was a 404 or never had the photo). When the search site
// gives the picture's own address and that picture lives on ANOTHER website (a Yandex result
// for a scraper page whose picture is nypost.com's), downloading it only proves the other
// website has the photo, not that their page shows it. So their page is read once, when the
// copy is found (the same calm read as above, never again later):
//   - it answers 404 or 410, or it is a "Page not found" page      -> thrown out
//   - its code names the picture's file, or one of its own pictures is the photo -> kept
//   - its pictures were checked and none is the photo                -> thrown out
//   - it could not be read (blocked, too slow, no pictures)          -> kept as before
const EV = 1;
const needsEmbed = l => !!l.evNeed && l.ev !== EV && !l.rescued && l.from !== 'preview' && ['same', 'maybe'].includes(baseVerdict(l));
function embeddedPic(l) {
  try {
    if (!/^https?:/i.test(l.img || '') || !/^https?:/i.test(l.url || '')) return false;
    const site = (l.site || new URL(l.url).hostname).replace(/^www\./, '');
    if (globalThis.PP_SOCIAL && PP_SOCIAL.isSocial(site)) return false;
    return typeof FC !== 'undefined' && FC.useOf ? FC.useOf({ site, url: l.url, img: l.img }) === 'embedded' : false;
  } catch (e) { return false; }
}
// "Page not found" pages that still answer OK (a theme's own 404 page).
const GONE_TEXT = /(^|[^a-z0-9])(404|page not found|page (does not|doesn't|no longer) exists?|page (is )?no longer available|nothing (was )?found|error 404)([^a-z0-9]|$)/i;
function softGone(doc) {
  const t = String((doc.querySelector('title') || {}).textContent || '').trim();
  const h = String((doc.querySelector('h1') || {}).textContent || '').trim();
  if (t && t.length < 120 && GONE_TEXT.test(t)) return true;
  return !!h && h.length < 80 && GONE_TEXT.test(h) && !doc.querySelector('article p + p');
}
// The picture's file name, without size endings (photo-768x512.jpg, photo-e1759519725465.jpg).
function picKey(u) {
  let name = '';
  try { name = decodeURIComponent(decodeURIComponent(new URL(u).pathname)).split('/').pop(); } catch (e) { return ''; }
  name = name.toLowerCase().replace(/\.(jpe?g|png|webp|gif|avif)$/, '').replace(/(-e\d{9,}|-\d{2,4}x\d{2,4}|-scaled|-large|-medium)+$/g, '');
  return name.length >= 6 && /[a-z]/.test(name) && !/^(image|photo|picture|default|thumb|original|large|medium|full)$/.test(name) ? name : '';
}
async function embedCheck(l) {
  const p = job.pics[l.pic];
  let state = 'unknown';
  const t0 = Date.now();
  try {
    const { html, final, status } = await readTheirPage(l.url);
    if (status === 404 || status === 410) state = 'notSeen';
    else if (html) {
      const doc = await readDoc(html);
      const key = picKey(l.img);
      let low = html.toLowerCase();
      try { low += ' ' + decodeURIComponent(low); } catch (e) { /* odd escapes */ }
      if (softGone(doc)) state = 'notSeen';
      else if (key && low.includes(key)) state = 'seen';
      else {
        let tried = 0;
        for (const u of pagePictures(doc, final, false).slice(0, 6)) {
          if (R.stop && !BG) break;
          const pic = await fetchPicture(u);
          if (!pic) continue;
          tried++;
          let m;
          try { m = await measure(p, pic.bmp); } finally { freePic(pic); }
          if (['same', 'maybe'].includes(PP_VERDICT.score(m))) { state = 'seen'; break; }
        }
        if (state !== 'seen' && tried) state = 'notSeen';
      }
    }
  } catch (e) { if (!e || e.message !== 'paced') PP_STATS.site(l.url, 'f'); }
  l.onPage = state; l.ev = EV;
  PP_STATS.add('job.embed.n'); PP_STATS.add('job.embed.' + state); PP_STATS.time('job.embed', Date.now() - t0);
}
const VERDICT = {
  same: { tag: 'Same photo', cls: 'ex', rank: 4 },
  maybe: { tag: 'Maybe', cls: 'maybe', rank: 3 },
  pending: { tag: 'Checking…', cls: 'sim', rank: 2 },
  cant: { tag: "Can't check", cls: 'sim', rank: 1 },
  no: { tag: 'Different photo', cls: 'sim', rank: 0 },
};
// A site was shown again: its links that were skipped while hidden get checked now.
function unpark() {
  let n = 0;
  for (const l of [...R.parked]) if (!RS_LISTS.isHidden(l.site, l.url)) { R.parked.delete(l); if (l.sv !== SCORE_VERSION && !R.scoreQ.includes(l)) { R.scoreQ.push(l); n++; } }
  if (n) scoreAll();
}
// "Where the time goes" (Settings › Is everything working?): how long each kind of work takes
// on this computer, added up per day for the last 7 days. Numbers only.
const TIMES = { search: [0, 0], dl: [0, 0], check: [0, 0], wait: [0, 0], skipped: 0, eased: 0, fast: null, gpu: null, gpuWhy: '', gpuKind: '' };
function timeAdd(k, ms) { TIMES[k][0]++; TIMES[k][1] += Math.max(0, ms); timesSoon(); }
let timesT = null;
function timesSoon() {
  if (timesT) return;
  timesT = CLOCK.after(30000, async () => {
    timesT = null;
    try {
      const day = RS_UTIL.today(), st = (await api.storage.local.get('rsTiming')).rsTiming || { days: {} };
      const d = st.days[day] || (st.days[day] = { search: [0, 0], dl: [0, 0], check: [0, 0], wait: [0, 0], skipped: 0 });
      for (const k of ['search', 'dl', 'check', 'wait']) { d[k][0] += TIMES[k][0]; d[k][1] += TIMES[k][1]; TIMES[k] = [0, 0]; }
      d.skipped += TIMES.skipped; TIMES.skipped = 0;
      d.eased = (d.eased || 0) + TIMES.eased; TIMES.eased = 0;
      if (TIMES.fast !== null) st.fast = TIMES.fast;
      if (TIMES.gpu !== null) { st.gpu = TIMES.gpu; st.gpuWhy = TIMES.gpuWhy; st.gpuKind = TIMES.gpuKind; }
      st.checks = POOL_SIZE; st.level = LIM.level || ''; st.at = Date.now();
      for (const k of Object.keys(st.days).sort().slice(0, -7)) delete st.days[k];
      await api.storage.local.set({ rsTiming: st });
    } catch (e) { /* only numbers for a help page */ }
  });
}

// Checks every picture's links in the background, three at a time, the picture on screen first.
async function scoreAll() {
  if (R.scoring || R.watch) return;                 // the pinned tab does the checks
  R.scoring = true; gentleTick().catch(() => {});
  // Downloads overlap: a few more than the checks that can run at once (the computer check sets
  // how many), so a check never waits on the internet (pictures are opened a few at a time, see
  // decodeTurn).
  const run = () => Promise.all(Array.from({ length: Math.max(POOL_SIZE + 1, LIM.dl || POOL_SIZE + 4) }, (x, i) => scoreWorker(i)));
  // Holding a lock while checking tells Chrome and Edge this page is busy, so they don't put it
  // to sleep when the window is minimized or left in the background. One lock per search: a
  // single shared lock made every other open search (and Keep searching) wait for this one's
  // checks to finish, so their photos sat at "Checking matches".
  try { await (navigator.locks ? navigator.locks.request('pageproof-photo-checks-' + job.id, run) : run()); } finally { R.scoring = false; }
  // Speed check (2026-12-01): a finished search page left open kept every photo-check worker
  // (each holds its own memory, and the graphics card's) until the tab closed. A minute after
  // the last check, the idle ones close; a new check opens them again.
  clearTimeout(POOL.idleT);
  POOL.idleT = setTimeout(() => {
    if (R.scoring || R.scoreQ.length) return;
    for (const w of POOL.list.filter(x => !x.busy)) { try { w.worker.terminate(); } catch (e) { /* gone */ } POOL.list.splice(POOL.list.indexOf(w), 1); }
  }, 60000);
}
// Coming back to the window: carry on with anything still waiting, in case the browser paused us.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && job && R.scoreQ.length) scoreAll(); });
// The sites each client sells on (Clients and photos › a client › Where this client sells), read
// once a minute; and each searched photo's client.
const SELLS = { at: 0, lists: new Map(), client: new Map() };
async function sellsHere(p, l) {
  if (typeof FC === 'undefined' || !p || !p.fcId) return false;
  try {
    if (Date.now() - SELLS.at > 60000) { SELLS.lists = new Map((await FC.DB.all('clients')).map(c => [c.name, new Set(c.licensed || [])])); SELLS.at = Date.now(); }
    if (!SELLS.client.has(p.fcId)) SELLS.client.set(p.fcId, ((await FC.DB.get('photos', p.fcId)) || {}).client || '');
    const set = SELLS.lists.get(SELLS.client.get(p.fcId));
    if (!set || !set.size) return false;
    let site = l.site || ''; try { site = site || new URL(l.url).hostname; } catch (e) { return false; }
    return set.has(FC.baseOf(site.replace(/^www\./, '')));
  } catch (e) { return false; }
}
async function scoreWorker(me = 0) {
  {
    while (R.scoreQ.length) {
      // Fewer downloads at once while you're using the PC (or it is busy): the extra ones wait.
      if (me >= liveDl()) { await sleep(1000); continue; }
      // Exact matches and the picture on screen go first.
      // The picture on screen first, then the others in order, finishing one list before the next.
      // (Sorted only when something was added or another picture was picked: sorting thousands
      // of links before every single check was slow.)
      if (R.qSorted !== R.scoreQ.length + ':' + R.sel) {
        // Links on your approved sites are checked last for each picture (they are still checked:
        // their copies go into All copies found as Licensed).
        const al = new Map(R.scoreQ.map(l => [l, RS_LISTS.isAllowed(l.site, l.url) ? 1 : 0]));
        R.scoreQ.sort((a, b) => (b.pic === R.sel) - (a.pic === R.sel) || a.pic - b.pic || al.get(a) - al.get(b) || b.exact - a.exact);
        R.qSorted = (R.scoreQ.length - 1) + ':' + R.sel;
      } else R.qSorted = (R.scoreQ.length - 1) + ':' + R.sel;
      const l = R.scoreQ.shift();
      if (l.sv === SCORE_VERSION && !needsPage(l) && !needsEmbed(l)) continue;
      // Links on your hidden sites are never shown, so they are not downloaded or checked. If you
      // show a site again, its links are checked then (unpark).
      if (!l.rescued && RS_LISTS.isHidden(l.site, l.url)) { R.parked.add(l); TIMES.skipped++; timesSoon(); continue; }
      const p = job.pics[l.pic];
      // Where each client sells (big batch #6): a link on a site where this photo's client sells
      // their photos (an agency, their own site) is licensed, so its picture is not downloaded.
      if (!l.rescued && l.sv !== SCORE_VERSION && await sellsHere(p, l)) {
        Object.assign(l, { pct: -1, sv: SCORE_VERSION, sells: 1 }); PP_STATS.add('sells.skipped');
        saveScoresSoon(p); maybeIngest(p); saveJob(); renderSoon(); continue;
      }
      // One link that fails in an unexpected way is shown as "Can't check". It used to stop every
      // check of this search, so its photos never finished (2026-12-23).
      try {
        if (l.sv !== SCORE_VERSION) { await scoreLink(l); if (l.from !== 'preview' && embeddedPic(l)) l.evNeed = 1; }
        if (needsPage(l)) await pageCheck(l);
        else if (needsEmbed(l)) await embedCheck(l);
      } catch (e) {
        if (l.sv !== SCORE_VERSION) Object.assign(l, { pct: -1, sv: SCORE_VERSION });
        if (needsPage(l)) { l.pv = PV; l.onPage = 'unknown'; }
        if (needsEmbed(l)) l.ev = EV;
        PP_STATS.add('chk.broke'); console.warn('PageProof link check:', e);
      }
      saveScoresSoon(job.pics[l.pic]);
      maybeIngest(job.pics[l.pic]);
      saveJob(); renderSoon();
      await breathe();
    }
  }
}

// ---------- running the whole search ----------
// The computer check sets how many search tabs may be open at once (all sites together).
// While the computer is busy only one is open (liveTabs).
const SLOTS = { used: 0, wait: [] };
const takeSlot = () => (SLOTS.used < liveTabs() ? (SLOTS.used++, Promise.resolve()) : new Promise(r => SLOTS.wait.push(r)));
const giveSlot = () => { SLOTS.used--; freeSlots(); };
function freeSlots() { while (SLOTS.wait.length && SLOTS.used < liveTabs()) { SLOTS.used++; SLOTS.wait.shift()(); } }
// Keeps a running search awake when its page is not on screen: the tab may not be put to sleep
// (discarded) by the browser, and holding a lock tells Chrome and Edge the page is busy, so they
// don't freeze it. Both are undone when the search ends.
function stayAwake(on) {
  if (R.myTab && !BG) api.tabs.update(R.myTab, { autoDiscardable: !on }).catch(() => {});   // the pinned tab is always kept awake
  if (on && navigator.locks && !R.awake) navigator.locks.request('pageproof-search-running-' + job.id, () => new Promise(r => { R.awake = r; })).catch(() => {});
  if (!on && R.awake) { R.awake(); R.awake = null; }
}
// While the daily batch runs, Keep searching waits. This says "still running" every 20 seconds (from
// the worker clock, so it keeps coming when the page is hidden) and "finished" at the end.
function fiftyBeat(running) {
  if (!job || (job.kind !== 'fifty' && !BG)) return;   // any big search in the pinned tab
  api.storage.local.set({ fcFifty: { id: job.id, beat: running ? Date.now() : 0, running: !!running } }).catch(() => {});
}
// (after 4.49): a search you stop says so in plain words, so a stopped site is never
// mistaken for one that skipped a photo by itself.
const STOPPED = 'Stopped by you while this site was searching the photo';
const STOPPED_BEFORE = 'Stopped by you before this site searched the photo';
const byYou = r => r && r.state === 'skip' && /^Stopped/.test(r.why || '');
// Skip (2026-12-02, Ben): a photo in a big search can be skipped from its square (or several at
// once with the tick boxes). It is left out of THIS search only: not "Stop searching this photo"
// (that is for good), and not Keep searching's "Skip for now". A photo being searched has its
// search tabs closed at once and the search moves on to the next photo. The links its finished
// sites already found are still checked. "Search it again" (once the search is done) puts it back.
const SKIPPED = 'Skipped by you for this search';
const skipMine = r => r && r.state === 'skip' && r.why === SKIPPED;
const canSkip = p => !p.skipped && !picDone(p);
function skipPics(ids) {
  let n = 0;
  for (const i of ids) {
    const p = job.pics[i];
    if (!p || !canSkip(p)) continue;
    p.skipped = Date.now(); n++;
    for (const e of job.engines) { const r = p.runs[e]; if (r.state === 'wait') { r.state = 'skip'; r.why = SKIPPED; r.at = Date.now(); } }
    for (const t of [...R.tasks.values()]) if (t.p === p) finishTask(t, 'skip', SKIPPED);   // closes its search tabs
  }
  if (n) { PP_STATS.add('job.skipPhoto', n); saveJob(true); renderSoon(); }
  return n;
}
function unskipPic(p) {
  if (!p || !p.skipped || R.running || R.watch) return;
  delete p.skipped;
  for (const e of job.engines) { const r = p.runs[e]; if (skipMine(r)) { r.state = 'wait'; delete r.why; } }
  saveJob(true); renderResults();
}
// From this page: the search runs here (or is finished), or in the small pinned tab, which is
// asked to do it. A pinned-tab search that has not started yet is changed where it is saved.
async function askSkip(ids) {
  ids = ids.filter(i => job.pics[i] && canSkip(job.pics[i]));
  if (!ids.length) return;
  for (const i of ids) R.skipTick.delete(i);
  if (!R.watch) { skipPics(ids); renderResults(); return; }
  for (const i of ids) R.skipAsk.add(i);
  renderResults();
  let r = null;
  try { r = await api.runtime.sendMessage({ type: 'ppBgSkip', job: job.id, pics: ids }); } catch (e) { /* nobody running it */ }
  if (!r || r.skipped !== job.id) {
    const fresh = await RS_DB.get('jobs', job.id).catch(() => null);
    if (fresh) {
      for (const i of ids) { const p = fresh.pics[i]; if (!p || p.skipped || picDone(p)) continue; p.skipped = Date.now(); for (const e of fresh.engines) { const x = p.runs[e]; if (x.state === 'wait') { x.state = 'skip'; x.why = SKIPPED; } } }
      await RS_DB.put('jobs', fresh.id, fresh).catch(() => {});
    }
  }
}
const STAGGER = 6000;   // ms between one search site's page opening and the next
async function runJob(onlyEngines) {
  R.running = true; R.stop = false; gentleTick().catch(() => {});
  job.started = true; delete job.finished; saveJob(true);
  stayAwake(true); fiftyBeat(true);
  const sp = SPEED[job.speed] || SPEED.normal;
  const workers = [];
  // the chosen pick (2026-11-30): the search sites open one after another (Google first, as it is the
  // slowest, then the next one STAGGER later), so three heavy pages never load at the same moment.
  const engs = onlyEngines || job.engines;
  for (const e of engs) {
    R.gaveUp[e] = false; R.captchas[e] = 0;
    const q = R.queues[e] = job.pics.filter(p => p.runs[e].state === 'wait');
    const late = STAGGER * [...engs].sort((a, b) => (a === 'google' ? -1 : 0) - (b === 'google' ? -1 : 0)).indexOf(e);
    for (let w = 0; w < sp.per; w++) {
      workers.push((async () => {
        await sleep(late + w * rand(sp.gap));
        while (q.length && !R.stop && !R.gaveUp[e]) {
          while (R.paused[e] && !R.stop && !R.gaveUp[e]) await sleep(500);
          // 2026-12-15: internet down = wait here (nothing is counted against the site) and carry on when it is back.
          while (!R.stop && typeof ppNetDown === 'function' && await ppNetDown()) { if (!R.netWait) { R.netWait = Date.now(); renderSoon(); } await sleep(15000); }
          if (R.netWait) { R.netWait = 0; renderSoon(); }
          const p = q.shift();
          if (!p || R.stop || R.gaveUp[e]) { if (p) q.unshift(p); break; }
          if (p.runs[e].state !== 'wait') continue;      // skipped by you meanwhile (Skip on its square)
          await takeSlot();
          // One photo that fails in an unexpected way never holds up the rest of the search (2026-12-23).
          try { await runOne(p, e); } catch (err) { p.runs[e].state = 'fail'; p.runs[e].why = 'Something went wrong while searching'; console.warn('PageProof search:', err); } finally { giveSlot(); }
          if (q.length) await sleep(rand(sp.gap));
        }
      })());
    }
  }
  renderSoon();
  await Promise.all(workers);
  if (R.stop) for (const p of job.pics) for (const e of job.engines) if (p.runs[e].state === 'wait') { p.runs[e].state = 'skip'; p.runs[e].why = STOPPED_BEFORE; }
  // Stop keeps the results so far: the links already found are still checked (and their copies
  // go to Copies found), so make sure the checks carry on.
  if (R.stop && R.scoreQ.length) scoreAll();
  R.running = false;
  job.finished = new Date().toISOString();
  saveJob(true); renderSoon();
  fiftyBeat(false); stayAwake(false);
  laneFree(engs);
  for (const p of job.pics) maybeIngest(p);
  autoDone();
}
// 2026-12-07 (Ben's speed pick 2): Keep searching's one-photo searches tell the Keep searching tab
// as soon as their search site tabs are done, so those sites can take the next photo while this
// page still reads the pages it found, checks posts and saves. The gaps between searches stay.
function laneFree(engines) {
  if (!job || job.kind !== 'keep' || !job.auto || BG || !engines || !engines.length) return;
  api.runtime.sendMessage({ type: 'fcLaneFree', job: job.id, engines: [...engines] }).catch(() => {});
}

// ---------- every find goes into All copies found ----------
// When a photo has been searched and every link checked, its Same photo and Maybe links are
// added to the copies list (Find copies › All copies found), with the photo's client.
const BY = { keep: 'Keep searching', fifty: 'the daily batch', new: 'a search' };
// Photos whose copies are still being saved (FC.ingest). The page must not close (or the pinned
// tab drop its frame) until they are done: Ben's 2026-11-30 stats counted 29 of about 230 Keep
// searching photos and none of a 10-photo daily batch, because autoDone closed the page while the
// last photos' copies and numbers were still being saved. Not saved with the search.
const INGESTING = new Set();
// 4.111 (pick 3): the daily check's answer. Every site should find many pages with the test photo:
// one that finds nothing, can't be read or gives no answer is reported straight away, and its
// result counts toward "has this site changed?" (a working one comes back from resting).
async function selfTestDone(p) {
  p.ingested = true;
  const res = {}, health = {}, why = {};
  for (const e of job.engines) {
    const r = p.runs[e];
    res[e] = r.state === 'done' ? (r.count || 0) : r.unread ? -2 : r.word ? -4 : r.refused || r.hiccup ? -3 : r.state === 'fail' ? -1 : -3;   // -3: robot check or limiting, not a fault
    if (res[e] >= 0 || res[e] === -2 || res[e] === -4) health[e] = res[e];
    if (res[e] < 0 && r.why) why[e] = String(r.why).replace(/[<>&"]/g, '').slice(0, 160);   // what went wrong, for Health and Claude
  }
  try {
    const old = (await api.storage.local.get('ppSelfTest')).ppSelfTest || {};
    const today = new Date().toDateString();
    // 2026-12-10: "gave no answer" alone is often a slow or busy moment (Ben's came straight after
    // opening his browser), not a changed page. Those sites get one more try 30 minutes later, and
    // only a second "no answer" the same day is reported. Found nothing or unreadable is reported at once.
    // 2026-12-23: so does a site that turned the test photo down ("Unable to process this search",
    // Bing). That was counted as "found nothing" and shown in red, though Bing worked all day.
    const noAns = Object.entries(res).filter(([e, n]) => n === -1 || p.runs[e].refused).map(([e]) => e);
    if (noAns.length && noAns.length === Object.entries(res).filter(([e, n]) => n === 0 || n === -1 || n === -2 || n === -4 || p.runs[e].refused).length && old.retried !== today) {
      PP_STATS.add('selftest.retry');
      await api.storage.local.set({ ppSelfTest: { ...old, day: '', tryAt: Date.now() + 30 * 60000, retried: today, retryEngines: noAns, firstRes: res, firstWhy: why } });
      saveJob(true); autoDone();
      return;
    }
    // A second try only re-checks the sites that gave no answer: the others keep the first answer.
    const all = old.retried === today && old.firstRes ? { ...old.firstRes, ...res } : res;
    await api.storage.local.set({ ppSelfTest: { ...old, at: Date.now(), res: all, why: { ...(old.retried === today ? old.firstWhy : {}), ...why }, retryEngines: null, firstRes: null, firstWhy: null } });
    PP_STATS.add('selftest.runs');
    const bad = Object.entries(res).filter(([, n]) => n === 0 || n === -2 || n === -4 || n === -1);
    for (const [e] of bad) PP_STATS.add('selftest.bad.' + e);
    if (Object.keys(health).length) await FC.engineResults(health, null, false, why);
    if (bad.length && api.notifications) {
      const say = ([e, n]) => ENGINES[e].short + (n === -2 ? ' showed results PageProof could not read' : n === -4 ? ' did a word search instead of a picture search' : n === 0 ? ' found nothing' : ' gave no answer twice, 30 minutes apart,');
      api.notifications.create('ppSelfTest', { type: 'basic', iconUrl: api.runtime.getURL('icons/icon128.png'), title: 'Daily check: ' + (bad.length === 1 ? ENGINES[bad[0][0]].short + ' needs a look' : bad.length + ' search sites need a look'),
        message: bad.map(say).join('. ') + ' for the test photo (the Earth from space), which is on thousands of pages. It may have changed its page: see Settings › Health.', priority: 1 });
    }
  } catch (e) { console.warn('PageProof daily check:', e); }
  saveJob(true); autoDone();
}
function maybeIngest(p) {
  PP_STEP('saving the copies found');
  if (job && job.selftest && p && !p.ingested && picDone(p)) { selfTestDone(p); return; }
  if (!p || p.ingested || !picDone(p) || R.watch) return;
  // What each search site gave back, for "is this site still working?" (-1 = no answer).
  const health = {};
  // 2026-12-15 (Ben: all three sites "may have changed their page" at once): when EVERY site timed
  // out on the same photo, the browser or the computer stopped running the search tabs (asleep,
  // offline, busy). That says nothing about any one site, so it is not counted against them.
  const noAns = e => p.runs[e].state === 'fail' && /No answer/.test(p.runs[e].why || '');
  // 2026-12-15 (Ben's internet went down): a site that gave no answer gets one quick look at the
  // internet first. When the internet is down, it is not counted against any site, and the site
  // is owed this photo, so it is searched again once the internet is back.
  if (job.engines.some(noAns) && p.netDown === undefined && typeof ppNetDown === 'function') {
    p.netDown = null;
    ppNetDown(true).then(d => { p.netDown = !!d; }, () => { p.netDown = false; }).then(() => maybeIngest(p));
    return;
  }
  if (p.netDown === null) return;
  // 2026-12-22: a close-crop try that failed took the photo's finished Google search down with it:
  // the photo was not saved as searched. The full search before the crop stands, whatever the crop did.
  if (p.crop === 'go' && p.runs.google && p.runs.google.state !== 'done') { const g = p.runs.google; if (g.state === 'fail' && !g.hiccup && !g.refused && !p.netDown) p.cropFail = true; else p.cropNone = true; g.state = 'done'; for (const k of ['why', 'hiccup', 'refused', 'unread', 'word']) delete g[k]; }
  if (p.netDown) PP_STATS.add('keep.netDown');
  const allNoAnswer = !!p.netDown || (job.engines.length > 1 && job.engines.every(noAns));
  if (allNoAnswer && !p.netDown) PP_STATS.add('keep.allNoAnswer');
  if (!allNoAnswer) for (const e of job.engines) { const st = p.runs[e].state; if (st === 'done') { const n = p.links.filter(l => (l.engines || []).includes(e)).length; if (n || !p.runs[e].pageOk) health[e] = n; } else if (st === 'fail' && !p.runs[e].refused && !p.runs[e].hiccup) health[e] = p.runs[e].unread ? -2 : p.runs[e].word ? -4 : -1; }
  // 2026-12-10: why each failed site failed, kept with the site's health (Health, Home, support details).
  const whys = {};
  for (const e of job.engines) if (p.runs[e].state === 'fail' && p.runs[e].why) whys[e] = String(p.runs[e].why).slice(0, 200);
  if (!job.engines.some(e => p.runs[e].state === 'done')) {                // nothing actually searched
    if (!p.healthNoted && Object.keys(health).length) { p.healthNoted = true; FC.engineResults(health, null, false, whys).catch(() => {}); }
    // 2026-12-21: a catch-up search that got nothing still counts as a try, so a photo a site
    // refuses every time doesn't stand first in line again and again.
    if (!p.oweNoted && !allNoAnswer && p.fcId && !p.theirs) { p.oweNoted = true; const tried = job.engines.filter(e => p.runs[e].state === 'fail');
      // 2026-12-22: a photo searched on one site only, which turned it down or hiccuped, was not kept
      // for later at all, so it could stay first in line and be asked again minutes later.
      if (tried.length) FC.oweFail(p.fcId, tried, tried.filter(e => p.runs[e].refused || p.runs[e].hiccup)).catch(() => {}); }
    return;
  }
  if (p.links.some(l => verdict(l) === 'pending' && !RS_LISTS.isHidden(l.site, l.url))) return;
  const links = p.links.filter(l => ['same', 'maybe'].includes(verdict(l)) && !RS_LISTS.isHidden(l.site, l.url) && !isRejected(p, l))
    .map(l => ({ ...l, verdict: verdict(l) }));
  if (p.crop === 'ask') return;                      // waiting to hear if Google is free for the close crop
  if (p.crop === 'go') p.crop = 'done';
  if (cropWanted(p, links)) { cropRun(p); return; }
  p.ingested = true;
  const done = job.engines.filter(e => p.runs[e].state === 'done');
  // Google's exact matches that could not be compared go to Copies found › Could not check.
  const cant = p.links.filter(l => l.gx && verdict(l) === 'cant' && l.pct !== null && l.cw !== 'gone' && !l.sells && !userNo(l) && !isRejected(p, l) && !RS_LISTS.isHidden(l.site, l.url) && !(typeof RS_FORUM !== 'undefined' && RS_FORUM.is(l.site, l.url)))
    .map(l => ({ ...l, cw: l.pct >= 0 ? 'small' : l.cw }));
  INGESTING.add(p);
  // Video search (2026-12-30): a still of a client's video. Its pages go to Video search › Results.
  if (p.vid) {
    PP_CLIPS.take(p, links, done).catch(e => { p.ingested = false; console.warn('PageProof: could not add the video pages', e); })
      .then(() => { if (!p.healthNoted) { p.healthNoted = true; return FC.engineResults(health, null, false, whys); } }).catch(() => {})
      .finally(() => { INGESTING.delete(p); saveJob(); autoDone(); });
    return;
  }
  // A try Google never got to answer (it rested, or the tab was closed) counts for nothing.
  const cropped = p.crop === 'done' && !p.cropNone ? { kind: p.cropOk, found: links.filter(l => l.crop).length, fail: !!p.cropFail } : null;
  FC.ingest(p, links, BY[job.kind] || 'a search', { kind: job.kind, engines: done, owe: job.engines.filter(e => p.runs[e].refused || p.runs[e].hiccup || (p.netDown && noAns(e))), oweTried: job.engines.filter(e => p.runs[e].refused || p.runs[e].hiccup), crop: cropped, ...(p.theirs ? { theirs: p.theirs } : {}) }).then(async r => { if (p.theirs) await FC.theirDone(p.theirs.id, done, r && r.fresh || 0).catch(() => {}); if (r && r.photo && typeof PP_CANT !== 'undefined') await PP_CANT.add(r.photo, cant, links).catch(() => {}); return r; }).then(r => { statPhoto(p, r && r.fresh || 0); if (!p.healthNoted) { p.healthNoted = true; return FC.engineResults(health, r.photo.id, !links.length, whys); } })
    .catch(err => { p.ingested = false; console.warn('PageProof: could not add the copies', err); })
    .then(() => alikeCheck(p))
    .finally(() => { INGESTING.delete(p); saveJob(); autoDone(); });
}
// ---------- second tries ----------
// When Keep searching's full search (Google Lens done) finds no copy at all, 1 in 10 photos gets one
// more try on Google Lens. Four kinds take turns (p.cropOk says which, FC.cropTurn chooses):
//   mid    the middle of the photo, where the person or subject is (copies cropped tight)
//   name   the whole photo with the name from its file name (Google's Visual matches take words)
//   mirror left and right swapped
//   busy   the part with the most detail, away from the middle
// Your photo is still the one every link is checked against. At most once every 180 days per photo.
const CROP_BOX = [0.2, 0.15, 0.8, 0.85];      // left, top, right, bottom (share of the photo)
function cropWanted(p, links) {
  if (!job || job.kind !== 'keep' || job.selftest || R.stop || p.crop || !p.cropOk || links.length) return false;
  const g = p.runs.google;
  return !!(g && g.state === 'done' && !R.gaveUp.google && !R.paused.google);
}
// The part with the most detail: a window of 55% by 55% whose middle is not the photo's middle.
function busyBox(b) {
  const N = 48, W = Math.round(N * 0.55), c = new OffscreenCanvas(N, N), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data, g = i => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11, e = new Float64Array(N * N);
  for (let r = 0; r < N - 1; r++) for (let q = 0; q < N - 1; q++) { const i = r * N + q; e[i] = Math.abs(g(i) - g(i + 1)) + Math.abs(g(i) - g(i + N)); }
  let best = [0, 0], most = -1;
  for (let r = 0; r <= N - W; r += 3) for (let q = 0; q <= N - W; q += 3) {
    if (Math.abs(r + W / 2 - N / 2) < N * 0.12 && Math.abs(q + W / 2 - N / 2) < N * 0.12) continue;
    let s = 0;
    for (let y = r; y < r + W; y++) for (let z = q; z < q + W; z++) s += e[y * N + z];
    if (s > most) { most = s; best = [q / N, r / N]; }
  }
  return [best[0], best[1], best[0] + 0.55, best[1] + 0.55];
}
async function cropBlobOf(blob, kind = 'mid') {
  PP_STEP('cutting a part out of your photo');
  if (kind === 'name') return blob;
  const b = await createImageBitmap(blob);
  if (kind === 'mirror') {
    const c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d');
    x.translate(b.width, 0); x.scale(-1, 1); x.drawImage(b, 0, 0); b.close && b.close();
    return c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
  }
  const [x0, y0, x1, y1] = kind === 'busy' ? busyBox(b) : CROP_BOX, sx = Math.round(b.width * x0), sy = Math.round(b.height * y0);
  const w = Math.max(1, Math.round(b.width * (x1 - x0))), h = Math.max(1, Math.round(b.height * (y1 - y0)));
  const c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(b, sx, sy, w, h, 0, 0, w, h);
  b.close && b.close();
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
}
async function cropRun(p) {
  // Speed pick 2: Google may already be searching the next photo. The close crop waits for no one:
  // it asks the Keep searching tab for Google (that counts as a Google turn) and is left out if Google is busy.
  let lane = null;
  p.crop = 'ask';                                   // asked once: a second maybeIngest meanwhile leaves it alone
  try { lane = await api.runtime.sendMessage({ type: 'fcLaneAsk', job: job.id, engine: 'google' }); } catch (e) { lane = null; }
  if (!lane || !lane.ok) { p.crop = 'skip'; PP_STATS.add('keep.crop.busy'); maybeIngest(p); return; }
  p.crop = 'go';
  try { p.cropBlob = await cropBlobOf(p.blob, p.cropOk); } catch (e) { p.crop = 'done'; laneFree(['google']); maybeIngest(p); return; }
  PP_STATS.add('keep.crop.tried'); PP_STATS.add('keep.try.' + p.cropOk + '.tried');
  Object.assign(p.runs.google, { state: 'wait', crop: true }); delete p.runs.google.why;
  saveJob(); renderSoon();
  await takeSlot();
  try { await runOne(p, 'google'); } finally { giveSlot(); laneFree(['google']); }
}
// From search to copy, and why each link was thrown out (How PageProof is doing). Counts only.
function statPhoto(p, fresh) {
  if (p.statDone) return;
  p.statDone = true;
  const S = PP_STATS, why = {};
  let same = 0, maybe = 0;
  for (const l of p.links) {
    let k = '';
    if (typeof RS_FORUM !== 'undefined' && RS_FORUM.is(l.site, l.url)) k = 'forum';
    else if (!l.rescued && RS_LISTS.isHidden(l.site, l.url)) k = 'hidden';
    else {
      const v = verdict(l);
      if (v === 'cant') k = 'cant';
      else if (v === 'no') k = verdict0(l) === 'maybe' && lowSocialMaybe(l) ? 'socialMaybe' : cardOf(l) ? 'card' : l.onPage === 'notSeen' || l.onPage === 'card' ? 'notInPost' : userNo(l) ? 'removedBefore' : (l.wall || l.logos || l.place || l.spot || l.art) ? 'logos' : 'different';
      else if (v === 'same' || v === 'maybe') {
        if (isRejected(p, l)) k = 'removedBefore';
        else { if (RS_LISTS.isAllowed(l.site, l.url)) S.add('drop.approved'); if (v === 'same') same++; else maybe++; }
      } else k = 'other';
    }
    if (k) why[k] = (why[k] || 0) + 1;
    // Per search site: what its links turned out to be, so one broken site stands out.
    const v = k || verdict(l);
    for (const e of l.engines || []) S.add('engv.' + e + '.' + v);
    if (k === 'cant' && (l.engines || []).length === 1) S.add('engv.' + l.engines[0] + '.cantOnly');
    // 2026-12-07 (search speed): kept copies only ONE site found, so the stats file shows what
    // each site adds that the others would have missed.
    if (!k && (v === 'same' || v === 'maybe') && (l.engines || []).length === 1) S.add('engv.' + l.engines[0] + '.' + v + 'Only');
    // 2026-12-07 (Ben): where in Google's Visual matches each link sat (1-10, 11-20, 21-40, 41-60),
    // and the kept copies there, also those Google's Exact list did not have.
    if (l.gvr > 0) {
      const b = l.gvr <= 10 ? '1' : l.gvr <= 20 ? '11' : l.gvr <= 40 ? '21' : '41';
      S.add('gvr.' + b + '.n');
      if (!k && (v === 'same' || v === 'maybe')) { S.add('gvr.' + b + '.' + v); if (!l.gx) S.add('gvr.' + b + '.only'); }
    }
  }
  S.add('photos'); S.add('photos.' + (job.kind || 'new'));
  S.add('links', p.links.length); if (p.links.length) S.add('photos.withLinks');
  for (const [k, n] of Object.entries(why)) S.add('drop.' + k, n);
  S.add('kept.same', same); S.add('kept.maybe', maybe);
  S.add('copies.new', fresh); if (fresh) S.add('photos.withNew');
  // 2026-12-07 (search speed): a photo's first search or a repeat, and what each found, so repeat
  // searches can be tuned from the stats file (Keep searching sets p.first).
  if (p.first !== undefined) { const w = p.first ? 'first' : 'repeat'; S.add('photos.' + w); S.add('kept.same.' + w, same); S.add('copies.new.' + w, fresh); if (fresh) S.add('photos.withNew.' + w); }
  if (p.t0 && Date.now() - p.t0 < 4 * 3600000) S.time('photo.' + (job.kind === 'fifty' || job.kind === 'new' ? 'big' : 'one'), Date.now() - p.t0);
}
// Speed-ups (pick): look-alike frames share one search. The links this photo's search threw
// out as a different photo are checked against the look-alike frames from the same shoot
// (job.alike, at most 3). A frame that matches gets the copy (FC.ingest with shared), and its
// own search moves to the front of the line. Most similar links first, at most 60 links.
async function alikeCheck(p) {
  const A = job && job.alike;
  if (!A || !A.length || p.alikeDone || p.i !== 0) { if (p) p.alikeDone = true; return; }
  const cand = p.links.filter(l => l.sv === SCORE_VERSION && baseVerdict(l) === 'no' && !userNo(l) && !cardOf(l) && (l.img || l.thumb) && (l.pct || 0) >= 0
    && !RS_LISTS.isHidden(l.site, l.url) && !(typeof RS_FORUM !== 'undefined' && RS_FORUM.is(l.site, l.url)))
    .sort((a, b) => (b.pct || 0) - (a.pct || 0)).slice(0, 60);
  const found = A.map(() => []);
  for (const l of cand) {
    if (R.stop && !BG) break;
    const pic = await fetchPicture(l.img || l.thumb);
    if (!pic) continue;
    for (let k = 0; k < A.length; k++) {
      let bmp;
      try { bmp = await createImageBitmap(pic.bmp); } catch (e) { break; }
      const m = await measure(A[k], bmp);
      try { bmp.close && bmp.close(); } catch (e) { /* handed to the checker */ }
      const v = PP_VERDICT.score(m);
      if (v === 'same' || v === 'maybe') {
        // Matched on the search site's small preview only: kept as Maybe (nobody read their page).
        const verdict = l.img ? v : 'maybe';
        found[k].push({ ...l, ...m, pic: A[k].i, verdict, from: l.img ? 'image' : 'preview', alikeOf: p.name });
        break;
      }
    }
    freePic(pic);
    await breathe();
  }
  for (let k = 0; k < A.length; k++) {
    PP_STATS.add('keep.alike.checked');
    if (found[k].length) PP_STATS.add('keep.alike.found');
    try { await FC.ingest(A[k], found[k], (BY[job.kind] || 'a search') + ' (look-alike frame)', { shared: true }); } catch (e) { console.warn('PageProof look-alike frame:', e); }
  }
  p.alikeDone = true;
}
// Keep searching runs a search in a background window: when it's finished, tell that window and close.
let autoClosing = false;
function autoDone() {
  if (!job || !(job.auto || BG) || autoClosing || R.running) return;
  if (INGESTING.size) return;                       // copies still being saved: wait (their finally calls this again)
  if (job.alike && job.alike.length && job.pics.some(p => p.ingested && !p.alikeDone)) return;
  if (!job.pics.every(p => p.ingested || picDone(p) && !job.engines.some(e => p.runs[e].state === 'done'))) return;
  if (job.pics.some(p => !p.ingested && job.engines.some(e => p.runs[e].state === 'done'))) return;
  autoClosing = true;
  // The numbers for How PageProof is doing go in before the page closes: they used to wait up to
  // 15 seconds and were lost when it closed (the team lead's 4.93.0 stats counted 2 photos for 76 searches).
  gentleTime();
  Promise.all([saveJob(true), PP_STATS.flush()]).finally(() => {
    // In the pinned tab: tell it this search is finished, so it closes the frame and starts the next.
    if (BG) { api.runtime.sendMessage({ type: 'fcBgDone', job: job.id }).catch(() => {}); return; }
    api.runtime.sendMessage({ type: 'fcAutoDone', job: job.id, found: job.pics.reduce((a, p) => a + p.links.filter(isSame).length, 0) }).catch(() => {});
    setTimeout(() => window.close(), 300);
  });
}
// Give up on tabs that never answer.
CLOCK.every(1000, () => {
  const now = Date.now();
  for (const t of [...R.tasks.values()]) if (!t.captcha && now > t.deadline) finishTask(t, 'fail', 'No answer from the page. Open the tab to look at it yourself.');
});

// ---------- what to show ----------
function sizeNote(p, l) {
  if (!l.w || !l.h) return { text: '' };
  const r1 = p.w / p.h, r2 = l.w / l.h, area = (l.w * l.h) / (p.w * p.h);
  if (Math.abs(r1 - r2) / r1 > 0.06) return { text: 'cropped', strong: true };
  if (area > 1.15) return { text: 'bigger than yours', strong: true };
  if (area < 0.85) return { text: 'smaller' };
  return { text: 'same size' };
}
const isSame = l => verdict(l) === 'same';
function linkScore(l) { return VERDICT[verdict(l)].rank * 1000 + (l.isNew ? 500 : 0) + (l.pct > 0 ? l.pct : 0); }

const isRejected = (p, l) => RS_REJECT.is(l.url, p.name);
// Keep the numbers of links you said were not a match, to tune the checker from later.
async function learnFrom(l, was) {
  try {
    const st = (await api.storage.local.get('rsLearn')).rsLearn || [];
    st.push({ pct: l.pct, inl: l.inl, tiles: l.tiles, str: l.str, mid: l.mid, was, site: l.site, at: Date.now() });
    await api.storage.local.set({ rsLearn: st.slice(-500) });
  } catch (e) { /* not important */ }
}
function visibleLinks(p, opts = {}) {
  return p.links.filter(l => {
    if (isRejected(p, l) !== (R.filter === 'rejected' && !opts.raw)) return false;
    const hidden = RS_LISTS.isHidden(l.site, l.url);
    if (hidden && !(opts.withHidden ?? R.showHidden)) return false;
    if (opts.raw) return true;
    const v = verdict(l);
    if (R.filter === 'new' && !(l.isNew && v !== 'no')) return false;
    if (R.filter === 'same' && v !== 'same' && v !== 'pending') return false;
    if (R.filter === 'maybe' && v !== 'maybe') return false;
    if (R.filter === 'cant' && v !== 'cant') return false;
    if (R.filter === 'no' && v !== 'no') return false;
    if (R.engineFilter.size && !l.engines.some(e => R.engineFilter.has(e))) return false;
    if (R.text) { const q = R.text.toLowerCase(); if (!(l.site + ' ' + l.title + ' ' + l.url).toLowerCase().includes(q)) return false; }
    return true;
  });
}
const shownCount = p => visibleLinks(p, { raw: true, withHidden: false }).length;
const sameCount = p => visibleLinks(p, { raw: true, withHidden: false }).filter(isSame).length;
const checking = p => p.links.some(l => verdict(l) === 'pending' && !RS_LISTS.isHidden(l.site, l.url));

// Is this picture ready to review? (searched, and every link found has been checked)
function checkLine(p) {
  if (!picDone(p)) return null;
  const left = p.links.filter(l => verdict(l) === 'pending' && !RS_LISTS.isHidden(l.site, l.url) && !isRejected(p, l)).length;
  return left ? h('span', { class: 'ck busy', text: '⏳ Checking matches · ' + left + ' left' })
    : h('span', { class: 'ck ready', text: '✓ All checked · ready to review' });
}
function statusLine(p) {
  const bits = job.engines.map(e => {
    const r = p.runs[e], n = ENGINES[e].short;
    if (r.state === 'done') return n + ' ' + p.links.filter(l => l.engines.includes(e) && !RS_LISTS.isHidden(l.site, l.url)).length;
    if (r.state === 'go') return n + '…';
    if (r.state === 'captcha') return n + ' check!';
    if (r.state === 'wait') return n + ' waiting';
    return n + ' ✕';
  });
  return bits.join(' · ');
}

// A link the checker threw out (Different photo / Can't check). These are NOT added to All copies
// found; "It is a copy" rescues one that really is your photo.
// A found link's picture. One the site won't hand over is remembered, so the page's refresh every
// few seconds shows the grey box straight away instead of trying again (which flashed a shadow).
const BAD_THUMBS = new Set();
function thumbOf(l, imgClass, boxClass) {
  const src = l.thumb || l.img;
  if (!src || BAD_THUMBS.has(src)) return h('div', { class: boxClass });
  return h('img', { class: imgClass, src, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: e => { BAD_THUMBS.add(src); e.target.replaceWith(h('div', { class: boxClass })); } });
}
function rowFor(p, l) {
  const v = verdict(l);
  const why = userNo(l) ? 'You: not a match' : cardOf(l) ? 'Only in a link preview' : v === 'cant' ? (l.sells ? 'Your client sells here (licensed)' : l.pct === null ? 'Not checked' : !l.thumb && !l.img ? 'No picture' : 'Picture blocked') : l.second === 'out' ? 'Different on a closer look' : 'Different photo';
  return h('div', { class: 'row' },
    thumbOf(l, 'th', 'th'),
    h('div', { class: 't' }, h('a', { href: l.url, target: '_blank', rel: 'noreferrer', text: l.title || l.url, title: l.title || l.url }),
      h('small', { text: l.site + ' · ' + l.url })),
    h('div', { class: 'mt' }, h('span', { class: 'pct ' + (v === 'cant' ? 'no' : 'lo'),
      title: v === 'cant' ? (!l.thumb && !l.img ? 'The search site showed no picture for this link, and their page could not be read (Facebook and X often hide posts from anyone not signed in). Open it to look yourself.' : 'The site would not let PageProof download its picture, so it could not be compared. Open it to look yourself.') : 'The two pictures did not line up detail for detail.',
      text: why }), h('small', {}, l.w ? l.w + ' × ' + l.h : 'size unknown')),
    h('div', { class: 'tags' },
      l.engines.map(e => h('span', { class: 'tag ' + e, text: ENGINES[e].short })),
      // 4.47: Google listed it under "Exact matches" and it was checked twice, both pictures at full size.
      l.exact ? h('span', { class: 'tag exact', text: 'Google said exact', title: l.second === 'exactNo' ? 'Google listed this under "Exact matches". PageProof checked it a second time at full size and still found a different photo.' : 'Google listed this under "Exact matches".' }) : null,
      h('span', { class: 'act' }, h('button', { text: 'Open', onclick: () => openTab(l.url) }),
        v !== 'cant' ? h('button', { text: '🔀 Compare', title: 'Lay this picture over yours on the Compare page', onclick: () => compareLink(p, l) }) : null,
        h('button', { class: 'evid', text: '＋ It is a copy', title: 'The checker got it wrong: add this link to All copies found for this photo',
          onclick: async e => {
            e.target.disabled = true;
            try {
              if (userNo(l)) await RS_REJECT.remove(l.url, p.name, 'nomatch');
              await FC.rescue(p, { ...l, verdict: 'maybe' }, BY[job.kind] || 'a search');
              l.rescued = true; saveJob(); renderResults();
            } catch (err) { e.target.disabled = false; banner([h('span', { text: 'Could not add it: ' + (err && err.message || err) })]); }
          } }))));
}

// ---- Search results helpers (Batch 9: a square per photo, time left, photo facts, What's happening)
R.facts = new Map();
function fmtDur(ms) {
  const m = Math.round(ms / 60000);
  if (m < 1) return 'under a minute';
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
}
const clock = t => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
// How long the search has taken, and (while it runs) about how long is left, from when photos started and finished.
function searchPace(done, total) {
  const starts = job.pics.map(q => q.t0).filter(Boolean), ends = job.pics.map(q => q.t1).filter(Boolean);
  if (!starts.length) return null;
  const first = Math.min(...starts);
  const per = done ? (Date.now() - first) / done : 0;
  return { first, per, left: done && done < total ? per * (total - done) : 0, took: ends.length ? Math.max(...ends) - first : 0 };
}
function sqState(q, kept) {
  if (picBusy(q)) return ['go', 'Searching'];
  if (!picDone(q)) return ['wait', 'Waiting'];
  const n = sameCount(q);
  if (n) return ['same', n + ' same' + (kept > n ? ' · ' + (kept - n) + ' maybe' : '')];
  if (kept) return ['maybe', kept + ' maybe'];
  if (q.skipped) return ['skip', 'Skipped'];
  if (job.engines.some(e => byYou(q.runs[e]))) return ['bad', 'Stopped by you'];
  if (job.engines.some(e => ['skip', 'fail'].includes(q.runs[e].state))) return ['bad', 'Skipped'];
  return ['none', 'No copies'];
}
function pickPhoto(i) {
  R.sel = i; renderResults(); scoreAll();
  const d = $('selcard'); if (d && d.scrollIntoView) d.scrollIntoView({ block: 'nearest' });
}
// The photo's facts from Your photos (client, folder, how often searched, copies). Read once per
// photo, and again when that photo finishes (its counts change).
function loadFacts(p) {
  R.facts.set(p.i, { t1: p.t1, loading: true });
  if (typeof FC === 'undefined' || !p.fcId) return;
  (async () => {
    const ph = await FC.photoForPic(p);
    const f = { t1: p.t1, client: ph.client || '', path: await FC.pathOf(ph).catch(() => ''), searches: ph.searches || 0,
      last: ph.lastSearched ? new Date(ph.lastSearched).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '', copies: ph.copies || 0, stolen: ph.stolen || 0 };
    R.facts.set(p.i, f); renderSoon();
  })().catch(() => {});
}
// What's happening: the search so far, newest first, from the times saved with each photo and site.
function feedCard(busy, done, total) {
  const ev = [[Date.parse(job.created), 'Search started', plural(total, 'photo') + ' on ' + plural(job.engines.length, 'site'), 'acc']];
  for (const q of job.pics) {
    const n = 'photo ' + (q.i + 1);
    if (q.t0) ev.push([q.t0, 'Searching ' + n, q.name, '']);
    for (const e of job.engines) {
      const r = q.runs[e];
      if (!r.at) continue;
      if (r.state === 'done') ev.push([r.at, ENGINES[e].short + ': ' + plural(q.links.filter(l => l.engines.includes(e)).length, 'link') + ' for ' + n, '', '']);
      else if (byYou(r)) ev.push([r.at, ENGINES[e].short + ' stopped by you on ' + n, '', '']);
      else if (['skip', 'fail'].includes(r.state)) ev.push([r.at, ENGINES[e].short + ' skipped ' + n, r.why || '', 'warn']);
    }
    if (q.t1) {
      const vis = visibleLinks(q, { raw: true, withHidden: false });
      const k = vis.filter(l => ['same', 'maybe'].includes(verdict(l))), ns = k.filter(isSame).length, pend = vis.filter(l => verdict(l) === 'pending').length;
      ev.push([q.t1 + 1, pend && !k.length ? 'Photo ' + (q.i + 1) + ': checking ' + plural(pend, 'picture') + ' found' : k.length ? 'Photo ' + (q.i + 1) + ': ' + (ns ? ns + ' same' + (k.length > ns ? ', ' : '') : '') + (k.length > ns ? (k.length - ns) + ' maybe' : '') : 'Photo ' + (q.i + 1) + ': nothing found',
        k.length ? 'Sent to Copies found' : pend ? '' : 'Every site searched', k.length ? 'hit' : '']);
    }
  }
  ev.sort((a, b) => b[0] - a[0]);
  const pc = searchPace(done, total);
  const foot = busy && pc && pc.left ? 'About ' + fmtDur(pc.left) + ' left · ' + fmtDur(pc.per) + ' a photo' : !busy && pc && pc.took ? 'Finished in ' + fmtDur(pc.took) : busy ? 'The time left shows once the first photo is done.' : '';
  return h('section', { class: 'card nfeed', 'aria-label': 'What\'s happening' }, h('h2', { class: 'kh2', text: 'What\'s happening' }),
    h('div', { class: 'ntl' }, ev.slice(0, 14).map(([t, a, b, c]) => h('div', { class: 'nev ' + c }, h('span', { class: 'nt1', text: clock(t) }), h('i'), kn1(a, b || null)))),
    foot ? h('p', { class: 'kfoot', text: foot }) : null);
}

function renderResults() {
  if (!job) return;
  PP_STEP('drawing the search');
  plain(true, true);
  const busy = R.running || (R.watch && !job.finished);
  for (const i of [...R.skipAsk]) if (!job.pics[i] || !canSkip(job.pics[i])) R.skipAsk.delete(i);
  for (const i of [...R.skipTick]) if (!job.pics[i] || !canSkip(job.pics[i]) || R.skipAsk.has(i)) R.skipTick.delete(i);
  const nSkip = job.pics.filter(q => q.skipped).length;
  // Skipped photos are not part of "done": 48 of 48 once the rest is searched, with "2 skipped" beside it.
  const total = job.pics.length - nSkip, done = job.pics.filter(q => picDone(q) && !q.skipped).length, nBusy = job.pics.filter(picBusy).length;
  const when = new Date(job.created);
  const whenTxt = (when.toDateString() === new Date().toDateString() ? '' : when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ') + when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const left = job.pics.filter(p => !p.skipped && job.engines.some(e => ['wait', 'skip', 'fail'].includes(p.runs[e].state))).length;
  const keptOf = q => visibleLinks(q, { raw: true, withHidden: false }).filter(l => ['same', 'maybe'].includes(verdict(l))).length;
  const outOf = q => visibleLinks(q, { raw: true, withHidden: false }).filter(l => ['no', 'cant'].includes(verdict(l))).length;
  const totalKept = job.pics.reduce((a, q) => a + keptOf(q), 0), totalOut = job.pics.reduce((a, q) => a + outOf(q), 0);
  const allIn = !R.running && job.pics.every(q => q.ingested || !job.engines.some(e => q.runs[e].state === 'done'));
  const stillChecking = job.pics.some(checking);
  // ---- the title and its buttons
  const stop = () => {
    if (R.watch) { api.runtime.sendMessage({ type: 'ppBgStop', job: job.id }).catch(() => {}); banner([h('b', { text: 'Stopping… ' }), 'The searches already running finish their page, then it stops.'], 'info'); return; }
    R.stop = true; job.stoppedAt = new Date().toISOString(); for (const t of [...R.tasks.values()]) finishTask(t, 'skip', STOPPED);
  };
  const rest = () => {
    // 4.126: a photo whose copies were already added gets its new finds added too.
    for (const p of job.pics) if (!p.skipped) for (const e of job.engines) if (['skip', 'fail'].includes(p.runs[e].state)) { p.runs[e].state = 'wait'; p.ingested = false; delete p.healthNoted; }
    // A pinned-tab search: back into the pinned tab's line, and this page watches it again.
    if (job.bg && !BG) { delete job.finished; saveJob(true).then(() => bgQueue(job.id)).then(() => watch()); return; }
    runJob();
  };
  const notYet = busy ? 'Ready when the search is done' : '';
  const head = nhead('All searches', busy ? 'Searching ' + plural(job.pics.length, 'photo') : plural(total, 'photo') + ' searched',
    h('div', { class: 'ncmd' },
      h('a', { class: 'nbtn acc', id: 'reviewBtn', href: appUrl('found'), onclick: e => goApp('found', e) }, ni('review'), 'Review new copies'),
      h('a', { class: 'nbtn', href: appUrl('found'), onclick: e => goApp('found', e) }, ni('copies'), 'Copies found'),
      h('span', { class: 'cmdsep' }),
      nbtn('pdf', 'PDF report', '', { id: 'pdfBtn', disabled: busy, title: notYet, onclick: savePdf }), nbtn('sheet', 'Spreadsheet', '', { id: 'csvBtn', disabled: busy, title: notYet, onclick: saveCsv }),
      busy || left ? h('span', { class: 'cmdsep' }) : null,
      busy ? nbtn('stop', 'Stop', 'stop', { id: 'stopBtn', title: 'Stop and keep the results so far', onclick: stop }) : left ? nbtn('again', 'Search the rest (' + left + ')', '', { id: 'restBtn', onclick: rest }) : null));
  // ---- info bars
  const bars = [];
  const held = busy && job.bg && KPAUSE.on;
  if (busy && R.netWait) bars.push(h('div', { class: 'kbar warn', id: 'netBar', role: 'alert' }, h('span', { class: 'nbi' }, ni('pause', 20)),
    h('div', {}, h('b', { text: 'The internet is down' }), h('span', { text: 'This search waits and carries on by itself when the internet is back. Nothing is lost, and the search sites are not blamed.' }))));
  if (held) bars.push(pauseBar('Keep searching is paused, and this search waits for it. It is not just waiting for the small pinned tab: it won\'t move until you press Resume. It carries on from where it stopped.'));
  if (busy && job.bg && !R.barOff && !held) bars.push(h('div', { class: 'kbar info', id: 'bgBar', role: 'status' }, h('span', { class: 'nbi' }, ni('pin', 20)),
    job.started ? h('div', {}, h('b', { text: 'This search runs in the small pinned PageProof tab' }), h('span', { text: 'You can close this page and keep working. Started ' + whenTxt + '.' }))
      : h('div', {}, h('b', { text: 'Waiting for the small pinned PageProof tab to start this search' }), h('span', { text: 'It runs one big search at a time.' })),
    h('span', { class: 'sp' }), job.started ? null : nbtn('play', 'Start it now', '', { onclick: () => api.runtime.sendMessage({ type: 'fcBgStart' }).catch(() => {}) }),
    h('button', { class: 'kx', title: 'Close', 'aria-label': 'Close', onclick: () => { R.barOff = true; renderResults(); } }, ni('x', 12))));
  if (EASE.on && (R.running || R.scoring)) bars.push(h('div', { class: 'kbar warn ease', role: 'status' }, h('span', { class: 'nbi' }, ni('info', 20)),
    h('div', {}, h('b', { text: 'PageProof slowed down' }), h('span', { text: EASE.why + ', so it does one photo check and one search tab at a time. Full speed again when the computer calms down.' }))));
  // ---- one progress card: ring, numbers, search site lights
  const pc = searchPace(done, total);
  const lights = job.engines.map(e => {
    const skipped = job.pics.some(p => !p.skipped && ['skip', 'fail'].includes(p.runs[e].state));
    if (R.gaveUp[e]) return [e, 'bad', 'Skipped'];
    if (R.paused[e] || job.pics.some(p => p.runs[e].state === 'captcha')) return [e, 'warn', 'Robot check'];
    if (job.pics.every(p => !['wait', 'go', 'captcha'].includes(p.runs[e].state))) return [e, skipped ? 'warn' : 'ok', skipped ? 'Some skipped' : 'Done'];
    return job.pics.some(p => p.runs[e].state === 'go') ? [e, 'go', 'Searching'] : [e, 'wait', 'Waiting'];
  });
  const f = total ? done / total : 0, rr = 34, cc = 2 * Math.PI * rr;
  const ringEl = h('div', { class: 'nring', role: 'img', 'aria-label': done + ' of ' + total + ' photos done' });
  ringEl.innerHTML = `<svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${rr}" fill="none" stroke="var(--sunk)" stroke-width="8"/><circle cx="42" cy="42" r="${rr}" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(cc * f).toFixed(1)} ${cc.toFixed(1)}" transform="rotate(-90 42 42)"/></svg><b>${Math.round(f * 100)}%</b>`;
  const num = (c, ic, n, label, id) => h('div', { class: 'nnum', id }, nsq(c, ic), h('span', { class: 'kn1' }, h('b', { class: 'num', text: n }), h('span', { text: label })));
  const prog = h('section', { class: 'card nprog', id: 'progCard', 'aria-label': 'How far the search is' }, ringEl,
    h('div', { class: 'kn1 nbig' }, h('b', { text: done + ' of ' + total + ' photos done' }),
      h('span', { text: (busy ? nBusy + ' searching · ' + Math.max(0, total - done - nBusy) + ' waiting' : whenTxt + (stillChecking ? ' · still checking matches…' : allIn ? ' · the copies are in Copies found' : '')) + (nSkip ? ' · ' + nSkip + ' skipped' : '') })),
    num('#C42B1C', 'copies', totalKept.toLocaleString(), 'sent to Copies found', 'numKept'),
    num('#6E6E6E', 'clear', totalOut.toLocaleString(), 'thrown out by the checker', 'numOut'),
    busy && pc && pc.left ? num('#8764B8', 'clock', fmtDur(pc.left), 'left · ' + fmtDur(pc.per) + ' a photo', 'numTime')
      : !busy && pc && pc.took && done >= total ? num('#8764B8', 'clock', fmtDur(pc.took), 'start to finish', 'numTime') : null,
    h('div', { class: 'nlights', role: 'list', 'aria-label': 'Search sites' }, lights.map(([e, c, t]) => h('div', { class: 'nlight', role: 'listitem' }, nbadge(e), kn1(ENGINES[e].short, t), h('i', { class: c })))));
  // ---- every photo in the search, as real pictures
  const used = new Set(job.pics.map(q => sqState(q, keptOf(q))[0]));
  // Skip several at once: the tick box on each square that is still waiting or searching.
  const skippable = job.pics.filter(q => canSkip(q) && !R.skipAsk.has(q.i));
  const nTick = R.skipTick.size;
  const skipBar = skippable.length > 1 ? h('span', { class: 'nfbulk', id: 'skipBulk' },
    nTick ? [h('b', { text: nTick + ' ticked' }),
      nbtn('skip', 'Skip ticked (' + nTick + ')', 'sm', { id: 'skipTicked', title: 'Leave the ticked photos out of this search', onclick: () => askSkip([...R.skipTick]) }),
      h('button', { class: 'nlink', id: 'skipClear', text: 'Clear', onclick: () => { R.skipTick.clear(); renderResults(); } })]
      : h('button', { class: 'nlink', id: 'skipAll', text: 'Tick all waiting', title: 'Tick every photo not searched yet, then press Skip ticked', onclick: () => { for (const q of skippable) if (!picBusy(q)) R.skipTick.add(q.i); renderResults(); } }),
    h('span', { class: 'cmdsep' })) : null;
  const film = h('section', { class: 'card nfilm', 'aria-label': 'Photos in this search' },
    h('div', { class: 'nfh' }, h('h2', { class: 'kh2', text: 'Photos in this search' }), h('span', { class: 'sp' }),
      skipBar,
      [['same', 'Same photo'], ['maybe', 'Maybe'], ['none', 'No copies'], ['go', 'Searching'], ['wait', 'Waiting'], ['skip', 'Skipped by you'], ['bad', 'Skipped']].filter(([k]) => !['bad', 'skip'].includes(k) || used.has(k)).map(([k, t]) => h('span', { class: 'nkey' }, h('i', { class: 's-' + k }), t))),
    h('div', { class: 'nstrip' }, job.pics.map(q => {
      const asked = R.skipAsk.has(q.i);
      const [k, t] = asked ? ['skip', 'Skipping…'] : sqState(q, keptOf(q)), cap = runList(q).some(r => r.state === 'captcha');
      const can = canSkip(q) && !asked, tk = R.skipTick.has(q.i);
      return h('div', { class: 'nfpw' + (tk ? ' tk' : ''), 'data-i': q.i },
        h('button', { class: 'nfp s-' + k + (q.i === R.sel ? ' on' : ''), 'data-i': q.i, 'aria-pressed': String(q.i === R.sel), title: (q.i + 1) + '. ' + q.name + ': ' + t + ' · ' + statusLine(q), onclick: () => pickPhoto(q.i) },
          nthumb(q.thumb), h('span', { class: 'nfn', text: q.i + 1 }), h('span', { class: 'nfs' }, h('i'), cap ? 'Robot check' : t + (picDone(q) && checking(q) ? '…' : ''))),
        can ? h('label', { class: 'nftick', title: 'Tick to skip several photos at once' }, h('input', { type: 'checkbox', checked: tk, 'aria-label': 'Tick photo ' + (q.i + 1), onchange: e => { if (e.target.checked) R.skipTick.add(q.i); else R.skipTick.delete(q.i); renderResults(); } })) : null,
        can ? h('button', { class: 'nfskip', 'data-skip': q.i, title: picBusy(q) ? 'Stop searching this photo now and go on to the next one (this search only)' : 'Leave this photo out of this search', onclick: () => askSkip([q.i]) }, ni('skip', 12), 'Skip') : null);
    })));
  // ---- the picked photo
  const p = job.pics[R.sel];
  const all = visibleLinks(p, { raw: true, withHidden: false });
  const cnt = k => all.filter(l => verdict(l) === k).length;
  const nSame = cnt('same'), nMaybe = cnt('maybe'), nPend = cnt('pending'), kept = nSame + nMaybe;
  const out = all.filter(l => ['no', 'cant'].includes(verdict(l))).sort((a, b) => linkScore(b) - linkScore(a));
  const nNo = out.filter(l => verdict(l) === 'no').length;
  const searching = !picDone(p);
  const tabBtn = e => {
    const r = p.runs[e];
    if (!r || (!r.tabId && !r.pageUrl)) return null;
    return nbtn('open', 'Open tab', 'sm', { title: 'Open the ' + ENGINES[e].short + ' search for this photo', onclick: async () => {
      try { if (r.tabId) { await api.tabs.update(r.tabId, { active: true }); return; } } catch (err) { /* closed */ }
      if (r.pageUrl) openTab(r.pageUrl);
    } });
  };
  const stoppedE = job.engines.filter(e => byYou(p.runs[e])).map(e => ENGINES[e].short);
  const problems = job.engines.map(e => p.runs[e]).filter(r => r.why && r.state !== 'done' && !byYou(r) && !skipMine(r)).map(r => r.why);
  if (stoppedE.length) problems.unshift('You stopped this search, so ' + stoppedE.join(' and ') + ' did not search this photo. ' + (job.engines.some(e => p.runs[e].state === 'done') ? 'The links the other sites found are still checked. ' : '') + 'Press "Search the rest" to search it on ' + stoppedE.join(' and ') + ' too.');
  const good = kept && !searching && !nPend;
  const state = p.skipped ? 'Skipped by you: left out of this search' + (kept || nPend ? '. What it found before is still checked.' : '')
    : searching ? 'Searching… ' + statusLine(p)
    : stoppedE.length && !kept && !nPend ? 'Not finished: stopped by you'
    : nPend ? (stoppedE.length ? 'Stopped by you. ' : '') + 'Checking ' + plural(nPend, 'picture') + ' found against yours…'
      : kept ? plural(kept, 'copy', 'copies') + ' ' + (p.ingested ? 'sent to' : 'going to') + ' Copies found'
        : 'No copies found for this photo';
  const wasOpen = $('thrown') ? $('thrown').open : false;
  let facts = R.facts.get(p.i);
  if (!facts || (facts.t1 !== p.t1 && !facts.loading)) { loadFacts(p); facts = R.facts.get(p.i); }
  const fact = (k, v) => v || v === 0 ? [h('dt', { text: k }), h('dd', { text: String(v) })] : [];
  const keptLinks = all.filter(l => ['same', 'maybe'].includes(verdict(l))).sort((a, b) => linkScore(b) - linkScore(a));
  const sel = h('section', { class: 'card nsel', id: 'selcard' },
    h('div', { class: 'nsh' }, nthumb(p.thumb, 'nbigp'), h('div', { class: 'kn1 nsm' },
      h('div', { class: 'nselt' }, h('h2', { text: (p.i + 1) + '. ' + p.name }),
        canSkip(p) && !R.skipAsk.has(p.i) ? nbtn('skip', 'Skip this photo', 'sm', { id: 'skipSel', title: searching && picBusy(p) ? 'Close its search tabs and go on to the next photo (this search only)' : 'Leave it out of this search', onclick: () => askSkip([p.i]) })
          : p.skipped && !busy ? nbtn('again', 'Search it again', 'sm', { id: 'unskipSel', title: 'Put it back, then press Search the rest', onclick: () => unskipPic(p) }) : null),
      h('span', { class: 'nok' + (good ? ' ok' : '') }, good ? ni('check') : null, state, good ? h('span', { class: 'kfaint', text: ' · ' + nSame + ' same photo, ' + nMaybe + ' maybe' }) : null),
      h('dl', { class: 'nfacts' }, ...fact('Client', facts && facts.client), ...fact('Your file', p.w.toLocaleString() + ' × ' + p.h.toLocaleString() + (p.size ? ' · ' + Math.round(p.size / 1024).toLocaleString() + ' KB' : '')),
        ...fact('Folder', facts && facts.path), ...fact('Searched before', facts && facts.searches ? plural(facts.searches, 'time') + (facts.last ? ' · last ' + facts.last : '') : null),
        ...fact('In Copies found', facts && facts.copies ? plural(facts.copies, 'copy', 'copies') + (facts.stolen ? ' · ' + facts.stolen + ' Stolen' : '') : null)))),
    problems.length ? h('p', { class: 'nproblem', text: [...new Set(problems)].join(' ') }) : null,
    // ---- one small card per search site
    h('div', { class: 'nengs' }, job.engines.map(e => {
      const mine = all.filter(l => l.engines.includes(e)), r = p.runs[e];
      const ns = mine.filter(l => verdict(l) === 'same').length, nm = mine.filter(l => verdict(l) === 'maybe').length, no = mine.filter(l => ['no', 'cant'].includes(verdict(l))).length;
      const st = byYou(r) ? 'Stopped by you' : skipMine(r) ? 'Skipped by you' : { done: '', go: 'Searching', captcha: 'Robot check', wait: 'Waiting', skip: 'Skipped', fail: 'Failed' }[r.state] || '';
      return h('div', { class: 'neng', title: ns + ' same · ' + nm + ' maybe · ' + no + ' thrown out' }, nbadge(e),
        kn1(h('span', {}, ENGINES[e].short, st ? h('span', { class: 'ktag' + (['skip', 'fail', 'captcha'].includes(r.state) && !skipMine(r) ? ' warn' : ''), text: st }) : null), r.state === 'done' ? mine.length + ' found · ' + (ns + nm) + ' kept' : mine.length ? mine.length + ' found so far' : 'Nothing yet'),
        tabBtn(e),
        h('span', { class: 'nbar' }, h('b', { style: 'flex:' + ns }), h('em', { style: 'flex:' + nm }), h('u', { style: 'flex:' + (no || (mine.length ? 0 : 1)) })));
    })),
    // ---- the copies it found
    kept ? h('div', { class: 'nfindsbox' }, h('h2', { class: 'kh2' }, 'Copies it found ', h('span', { class: 'kfaint', text: kept }),
      h('a', { href: appUrl('found'), onclick: e => goApp('found', e), text: 'Review them in Copies found ›' })),
      h('div', { class: 'nfinds' }, keptLinks.slice(0, 12).map(l => {
        const v = verdict(l);
        return h('a', { class: 'nfind', href: l.url, target: '_blank', rel: 'noreferrer', title: l.title || l.url },
          thumbOf(l, '', 'ph'), kn1(l.site, l.title || l.url),
          h('span', { class: 'ktag ' + (v === 'same' ? 'bad' : 'warn'), text: (v === 'same' ? 'Same photo' : 'Maybe') + (typeof l.pct === 'number' ? ' · ' + Math.round(l.pct) + '%' : '') }));
      })),
      keptLinks.length > 12 ? h('p', { class: 'kfaint', style: 'margin:10px 0 0', text: 'And ' + (keptLinks.length - 12) + ' more in Copies found.' }) : null) : null,
    // ---- thrown out, folded
    h('details', { class: 'nthrown', id: 'thrown', open: wasOpen },
      h('summary', { class: 'nexp' }, nsq('#6E6E6E', 'clear', 32),
        h('span', { class: 'kn1' }, h('b', {}, 'Thrown out ', h('span', { class: 'kfaint', text: out.length })), h('span', { text: (out.length ? 'Different photo ' + nNo + ' · Can\'t check ' + (out.length - nNo) + '. ' : '') + 'Not added to Copies found. Open to rescue one with "It is a copy".' })), ni('dn', 14)),
      h('div', { class: 'in' }, out.length ? h('div', { class: 'list' }, h('div', { class: 'site' }, out.map(l => rowFor(p, l)))) : h('div', { class: 'none', text: searching || nPend ? 'Nothing thrown out yet.' : 'Nothing was thrown out for this photo.' }))));
  const feed = feedCard(busy, done, total);
  // The page redraws every few seconds while a search runs: keep where the thrown-out list was
  // scrolled to, so scrolling isn't thrown back to the top.
  const oldIn = document.querySelector('#thrown .list');
  const keepIn = oldIn ? oldIn.scrollTop : 0, pageY = window.scrollY;
  $('main').replaceChildren(h('div', { class: 'nnew nres' }, head, bars, prog, total > 1 ? film : null, h('div', { class: 'nresgrid' }, sel, feed)));
  const newIn = document.querySelector('#thrown .list'); if (newIn && keepIn) newIn.scrollTop = keepIn;
  if (window.scrollY !== pageY) window.scrollTo(0, pageY);
}

// ---------- the Evidence report (one PDF for one use) ----------
// Made by evidence.js, the same report as the copy details on All copies found.
async function saveSighting(p, l) {
  const caseNo = await PP_EVIDENCE.ask();
  if (caseNo === null) return;
  banner([h('b', { text: 'Making the evidence report…' })], 'info');
  try {
    const ph = await FC.photoForPic(p);
    const st = await api.storage.local.get('lastCase');
    const r = await PP_EVIDENCE.make({ blob: p.blob, name: p.name, w: p.w, h: p.h, hash: p.hash, client: ph.client || '', path: await FC.pathOf(ph), reg: await FC.regFor(ph) },
      { ...l, match: verdict(l), by: job.kind === 'keep' ? 'Keep searching' : job.kind === 'fifty' ? 'the daily batch' : 'a search', firstSeen: l.firstSeen || job.created, use: FC.USE[FC.useOf(l)][0] },
      { caseNo, collector: (st.lastCase || {}).collector || '', owner: await FC.ownerFor(l.site) });
    download(r.blob, r.name);
    await FC.logReport({ id: r.id, file: r.name, url: l.url, site: l.site, photo: p.name, caseNo });
    banner(null);
  } catch (e) { banner([h('b', { text: 'The report could not be made: ' }), String(e && e.message || e)], 'bad'); }
}
async function compareLink(p, l) {
  let blob = null, src = '';
  for (const u of [l.img, l.thumb].filter(Boolean)) {
    try { const r = await fetch(u, { credentials: 'omit' }); if (r.ok) { blob = await r.blob(); src = u; break; } } catch (e) { /* next */ }
  }
  if (!blob) { alert('That picture could not be downloaded. Open the page and save the picture instead.'); return; }
  await PP_DB.put({ id: 'compare-rs', a: { blob: p.blob, name: p.name }, b: { blob, name: l.site + ' copy', src: src.startsWith('data:') ? l.url : src } });
  openTab(api.runtime.getURL('compare.html?from=revsearch'));
}

// Opens the page in a new tab and captures it (the evidence pack opens when it's done).
async function captureLinks(urls) {
  for (const url of urls.slice(0, 1)) { try { await api.runtime.sendMessage({ type: 'captureUrl', url }); } catch (e) { openTab(url); } }
}

// ---------- saving the results ----------
const stamp = () => new Date(job.created).toISOString().slice(0, 16).replace(/[:T]/g, '-');
function saveCsv() {
  const esc = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Picture #', 'Picture', 'Site', 'Page title', 'Link', 'Found by', 'Same photo?', '% lines up', 'Matching details', 'Copy size', 'Size note', 'New', 'Allowed site', 'First found', 'Searched']];
  for (const p of job.pics) {
    for (const l of visibleLinks(p, { raw: true, withHidden: false }).sort((a, b) => linkScore(b) - linkScore(a))) {
      rows.push([p.i + 1, p.name, l.site, l.title, l.url, l.engines.map(e => ENGINES[e].short).join(' + '), VERDICT[verdict(l)].tag,
        l.pct >= 0 && l.sv === SCORE_VERSION ? l.pct + '%' : '', l.inl ?? '', l.w ? l.w + ' x ' + l.h : '', sizeNote(p, l).text, l.isNew ? 'New' : '', RS_LISTS.isAllowed(l.site, l.url) ? 'Allowed' : '',
        l.firstSeen || RS_UTIL.today(), job.created]);
    }
  }
  download(new Blob(['﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' }), 'PageProof_reverse-search_' + stamp() + '.csv');
}

async function savePdf() {
  const W = 1240, H = 1754, M = 70;
  const pages = [];
  let c, x, y;
  const newPage = () => {
    c = h('canvas', { width: W, height: H }); x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#0f172a'; x.fillRect(0, 0, W, 64);
    x.fillStyle = '#fff'; x.font = 'bold 26px system-ui, sans-serif'; x.fillText('PageProof reverse image search', M, 42);
    x.font = '18px system-ui, sans-serif'; x.textAlign = 'right';
    x.fillText(new Date(job.created).toLocaleString() + '  ·  page ' + (pages.length + 1), W - M, 42); x.textAlign = 'left';
    pages.push(c); y = 110;
  };
  const fit = (t, maxW) => { t = String(t || ''); if (x.measureText(t).width <= maxW) return t; while (t.length > 3 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; };
  const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  newPage();
  x.fillStyle = '#334155'; x.font = '20px system-ui, sans-serif';
  x.fillText('Searched on ' + job.engines.map(e => ENGINES[e].name).join(', ') + '. ' + plural(job.pics.length, 'picture') + '. Hidden sites are left out.', M, y); y += 30;
  x.fillText('Each picture found was downloaded and lined up with the original. Different photos are left out.', M, y); y += 30;
  x.fillText('% = how much of the area the two share lines up detail for detail (a guide; check by eye).', M, y); y += 40;
  for (const p of job.pics) {
    const found = visibleLinks(p, { raw: true, withHidden: false });
    const links = found.filter(l => ['same', 'maybe', 'cant'].includes(verdict(l))).sort((a, b) => linkScore(b) - linkScore(a));
    if (y > H - 260) newPage();
    const img = await loadImg(p.thumb);
    if (img) { const s = Math.min(120 / img.width, 120 / img.height); x.drawImage(img, M, y, img.width * s, img.height * s); }
    x.fillStyle = '#0f172a'; x.font = 'bold 26px system-ui, sans-serif'; x.fillText(fit((p.i + 1) + '. ' + p.name, W - 2 * M - 140), M + 140, y + 30);
    x.font = '19px system-ui, sans-serif'; x.fillStyle = '#475569';
    x.fillText(p.w + ' × ' + p.h + ' · ' + plural(links.filter(isSame).length, 'link') + ' with the same photo · ' + links.filter(l => l.isNew && isSame(l)).length + ' new · ' + found.filter(l => verdict(l) === 'no').length + ' different photos left out', M + 140, y + 62);
    x.fillText('SHA-256 ' + p.hash.slice(0, 32) + '…', M + 140, y + 90);
    y += 140;
    if (!links.length) { x.fillText('No matches found.', M, y); y += 40; }
    for (const l of links) {
      if (y > H - 90) newPage();
      x.fillStyle = l.isNew ? '#92400e' : '#0f172a'; x.font = 'bold 19px system-ui, sans-serif';
      x.fillText(fit((l.isNew ? '[NEW] ' : '') + (RS_LISTS.isAllowed(l.site, l.url) ? '[ALLOWED] ' : '') + (l.title || l.site), W - 2 * M - 260), M, y);
      x.textAlign = 'right'; x.font = 'bold 19px system-ui, sans-serif';
      const v = verdict(l);
      x.fillStyle = v === 'same' ? '#15803d' : v === 'maybe' ? '#b45309' : '#64748b';
      x.fillText(VERDICT[v].tag + (l.pct >= 0 && l.sv === SCORE_VERSION ? ' · ' + l.pct + '%' : ''), W - M, y);
      x.textAlign = 'left'; x.font = '16px system-ui, sans-serif'; x.fillStyle = '#2563eb';
      x.fillText(fit(l.url, W - 2 * M), M, y + 24);
      x.fillStyle = '#64748b';
      const sz = sizeNote(p, l);
      x.fillText(fit(['found by ' + l.engines.map(e => ENGINES[e].short).join(' + '), l.w ? l.w + ' × ' + l.h + (sz.text ? ' (' + sz.text + ')' : '') : '', l.firstSeen ? 'first found ' + RS_UTIL.niceDate(l.firstSeen) : ''].filter(Boolean).join(' · '), W - 2 * M), M, y + 46);
      y += 74;
    }
    y += 20;
  }
  download(makePdf(await PP_REPORT.pdfPages(pages), { title: 'PageProof reverse image search', subject: plural(job.pics.length, 'picture') + ' searched ' + job.created }), 'PageProof_reverse-search_' + stamp() + '.pdf');
}

// Closes search tabs left over from an earlier copy of this results page (before a reload).
async function closeOldTabs() {
  // Only tabs marked in this browser session (tab numbers start again after a restart, so an old
  // number could now be one of your own tabs).
  const ids = new Set();
  try {
    if (api.storage.session) {
      const all = await api.storage.session.get(null);
      for (const [k, v] of Object.entries(all)) if (k.startsWith('rsTab:') && v === job.id) ids.add(+k.slice(6));
    }
  } catch (e) { /* no session storage */ }
  for (const id of ids) {
    if (R.tasks.has(id)) continue;
    untagTab(id);
    try { const t = await api.tabs.get(id); await api.tabs.remove(id); } catch (e) { /* already closed */ }
  }
}
// Watching a search that runs in the pinned tab: read it again every 2 seconds. When it has
// finished and left the pinned tab's line, this page becomes an ordinary results page.
let watchTimer = null;
function watch() {
  R.watch = true;
  clearInterval(watchTimer);
  const look = async () => {
    const fresh = await RS_DB.get('jobs', job.id).catch(() => null);
    if (!fresh) return;
    const sel = R.sel; job = fresh; R.sel = Math.min(sel, job.pics.length - 1);
    for (const p of job.pics) for (const l of p.links) l.pic = p.i;
    const capt = [];
    for (const p of job.pics) for (const e of job.engines) if (p.runs[e].state === 'captcha' && p.runs[e].tabId) capt.push([e, p.runs[e].tabId]);
    if (capt.length) {
      const [e, tabId] = capt[0];
      banner([h('span', {}, h('b', { text: ENGINES[e].short + ' wants a quick check. ' }), 'Tick the box in the ' + ENGINES[e].short + ' tab and the search carries on by itself. The other sites keep searching meanwhile.'),
        h('span', { class: 'sp' }), h('button', { text: 'Show me the tab', onclick: async () => { try { await ppShowTab(tabId); } catch (err) { /* gone */ } } })]);
    } else if (R.capt) banner(null);
    R.capt = capt.length > 0;
    if (job.finished && !(await bgQueued(job.id))) {
      clearInterval(watchTimer); R.watch = false;
      renderResults(); scoreAll(); for (const p of job.pics) maybeIngest(p);
      return;
    }
    renderSoon();
  };
  watchTimer = setInterval(look, 2000);
  look();
}
async function initResults() {
  PP_STEP('opening the search');
  job = await RS_DB.get('jobs', PARAMS.get('job'));
  if (!job) { $('main').replaceChildren(h('div', { class: 'none', text: 'This search was not found. It may have been deleted.' })); side(); return; }
  document.title = 'Reverse search results · ' + plural(job.pics.length, 'picture');

  // Lists changed on another PageProof page: show the change here straight away.
  api.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && (ch.rsHidden || ch.rsAllowed || ch.rsRejected)) RS_LISTS.load().then(() => { unpark(); renderResults(); });
  });
  try { const me = await api.tabs.getCurrent(); R.myTab = me.id; R.winId = me.windowId; } catch (e) { /* ignore */ }
  if (R.myTab && !job.auto && !job.bg) api.storage.local.set({ rsOpenJob: { id: job.id, tab: R.myTab } });
  // Never more tabs or photo checks than this computer can take.
  try { const hw = await ppHardware(); LIM = { ...hw.limits, level: hw.level }; } catch (e) { LIM = { ...LIM, ...(job.limits || {}) }; }
  POOL_SIZE = Math.max(1, LIM.checks || 1);
  try { const hw = await ppHardware(); GL = ppGentleLimits(hw.cores, LIM, hw.level); } catch (e) { /* the default above */ }
  if (!EASE.timer) EASE.timer = CLOCK.every(30000, () => easeTick().catch(() => {}));
  // You came back to the PC or stepped away: checked at once (where the browser tells us), and
  // every 15 seconds as well.
  hiccupMeter(); gpuKindProbe(); gentleTick().catch(() => {}); CLOCK.every(15000, () => gentleTick().catch(() => {})); ppOnUseChange(() => gentleTick().catch(() => {}));
  if (job.kind === 'fifty' || BG) CLOCK.every(20000, () => { if (R.running) fiftyBeat(true); });
  for (const p of job.pics) {
    try {
      const rec = await RS_MEM.get(p.hash);
      R.known[p.i] = (rec && rec.scores) || {};
      // Only links found BEFORE this search count as "seen before".
      if (rec && rec.lastSearched && rec.lastSearched < job.created) R.prev[p.i] = rec;
      else if (rec && p.prevSnapshot) R.prev[p.i] = p.prevSnapshot;
    } catch (e) { /* ignore */ }
    if (!p.prevSnapshot && R.prev[p.i]) p.prevSnapshot = { lastSearched: R.prev[p.i].lastSearched, urls: R.prev[p.i].urls };
    for (const l of p.links) { l.pic = p.i; if (((l.sv !== SCORE_VERSION || l.pct === null) && !knownScore(p, l)) || needsPage(l) || needsEmbed(l)) R.scoreQ.push(l); }   // older searches (and links an old version skipped) get checked
  }
  // Only one page runs a search: if it is already running in another PageProof tab, this one
  // just shows it.
  // A pinned-tab search still in its line: this page only watches (and never takes its lock, or
  // the pinned tab could not run it).
  if (job.bg && !BG && (!job.finished || await bgQueued(job.id))) { R.watch = true; renderResults(); watch(); return; }   // R.watch first, so the very first drawing already shows it running (and paused)
  let mine = true;
  if (navigator.locks) mine = await new Promise(res => navigator.locks.request('pageproof-job-' + job.id, { ifAvailable: true }, lock => { res(!!lock); return lock ? new Promise(() => {}) : null; }));
  // A search that was cut off (its page closed, reloaded or put to sleep by the browser) carries
  // on where it stopped: photos that were mid-search are searched again, then the rest.
  const unfinished = mine && !job.auto && job.started && !job.finished;
  // The search tabs the old page had open are closed first (they no longer report to anyone and
  // only sat there frozen), so a reload never leaves a pile of pinned tabs or searches twice.
  if (mine) await closeOldTabs();
  for (const p of job.pics) for (const e of job.engines) if (['go', 'captcha'].includes(p.runs[e].state)) {
    delete p.runs[e].tabId;
    if (unfinished) { p.runs[e].state = 'wait'; delete p.runs[e].why; }
    else { p.runs[e].state = 'fail'; p.runs[e].why = 'The results window was closed or reloaded during this search.'; }
  }
  if (!job.auto && !BG) await docsBanner(renderResults);
  if (offScreen()) renderSoon(); else renderResults();   // a search tab in the background draws when you look at it
  scoreAll();
  for (const p of job.pics) maybeIngest(p);
  if (unfinished) PP_STATS.add('strain.resumed');        // the page was reloaded or crashed mid-search
  if (mine && (!job.started || unfinished)) runJob();
  // All searches' "Search the last N" button opens this page and asks for the rest straight away.
  try { if (sessionStorage.getItem('ppRest') === job.id) { sessionStorage.removeItem('ppRest'); const b = $('restBtn'); if (b && !R.running) b.click(); } } catch (e) { /* private window */ }
  // 4.30.2: the browser only shows "Leave site?" after someone clicked in the tab, and logs an error
  // (shown on edge://extensions) when a page asks without that click. So it only asks after one.
  const clicked = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  if (!BG) window.addEventListener('beforeunload', e => { if (R.running && clicked()) { e.preventDefault(); e.returnValue = ''; } });
  if (BG) api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'ppBgStop' && msg.job === job.id && R.running) { R.stop = true; job.stoppedAt = new Date().toISOString(); for (const t of [...R.tasks.values()]) finishTask(t, 'skip', STOPPED); }
    if (msg && msg.type === 'ppBgSkip' && msg.job === job.id && Array.isArray(msg.pics)) { skipPics(msg.pics); sendResponse({ skipped: job.id }); }
    return false;
  });
  window.addEventListener('pagehide', () => { if (saveTimer) saveJob(true); });
  // Asked by the full PageProof page before it drops an old results frame (it never drops a busy one).
  window.ppBusy = () => R.running || R.scoring || R.tasks.size > 0;
}

// =====================================================================================
// View 3: all searches
// =====================================================================================
async function renderPast() {
  plain(true, true);
  const me = ++PAST.n;
  const jobs = (await RS_DB.list('jobs')).filter(j => !j.selftest).sort((a, b) => b.created.localeCompare(a.created));   // the daily check is not one of your searches
  await RS_LISTS.load();
  if (me !== PAST.n) return;
  const KIND = { new: ['New search', 'search', '#005FB8'], fifty: ['Daily batch', 'cal', '#8764B8'], keep: ['Keep searching', 'loop', '#0F7B0F'] };
  const kindOf = j => j.kind === 'keep' ? 'keep' : j.kind === 'fifty' || j.folder ? 'fifty' : 'new';
  const kico = (k, z = 36) => nsq(KIND[k][2], KIND[k][1], z);
  const tm = d => new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const isDone = p => Object.values(p.runs).every(r => !['wait', 'go', 'captcha'].includes(r.state));
  // What each search found, worked out once.
  const info = j => {
    let same = 0, maybe = 0, nNew = 0;
    for (const p of j.pics) for (const l of p.links) { if (RS_LISTS.isHidden(l.site, l.url)) continue; const v = verdict(l); if (v === 'same') { same++; if (l.isNew) nNew++; } else if (v === 'maybe') maybe++; }
    return { same, maybe, nNew, done: j.pics.filter(isDone).length, running: !!(j.bg && !j.finished) };
  };
  const I = new Map(), breathe = RS_REST('counting what each search found');
  for (const j of jobs) { I.set(j.id, info(j)); await breathe(); }
  if (me !== PAST.n) return;
  PP_STEP('drawing All searches');
  for (const id of [...PAST.sel]) if (!I.has(id)) PAST.sel.delete(id);
  const took = j => { const x = I.get(j.id), st = j.pics.map(q => q.t0).filter(Boolean), en = j.pics.map(q => q.t1).filter(Boolean); return st.length && en.length && !x.running && x.done >= j.pics.length ? fmtDur(Math.max(...en) - Math.min(...st)) : '–'; };
  const num = (n, c) => h('span', { class: 'anum ' + (n ? c : 'zero'), text: n || '–' });
  const newTag = n => n ? h('span', { class: 'anewt', text: n + ' new' }) : h('span', { class: 'anum zero', text: '–' });
  const thumbs = (pics, max = 5) => { const t = pics.filter(p => p.thumb); return h('span', { class: 'athumbs', 'aria-hidden': 'true' }, t.slice(0, max).map(p => h('img', { src: p.thumb, alt: '' })), t.length > max ? h('span', { class: 'amore', text: '+' + (t.length - max) }) : null); };
  const sitesOf = es => h('span', { class: 'asites' }, (es || []).filter(e => ENGINES[e]).map(e => { const b = nbadge(e); b.title = ENGINES[e].name; return b; }));
  const tick = (on, label, set, some) => { const i = h('input', { type: 'checkbox', checked: on, 'aria-label': label, onclick: e => e.stopPropagation(), onchange: e => { set(e.target.checked); renderPast(); } }); if (some) i.indeterminate = true; return h('label', { class: 'achkb', title: label, onclick: e => e.stopPropagation() }, i); };
  const running = jobs.filter(j => I.get(j.id).running);
  const list = jobs.filter(j => !I.get(j.id).running);
  // ---- what the command bar asks for
  const q = PAST.q.trim().toLowerCase();
  const hit = j => (PAST.kind === 'all' || kindOf(j) === PAST.kind) && (!PAST.found || I.get(j.id).same + I.get(j.id).maybe > 0)
    && (!q || j.pics.some(p => ((p.name || '') + ' ' + (p.folderKey || '') + ' ' + (p.client || '')).toLowerCase().includes(q)) || String(j.folder || '').toLowerCase().includes(q));
  const shown = list.filter(hit);
  const cnt = k => list.filter(j => k === 'all' || kindOf(j) === k).length;
  const sel = shown.filter(j => PAST.sel.has(j.id));
  const del = async () => {
    const gone = sel.slice(); if (!gone.length) return;
    for (const j of gone) { await RS_DB.del('jobs', j.id); PAST.sel.delete(j.id); }
    renderPast();
    banner([h('b', { text: plural(gone.length, 'search', 'searches') + ' deleted. ' }), 'The copies ' + (gone.length > 1 ? 'they' : 'it') + ' found are still in Copies found.', h('span', { class: 'sp' }),
      h('button', { id: 'undoDel', text: '↶ Undo', onclick: async () => { for (const j of gone) await RS_DB.put('jobs', j.id, j); banner(null); renderPast(); } })], 'info');
  };
  const find = h('input', { type: 'search', id: 'pastFind', placeholder: 'Find a photo or client', 'aria-label': 'Find a photo or client', value: PAST.q, autocomplete: 'off',
    oninput: e => { PAST.q = e.target.value; clearTimeout(PAST.typing); PAST.typing = setTimeout(renderPast, 180); } });
  const cmd = h('div', { class: 'acmd' },
    h('a', { class: 'nbtn acc', id: 'pastNew', href: appUrl('search'), onclick: e => goApp('search', e) }, ni('search'), 'New search'), h('span', { class: 'cmdsep' }),
    h('div', { class: 'aseg', role: 'group', 'aria-label': 'Which searches' }, [['all', 'All'], ['new', 'New searches'], ['fifty', 'Daily batch'], ['keep', 'Keep searching']].map(([k, t]) =>
      h('button', { class: PAST.kind === k ? 'on' : '', 'data-kind': k, 'aria-pressed': String(PAST.kind === k), onclick: () => { PAST.kind = k; renderPast(); } }, t + ' ', h('span', { text: cnt(k) })))),
    h('label', { class: 'achk' }, h('input', { type: 'checkbox', id: 'pastFound', checked: PAST.found, onchange: e => { PAST.found = e.target.checked; renderPast(); } }), 'Only searches that found copies'),
    h('span', { class: 'sp' }), h('label', { class: 'afind' }, ni('search'), find), h('span', { class: 'cmdsep' }),
    nbtn('trash', sel.length ? 'Delete (' + sel.length + ')' : 'Delete', 'ghost', { id: 'pastDel', disabled: !sel.length, title: sel.length ? 'Delete the ticked searches from this list. The copies they found stay in Copies found.' : 'Tick the searches to delete first', onclick: del }));
  // ---- the last 7 days in numbers, and as a chart
  const week = jobs.filter(j => Date.now() - Date.parse(j.created) < 7 * 864e5), wk = week.map(j => [j, I.get(j.id)]);
  const best = wk.filter(([, x]) => x.same + x.maybe).sort((a, b) => (b[1].same + b[1].maybe) - (a[1].same + a[1].maybe))[0];
  const tile = (ic, c, n, t) => h('div', { class: 'card atile' }, nsq(c, ic, 40), h('span', { class: 'kn1' }, h('b', { class: 'num', text: n }), h('span', { text: t })));
  const bestPic = best && (best[0].pics.find(p => p.thumb && p.links.length) || best[0].pics.find(p => p.thumb));
  const tiles = h('div', { class: 'atiles', id: 'pastTiles' },
    tile('search', '#005FB8', week.length.toLocaleString(), 'searches in the last 7 days'),
    tile('photo', '#8764B8', wk.reduce((a, [, x]) => a + x.done, 0).toLocaleString(), 'photos searched'),
    tile('copies', '#C42B1C', wk.reduce((a, [, x]) => a + x.same + x.maybe, 0).toLocaleString(), 'copies found · ' + wk.reduce((a, [, x]) => a + x.nNew, 0) + ' new'),
    best ? h('div', { class: 'card atile best', role: 'button', tabindex: 0, title: 'Open this search', onclick: () => goResults(best[0].id), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goResults(best[0].id); } } },
      bestPic ? h('img', { src: bestPic.thumb, alt: '' }) : nsq('#986F0B', 'star', 40),
      h('span', { class: 'kn1' }, h('span', { class: 'aover' }, ni('star', 14), 'Found the most'), h('b', { text: KIND[kindOf(best[0])][0] + ', ' + new Date(best[0].created).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + plural(best[1].same + best[1].maybe, 'copy', 'copies') })), ni('chev', 14))
      : h('div', { class: 'card atile' }, nsq('#6E6E6E', 'star', 40), h('span', { class: 'kn1' }, h('b', { text: 'No copies yet' }), h('span', { text: 'found in the last 7 days' }))));
  const days = [];
  for (let d = 6; d >= 0; d--) {
    const day = new Date(Date.now() - d * 864e5), k = day.toDateString(), js = jobs.filter(j => new Date(j.created).toDateString() === k);
    days.push([day.toLocaleDateString(undefined, { weekday: 'short' }), js.reduce((a, j) => a + I.get(j.id).done, 0), js.reduce((a, j) => a + I.get(j.id).same + I.get(j.id).maybe, 0), day.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })]);
  }
  const mx = Math.max(...days.map(d => d[1]), 1);
  const chart = h('section', { class: 'card achart', id: 'pastChart', 'aria-label': 'Last 7 days' }, h('h2', { class: 'kh2' }, 'Last 7 days ', h('span', { class: 'kfaint', text: 'photos searched · copies found' })),
    h('div', { class: 'abars' }, days.map(([l, p, c, full]) => h('div', { class: 'abar', title: full + ': ' + plural(p, 'photo') + ' searched, ' + plural(c, 'copy', 'copies') + ' found' },
      h('span', { class: 'kfaint num', text: p.toLocaleString() }), h('i', { style: 'height:' + (Math.round(p / mx * 110) + 4) + 'px' }, h('em', { style: 'height:' + (p ? Math.min(100, Math.round(c / p * 100)) : 0) + '%' })), h('b', { text: l })))));
  // ---- Running now: one card per search in the small pinned tab
  const runCards = running.map(j => {
    const x = I.get(j.id), n = j.pics.length, f = n ? x.done / n : 0, k = kindOf(j);
    const st = j.pics.map(p => p.t0).filter(Boolean), per = x.done && st.length ? (Date.now() - Math.min(...st)) / x.done : 0;
    const left = per && x.done < n ? ' · about ' + fmtDur(per * (n - x.done)) + ' left' : '';
    const stop = e => { e.stopPropagation(); api.runtime.sendMessage({ type: 'ppBgStop', job: j.id }).catch(() => {}); banner([h('b', { text: 'Stopping… ' }), 'The searches already running finish their page, then it stops.'], 'info'); };
    const firstWait = j.pics.findIndex(p => !isDone(p));
    return h('section', { class: 'card arun', 'data-job': j.id, 'aria-label': 'Running now' },
      h('div', { class: 'arunh' }, kico(k, 40), h('span', { class: 'kn1' }, h('span', { class: 'aover' }, h('i', { class: 'alive' }), KPAUSE.on ? 'Paused' : j.started ? 'Running now' : 'Waiting to start'), h('b', { text: KIND[k][0] + ' · ' + plural(n, 'photo') + ' · started ' + tm(j.created) })),
        h('span', { class: 'sp' }), sitesOf(j.engines), h('span', { class: 'arnums' }, num(x.same, 'bad'), h('small', { text: 'same' }), num(x.maybe, 'warn'), h('small', { text: 'maybe' })),
        nbtn('open', 'Open', 'acc', { onclick: () => goResults(j.id) }), nbtn('stop', 'Stop', 'stop', { title: 'Stop and keep the results so far', onclick: stop })),
      h('div', { class: 'arprog' }, h('span', { class: 'kn1' }, h('b', { text: x.done + ' of ' + n + ' photos done' }), h('span', {}, ni('pin', 14), (KPAUSE.on ? 'Paused: press Resume to carry on' : j.started ? 'In the small pinned PageProof tab' : 'Waiting for the small pinned PageProof tab') + (KPAUSE.on ? '' : left))),
        h('div', { class: 'arbar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': n, 'aria-valuenow': x.done }, h('i', { style: 'width:' + (f * 100).toFixed(1) + '%' })), h('b', { class: 'num', text: Math.round(f * 100) + '%' })),
      h('div', { class: 'arstrip' }, j.pics.slice(0, 12).map((p, i) => {
        const d = isDone(p), go = !d && (Object.values(p.runs).some(r => r.state === 'go') || i === firstWait);
        const kept = p.links.filter(l => !RS_LISTS.isHidden(l.site, l.url) && ['same', 'maybe'].includes(verdict(l))).length;
        return h('span', { class: 'arp s-' + (d ? (kept ? 'hit' : 'nil') : go ? 'go' : 'wait'), title: p.name }, nthumb(p.thumb), h('em', { text: d ? (kept ? kept + ' found' : 'None') : go ? 'Searching' : 'Waiting' }));
      }), n > 12 ? h('span', { class: 'arp more', text: '+' + (n - 12) + ' more' }) : null));
  });
  // ---- the list: named columns, a heading per day, one line per search
  const openRow = (fn, title) => ({ role: 'button', tabindex: 0, title, onclick: fn, onkeydown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(); } } });
  const restOf = j => e => { e.stopPropagation(); try { sessionStorage.setItem('ppRest', j.id); } catch (err) { /* private window */ } goResults(j.id); };
  const rowOf = j => {
    const x = I.get(j.id), k = kindOf(j), n = j.pics.length, unf = x.done < n;
    return h('div', { class: 'arow' + (PAST.sel.has(j.id) ? ' sel' : ''), 'data-job': j.id, ...openRow(() => goResults(j.id), 'Open this search') },
      tick(PAST.sel.has(j.id), 'Tick this search', on => { if (on) PAST.sel.add(j.id); else PAST.sel.delete(j.id); }),
      h('span', { class: 'awhen num', text: tm(j.created) }),
      h('span', { class: 'awhat' }, kico(k), h('span', { class: 'kn1' }, h('b', { text: KIND[k][0] }), h('span', {}, plural(n, 'photo'), unf ? ' · ' : null, unf ? h('em', { class: 'awarn', text: 'Not finished: ' + x.done + ' of ' + n + ' done' }) : null))),
      thumbs(j.pics), sitesOf(j.engines), h('span', { class: 'atook num', text: took(j) }),
      h('span', { class: 'r' }, num(x.same, 'bad')), h('span', { class: 'r' }, num(x.maybe, 'warn')), h('span', { class: 'r' }, newTag(x.nNew)),
      h('span', { class: 'aend' }, unf ? nbtn('again', 'Search the last ' + (n - x.done), 'sm arest', { title: 'Search the photos this search did not get to', onclick: restOf(j) }) : null, ni('chev', 14)));
  };
  // Keep searching's one-photo searches: 3 or more in a row fold into one line, which opens as a grid of photos.
  const small = j => j.kind === 'keep' && j.pics.length === 1;
  const foldOf = (js, key) => {
    const xs = js.map(j => I.get(j.id)), s = a => xs.reduce((t, x) => t + x[a], 0), unf = xs.filter((x, i) => x.done < js[i].pics.length).length;
    const isOpen = PAST.open.has(key), nSel = js.filter(j => PAST.sel.has(j.id)).length;
    const toggle = () => { if (isOpen) PAST.open.delete(key); else PAST.open.add(key); renderPast(); };
    const r = h('div', { class: 'arow afold' + (isOpen ? ' open' : ''), 'aria-expanded': String(isOpen), ...openRow(toggle, isOpen ? 'Fold these searches again' : 'Show each of these searches') },
      tick(nSel === js.length, 'Tick these ' + js.length + ' searches', on => { for (const j of js) { if (on) PAST.sel.add(j.id); else PAST.sel.delete(j.id); } }, nSel > 0 && nSel < js.length),
      h('span', { class: 'awhen num' }, tm(js[js.length - 1].created), h('small', { text: 'to ' + tm(js[0].created) })),
      h('span', { class: 'awhat' }, kico('keep'), h('span', { class: 'kn1' }, h('b', { text: 'Keep searching' }), h('span', {}, js.length + ' one-photo searches', unf ? ' · ' : null, unf ? h('em', { class: 'awarn', text: unf + ' did not finish' }) : null))),
      thumbs(js.flatMap(j => j.pics)), sitesOf([...new Set(js.flatMap(j => j.engines || []))]), h('span', { class: 'atook num', text: '–' }),
      h('span', { class: 'r' }, num(s('same'), 'bad')), h('span', { class: 'r' }, num(s('maybe'), 'warn')), h('span', { class: 'r' }, newTag(s('nNew'))),
      h('span', { class: 'aend' }, h('span', { class: 'afoldt', text: isOpen ? 'Hide' : 'Show all' }), ni(isOpen ? 'up' : 'dn', 14)));
    if (!isOpen) return [r];
    return [r, h('div', { class: 'agrid' }, js.map(j => {
      const x = I.get(j.id), p = j.pics[0], u = x.done < 1, t = u ? ['', 'Not finished'] : x.same ? ['bad', x.same + ' same'] : x.maybe ? ['warn', x.maybe + ' maybe'] : ['', 'No copies'];
      return h('div', { class: 'agt' + (u ? ' unf' : '') + (PAST.sel.has(j.id) ? ' sel' : ''), 'data-job': j.id, ...openRow(() => goResults(j.id), p.name + ': open this search') },
        h('span', { class: 'agi' }, nthumb(p.thumb), (j.engines || []).filter(e => ENGINES[e]).slice(0, 1).map(e => nbadge(e)),
          tick(PAST.sel.has(j.id), 'Tick this search', on => { if (on) PAST.sel.add(j.id); else PAST.sel.delete(j.id); })),
        h('span', { class: 'agl' }, h('b', { class: 'num', text: tm(j.created) }), h('span', { class: 'ktag ' + t[0], text: t[1] })));
    }))];
  };
  const dayKey = d => new Date(d).toDateString(), today = new Date().toDateString(), yest = new Date(Date.now() - 864e5).toDateString();
  const dayName = k => k === today ? 'Today' : k === yest ? 'Yesterday' : new Date(k).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const body = [];
  for (let k = 0; k < shown.length;) {
    const d = dayKey(shown[k].created);
    let end = k; while (end < shown.length && dayKey(shown[end].created) === d) end++;
    const dj = shown.slice(k, end), found = dj.reduce((a, j) => a + I.get(j.id).same + I.get(j.id).maybe, 0);
    body.push(h('div', { class: 'aday' }, h('b', { text: dayName(d) }), h('span', { text: plural(dj.length, 'search', 'searches') + ' · ' + plural(found, 'copy', 'copies') + ' found' })));
    for (let a = 0; a < dj.length;) {
      if (small(dj[a])) { let m = a; while (m < dj.length && small(dj[m])) m++; if (m - a >= 3) { body.push(...foldOf(dj.slice(a, m), dj[a].id)); a = m; continue; } }
      body.push(rowOf(dj[a])); a++;
    }
    k = end;
  }
  const allSel = shown.length > 0 && sel.length === shown.length;
  const cols = h('div', { class: 'arow ahead' }, tick(allSel, 'Tick every search shown', on => { for (const j of shown) { if (on) PAST.sel.add(j.id); else PAST.sel.delete(j.id); } }, sel.length > 0 && !allSel),
    h('span', { text: 'When' }), h('span', { text: 'Search' }), h('span', { text: 'Photos' }), h('span', { text: 'Sites' }), h('span', { text: 'Took' }),
    h('span', { class: 'r', text: 'Same photo' }), h('span', { class: 'r', text: 'Maybe' }), h('span', { class: 'r', text: 'New' }), h('span'));
  const listCard = h('section', { class: 'card alist', id: 'pastList', 'aria-label': 'Searches' }, cols,
    body.length ? body : h('div', { class: 'anone' }, h('b', { text: 'No searches match' }), h('span', { text: 'Try another word, or show every kind of search.' }),
      nbtn('clear', 'Show all searches', '', { id: 'pastClear', onclick: () => { PAST.q = ''; PAST.kind = 'all'; PAST.found = false; renderPast(); } })));
  const foot = h('p', { class: 'afoot' }, ni('info'), 'Big searches are kept for 90 days, Keep searching\'s one-photo searches for 2 days. Every copy they found is also in Copies found.');
  const empty = h('section', { class: 'card aempty' }, h('span', { class: 'nbigic' }, ni('search', 56)), h('h3', { text: 'No searches yet' }),
    h('p', { class: 'kmuted', text: 'Search a few photos on Google Lens, Yandex and Bing. Keep searching and the daily batch also show their searches here.' }),
    h('a', { class: 'nbtn acc big', id: 'pastStart', href: appUrl('search'), onclick: e => goApp('search', e) }, ni('search'), 'Start a new search'));
  // The page redraws now and then (a running search, typing in Find): keep the cursor and the scroll.
  const hadFocus = document.activeElement && document.activeElement.id === 'pastFind', caret = hadFocus ? document.activeElement.selectionStart : 0, pageY = window.scrollY;
  $('main').replaceChildren(h('div', { class: 'nnew anew2' }, nhead('Copies found', 'All searches'),
    ...(jobs.length ? [cmd, running.length ? pauseBar('Keep searching is paused, so ' + (running.length === 1 ? 'the big search below waits' : 'the big searches below wait') + ' too. ' + (running.length === 1 ? 'It won\'t' : 'They won\'t') + ' move until you press Resume.') : null, h('div', { class: 'atop' }, tiles, chart), ...runCards, list.length ? listCard : null, foot] : [empty])));
  if (hadFocus && $('pastFind')) { $('pastFind').focus(); try { $('pastFind').setSelectionRange(caret, caret); } catch (e) { /* not a text box */ } }
  if (window.scrollY !== pageY) window.scrollTo(0, pageY);
  // A search running in the pinned tab: the list shows how far it is, so it is read again now and then.
  clearTimeout(pastTimer);
  if (running.length) pastTimer = setTimeout(renderPast, 15000);
}
const PAST = { open: new Set(), sel: new Set(), kind: 'all', found: false, q: '', n: 0, typing: null };
let pastTimer = null;

// =====================================================================================
// Start
// =====================================================================================
$('filePick').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; addToDraft(f); });

FC.freezeWatch(() => 'a search tab', true);
PP_STEP('the search page waiting for its lists');
(async () => {
  await RS_LISTS.load();
  PP_STEP('the search page: lists read');
  await kpauseLoad();
  // Paused or resumed on another page (Keep searching, the pop-up): this page follows at once.
  api.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local' || !ch.fcPause || KPAUSE.on === !!ch.fcPause.newValue) return;
    KPAUSE.on = !!ch.fcPause.newValue;
    if (VIEW === 'results') { if (job) renderResults(); } else if (VIEW === 'past') renderPast(); else renderSetup();
  });
  if (VIEW === 'results') return initResults();
  // Old addresses (bookmarks, the old menu) go to their new pages.
  if (VIEW === 'folder') { location.replace(appUrl('keep')); return; }
  if (VIEW === 'lists') { location.replace(appUrl('hidden')); return; }
  if (VIEW === 'past') { document.title = 'PageProof: all searches'; return renderPast(); }
  setupDropAndPaste(addToDraft);
  renderSetup();
  docsBanner();
})();
