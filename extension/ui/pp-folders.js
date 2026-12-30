// Clients › Client folders (#folders). Ben's picks from the folder picker sheet (2026-12-01):
// 1 its own page (Change folder comes here, no 4-step setup), 2 one connection line on top,
// 4 folders on the left and the open folder in the middle, 6 "What gets searched" in plain words,
// 7 open a client to see what's inside (switches, year chips), 8 Your clients on the right with
// the folder check, 9 "Can't find this folder" with Find it, 11 find a client in every folder,
// 12 nothing changes until Save changes (with Undo changes), 13 a drawing of the 3 clicks in the
// Windows folder window (4.124: and in the Mac one, fdGuideMac).
//
// Google Drive rules kept here: only folder NAMES are listed (never a peek inside every folder,
// which made Drive crawl in 4.0.8), every Drive question has a time limit (FC.subfolders / dirAt),
// and nothing is ever written to Drive.

const FD = { tick: 0, live: new Set() };
const fdS = () => state.fd || (state.fd = { cur: null, client: '', q: '', open: new Set(), pick: null, unpick: null, force: null, star: null, saved: null, guide: false, edPath: false, busy: '', listedAt: 0 });
const fdReg = n => /^registered/i.test(n);
const fdYear = n => FC.YEAR_ONLY.test(n);
const fdEvidence = n => /^\s*(case\s*)?evidence\b/i.test(n);
const fdParent = r => { const i = r.lastIndexOf('/'); return i < 0 ? '' : r.slice(0, i); };
const fdName = r => r.split('/').pop();
const fdUnder = (r, p) => r.startsWith(p + '/');
const fdKids = r => { const k = state.csTree.get(r); return Array.isArray(k) ? k : null; };
const fdInfo = r => state.csInfo.get(r) || {};
const fdSet = a => new Set(a || []);
const fdSame = (a, b) => a.size === b.size && [...a].every(x => b.has(x));

// Names only (no client_info look for every folder), shared with setup's remembered list.
async function fdLoad(rel) {
  if (state.csTree.has(rel)) return;
  state.csTree.set(rel, 'loading');
  const cache = await csCacheGet();
  const had = cache[rel];
  if (had && Array.isArray(had.kids)) {
    state.csTree.set(rel, had.kids.map(name => ({ name, rel: (rel ? rel + '/' : '') + name })));
    for (const [name, info] of Object.entries(had.info || {})) { const r = (rel ? rel + '/' : '') + name; if (!state.csInfo.has(r)) state.csInfo.set(r, info); }
    fdDraw();
  }
  let kids;
  try { kids = await FC.subfolders(rel); } catch (e) {
    if (!had) state.csTree.set(rel, { error: String((e && e.message) || e), gone: !!(e && e.name === 'NotFoundError') });
    fdDraw(); return;
  }
  // Drive gives an empty list while it is off or starting: the remembered names stay.
  if (!kids.length && had && had.kids && had.kids.length && (await FC.driveState(true).catch(() => 'offline')) !== 'granted') { fdDraw(); return; }
  state.csTree.set(rel, kids); FD.live.add(rel);
  const entry = { kids: kids.map(k => k.name), info: {} };
  for (const k of kids) { const old = had && had.info && had.info[k.name]; if (old) entry.info[k.name] = old; }
  cache[rel] = entry; csCacheSave();
  fdS().listedAt = Date.now();
  fdDraw();
}
let fdDrawT = null;
function fdDraw() { if (state.shown !== 'folders' || fdDrawT) return; fdDrawT = setTimeout(() => { fdDrawT = null; if (state.shown === 'folders') render(true); }, 250); }

// What was saved, and the working copy you change on this page.
async function fdStart() {
  const s = fdS();
  if (s.saved) {
    // A ★ given, or a client removed or put back, somewhere else (Clients and photos) shows here too.
    if (s.busy) return;
    const now = { pick: fdSet(await FC.picked()), unpick: fdSet(await FC.unpicked()), force: fdSet(await FC.forced()), star: await FC.starPicks() };
    if (s.busy) return;
    if (!fdDirty()) { s.saved = now; for (const k of Object.keys(now)) s[k] = new Set(now[k]); }
    // While you are changing things here they stay; only a folder unticked somewhere else goes.
    else for (const p of [...s.saved.pick]) if (!now.pick.has(p)) { s.saved.pick.delete(p); s.pick.delete(p); }
    return;
  }
  const saved = { pick: fdSet(await FC.picked()), unpick: fdSet(await FC.unpicked()), force: fdSet(await FC.forced()), star: await FC.starPicks() };
  s.saved = saved;
  s.pick = new Set(saved.pick); s.unpick = new Set(saved.unpick); s.force = new Set(saved.force); s.star = new Set(saved.star);
  // Start in the folder that holds the first ticked client, with the tree opened down to it.
  const first = [...saved.pick].sort()[0];
  if (s.cur === null) s.cur = first ? fdClientOf(first).split('/').slice(0, -1).join('/') : '';
  const parts = s.cur ? s.cur.split('/') : [];
  for (let k = 1; k <= parts.length; k++) s.open.add(parts.slice(0, k).join('/'));
  fdCheckStart();
}
const fdDirty = () => { const s = fdS(); return !!s.saved && !(fdSame(s.pick, s.saved.pick) && fdSame(s.unpick, s.saved.unpick) && fdSame(s.force, s.saved.force) && fdSame(s.star, s.saved.star)); };

// A ticked year folder belongs to the client folder above it (and above Registered images).
function fdClientOf(rel) {
  const ps = rel.split('/');
  if (ps.length > 1 && fdYear(ps[ps.length - 1])) { const up = ps.slice(0, -1); if (up.length > 1 && fdReg(up[up.length - 1])) up.pop(); return up.join('/'); }
  if (ps.length > 1 && fdReg(ps[ps.length - 1])) return ps.slice(0, -1).join('/');
  return rel;
}
// The clients you have ticked: one item per client folder (its ticked years joined together).
function fdClients(pickSet) {
  const m = new Map();
  for (const p of [...pickSet].sort()) {
    const c = fdClientOf(p);
    if (!m.has(c)) m.set(c, { rel: c, picks: [] });
    m.get(c).picks.push(p);
  }
  return [...m.values()];
}
const fdClientName = rel => fdName(rel) || 'Client';
const fdState = rel => {
  const s = fdS();
  if (s.pick.has(rel)) return 'on';
  const above = [...s.pick].find(p => fdUnder(rel, p));
  if (above) return [...s.unpick].some(u => rel === u || fdUnder(rel, u)) ? 'left' : 'in';
  if ([...s.pick].some(p => fdUnder(p, rel))) return 'mix';
  return 'off';
};
// Plain words for what will be searched in this folder.
function fdWhat(rel) {
  const s = fdS(), st = fdState(rel), info = fdInfo(rel);
  if (info.ignore && st !== 'on') return st === 'in' && s.force.has(rel) ? 'Searched anyway (you switched it on)' : 'Skipped: it has client_info_ignore.txt';
  if (st === 'left') return 'Left out (you switched it off)';
  if (st === 'in') { const c = [...s.pick].find(p => fdUnder(rel, p)); return 'Searched as part of ' + fdClientName(fdClientOf(c)); }
  if (st === 'mix') {
    const inside = [...s.pick].filter(p => fdUnder(p, rel));
    const cl = fdClients(new Set(inside));
    if (cl.length === 1 && cl[0].rel === rel) { const ys = inside.map(fdName); return 'Only ' + (ys.length > 1 ? ys.slice(0, -1).join(', ') + ' and ' + ys[ys.length - 1] : ys[0]); }
    return plural(cl.length, 'client', 'clients') + ' ticked inside';
  }
  if (st === 'off') return FC.SET_ASIDE.test(fdName(rel)) ? 'Not ticked. Its name says not to use it.' : 'Not ticked';
  // Ticked
  const ck = fdCheckFor(rel), kids = fdKids(rel), reg = kids && kids.find(k => fdReg(k.name));
  const out = [...s.unpick].filter(u => fdUnder(u, rel)).length;
  let w = reg || (ck && !ck.noReg && ck.years && ck.years.length) ? 'Registered images' : kids ? 'Everything in the folder' : 'The client\'s photos';
  if (fdYear(fdName(rel)) || fdReg(fdName(rel))) w = 'This folder';
  if (ck && ck.years && ck.years.length) w += ' ' + Math.min(...ck.years) + (ck.years.length > 1 ? '–' + Math.max(...ck.years) : '');
  const hand = fdByHand(rel).filter(f => !fdTops(rel).some(t => fdUnder(f, t)));
  if (hand.length) w += ' + ' + (hand.length === 1 ? fdName(hand[0]) : plural(hand.length, 'more folder', 'more folders'));
  if (out) w += ' · ' + plural(out, 'folder', 'folders') + ' left out';
  if (!s.saved.pick.has(rel)) w += ' · just ticked';
  return w;
}

// ---------------------------------------------------------------- the folder check (from setup)
// Each saved client folder is looked at quickly (names, newest 3 years, 15 s at most a client),
// remembered for a day, and shown on its line in Your clients.
const FD_CK = 'fcFolderChecks';
function fdCheckFor(rel) { const c = (FD.checks || {})[rel]; return c && c.r; }
async function fdCheckStart(force) {
  if (FD.checking) return;
  FD.checking = true;
  try {
    if (!FD.checks) FD.checks = ((await ppApi.storage.local.get(FD_CK))[FD_CK]) || {};
    let list = [];
    FD.off = false;
    try { list = await FC.clientFolders(); } catch (e) { list = []; FD.off = true; }
    FD.missing = new Set(((await FC.missingPicks()) || []).map(m => m.rel));
    const todo = list.filter(cf => !cf.extra && (force || !FD.checks[cf.folder] || Date.now() - FD.checks[cf.folder].at > 864e5));
    let i = 0;
    const worker = async () => { while (i < todo.length) { const cf = todo[i++]; const r = await csCheckOne(cf); r.noReg = !!cf.noReg; FD.checks[cf.folder] = { at: Date.now(), r }; fdDraw(); } };
    await Promise.all(Array.from({ length: Math.min(3, todo.length) }, worker));
    await ppApi.storage.local.set({ [FD_CK]: FD.checks }).catch(() => {});
  } finally { FD.checking = false; fdDraw(); }
}

