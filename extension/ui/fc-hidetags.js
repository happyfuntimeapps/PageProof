// 2026-12-16 (Ben): "Need a filter option to remove embeds and or other tags we give copies found."
// Hide copies by the tags PageProof puts on their rows (Embed, Suspicious site, Worth a look ...).
// Websites and Social media each keep their own list. Hiding never answers, removes or deletes a copy:
// it only leaves the list (and One at a time) until you show it again. Stolen copies never hide.
// Picks built: 1 Hide tags button, 2 the hiding line, 3 click a tag on a row, 4 Hide embeds quick
// filter, 6 One at a time skips them, 7 keep hiding next time, 8 Social media too, 9 one rule for Embed.

// [the words on the row tag, its colour, does this copy have it]. The words match the row tags.
const HT_TAGS = [
  ['Embed', 'copy', c => !isSoc(c) && !!embedOf(c)],
  ['Suspicious site', 'bad', c => !!c.risk && c.risk.level === 'sus'],
  ['Worth a look', 'warn', c => !!c.risk && c.risk.level === 'watch'],
  ['Maybe the same', 'warn', c => c.match === 'maybe'],
  ['Selling it', 'ok', c => c.use === 'shop'],
  ['Credit removed', 'copy', c => c.credit === 'removed'],
  ['Site stolen before', 'bad', c => c.repeat > 0 && !isSoc(c)],
  ['Edge cut off', 'copy', c => typeof NX !== 'undefined' && NX.cutSides(c).length > 0],
  ['Before camera date', 'bad', c => typeof NX !== 'undefined' && !!NX.beforeCam(c, FCD.photos.get(c.photo))],
  ['Link preview only', 'bad', c => !!linkCardOf(c)],
  ['Not in the post', 'bad', c => !linkCardOf(c) && !!notInPost(c)],
  ['Checking the post', 'warn', c => !linkCardOf(c) && !notInPost(c) && coverWait(c)],
  ['Shared hosting', 'grey', c => !isSoc(c) && typeof PP_POP !== 'undefined' && !!PP_POP.sharedHost && !PP_POP.platform(c.site) && !!PP_POP.sharedHost(c.site)],
  ['Known bad site', 'bad', c => !!c.bad],
  ['Photo of a screen', 'grey', c => !!c.scr],
  ['Sun or Moon photo', 'grey', c => !!c.sky],
  ['Artwork or sign', 'grey', c => !!c.inset],
  ['Not a viable entity', 'bad', c => typeof ppEntLow === 'function' && ppEntLow(c)],
  ['Found by credit search', 'blue', c => c.via === 'credit'],
  ['Found by the watch list', 'blue', c => c.via === 'watch'],
  ['Found while searching another photo', 'blue', c => c.via === 'library'],
];
const HT_COL = Object.fromEntries(HT_TAGS.map(([n, col]) => [n, col]));
// The tag names a row tag's words fall under ("Worth a look: new site" -> "Worth a look", "Embed · nypost.com" -> "Embed").
const htName = w => { const n = String(w || '').replace(/\s*[:·].*$/, '').trim(); return HT_COL[n] ? n : ''; };

// Which tags each copy has. Worked out once per copy for each load of the copies list.
let HT_FOR = null, HT_MEMO = new WeakMap();
function htTags(c) {
  if (HT_FOR !== FCD) { HT_FOR = FCD; HT_MEMO = new WeakMap(); }
  let s = HT_MEMO.get(c);
  if (!s) { s = HT_TAGS.filter(t => { try { return t[2](c); } catch (e) { return false; } }).map(t => t[0]); HT_MEMO.set(c, s); }
  return s;
}

// What is hidden: { web: [...], social: [...] }, keep = remember it next time (pick 7, on to start).
Object.assign(state, { hideTags: null, htKeep: true, htShow: false, fOnlyTag: '' });
async function htLoad() {
  if (state.hideTags) return;
  const st = await api.storage.local.get('fcHideTags').catch(() => ({}));
  const s = st.fcHideTags || {};
  state.htKeep = s.keep !== false;
  const ok = a => Array.isArray(a) ? a.filter(n => HT_COL[n]) : [];
  state.hideTags = state.htKeep ? { web: ok(s.web), social: ok(s.social) } : { web: [], social: [] };
}
function htSave() {
  const h = state.hideTags || { web: [], social: [] };
  api.storage.local.set({ fcHideTags: state.htKeep ? { keep: true, web: h.web, social: h.social } : { keep: false } }).catch(() => {});
}
const htTab = c => isSoc(c) ? 'social' : 'web';
const htList = t => (state.hideTags || {})[t] || [];
// Hidden by a tag: not Stolen (never hidden), and not while "Show them" is on.
const tagOut = c => !state.htShow && c.status !== 'stolen' && htList(htTab(c)).length > 0 && htTags(c).some(n => htList(htTab(c)).includes(n));
// "Show only copies tagged ..." (from a row tag's menu).
const tagOnly = c => !state.fOnlyTag || htTags(c).includes(state.fOnlyTag);
// passMain without the tag hiding: for the counts in the menu and the line.
function htBase(xs) { const was = state.htShow; state.htShow = true; try { return xs.filter(c => passStatus(c) && passMain(c)); } finally { state.htShow = was; } }
function htCounts(base) { const m = new Map(); for (const c of base) for (const n of htTags(c)) m.set(n, (m.get(n) || 0) + 1); return m; }
const htChip = n => `<span class="tag ${HT_COL[n] || 'grey'}" style="font-size:11.5px">${esc(n)}</span>`;