// ---------------------------------------------------------------- find a client in every folder
// Lists folder names a few levels down (not inside ticked clients, years or set-aside folders),
// three at a time, at most 150 folders, so a big Drive is never crawled.
async function fdSearchLoad() {
  if (FD.searching) return;
  FD.searching = true;
  const queue = [['', 0]], seen = new Set();
  let listed = 0;
  const s = fdS();
  try {
    while (queue.length && listed < 150 && s.q) {
      const batch = queue.splice(0, 3);
      await Promise.all(batch.map(async ([rel, d]) => {
        if (seen.has(rel)) return; seen.add(rel);
        if (!fdKids(rel)) { await fdLoad(rel); listed++; }
        const kids = fdKids(rel) || [];
        if (d >= 3) return;
        for (const k of kids) if (!s.pick.has(k.rel) && !fdYear(k.name) && !fdReg(k.name) && !FC.SET_ASIDE.test(k.name) && !/^q[1-4]\b/i.test(k.name)) queue.push([k.rel, d + 1]);
      }));
    }
  } finally { FD.searching = false; fdDraw(); }
}
function fdFind(q) {
  const t = q.trim().toLowerCase(), out = [];
  if (!t) return out;
  for (const [rel, kids] of state.csTree) {
    if (!Array.isArray(kids)) continue;
    for (const k of kids) { const id = (fdInfo(k.rel).id || '').toLowerCase(); if (k.name.toLowerCase().includes(t) || (id && id.includes(t))) out.push(k); }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel)).slice(0, 200);
}
const fdMark = (name, q) => { const i = q ? name.toLowerCase().indexOf(q.trim().toLowerCase()) : -1; return i < 0 ? esc(name) : esc(name.slice(0, i)) + '<span class="fdmark">' + esc(name.slice(i, i + q.trim().length)) + '</span>' + esc(name.slice(i + q.trim().length)); };

// ---------------------------------------------------------------- every folder of one client
// 2026-12-29 (Ben: "let us see all folders for every client and we can still force select things"):
// a client's own view lists every folder inside it, each with a switch, at any depth. The folder's
// own switch wins, then the nearest folder above it.
const fdPicksOf = rel => [...fdS().pick].filter(p => fdClientOf(p) === rel);
// The folders read for this client without any switch: Registered images, the ticked years, or the whole folder.
function fdTops(rel) {
  if (!fdS().pick.has(rel)) return fdPicksOf(rel);
  const reg = (fdKids(rel) || []).find(k => fdReg(k.name));
  return [reg ? reg.rel : rel];
}
function fdSkipWhy(rel, client, tops) {
  const D = FDC.data[client], d = D && D.c && D.c.dirs && D.c.dirs[rel];
  if (fdInfo(rel).ignore || (d && d.s === 'ignore')) return 'it has client_info_ignore.txt';
  if (FC.SET_ASIDE.test(fdName(rel))) return 'its name says not to use it';
  if (tops[0] === client && fdParent(rel) === client && fdEvidence(fdName(rel))) return 'evidence, not client photos';
  return '';
}
// { on, why, at }: is this folder searched, and which folder decides it.
function fdOn(rel, client, tops = fdTops(client)) {
  const s = fdS();
  for (let r = rel; r === client || fdUnder(r, client); r = fdParent(r)) {
    if (r !== client && s.force.has(r)) return { on: true, why: 'hand', at: r };
    if (r !== client && s.unpick.has(r)) return { on: false, why: 'left', at: r };
    if (tops.includes(r)) return { on: true, why: 'top', at: r };
    const auto = r !== client && fdSkipWhy(r, client, tops);
    if (auto) return { on: false, why: 'auto', at: r, text: auto };
    if (r === client) break;
  }
  return { on: false, why: 'none', at: '' };
}
// Folders switched on by hand that the normal read leaves alone, for the lines that say what is searched.
const fdByHand = client => [...fdS().force].filter(f => fdUnder(f, client));
function fdFolderRows(client) {
  const s = fdS(), tops = fdTops(client), any = tops.length > 0, rows = [];
  if (!s.sub || s.sub.client !== client) {
    // Opened down to every folder that was switched by hand, so it is never out of sight.
    s.sub = { client, open: new Set() };
    for (const r of [...s.force, ...s.unpick, ...tops]) for (let p = fdParent(r); fdUnder(p, client); p = fdParent(p)) s.sub.open.add(p);
  }
  const walk = (rel, d) => {
    const kids = state.csTree.get(rel);
    if (kids === undefined || kids === 'loading') { if (kids === undefined) fdLoad(rel); rows.push(`<div class="r" style="--d:${d}"><span></span><span class="why">Opening…</span><span></span><span></span></div>`); return; }
    if (kids.error) { rows.push(`<div class="r" style="--d:${d}"><span></span><span class="fdbad">Could not be opened.</span><span></span><button class="fdbtn sm" data-act="fdreload" data-v="${esc(rel)}">Try again</button></div>`); return; }
    if (!kids.length) { rows.push(`<div class="r" style="--d:${d}"><span></span><span class="why">${rel === client ? 'No folders inside: the photos in it are searched.' : 'No folders inside.'}</span><span></span><span></span></div>`); return; }
    for (const k of kids) {
      const o = fdOn(k.rel, client, tops), op = s.sub.open.has(k.rel), self = o.at === k.rel, ev = fdEvidence(k.name);
      const why = !any ? 'Tick the client first.'
        : o.why === 'hand' ? (self ? 'Searched: you switched it on.' : 'Searched with ' + fdName(o.at) + '.')
        : o.why === 'left' ? (self ? 'Left out: you switched it off.' : 'Left out with ' + fdName(o.at) + '.')
        : o.why === 'auto' ? (self ? o.text + '.' : 'Skipped with ' + fdName(o.at) + '.')
        : o.on ? (self && fdReg(k.name) ? 'The client\'s photos. Everything inside is searched.' : fdYear(k.name) ? 'A year of photos.' : 'Searched with the rest of the client.')
        : ev ? 'Not searched: evidence, not client photos.' : 'Not searched. Switch it on to search it too.';
      const only = o.on && self && o.why === 'top' && !s.pick.has(client) && fdPicksOf(client).length < 2;
      rows.push(`<div class="r${o.on ? '' : ' off'}" style="--d:${d}" data-sub="${esc(k.rel)}"><button class="chev" data-act="fdsub" data-v="${esc(k.rel)}" aria-expanded="${op}" aria-label="${op ? 'Close' : 'Open'} ${esc(k.name)}">${op ? '▾' : '▸'}</button><span class="nm" title="${esc(k.name)}">${CLI.folder}<span>${esc(k.name)}</span></span><span class="why">${o.why === 'auto' && self ? '<span class="fdskip">Skipped</span> ' : ''}${esc(why)}</span><button class="fdsw${o.on ? ' on' : ''}" data-act="fdflip" data-v="${esc(k.rel)}" role="switch" aria-checked="${o.on}" aria-label="Search ${esc(k.name)}"${!any || only ? ` disabled title="${any ? 'This is the only folder ticked for this client. Use Untick to stop searching the client.' : 'Tick the client first'}"` : ''}><i></i>${o.on ? (o.why === 'hand' && self ? 'Searched anyway' : 'Searched') : o.why === 'left' ? 'Left out' : 'Search anyway'}</button></div>`);
      if (op) walk(k.rel, d + 1);
    }
  };
  walk(client, 0);
  return `<div class="fdsub" id="fdSub">${rows.join('')}</div>`;
}

// ---------------------------------------------------------------- drawing
const fdStarSvg = on => on ? CLI.starf : CLI.star;
async function fdStrip(d, st, root) {
  const s = fdS();
  const path = esc(d.label || (root ? root.name : ''));
  const edit = s.edPath ? `<span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><input id="fdLabel" value="${esc(d.label || '')}" placeholder="${esc(PP_OS.mac ? PP_OS.driveTop : 'H:\\Shared drives')}" aria-label="Where the top folder is, as ${PP_OS.files} shows it"><button class="fdbtn sm pri" data-act="fdpathsave">Save</button><span>Your browser can't see the full path, so it's typed once. It goes in the evidence report next to the photo.</span></span>` : '';
  const change = `<button class="fdbtn" data-act="fdguide">${CLI.folder} ${root ? 'Change top folder' : 'Choose the top folder'}</button>`;
  if (!root || st === 'none') return `<div class="fdstrip warn" id="fdStrip">${kSq(KC.amber, CLI.folder, 40)}<span class="t"><b>No top folder chosen</b><span>Choose the folder that holds your clients' folders, for example ${PP_OS.mac ? 'Google Drive › Shared drives' : 'H: › Shared drives'}.</span></span><button class="fdbtn pri" data-act="fdguide">${CLI.folder} Choose the top folder</button></div>`;
  if (st === 'prompt') return `<div class="fdstrip warn" id="fdStrip">${kSq(KC.amber, CLI.folder, 40)}<span class="t"><b>Google Drive needs one click</b><span>The browser asks again for its OK to read ${esc(root.name)}. Press Allow, then pick <b>Allow on every visit</b> in the box at the top of the window, so it doesn't ask again.</span></span><button class="fdbtn pri" data-act="fdallow">Allow</button>${change}</div>`;
  if (st === 'offline') return `<div class="fdstrip bad" id="fdStrip">${kSq(KC.red, CLI.folder, 40)}<span class="t"><b>Google Drive is not answering</b><span>Is Google Drive for desktop running? The remembered folder list is shown below.</span></span><button class="fdbtn pri" data-act="fdretry">Try again</button>${change}</div>`;
  const kept = (await ppApi.storage.local.get('fcAllowKept')).fcAllowKept;
  const when = s.listedAt ? 'the folder list was read ' + clAgo(new Date(s.listedAt).toISOString()) : 'showing the remembered folder list';
  return `<div class="fdstrip" id="fdStrip">${kSq(KC.green, CLI.folder, 40)}<span class="t"><b>Connected to ${path}</b><span>Google Drive for desktop${kept ? ' · the browser remembers its OK' : ''} · ${when} · <button class="fdbtn ghost sm" style="height:auto;padding:0;color:var(--link)" data-act="fdpath">${s.edPath ? 'Close' : 'Change how the path is written'}</button></span>${edit}</span>${change}</div>`;
}
function fdTree(root) {
  const s = fdS(), rows = [];
  const count = rel => fdClients(new Set([...s.pick].filter(p => p === rel || fdUnder(p, rel)))).length;
  const walk = (rel, d) => {
    const kids = state.csTree.get(rel);
    if (kids === 'loading' || kids === undefined) { rows.push(`<div class="msg" style="--d:${d}">Opening…</div>`); return; }
    if (kids.error) { rows.push(`<div class="msg" style="--d:${d};color:var(--bad)">Could not be opened. <button class="fdbtn ghost sm" data-act="fdreload" data-v="${esc(rel)}">Try again</button></div>`); return; }
    for (const k of kids) {
      const isClient = s.pick.has(k.rel) || [...s.pick].some(p => fdUnder(p, k.rel) && fdClientOf(p) === k.rel);
      const op = s.open.has(k.rel) && !isClient, n = count(k.rel), sel = (s.client || s.cur) === k.rel;
      rows.push(`<div class="n${sel ? ' sel' : ''}" style="--d:${d}"><button class="chev${isClient ? ' none' : ''}" data-act="fdtree" data-v="${esc(k.rel)}" aria-label="${op ? 'Close' : 'Open'} ${esc(k.name)}" aria-expanded="${op}">${op ? '▾' : '▸'}</button><button class="go" data-act="fdgo" data-v="${esc(k.rel)}" title="${esc(k.name)}">${CLI.folder}<span class="nm">${esc(k.name)}</span>${n ? `<span class="cnt" title="${plural(n, 'client', 'clients')} ticked inside">${n}</span>` : ''}${FC.SET_ASIDE.test(k.name) ? '<span class="fdskip">Skipped</span>' : ''}</button></div>`);
      if (op) walk(k.rel, d + 1);
    }
  };
  walk('', 0);
  return `<section class="fdpane" id="fdTree"><h3>${CLI.folder} Folders<span class="sp"></span><span class="fdn">${esc(root ? root.name : '')}</span></h3><div class="fdtree">${rows.join('')}</div></section>`;
}
function fdCrumb(rel, extra = '') {
  const parts = rel ? rel.split('/') : [], root = FD.rootName || 'Top folder';
  const bits = [`<button data-act="fdgo" data-v="">${esc(root)}</button>`].concat(parts.map((p, i) => i === parts.length - 1 ? `<b>${esc(p)}</b>` : `<button data-act="fdgo" data-v="${esc(parts.slice(0, i + 1).join('/'))}">${esc(p)}</button>`));
  if (!parts.length) bits[0] = `<b>${esc(root)}</b>`;
  return `<div class="fdcrumb">${bits.join(' › ')}<span class="sp"></span>${extra}</div>`;
}
function fdRow(k, q) {
  const s = fdS(), st = fdState(k.rel), info = fdInfo(k.rel), on = st === 'on', set = FC.SET_ASIDE.test(k.name);
  const checked = st === 'on' || st === 'in';
  const what = fdWhat(k.rel);
  return `<div class="r${on ? ' on' : ''}${st === 'left' || (info.ignore && !on) ? ' dim' : ''}" data-rel="${esc(k.rel)}">
    <input type="checkbox" data-act="fdpk" data-v="${esc(k.rel)}" ${checked ? 'checked' : ''} aria-label="Tick ${esc(k.name)}"${st === 'mix' ? ' data-mix="1"' : ''}>
    <button class="nm" data-act="fdgo" data-v="${esc(k.rel)}" title="Open ${esc(k.name)}">${clAv(k.name, 28)}<b>${fdMark(k.name, q)}</b>${info.id ? `<span class="fdid" title="client_info.txt names this client">ID: ${esc(info.id)}</span>` : ''}${set ? '<span class="fdskip">Set aside</span>' : ''}</button>
    <span class="what${st === 'off' ? ' faint' : ''}" title="${esc(what)}">${esc(what)}</span>
    ${on ? `<button class="fdstar${s.star.has(k.rel) ? ' on' : ''}" data-act="fdstar" data-v="${esc(k.rel)}" aria-pressed="${s.star.has(k.rel)}" title="Priority client: searched right after High priority photos" aria-label="Priority client">${fdStarSvg(s.star.has(k.rel))}</button>` : '<span></span>'}
    <button class="open" data-act="fdgo" data-v="${esc(k.rel)}" aria-label="Open ${esc(k.name)}">›</button></div>`;
}
function fdTable() {
  const s = fdS(), rel = s.cur || '', kids = state.csTree.get(rel);
  let body;
  if (kids === undefined || kids === 'loading') body = '<div class="empty">Opening… The first time, Google Drive can take a minute to list a big shared drive. PageProof remembers the list after that.</div>';
  else if (kids.error) body = `<div class="empty" style="color:var(--bad)">This folder could not be opened. Is Google Drive running? <button class="fdbtn sm" data-act="fdreload" data-v="${esc(rel)}">Try again</button></div>`;
  else if (!kids.length) body = '<div class="empty">No folders inside.</div>';
  else body = kids.map(k => fdRow(k)).join('');
  const n = Array.isArray(kids) ? kids.filter(k => fdState(k.rel) === 'on').length : 0;
  return `<section class="fdpane" id="fdMain">${fdCrumb(rel, Array.isArray(kids) ? `<span>${plural(kids.length, 'folder')} · ${n} ticked</span>` : '')}
    <div class="fdtbl"><div class="h"><span></span><span>Name</span><span>What gets searched</span><span>Priority</span><span></span></div>${body}</div></section>`;
}
function fdResults() {
  const s = fdS(), hits = fdFind(s.q), by = new Map();
  for (const h of hits) { const p = fdParent(h.rel); if (!by.has(p)) by.set(p, []); by.get(p).push(h); }
  const groups = [...by].map(([p, list]) => `<div class="grp">${esc(p ? p.split('/').join(' › ') : FD.rootName || 'Top folder')}</div>${list.map(k => fdRow(k, s.q)).join('')}`).join('');
  return `<section class="fdpane" id="fdMain"><div class="fdcrumb">Folders named <b>“${esc(s.q.trim())}”</b><span class="sp"></span><span>${plural(hits.length, 'found', 'found')}${FD.searching ? ' · still looking…' : ''} · names only, nothing opened</span><button class="fdbtn ghost sm" data-act="fdclearq">Clear</button></div>
    <div class="fdtbl">${groups || `<div class="empty">${FD.searching ? 'Looking…' : 'No folder with that name or client ID. Try part of the name.'}</div>`}</div></section>`;
}
function fdInside() {
  const s = fdS(), rel = s.client, name = fdName(rel), info = fdInfo(rel), kids = state.csTree.get(rel);
  const picked = s.pick.has(rel), picks = fdPicksOf(rel), years = picks.filter(p => p !== rel);
  // Ticked by its Registered images folder: that is the whole client, the same as ticking it.
  const regPick = picks.find(p => p !== rel && fdReg(fdName(p))), whole = picked || !!regPick;
  const reg = Array.isArray(kids) ? kids.find(k => fdReg(k.name)) : null;
  const yearChips = (list, mode) => list.length ? `<div class="fdyears">${list.map(k => { const on = mode === 'unpick' ? fdOn(k.rel, rel).on : s.pick.has(k.rel); return `<button class="${on ? '' : 'off'}" data-act="${mode === 'unpick' ? 'fdflip' : 'fdpk'}" data-v="${esc(k.rel)}" aria-pressed="${on}" title="${on ? 'Searched. Click to leave this year out.' : 'Left out. Click to search it.'}">${esc(k.name)}</button>`; }).join('')}<span class="hint">${mode === 'unpick' ? 'Click a year to leave it out.' : 'Only the years you click are searched.'}</span></div>` : '';
  let sum = 'Opening…', chips = '';
  if (kids && kids.error) sum = 'This folder could not be opened.';
  const hand = fdByHand(rel).filter(f => !fdTops(rel).some(t => fdUnder(f, t)));
  const plus = hand.length ? ` It also searches ${hand.map(f => `<b>${esc(fdName(f))}</b>`).join(', ')}, because you switched ${hand.length === 1 ? 'it' : 'them'} on.` : '';
  if (whole && (reg || regPick)) {
    const r = reg ? reg.rel : regPick, rk = state.csTree.get(r);
    if (!Array.isArray(rk)) fdLoad(r);
    const yrs = Array.isArray(rk) ? rk.filter(k => fdYear(k.name) || /\d{4}/.test(k.name)) : [], inN = yrs.filter(k => fdOn(k.rel, rel).on).length;
    sum = fdOn(r, rel).on ? `<b>PageProof searches:</b> ${esc(fdName(r))}${yrs.length ? ' › ' + inN + ' of ' + yrs.length + ' years' : ''}.${plus || ' The other folders are not searched, unless you switch them on below.'}`
      : `<b>PageProof searches:</b> ${esc(fdName(r))} is switched off.${plus || ' Nothing is searched for this client.'}`;
    chips = yearChips(yrs, 'unpick');
  } else if (picked && Array.isArray(kids)) {
    const outs = kids.filter(k => s.unpick.has(k.rel)).length;
    sum = `<b>PageProof searches:</b> everything in this folder${outs ? ', except ' + plural(outs, 'folder', 'folders') + ' you switched off' : ''}. It has no Registered images folder${kids.some(k => fdEvidence(k.name) && !s.force.has(k.rel)) ? ', so its Case Evidence folder is left out by itself' : ''}.`;
  } else if (years.length || (Array.isArray(kids) && kids.some(k => fdYear(k.name)))) {
    sum = years.length ? `<b>PageProof searches:</b> only the years you clicked (${esc(years.map(fdName).join(', '))}).${plus} Tick the whole client to search every year.` : 'Not ticked. Click years to search only those, or tick the whole client.';
    chips = yearChips(Array.isArray(kids) ? kids.filter(k => fdYear(k.name)) : [], 'pick');
  } else if (Array.isArray(kids)) sum = 'Not ticked. Tick it to search this client\'s photos.';
  const ck = fdCheckFor(rel), key = picked ? rel : regPick;
  return `<section class="fdpane" id="fdMain">${fdCrumb(rel, `<button class="fdbtn ghost sm" data-act="fdgo" data-v="${esc(fdParent(rel))}">← Back</button>`)}
    <div class="fdinside"><div class="top">${clAv(name, 44)}<span class="t"><b>${esc(name)}</b><span>${info.id ? 'Client ID ' + esc(info.id) + ' (from client_info.txt)' : 'No client_info.txt, so the client is called by the folder\'s name'}${ck ? ' · ' + esc(csCheckSay(ck)[1]) : ''}</span></span>
      ${whole ? `<button class="fdstar${s.star.has(key) ? ' on' : ''}" data-act="fdstar" data-v="${esc(key)}" aria-pressed="${s.star.has(key)}" title="Priority client" aria-label="Priority client">${fdStarSvg(s.star.has(key))}</button><button class="fdbtn" data-act="fdunclient" data-v="${esc(rel)}">${CLI.x} Untick</button>` : `<button class="fdbtn pri" data-act="fdpk" data-v="${esc(rel)}">${CLI.check} Tick ${years.length ? 'every year' : 'this client'}</button>`}</div>
    <div class="sum">${sum}</div></div>${chips}${fdFolderRows(rel)}${picks.length ? fdcHtml(rel) : ''}</section>`;
}
async function fdBasket() {
  const s = fdS(), items = [];
  const now = fdClients(s.pick), was = fdClients(s.saved.pick);
  const nowRels = new Set(now.map(c => c.rel));
  const missing = FD.missing || new Set();
  // Not found = proven by the folder check, or not in a list Drive really gave on this page (a
  // remembered or empty list proves nothing: Drive may be off).
  const goneOf = c => !FD.off && c.picks.some(p => missing.has(p) || ((k => k && k.length && FD.live.has(fdParent(p)) && !k.some(x => x.rel === p))(fdKids(fdParent(p)))));
  const sub = c => { const g = fdName(fdParent(c.rel)), id = fdInfo(c.rel).id; const ys = c.picks.filter(p => p !== c.rel).map(fdName); const out = [...s.unpick].filter(u => fdUnder(u, c.rel)).length; return [g, id ? 'ID ' + id : '', ys.length ? (ys.length > 1 ? ys.slice(0, -1).join(', ') + ' and ' + ys[ys.length - 1] : ys[0]) + ' only' : '', fdByHand(c.rel).length ? plural(fdByHand(c.rel).length, 'folder', 'folders') + ' switched on' : '', out ? plural(out, 'folder', 'folders') + ' left out' : ''].filter(Boolean).join(' · '); };
  const cnt = await fdcBasketCounts();
  const cline = c => { const x = cnt[c.rel]; if (!x) return ''; return `<small class="fdccnt"><b>${plural(x.photos, 'photo')}</b>${x.folders != null ? ' in ' + plural(x.folders, 'folder') : ''}${x.bad ? ` · <span class="fdbad">✕ ${x.bad === 1 ? '1 folder can\'t' : x.bad + ' folders can\'t'} be opened</span>` : ''}</small>`; };
  const it = (c, cls, ck, acts = true) => `<div class="it ${cls}">${clAv(fdName(c.rel), 32)}<button class="nm" data-act="fdgo" data-v="${esc(c.rel)}" title="Open ${esc(fdName(c.rel))}"><b>${esc(fdName(c.rel))}</b><small>${esc(sub(c))}</small>${cls === 'rem' ? '' : cline(c)}</button>${acts ? `<span class="acts"><button class="fdstar${s.star.has(c.picks[0]) ? ' on' : ''}" data-act="fdstar" data-v="${esc(c.picks[0])}" aria-pressed="${s.star.has(c.picks[0])}" title="Priority client" aria-label="Priority client">${fdStarSvg(s.star.has(c.picks[0]))}</button><button class="x" data-act="fdunclient" data-v="${esc(c.rel)}" title="Untick" aria-label="Untick ${esc(fdName(c.rel))}">${CLI.x}</button></span>` : '<span></span>'}<span class="ck">${ck}</span></div>`;
  for (const c of now.filter(goneOf)) items.push(it(c, 'gone', `<span class="fdbad">✕ Can't find this folder.</span> Renamed or moved? <button class="fdbtn sm" data-act="fdfindit" data-v="${esc(c.rel)}">Find it</button><button class="fdbtn ghost sm" data-act="fdunclient" data-v="${esc(c.rel)}">Untick</button>`));
  for (const c of now.filter(c => !goneOf(c))) {
    const isNew = !c.picks.some(p => s.saved.pick.has(p)), r = fdCheckFor(c.rel);
    let ck;
    if (isNew) ck = '<span class="fdok">+ Just ticked.</span> Checked after you save.';
    else if (r) { const [lvl, t, dsc] = csCheckSay(r); ck = `<span class="fd${lvl === 'ok' ? 'ok' : lvl === 'warn' ? 'warn' : 'bad'}">${lvl === 'ok' ? '✓' : lvl === 'warn' ? '!' : '✕'} ${esc(t)}</span> <span title="${esc(dsc.replace(/<[^>]+>/g, ''))}">${lvl === 'ok' ? esc(dsc) : esc(dsc.replace(/<[^>]+>/g, '').split('. ')[0])}</span>`; }
    else ck = FD.checking ? '<span class="kfaint">Checking the folder…</span>' : '';
    items.push(it(c, isNew ? 'add' : '', ck));
  }
  for (const c of was.filter(c => !nowRels.has(c.rel))) items.push(it(c, 'rem', `<span class="fdbad">− Stops being searched when you save.</span> Copies found so far are kept. <button class="fdbtn ghost sm" data-act="fdundoone" data-v="${esc(c.rel)}">Keep it</button>`, false));
  const extras = await FC.extraHandles();
  for (const x of extras) items.push(`<div class="it">${clAv(x.client, 32)}<span class="nm"><b>${esc(x.client)}</b><small>Own folder: ${esc(x.h.name)} (outside the top folder)</small></span><span></span><span class="ck"></span></div>`);
  const stars = now.filter(c => s.star.has(c.picks[0])).length;
  if (FD.off) items.unshift(`<div class="foot" id="fdOff"><span><b class="fdbad">Google Drive isn't answering.</b> Open Google Drive for desktop, then press Check the folders again. Your ticks, stars and answers are safe.</span></div>`);
  return `<section class="fdpane" id="fdBasket"><h3>${CLI.people} Your clients<span class="sp"></span><span class="fdn">${plural(now.length + extras.length, 'client')} · ${stars} priority</span></h3>
    <div class="fdbasket">${items.join('') || '<div class="foot">Nothing ticked yet. Open a folder in the middle and tick each client\'s own folder.</div>'}
    <div class="foot"><button class="fdbtn sm" data-act="fdcheck"${FD.checking ? ' disabled' : ''}>${CLI.refresh} ${FD.checking ? 'Checking…' : 'Check the folders again'}</button><span>A ! or ✕ never stops the search. It only says what to fix.</span></div></div></section>`;
}
function fdSaveBar() {
  if (!fdDirty()) return '';
  const s = fdS(), now = new Set(fdClients(s.pick).map(c => c.rel)), was = new Set(fdClients(s.saved.pick).map(c => c.rel));
  const add = [...now].filter(r => !was.has(r)).length, rem = [...was].filter(r => !now.has(r)).length;
  const changedYears = fdClients(s.pick).filter(c => was.has(c.rel) && !fdSame(new Set(c.picks), new Set([...s.saved.pick].filter(p => fdClientOf(p) === c.rel)))).length;
  const outD = [...s.unpick].filter(u => !s.saved.unpick.has(u)).length + [...s.saved.unpick].filter(u => !s.unpick.has(u)).length + [...s.force].filter(u => !s.saved.force.has(u)).length + [...s.saved.force].filter(u => !s.force.has(u)).length;
  const starD = [...s.star].filter(u => !s.saved.star.has(u)).length + [...s.saved.star].filter(u => !s.star.has(u) && s.pick.has(u)).length;
  const chips = [add ? `<span class="a">+ ${plural(add, 'client')}</span>` : '', rem ? `<span class="m">− ${plural(rem, 'client')}</span>` : '', changedYears ? `<span class="l">${plural(changedYears, 'client')}: years changed</span>` : '', outD ? `<span class="l">${plural(outD, 'folder')} switched</span>` : '', starD ? `<span class="l">${plural(starD, 'priority change', 'priority changes')}</span>` : ''].join('');
  return `<div class="fdsave" id="fdSave" role="region" aria-label="Changes not saved yet"><b>Not saved yet</b><span class="chg">${chips}</span><button class="fdbtn" data-act="fdundo">Undo changes</button><button class="fdbtn pri" data-act="fdsave"${fdS().busy ? ' disabled' : ''}>${CLI.check} ${fdS().busy ? esc(fdS().busy) : 'Save changes'}</button></div>`;
}
// 4.124 Mac: the same 3 clicks, drawn as the Mac folder window (Google Drive sits under
// Locations on the left; the blue button says Select).
function fdGuideMac(d) {
  const top = String(d.label || PP_OS.driveTop).replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'Shared drives';
  const isDrive = /shared drives|my drive/i.test(top);
  return `<div class="fdmodal" id="fdGuide" role="dialog" aria-modal="true" aria-labelledby="fdGuideT"><div class="box"><h2 id="fdGuideT">Choose the top folder</h2><p class="muted" style="margin:0">A Mac folder window opens next. Do these 3 clicks in it. Picking the same top folder again keeps your ticked clients.</p>
    <div class="fdwin" aria-hidden="true"><div class="tb"><span>●  ●  ●</span></div><div class="tb" style="background:#fff"><span>‹</span><span>›</span><div class="addr">Google Drive${isDrive ? '' : ' › Shared drives'}</div></div>
      <div class="bd"><div class="lp"><div>Favorites</div><div>Desktop</div><div>Documents</div><div>Downloads</div><div>Locations</div><div class="hl"><span class="fdnum">1</span>Google Drive</div></div>
      <div class="rp"><div class="hl" style="width:260px"><span class="fdnum">2</span>${esc(top)}</div>${/shared drives/i.test(top) ? '<div>My Drive</div>' : '<div>Other folders</div>'}<div>Other computers</div></div></div>
      <div class="ft"><span style="margin-right:auto;border:0;background:none">New Folder</span><span>Cancel</span><span class="go"><span class="fdnum" style="margin-right:8px">3</span>Select</span></div></div>
    <div class="fdsteps"><div><span class="fdnum">1</span><span>Click <b>Google Drive</b> on the left, under <b>Locations</b>. (Don't see it? Google Drive for desktop isn't running: open it from Applications.)</span></div><div><span class="fdnum">2</span><span>Click <b>${esc(top)}</b> once. Don't open it.</span></div><div><span class="fdnum">3</span><span>Click <b>Select</b>, then <b>View files</b> in the box that follows.</span></div></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="fdbtn" data-act="fdguideclose">Cancel</button><button class="fdbtn pri" data-act="fdpickroot">Open the folder window</button></div></div></div>`;
}
function fdGuide(d) {
  if (PP_OS.mac) return fdGuideMac(d);
  const lab = String(d.label || 'H:\\Shared drives'), letter = (/^([A-Z]):/i.exec(lab) || [0, 'H'])[1].toUpperCase(), top = lab.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'Shared drives';
  const other = letter === 'G' ? 'H:' : 'G:';
  const isDrive = /shared drives|my drive/i.test(top);
  return `<div class="fdmodal" id="fdGuide" role="dialog" aria-modal="true" aria-labelledby="fdGuideT"><div class="box"><h2 id="fdGuideT">Choose the top folder</h2><p class="muted" style="margin:0">A Windows folder window opens next. Do these 3 clicks in it. Picking the same top folder again keeps your ticked clients.</p>
    <div class="fdwin" aria-hidden="true"><div class="tb"><span>Select a folder to let PageProof view files</span></div><div class="tb" style="background:#fff"><span>←</span><span>→</span><span>↑</span><div class="addr">This PC › Google Drive (${letter}:)${isDrive ? '' : ' › Shared drives'}</div></div>
      <div class="bd"><div class="lp"><div>Quick access</div><div>Desktop</div><div>Documents</div><div>This PC</div><div class="hl"><span class="fdnum">1</span>Google Drive (${letter}:)</div><div>Network</div></div>
      <div class="rp"><div class="hl" style="width:260px"><span class="fdnum">2</span>${esc(top)}</div>${/shared drives/i.test(top) ? '<div>My Drive</div>' : '<div>Other folders</div>'}<div>Other computers</div></div></div>
      <div class="ft"><span style="margin-right:auto;border:0;background:none">Folder: ${esc(top)}</span><span class="go"><span class="fdnum" style="margin-right:8px">3</span>Select Folder</span><span>Cancel</span></div></div>
    <div class="fdsteps"><div><span class="fdnum">1</span><span>Click <b>Google Drive (${letter}:)</b> on the left (${other} on some computers).</span></div><div><span class="fdnum">2</span><span>Click <b>${esc(top)}</b> once. Don't open it.</span></div><div><span class="fdnum">3</span><span>Click <b>Select Folder</b>, then <b>View files</b> in the box that follows.</span></div></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="fdbtn" data-act="fdguideclose">Cancel</button><button class="fdbtn pri" data-act="fdpickroot">Open the folder window</button></div></div></div>`;
}