// Pick 1 + 7: the Hide tags button beside Filters, a tick for each tag found on this tab.
function htButton(base) {
  const tab = state.fTab === 'social' ? 'social' : 'web', on = htList(tab), cnt = htCounts(base);
  const names = HT_TAGS.map(t => t[0]).filter(n => cnt.get(n) || on.includes(n));
  const eye = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-2.2 3.1M6.6 6.6C4 8.3 2.5 12 2.5 12s3.5 7 9.5 7a9.8 9.8 0 0 0 5.4-1.6"/></svg>';
  return `<details class="ddw right htw" data-dd="hidetags"><summary class="ddb cmd${on.length ? ' chosen' : ''}" title="Hide copies that carry a tag">${eye}Hide tags${on.length ? ` <b class="num">${on.length}</b> <span class="ddx" role="button" tabindex="0" data-act="htclear" title="Show everything again" aria-label="Stop hiding tags">✕</span>` : ' <span class="caret" aria-hidden="true">▾</span>'}</summary>
    <div class="ddm htmenu" role="menu"><small class="ddh">Hide copies tagged</small>
    ${names.length ? names.map(n => `<label><input type="checkbox" data-act="htag" data-v="${esc(n)}" ${on.includes(n) ? 'checked' : ''}>${htChip(n)}<span class="htn num">${(cnt.get(n) || 0).toLocaleString()}</span></label>`).join('') : '<span class="faint" style="font-size:13px;padding:6px 10px">No copies here carry a tag.</span>'}
    <div class="htft"><label><input type="checkbox" data-act="htkeep" ${state.htKeep ? 'checked' : ''}>Keep hiding these next time</label></div>
    <div class="htft"><button class="btn sm" data-act="htclear"${on.length ? '' : ' disabled'}>Show everything</button><span class="faint" style="font-size:12px">Stolen copies always show. Nothing is answered or deleted.</span></div></div></details>`;
}
// Pick 2: one line under the quick filters saying what is hidden.
function htLine(base) {
  const tab = state.fTab === 'social' ? 'social' : 'web', on = htList(tab);
  if (!on.length) return '';
  const n = base.filter(c => c.status !== 'stolen' && htTags(c).some(t => on.includes(t))).length;
  if (!n) return '';   // picks 2026-12-17 (2): no line about hiding nothing (the button still shows a tag is ticked)
  const chips = on.map(htChip).join(' ');
  if (state.htShow) return `<div class="ctryline htline" role="status"><span class="ctrydot" aria-hidden="true" style="background:var(--accent)"></span><span>Showing <b class="num">${plural(n, 'copy', 'copies')}</b> tagged ${chips} that you hide.</span><button class="linkbtn" data-act="htshow" data-v="0">Hide them again</button><button class="linkbtn" data-act="htclear">Stop hiding</button></div>`;
  return `<div class="ctryline htline" role="status"><span class="ctrydot" aria-hidden="true" style="background:var(--accent)"></span><span>Hiding <b class="num">${plural(n, 'copy', 'copies')}</b> tagged ${chips}.</span><button class="linkbtn" data-act="htshow" data-v="1">Show them</button><button class="linkbtn" data-act="htclear">Stop hiding</button></div>`;
}
// Pick 6: the line on One at a time.
function htReviewLine(q0) {
  const n = q0.filter(c => htList(htTab(c)).length && htTags(c).some(t => htList(htTab(c)).includes(t))).length;
  const on = [...new Set([...htList('web'), ...htList('social')])];
  if (!n || !on.length) return '';
  if (state.htShow) return `<div class="ctryline htline rvht" role="status"><span class="ctrydot" aria-hidden="true" style="background:var(--accent)"></span><span>Showing <b class="num">${plural(n, 'copy', 'copies')}</b> tagged ${on.map(htChip).join(' ')} that you hide on All copies.</span><button class="linkbtn" data-act="htshow" data-v="0">Skip them again</button></div>`;
  return `<div class="ctryline htline rvht" role="status"><span class="ctrydot" aria-hidden="true" style="background:var(--accent)"></span><span>Skipping <b class="num">${plural(n, 'copy', 'copies')}</b> tagged ${on.map(htChip).join(' ')} (hidden on All copies).</span><button class="linkbtn" data-act="htshow" data-v="1">Show them here too</button></div>`;
}
function htSet(tab, name, on) {
  const l = htList(tab).filter(n => n !== name);
  if (on) l.push(name);
  state.hideTags = Object.assign({}, state.hideTags, { [tab]: l });
  if (on && state.fOnlyTag === name) state.fOnlyTag = '';
  state.htShow = false; state.more = 250;
  htSave();
}
// Picks 2026-12-17 (1): the New number in the menu, the pop-up and on Home counts what the list
// shows. The tags are worked out on this page only, so it leaves the ids of the New copies a tag
// hides in storage (fcHtOut) and FC.newShown leaves those out. Written only when the list changes.
let HT_OUT_WAS = null;
function htStash() {
  if (typeof FCD === 'undefined' || !FCD || !state.hideTags) return;
  const any = htList('web').length || htList('social').length;
  const ids = any ? FCD.copies.filter(c => c.status === 'new' && tagOut(c)).map(c => c.id).sort() : [];
  const sig = ids.join(',');
  if (sig === HT_OUT_WAS) return;
  const first = HT_OUT_WAS === null; HT_OUT_WAS = sig;
  api.storage.local.get('fcHtOut').then(st => {
    const was = ((st.fcHtOut || {}).ids || []).join(',');
    if (was === sig) return;
    return api.storage.local.set({ fcHtOut: { ids, at: Date.now() } }).then(() => { if (typeof ppBadges === 'function') ppBadges(); });
  }).catch(() => { if (first) HT_OUT_WAS = null; });
}
const htReopen = () => { const d = document.querySelector('[data-dd="hidetags"]'); if (d) d.open = true; };
// Pick 3: a small menu by a clicked row tag.
function htPopClose() { const p = document.getElementById('htpop'); if (p) p.remove(); document.removeEventListener('keydown', htPopKey, true); document.removeEventListener('pointerdown', htPopOut, true); }
function htPopKey(e) { if (e.key === 'Escape') { e.stopPropagation(); htPopClose(); } }
function htPopOut(e) { if (!e.target.closest('#htpop')) htPopClose(); }
function htPop(name, el) {
  htPopClose();
  const row = el.closest('.frow'), c = row && FCD ? FCD.copies.find(x => x.id === row.dataset.v) : null;
  const tab = c ? htTab(c) : (state.fTab === 'social' ? 'social' : 'web');
  const n = FCD ? FCD.copies.filter(x => htTab(x) === tab && x.status === 'new' && visible(x) && htTags(x).includes(name)).length : 0;
  const hidden = htList(tab).includes(name);
  const p = document.createElement('div');
  p.id = 'htpop'; p.className = 'htpop'; p.setAttribute('role', 'menu');
  const why = el.getAttribute('title') || '';
  p.innerHTML = `<div class="hd">${htChip(name)}</div>
    <button role="menuitem" data-act="htadd" data-v="${esc(tab + '|' + name)}">${hidden ? 'Show copies tagged ' + esc(name) + ' again' : 'Hide every copy tagged ' + esc(name) + ` <span class="faint num">(${n.toLocaleString()} new)</span>`}</button>
    <button role="menuitem" data-act="htonly" data-v="${esc(name)}">${state.fOnlyTag === name ? 'Show every copy again' : 'Show only copies tagged ' + esc(name)}</button>
    ${why ? `<div class="why">${esc(why)}</div>` : ''}`;
  document.body.appendChild(p);
  const b = el.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(8, Math.min(b.left, innerWidth - w - 8)) + 'px';
  p.style.top = (b.bottom + 6 + h > innerHeight - 8 ? Math.max(8, b.top - h - 6) : b.bottom + 6) + 'px';
  p.querySelector('button').focus();
  document.addEventListener('keydown', htPopKey, true);
  setTimeout(() => document.addEventListener('pointerdown', htPopOut, true), 0);
}
Object.assign(ACTS, {
  htag: async (v, el) => { await htLoad(); htSet(state.fTab === 'social' ? 'social' : 'web', v, !!el.checked); await render(true); htReopen(); },
  htkeep: async (v, el) => { await htLoad(); state.htKeep = !!el.checked; htSave(); await render(true); htReopen(); },
  htclear: async () => { await htLoad(); const tab = state.shown === 'review' ? null : state.fTab === 'social' ? 'social' : 'web';
    state.hideTags = tab ? Object.assign({}, state.hideTags, { [tab]: [] }) : { web: [], social: [] }; state.htShow = false; htSave(); render(true); },
  htshow: v => { state.htShow = v === '1'; render(true); },
  tagmenu: (v, el) => htPop(v, el),
  htadd: async v => { await htLoad(); const [tab, ...r] = v.split('|'), name = r.join('|'); htPopClose(); htSet(tab, name, !htList(tab).includes(name)); render(true); },
  htonly: v => { htPopClose(); state.fOnlyTag = state.fOnlyTag === v ? '' : v; if (state.fOnlyTag) { const tab = state.fTab === 'social' ? 'social' : 'web'; if (htList(tab).includes(v)) htSet(tab, v, false); } state.more = 250; render(true); },
});