V.folders = async () => {
  const s = fdS();
  const d = await FC.drive(), root = await FC.rootHandle(), st = root ? await FC.driveState(false) : 'none';
  FD.rootName = root ? root.name : ''; FD.label = d.label || '';
  await fdStart();
  if (root && st !== 'prompt' && st !== 'none') {
    // Tell the automatic photo checks to wait while this page is open (they keep Google Drive busy).
    ppApi.storage.local.set({ fcSetupAt: Date.now() }).catch(() => {});
    fdLoad('');
    for (const r of s.open) fdLoad(r);
    if (s.cur) fdLoad(s.cur);
    if (s.client) { fdLoad(s.client); csInfoOne(s.client); const k = fdKids(s.client); if (k) { for (const x of k) { if (fdReg(x.name)) fdLoad(x.rel); } if (!s.pick.has(s.client) || !k.some(x => fdReg(x.name))) k.slice(0, 30).forEach(x => csInfoOne(x.rel)); } }
    for (const p of s.pick) { fdLoad(fdParent(p)); csInfoOne(fdClientOf(p)); }
  }
  const main = s.q.trim() ? fdResults() : s.client ? fdInside() : fdTable();
  const cmd = `<div class="fdcmd"><label class="fdfind">${KI.search}<input type="search" id="fdQ" placeholder="Find a client in every folder (name or client ID)" aria-label="Find a client" value="${esc(s.q)}"></label>
    <span style="flex:1"></span><button class="fdbtn ghost" data-act="fdreload" data-v="${esc(s.client || s.cur || '')}">${CLI.refresh} Read the list again</button><button class="fdbtn ghost" data-act="fdhow" aria-expanded="${!!s.how}">${CLI.doc} How should the folders look?</button><a class="fdbtn ghost" href="#clients">← Clients and photos</a></div>
    ${s.how ? `<section class="fdpane" style="padding:16px;display:flex;flex-direction:column;gap:10px">${ppFolderGuide()}</section>` : ''}`;
  const ok = root && st !== 'none';
  // 2026-12-10 (Ben): "Google Drive can't open N folders" lives here now, not on Home.
  let un = '';
  try { const j = typeof PP_CHECKUP !== 'undefined' && PP_CHECKUP.unreadJob ? await PP_CHECKUP.unreadJob() : null; if (j) un = `<div class="banner warn" id="fdUnread" role="status">${ic('warn', 20)}<div style="flex:1 1 260px;min-width:0"><b>${j.title}</b><div class="muted" style="font-size:14px;margin-top:2px">${j.sub}</div></div></div>`; } catch (e) { un = ''; }
  return head('Clients', 'Client folders', '') + un + `<div class="fdp">${await fdStrip(d, FD.off && st === 'granted' ? 'offline' : st, root)}${ok ? cmd + `<div class="fdgrid">${fdTree(root)}${main}${await fdBasket()}</div>` : ''}</div>${fdSaveBar()}${s.guide ? fdGuide(d) : ''}`;
};
V.folders.guard = async () => ((await FC.drive()).done ? null : 'connect');
V.folders.noAutoRedraw = true;
V.folders.after = () => {
  document.querySelectorAll('.fdtbl input[data-mix]').forEach(i => { i.indeterminate = true; });
  const i = document.getElementById('fdQ');
  if (i) i.oninput = () => {
    clearTimeout(i._t);
    i._t = setTimeout(() => { fdS().q = i.value; if (i.value.trim()) fdSearchLoad(); render(true).then(() => { const j = document.getElementById('fdQ'); if (j) { j.focus(); j.setSelectionRange(j.value.length, j.value.length); } }); }, 250);
  };
  const l = document.getElementById('fdLabel');
  if (l) l.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ACTS.fdpathsave(); } };
};
// Leaving with changes not saved: the browser asks first.
window.addEventListener('beforeunload', e => { if (state.fd && fdDirty()) { e.preventDefault(); e.returnValue = ''; } });

Object.assign(ACTS, {
  fdgo: v => {
    const s = fdS();
    v = v || '';
    s.q = '';
    const c = v ? fdClientOf(v) : '';
    const isClient = v && (s.pick.has(v) || [...s.pick].some(p => fdClientOf(p) === c) || [...s.saved.pick].some(p => fdClientOf(p) === c));
    if (isClient) { s.client = c; s.cur = fdParent(c); }
    else { s.client = ''; s.cur = v; s.open.add(v); }
    const parts = s.cur ? s.cur.split('/') : [];
    for (let k = 1; k <= parts.length; k++) s.open.add(parts.slice(0, k).join('/'));
    fdLoad(v); render(true);
  },
  fdtree: v => { const s = fdS(); if (s.open.has(v)) s.open.delete(v); else { s.open.add(v); fdLoad(v); } render(true); },
  fdpk: v => {
    const s = fdS();
    const above = [...s.pick].find(p => fdUnder(v, p));
    if (above && !s.pick.has(v)) {
      // Inside a ticked client: untick = leave it out, tick again = search it again.
      if (s.unpick.has(v)) s.unpick.delete(v); else { s.unpick.add(v); for (const o of [...s.unpick]) if (fdUnder(o, v)) s.unpick.delete(o); }
    } else if (s.pick.has(v)) {
      s.pick.delete(v); s.star.delete(v);
      for (const o of [...s.unpick]) if (fdUnder(o, v)) s.unpick.delete(o);
      for (const o of [...s.force]) if (fdUnder(o, v)) s.force.delete(o);
    } else {
      // Ticking a folder takes in every folder inside it.
      const kept = [...s.pick].filter(p => fdUnder(p, v));
      const star = kept.some(p => s.star.has(p));
      for (const p of kept) { s.pick.delete(p); s.star.delete(p); }
      s.pick.add(v); if (star || s.saved.star.has(v)) s.star.add(v);     // ticked again: its ★ comes back too
      csInfoOne(v); fdLoad(v);
    }
    render(true);
  },
  fdunclient: v => {
    const s = fdS();
    for (const p of [...s.pick]) if (fdClientOf(p) === v) { s.pick.delete(p); s.star.delete(p); }
    for (const o of [...s.unpick]) if (fdUnder(o, v)) s.unpick.delete(o);
    for (const o of [...s.force]) if (fdUnder(o, v)) s.force.delete(o);
    render(true);
  },
  fdundoone: v => {
    const s = fdS();
    for (const p of s.saved.pick) if (fdClientOf(p) === v) { s.pick.add(p); if (s.saved.star.has(p)) s.star.add(p); }
    for (const o of s.saved.unpick) if (fdUnder(o, v)) s.unpick.add(o);
    for (const o of s.saved.force) if (fdUnder(o, v)) s.force.add(o);
    render(true);
  },
  fdyear: v => { const s = fdS(); if (s.unpick.has(v)) s.unpick.delete(v); else s.unpick.add(v); render(true); },
  fdsub: v => { const o = fdS().sub; if (!o) return; if (o.open.has(v)) o.open.delete(v); else { o.open.add(v); fdLoad(v); } render(true); },
  // One switch for every folder of a client: on = searched, wherever it is.
  fdflip: v => {
    const s = fdS(), c = s.client, was = fdOn(v, c).on;
    const drop = set => { for (const o of [...set]) if (o === v || fdUnder(o, v)) set.delete(o); };
    drop(s.force); drop(s.unpick);
    // A client searched by its ticked years: a year (or the folder that holds them) is ticked or unticked.
    const byYear = !s.pick.has(c) && !fdPicksOf(c).some(p => fdReg(fdName(p)));
    if (s.pick.has(v) || (byYear && !was && !fdOn(v, c).on && ((fdYear(fdName(v)) && fdClientOf(v) === c) || fdPicksOf(c).some(p => fdUnder(p, v))))) { ACTS.fdpk(v); return; }
    if (fdOn(v, c).on === was) (was ? s.unpick : s.force).add(v);
    render(true);
  },
  fdforce: v => { const s = fdS(); if (s.force.has(v)) s.force.delete(v); else s.force.add(v); render(true); },
  fdstar: v => { const s = fdS(); if (s.star.has(v)) s.star.delete(v); else s.star.add(v); render(true); },
  fdundo: () => { const s = fdS(); s.pick = new Set(s.saved.pick); s.unpick = new Set(s.saved.unpick); s.force = new Set(s.saved.force); s.star = new Set(s.saved.star); toast('Changes undone. Nothing was saved.'); render(true); },
  fdfindit: v => {
    const s = fdS(), name = fdName(v), id = fdInfo(v).id;
    // Look for the start of its name (a renamed "Robert Miller -Ben" is often "Robert Miller - Ben").
    s.q = id || name.replace(/\s*[-–]\s*\w+\s*$/, '').trim() || name;
    s.client = '';
    fdSearchLoad(); render(true);
  },
  fdclearq: () => { fdS().q = ''; render(true); },
  fdhow: () => { const s = fdS(); s.how = !s.how; render(true); },
  fdcheck: () => { fdCheckStart(true); render(true); },
  fdreload: v => {
    v = v || '';
    state.csTree.delete(v);
    if (v) { const k = fdKids(v); (k || []).forEach(x => { state.csTree.delete(x.rel); }); }
    fdLoad(v); render(true);
  },
  fdretry: async () => { await FC.driveState(true).catch(() => {}); await fdCheckStart(true); render(true); },
  fdallow: async () => { if (await FC.allowDrive()) { state.csTree = new Map(); render(true); } },
  fdpath: () => { const s = fdS(); s.edPath = !s.edPath; render(true); },
  fdpathsave: async () => { const l = document.getElementById('fdLabel'); if (l) await FC.setDrive({ label: l.value.trim() || PP_OS.driveTop }); fdS().edPath = false; toast('Saved. New evidence reports use this path.'); render(true); },
  fdguide: () => { fdS().guide = true; render(true); },
  fdguideclose: () => { fdS().guide = false; render(true); },
  fdpickroot: async () => {
    const s = fdS();
    const before = await FC.rootHandle();
    let h;
    try { h = await FC.pickRoot(); } catch (e) { if (e.name !== 'AbortError') toast('That folder could not be opened.'); return; }
    s.guide = false;
    if ((before && before.name === h.name) || await FC.keepsPicks(h)) { state.csTree = new Map(); toast('Same top folder: your ticked clients are kept.'); render(true); return; }
    // A different top folder: the old ticks belong to the old one. Tick clients again, then save.
    await csCacheClear(); state.csTree = new Map(); state.csInfo = new Map();
    s.pick = new Set(); s.unpick = new Set(); s.force = new Set(); s.star = new Set(); s.cur = ''; s.client = ''; s.open = new Set();
    s.edPath = true;
    toast('New top folder. Tick your clients in it, check the path, then press Save changes.');
    render(true);
  },
  fdsave: async () => {
    const s = fdS();
    if (s.busy) return;
    s.busy = 'Saving…'; render(true);
    // 2026-12-30: never save while Google Drive is off: no folder opens then, so no client could be read.
    if (s.pick.size && (await FC.driveState(true).catch(() => 'offline')) !== 'granted') {
      s.busy = '';
      toast('Nothing was saved: Google Drive isn\'t answering. Open Google Drive for desktop, then press Save changes again. Your changes are still here.');
      render(true); return;
    }
    const wasForce = new Set(s.saved.force), wasUnpick = new Set(s.saved.unpick);
    try {
      const picks = await FC.setPicked([...s.pick], [...s.unpick], [...s.force]);
      const list = await FC.quickClients();
      const names = new Set(list.map(c => c.name));
      // Clients you unticked: forgotten if nothing was found for them, otherwise kept (not searched).
      const copies = await FC.allCopies();
      const all = await FC.DB.all('clients'), stay = FC.stillTicked(all, list, picks);
      for (const c of all) {
        if (names.has(c.name) || stay.has(c.name) || (c.from && names.has(c.from)) || c.extra || c.removed) continue;     // removed on Clients and photos: kept, so Put back works
        if (!copies.some(x => x.client === c.name)) {
          const ps = await FC.DB.by('photos', 'client', c.name);
          await FC.DB.delMany('photos', ps.map(p => p.id));
          await FC.DB.del('clients', c.name);
        } else if (c.searching === true) { c.searching = false; await FC.DB.put('clients', c); }
      }
      for (const c of list) {
        if (c.extra) continue;
        let old = (await FC.DB.get('clients', c.name)) || {};
        const isNew = !old.pick || !s.saved.pick.has(old.pick);
        // Removed on Clients and photos: ticking its folder again puts it back.
        if (old.removed) { if (!isNew) continue; await FC.putBackClients([c.name]); old = (await FC.DB.get('clients', c.name)) || {}; }
        // New clients start searching; ones you had already keep their on/off from Clients and photos.
        const searching = isNew ? true : old.searching === false ? false : picks.includes(c.pick) ? true : old.searching;
        // Only a ★ you changed on this page is saved; every other client keeps its own.
        const star = FC.starChange(c, s.saved.star, s.star, s.pick);
        // A folder switched on or off inside it: every year is read again, not only the newest folders.
        const flipped = [[s.force, wasForce], [s.unpick, wasUnpick]].some(([a, b]) => [...a].some(r => fdUnder(r, c.folder) && !b.has(r)) || [...b].some(r => fdUnder(r, c.folder) && !a.has(r)));
        await FC.DB.put('clients', { ...old, ...c, ...(flipped ? { scanned: '' } : {}), searching, priority: star === undefined ? !!old.priority : star });
      }
      s.star = await FC.starPicks();
      FC.queueDirty();
      s.saved = { pick: new Set(s.pick), unpick: new Set(s.unpick), force: new Set(s.force), star: new Set(s.star) };
      s.busy = '';
      toast('Saved. New clients are read now; Keep searching picks them up by itself.');
      api.runtime.sendMessage({ type: 'fcKeepWake' }).catch(() => {});
      FC.scan({ progress: t => { state.scanText = t; } }).then(() => { state.scanText = ''; FDC.data = {}; fdCheckStart(true); }).catch(() => {});
    } catch (e) { s.busy = ''; toast('Those folders could not be saved: ' + ((e && e.message) || e)); }
    render(true);
  },
});

// ---------------------------------------------------------------- folder by folder (2026-12-03)
// Ben's picks 1-12 from the folder photo counts sheet: open a ticked client and see every folder
// PageProof read, with its number of photos, its other files (RAW, .psd, video) and a ✓, ! or ✕;
// five tiles on top; Count in Google Drive and compare (this client only, a time limit on every
// folder); Read this client again with progress; Copy the list / Download CSV; how to check it
// yourself in Windows; and a photo count on every line of Your clients.
// The list comes from what PageProof already read (its own photo list), so opening a client asks
// Google Drive nothing. Only "Count in Google Drive" and "Read this client again" go to Drive.
const FDC = { data: {}, cmp: {}, open: {}, read: null, tip: false, loading: new Set() };
const FDC_SKIP = { ignore: 'it has client_info_ignore.txt', aside: 'its name says not to use it', left: 'you switched it off', evidence: 'evidence, not client photos' };
const FDC_BAD = { dot: 'its name ends in a dot or a space', long: 'its address is longer than Windows allows', gone: 'it was moved or deleted while PageProof read it', other: 'Google Drive did not answer' };
const fdcRecord = async rel => (await FC.DB.all('clients')).find(c => !c.extra && c.folder === rel);
async function fdcLoad(rel, force) {
  if (!rel || FDC.loading.has(rel) || (FDC.data[rel] && !force)) return;
  FDC.loading.add(rel);
  try {
    const c = await fdcRecord(rel);
    if (c) c.dirs = (await FC.dirsOf(c.name)) || {};
    const photos = (await FC.DB.prefix('photos', 'd:' + rel + '/')).filter(p => !p.gone).map(p => ({ f: p.folder || '', skip: !!p.skip }));
    FDC.data[rel] = { c: c || null, photos, at: Date.now() };
  } catch (e) { FDC.data[rel] = { c: null, photos: [], err: String((e && e.message) || e), at: Date.now() }; }
  finally { FDC.loading.delete(rel); fdDraw(); }
}
// The roots that are read for this client: its ticked years, or the folder that is read (Registered images or the client folder).
function fdcRoots(rel, c) {
  const s = fdS(), yrs = [...s.saved.pick].filter(p => fdClientOf(p) === rel && p !== rel);
  const tops = yrs.length ? yrs.sort().reverse() : [c && c.rel && (c.rel === rel || fdUnder(c.rel, rel)) ? c.rel : rel];
  // And the folders switched on by hand next to those.
  for (const f of [...((c && c.also) || [])].sort((a, b) => a.length - b.length)) if (!tops.some(t => f === t || fdUnder(f, t))) tops.push(f);
  return tops;
}
// Every folder as a tree: own photos, other files, why skipped, can't open, photos that won't open.
function fdcTree(rel) {
  const D = FDC.data[rel]; if (!D) return null;
  const c = D.c || {}, roots = fdcRoots(rel, c), dirs = c.dirs || {}, cmp = FDC.cmp[rel] && FDC.cmp[rel].res;
  const under = r => roots.some(x => r === x || fdUnder(r, x));
  const nodes = new Map();
  const node = r => {
    if (nodes.has(r)) return nodes.get(r);
    const n = { rel: r, name: fdName(r), own: 0, wont: 0, o: null, s: '', bad: '', seen: false, kids: [] };
    nodes.set(r, n);
    if (!roots.includes(r)) { const up = node(fdParent(r)); up.kids.push(n); }
    return n;
  };
  for (const r of roots) node(r);
  for (const [r, d] of Object.entries(dirs)) if (under(r)) { const n = node(r); n.seen = true; if (d.s) n.s = d.s; if (d.o) n.o = d.o; }
  for (const p of D.photos) if (under(p.f)) { const n = node(p.f); n.own++; if (p.skip) n.wont++; }
  for (const b of c.badDirs || []) if (under(b.rel)) { const n = node(b.rel); n.bad = b.why || 'other'; }
  if (cmp) { for (const r of Object.keys(cmp.dirs)) if (under(r)) node(r); for (const r of cmp.bad) if (under(r)) node(r); }
  const qn = x => +((/\bQ([1-4])\b/i.exec(x) || [0, 0])[1]);
  const sum = n => {
    n.kids.sort((a, b) => (FC.yearOf(b.name) - FC.yearOf(a.name)) || (qn(b.name) - qn(a.name)) || a.name.localeCompare(b.name));
    n.n = n.own; n.other = { ...(n.o || {}) }; n.bads = n.bad ? 1 : 0; n.skips = n.s ? 1 : 0; n.empties = 0; n.wonts = n.wont; n.folders = n.s || n.bad ? 0 : 1;
    const dd = cmp && cmp.dirs[n.rel]; n.drive = dd ? dd.n : null; n.dbad = cmp ? cmp.bad.includes(n.rel) : false;
    n.lates = dd && !n.s && !n.bad ? Math.max(0, dd.n - n.own) : 0;
    for (const k of n.kids) {
      sum(k);
      if (!k.s && !k.bad) n.n += k.n;
      for (const [x, v] of Object.entries(k.other)) n.other[x] = (n.other[x] || 0) + v;
      n.bads += k.bads; n.skips += k.skips; n.empties += k.empties; n.wonts += k.wonts; n.folders += k.folders;
      if (n.drive != null && k.drive != null && !k.s && !k.bad) n.drive += k.drive;
      if (!k.s && !k.bad) n.lates += k.lates;
    }
    n.empty = n.seen && !n.s && !n.bad && n.n === 0 && !n.kids.some(k => !k.s && !k.bad);
    if (n.empty) n.empties++;
    return n;
  };
  const tops = roots.map(r => sum(nodes.get(r)));
  return { tops, c, hasDirs: Object.keys(dirs).length > 0 };
}
const fdcOther = o => {
  const e = Object.entries(o || {}); if (!e.length) return '';
  const raw = e.filter(([k]) => k === 'raw').reduce((a, [, v]) => a + v, 0);
  const parts = e.filter(([k]) => k !== 'raw').sort((a, b) => b[1] - a[1]).map(([k, v]) => v + ' ' + (k === 'video' ? 'video' : k === 'no type' ? 'with no type' : '.' + k));
  return [raw ? raw + ' RAW' : '', ...parts].filter(Boolean).join(', ');
};
// A folder with folders inside: its own other files, then how many more are further down.
function fdcOtherCell(n) {
  const own = esc(fdcOther(n.kids.length ? n.o : n.other)), more = n.kids.length ? fdcOtherN(n.other) - fdcOtherN(n.o) : 0;
  if (!own && !more) return '<span class="kfaint">—</span>';
  return own + (more ? `<span class="kfaint">${own ? ' · ' : ''}${plural(more, 'file')} ${own ? 'more ' : ''}inside</span>` : '');
}
const fdcOtherN = o => Object.values(o || {}).reduce((a, v) => a + v, 0);
function fdcRows(rel, T) {
  const open = FDC.open[rel] || (FDC.open[rel] = new Set([...T.tops.map(t => t.rel), ...(T.tops.length === 1 ? T.tops[0].kids.slice(0, 2).map(k => k.rel) : T.tops.slice(0, 2).map(t => t.rel))]));
  const max = Math.max(1, ...T.tops.flatMap(t => t.kids.length ? t.kids.map(k => k.n) : [t.n]));
  const cmp = !!(FDC.cmp[rel] && FDC.cmp[rel].res);
  const chips = n => {
    const out = [];
    if (n.bads) out.push(`<span class="fdcchip bad">✕ ${n.bads === 1 ? '1 folder can\'t' : n.bads + ' folders can\'t'} be opened</span>`);
    if (n.empties) out.push(`<span class="fdcchip">! ${plural(n.empties, 'empty folder', 'empty folders')}</span>`);
    if (n.wonts) out.push(`<span class="fdcchip">! ${plural(n.wonts, 'photo won\'t', 'photos won\'t')} open</span>`);
    if (n.skips) out.push(`<span class="fdcchip grey">${plural(n.skips, 'folder', 'folders')} skipped</span>`);
    if (cmp && n.lates > 0) out.push(`<span class="fdcchip">${n.lates} not read yet</span>`);
    return out.length ? out.join(' ') : `<span class="fdok">✓</span> All ${plural(n.folders - 1, 'folder', 'folders')} inside read`;
  };
  const status = n => {
    if (n.bad) return `<span class="fdcchip bad">✕ Couldn't open</span> ${esc(FDC_BAD[n.bad] || FDC_BAD.other)}`;
    if (n.s) {
      const act = n.s === 'left' ? `<button class="fdbtn sm" data-act="fdflip" data-v="${esc(n.rel)}">Search it again</button>` : `<button class="fdbtn sm" data-act="fdflip" data-v="${esc(n.rel)}">Search anyway</button>`;
      return `<span class="fdcchip grey">Skipped</span> ${esc(FDC_SKIP[n.s] || 'left out')} ${act}`;
    }
    if (n.kids.length) return chips(n);
    if (n.empty) return '<span class="fdcchip">! Empty</span> no photos in it';
    if (n.wont) return `<span class="fdcchip">! ${n.wont} won't open</span> <a href="#skipped">See them</a>`;
    return '<span class="fdok">✓</span> Read';
  };
  const drive = n => {
    if (!cmp) return '<span></span>';
    if (n.dbad) return '<span class="fdcin">? <span class="kfaint">Drive can\'t open it</span></span>';
    if (n.drive == null) return '<span class="fdcin kfaint">—</span>';
    if (n.s) return `<span class="fdcin"><b>${n.drive.toLocaleString()}</b> · <span class="kfaint">skipped on purpose</span></span>`;
    const d = n.drive - n.n;
    return `<span class="fdcin"><b>${n.drive.toLocaleString()}</b> · ${d === 0 ? '<span class="fdok">same</span>' : d > 0 ? `<span class="fdwarn">+${d} not read yet</span>` : `<span class="fdwarn">${d} (gone from Drive)</span>`}</span>`;
  };
  const out = [];
  const row = (n, d) => {
    const has = n.kids.length > 0, op = open.has(n.rel), off = n.s || n.bad;
    out.push(`<div class="r${has ? ' y' : ''}${off ? ' off' : ''}" style="--d:${d}" data-rel="${esc(n.rel)}"><span class="nm">${has ? `<button class="chev" data-act="fdcfold" data-v="${esc(n.rel)}" aria-expanded="${op}" aria-label="${op ? 'Fold' : 'Open'} ${esc(n.name)}">${op ? '▾' : '▸'}</button>` : '<span class="chev"></span>'}${CLI.folder}<span title="${esc(n.rel)}">${esc(n.name)}</span></span>
      <span class="fdcn"><b>${off ? '—' : n.n.toLocaleString()}</b>${off || !n.n ? '' : `<i style="width:${Math.max(2, Math.round(Math.min(n.n, max) / max * 90))}px"></i>`}</span>${drive(n)}<span class="fdco">${fdcOtherCell(n)}</span><span class="fdcs">${status(n)}</span></div>`);
    if (has && op) for (const k of n.kids) row(k, d + 1);
  };
  for (const t of T.tops) row(t, 0);
  return out.join('');
}
function fdcHtml(rel) {
  const D = FDC.data[rel];
  if (!D) { fdcLoad(rel); return '<div class="fdcbox"><div class="kfaint">Counting the photos PageProof read…</div></div>'; }
  const T = fdcTree(rel);
  const c = T.c || {};
  if (!D.c) return `<div class="fdcbox"><div class="fdcline">PageProof hasn't read this client's folders yet. They are read after you press Save changes.<span class="sp"></span><button class="fdbtn sm" data-act="fdcread" data-v="${esc(rel)}">${CLI.refresh} Read this client now</button></div></div>`;
  const total = T.tops.reduce((a, t) => a + t.n, 0), folders = T.tops.reduce((a, t) => a + t.folders, 0), skips = T.tops.reduce((a, t) => a + t.skips, 0), bads = T.tops.reduce((a, t) => a + t.bads, 0);
  const other = {}; for (const t of T.tops) for (const [k, v] of Object.entries(t.other)) other[k] = (other[k] || 0) + v;
  const on = fdcOtherN(other);
  const R = FDC.read && FDC.read.rel === rel ? FDC.read : null, C = FDC.cmp[rel];
  const tiles = `<div class="fdcsum">
    <div class="fdct"><b>${total.toLocaleString()}</b><span>Photos PageProof read</span></div>
    <div class="fdct"><b>${folders.toLocaleString()}</b><span>${folders === 1 ? 'Folder' : 'Folders'} read${T.tops.filter(t => fdYear(t.name)).length > 1 ? ' · ' + T.tops.filter(t => fdYear(t.name)).length + ' years ticked' : ''}</span></div>
    <div class="fdct"><b>${skips}</b><span>${skips === 1 ? 'Folder' : 'Folders'} skipped on purpose</span></div>
    <div class="fdct${bads ? ' bad' : ''}"><b>${bads}</b><span>${bads === 1 ? 'Folder' : 'Folders'} Google Drive can't open</span></div>
    <div class="fdct${on ? ' warn' : ''}"><b>${on}</b><span title="${esc(fdcOther(other))}">${on === 1 ? 'File that isn\'t a photo' : 'Files that aren\'t photos'}${on ? ' (' + esc(fdcOther(other)) + ')' : ' (RAW, .psd, video)'}</span></div></div>`;
  const bar = (b, text, pct, act) => `<div class="fdcprog"><div class="fdcline"><b style="color:var(--strong)">${b}</b> ${text}<span class="sp"></span><button class="fdbtn sm" data-act="${act}">Stop</button></div><div class="fdcbar"><i style="width:${pct}%"></i></div></div>`;
  const reading = R ? bar('Reading ' + esc(fdName(rel)) + ' again…', `${R.folder ? esc(R.folder.slice(rel.length + 1).split('/').join(' › ')) + ' · ' : ''}${R.n.toLocaleString()}${R.about ? ' of about ' + R.about.toLocaleString() : ''} photos`, R.about ? Math.min(99, Math.round(R.n / R.about * 100)) : 30, 'fdcstop') : '';
  const counting = C && C.busy ? bar('Counting in Google Drive…', `${C.folder ? esc(C.folder.slice(rel.length + 1).split('/').join(' › ')) + ' · ' : ''}${(C.n || 0).toLocaleString()} photos counted`, total ? Math.min(99, Math.round((C.n || 0) / total * 100)) : 30, 'fdccmpstop') : '';
  const when = c.scanned ? 'Read all the way through <b style="color:var(--ink)">' + esc(fdcWhen(c.scanned)) + '</b>' : 'Not read all the way through yet';
  const busy = !!R || FC.SCAN.busy;
  const line = `<div class="fdcline">${when} · counted from PageProof's own list, Google Drive isn't asked<span class="sp"></span>
    <button class="fdbtn sm" data-act="fdcread" data-v="${esc(rel)}"${busy ? ' disabled title="PageProof is already reading folders. Wait for it to finish."' : ''}>${CLI.refresh} ${R ? 'Reading…' : 'Read this client again'}</button>
    <button class="fdbtn sm${C && C.res ? ' pri' : ''}" data-act="fdccmp" data-v="${esc(rel)}"${C && C.busy ? ' disabled' : ''}>${C && C.res ? '✓ Compared with Google Drive ' + esc(new Date(C.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + ' · again' : '⇄ Count in Google Drive and compare'}</button>
    <button class="fdbtn sm" data-act="fdccopy" data-v="${esc(rel)}">${CLI.doc} Copy the list</button><button class="fdbtn sm" data-act="fdccsv" data-v="${esc(rel)}">Download CSV</button></div>`;
  const path = fdcPath(rel, T.tops[0].rel);
  const tip = FDC.tip && PP_OS.mac ? `<div class="fdctip"><b style="color:var(--strong)">Check it yourself on the Mac</b><span>1. In Finder, choose <b>Go</b> › <b>Go to Folder…</b> (Shift+⌘G) and paste this: <code>${esc(path)}</code> <button class="fdbtn sm" data-act="fdcpath" data-v="${esc(path)}">Copy</button> (this works when the path above is the real one: see Change how the path is written).</span><span>2. Type <code>kind:image</code> in the search box (top right), press Enter and click the folder's name next to <b>Search:</b> (not This Mac). 3. Turn on <b>View</b> › <b>Show Status Bar</b>: the number of items shows at the bottom. It should be about ${total.toLocaleString()}. Skipped folders are counted by Finder but not by PageProof.</span><button class="fdbtn ghost sm" style="align-self:flex-start" data-act="fdctip">Close</button></div>`
    : FDC.tip ? `<div class="fdctip"><b style="color:var(--strong)">Check it yourself in Windows</b><span>1. Open File Explorer and paste this in the address bar at the top: <code>${esc(path)}</code> <button class="fdbtn sm" data-act="fdcpath" data-v="${esc(path)}">Copy</button></span><span>2. Type <code>kind:picture</code> in the search box (top right) and press Enter. 3. The number of items shows in the bottom-left corner. It should be about ${total.toLocaleString()}${on ? ', plus the RAW files if Windows counts them as pictures' : ''}. Skipped folders are counted by Windows but not by PageProof.</span><button class="fdbtn ghost sm" style="align-self:flex-start" data-act="fdctip">Close</button></div>`
    : '<div class="fdcline"><button class="fdbtn ghost sm" style="padding:0;color:var(--link)" data-act="fdctip">How to check this yourself in ' + (PP_OS.mac ? 'Finder' : 'Windows') + ' ›</button></div>';
  const old = !T.hasDirs ? '<div class="fdcline"><span class="fdwarn">!</span> Empty folders and other files show after the next full read. Press Read this client again to see them now.</div>' : '';
  const err = (C && C.err ? `<div class="fdcline"><span class="fdbad">✕</span> ${esc(C.err)}</div>` : '') + (FDC.readErr && FDC.readErr.rel === rel ? `<div class="fdcline"><span class="fdbad">✕</span> ${esc(FDC.readErr.text)}</div>` : '');
  const cmp = !!(C && C.res);
  return `<div class="fdcbox" id="fdCounts">${tiles}${reading}${counting}${line}${err}${old}${tip}</div>
    <div class="fdctbl${cmp ? ' cmp' : ''}" id="fdCountTable"><div class="h"><span>Folder</span><span>Photos read</span>${cmp ? '<span>In Google Drive</span>' : '<span></span>'}<span>Other files (not searched)</span><span>Status</span></div>${fdcRows(rel, T)}</div>`;
}
function fdcWhen(iso) {
  const d = new Date(iso), now = new Date(), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return 'today at ' + t;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'yesterday at ' + t;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }) + ' at ' + t;
}
function fdcPath(rel, root) {
  const lab = String((FD.label || (PP_OS.mac ? PP_OS.driveTop : 'H:\\Shared drives'))).replace(/[\\/]+$/, '');
  return PP_OS.join(lab, String(root || rel));
}
// The list as rows (for Copy the list and Download CSV).
function fdcFlat(rel) {
  const T = fdcTree(rel); if (!T) return [];
  const cmp = !!(FDC.cmp[rel] && FDC.cmp[rel].res), out = [];
  const st = n => n.bad ? 'Could not open: ' + (FDC_BAD[n.bad] || FDC_BAD.other) : n.s ? 'Skipped: ' + (FDC_SKIP[n.s] || 'left out') : n.kids.length ? '' : n.empty ? 'Empty' : n.wont ? n.wont + ' won\'t open' : 'Read';
  const walk = n => { out.push([n.rel, n.s || n.bad ? '' : n.n, ...(cmp ? [n.drive == null ? '' : n.drive] : []), fdcOther(n.kids.length ? n.o : n.other), st(n)]); for (const k of n.kids) walk(k); };
  T.tops.forEach(walk);
  return [['Folder', 'Photos read', ...(cmp ? ['In Google Drive'] : []), 'Other files (not searched)', 'Status'], ...out];
}
Object.assign(ACTS, {
  fdcfold: v => { const s = fdS(), o = FDC.open[s.client]; if (o) { if (o.has(v)) o.delete(v); else o.add(v); } render(true); },
  fdctip: () => { FDC.tip = !FDC.tip; render(true); },
  fdcpath: v => ntCopy(v, 'Folder address copied'),
  fdccopy: v => { const rows = fdcFlat(v); ntCopy(rows.map(r => r.join('\t')).join('\n'), plural(rows.length - 1, 'folder') + ' copied. Paste it into an email or a spreadsheet'); },
  fdccsv: v => {
    const q = x => { let t = String(x == null ? '' : x); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + fdcFlat(v).map(r => r.map(q).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' }));
    a.download = 'PageProof folders - ' + fdName(v).replace(/[\\/:*?"<>|]+/g, ' ').trim() + ' - ' + RS_UTIL.today() + '.csv';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Saved to your Downloads folder.');
  },
  fdcread: async v => {
    if (FDC.read || FC.SCAN.busy) return toast('PageProof is already reading folders. Wait for it to finish.');
    const c = await fdcRecord(v);
    const name = c ? c.name : null;
    const R = FDC.read = { rel: v, n: 0, about: c ? c.photos || 0 : 0, folder: '', stop: false };
    FDC.readErr = null;
    render(true);
    let r;
    try {
      r = await FC.scan({ full: true, clients: name ? [name] : null, stopIf: () => R.stop, progress: (t, x) => { if (x && (!name || x.client === name)) { R.n = x.n; R.folder = x.folder; if (x.about) R.about = x.about; fdDraw(); } } });
    } catch (e) { r = { err: e }; }
    FDC.read = null;
    if (r && r.err) { if (r.err.name === 'AbortError') toast('Stopped. Nothing was changed.'); else FDC.readErr = { rel: v, text: 'The read stopped: ' + ((r.err && r.err.message) || r.err) }; }
    else if (r && r.busy) toast('PageProof is already reading folders. Try again in a minute.');
    else if (r && r.state) toast(r.state === 'offline' ? 'Can\'t reach Google Drive. Is Google Drive for desktop running?' : 'Google Drive needs one click first: press Allow at the top.');
    else toast('Read again. ' + ((r && r.added) ? plural(r.added, 'new photo') + ' found.' : 'No new photos.'));
    FDC.data = {}; fdCheckStart(true); render(true);
  },
  fdcstop: () => { if (FDC.read) FDC.read.stop = true; },
  fdccmp: async v => {
    const c = await fdcRecord(v);
    if (!c) return toast('Save changes first, so PageProof knows this client.');
    const C = FDC.cmp[v] = { busy: true, n: 0, folder: '', stop: false, res: (FDC.cmp[v] || {}).res, at: (FDC.cmp[v] || {}).at };
    render(true);
    try {
      const res = await FC.countDrive(c.name, { stopIf: () => C.stop, onStep: x => { C.n = x.n; C.folder = x.folder; fdDraw(); } });
      C.res = res; C.at = Date.now(); C.err = '';
    } catch (e) { C.err = e && e.name === 'AbortError' ? '' : 'Counting stopped: ' + ((e && e.message) || e); if (e && e.name === 'AbortError') toast('Stopped.'); }
    C.busy = false; render(true);
  },
  fdccmpstop: () => { const s = fdS(), C = FDC.cmp[s.client]; if (C) C.stop = true; },
});
// Your clients: the number of photos and folders on every line.
async function fdcBasketCounts() {
  const by = {};
  for (const c of await FC.DB.all('clients')) {
    if (c.extra || !c.folder) continue;
    const ds = Object.entries(c.dirs || {});
    by[c.folder] = { photos: c.photos || 0, folders: c.nDirs != null ? c.nDirs : ds.length ? ds.filter(([, d]) => !d.s).length : null, bad: (c.badDirs || []).length };
  }
  return by;
}
